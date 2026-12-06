import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  ExternalLink,
  FileText,
  FlaskConical,
  Loader2,
  Plus,
  QrCode,
  RefreshCw,
  ShieldCheck,
  TrendingUp,
} from 'lucide-react';
import { asaasService, type AsaasBillingType, type AsaasChargeResponse } from '../../infrastructure/asaasService';
import { backend } from '../../infrastructure/backend';
import {
  formatDateBR,
  formatMoney,
  type AsaasInvoice,
  type AsaasInvoiceStatus,
  type User,
} from '../../domain/types';

const CHARGE_CACHE_KEY = 'gendlez_asaas_charge_cache_v1';
const ACTIVE_CHECKOUT_KEY = 'gendlez_asaas_active_checkout_v1';

function readChargeCache(): Record<string, Partial<AsaasChargeResponse>> {
  try {
    return JSON.parse(localStorage.getItem(CHARGE_CACHE_KEY) || '{}') as Record<string, Partial<AsaasChargeResponse>>;
  } catch {
    return {};
  }
}

function saveChargeCache(id: string, data: Partial<AsaasChargeResponse>) {
  try {
    const cache = readChargeCache();
    cache[id] = data;
    localStorage.setItem(CHARGE_CACHE_KEY, JSON.stringify(cache));
  } catch {
    // ignore
  }
}

function readActiveCheckout(): AsaasChargeResponse | null {
  try {
    const raw = localStorage.getItem(ACTIVE_CHECKOUT_KEY);
    return raw ? (JSON.parse(raw) as AsaasChargeResponse) : null;
  } catch {
    return null;
  }
}

function writeActiveCheckout(charge: AsaasChargeResponse | null) {
  try {
    if (!charge) localStorage.removeItem(ACTIVE_CHECKOUT_KEY);
    else localStorage.setItem(ACTIVE_CHECKOUT_KEY, JSON.stringify(charge));
  } catch {
    // ignore
  }
}

