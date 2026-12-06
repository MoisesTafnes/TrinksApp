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
  Loader2,
  Plus,
  QrCode,
  RefreshCw,
  ShieldCheck,
  TrendingUp,
  X,
} from 'lucide-react';
import { asaasService, type AsaasBillingType, type AsaasChargeResponse } from '../../infrastructure/asaasService';
import { backend } from '../../infrastructure/backend';
import {
  formatDateBR,
  formatMoney,
  paidSoFarCents,
  type Appointment,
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

function inferPaymentMethod(inv: AsaasInvoice, cached?: Partial<AsaasChargeResponse>): AsaasBillingType {
  if (cached?.billingType) return cached.billingType;
  const hay = `${inv.provider_name} ${inv.digitable_line}`.toUpperCase();
  if (hay.includes('PIX') || inv.digitable_line.startsWith('000201')) return 'PIX';
  if (hay.includes('CARTÃO') || hay.includes('CARTAO') || hay.includes('CREDIT_CARD')) return 'CREDIT_CARD';
  return 'BOLETO';
}

function methodLabel(m: AsaasBillingType): string {
  if (m === 'PIX') return 'PIX';
  if (m === 'CREDIT_CARD') return 'Cartão';
  return 'Boleto';
}

interface MonthlyRevenuePageProps {
  appointments?: Appointment[];
}

export function MonthlyRevenuePage({ appointments = [] }: MonthlyRevenuePageProps) {
  const currentMonth = new Date().toISOString().slice(0, 7);
  const [selectedMonth, setSelectedMonth] = useState(currentMonth);
  const [invoiceTab, setInvoiceTab] = useState<'pending' | 'paid' | 'cancelled' | 'all'>('pending');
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

  // Modal de PDF do Boleto dentro do próprio Gendlez
  const [pdfViewer, setPdfViewer] = useState<{ title: string; url: string; line?: string } | null>(null);

  // Cobrança ativa (fica aberta até confirmação do pagamento)
  const [activeCheckout, setActiveCheckout] = useState<AsaasChargeResponse | null>(() => readActiveCheckout());
  const [checkingActive, setCheckingActive] = useState(false);

  // Gerador de Cobranças (PIX / Boleto / Cartão)
  const [testType, setTestType] = useState<AsaasBillingType>('PIX');
  const [testValue, setTestValue] = useState('0.01');
  const [testLoading, setTestLoading] = useState(false);
  const [testError, setTestError] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [invList, allProfiles] = await Promise.all([
        backend.syncAllAsaasCharges().catch(() => [] as AsaasInvoice[]),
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
  const cancelledInvoices = useMemo(() => monthInvoices.filter((i) => i.status === 'cancelled'), [monthInvoices]);

  const displayedInvoices = useMemo(() => {
    if (invoiceTab === 'pending') return pendingInvoices;
    if (invoiceTab === 'paid') return paidInvoices;
    if (invoiceTab === 'cancelled') return cancelledInvoices;
    return monthInvoices;
  }, [invoiceTab, pendingInvoices, paidInvoices, cancelledInvoices, monthInvoices]);

  const summary = useMemo(() => {
    let paidCents = 0;
    let pendingCents = 0;
    let overdueCents = 0;
    let pixPaidCents = 0;
    let boletoPaidCents = 0;
    let cardPaidCents = 0;
    let pixPendingCents = 0;
    let boletoPendingCents = 0;
    let cardPendingCents = 0;

    const byDueDate: Record<string, { date: string; totalCents: number; paidCents: number; count: number }> = {};

    for (const inv of monthInvoices) {
      const m = inferPaymentMethod(inv, chargeCache[inv.asaas_payment_id]);

      if (inv.status === 'paid') {
        paidCents += inv.amount_cents;
        if (m === 'PIX') pixPaidCents += inv.amount_cents;
        else if (m === 'CREDIT_CARD') cardPaidCents += inv.amount_cents;
        else boletoPaidCents += inv.amount_cents;
      } else if (inv.status === 'overdue') {
        overdueCents += inv.amount_cents;
        if (m === 'PIX') pixPendingCents += inv.amount_cents;
        else if (m === 'CREDIT_CARD') cardPendingCents += inv.amount_cents;
        else boletoPendingCents += inv.amount_cents;
      } else if (inv.status === 'pending') {
        pendingCents += inv.amount_cents;
        if (m === 'PIX') pixPendingCents += inv.amount_cents;
        else if (m === 'CREDIT_CARD') cardPendingCents += inv.amount_cents;
        else boletoPendingCents += inv.amount_cents;
      }

      if (inv.status !== 'cancelled') {
        if (!byDueDate[inv.due_date]) {
          byDueDate[inv.due_date] = { date: inv.due_date, totalCents: 0, paidCents: 0, count: 0 };
        }
        byDueDate[inv.due_date].totalCents += inv.amount_cents;
        if (inv.status === 'paid') byDueDate[inv.due_date].paidCents += inv.amount_cents;
        byDueDate[inv.due_date].count += 1;
      }
    }

    // Soma saldos pendentes de agendamentos (ex.: 70% restantes do sinal ou não pagos)
    for (const appt of appointments) {
      if (appt.status === 'cancelled' || appt.type !== 'paid') continue;
      if (appt.date.slice(0, 7) !== selectedMonth) continue;
      const paidPart = paidSoFarCents(appt);
      const remaining = Math.max(0, (appt.amount_cents || 0) - paidPart);
      if (remaining > 0) {
        pendingCents += remaining;
      }
      // Se o sinal/pagamento prévio do agendamento não estiver na tabela de cobranças, soma no método correspondente
      const alreadyInInvoices = monthInvoices.some(
        (inv) =>
          inv.status === 'paid' &&
          inv.amount_cents === paidPart &&
          inv.provider_name.toLowerCase().includes(appt.service_name.toLowerCase())
      );
      if (paidPart > 0 && !alreadyInInvoices) {
        paidCents += paidPart;
        if (appt.payment_method === 'card') cardPaidCents += paidPart;
        else pixPaidCents += paidPart;
      }
    }

    const totalExpectedCents = paidCents + pendingCents + overdueCents;
    const adherencePct = totalExpectedCents > 0 ? Math.round((paidCents / totalExpectedCents) * 100) : 0;

    return {
      paidCents,
      pendingCents,
      overdueCents,
      pixPaidCents,
      boletoPaidCents,
      cardPaidCents,
      pixPendingCents,
      boletoPendingCents,
      cardPendingCents,
      totalExpectedCents,
      adherencePct,
      projections: Object.values(byDueDate).sort((a, b) => a.date.localeCompare(b.date)),
    };
  }, [monthInvoices, appointments, selectedMonth, chargeCache]);

  // Gráfico separado por prazo: 1 dia (Hoje), 7 dias e 1 mês (30 dias) para PIX, Boleto e Cartão
  const horizonStats = useMemo(() => {
    const now = Date.now();
    const calcWindow = (days: number) => {
      const cutoff = now - days * 86_400_000;
      let pix = 0;
      let boleto = 0;
      let card = 0;

      for (const inv of invoices) {
        if (inv.status !== 'paid') continue;
        const ts = new Date(inv.paid_at || inv.created_at).getTime();
        if (ts < cutoff) continue;
        const m = inferPaymentMethod(inv, chargeCache[inv.asaas_payment_id]);
        if (m === 'PIX') pix += inv.amount_cents;
        else if (m === 'CREDIT_CARD') card += inv.amount_cents;
        else boleto += inv.amount_cents;
      }

      for (const appt of appointments) {
        if (appt.status === 'cancelled' || appt.type !== 'paid') continue;
        const paidPart = paidSoFarCents(appt);
        if (paidPart <= 0) continue;
        const ts = new Date(appt.created_at).getTime();
        if (ts < cutoff) continue;
        const alreadyInInvoices = invoices.some(
          (inv) =>
            inv.status === 'paid' &&
            inv.amount_cents === paidPart &&
            inv.provider_name.toLowerCase().includes(appt.service_name.toLowerCase())
        );
        if (alreadyInInvoices) continue;
        if (appt.payment_method === 'card') card += paidPart;
        else pix += paidPart;
      }

      return { pix, boleto, card, total: pix + boleto + card };
    };

    const d1 = calcWindow(1);
    const d7 = calcWindow(7);
    const d30 = calcWindow(30);
    const maxTotal = Math.max(1, d1.total, d7.total, d30.total);

    return {
      windows: [
        { label: '1 dia', desc: 'Últimas 24h', ...d1 },
        { label: '7 dias', desc: 'Última semana', ...d7 },
        { label: '1 mês', desc: 'Últimos 30 dias', ...d30 },
      ],
      maxTotal,
    };
  }, [invoices, appointments, chargeCache]);

  const verifyActiveCheckout = useCallback(
    async (manual = false) => {
      if (!activeCheckout || activeCheckout.localStatus === 'paid' || activeCheckout.localStatus === 'cancelled') {
        return;
      }
      if (manual) setCheckingActive(true);
      try {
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
          if (dbMatch.status === 'paid') setInvoiceTab('paid');
          else setInvoiceTab('cancelled');
          return;
        }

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
          if (synced.localStatus === 'paid') setInvoiceTab('paid');
          else if (synced.localStatus === 'cancelled') setInvoiceTab('cancelled');
        }
      } catch {
        // segue aguardando pagamento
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

  const syncPendingWithGateway = useCallback(
    async (silent = false) => {
      const realPending = pendingInvoices.filter(
        (i) => i.asaas_payment_id.startsWith('pay_') && !i.asaas_payment_id.startsWith('pay_gendlez_')
      );
      if (realPending.length === 0) {
        if (!silent) setFeedback('Nenhuma cobrança pendente para validar no momento.');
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
            // continua
          }
        }
        await loadData();
        if (!silent) {
          setFeedback(
            confirmedCount > 0
              ? `${confirmedCount} pagamento(s) confirmado(s)! O estabelecimento agradece a preferência.`
              : 'Aguardando pagamento...'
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
      syncPendingWithGateway(true);
    }, 15000);
    return () => clearInterval(timer);
  }, [pendingInvoices, syncPendingWithGateway]);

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
        setFeedback(`${created.length} cobrança(s) enviada(s) para Pendentes.`);
        setInvoiceTab('pending');
      }
      await loadData();
    } finally {
      setGenerating(false);
    }
  };

  const handleSyncInvoice = async (inv: AsaasInvoice) => {
    setBusyId(inv.id);
    setFeedback('');
    try {
      const synced = await asaasService.syncChargeStatus(inv.asaas_payment_id);
      if (synced.localStatus !== inv.status) {
        await backend.updateAsaasInvoiceStatus(inv.id, synced.localStatus);
      }
      setFeedback(
        synced.localStatus === 'paid'
          ? `Pagamento confirmado! O estabelecimento agradece a preferência.`
          : synced.localStatus === 'cancelled'
            ? `Cobrança estornada/cancelada e movida para Canceladas.`
            : 'Aguardando pagamento...'
      );
      await loadData();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Não foi possível validar o pagamento.');
    } finally {
      setBusyId(null);
    }
  };

  const handleCreateCharge = async () => {
    setTestLoading(true);
    setTestError('');
    setFeedback('');
    try {
      const val = parseFloat(testValue.replace(',', '.') || '0.01');
      const res = await asaasService.createCharge({
        billingType: testType,
        valueReais: val,
        description: `Cobrança Gendlez (${methodLabel(testType)})`,
        customer: {
          name: 'Cliente Gendlez',
          email: 'moises.tafnes@gmail.com',
        },
      });

      saveChargeCache(res.id, res);
      setChargeCache(readChargeCache());
      await backend.saveAsaasInvoice({
        provider_id: null,
        provider_name: `Cobrança ${methodLabel(testType)}`,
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
      setTestError(err instanceof Error ? err.message : 'Erro ao gerar cobrança.');
    } finally {
      setTestLoading(false);
    }
  };

  const statusBadge = (status: AsaasInvoiceStatus) => {
    switch (status) {
      case 'paid':
        return { label: 'Pago', cls: 'bg-emerald-100 text-emerald-800 border-emerald-200' };
      case 'overdue':
        return { label: 'Vencido', cls: 'bg-rose-100 text-rose-800 border-rose-200' };
      case 'cancelled':
        return { label: 'Cancelado', cls: 'bg-slate-100 text-slate-600 border-slate-200' };
      default:
        return { label: 'Aguardando pagamento', cls: 'bg-amber-100 text-amber-800 border-amber-200' };
    }
  };

  const maxBar = Math.max(1, summary.paidCents, summary.pendingCents, summary.overdueCents);

  return (
    <div className="space-y-4">
      {/* Resumo Mensal */}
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

        {/* Cards horizontais estilo SJSuite */}
        <div className="space-y-2">
          {[
            {
              title: 'Recebido no mês',
              subtitle: 'Pagamentos confirmados',
              value: formatMoney(summary.paidCents),
              icon: CheckCircle2,
              iconBg: 'bg-emerald-50 text-emerald-700',
              valueColor: 'text-emerald-800',
            },
            {
              title: 'Pendente de pagamento',
              subtitle: 'Aguardando confirmação',
              value: formatMoney(summary.pendingCents),
              icon: Clock,
              iconBg: 'bg-amber-50 text-amber-700',
              valueColor: 'text-amber-800',
            },
            {
              title: 'Em atraso',
              subtitle: 'Cobranças vencidas',
              value: formatMoney(summary.overdueCents),
              icon: AlertTriangle,
              iconBg: 'bg-rose-50 text-rose-700',
              valueColor: 'text-rose-800',
            },
          ].map((card) => {
            const Icon = card.icon;
            return (
              <div
                key={card.title}
                className="flex items-center justify-between gap-3 rounded-2xl border border-[#EAE0D5] bg-white px-4 py-3 shadow-[0_2px_10px_rgba(15,23,42,0.03)]"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className={`h-10 w-10 rounded-xl flex items-center justify-center shrink-0 ${card.iconBg}`}>
                    <Icon className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[#1E1712] truncate">{card.title}</p>
                    <p className="text-[11px] text-[#7A6B5E] truncate">{card.subtitle}</p>
                  </div>
                </div>
                <span className={`text-sm font-extrabold tabular-nums shrink-0 ${card.valueColor}`}>
                  {card.value}
                </span>
              </div>
            );
          })}
        </div>

        {/* Valores separados por PIX, Boleto e Cartão em cards horizontais */}
        <div className="space-y-2">
          {[
            {
              title: 'PIX',
              subtitle: `Pendente: ${formatMoney(summary.pixPendingCents)}`,
              value: formatMoney(summary.pixPaidCents),
              icon: QrCode,
              iconBg: 'bg-emerald-50 text-emerald-700',
            },
            {
              title: 'Boleto Bancário',
              subtitle: `Pendente: ${formatMoney(summary.boletoPendingCents)}`,
              value: formatMoney(summary.boletoPaidCents),
              icon: FileText,
              iconBg: 'bg-amber-50 text-amber-700',
            },
            {
              title: 'Cartão de Crédito',
              subtitle: `Pendente: ${formatMoney(summary.cardPendingCents)}`,
              value: formatMoney(summary.cardPaidCents),
              icon: CreditCard,
              iconBg: 'bg-indigo-50 text-indigo-700',
            },
          ].map((m) => {
            const Icon = m.icon;
            return (
              <div
                key={m.title}
                className="flex items-center justify-between gap-3 rounded-2xl border border-[#EAE0D5] bg-white px-4 py-3 shadow-[0_2px_10px_rgba(15,23,42,0.03)]"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className={`h-10 w-10 rounded-xl flex items-center justify-center shrink-0 ${m.iconBg}`}>
                    <Icon className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[#1E1712] truncate">{m.title}</p>
                    <p className="text-[11px] text-[#7A6B5E] truncate">{m.subtitle}</p>
                  </div>
                </div>
                <span className="text-sm font-extrabold text-[#1E1712] tabular-nums shrink-0">{m.value}</span>
              </div>
            );
          })}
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
        {/* Gráfico de Linhas por prazo: 1 dia, 7 dias e 1 mês (PIX, Boleto e Cartão) */}
        <div className="rounded-2xl bg-white border border-[#EAE0D5] p-3.5 space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-extrabold text-[#1E1712]">Faturamento por Prazo (1 dia · 7 dias · 1 mês)</p>
              <p className="text-[10.5px] text-[#7A6B5E] mt-0.5">
                Evolução de recebimentos via PIX, Boleto e Cartão incluindo sinais pagos de agendamentos.
              </p>
            </div>
          </div>

          <div className="w-full overflow-hidden">
            {(() => {
              const W = 320;
              const H = 136;
              const padX = 28;
              const padY = 18;
              const plotW = W - padX * 2;
              const plotH = H - padY * 2;
              const maxVal = Math.max(
                1,
                ...horizonStats.windows.flatMap((w) => [w.pix, w.boleto, w.card])
              );
              const xs = horizonStats.windows.map((_, i) =>
                horizonStats.windows.length <= 1 ? padX : padX + (i * plotW) / (horizonStats.windows.length - 1)
              );
              const yFor = (val: number) => padY + plotH - (val / maxVal) * plotH;

              const series = [
                { key: 'pix', label: 'PIX', color: '#059669', values: horizonStats.windows.map((w) => w.pix) },
                { key: 'boleto', label: 'Boleto', color: '#D97706', values: horizonStats.windows.map((w) => w.boleto) },
                { key: 'card', label: 'Cartão', color: '#6366F1', values: horizonStats.windows.map((w) => w.card) },
              ];

              const baselineY = padY + plotH;
              const buildSmoothPath = (pts: Array<{ x: number; y: number }>) => {
                if (pts.length === 0) return '';
                if (pts.length === 1) return `M ${pts[0].x} ${pts[0].y}`;
                let d = `M ${pts[0].x} ${pts[0].y}`;
                for (let i = 0; i < pts.length - 1; i++) {
                  const p0 = pts[i];
                  const p1 = pts[i + 1];
                  const cx = (p0.x + p1.x) / 2;
                  d += ` C ${cx} ${p0.y}, ${cx} ${p1.y}, ${p1.x} ${p1.y}`;
                }
                return d;
              };

              return (
                <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-36 select-none">
                  <defs>
                    {series.map((s) => (
                      <linearGradient key={`grad-${s.key}`} id={`area-grad-${s.key}`} x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor={s.color} stopOpacity="0.28" />
                        <stop offset="100%" stopColor={s.color} stopOpacity="0.01" />
                      </linearGradient>
                    ))}
                  </defs>

                  {[0, 0.5, 1].map((ratio) => {
                    const y = padY + plotH * (1 - ratio);
                    return (
                      <line
                        key={ratio}
                        x1={padX}
                        x2={W - padX}
                        y1={y}
                        y2={y}
                        stroke="#EFE7DE"
                        strokeDasharray="3 3"
                        strokeWidth="1"
                      />
                    );
                  })}

                  {series.map((s) => {
                    const pts = s.values.map((v, idx) => ({ x: xs[idx], y: yFor(v) }));
                    const lineD = buildSmoothPath(pts);
                    const areaD = `${lineD} L ${pts[pts.length - 1].x} ${baselineY} L ${pts[0].x} ${baselineY} Z`;
                    return (
                      <g key={s.key}>
                        <path d={areaD} fill={`url(#area-grad-${s.key})`} />
                        <path
                          d={lineD}
                          fill="none"
                          stroke={s.color}
                          strokeWidth="2.5"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                        {pts.map((pt, idx) => (
                          <circle
                            key={`${s.key}-${idx}`}
                            cx={pt.x}
                            cy={pt.y}
                            r="3.8"
                            fill="#FFFFFF"
                            stroke={s.color}
                            strokeWidth="2.3"
                          />
                        ))}
                      </g>
                    );
                  })}

                  {horizonStats.windows.map((w, idx) => (
                    <text
                      key={w.label}
                      x={xs[idx]}
                      y={H - 3}
                      textAnchor="middle"
                      fontSize="10"
                      fontWeight="700"
                      fill="#6E5F52"
                    >
                      {w.label}
                    </text>
                  ))}
                </svg>
              );
            })()}
          </div>

          <div className="grid grid-cols-3 gap-2 pt-1 border-t border-[#F3ECE4]">
            {horizonStats.windows.map((w) => (
              <div key={w.label} className="rounded-xl bg-[#FAF6F1] p-2 space-y-0.5 text-[10px]">
                <p className="font-extrabold text-[#1E1712]">{w.label}</p>
                <p className="text-emerald-700 font-semibold">PIX: {formatMoney(w.pix)}</p>
                <p className="text-amber-700 font-semibold">Boleto: {formatMoney(w.boleto)}</p>
                <p className="text-indigo-700 font-semibold">Cartão: {formatMoney(w.card)}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Prospecção de datas */}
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

      {/* Gerar Cobrança (PIX / Boleto / Cartão) */}
      <section
        className="rounded-[24px] border p-4 space-y-3 shadow-xs"
        style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
      >
        <div className="flex items-center gap-2">
          <QrCode className="h-4 w-4" style={{ color: 'var(--brand-primary)' }} />
          <h3 className="text-xs font-extrabold uppercase tracking-wider">Nova Cobrança (PIX / Boleto / Cartão)</h3>
        </div>

        <div className="grid grid-cols-3 gap-1.5">
          {(
            [
              { id: 'PIX', label: 'PIX', defaultVal: '0.01', icon: QrCode },
              { id: 'BOLETO', label: 'Boleto', defaultVal: '3.00', icon: FileText },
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
                className="rounded-xl border py-2.5 px-2 text-[11px] font-bold flex items-center justify-center gap-1.5 transition"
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
            onClick={handleCreateCharge}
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

      {/* Cobranças com Aba Pendentes / Pagas / Canceladas / Todas */}
      <section
        className="rounded-[24px] border p-4 space-y-3 shadow-xs"
        style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Clock className="h-4 w-4" style={{ color: 'var(--brand-primary)' }} />
            <h3 className="text-xs font-extrabold uppercase tracking-wider">Histórico de Cobranças</h3>
          </div>
          <button
            type="button"
            disabled={syncingAll}
            onClick={() => syncPendingWithGateway(false)}
            className="inline-flex items-center gap-1 rounded-xl border px-2.5 py-1 text-[11px] font-bold bg-white hover:bg-slate-50"
            style={{ borderColor: 'var(--border)' }}
          >
            <RefreshCw className={`h-3 w-3 ${syncingAll || loading ? 'animate-spin' : ''}`} />
            Atualizar Status
          </button>
        </div>

        <div
          className="grid grid-cols-4 rounded-2xl border p-1 gap-1 bg-white"
          style={{ borderColor: 'var(--border)' }}
        >
          {(
            [
              { id: 'pending', label: `Pendentes (${pendingInvoices.length})` },
              { id: 'paid', label: `Pagas (${paidInvoices.length})` },
              { id: 'cancelled', label: `Canceladas (${cancelledInvoices.length})` },
              { id: 'all', label: `Todas (${monthInvoices.length})` },
            ] as const
          ).map((t) => {
            const active = invoiceTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setInvoiceTab(t.id)}
                className="rounded-xl py-2 px-1 text-[10px] font-extrabold transition truncate"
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
          {generating ? 'Gerando mensalidades...' : `Gerar Mensalidades (${providers.length} fornecedor(es))`}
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
                  ? 'Nenhuma cobrança paga neste mês.'
                  : invoiceTab === 'cancelled'
                    ? 'Nenhuma cobrança cancelada neste mês.'
                    : `Nenhuma cobrança registrada em ${selectedMonth}.`}
            </p>
          ) : (
            displayedInvoices.map((inv) => {
              const badge = statusBadge(inv.status);
              const cached = chargeCache[inv.asaas_payment_id];
              const mType = inferPaymentMethod(inv, cached);
              const cleanTitle = inv.provider_name.replace(/\s*\((Asaas|Sandbox)\)/gi, '').trim();
              const showCode =
                inv.status !== 'paid' &&
                inv.digitable_line &&
                !/asaas\.com/i.test(inv.digitable_line);
              return (
                <div
                  key={inv.id}
                  className="rounded-2xl border bg-white p-3.5 space-y-2.5"
                  style={{ borderColor: 'var(--border)' }}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[9.5px] font-extrabold text-slate-700">
                          {methodLabel(mType)}
                        </span>
                        <p className="text-xs font-extrabold truncate">{cleanTitle}</p>
                      </div>
                      <p className="text-[10.5px] opacity-60 truncate mt-0.5">{inv.provider_email}</p>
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

                  {showCode && (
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
                        onClick={() => handleSyncInvoice(inv)}
                        className="inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-[10.5px] font-extrabold text-white transition disabled:opacity-60"
                        style={{ backgroundColor: 'var(--brand-dark)' }}
                      >
                        <RefreshCw className={`h-3 w-3 ${busyId === inv.id ? 'animate-spin' : ''}`} />
                        {busyId === inv.id ? 'Verificando...' : 'Verificar Pagamento'}
                      </button>
                    ) : inv.status === 'paid' ? (
                      <span className="inline-flex items-center gap-1 text-[10.5px] font-bold text-emerald-700">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Pago {inv.paid_at ? `em ${formatDateBR(inv.paid_at.slice(0, 10))}` : ''}
                      </span>
                    ) : (
                      <span className="text-[10.5px] font-bold text-rose-600">Cancelado / Estornado</span>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </section>

      {/* Visualizador de PDF do Boleto dentro do próprio Gendlez */}
      {pdfViewer && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-3">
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
              <div className="rounded-xl bg-white border px-3 py-2 flex items-center justify-between gap-2 text-[10.5px] font-mono" style={{ borderColor: 'var(--border)' }}>
                <span className="truncate">{pdfViewer.line}</span>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(pdfViewer.line || '');
                    setFeedback('Linha digitável copiada!');
                  }}
                  className="shrink-0 font-bold text-slate-800 inline-flex items-center gap-1"
                >
                  <Copy className="h-3.5 w-3.5" />
                  Copiar
                </button>
              </div>
            )}

            <div className="flex-1 rounded-2xl overflow-hidden border bg-white" style={{ borderColor: 'var(--border)' }}>
              <iframe
                src={pdfViewer.url}
                title={pdfViewer.title}
                className="w-full h-full border-0"
              />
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

      {/* Modal Persistente de Pagamento: só fecha após confirmação do recebimento */}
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
                <h3 className="text-base font-extrabold text-emerald-950">Pagamento Confirmado!</h3>
                <p className="text-xs opacity-75">
                  O estabelecimento agradece a preferência! Sua cobrança foi confirmada e registrada em{' '}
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
                <p className="text-xs opacity-75">
                  O pagamento foi estornado ou cancelado. Qualquer agendamento vinculado foi cancelado automaticamente.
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
                    <span className="text-[11px] font-extrabold uppercase tracking-wider">Pagamento Seguro</span>
                  </div>
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 text-amber-900 px-2.5 py-0.5 text-[10px] font-extrabold">
                    <Loader2 className="h-3 w-3 animate-spin" />
                    Aguardando pagamento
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
                          alt="QR Code PIX"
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
                      <p className="text-[11px] font-bold opacity-65">Código do Boleto (Linha digitável)</p>
                      <p className="rounded-xl bg-slate-50 p-2.5 text-[10.5px] font-mono break-all">
                        {activeCheckout.identificationField}
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard?.writeText(activeCheckout.identificationField);
                          setFeedback('Código do boleto copiado!');
                        }}
                        className="inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 text-[11px] font-bold"
                        style={{ borderColor: 'var(--border)' }}
                      >
                        <Copy className="h-3 w-3" />
                        Copiar código do boleto
                      </button>
                    </div>
                  ) : null}
                </div>

                <p className="text-[11px] text-center opacity-70 leading-relaxed">
                  Aguardando o pagamento... Esta tela será atualizada automaticamente assim que o recebimento for
                  confirmado.
                </p>

                <button
                  type="button"
                  disabled={checkingActive}
                  onClick={() => verifyActiveCheckout(true)}
                  className="brand-btn w-full rounded-2xl py-3 text-xs font-extrabold inline-flex items-center justify-center gap-1.5"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${checkingActive ? 'animate-spin' : ''}`} />
                  {checkingActive ? 'Verificando...' : 'Verificar Pagamento'}
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
