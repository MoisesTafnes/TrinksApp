import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Building2,
  CalendarCheck,
  CalendarClock,
  Camera,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  LogIn,
  RefreshCw,
  Search,
  ShieldCheck,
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
        return 'bg-[#2E1428] text-amber-100';
      case 'admin':
        return 'bg-slate-900 text-white';
      case 'staff':
        return 'bg-indigo-100 text-indigo-800';
      default:
        return 'bg-emerald-100 text-emerald-800';
    }
  };

  const donutSegments = useMemo(() => {
    const total = Math.max(1, metrics.totalUsers);
    const items = [
      { label: 'Clientes', value: metrics.clients, color: '#1F7A63' },
      { label: 'Fornecedores', value: metrics.providers, color: '#24141D' },
      { label: 'Colaboradores', value: metrics.staff, color: '#6D5AE6' },
      { label: 'Super admin', value: metrics.superAdmins, color: '#A87651' },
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
    <div className="space-y-3.5">
      {/* Botão discreto de atualização */}
      <div className="flex justify-end -mt-1">
        <button
          type="button"
          onClick={loadData}
          className="inline-flex items-center gap-1.5 rounded-full border border-[#E5D5C7] bg-white px-3 py-1 text-[11px] font-bold text-[#24141D] shadow-2xs hover:bg-[#FAF4EC] transition"
        >
          <RefreshCw className={`h-3 w-3 ${loading ? 'animate-spin' : ''}`} />
          Atualizar
        </button>
      </div>

      {/* 4 KPIs editoriais em grid 2x2 */}
      <section className="grid grid-cols-2 gap-2.5">
        <div className="rounded-[20px] border border-[#EAE0D5] bg-white p-4 shadow-[0_6px_18px_rgba(30,23,18,0.04)]">
          <p className="text-[11px] font-medium text-[#7A6B5E]">Fornecedores</p>
          <p className="mt-1.5 font-editorial-serif text-[28px] font-bold leading-none text-[#1E1712]">
            {metrics.providers}
          </p>
          <p className="mt-2 text-[10.5px] text-[#8B7D70]">Estabelecimentos ativos</p>
        </div>

        <div className="rounded-[20px] border border-[#EAE0D5] bg-white p-4 shadow-[0_6px_18px_rgba(30,23,18,0.04)]">
          <p className="text-[11px] font-medium text-[#7A6B5E]">Clientes</p>
          <p className="mt-1.5 font-editorial-serif text-[28px] font-bold leading-none text-[#1E1712]">
            {metrics.clients}
          </p>
          <p className="mt-2 text-[10.5px] text-[#8B7D70]">Clientes dos fornecedores</p>
        </div>

        <div className="rounded-[20px] border border-[#EAE0D5] bg-white p-4 shadow-[0_6px_18px_rgba(30,23,18,0.04)]">
          <p className="text-[11px] font-medium text-[#7A6B5E]">Usuários totais</p>
          <p className="mt-1.5 font-editorial-serif text-[28px] font-bold leading-none text-[#1E1712]">
            {metrics.totalUsers}
          </p>
          <p className="mt-2 text-[10.5px] text-[#8B7D70]">
            {metrics.staff} colaboradores · {metrics.superAdmins} super admin
          </p>
        </div>

        <div className="rounded-[20px] border border-[#EAE0D5] bg-white p-4 shadow-[0_6px_18px_rgba(30,23,18,0.04)]">
          <p className="text-[11px] font-medium text-[#7A6B5E]">Agendamentos</p>
          <p className="mt-1.5 font-editorial-serif text-[28px] font-bold leading-none text-[#1E1712]">
            {appointments.length}
          </p>
          <p className="mt-2 text-[10.5px] text-[#8B7D70]">
            {metrics.confirmed} confirmados · {metrics.completed} concluídos
          </p>
        </div>
      </section>

      {/* Distribuição de usuários (Donut SVG clean) */}
      <section className="rounded-[22px] border border-[#EAE0D5] bg-white p-4 space-y-3 shadow-[0_6px_18px_rgba(30,23,18,0.04)]">
        <div>
          <h2 className="font-editorial-serif text-[18px] font-bold text-[#1E1712] leading-tight">
            Distribuição de usuários
          </h2>
          <p className="text-[11px] text-[#8B7D70] mt-0.5">{metrics.totalUsers} contas no total</p>
        </div>

        <div className="flex items-center gap-4 pt-1">
          <div className="relative h-28 w-28 shrink-0">
            <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90">
              <circle cx="50" cy="50" r="38" fill="none" stroke="#F3EDE4" strokeWidth="12" />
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
              <span className="font-editorial-serif text-xl font-bold leading-none text-[#1E1712]">
                {metrics.totalUsers}
              </span>
              <span className="text-[9.5px] text-[#8B7D70] mt-0.5">usuários</span>
            </div>
          </div>

          <div className="flex-1 space-y-2">
            {donutSegments.map((seg) => (
              <div key={seg.label} className="flex items-center justify-between text-[11.5px]">
                <div className="flex items-center gap-2">
                  <span className="h-2 w-2 rounded-xs shrink-0" style={{ backgroundColor: seg.color }} />
                  <span className="font-medium text-[#4A3F35]">{seg.label}</span>
                </div>
                <span className="font-bold text-[#1E1712] tabular-nums">
                  {seg.value}{' '}
                  <span className="text-[10.5px] font-normal text-[#8B7D70] ml-0.5">{seg.pct}%</span>
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Atividade por categoria (barras finas editoriais) */}
      <section className="rounded-[22px] border border-[#EAE0D5] bg-white p-4 space-y-3 shadow-[0_6px_18px_rgba(30,23,18,0.04)]">
        <div>
          <h2 className="font-editorial-serif text-[18px] font-bold text-[#1E1712] leading-tight">
            Atividade por categoria
          </h2>
          <p className="text-[11px] text-[#8B7D70] mt-0.5">Eventos registrados nos logs</p>
        </div>

        <div className="space-y-3 pt-1">
          {[
            { label: 'Admin e login', value: metrics.logAuthAndAdmin, color: '#1E1712' },
            { label: 'Perfil e foto', value: metrics.logProfiles, color: '#A87651' },
            { label: 'Agendamentos', value: metrics.logAppointments, color: '#1F7A63' },
            { label: 'Remarcações', value: metrics.logReschedules, color: '#6D5AE6' },
          ].map((row) => (
            <div key={row.label} className="space-y-1.5">
              <div className="flex items-center justify-between text-[11.5px]">
                <span className="font-medium text-[#4A3F35]">{row.label}</span>
                <span className="font-bold text-[#1E1712] tabular-nums">{row.value}</span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-[#EFE7DC] overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-500"
                  style={{
                    width: `${Math.max(row.value > 0 ? 6 : 0, Math.round((row.value / maxLogBar) * 100))}%`,
                    backgroundColor: row.color,
                  }}
                />
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Linha do Tempo Horizontal (Logs do Sistema) */}
      <section className="rounded-[22px] border border-[#EAE0D5] bg-white p-4 space-y-3 shadow-[0_6px_18px_rgba(30,23,18,0.04)]">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="font-editorial-serif text-[18px] font-bold text-[#1E1712] leading-tight">
              Linha do tempo
            </h2>
            <p className="text-[11px] text-[#8B7D70] mt-0.5">{filteredLogs.length} eventos registrados</p>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => scrollTimeline(-1)}
              aria-label="Voltar na linha do tempo"
              className="h-7 w-7 rounded-full border border-[#E5D5C7] bg-[#FAF7F2] flex items-center justify-center hover:bg-[#F2EAE0]"
            >
              <ChevronLeft className="h-3.5 w-3.5 text-[#1E1712]" />
            </button>
            <button
              type="button"
              onClick={() => scrollTimeline(1)}
              aria-label="Avançar na linha do tempo"
              className="h-7 w-7 rounded-full border border-[#E5D5C7] bg-[#FAF7F2] flex items-center justify-center hover:bg-[#F2EAE0]"
            >
              <ChevronRight className="h-3.5 w-3.5 text-[#1E1712]" />
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="h-3.5 w-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[#8B7D70]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar cliente, fornecedor, ação..."
              className="w-full rounded-xl border border-[#EAE0D5] bg-[#FAF7F2] pl-8 pr-3 py-2 text-xs text-[#1E1712]"
            />
          </div>

          <select
            value={filter}
            onChange={(e) => setFilter(e.target.value as LogFilter)}
            aria-label="Filtrar eventos da linha do tempo"
            className="rounded-xl border border-[#EAE0D5] bg-[#FAF7F2] px-3 py-2 text-xs font-bold text-[#1E1712] shrink-0"
          >
            <option value="all">Todos</option>
            <option value="super_admin">Super Admin</option>
            <option value="login">Logins</option>
            <option value="appointment">Agendamentos</option>
            <option value="reschedule">Remarcações</option>
            <option value="profile">Fotos & Perfil</option>
          </select>
        </div>

        {filteredLogs.length === 0 ? (
          <p className="py-6 text-center text-xs text-[#8B7D70]">
            {loading ? 'Carregando linha do tempo...' : 'Nenhum evento encontrado para este filtro.'}
          </p>
        ) : (
          <div
            ref={timelineRef}
            className="flex gap-3 overflow-x-auto no-scrollbar snap-x snap-mandatory pt-2 pb-1"
          >
            {filteredLogs.map((log, idx) => {
              const actorProfile = profiles.find(
                (p) =>
                  (log.actor_id && p.id === log.actor_id) ||
                  (log.actor_email && p.email.toLowerCase() === log.actor_email.toLowerCase())
              );
              const avatarUrl =
                actorProfile?.avatar_url ||
                `https://api.dicebear.com/9.x/initials/svg?seed=${encodeURIComponent(log.actor_name || 'S')}&backgroundColor=A87651`;

              const action = log.action.toLowerCase();
              const ChangeIcon = action.startsWith('auth.')
                ? LogIn
                : action.includes('rescheduled')
                  ? CalendarClock
                  : action.startsWith('appointment.')
                    ? CalendarCheck
                    : action.includes('avatar') || action.startsWith('profile.')
                      ? Camera
                      : action.startsWith('asaas.') || action.includes('payment')
                        ? CreditCard
                        : action.startsWith('clinic.')
                          ? Building2
                          : ShieldCheck;

              return (
                <div key={log.id} className="relative shrink-0 w-[260px] snap-start pt-5">
                  <div
                    className="absolute top-2 left-0 right-0 h-[2px] bg-[#EAE0D5]"
                    style={{
                      left: idx === 0 ? '14px' : '0',
                      right: idx === filteredLogs.length - 1 ? 'auto' : '0',
                      width: idx === filteredLogs.length - 1 ? '14px' : undefined,
                    }}
                  />
                  <span className="absolute top-[3px] left-2 h-3 w-3 rounded-full border-2 border-white bg-[#A87651] shadow-xs" />

                  <div className="rounded-2xl border border-[#EAE0D5] bg-[#FAF7F2] p-3.5 space-y-2.5 h-full flex flex-col justify-between">
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className={`rounded-full px-2 py-0.5 text-[9.5px] font-extrabold ${roleBadgeClass(log.actor_role)}`}>
                          {getRoleDisplayLabel(log.actor_role)}
                        </span>
                        <span className="text-[10px] font-semibold text-[#8B7D70]">
                          {formatDateTimeBR(log.created_at)}
                        </span>
                      </div>

                      <div className="flex items-center gap-2.5">
                        <img
                          src={avatarUrl}
                          alt={log.actor_name || 'Usuário'}
                          className="h-8 w-8 rounded-full object-cover border border-[#E5D5C7] shrink-0"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-extrabold text-[#1E1712] truncate">
                            {log.actor_name || 'Sistema'}
                          </p>
                          <p className="text-[10px] text-[#7A6B5E] inline-flex items-center gap-1">
                            <ChangeIcon className="h-3 w-3 text-[#A87651] shrink-0" />
                            <span className="font-mono truncate">{log.action}</span>
                          </p>
                        </div>
                      </div>

                      <p className="text-[11.5px] leading-snug text-[#4A3F35]">{log.summary}</p>
                    </div>

                    {(log.metadata?.provider_name || log.metadata?.service_name) && (
                      <div className="pt-2 border-t border-[#EAE0D5] text-[10px] text-[#8B7D70] space-y-0.5">
                        {log.metadata?.provider_name && (
                          <p className="truncate">Fornecedor: {String(log.metadata.provider_name)}</p>
                        )}
                        {log.metadata?.service_name && (
                          <p className="truncate">Serviço: {String(log.metadata.service_name)}</p>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