export function MonthlyRevenuePage() {
  const currentMonth = new Date().toISOString().slice(0, 7);
  const [selectedMonth, setSelectedMonth] = useState(currentMonth);
  const [invoiceTab, setInvoiceTab] = useState<'pending' | 'paid' | 'all'>('pending');
  const [invoices, setInvoices] = useState<AsaasInvoice[]>([]);
  const [providers, setProviders] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [syncingAll, setSyncingAll] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [monthlyFeeReais, setMonthlyFeeReais] = useState('99.90');
  const [dueDay, setDueDay] = useState('10');
  const [feedback, setFeedback] = useState('');
  const [chargeCache, setChargeCache] = useState<Record<string, Partial<AsaasChargeResponse>>>(() =>
    readChargeCache()
  );

  // Cobrança ativa (fica aberta na tela até webhook/API do Asaas confirmar recebimento)
  const [activeCheckout, setActiveCheckout] = useState<AsaasChargeResponse | null>(() => readActiveCheckout());
  const [checkingActive, setCheckingActive] = useState(false);

  // Gerador Asaas Sandbox (PIX R$ 0,01 / Boleto R$ 3,00 / Cartão)
  const [testType, setTestType] = useState<AsaasBillingType>('PIX');
  const [testValue, setTestValue] = useState('0.01');
  const [testLoading, setTestLoading] = useState(false);
  const [testError, setTestError] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [invList, allProfiles] = await Promise.all([
        backend.getAsaasInvoices().catch(() => [] as AsaasInvoice[]),
        backend.getAllProfiles().catch(() => [] as User[]),
      ]);
      setInvoices(invList);
      setProviders(allProfiles.filter((p) => p.role === 'admin' || p.role === 'super_admin'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const monthInvoices = useMemo(
    () => invoices.filter((i) => i.reference_month === selectedMonth),
    [invoices, selectedMonth]
  );

  const pendingInvoices = useMemo(
    () => monthInvoices.filter((i) => i.status === 'pending' || i.status === 'overdue'),
    [monthInvoices]
  );

  const paidInvoices = useMemo(() => monthInvoices.filter((i) => i.status === 'paid'), [monthInvoices]);

  const displayedInvoices = useMemo(() => {
    if (invoiceTab === 'pending') return pendingInvoices;
    if (invoiceTab === 'paid') return paidInvoices;
    return monthInvoices;
  }, [invoiceTab, pendingInvoices, paidInvoices, monthInvoices]);

  const summary = useMemo(() => {
    let paidCents = 0;
    let pendingCents = 0;
    let overdueCents = 0;
    const byDueDate: Record<string, { date: string; totalCents: number; paidCents: number; count: number }> = {};

    for (const inv of monthInvoices) {
      if (inv.status === 'paid') paidCents += inv.amount_cents;
      else if (inv.status === 'overdue') overdueCents += inv.amount_cents;
      else if (inv.status === 'pending') pendingCents += inv.amount_cents;

      if (!byDueDate[inv.due_date]) {
        byDueDate[inv.due_date] = { date: inv.due_date, totalCents: 0, paidCents: 0, count: 0 };
      }
      byDueDate[inv.due_date].totalCents += inv.amount_cents;
      if (inv.status === 'paid') byDueDate[inv.due_date].paidCents += inv.amount_cents;
      byDueDate[inv.due_date].count += 1;
    }

    const totalExpectedCents = paidCents + pendingCents + overdueCents;
    const adherencePct = totalExpectedCents > 0 ? Math.round((paidCents / totalExpectedCents) * 100) : 0;

    return {
      paidCents,
      pendingCents,
      overdueCents,
      totalExpectedCents,
      adherencePct,
      projections: Object.values(byDueDate).sort((a, b) => a.date.localeCompare(b.date)),
    };
  }, [monthInvoices]);

  // Verifica o pagamento ativo tanto via banco (webhook) quanto via API Asaas a cada 5s
  const verifyActiveCheckout = useCallback(
    async (manual = false) => {
      if (!activeCheckout || activeCheckout.localStatus === 'paid' || activeCheckout.localStatus === 'cancelled') {
        return;
      }
      if (manual) setCheckingActive(true);
      try {
        // 1. Verifica se o webhook já atualizou no banco
        const freshList = await backend.getAsaasInvoices().catch(() => [] as AsaasInvoice[]);
        const dbMatch = freshList.find((i) => i.asaas_payment_id === activeCheckout.id);
        if (dbMatch && (dbMatch.status === 'paid' || dbMatch.status === 'cancelled')) {
          const updated: AsaasChargeResponse = {
            ...activeCheckout,
            localStatus: dbMatch.status,
            status: dbMatch.status === 'paid' ? 'RECEIVED' : 'REFUNDED',
          };
          setActiveCheckout(updated);
          writeActiveCheckout(updated);
          setInvoices(freshList);
          return;
        }

        // 2. Consulta direta na API Asaas (/api/asaas/payments?id=...)
        const synced = await asaasService.syncChargeStatus(activeCheckout.id);
        if (synced.localStatus !== activeCheckout.localStatus) {
          if (dbMatch) {
            await backend.updateAsaasInvoiceStatus(dbMatch.id, synced.localStatus);
          }
          const updated: AsaasChargeResponse = {
            ...activeCheckout,
            localStatus: synced.localStatus,
            status: synced.status,
          };
          setActiveCheckout(updated);
          writeActiveCheckout(updated);
          await loadData();
          if (synced.localStatus === 'paid') {
            setInvoiceTab('paid');
          }
        }
      } catch {
        // mantém aguardando confirmação do Asaas
      } finally {
        if (manual) setCheckingActive(false);
      }
    },
    [activeCheckout, loadData]
  );

  useEffect(() => {
    if (!activeCheckout || activeCheckout.localStatus === 'paid' || activeCheckout.localStatus === 'cancelled') {
      return;
    }
    const timer = setInterval(() => {
      verifyActiveCheckout(false);
    }, 5000);
    return () => clearInterval(timer);
  }, [activeCheckout, verifyActiveCheckout]);

  const syncPendingWithAsaas = useCallback(
    async (silent = false) => {
      const realPending = pendingInvoices.filter(
        (i) => i.asaas_payment_id.startsWith('pay_') && !i.asaas_payment_id.startsWith('pay_gendlez_')
      );
      if (realPending.length === 0) {
        if (!silent) setFeedback('Nenhuma cobrança real do Asaas pendente para validar.');
        return;
      }
      if (!silent) setSyncingAll(true);
      let confirmedCount = 0;
      try {
        for (const inv of realPending) {
          try {
            const synced = await asaasService.syncChargeStatus(inv.asaas_payment_id);
            if (synced.localStatus !== inv.status) {
              await backend.updateAsaasInvoiceStatus(inv.id, synced.localStatus);
              if (synced.localStatus === 'paid') confirmedCount += 1;
            }
          } catch {
            // continua validando
          }
        }
        await loadData();
        if (!silent) {
          setFeedback(
            confirmedCount > 0
              ? `${confirmedCount} cobrança(s) confirmada(s) como PAGA(S) pelo Asaas!`
              : 'Validação concluída: pagamentos ainda aguardando confirmação no Asaas.'
          );
        }
      } finally {
        if (!silent) setSyncingAll(false);
      }
    },
    [pendingInvoices, loadData]
  );

  useEffect(() => {
    const hasRealPending = pendingInvoices.some(
      (i) => i.asaas_payment_id.startsWith('pay_') && !i.asaas_payment_id.startsWith('pay_gendlez_')
    );
    if (!hasRealPending) return;
    const timer = setInterval(() => {
      syncPendingWithAsaas(true);
    }, 15000);
    return () => clearInterval(timer);
  }, [pendingInvoices, syncPendingWithAsaas]);

  const handleGenerateInvoices = async () => {
    setGenerating(true);
    setFeedback('');
    try {
      const amountCents = Math.max(100, Math.round(parseFloat(monthlyFeeReais.replace(',', '.') || '99.90') * 100));
      const dayNum = Math.min(28, Math.max(1, parseInt(dueDay || '10', 10)));
      const dueDate = `${selectedMonth}-${String(dayNum).padStart(2, '0')}`;
      const created = await backend.generateAsaasInvoicesForMonth({
        referenceMonth: selectedMonth,
        dueDate,
        amountCents,
        providers,
      });
      if (created.length === 0) {
        setFeedback('Todos os fornecedores já possuem cobrança gerada para este mês.');
      } else {
        setFeedback(`${created.length} cobrança(s) enviada(s) para a aba Pendentes.`);
        setInvoiceTab('pending');
      }
      await loadData();
    } finally {
      setGenerating(false);
    }
  };

  const handleSyncInvoiceWithAsaas = async (inv: AsaasInvoice) => {
    setBusyId(inv.id);
    setFeedback('');
    try {
      const synced = await asaasService.syncChargeStatus(inv.asaas_payment_id);
      if (synced.localStatus !== inv.status) {
        await backend.updateAsaasInvoiceStatus(inv.id, synced.localStatus);
      }
      setFeedback(
        synced.localStatus === 'paid'
          ? `Validado pelo Asaas: ${inv.provider_name} confirmado como PAGO!`
          : synced.localStatus === 'cancelled'
            ? `Cobrança ${inv.asaas_payment_id} foi estornada/cancelada no Asaas.`
            : `Validado no Asaas (${inv.asaas_payment_id}): status atual é ${synced.status}.`
      );
      await loadData();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Erro ao validar cobrança no Asaas.');
    } finally {
      setBusyId(null);
    }
  };

  const handleCreateSandboxTest = async () => {
    setTestLoading(true);
    setTestError('');
    setFeedback('');
    try {
      const val = parseFloat(testValue.replace(',', '.') || '0.01');
      const res = await asaasService.createCharge({
        billingType: testType,
        valueReais: val,
        description: `Cobrança Gendlez (${testType})`,
        customer: {
          name: 'Teste Sandbox Gendlez',
          email: 'moises.tafnes@gmail.com',
        },
      });

      saveChargeCache(res.id, res);
      setChargeCache(readChargeCache());
      await backend.saveAsaasInvoice({
        provider_id: null,
        provider_name: `Cobrança ${testType} (Asaas)`,
        provider_email: 'moises.tafnes@gmail.com',
        asaas_payment_id: res.id,
        reference_month: selectedMonth,
        amount_cents: Math.round(res.value * 100),
        due_date: res.dueDate || new Date().toISOString().slice(0, 10),
        status: res.localStatus,
        boleto_url: res.bankSlipUrl || res.invoiceUrl || '',
        digitable_line: res.identificationField || res.pixCopyPaste || res.id,
        paid_at: res.localStatus === 'paid' ? new Date().toISOString() : null,
      });

      setActiveCheckout(res);
      writeActiveCheckout(res);
      setInvoiceTab('pending');
      await loadData();
    } catch (err) {
      setTestError(err instanceof Error ? err.message : 'Erro ao gerar cobrança no Asaas.');
    } finally {
      setTestLoading(false);
    }
  };

  const statusBadge = (status: AsaasInvoiceStatus) => {
    switch (status) {
      case 'paid':
        return { label: 'Pago (Asaas)', cls: 'bg-emerald-100 text-emerald-800 border-emerald-200' };
      case 'overdue':
        return { label: 'Vencido', cls: 'bg-rose-100 text-rose-800 border-rose-200' };
      case 'cancelled':
        return { label: 'Estornado / Cancelado', cls: 'bg-slate-100 text-slate-600 border-slate-200' };
      default:
        return { label: 'Pendente Asaas', cls: 'bg-amber-100 text-amber-800 border-amber-200' };
    }
  };

  const maxBar = Math.max(1, summary.paidCents, summary.pendingCents, summary.overdueCents);

  return (
    <div className="space-y-4">
      {/* Resumo Mensal Clean */}
      <section
        className="rounded-[24px] border p-4 space-y-3.5 shadow-xs"
        style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <TrendingUp className="h-4 w-4" style={{ color: 'var(--brand-primary)' }} />
            <h2 className="text-xs font-extrabold uppercase tracking-wider">Rentabilidade Mensal</h2>
          </div>
          <input
            type="month"
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
            className="rounded-xl border px-2.5 py-1 text-xs font-bold bg-white"
            style={{ borderColor: 'var(--border)' }}
          />
        </div>

        <div className="grid grid-cols-3 gap-2">
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/75 p-3 text-center">
            <p className="text-[10px] font-bold uppercase text-emerald-800">Pago</p>
            <p className="mt-1 text-sm font-extrabold text-emerald-950">{formatMoney(summary.paidCents)}</p>
          </div>
          <div className="rounded-2xl border border-amber-200 bg-amber-50/75 p-3 text-center">
            <p className="text-[10px] font-bold uppercase text-amber-800">Pendente</p>
            <p className="mt-1 text-sm font-extrabold text-amber-950">{formatMoney(summary.pendingCents)}</p>
          </div>
          <div className="rounded-2xl border border-rose-200 bg-rose-50/75 p-3 text-center">
            <p className="text-[10px] font-bold uppercase text-rose-800">Vencido</p>
            <p className="mt-1 text-sm font-extrabold text-rose-950">{formatMoney(summary.overdueCents)}</p>
          </div>
        </div>

        <div className="rounded-2xl bg-white/80 border p-3 space-y-2" style={{ borderColor: 'var(--border)' }}>
          <div className="flex justify-between text-[11px] font-bold opacity-75">
            <span>Progresso de Recebimento</span>
            <span>{summary.adherencePct}% concluído</span>
          </div>
          {[
            { label: 'Recebido (Pago)', cents: summary.paidCents, color: '#059669' },
            { label: 'A Receber (Pendentes)', cents: summary.pendingCents, color: '#D97706' },
            { label: 'Em Atraso', cents: summary.overdueCents, color: '#E11D48' },
          ].map((row) => (
            <div key={row.label} className="space-y-1">
              <div className="flex justify-between text-[10.5px] font-semibold">
                <span>{row.label}</span>
                <span>{formatMoney(row.cents)}</span>
              </div>
              <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-500"
                  style={{
                    width: `${Math.max(row.cents > 0 ? 6 : 0, Math.round((row.cents / maxBar) * 100))}%`,
                    backgroundColor: row.color,
                  }}
                />
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Prospecção de datas de pagamento */}
      <section
        className="rounded-[24px] border p-4 space-y-2.5 shadow-xs"
        style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
      >
        <div className="flex items-center gap-2">
          <CalendarClock className="h-4 w-4" style={{ color: 'var(--brand-primary)' }} />
          <h3 className="text-xs font-extrabold uppercase tracking-wider">Prospecção de Pagamentos</h3>
        </div>
        {summary.projections.length === 0 ? (
          <p className="text-xs opacity-60">Nenhuma data prevista para {selectedMonth}.</p>
        ) : (
          <div className="space-y-1.5">
            {summary.projections.map((proj) => (
              <div
                key={proj.date}
                className="flex items-center justify-between rounded-xl border bg-white px-3 py-2 text-xs"
                style={{ borderColor: 'var(--border)' }}
              >
                <div>
                  <span className="font-extrabold">{formatDateBR(proj.date)}</span>
                  <span className="ml-2 text-[11px] opacity-60">{proj.count} cobrança(s)</span>
                </div>
                <div className="text-right">
                  <span className="font-extrabold">{formatMoney(proj.totalCents)}</span>
                  <span className="block text-[10px] text-emerald-700 font-semibold">
                    Pago: {formatMoney(proj.paidCents)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Gerador de Cobranças Asaas (PIX / Boleto / Cartão) */}
      <section
        className="rounded-[24px] border p-4 space-y-3 shadow-xs"
        style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
      >
        <div className="flex items-center gap-2">
          <FlaskConical className="h-4 w-4" style={{ color: 'var(--brand-primary)' }} />
          <h3 className="text-xs font-extrabold uppercase tracking-wider">Gerar Cobrança Asaas (PIX / Boleto / Cartão)</h3>
        </div>

        <div className="grid grid-cols-3 gap-1.5">
          {(
            [
              { id: 'PIX', label: 'PIX (R$ 0,01)', defaultVal: '0.01', icon: QrCode },
              { id: 'BOLETO', label: 'Boleto (R$ 3)', defaultVal: '3.00', icon: FileText },
              { id: 'CREDIT_CARD', label: 'Cartão', defaultVal: '5.00', icon: CreditCard },
            ] as const
          ).map((opt) => {
            const Icon = opt.icon;
            const active = testType === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  setTestType(opt.id);
                  setTestValue(opt.defaultVal);
                }}
                className="rounded-xl border py-2.5 px-2 text-[10.5px] font-bold flex items-center justify-center gap-1 transition"
                style={
                  active
                    ? { backgroundColor: 'var(--brand-dark)', color: '#fff', borderColor: 'var(--brand-dark)' }
                    : { backgroundColor: '#fff', borderColor: 'var(--border)' }
                }
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{opt.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex gap-2">
          <input
            type="text"
            value={testValue}
            onChange={(e) => setTestValue(e.target.value)}
            placeholder="Valor (ex: 0.01 ou 3.00)"
            className="flex-1 rounded-xl border bg-white px-3 py-2 text-xs font-bold"
            style={{ borderColor: 'var(--border)' }}
          />
          <button
            type="button"
            disabled={testLoading}
            onClick={handleCreateSandboxTest}
            className="brand-btn rounded-xl px-4 py-2 text-xs font-extrabold"
          >
            {testLoading ? 'Gerando...' : 'Gerar Cobrança'}
          </button>
        </div>

        {testError && (
          <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] font-semibold text-rose-700">
            {testError}
          </p>
        )}
      </section>

      {/* Cobranças com Aba Pendentes / Pagas / Todas */}
      <section
        className="rounded-[24px] border p-4 space-y-3 shadow-xs"
        style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Clock className="h-4 w-4" style={{ color: 'var(--brand-primary)' }} />
            <h3 className="text-xs font-extrabold uppercase tracking-wider">Cobranças Asaas</h3>
          </div>
          <button
            type="button"
            disabled={syncingAll}
            onClick={() => syncPendingWithAsaas(false)}
            className="inline-flex items-center gap-1 rounded-xl border px-2.5 py-1 text-[11px] font-bold bg-white hover:bg-slate-50"
            style={{ borderColor: 'var(--border)' }}
          >
            <RefreshCw className={`h-3 w-3 ${syncingAll || loading ? 'animate-spin' : ''}`} />
            Validar Pendentes
          </button>
        </div>

        <div
          className="grid grid-cols-3 rounded-2xl border p-1 gap-1 bg-white"
          style={{ borderColor: 'var(--border)' }}
        >
          {(
            [
              { id: 'pending', label: `Pendentes (${pendingInvoices.length})` },
              { id: 'paid', label: `Pagas (${paidInvoices.length})` },
              { id: 'all', label: `Todas (${monthInvoices.length})` },
            ] as const
          ).map((t) => {
            const active = invoiceTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setInvoiceTab(t.id)}
                className="rounded-xl py-2 text-[11px] font-extrabold transition"
                style={
                  active
                    ? { backgroundColor: 'var(--brand-dark)', color: '#fff' }
                    : { color: 'var(--text)', opacity: 0.7 }
                }
              >
                {t.label}
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="block text-[10px] font-bold opacity-65 mb-1">Mensalidade Fornecedor (R$)</label>
            <input
              type="text"
              value={monthlyFeeReais}
              onChange={(e) => setMonthlyFeeReais(e.target.value)}
              className="w-full rounded-xl border px-3 py-2 text-xs bg-white font-semibold"
              style={{ borderColor: 'var(--border)' }}
            />
          </div>
          <div>
            <label className="block text-[10px] font-bold opacity-65 mb-1">Dia Vencimento</label>
            <input
              type="number"
              min={1}
              max={28}
              value={dueDay}
              onChange={(e) => setDueDay(e.target.value)}
              className="w-full rounded-xl border px-3 py-2 text-xs bg-white font-semibold"
              style={{ borderColor: 'var(--border)' }}
            />
          </div>
        </div>

        <button
          type="button"
          disabled={generating}
          onClick={handleGenerateInvoices}
          className="brand-btn w-full rounded-2xl py-2.5 text-xs font-extrabold inline-flex items-center justify-center gap-1.5"
        >
          <Plus className="h-4 w-4" />
          {generating ? 'Gerando boletos no Asaas...' : `Gerar Mensalidades (${providers.length} fornecedor(es))`}
        </button>

        {feedback && (
          <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-[11px] font-bold text-emerald-800 text-center">
            {feedback}
          </p>
        )}

        <div className="space-y-2.5">
          {displayedInvoices.length === 0 ? (
            <p className="py-5 text-center text-xs opacity-60">
              {invoiceTab === 'pending'
                ? 'Nenhuma cobrança pendente neste mês.'
                : invoiceTab === 'paid'
                  ? 'Nenhuma cobrança confirmada como paga neste mês.'
                  : `Nenhuma cobrança registrada em ${selectedMonth}.`}
            </p>
          ) : (
            displayedInvoices.map((inv) => {
              const badge = statusBadge(inv.status);
              const cached = chargeCache[inv.asaas_payment_id];
              return (
                <div
                  key={inv.id}
                  className="rounded-2xl border bg-white p-3.5 space-y-2.5"
                  style={{ borderColor: 'var(--border)' }}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-extrabold truncate">{inv.provider_name}</p>
                      <p className="text-[10.5px] opacity-60 truncate">
                        {inv.asaas_payment_id} • {inv.provider_email}
                      </p>
                    </div>
                    <span className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[10px] font-extrabold ${badge.cls}`}>
                      {badge.label}
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-xs">
                    <span>
                      Vencimento: <strong>{formatDateBR(inv.due_date)}</strong>
                    </span>
                    <span className="text-sm font-extrabold">{formatMoney(inv.amount_cents)}</span>
                  </div>

                  {inv.digitable_line && (
                    <div className="rounded-xl bg-slate-50 px-2.5 py-1.5 text-[10px] font-mono text-slate-600 flex items-center justify-between gap-2">
                      <span className="truncate">{inv.digitable_line}</span>
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard?.writeText(inv.digitable_line);
                          setFeedback('Código copiado!');
                        }}
                        className="shrink-0 text-slate-700 hover:text-black"
                        title="Copiar código"
                      >
                        <Copy className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <div className="flex items-center gap-3">
                      {inv.boleto_url && (
                        <a
                          href={inv.boleto_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-700 underline"
                        >
                          <ExternalLink className="h-3 w-3" />
                          Abrir no Asaas
                        </a>
                      )}
                      {cached && inv.status !== 'paid' && inv.status !== 'cancelled' && (
                        <button
                          type="button"
                          onClick={() => {
                            const reopened: AsaasChargeResponse = {
                              id: inv.asaas_payment_id,
                              status: inv.status,
                              localStatus: inv.status,
                              billingType: cached.billingType || 'PIX',
                              value: inv.amount_cents / 100,
                              dueDate: inv.due_date,
                              invoiceUrl: cached.invoiceUrl || inv.boleto_url || '',
                              bankSlipUrl: cached.bankSlipUrl || inv.boleto_url || '',
                              identificationField: cached.identificationField || inv.digitable_line || '',
                              pixQrCodeBase64: cached.pixQrCodeBase64 || '',
                              pixCopyPaste: cached.pixCopyPaste || '',
                            };
                            setActiveCheckout(reopened);
                            writeActiveCheckout(reopened);
                          }}
                          className="inline-flex items-center gap-1 text-[11px] font-extrabold underline"
                          style={{ color: 'var(--brand-primary)' }}
                        >
                          <QrCode className="h-3 w-3" />
                          Ver QR / Pagar
                        </button>
                      )}
                    </div>

                    {inv.status !== 'paid' && inv.status !== 'cancelled' ? (
                      <button
                        type="button"
                        disabled={busyId === inv.id}
                        onClick={() => handleSyncInvoiceWithAsaas(inv)}
                        className="inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-[10.5px] font-extrabold text-white transition disabled:opacity-60"
                        style={{ backgroundColor: 'var(--brand-dark)' }}
                      >
                        <RefreshCw className={`h-3 w-3 ${busyId === inv.id ? 'animate-spin' : ''}`} />
                        {busyId === inv.id ? 'Validando...' : 'Validar no Asaas'}
                      </button>
                    ) : inv.status === 'paid' ? (
                      <span className="inline-flex items-center gap-1 text-[10.5px] font-bold text-emerald-700">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Confirmado pelo Asaas {inv.paid_at ? `em ${formatDateBR(inv.paid_at.slice(0, 10))}` : ''}
                      </span>
                    ) : (
                      <span className="text-[10.5px] font-bold text-rose-600">Estornado / Cancelado</span>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </section>

      {/* Modal Persistente de QR Code / Pagamento Asaas: só fecha após confirmação do Asaas */}
      {activeCheckout && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-center justify-center p-4">
          <div
            className="w-full max-w-[390px] rounded-[28px] border p-5 space-y-4 shadow-2xl"
            style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
          >
            {activeCheckout.localStatus === 'paid' ? (
              <div className="text-center space-y-3 py-3">
                <div className="mx-auto h-14 w-14 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center">
                  <CheckCircle2 className="h-8 w-8" />
                </div>
                <h3 className="text-base font-extrabold text-emerald-950">Pagamento Confirmado pelo Asaas!</h3>
                <p className="text-xs opacity-70">
                  Cobrança <strong>{activeCheckout.id}</strong> recebida com sucesso e movida para a aba{' '}
                  <strong>Pagas</strong>.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setActiveCheckout(null);
                    writeActiveCheckout(null);
                  }}
                  className="brand-btn w-full rounded-2xl py-3 text-xs font-extrabold"
                >
                  Concluir
                </button>
              </div>
            ) : activeCheckout.localStatus === 'cancelled' ? (
              <div className="text-center space-y-3 py-3">
                <div className="mx-auto h-14 w-14 rounded-full bg-rose-100 text-rose-700 flex items-center justify-center">
                  <AlertTriangle className="h-8 w-8" />
                </div>
                <h3 className="text-base font-extrabold text-rose-950">Pagamento Estornado / Cancelado</h3>
                <p className="text-xs opacity-70">
                  O Asaas informou o estorno ou cancelamento da cobrança <strong>{activeCheckout.id}</strong>. Qualquer
                  agendamento vinculado foi cancelado automaticamente.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setActiveCheckout(null);
                    writeActiveCheckout(null);
                  }}
                  className="w-full rounded-2xl bg-slate-900 text-white py-3 text-xs font-extrabold"
                >
                  Entendi
                </button>
              </div>
            ) : (
              <>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="h-4 w-4 text-emerald-700" />
                    <span className="text-[11px] font-extrabold uppercase tracking-wider">Pagamento Asaas</span>
                  </div>
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 text-amber-900 px-2.5 py-0.5 text-[10px] font-extrabold">
                    <Loader2 className="h-3 w-3 animate-spin" />
                    Aguardando Asaas
                  </span>
                </div>

                <div className="rounded-2xl bg-white border p-4 text-center space-y-3" style={{ borderColor: 'var(--border)' }}>
                  <p className="text-xs font-bold opacity-65">Valor a pagar</p>
                  <p className="text-2xl font-extrabold" style={{ color: 'var(--brand-dark)' }}>
                    {formatMoney(Math.round(activeCheckout.value * 100))}
                  </p>

                  {activeCheckout.pixQrCodeBase64 ? (
                    <div className="flex flex-col items-center gap-2.5 pt-1">
                      <div className="rounded-2xl border-2 border-slate-100 bg-white p-2 shadow-xs">
                        <img
                          src={`data:image/png;base64,${activeCheckout.pixQrCodeBase64}`}
                          alt="QR Code PIX Asaas"
                          className="h-44 w-44"
                        />
                      </div>
                      {activeCheckout.pixCopyPaste && (
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard?.writeText(activeCheckout.pixCopyPaste);
                            setFeedback('Código PIX Copia e Cola copiado!');
                          }}
                          className="inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold bg-slate-50 hover:bg-slate-100"
                          style={{ borderColor: 'var(--border)' }}
                        >
                          <Copy className="h-3.5 w-3.5" />
                          Copiar PIX Copia e Cola
                        </button>
                      )}
                    </div>
                  ) : activeCheckout.identificationField ? (
                    <div className="space-y-2">
                      <p className="text-[11px] font-bold opacity-65">Linha digitável do Boleto</p>
                      <p className="rounded-xl bg-slate-50 p-2.5 text-[10.5px] font-mono break-all">
                        {activeCheckout.identificationField}
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard?.writeText(activeCheckout.identificationField);
                          setFeedback('Linha digitável copiada!');
                        }}
                        className="inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 text-[11px] font-bold"
                        style={{ borderColor: 'var(--border)' }}
                      >
                        <Copy className="h-3 w-3" />
                        Copiar linha digitável
                      </button>
                    </div>
                  ) : null}

                  {(activeCheckout.bankSlipUrl || activeCheckout.invoiceUrl) && (
                    <a
                      href={activeCheckout.bankSlipUrl || activeCheckout.invoiceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-bold underline"
                      style={{ color: 'var(--brand-primary)' }}
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      Abrir Fatura / Boleto no Asaas
                    </a>
                  )}
                </div>

                <p className="text-[11px] text-center opacity-70 leading-relaxed">
                  Esta tela permanece aberta até o <strong>webhook / sistema Asaas</strong> confirmar o recebimento.
                  Verificando automaticamente a cada 5s...
                </p>

                <button
                  type="button"
                  disabled={checkingActive}
                  onClick={() => verifyActiveCheckout(true)}
                  className="brand-btn w-full rounded-2xl py-3 text-xs font-extrabold inline-flex items-center justify-center gap-1.5"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${checkingActive ? 'animate-spin' : ''}`} />
                  {checkingActive ? 'Consultando Asaas...' : 'Verificar Recebimento no Asaas'}
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
