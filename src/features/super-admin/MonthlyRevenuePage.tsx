import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CalendarClock,
  CheckCircle2,
  Copy,
  ExternalLink,
  FileText,
  Plus,
  RefreshCw,
  TrendingUp,
} from 'lucide-react';
import { backend } from '../../infrastructure/backend';
import {
  formatDateBR,
  formatMoney,
  type AsaasInvoice,
  type AsaasInvoiceStatus,
  type User,
} from '../../domain/types';

export function MonthlyRevenuePage() {
  const currentMonth = new Date().toISOString().slice(0, 7);
  const [selectedMonth, setSelectedMonth] = useState(currentMonth);
  const [invoices, setInvoices] = useState<AsaasInvoice[]>([]);
  const [providers, setProviders] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [monthlyFeeReais, setMonthlyFeeReais] = useState('99.90');
  const [dueDay, setDueDay] = useState('10');
  const [feedback, setFeedback] = useState('');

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
        setFeedback('Todos os fornecedores já possuem boleto gerado para este mês.');
      } else {
        setFeedback(`${created.length} boleto(s) Asaas gerado(s) automaticamente para ${selectedMonth}.`);
      }
      await loadData();
    } finally {
      setGenerating(false);
    }
  };

  const handleStatusChange = async (inv: AsaasInvoice, nextStatus: AsaasInvoiceStatus) => {
    setBusyId(inv.id);
    try {
      await backend.updateAsaasInvoiceStatus(inv.id, nextStatus);
      setFeedback(
        nextStatus === 'paid'
          ? `Pagamento confirmado! ${inv.provider_name} atualizado para PAGO.`
          : `Status de ${inv.provider_name} atualizado.`
      );
      await loadData();
    } finally {
      setBusyId(null);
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
        return { label: 'Aguardando Pagamento', cls: 'bg-amber-100 text-amber-800 border-amber-200' };
    }
  };

  const maxBar = Math.max(1, summary.paidCents, summary.pendingCents, summary.overdueCents);

  return (
    <div className="space-y-4">
      {/* Filtro de mês + ação */}
      <section
        className="rounded-[22px] border p-4 space-y-3"
        style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <TrendingUp className="h-4 w-4" style={{ color: 'var(--brand-primary)' }} />
            <h2 className="text-xs font-extrabold uppercase tracking-wider">Rentabilidade Mensal (Asaas)</h2>
          </div>
          <input
            type="month"
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
            className="rounded-xl border px-2.5 py-1 text-xs font-bold bg-white"
            style={{ borderColor: 'var(--border)' }}
          />
        </div>

        {/* Cards resumo */}
        <div className="grid grid-cols-3 gap-2">
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-3 text-center">
            <p className="text-[10px] font-bold uppercase text-emerald-800">Pago no Mês</p>
            <p className="mt-1 text-sm font-extrabold text-emerald-900">{formatMoney(summary.paidCents)}</p>
          </div>
          <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-3 text-center">
            <p className="text-[10px] font-bold uppercase text-amber-800">Previsto</p>
            <p className="mt-1 text-sm font-extrabold text-amber-900">{formatMoney(summary.pendingCents)}</p>
          </div>
          <div className="rounded-2xl border border-rose-200 bg-rose-50/70 p-3 text-center">
            <p className="text-[10px] font-bold uppercase text-rose-800">Em Atraso</p>
            <p className="mt-1 text-sm font-extrabold text-rose-900">{formatMoney(summary.overdueCents)}</p>
          </div>
        </div>

        {/* Gráfico comparativo do mês */}
        <div className="space-y-2 pt-1">
          <div className="flex justify-between text-[11px] font-bold opacity-70">
            <span>Progresso de Recebimento</span>
            <span>{summary.adherencePct}% recebido</span>
          </div>
          {[
            { label: 'Recebido (Pago)', cents: summary.paidCents, color: '#059669' },
            { label: 'A Receber (Boletos em Aberto)', cents: summary.pendingCents, color: '#D97706' },
            { label: 'Vencido', cents: summary.overdueCents, color: '#E11D48' },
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
        className="rounded-[22px] border p-4 space-y-2.5"
        style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
      >
        <div className="flex items-center gap-2">
          <CalendarClock className="h-4 w-4" style={{ color: 'var(--brand-primary)' }} />
          <h3 className="text-xs font-extrabold uppercase tracking-wider">Prospecção de Datas de Pagamento</h3>
        </div>
        {summary.projections.length === 0 ? (
          <p className="text-xs opacity-60">Nenhuma data de pagamento prevista para {selectedMonth}.</p>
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
                  <span className="ml-2 text-[11px] opacity-60">{proj.count} boleto(s)</span>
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

      {/* Geração automática de boletos Asaas */}
      <section
        className="rounded-[22px] border p-4 space-y-3"
        style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <FileText className="h-4 w-4" style={{ color: 'var(--brand-primary)' }} />
            <h3 className="text-xs font-extrabold uppercase tracking-wider">Boletos Asaas dos Fornecedores</h3>
          </div>
          <button
            type="button"
            onClick={loadData}
            className="inline-flex items-center gap-1 rounded-xl border px-2.5 py-1 text-[11px] font-bold bg-white"
            style={{ borderColor: 'var(--border)' }}
          >
            <RefreshCw className={`h-3 w-3 ${loading ? 'animate-spin' : ''}`} />
            Sincronizar
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="block text-[10px] font-bold opacity-65 mb-1">Mensalidade (R$)</label>
            <input
              type="text"
              value={monthlyFeeReais}
              onChange={(e) => setMonthlyFeeReais(e.target.value)}
              className="w-full rounded-xl border px-3 py-2 text-xs bg-white font-semibold"
              style={{ borderColor: 'var(--border)' }}
            />
          </div>
          <div>
            <label className="block text-[10px] font-bold opacity-65 mb-1">Dia de Vencimento</label>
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
          {generating ? 'Gerando boletos no Asaas...' : `Gerar Boletos Asaas (${providers.length} fornecedor(es))`}
        </button>

        {feedback && (
          <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-[11px] font-bold text-emerald-800 text-center">
            {feedback}
          </p>
        )}

        <div className="space-y-2.5">
          {monthInvoices.length === 0 ? (
            <p className="py-4 text-center text-xs opacity-60">
              Nenhum boleto gerado para {selectedMonth}. Clique acima para gerar automaticamente.
            </p>
          ) : (
            monthInvoices.map((inv) => {
              const badge = statusBadge(inv.status);
              return (
                <div
                  key={inv.id}
                  className="rounded-2xl border bg-white p-3.5 space-y-2"
                  style={{ borderColor: 'var(--border)' }}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-extrabold truncate">{inv.provider_name}</p>
                      <p className="text-[10.5px] opacity-60 truncate">{inv.provider_email}</p>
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

                  <div className="rounded-xl bg-slate-50 px-2.5 py-1.5 text-[10px] font-mono text-slate-600 flex items-center justify-between gap-2">
                    <span className="truncate">{inv.digitable_line}</span>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(inv.digitable_line);
                        setFeedback('Linha digitável copiada!');
                      }}
                      className="shrink-0 text-slate-700 hover:text-black"
                      title="Copiar linha digitável"
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1">
                    <a
                      href={inv.boleto_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-700 underline"
                    >
                      <ExternalLink className="h-3 w-3" />
                      Ver Boleto Asaas
                    </a>

                    {inv.status !== 'paid' ? (
                      <button
                        type="button"
                        disabled={busyId === inv.id}
                        onClick={() => handleStatusChange(inv, 'paid')}
                        className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 text-white px-3 py-1.5 text-[11px] font-extrabold hover:bg-emerald-700 disabled:opacity-60"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        {busyId === inv.id ? 'Atualizando...' : 'Confirmar Pago'}
                      </button>
                    ) : (
                      <span className="text-[10.5px] font-bold text-emerald-700">
                        Pago {inv.paid_at ? `em ${formatDateBR(inv.paid_at.slice(0, 10))}` : ''}
                      </span>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </section>
    </div>
  );
}
