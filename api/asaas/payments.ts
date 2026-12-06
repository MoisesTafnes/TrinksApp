import { createClient } from '@supabase/supabase-js';
import type { VercelRequest, VercelResponse } from '@vercel/node';

function getAsaasBaseUrl(apiKey: string): string {
  if (process.env.ASAAS_ENV === 'production' || apiKey.startsWith('$aact_prod_')) {
    return 'https://api.asaas.com/v3';
  }
  return 'https://api-sandbox.asaas.com/v3';
}

async function asaasFetch<T = any>(
  baseUrl: string,
  apiKey: string,
  path: string,
  init?: RequestInit
): Promise<{ ok: boolean; status: number; data: T }> {
  const res = await fetch(`${baseUrl}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      access_token: apiKey,
      ...(init?.headers || {}),
    },
  });
  const data = (await res.json().catch(() => ({}))) as T;
  return { ok: res.ok, status: res.status, data };
}

function mapAsaasToLocalStatus(asaasStatus?: string): 'pending' | 'paid' | 'overdue' | 'cancelled' {
  switch ((asaasStatus || '').toUpperCase()) {
    case 'RECEIVED':
    case 'CONFIRMED':
    case 'RECEIVED_IN_CASH':
      return 'paid';
    case 'OVERDUE':
      return 'overdue';
    case 'DELETED':
    case 'REFUNDED':
      return 'cancelled';
    default:
      return 'pending';
  }
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const apiKey = (process.env.ASAAS_API_KEY || '').trim();
  if (!apiKey) {
    res.status(500).json({ error: 'ASAAS_API_KEY não configurada nas variáveis de ambiente do servidor.' });
    return;
  }

  const baseUrl = getAsaasBaseUrl(apiKey);

  if (req.method === 'GET') {
    if (String(req.query.list || '') === 'true') {
      const [listRes, custRes] = await Promise.all([
        asaasFetch<{ data?: any[] }>(baseUrl, apiKey, '/payments?limit=100'),
        asaasFetch<{ data?: any[] }>(baseUrl, apiKey, '/customers?limit=100'),
      ]);
      if (!listRes.ok) {
        const msg = (listRes.data as any)?.errors?.[0]?.description || 'Erro ao listar cobranças.';
        res.status(listRes.status).json({ error: msg });
        return;
      }

      const customerMap = new Map<string, { name: string; email: string }>();
      for (const c of custRes.data?.data || []) {
        customerMap.set(c.id, { name: c.name || 'Cliente', email: c.email || '' });
      }

      const items = (listRes.data?.data || []).map((p) => {
        const localStatus = mapAsaasToLocalStatus(p.status);
        const dueDate = String(p.dueDate || new Date().toISOString().slice(0, 10));
        const cust = customerMap.get(p.customer) || { name: 'Cliente', email: '' };
        const cleanDesc = String(p.description || `Cobrança ${p.billingType || 'PIX'}`)
          .replace(/\s*\((Asaas|Sandbox)\)/gi, '')
          .trim();
        const paidTimestamp =
          localStatus === 'paid'
            ? p.confirmedDate || p.clientPaymentDate || p.paymentDate || p.dateCreated || new Date().toISOString()
            : null;
        return {
          asaas_payment_id: p.id,
          provider_name: `${cleanDesc} • ${cust.name}`,
          customer_name: cust.name,
          service_description: cleanDesc,
          provider_email: cust.email,
          reference_month: dueDate.slice(0, 7),
          amount_cents: Math.round(Number(p.value || 0) * 100),
          due_date: dueDate,
          status: localStatus,
          billing_type: p.billingType || 'PIX',
          boleto_url: p.bankSlipUrl || p.invoiceUrl || '',
          digitable_line: p.billingType === 'BOLETO' ? p.nossoNumero || p.id : '',
          paid_at: paidTimestamp,
          created_at: p.dateCreated || new Date().toISOString(),
        };
      });

      const sbUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
      const sbKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
      if (sbUrl && sbKey && items.length > 0) {
        const supabase = createClient(sbUrl, sbKey);
        const rowsForDb = items.map(
          ({ billing_type: _bt, customer_name: _cn, service_description: _sd, created_at: _ca, ...rest }) => rest
        );
        await supabase.from('asaas_invoices').upsert(rowsForDb, { onConflict: 'asaas_payment_id' });
      }

      res.status(200).json({ payments: items });
      return;
    }

    const paymentId = String(req.query.id || '').trim();
    if (!paymentId) {
      res.status(400).json({ error: 'Parâmetro id do pagamento Asaas é obrigatório.' });
      return;
    }

    const paymentRes = await asaasFetch<any>(baseUrl, apiKey, `/payments/${encodeURIComponent(paymentId)}`);
    if (!paymentRes.ok) {
      const msg = paymentRes.data?.errors?.[0]?.description || 'Erro ao consultar pagamento no Asaas.';
      res.status(paymentRes.status).json({ error: msg });
      return;
    }

    const p = paymentRes.data;
    const mappedStatus = mapAsaasToLocalStatus(p.status);

    // Sincroniza no Supabase se configurado
    const sbUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
    const sbKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (sbUrl && sbKey) {
      const supabase = createClient(sbUrl, sbKey);
      await supabase
        .from('asaas_invoices')
        .update({
          status: mappedStatus,
          paid_at: mappedStatus === 'paid' ? p.paymentDate || new Date().toISOString() : null,
        })
        .eq('asaas_payment_id', paymentId);

      if (p.externalReference?.startsWith('appt_')) {
        const apptId = Number(String(p.externalReference).replace('appt_', ''));
        if (Number.isFinite(apptId)) {
          if (mappedStatus === 'paid') {
            await supabase.from('appointments').update({ payment_status: 'paid' }).eq('id', apptId);
          } else if (mappedStatus === 'cancelled') {
            await supabase
              .from('appointments')
              .update({
                status: 'cancelled',
                payment_status: 'unpaid',
                cancelled_at: new Date().toISOString(),
                notes: 'Cancelado automaticamente: pagamento estornado/cancelado no Asaas.',
              })
              .eq('id', apptId);
          }
        }
      }
    }

    res.status(200).json({
      id: p.id,
      status: p.status,
      localStatus: mappedStatus,
      billingType: p.billingType,
      value: p.value,
      dueDate: p.dueDate,
      paymentDate: p.paymentDate || null,
      invoiceUrl: p.invoiceUrl || '',
      bankSlipUrl: p.bankSlipUrl || '',
    });
    return;
  }

  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  try {
    const body = (req.body || {}) as {
      billingType?: 'PIX' | 'BOLETO' | 'CREDIT_CARD';
      value?: number;
      dueDate?: string;
      description?: string;
      externalReference?: string;
      customer?: {
        name?: string;
        email?: string;
        cpfCnpj?: string;
        mobilePhone?: string;
      };
      creditCard?: {
        holderName: string;
        number: string;
        expiryMonth: string;
        expiryYear: string;
        ccv: string;
      };
      creditCardHolderInfo?: {
        name: string;
        email: string;
        cpfCnpj: string;
        postalCode: string;
        addressNumber: string;
        phone: string;
      };
    };

    const billingType = body.billingType || 'PIX';
    const value = Number(body.value || 0);
    if (!Number.isFinite(value) || value <= 0) {
      res.status(400).json({ error: 'Valor da cobrança inválido.' });
      return;
    }

    const customerEmail = (body.customer?.email || 'cliente@gendlez.com.br').trim().toLowerCase();
    const customerName = (body.customer?.name || 'Cliente Gendlez').trim();
    // CPF válido padrão apenas para testes em Sandbox quando não informado
    const cpfCnpj = (body.customer?.cpfCnpj || '24971563792').replace(/\D/g, '');
    const dueDate = body.dueDate || new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10);

    // 1. Buscar ou criar cliente no Asaas
    let customerId = '';
    const searchRes = await asaasFetch<{ data?: Array<{ id: string }> }>(
      baseUrl,
      apiKey,
      `/customers?email=${encodeURIComponent(customerEmail)}`
    );
    if (searchRes.ok && searchRes.data?.data?.length) {
      customerId = searchRes.data.data[0].id;
    } else {
      const createCust = await asaasFetch<{ id?: string; errors?: Array<{ description: string }> }>(
        baseUrl,
        apiKey,
        '/customers',
        {
          method: 'POST',
          body: JSON.stringify({
            name: customerName,
            email: customerEmail,
            cpfCnpj,
            mobilePhone: (body.customer?.mobilePhone || '').replace(/\D/g, '') || undefined,
          }),
        }
      );
      if (!createCust.ok || !createCust.data?.id) {
        res.status(400).json({
          error: createCust.data?.errors?.[0]?.description || 'Não foi possível criar cliente no Asaas.',
        });
        return;
      }
      customerId = createCust.data.id;
    }

    // 2. Criar cobrança no Asaas
    const paymentPayload: Record<string, any> = {
      customer: customerId,
      billingType,
      value: Number(value.toFixed(2)),
      dueDate,
      description: body.description || 'Cobrança Gendlez',
      externalReference: body.externalReference || undefined,
    };

    if (billingType === 'CREDIT_CARD' && body.creditCard && body.creditCardHolderInfo) {
      paymentPayload.creditCard = body.creditCard;
      paymentPayload.creditCardHolderInfo = body.creditCardHolderInfo;
    }

    const paymentRes = await asaasFetch<any>(baseUrl, apiKey, '/payments', {
      method: 'POST',
      body: JSON.stringify(paymentPayload),
    });

    if (!paymentRes.ok || !paymentRes.data?.id) {
      res.status(400).json({
        error: paymentRes.data?.errors?.[0]?.description || 'Erro ao criar cobrança no Asaas.',
      });
      return;
    }

    const payment = paymentRes.data;
    let pixQrCodeBase64 = '';
    let pixCopyPaste = '';
    let identificationField = '';

    if (billingType === 'PIX') {
      const pixRes = await asaasFetch<{ encodedImage?: string; payload?: string }>(
        baseUrl,
        apiKey,
        `/payments/${payment.id}/pixQrCode`
      );
      if (pixRes.ok) {
        pixQrCodeBase64 = pixRes.data.encodedImage || '';
        pixCopyPaste = pixRes.data.payload || '';
      }
    } else if (billingType === 'BOLETO') {
      const lineRes = await asaasFetch<{ identificationField?: string }>(
        baseUrl,
        apiKey,
        `/payments/${payment.id}/identificationField`
      );
      if (lineRes.ok) {
        identificationField = lineRes.data.identificationField || '';
      }
    }

    res.status(200).json({
      id: payment.id,
      status: payment.status,
      localStatus: mapAsaasToLocalStatus(payment.status),
      billingType: payment.billingType,
      value: payment.value,
      dueDate: payment.dueDate,
      invoiceUrl: payment.invoiceUrl || '',
      bankSlipUrl: payment.bankSlipUrl || '',
      identificationField,
      pixQrCodeBase64,
      pixCopyPaste,
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Erro interno Asaas.' });
  }
}
