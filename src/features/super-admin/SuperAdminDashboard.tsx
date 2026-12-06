import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Building2,
  CalendarCheck,
  ChevronLeft,
  ChevronRight,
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
  clinicName?: string;
}

type LogFilter = 'all' | 'super_admin' | 'login' | 'appointment' | 'reschedule' | 'profile';

export function SuperAdminDashboard({ appointments }: SuperAdminDashboardProps) {
  const [profiles, setProfiles] = useState<User[]>([]);
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<LogFilter>('all');
  const timelineRef = useRef<HTMLDivElement | null>(null);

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
        (filter === 'super_admin' &&
          (l.actor_role === 'super_admin' || l.action.startsWith('clinic.') || l.action.startsWith('role.'))) ||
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

  // Gráfico de Rosca SVG para Distribuição de Usuários
  const donutSegments = useMemo(() => {
    const total = Math.max(1, metrics.totalUsers);
    const items = [
      { label: 'Clientes', value: metrics.clients, color: '#059669' },
      { label: 'Fornecedores', value: metrics.providers, color: '#2E1428' },
      { label: 'Colaboradores', value: metrics.staff, color: '#6366F1' },
      { label: 'Super Admin', value: metrics.superAdmins, color: '#B87A56' },
    ];
    const radius = 38;
    const circumference = 2 * Math.PI * radius;
    let offset = 0;
    return items.map((item) => {
      const pct = item.value / total;
      const dash = pct * circumference;
      const seg = {
        ...item,
        dash,
        gap: circumference - dash,
        offset,
        pct: Math.round(pct * 100),
      };
      offset += dash;
      return seg;
    });
  }, [metrics]);

  const maxLogBar = Math.max(
    1,
    metrics.logAppointments,
    metrics.logReschedules,
    metrics.logProfiles,
    metrics.logAuthAndAdmin
  );

  const scrollTimeline = (dir: -1 | 1) => {
    timelineRef.current?.scrollBy({ left: dir * 270, behavior: 'smooth' });
  };

  return (
    <div className="space-y-4">
      {/* KPIs quantitativos clean */}
      <section className="grid grid-cols-2 gap-2.5">
        <div
          className="rounded-[22px] border p-4 shadow-xs"
          style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
        >
          <div className="flex items-center justify-between">
            <span className="text-[10.5px] font-bold uppercase tracking-wider opacity-55">Fornecedores</span>
            <Building2 className="h-4 w-4" style={{ color: 'var(--brand-primary)' }} />
          </div>
          <p className="mt-1.5 text-2xl font-extrabold tracking-tight">{metrics.providers}</p>
          <p className="text-[11px] opacity-55">Estabelecimentos ativos</p>
        </div>

        <div
          className="rounded-[22px] border p-4 shadow-xs"
          style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
        >
          <div className="flex items-center justify-between">
            <span className="text-[10.5px] font-bold uppercase tracking-wider opacity-55">Clientes</span>
            <Users className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-1.5 text-2xl font-extrabold tracking-tight">{metrics.clients}</p>
          <p className="text-[11px] opacity-55">Clientes dos fornecedores</p>
        </div>

        <div
          className="rounded-[22px] border p-4 shadow-xs"
          style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
        >
          <div className="flex items-center justify-between">
            <span className="text-[10.5px] font-bold uppercase tracking-wider opacity-55">Usuários Totais</span>
            <ShieldCheck className="h-4 w-4 text-amber-700" />
          </div>
          <p className="mt-1.5 text-2xl font-extrabold tracking-tight">{metrics.totalUsers}</p>
          <p className="text-[11px] opacity-55">
            {metrics.staff} colab. • {metrics.superAdmins} super admin
          </p>
        </div>

        <div
          className="rounded-[22px] border p-4 shadow-xs"
          style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
        >
          <div className="flex items-center justify-between">
            <span className="text-[10.5px] font-bold uppercase tracking-wider opacity-55">Agendamentos</span>
            <CalendarCheck className="h-4 w-4 text-sky-600" />
          </div>
          <p className="mt-1.5 text-2xl font-extrabold tracking-tight">{appointments.length}</p>
          <p className="text-[11px] opacity-55">
            {metrics.confirmed} conf. • {metrics.completed} concl.
          </p>
        </div>
      </section>

      {/* Gráficos da Plataforma (Rosca + Barras) */}
      <section
        className="rounded-[24px] border p-4 space-y-4 shadow-xs"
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
            className="inline-flex items-center gap-1 rounded-xl border px-2.5 py-1 text-[11px] font-bold bg-white hover:bg-slate-50"
            style={{ borderColor: 'var(--border)' }}
          >
            <RefreshCw className={`h-3 w-3 ${loading ? 'animate-spin' : ''}`} />
            Atualizar
          </button>
        </div>

        {/* Gráfico Donut + Legenda */}
        <div className="flex items-center gap-4 rounded-2xl bg-white/70 border p-3.5" style={{ borderColor: 'var(--border)' }}>
          <div className="relative h-24 w-24 shrink-0">
            <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90">
              <circle cx="50" cy="50" r="38" fill="none" stroke="#F1F5F9" strokeWidth="12" />
              {donutSegments.map(
                (seg) =>
                  seg.value > 0 && (
                    <circle
                      key={seg.label}
                      cx="50"
                      cy="50"
                      r="38"
                      fill="none"
                      stroke={seg.color}
                      strokeWidth="12"
                      strokeDasharray={`${seg.dash} ${seg.gap}`}
                      strokeDashoffset={-seg.offset}
                      strokeLinecap="butt"
                    />
                  )
              )}
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
              <span className="text-base font-extrabold leading-none">{metrics.totalUsers}</span>
              <span className="text-[9px] font-bold uppercase opacity-55 mt-0.5">Usuários</span>
            </div>
          </div>

          <div className="flex-1 space-y-1.5">
            {donutSegments.map((seg) => (
              <div key={seg.label} className="flex items-center justify-between text-[11px]">
                <div className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full shrink-0" style={{ backgroundColor: seg.color }} />
                  <span className="font-semibold text-slate-700">{seg.label}</span>
                </div>
                <span className="font-extrabold text-slate-900">
                  {seg.value} <span className="text-[10px] font-medium opacity-55">({seg.pct}%)</span>
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Gráfico de Barras: Atividade Histórica */}
        <div className="space-y-2">
          <p className="text-[11px] font-bold opacity-60">Atividade Histórica por Categoria</p>
          <div className="grid grid-cols-4 gap-2 items-end h-28 rounded-2xl bg-white/70 border p-3" style={{ borderColor: 'var(--border)' }}>
            {[
              { label: 'Agend.', value: metrics.logAppointments, color: '#0EA5E9' },
              { label: 'Remarc.', value: metrics.logReschedules, color: '#F59E0B' },
              { label: 'Perfil/Foto', value: metrics.logProfiles, color: '#8B5CF6' },
              { label: 'Admin/Login', value: metrics.logAuthAndAdmin, color: '#2E1428' },
            ].map((col) => {
              const heightPct = Math.max(col.value > 0 ? 20 : 6, Math.round((col.value / maxLogBar) * 100));
              return (
                <div key={col.label} className="flex flex-col items-center justify-end h-full gap-1">
                  <span className="text-[10.5px] font-extrabold">{col.value}</span>
                  <div className="w-7 flex-1 flex items-end bg-slate-100 rounded-lg overflow-hidden">
                    <div
                      className="w-full rounded-t-lg transition-all duration-500"
                      style={{ height: `${heightPct}%`, backgroundColor: col.color }}
                    />
                  </div>
                  <span className="text-[9.5px] font-bold opacity-65 truncate max-w-full">{col.label}</span>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Histórico de Logs em Linha do Tempo Horizontal (sem scrollbar) */}
      <section
        className="rounded-[24px] border p-4 space-y-3 shadow-xs"
        style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ScrollText className="h-4 w-4" style={{ color: 'var(--brand-primary)' }} />
            <h2 className="text-xs font-extrabold uppercase tracking-wider">Linha do Tempo (Logs)</h2>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="text-[10.5px] font-bold opacity-55 mr-1">{filteredLogs.length} eventos</span>
            <button
              type="button"
              onClick={() => scrollTimeline(-1)}
              aria-label="Voltar na linha do tempo"
              className="h-7 w-7 rounded-full border bg-white flex items-center justify-center hover:bg-slate-50"
              style={{ borderColor: 'var(--border)' }}
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => scrollTimeline(1)}
              aria-label="Avançar na linha do tempo"
              className="h-7 w-7 rounded-full border bg-white flex items-center justify-center hover:bg-slate-50"
              style={{ borderColor: 'var(--border)' }}
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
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

        {/* Filtros em flex-wrap (zero scrollbar horizontal) */}
        <div className="flex flex-wrap gap-1.5">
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
                className="rounded-xl px-2.5 py-1 text-[10.5px] font-bold border transition"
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

        {filteredLogs.length === 0 ? (
          <p className="py-6 text-center text-xs opacity-60">
            {loading ? 'Carregando linha do tempo...' : 'Nenhum evento encontrado para este filtro.'}
          </p>
        ) : (
          <div
            ref={timelineRef}
            className="flex gap-3 overflow-x-auto no-scrollbar snap-x snap-mandatory pt-2 pb-1"
          >
            {filteredLogs.map((log, idx) => (
              <div key={log.id} className="relative shrink-0 w-[250px] snap-start pt-5">
                {/* Trilha horizontal conectando os nós */}
                <div
                  className="absolute top-2 left-0 right-0 h-[2px]"
                  style={{
                    backgroundColor: 'var(--border)',
                    left: idx === 0 ? '14px' : '0',
                    right: idx === filteredLogs.length - 1 ? 'auto' : '0',
                    width: idx === filteredLogs.length - 1 ? '14px' : undefined,
                  }}
                />
                <span
                  className="absolute top-[3px] left-2 h-3 w-3 rounded-full border-2 border-white shadow-xs"
                  style={{ backgroundColor: 'var(--brand-primary)' }}
                />

                <div
                  className="rounded-2xl border bg-white p-3.5 space-y-2 h-full flex flex-col justify-between shadow-xs"
                  style={{ borderColor: 'var(--border)' }}
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className={`rounded-full px-2 py-0.5 text-[9.5px] font-extrabold ${roleBadgeClass(log.actor_role)}`}>
                        {getRoleDisplayLabel(log.actor_role)}
                      </span>
                      <span className="text-[10px] font-semibold opacity-55">
                        {formatDateTimeBR(log.created_at)}
                      </span>
                    </div>
                    <p className="text-xs font-extrabold truncate">{log.actor_name || 'Sistema'}</p>
                    <p className="text-[11.5px] leading-snug text-slate-700">{log.summary}</p>
                  </div>

                  <div className="pt-2 border-t text-[10px] opacity-60 space-y-0.5" style={{ borderColor: 'var(--border)' }}>
                    <p className="font-mono truncate">{log.action}</p>
                    {log.metadata?.provider_name && (
                      <p className="truncate">Fornecedor: {String(log.metadata.provider_name)}</p>
                    )}
                    {log.metadata?.service_name && (
                      <p className="truncate">Serviço: {String(log.metadata.service_name)}</p>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
