import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Building2,
  CalendarCheck,
  RefreshCw,
  ScrollText,
  Search,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { backend } from '../../infrastructure/backend';
import {
  formatDateTimeBR,
  getRoleDisplayLabel,
  type Appointment,
  type AuditLog,
  type User,
  type UserRole,
} from '../../domain/types';

interface SuperAdminDashboardProps {
  appointments: Appointment[];
  clinicName: string;
}

type LogFilter = 'all' | 'super_admin' | 'login' | 'appointment' | 'reschedule' | 'profile';

export function SuperAdminDashboard({ appointments, clinicName }: SuperAdminDashboardProps) {
  const [profiles, setProfiles] = useState<User[]>([]);
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<LogFilter>('all');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [allProfiles, allLogs] = await Promise.all([
        backend.getAllProfiles().catch(() => [] as User[]),
        backend.getAuditLogs(300).catch(() => [] as AuditLog[]),
      ]);
      setProfiles(allProfiles);
      setLogs(allLogs);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const metrics = useMemo(() => {
    const providers = profiles.filter((p) => p.role === 'admin').length;
    const clients = profiles.filter((p) => p.role === 'client').length;
    const staff = profiles.filter((p) => p.role === 'staff').length;
    const superAdmins = profiles.filter((p) => p.role === 'super_admin').length;
    const totalUsers = profiles.length;

    const confirmed = appointments.filter((a) => a.status === 'confirmed').length;
    const completed = appointments.filter((a) => a.status === 'completed').length;
    const pending = appointments.filter((a) => a.status === 'pending_confirmation' || a.status === 'in_progress').length;
    const cancelled = appointments.filter((a) => a.status === 'cancelled').length;

    const logAppointments = logs.filter((l) => l.action.startsWith('appointment.created')).length;
    const logReschedules = logs.filter((l) => l.action.includes('rescheduled')).length;
    const logProfiles = logs.filter((l) => l.action.startsWith('profile.') || l.action.startsWith('role.')).length;
    const logAuthAndAdmin = logs.filter(
      (l) => l.action.startsWith('auth.') || l.actor_role === 'super_admin' || l.action.startsWith('clinic.')
    ).length;

    return {
      providers,
      clients,
      staff,
      superAdmins,
      totalUsers,
      confirmed,
      completed,
      pending,
      cancelled,
      logAppointments,
      logReschedules,
      logProfiles,
      logAuthAndAdmin,
    };
  }, [profiles, appointments, logs]);

  const filteredLogs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return logs.filter((l) => {
      const matchesFilter =
        filter === 'all' ||
        (filter === 'super_admin' && (l.actor_role === 'super_admin' || l.action.startsWith('clinic.') || l.action.startsWith('role.'))) ||
        (filter === 'login' && l.action.startsWith('auth.')) ||
        (filter === 'appointment' && l.entity_type === 'appointment') ||
        (filter === 'reschedule' && l.action.includes('rescheduled')) ||
        (filter === 'profile' && l.action.startsWith('profile.'));

      const matchesSearch =
        !q ||
        l.actor_name.toLowerCase().includes(q) ||
        l.actor_email.toLowerCase().includes(q) ||
        l.summary.toLowerCase().includes(q) ||
        l.action.toLowerCase().includes(q) ||
        JSON.stringify(l.metadata || {}).toLowerCase().includes(q);

      return matchesFilter && matchesSearch;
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

  const maxUserBar = Math.max(1, metrics.providers, metrics.clients, metrics.staff, metrics.superAdmins);
  const maxLogBar = Math.max(1, metrics.logAppointments, metrics.logReschedules, metrics.logProfiles, metrics.logAuthAndAdmin);

  return (
    <div className="space-y-4">
      {/* KPIs quantitativos */}
      <section className="grid grid-cols-2 gap-2.5">
        <div
          className="rounded-[20px] border p-3.5"
          style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider opacity-60">Fornecedores</span>
            <Building2 className="h-4 w-4" style={{ color: 'var(--brand-primary)' }} />
          </div>
          <p className="mt-1.5 text-2xl font-extrabold">{metrics.providers}</p>
          <p className="text-[11px] opacity-60 truncate">Ativo principal: {clinicName}</p>
        </div>

        <div
          className="rounded-[20px] border p-3.5"
          style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider opacity-60">Clientes</span>
            <Users className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-1.5 text-2xl font-extrabold">{metrics.clients}</p>
          <p className="text-[11px] opacity-60">Clientes dos fornecedores</p>
        </div>

        <div
          className="rounded-[20px] border p-3.5"
          style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider opacity-60">Usuários Totais</span>
            <ShieldCheck className="h-4 w-4 text-amber-700" />
          </div>
          <p className="mt-1.5 text-2xl font-extrabold">{metrics.totalUsers}</p>
          <p className="text-[11px] opacity-60">
            {metrics.staff} colab. • {metrics.superAdmins} super admin
          </p>
        </div>

        <div
          className="rounded-[20px] border p-3.5"
          style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider opacity-60">Agendamentos</span>
            <CalendarCheck className="h-4 w-4 text-sky-600" />
          </div>
          <p className="mt-1.5 text-2xl font-extrabold">{appointments.length}</p>
          <p className="text-[11px] opacity-60">
            {metrics.confirmed} confirmados • {metrics.completed} concluídos
          </p>
        </div>
      </section>

      {/* Gráficos de distribuição */}
      <section
        className="rounded-[22px] border p-4 space-y-4"
        style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Activity className="h-4 w-4" style={{ color: 'var(--brand-primary)' }} />
            <h2 className="text-xs font-extrabold uppercase tracking-wider">Gráficos da Plataforma</h2>
          </div>
          <button
            type="button"
            onClick={loadData}
            className="inline-flex items-center gap-1 rounded-xl border px-2.5 py-1 text-[11px] font-bold bg-white"
            style={{ borderColor: 'var(--border)' }}
          >
            <RefreshCw className={`h-3 w-3 ${loading ? 'animate-spin' : ''}`} />
            Atualizar
          </button>
        </div>

        {/* Gráfico 1: Usuários por perfil */}
        <div className="space-y-2">
          <p className="text-[11px] font-bold opacity-65">Distribuição de Usuários</p>
          {[
            { label: 'Clientes dos Fornecedores', value: metrics.clients, color: '#059669' },
            { label: 'Fornecedores (Studios)', value: metrics.providers, color: '#2E1428' },
            { label: 'Colaboradores', value: metrics.staff, color: '#6366F1' },
            { label: 'Super Admin', value: metrics.superAdmins, color: '#B87A56' },
          ].map((bar) => (
            <div key={bar.label} className="space-y-1">
              <div className="flex justify-between text-[11px] font-semibold">
                <span>{bar.label}</span>
                <span>{bar.value}</span>
              </div>
              <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-500"
                  style={{
                    width: `${Math.max(bar.value > 0 ? 6 : 0, Math.round((bar.value / maxUserBar) * 100))}%`,
                    backgroundColor: bar.color,
                  }}
                />
              </div>
            </div>
          ))}
        </div>

        {/* Gráfico 2: Eventos registrados nos Logs */}
        <div className="space-y-2 pt-2 border-t" style={{ borderColor: 'var(--border)' }}>
          <p className="text-[11px] font-bold opacity-65">Atividade Histórica por Categoria</p>
          <div className="grid grid-cols-4 gap-2 items-end h-24 pt-2">
            {[
              { label: 'Agend.', value: metrics.logAppointments, color: '#0EA5E9' },
              { label: 'Remarc.', value: metrics.logReschedules, color: '#F59E0B' },
              { label: 'Perfil/Foto', value: metrics.logProfiles, color: '#8B5CF6' },
              { label: 'Admin/Login', value: metrics.logAuthAndAdmin, color: '#2E1428' },
            ].map((col) => {
              const heightPct = Math.max(col.value > 0 ? 18 : 6, Math.round((col.value / maxLogBar) * 100));
              return (
                <div key={col.label} className="flex flex-col items-center justify-end h-full gap-1">
                  <span className="text-[10px] font-extrabold">{col.value}</span>
                  <div className="w-full max-w-[38px] flex-1 flex items-end bg-slate-100 rounded-lg overflow-hidden">
                    <div
                      className="w-full rounded-t-lg transition-all duration-500"
                      style={{ height: `${heightPct}%`, backgroundColor: col.color }}
                    />
                  </div>
                  <span className="text-[9.5px] font-semibold opacity-70 truncate max-w-full">{col.label}</span>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Histórico completo de Logs do Sistema */}
      <section
        className="rounded-[22px] border p-4 space-y-3"
        style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ScrollText className="h-4 w-4" style={{ color: 'var(--brand-primary)' }} />
            <h2 className="text-xs font-extrabold uppercase tracking-wider">Histórico de Logs do Sistema</h2>
          </div>
          <span className="text-[11px] font-bold opacity-60">{filteredLogs.length} registros</span>
        </div>

        <div className="relative">
          <Search className="h-3.5 w-3.5 absolute left-3 top-1/2 -translate-y-1/2 opacity-45" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar cliente, fornecedor, procedimento, login, foto..."
            className="w-full rounded-xl border pl-8 pr-3 py-2 text-xs bg-white"
            style={{ borderColor: 'var(--border)' }}
          />
        </div>

        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {(
            [
              { id: 'all', label: 'Todos' },
              { id: 'super_admin', label: 'Super Admin' },
              { id: 'login', label: 'Logins' },
              { id: 'appointment', label: 'Agendamentos' },
              { id: 'reschedule', label: 'Remarcações' },
              { id: 'profile', label: 'Fotos & Perfil' },
            ] as Array<{ id: LogFilter; label: string }>
          ).map((tab) => {
            const active = filter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className="shrink-0 rounded-xl px-3 py-1.5 text-[11px] font-bold border transition"
                style={
                  active
                    ? { backgroundColor: 'var(--brand-dark)', color: '#fff', borderColor: 'var(--brand-dark)' }
                    : { backgroundColor: '#fff', borderColor: 'var(--border)', opacity: 0.8 }
                }
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="space-y-2 max-h-[420px] overflow-y-auto pr-0.5">
          {filteredLogs.length === 0 ? (
            <p className="py-6 text-center text-xs opacity-60">
              {loading ? 'Carregando histórico...' : 'Nenhum evento encontrado para este filtro.'}
            </p>
          ) : (
            filteredLogs.map((log) => (
              <div
                key={log.id}
                className="rounded-2xl border bg-white p-3 space-y-1.5"
                style={{ borderColor: 'var(--border)' }}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className={`rounded-full px-2 py-0.5 text-[9.5px] font-extrabold ${roleBadgeClass(log.actor_role)}`}>
                      {getRoleDisplayLabel(log.actor_role)}
                    </span>
                    <span className="text-xs font-bold truncate">{log.actor_name || 'Sistema'}</span>
                  </div>
                  <span className="text-[10px] font-semibold opacity-55 shrink-0">
                    {formatDateTimeBR(log.created_at)}
                  </span>
                </div>
                <p className="text-xs leading-snug text-slate-800">{log.summary}</p>
                <div className="flex flex-wrap items-center gap-2 text-[10px] opacity-60">
                  <span className="font-mono">{log.action}</span>
                  {log.metadata?.provider_name && <span>• Fornecedor: {String(log.metadata.provider_name)}</span>}
                  {log.metadata?.service_name && <span>• Procedimento: {String(log.metadata.service_name)}</span>}
                </div>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}
