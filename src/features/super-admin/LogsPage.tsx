import { useCallback, useEffect, useMemo, useState } from 'react';
import { RefreshCw, ScrollText, Search } from 'lucide-react';
import { backend } from '../../infrastructure/backend';
import { getRoleDisplayLabel, type AuditLog, type UserRole } from '../../domain/types';

export function LogsPage() {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'all' | 'admin' | 'client' | 'appointment' | 'service'>('all');

  const loadLogs = useCallback(async () => {
    setLoading(true);
    try {
      const list = await backend.getAuditLogs(250);
      setLogs(list);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  const providerLogsCount = useMemo(() => logs.filter((l) => l.actor_role === 'admin').length, [logs]);
  const clientLogsCount = useMemo(() => logs.filter((l) => l.actor_role === 'client').length, [logs]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return logs.filter((l) => {
      const filterOk =
        filter === 'all' ||
        (filter === 'admin' && l.actor_role === 'admin') ||
        (filter === 'client' && l.actor_role === 'client') ||
        (filter === 'appointment' && l.entity_type === 'appointment') ||
        (filter === 'service' && l.entity_type === 'service');

      const textOk =
        !q ||
        String(l.id).includes(q) ||
        (l.entity_id && l.entity_id.toLowerCase().includes(q)) ||
        l.actor_name.toLowerCase().includes(q) ||
        l.actor_email.toLowerCase().includes(q) ||
        l.summary.toLowerCase().includes(q) ||
        l.action.toLowerCase().includes(q);

      return filterOk && textOk;
    });
  }, [logs, filter, search]);

  const roleBadgeClass = (role: UserRole) => {
    switch (role) {
      case 'super_admin':
        return 'bg-amber-950 text-amber-100';
      case 'admin':
        return 'bg-slate-900 text-white';
      case 'staff':
        return 'bg-indigo-100 text-indigo-800';
      default:
        return 'bg-emerald-100 text-emerald-800';
    }
  };

  return (
    <div className="space-y-4">
      {/* 3 KPIs */}
      <div className="grid grid-cols-3 gap-2.5">
        <div
          className="rounded-[20px] border py-3.5 px-2 text-center"
          style={{
            backgroundColor: 'var(--surface)',
            borderColor: 'var(--border)',
            boxShadow: '0 4px 16px rgba(20, 17, 15, 0.04)',
          }}
        >
          <p className="text-[20px] font-extrabold leading-none">{logs.length}</p>
          <p className="mt-1.5 text-[11px] font-medium opacity-60">Total Logs</p>
        </div>
        <div
          className="rounded-[20px] border py-3.5 px-2 text-center"
          style={{
            backgroundColor: 'var(--surface)',
            borderColor: 'var(--border)',
            boxShadow: '0 4px 16px rgba(20, 17, 15, 0.04)',
          }}
        >
          <p className="text-[20px] font-extrabold leading-none">{providerLogsCount}</p>
          <p className="mt-1.5 text-[11px] font-medium opacity-60">Fornecedores</p>
        </div>
        <div
          className="rounded-[20px] border py-3.5 px-2 text-center"
          style={{
            backgroundColor: 'var(--surface)',
            borderColor: 'var(--border)',
            boxShadow: '0 4px 16px rgba(20, 17, 15, 0.04)',
          }}
        >
          <p className="text-[20px] font-extrabold leading-none">{clientLogsCount}</p>
          <p className="mt-1.5 text-[11px] font-medium opacity-60">Clientes</p>
        </div>
      </div>

      {/* Cabeçalho + Atualizar */}
      <div className="flex items-center justify-between px-1">
        <p className="text-[11px] font-bold uppercase tracking-[0.16em] opacity-55 inline-flex items-center gap-1.5">
          <ScrollText className="h-3.5 w-3.5" style={{ color: 'var(--brand-accent)' }} />
          AUDITORIA EM TEMPO REAL
        </p>
        <button
          type="button"
          onClick={loadLogs}
          className="inline-flex items-center gap-1 rounded-full border bg-white px-3 py-1.5 text-[11px] font-bold"
          style={{ borderColor: 'var(--border)' }}
        >
          <RefreshCw className={`h-3 w-3 ${loading ? 'animate-spin' : ''}`} />
          Atualizar
        </button>
      </div>

      {/* Busca por ID do log, ID do serviço/agendamento ou nome */}
      <div className="relative">
        <Search className="pointer-events-none absolute left-3.5 top-2.5 h-4 w-4 opacity-45" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Buscar por #ID do log, #ID do serviço/agenda, usuário..."
          className="w-full rounded-2xl border bg-white pl-10 pr-3 py-2 text-xs"
          style={{ borderColor: 'var(--border)' }}
        />
      </div>

      {/* Filtros */}
      <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-1">
        {[
          { id: 'all', label: 'Todos' },
          { id: 'admin', label: 'Fornecedores' },
          { id: 'client', label: 'Clientes' },
          { id: 'appointment', label: 'Agendamentos' },
          { id: 'service', label: 'Serviços' },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilter(tab.id as typeof filter)}
            className="shrink-0 whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-bold border transition"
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

      {/* Lista de Logs */}
      {loading ? (
        <div className="brand-card p-6 text-center text-xs opacity-65">Carregando logs...</div>
      ) : filtered.length === 0 ? (
        <div className="brand-card p-6 text-center text-xs opacity-65">
          Nenhum registro de auditoria encontrado ainda.
        </div>
      ) : (
        <div className="space-y-2.5">
          {filtered.map((log) => (
            <article
              key={log.id}
              className="rounded-[20px] border p-4 space-y-2"
              style={{
                backgroundColor: 'var(--surface)',
                borderColor: 'var(--border)',
                boxShadow: '0 4px 16px rgba(20, 17, 15, 0.04)',
              }}
            >
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-extrabold text-slate-800">
                    Log #{log.id}
                  </span>
                  {log.entity_id && (
                    <span
                      className="rounded-full px-2.5 py-0.5 text-[10px] font-bold"
                      style={{ backgroundColor: 'var(--brand-soft)', color: 'var(--brand-accent)' }}
                    >
                      {log.entity_type} #{log.entity_id}
                    </span>
                  )}
                  <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${roleBadgeClass(log.actor_role)}`}>
                    {getRoleDisplayLabel(log.actor_role)}
                  </span>
                </div>
                <span className="text-[10px] opacity-55">
                  {new Date(log.created_at).toLocaleString('pt-BR')}
                </span>
              </div>

              <p className="text-xs font-bold leading-snug">{log.summary}</p>

              <p className="text-[11px] opacity-65">
                {log.actor_name}
                {log.actor_email ? ` (${log.actor_email})` : ''} · <span className="font-mono">{log.action}</span>
              </p>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
