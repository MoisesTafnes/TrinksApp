import { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, CheckCircle2, Copy, CreditCard, ExternalLink, QrCode, Receipt, RefreshCw, X } from 'lucide-react';
import { asaasService } from '../../infrastructure/asaasService';
import { backend } from '../../infrastructure/backend';
import {
  calcDepositCents,
  formatDateBR,
  formatDateTimeBR,
  formatMoney,
  getEffectiveCreditStatus,
  isStaffOrAdminRole,
  isSuperAdminRole,
  paidSoFarCents,
  type Appointment,
  type AsaasInvoice,
  type User,
} from '../../domain/types';

interface PaymentsPageProps {
  user: User;
  clinicName: string;
  appointments: Appointment[];
  onRefresh: () => Promise<void>;
}

export function PaymentsPage({ user, clinicName, appointments, onRefresh }: PaymentsPageProps) {
  const [filter, setFilter] = useState<'all' | 'paid' | 'unpaid' | 'cancelled'>('unpaid');
  const [payModalAppt, setPayModalAppt] = useState<Appointment | null>(null);
  const [receiptAppt, setReceiptAppt] = useState<Appointment | null>(null);
  const [receiptInvoice, setReceiptInvoice] = useState<AsaasInvoice | null>(null);
  const [chosenMethod, setChosenMethod] = useState<'pix' | 'card'>('pix');
  const [busy, setBusy] = useState(false);
  const [invoices, setInvoices] = useState<AsaasInvoice[]>([]);
  const [syncingInvId, setSyncingInvId] = useState<number | null>(null);
  const [pdfViewer, setPdfViewer] = useState<{ title: string; url: string; line?: string } | null>(null);
  const [paymentMessage, setPaymentMessage] = useState('');

  const isStaffOrAdmin = isStaffOrAdminRole(user.role);

  const loadInvoices = useCallback(async () => {
    if (user.role !== 'admin' && user.role !== 'super_admin') return;
    const list = await backend.syncAllAsaasCharges().catch(() => [] as AsaasInvoice[]);
    setInvoices(list);
  }, [user.role]);

  useEffect(() => {
    loadInvoices();
  }, [loadInvoices]);

  const payableAppointments = useMemo(
    () => appointments.filter((a) => a.type === 'paid' && (a.status !== 'cancelled' || (a.deposit_cents || 0) > 0)),
    [appointments]
  );

  const paidItems = useMemo(
    () => payableAppointments.filter((a) => a.status !== 'cancelled' && (a.payment_status === 'paid' || a.payment_status === 'deposit_paid')),
    [payableAppointments]
  );
  const unpaidItems = useMemo(
    () =>
      payableAppointments.filter(
        (a) =>
          a.status !== 'cancelled' &&
          (a.payment_status === 'unpaid' ||
            (a.payment_status === 'deposit_paid' && Math.max(0, (a.amount_cents || 0) - paidSoFarCents(a)) > 0))
      ),
    [payableAppointments]
  );
  const cancelledItems = useMemo(
    () => payableAppointments.filter((a) => a.status === 'cancelled'),
    [payableAppointments]
  );

  const pendingInvoices = useMemo(
    () => invoices.filter((i) => i.status === 'pending' || i.status === 'overdue'),
    [invoices]
  );
  const paidInvoices = useMemo(() => invoices.filter((i) => i.status === 'paid'), [invoices]);
  const cancelledInvoices = useMemo(() => invoices.filter((i) => i.status === 'cancelled'), [invoices]);

  const filteredInvoices = useMemo(() => {
    if (filter === 'unpaid') return pendingInvoices;
    if (filter === 'paid') return paidInvoices;
    if (filter === 'cancelled') return cancelledInvoices;
    return invoices;
  }, [filter, pendingInvoices, paidInvoices, cancelledInvoices, invoices]);

  const totalPaidCents = useMemo(() => {
    const invSum = paidInvoices.reduce((acc, i) => acc + (i.amount_cents || 0), 0);
    // Soma apenas agendamentos pagos que ainda não constam na lista de cobranças sincronizadas
    const nonDupAppts = paidItems.filter((a) => {
      const paidCents = paidSoFarCents(a);
      return !paidInvoices.some(
        (inv) => inv.amount_cents === paidCents && inv.provider_name.toLowerCase().includes(a.service_name.toLowerCase())
      );
    });
    return invSum + nonDupAppts.reduce((acc, a) => acc + paidSoFarCents(a), 0);
  }, [paidItems, paidInvoices]);
  const totalUnpaidCents = useMemo(
    () =>
      payableAppointments
        .filter((a) => a.status !== 'cancelled')
        .reduce((acc, a) => acc + Math.max(0, (a.amount_cents || 0) - paidSoFarCents(a)), 0) +
      pendingInvoices.reduce((acc, i) => acc + (i.amount_cents || 0), 0),
    [payableAppointments, pendingInvoices]
  );

  const filtered = useMemo(() => {
    if (filter === 'paid') return paidItems;
    if (filter === 'unpaid') return unpaidItems;
    if (filter === 'cancelled') return cancelledItems;
    return payableAppointments;
  }, [payableAppointments, paidItems, unpaidItems, cancelledItems, filter]);

  const handleConfirmPayment = async (
    appt: Appointment,
    method: 'pix' | 'card',
    kind: 'deposit' | 'full' = 'full'
  ) => {
    setBusy(true);
    try {
      await backend.markAppointmentPaid(appt.id, method, kind);
      setPayModalAppt(null);
      setPaymentMessage(
        kind === 'deposit'
          ? 'Pagamento do sinal (30%) confirmado! Estamos ansiosos para realizar o seu atendimento!'
          : `Pagamento confirmado! ${clinicName} agradece a preferência!`
      );
      await onRefresh();
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyInvoice = async (inv: AsaasInvoice) => {
    setSyncingInvId(inv.id);
    try {
      const synced = await asaasService.syncChargeStatus(inv.asaas_payment_id);
      if (synced.localStatus !== inv.status) {
        await backend.updateAsaasInvoiceStatus(inv.id, synced.localStatus);
        if (synced.localStatus === 'paid') {
          setPaymentMessage(`Pagamento confirmado! ${clinicName} agradece a preferência!`);
        }
      }
      await loadInvoices();
    } finally {
      setSyncingInvId(null);
    }
  };

  return (
    <div className="space-y-4">
      {/* 3 KPI Stat Cards */}
      <div className="grid grid-cols-3 gap-2.5">
        <div
          className="rounded-[20px] border py-3.5 px-2 text-center"
          style={{
            backgroundColor: 'var(--surface)',
            borderColor: 'var(--border)',
            boxShadow: '0 4px 16px rgba(20, 17, 15, 0.04)',
          }}
        >
          <p className="text-[15px] font-extrabold leading-none truncate">
            {formatMoney(totalPaidCents)}
          </p>
          <p className="mt-1.5 text-[11px] font-medium opacity-60">
            {isStaffOrAdmin ? 'Recebido' : 'Total pago'}
          </p>
        </div>

        <div
          className="rounded-[20px] border py-3.5 px-2 text-center"
          style={{
            backgroundColor: 'var(--surface)',
            borderColor: 'var(--border)',
            boxShadow: '0 4px 16px rgba(20, 17, 15, 0.04)',
          }}
        >
          <p className="text-[15px] font-extrabold leading-none truncate">
            {isStaffOrAdmin ? formatMoney(totalUnpaidCents) : unpaidItems.length}
          </p>
          <p className="mt-1.5 text-[11px] font-medium opacity-60">
            {isStaffOrAdmin ? 'A receber' : 'Pendentes'}
          </p>
        </div>

        <div
          className="rounded-[20px] border py-3.5 px-2 text-center"
          style={{
            backgroundColor: 'var(--surface)',
            borderColor: 'var(--border)',
            boxShadow: '0 4px 16px rgba(20, 17, 15, 0.04)',
          }}
        >
          <p className="text-[20px] font-extrabold leading-none">
            {isStaffOrAdmin ? payableAppointments.length : paidItems.length}
          </p>
          <p className="mt-1.5 text-[11px] font-medium opacity-60">
            {isStaffOrAdmin ? 'Lançamentos' : 'Recibos'}
          </p>
        </div>
      </div>

      {/* Filtros horizontais: Pendentes / Pagos / Cancelados / Todos */}
      <div className="no-scrollbar grid grid-cols-4 gap-1.5">
        {[
          { id: 'unpaid', label: `Pendentes (${unpaidItems.length + pendingInvoices.length})` },
          { id: 'paid', label: `Pagos (${paidItems.length + paidInvoices.length})` },
          { id: 'cancelled', label: `Cancelados (${cancelledItems.length + cancelledInvoices.length})` },
          { id: 'all', label: `Todos (${payableAppointments.length + invoices.length})` },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilter(tab.id as typeof filter)}
            className="rounded-full px-2 py-1.5 text-[10.5px] font-bold border transition truncate"
            style={
              filter === tab.id
                ? { backgroundColor: 'var(--brand-dark)', color: '#fff', borderColor: 'var(--brand-dark)' }
                : { backgroundColor: 'var(--surface)', color: 'var(--text)', borderColor: 'var(--border)' }
            }
          >
            {tab.label}
          </button>
        ))}
      </div>

      {paymentMessage && (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-center text-xs font-extrabold text-emerald-900">
          {paymentMessage}
        </div>
      )}

      {/* Cobranças (PIX / Boleto / Cartão) */}
      {isStaffOrAdmin && filteredInvoices.length > 0 && (
        <div className="space-y-2.5">
          {filteredInvoices.map((inv) => {
            const badge =
              inv.status === 'paid'
                ? { label: 'Pago', bg: '#E3F7ED', color: '#166534' }
                : inv.status === 'cancelled'
                  ? { label: 'Cancelado', bg: '#FFE4E6', color: '#BE123C' }
                  : { label: 'Aguardando pagamento', bg: '#FEF3C7', color: '#92400E' };
            const cleanFull = inv.provider_name.replace(/\s*\((Asaas|Sandbox)\)/gi, '').trim();
            const [servicePart, payerPart] = cleanFull.includes(' • ')
              ? cleanFull.split(' • ')
              : [cleanFull, 'Cliente'];
            const showCode =
              inv.status !== 'paid' &&
              inv.digitable_line &&
              !/asaas\.com/i.test(inv.digitable_line);

            return (
              <article
                key={`inv-${inv.id}`}
                className="rounded-[22px] border p-4 space-y-2.5"
                style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    {isSuperAdminRole(user.role) && (
                      <span className="inline-block mb-1 rounded-full bg-slate-100 px-2 py-0.5 font-mono text-[9.5px] font-bold text-slate-600">
                        ID Pagamento: #{inv.id}
                      </span>
                    )}
                    <p className="text-xs font-extrabold truncate">{servicePart}</p>
                    <p className="text-[10.5px] opacity-65 truncate">
                      Pagador: <strong>{payerPart}</strong>
                    </p>
                  </div>
                  <span
                    className="shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-extrabold"
                    style={{ backgroundColor: badge.bg, color: badge.color }}
                  >
                    {badge.label}
                  </span>
                </div>

                <div className="flex items-center justify-between text-xs">
                  <span className="opacity-65">
                    {inv.status === 'paid'
                      ? `Pago em ${formatDateTimeBR(inv.paid_at || inv.created_at)}`
                      : `Vencimento: ${formatDateBR(inv.due_date)}`}
                  </span>
                  <span className="text-sm font-extrabold">{formatMoney(inv.amount_cents)}</span>
                </div>

                {showCode && (
                  <div className="rounded-xl bg-slate-50 px-2.5 py-1.5 text-[10px] font-mono text-slate-600 flex items-center justify-between gap-2">
                    <span className="truncate">{inv.digitable_line}</span>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(inv.digitable_line);
                        setPaymentMessage('Código copiado!');
                      }}
                      className="shrink-0 text-slate-700 hover:text-black"
                      title="Copiar código"
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                  {inv.status === 'paid' ? (
                    <button
                      type="button"
                      onClick={() => setReceiptInvoice(inv)}
                      className="inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 text-[10.5px] font-extrabold bg-white hover:bg-slate-50"
                      style={{ borderColor: 'var(--border)' }}
                    >
                      <Receipt className="h-3.5 w-3.5" />
                      Ver comprovante
                    </button>
                  ) : inv.status !== 'cancelled' ? (
                    <button
                      type="button"
                      disabled={syncingInvId === inv.id}
                      onClick={() => handleVerifyInvoice(inv)}
                      className="inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-[10.5px] font-extrabold text-white"
                      style={{ backgroundColor: 'var(--brand-dark)' }}
                    >
                      <RefreshCw className={`h-3 w-3 ${syncingInvId === inv.id ? 'animate-spin' : ''}`} />
                      {syncingInvId === inv.id ? 'Verificando...' : 'Verificar Pagamento'}
                    </button>
                  ) : null}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {filtered.length === 0 && (!isStaffOrAdmin || filteredInvoices.length === 0) ? (
        <div
          className="rounded-[24px] border p-8 text-center"
          style={{
            backgroundColor: 'var(--surface)',
            borderColor: 'var(--border)',
            boxShadow: '0 6px 22px rgba(20, 17, 15, 0.045)',
          }}
        >
          <p className="text-xs font-bold">Nenhum pagamento registrado ainda.</p>
          <p className="text-[11px] opacity-65 mt-1">
            Pagamentos de tratamentos agendados aparecerão aqui com comprovante.
          </p>
        </div>
      ) : (
        <div className="space-y-3.5">
          {filtered.map((appt) => {
            const isFullPaid = appt.payment_status === 'paid';
            const isDepositPaid = appt.payment_status === 'deposit_paid';
            const isPaidAny = isFullPaid || isDepositPaid;
            const remainingCents = Math.max(0, (appt.amount_cents || 0) - paidSoFarCents(appt));
            const effCredit = getEffectiveCreditStatus(appt);
            const methodLabel =
              appt.payment_method === 'pix'
                ? 'Pix'
                : appt.payment_method === 'card'
                  ? 'Cartão'
                  : 'A definir';

            const badge =
              appt.status === 'cancelled'
                ? effCredit === 'available'
                  ? { label: `Crédito ${formatMoney(appt.deposit_cents)}`, bg: '#FEF3C7', color: '#92400E', check: false }
                  : effCredit === 'used'
                    ? { label: 'Crédito utilizado', bg: '#E3F7ED', color: '#166534', check: true }
                    : { label: 'Prazo encerrado', bg: '#FFE4E6', color: '#BE123C', check: false }
                : isFullPaid
                  ? { label: `Pago total via ${methodLabel}`, bg: '#E3F7ED', color: '#166534', check: true }
                  : isDepositPaid
                    ? { label: `Sinal 30% pago via ${methodLabel}`, bg: '#E3F7ED', color: '#166534', check: true }
                    : { label: 'Aguardando sinal (30%)', bg: '#FEF3C7', color: '#92400E', check: false };

            return (
              <article
                key={appt.id}
                className="rounded-[24px] border p-5 space-y-3.5"
                style={{
                  backgroundColor: 'var(--surface)',
                  borderColor: 'var(--border)',
                  boxShadow: '0 6px 22px rgba(20, 17, 15, 0.045)',
                }}
              >
                <div className="flex items-center justify-center gap-2 flex-wrap">
                  <span
                    className="rounded-full px-3 py-1 text-[11px] font-bold"
                    style={{
                      backgroundColor: appt.category_color ? `${appt.category_color}1D` : '#F3ECFF',
                      color: appt.category_color || '#6D28D9',
                    }}
                  >
                    {appt.category_name}
                  </span>

                  <span
                    className="inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-bold"
                    style={{ backgroundColor: badge.bg, color: badge.color }}
                  >
                    {badge.check && <Check className="h-3 w-3 stroke-[2.5]" />}
                    {badge.label}
                  </span>
                </div>

                {isSuperAdminRole(user.role) && (
                  <div className="flex justify-center">
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 font-mono text-[9.5px] font-bold text-slate-600">
                      ID Pagamento/Agenda: #{appt.id}
                    </span>
                  </div>
                )}
                <h3 className="text-[16px] font-extrabold text-center leading-snug">
                  {appt.service_name}
                </h3>

                <div
                  className="rounded-[18px] border px-4 py-1 divide-y text-xs"
                  style={{
                    backgroundColor: 'var(--bg)',
                    borderColor: 'var(--border)',
                  }}
                >
                  <div
                    className="flex items-center justify-between gap-2 py-2.5"
                    style={{ borderColor: 'var(--border)' }}
                  >
                    <span className="opacity-60">Data e horário</span>
                    <span className="font-bold">
                      {formatDateBR(appt.date)} · {appt.start_time}
                    </span>
                  </div>

                  {isStaffOrAdmin && (
                    <div
                      className="flex items-center justify-between gap-2 py-2.5"
                      style={{ borderColor: 'var(--border)' }}
                    >
                      <span className="opacity-60">Cliente</span>
                      <span className="font-bold text-right">{appt.client_name}</span>
                    </div>
                  )}

                  <div
                    className="flex items-center justify-between gap-2 py-2.5"
                    style={{ borderColor: 'var(--border)' }}
                  >
                    <span className="opacity-60">Forma</span>
                    <span className="font-bold">{methodLabel}</span>
                  </div>

                  <div
                    className="flex items-center justify-between gap-2 py-2.5"
                    style={{ borderColor: 'var(--border)' }}
                  >
                    <span className="opacity-60">Valor total</span>
                    <span className="font-bold">{formatMoney(appt.amount_cents)}</span>
                  </div>

                  {isDepositPaid && (
                    <>
                      <div
                        className="flex items-center justify-between gap-2 py-2.5"
                        style={{ borderColor: 'var(--border)' }}
                      >
                        <span className="opacity-60">Sinal pago (30%)</span>
                        <span className="font-extrabold" style={{ color: 'var(--brand-accent)' }}>
                          {formatMoney(appt.deposit_cents)}
                        </span>
                      </div>
                      {appt.status !== 'cancelled' && (
                        <div
                          className="flex items-center justify-between gap-2 py-2.5"
                          style={{ borderColor: 'var(--border)' }}
                        >
                          <span className="opacity-60">Restante (70%)</span>
                          <span className="font-bold">{formatMoney(remainingCents)}</span>
                        </div>
                      )}
                    </>
                  )}

                  {appt.status === 'cancelled' && appt.reschedule_deadline && effCredit === 'available' && (
                    <div
                      className="flex items-center justify-between gap-2 py-2.5"
                      style={{ borderColor: 'var(--border)' }}
                    >
                      <span className="opacity-60">Remarcar até</span>
                      <span className="font-bold">{formatDateTimeBR(appt.reschedule_deadline)}</span>
                    </div>
                  )}
                </div>

                <div className="pt-0.5 space-y-2">
                  {appt.status !== 'cancelled' && isDepositPaid && isStaffOrAdmin && remainingCents > 0 && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleConfirmPayment(appt, appt.payment_method || 'pix', 'full')}
                      className="brand-btn w-full inline-flex items-center justify-center gap-1.5 rounded-2xl py-3 text-xs font-extrabold"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Confirmar restante ({formatMoney(remainingCents)})
                    </button>
                  )}

                  {isPaidAny ? (
                    <button
                      type="button"
                      onClick={() => setReceiptAppt(appt)}
                      className="brand-btn-dark w-full inline-flex items-center justify-center gap-1.5 rounded-2xl py-3 text-xs font-extrabold"
                    >
                      <Receipt className="h-3.5 w-3.5" />
                      {isDepositPaid ? 'Ver comprovante do sinal' : 'Ver comprovante'}
                    </button>
                  ) : isStaffOrAdmin ? (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleConfirmPayment(appt, 'pix', 'full')}
                      className="brand-btn w-full inline-flex items-center justify-center gap-1.5 rounded-2xl py-3 text-xs font-extrabold"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Confirmar recebimento
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setChosenMethod('pix');
                        setPayModalAppt(appt);
                      }}
                      className="brand-btn w-full inline-flex items-center justify-center gap-1.5 rounded-2xl py-3 text-xs font-extrabold"
                    >
                      <QrCode className="h-3.5 w-3.5" />
                      Pagar sinal 30% ({formatMoney(calcDepositCents(appt.amount_cents))})
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Modal de Pagamento */}
      {payModalAppt && (
        <div className="fixed inset-0 z-[75] flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-[380px] rounded-[24px] bg-white p-5 text-slate-900 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-sm font-extrabold">Pagar Sinal de 30%</h3>
                <p className="text-xs text-slate-500">
                  {payModalAppt.service_name} · Sinal {formatMoney(calcDepositCents(payModalAppt.amount_cents))} (Total{' '}
                  {formatMoney(payModalAppt.amount_cents)})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPayModalAppt(null)}
                className="rounded-full p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setChosenMethod('pix')}
                className="flex items-center justify-center gap-1.5 rounded-xl border py-2.5 text-xs font-bold"
                style={
                  chosenMethod === 'pix'
                    ? { borderColor: 'var(--brand-primary)', backgroundColor: 'var(--brand-soft)' }
                    : { borderColor: '#e2e8f0' }
                }
              >
                <QrCode className="h-4 w-4" />
                Pix
              </button>
              <button
                type="button"
                onClick={() => setChosenMethod('card')}
                className="flex items-center justify-center gap-1.5 rounded-xl border py-2.5 text-xs font-bold"
                style={
                  chosenMethod === 'card'
                    ? { borderColor: 'var(--brand-primary)', backgroundColor: 'var(--brand-soft)' }
                    : { borderColor: '#e2e8f0' }
                }
              >
                <CreditCard className="h-4 w-4" />
                Cartão
              </button>
            </div>

            {chosenMethod === 'pix' && (
              <div className="rounded-2xl bg-slate-50 p-4 text-center border border-slate-200">
                <div className="mx-auto flex h-24 w-24 items-center justify-center rounded-2xl bg-white border border-slate-200">
                  <QrCode className="h-16 w-16 text-slate-800" />
                </div>
                <p className="mt-2.5 text-xs font-bold">
                  Sinal 30%: {formatMoney(calcDepositCents(payModalAppt.amount_cents))}
                </p>
                <p className="mt-1 text-[10px] text-slate-500 break-all bg-white rounded-lg p-2 border border-slate-100">
                  00020126580014BR.GOV.BCB.PIX0136wb-studio-beleza-pix
                </p>
              </div>
            )}

            <button
              type="button"
              disabled={busy}
              onClick={() => handleConfirmPayment(payModalAppt, chosenMethod, 'deposit')}
              className="brand-btn w-full rounded-2xl py-3 text-xs font-extrabold"
            >
              {busy ? 'Confirmando...' : `Confirmar sinal 30% (${chosenMethod === 'pix' ? 'Pix' : 'Cartão'})`}
            </button>
          </div>
        </div>
      )}

      {/* Modal de Comprovante */}
      {receiptAppt && (
        <div className="fixed inset-0 z-[75] flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-[360px] rounded-[24px] bg-white p-5 text-slate-900 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                <h3 className="text-sm font-extrabold">Comprovante de Pagamento</h3>
              </div>
              <button
                type="button"
                onClick={() => setReceiptAppt(null)}
                className="rounded-full p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="rounded-2xl bg-slate-50 p-4 space-y-2 text-xs border border-slate-100">
              <p className="font-extrabold text-center text-slate-800">{clinicName}</p>
              <div className="flex justify-between pt-2 border-t border-slate-200">
                <span className="text-slate-500">Protocolo</span>
                <span className="font-bold">#{receiptAppt.id}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Serviço</span>
                <span className="font-bold text-right">{receiptAppt.service_name}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Cliente</span>
                <span className="font-bold text-right">{receiptAppt.client_name}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Data</span>
                <span className="font-bold">{formatDateBR(receiptAppt.date)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Pagamento</span>
                <span className="font-bold uppercase">{receiptAppt.payment_method || 'Pix'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Valor do serviço</span>
                <span className="font-bold">{formatMoney(receiptAppt.amount_cents)}</span>
              </div>
              <div className="flex justify-between pt-2 border-t border-slate-200 text-sm">
                <span className="font-bold">
                  {receiptAppt.payment_status === 'deposit_paid' ? 'Sinal pago (30%)' : 'Valor pago'}
                </span>
                <span className="font-extrabold text-emerald-700">
                  {formatMoney(paidSoFarCents(receiptAppt))}
                </span>
              </div>
              {receiptAppt.payment_status === 'deposit_paid' && receiptAppt.status !== 'cancelled' && (
                <div className="flex justify-between text-xs">
                  <span className="text-slate-500">Restante no atendimento (70%)</span>
                  <span className="font-bold">
                    {formatMoney(Math.max(0, receiptAppt.amount_cents - receiptAppt.deposit_cents))}
                  </span>
                </div>
              )}
              <p className="pt-2 border-t border-slate-200 text-center text-[11px] font-extrabold text-emerald-700">
                {receiptAppt.payment_status === 'deposit_paid'
                  ? 'Estamos ansiosos para realizar o seu atendimento!'
                  : `${clinicName} agradece a preferência!`}
              </p>
            </div>

            <button
              type="button"
              onClick={() => setReceiptAppt(null)}
              className="brand-btn-dark w-full rounded-2xl py-2.5 text-xs font-bold"
            >
              Fechar comprovante
            </button>
          </div>
        </div>
      )}

      {/* Modal de Comprovante de Cobrança */}
      {receiptInvoice && (() => {
        const cleanFull = receiptInvoice.provider_name.replace(/\s*\((Asaas|Sandbox)\)/gi, '').trim();
        const [servicePart, payerPart] = cleanFull.includes(' • ')
          ? cleanFull.split(' • ')
          : [cleanFull, 'Cliente'];
        return (
          <div className="fixed inset-0 z-[75] flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm">
            <div className="w-full max-w-[360px] rounded-[24px] bg-white p-5 text-slate-900 shadow-2xl space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                  <h3 className="text-sm font-extrabold">Comprovante de Pagamento</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setReceiptInvoice(null)}
                  className="rounded-full p-1 text-slate-400 hover:bg-slate-100"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="rounded-2xl bg-slate-50 p-4 space-y-2 text-xs border border-slate-100">
                <p className="font-extrabold text-center text-slate-800">{clinicName}</p>
                <div className="flex justify-between pt-2 border-t border-slate-200 gap-2">
                  <span className="text-slate-500">Pagador</span>
                  <span className="font-bold text-right">{payerPart}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">Serviço</span>
                  <span className="font-bold text-right">{servicePart}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">Data e hora</span>
                  <span className="font-bold">{formatDateTimeBR(receiptInvoice.paid_at || receiptInvoice.created_at)}</span>
                </div>
                <div className="flex justify-between pt-2 border-t border-slate-200 text-sm">
                  <span className="font-bold">Valor pago</span>
                  <span className="font-extrabold text-emerald-700">{formatMoney(receiptInvoice.amount_cents)}</span>
                </div>
                <p className="pt-2 border-t border-slate-200 text-center text-[11px] font-extrabold text-emerald-700">
                  {servicePart.toLowerCase().includes('sinal')
                    ? 'Estamos ansiosos para realizar o seu atendimento!'
                    : `${clinicName} agradece a preferência!`}
                </p>
              </div>

              <button
                type="button"
                onClick={() => setReceiptInvoice(null)}
                className="brand-btn-dark w-full rounded-2xl py-2.5 text-xs font-bold"
              >
                Fechar comprovante
              </button>
            </div>
          </div>
        );
      })()}

      {/* Visualizador de PDF do Boleto dentro do próprio Gendlez */}
      {pdfViewer && (
        <div className="fixed inset-0 z-[80] bg-black/70 backdrop-blur-xs flex items-center justify-center p-3">
          <div
            className="w-full max-w-[440px] h-[85dvh] rounded-[26px] border p-4 flex flex-col gap-3 shadow-2xl"
            style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-wider opacity-60">Boleto Bancário</p>
                <h3 className="text-xs font-extrabold truncate">{pdfViewer.title}</h3>
              </div>
              <button
                type="button"
                onClick={() => setPdfViewer(null)}
                className="h-8 w-8 rounded-full border bg-white flex items-center justify-center shrink-0"
                style={{ borderColor: 'var(--border)' }}
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {pdfViewer.line && (
              <div
                className="rounded-xl bg-white border px-3 py-2 flex items-center justify-between gap-2 text-[10.5px] font-mono"
                style={{ borderColor: 'var(--border)' }}
              >
                <span className="truncate">{pdfViewer.line}</span>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(pdfViewer.line || '');
                    setPaymentMessage('Linha digitável copiada!');
                  }}
                  className="shrink-0 font-bold text-slate-800 inline-flex items-center gap-1"
                >
                  <Copy className="h-3.5 w-3.5" />
                  Copiar
                </button>
              </div>
            )}

            <div className="flex-1 rounded-2xl overflow-hidden border bg-white" style={{ borderColor: 'var(--border)' }}>
              <iframe src={pdfViewer.url} title={pdfViewer.title} className="w-full h-full border-0" />
            </div>

            <a
              href={pdfViewer.url}
              target="_blank"
              rel="noopener noreferrer"
              className="brand-btn w-full rounded-2xl py-2.5 text-xs font-extrabold inline-flex items-center justify-center gap-1.5"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Baixar / Abrir PDF em nova aba
            </a>
          </div>
        </div>
      )}
    </div>
  );
}
