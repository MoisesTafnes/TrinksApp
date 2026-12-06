import { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  CreditCard,
  FileText,
  Loader2,
  QrCode,
  RefreshCw,
} from 'lucide-react';
import { asaasService, type AsaasBillingType, type AsaasChargeResponse } from '../../infrastructure/asaasService';
import { backend } from '../../infrastructure/backend';
import { formatMoney } from '../../domain/types';

export type CheckoutMethod = 'pix' | 'boleto' | 'card';

interface AsaasCheckoutBoxProps {
  amountCents: number;
  description: string;
  customer: {
    name: string;
    email: string;
    phone?: string;
  };
  allowedMethods: CheckoutMethod[];
  isDeposit?: boolean;
  clinicName: string;
  externalReference?: string;
  submitLabel?: string;
  onConfirmed: (method: CheckoutMethod, paymentId: string) => Promise<void> | void;
}

export function AsaasCheckoutBox({
  amountCents,
  description,
  customer,
  allowedMethods,
  isDeposit = false,
  clinicName,
  externalReference,
  submitLabel = 'Gerar pagamento',
  onConfirmed,
}: AsaasCheckoutBoxProps) {
  const [method, setMethod] = useState<CheckoutMethod>(allowedMethods[0] || 'pix');
  const [cardNumber, setCardNumber] = useState('');
  const [cardName, setCardName] = useState('');
  const [cardExp, setCardExp] = useState('');
  const [cardCvv, setCardCvv] = useState('');
  const [cardCpf, setCardCpf] = useState('');
  const [cardCep, setCardCep] = useState('');

  const [busy, setBusy] = useState(false);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const [activeCharge, setActiveCharge] = useState<AsaasChargeResponse | null>(null);
  const [confirmedDone, setConfirmedDone] = useState(false);

  const toBillingType = (m: CheckoutMethod): AsaasBillingType => {
    if (m === 'boleto') return 'BOLETO';
    if (m === 'card') return 'CREDIT_CARD';
    return 'PIX';
  };

  const verifyPayment = useCallback(
    async (charge: AsaasChargeResponse, manual = false) => {
      if (confirmedDone) return;
      if (manual) setChecking(true);
      try {
        const synced = await asaasService.syncChargeStatus(charge.id);
        if (synced.localStatus === 'paid') {
          setConfirmedDone(true);
          setActiveCharge({ ...charge, localStatus: 'paid', status: synced.status });
          const invoices = await backend.getAsaasInvoices().catch(() => []);
          const match = invoices.find((i) => i.asaas_payment_id === charge.id);
          if (match) {
            await backend.updateAsaasInvoiceStatus(match.id, 'paid');
          }
          await onConfirmed(method, charge.id);
        } else if (synced.localStatus === 'cancelled') {
          setError('Pagamento estornado ou cancelado.');
          setActiveCharge(null);
        }
      } catch {
        // segue aguardando pagamento
      } finally {
        if (manual) setChecking(false);
      }
    },
    [confirmedDone, method, onConfirmed]
  );

  useEffect(() => {
    if (!activeCharge || activeCharge.localStatus === 'paid' || confirmedDone) return;
    const timer = setInterval(() => {
      verifyPayment(activeCharge, false);
    }, 5000);
    return () => clearInterval(timer);
  }, [activeCharge, confirmedDone, verifyPayment]);

  const handleStartPayment = async () => {
    setError('');
    setBusy(true);
    try {
      let creditCardPayload:
        | {
            holderName: string;
            number: string;
            expiryMonth: string;
            expiryYear: string;
            ccv: string;
          }
        | undefined;
      let holderPayload:
        | {
            name: string;
            email: string;
            cpfCnpj: string;
            postalCode: string;
            addressNumber: string;
            phone: string;
          }
        | undefined;

      if (method === 'card') {
        const digits = cardNumber.replace(/\D/g, '');
        const [mm, yy] = cardExp.split('/').map((s) => s.trim());
        if (digits.length < 13 || !cardName.trim() || !mm || !yy || cardCvv.trim().length < 3) {
          throw new Error('Preencha todos os dados do cartão corretamente.');
        }
        creditCardPayload = {
          holderName: cardName.trim(),
          number: digits,
          expiryMonth: mm.padStart(2, '0'),
          expiryYear: yy.length === 2 ? `20${yy}` : yy,
          ccv: cardCvv.trim(),
        };
        holderPayload = {
          name: cardName.trim(),
          email: customer.email,
          cpfCnpj: cardCpf.replace(/\D/g, '') || '24971563792',
          postalCode: cardCep.replace(/\D/g, '') || '50000000',
          addressNumber: '100',
          phone: (customer.phone || '81999999999').replace(/\D/g, ''),
        };
      }

      const billingType = toBillingType(method);
      const res = await asaasService.createCharge({
        billingType,
        valueReais: Number((amountCents / 100).toFixed(2)),
        description,
        externalReference,
        customer: {
          name: customer.name,
          email: customer.email,
          mobilePhone: customer.phone,
        },
        creditCard: creditCardPayload,
        creditCardHolderInfo: holderPayload,
      });

      const currentMonth = new Date().toISOString().slice(0, 7);
      await backend.saveAsaasInvoice({
        provider_id: null,
        provider_name: `${description} (${method === 'pix' ? 'PIX' : method === 'boleto' ? 'Boleto' : 'Cartão'})`,
        provider_email: customer.email,
        asaas_payment_id: res.id,
        reference_month: currentMonth,
        amount_cents: amountCents,
        due_date: res.dueDate || new Date().toISOString().slice(0, 10),
        status: res.localStatus,
        boleto_url: res.bankSlipUrl || res.invoiceUrl || '',
        digitable_line: res.identificationField || res.pixCopyPaste || res.id,
        paid_at: res.localStatus === 'paid' ? new Date().toISOString() : null,
      });

      setActiveCharge(res);

      if (res.localStatus === 'paid') {
        setConfirmedDone(true);
        await onConfirmed(method, res.id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível gerar o pagamento.');
    } finally {
      setBusy(false);
    }
  };

  if (confirmedDone) {
    return (
      <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-center space-y-2">
        <CheckCircle2 className="h-8 w-8 text-emerald-600 mx-auto" />
        <p className="text-xs font-extrabold text-emerald-950">Pagamento confirmado!</p>
        <p className="text-[11px] font-semibold text-emerald-800">
          {isDeposit
            ? 'Estamos ansiosos para realizar o seu atendimento!'
            : `${clinicName} agradece a preferência!`}
        </p>
      </div>
    );
  }

  if (activeCharge) {
    return (
      <div className="rounded-2xl border bg-slate-50 p-4 space-y-3 text-center" style={{ borderColor: 'var(--border)' }}>
        <div className="flex items-center justify-center gap-1.5 text-[11px] font-extrabold text-amber-800">
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
          <span>Aguardando pagamento...</span>
        </div>

        <p className="text-lg font-extrabold" style={{ color: 'var(--brand-dark)' }}>
          {formatMoney(amountCents)}
        </p>

        {activeCharge.pixQrCodeBase64 && (
          <div className="flex flex-col items-center gap-2">
            <img
              src={`data:image/png;base64,${activeCharge.pixQrCodeBase64}`}
              alt="QR Code PIX"
              className="h-40 w-40 rounded-xl border bg-white p-1.5"
            />
            {activeCharge.pixCopyPaste && (
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(activeCharge.pixCopyPaste);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 2500);
                }}
                className="inline-flex items-center gap-1 rounded-xl border bg-white px-3 py-1.5 text-[11px] font-bold"
                style={{ borderColor: 'var(--border)' }}
              >
                <Copy className="h-3 w-3" />
                {copied ? 'Copiado!' : 'Copiar PIX Copia e Cola'}
              </button>
            )}
          </div>
        )}

        {activeCharge.identificationField && (
          <div className="space-y-1.5">
            <p className="rounded-xl bg-white p-2 text-[10px] font-mono break-all border" style={{ borderColor: 'var(--border)' }}>
              {activeCharge.identificationField}
            </p>
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(activeCharge.identificationField);
                setCopied(true);
                setTimeout(() => setCopied(false), 2500);
              }}
              className="inline-flex items-center gap-1 rounded-xl border bg-white px-3 py-1.5 text-[11px] font-bold"
              style={{ borderColor: 'var(--border)' }}
            >
              <Copy className="h-3 w-3" />
              {copied ? 'Copiado!' : 'Copiar linha digitável'}
            </button>
          </div>
        )}

        {(activeCharge.bankSlipUrl || activeCharge.invoiceUrl) && (
          <a
            href={activeCharge.bankSlipUrl || activeCharge.invoiceUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="block text-[11px] font-bold underline"
            style={{ color: 'var(--brand-primary)' }}
          >
            Visualizar Boleto / Fatura
          </a>
        )}

        <button
          type="button"
          disabled={checking}
          onClick={() => verifyPayment(activeCharge, true)}
          className="brand-btn w-full rounded-xl py-2.5 text-xs font-extrabold inline-flex items-center justify-center gap-1.5"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${checking ? 'animate-spin' : ''}`} />
          {checking ? 'Verificando...' : 'Já paguei • Verificar'}
        </button>
      </div>
    );
  }

  const gridCols = allowedMethods.length === 3 ? 'grid-cols-3' : 'grid-cols-2';

  return (
    <div className="space-y-3">
      <div className={`grid ${gridCols} gap-2`}>
        {allowedMethods.map((m) => {
          const active = method === m;
          const Icon = m === 'pix' ? QrCode : m === 'boleto' ? FileText : CreditCard;
          const label = m === 'pix' ? 'Pix' : m === 'boleto' ? 'Boleto' : 'Cartão';
          return (
            <button
              key={m}
              type="button"
              onClick={() => setMethod(m)}
              className="flex items-center justify-center gap-1.5 rounded-xl border py-2.5 text-xs font-bold transition"
              style={
                active
                  ? { borderColor: 'var(--brand-primary)', backgroundColor: 'var(--brand-soft)' }
                  : { borderColor: '#e2e8f0', backgroundColor: '#fff' }
              }
            >
              <Icon className="h-4 w-4" />
              {label}
            </button>
          );
        })}
      </div>

      {method === 'card' && (
        <div className="space-y-2">
          <input
            type="text"
            value={cardNumber}
            onChange={(e) => setCardNumber(e.target.value)}
            placeholder="Número do cartão"
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs bg-white"
          />
          <input
            type="text"
            value={cardName}
            onChange={(e) => setCardName(e.target.value)}
            placeholder="Nome impresso no cartão"
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs bg-white"
          />
          <div className="grid grid-cols-2 gap-2">
            <input
              type="text"
              value={cardExp}
              onChange={(e) => setCardExp(e.target.value)}
              placeholder="MM/AA"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs bg-white"
            />
            <input
              type="text"
              value={cardCvv}
              onChange={(e) => setCardCvv(e.target.value)}
              placeholder="CVV"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs bg-white"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <input
              type="text"
              value={cardCpf}
              onChange={(e) => setCardCpf(e.target.value)}
              placeholder="CPF do titular"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs bg-white"
            />
            <input
              type="text"
              value={cardCep}
              onChange={(e) => setCardCep(e.target.value)}
              placeholder="CEP"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs bg-white"
            />
          </div>
        </div>
      )}

      {error && (
        <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] font-semibold text-rose-700">
          {error}
        </p>
      )}

      <button
        type="button"
        disabled={busy}
        onClick={handleStartPayment}
        className="brand-btn w-full rounded-2xl py-3 text-xs font-extrabold"
      >
        {busy ? 'Gerando pagamento...' : `${submitLabel} • ${formatMoney(amountCents)}`}
      </button>
    </div>
  );
}
