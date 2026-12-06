import { createClient } from '@supabase/supabase-js';
import type { VercelRequest, VercelResponse } from '@vercel/node';

function mapAsaasEventStatus(event: string, paymentStatus?: string): 'pending' | 'paid' | 'overdue' | 'cancelled' {
  const s = (paymentStatus || '').toUpperCase();
  if (
    event === 'PAYMENT_RECEIVED' ||
    event === 'PAYMENT_CONFIRMED' ||
    s === 'RECEIVED' ||
    s === 'CONFIRMED' ||
    s === 'RECEIVED_IN_CASH'
  ) {
    return 'paid';
  }
  if (event === 'PAYMENT_OVERDUE' || s === 'OVERDUE') return 'overdue';
  if (event === 'PAYMENT_DELETED' || event === 'PAYMENT_REFUNDED' || s === 'DELETED' || s === 'REFUNDED') {
    return 'cancelled';
  }
  return 'pending';
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  const expectedToken = (process.env.ASAAS_WEBHOOK_TOKEN || '').trim();
  const receivedToken = String(req.headers['asaas-access-token'] || '').trim();
  if (expectedToken && receivedToken !== expectedToken) {
    res.status(401).json({ error: 'Token de webhook Asaas inválido.' });
    return;
  }

  try {
    const body = (req.body || {}) as {
      event?: string;
      payment?: {
        id?: string;
        status?: string;
        value?: number;
        billingType?: string;
        externalReference?: string;
        paymentDate?: string;
      };
    };

    const event = String(body.event || '');
    const payment = body.payment;
    if (!payment?.id) {
      res.status(200).json({ ok: true, ignored: true });
      return;
    }

    const mappedStatus = mapAsaasEventStatus(event, payment.status);
    const paidAt = mappedStatus === 'paid' ? payment.paymentDate || new Date().toISOString() : null;

    const sbUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
    const sbKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (sbUrl && sbKey) {
      const supabase = createClient(sbUrl, sbKey);

      await supabase
        .from('asaas_invoices')
        .update({ status: mappedStatus, paid_at: paidAt })
        .eq('asaas_payment_id', payment.id);

      if (payment.externalReference?.startsWith('appt_')) {
        const apptId = Number(payment.externalReference.replace('appt_', ''));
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

      await supabase.from('audit_logs').insert({
        actor_name: 'Asaas Webhook',
        actor_email: 'webhook@asaas.com',
        actor_role: 'super_admin',
        action: mappedStatus === 'cancelled' ? 'asaas.payment_refunded' : 'asaas.webhook_received',
        entity_type: 'asaas_invoice',
        entity_id: payment.id,
        summary:
          mappedStatus === 'cancelled'
            ? `Estorno/cancelamento Asaas (${event}): cobrança ${payment.id} cancelada${payment.externalReference ? ` e agendamento ${payment.externalReference} cancelado automaticamente` : ''}`
            : `Webhook Asaas (${event}): cobrança ${payment.id} atualizada para ${mappedStatus}`,
        metadata: {
          event,
          asaas_status: payment.status,
          billing_type: payment.billingType,
          value: payment.value,
        },
      });
    }

    res.status(200).json({ ok: true, paymentId: payment.id, status: mappedStatus });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Erro ao processar webhook Asaas.' });
  }
}
