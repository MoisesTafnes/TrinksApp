import { useCallback, useEffect, useMemo, useState } from 'react';
import { MoreHorizontal, Plus, PowerOff, RotateCcw, Search, ShieldCheck, Trash2, UserCheck, UserPlus, X } from 'lucide-react';
import { backend } from '../../infrastructure/backend';
import { getRoleDisplayLabel, type User, type UserRole } from '../../domain/types';

interface SuperAdminPanelProps {
  currentUser: User;
  onProfilesChanged?: () => Promise<void>;
}

export function SuperAdminPanel({ currentUser, onProfilesChanged }: SuperAdminPanelProps) {
  const [profiles, setProfiles] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<'all' | 'admin' | 'client' | 'staff'>('all');
  const [search, setSearch] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const loadProfiles = useCallback(async () => {
    setLoading(true);
    try {
      const list = await backend.getAllProfiles();
      setProfiles(list);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao listar contas.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadProfiles();
  }, [loadProfiles]);

  const providersCount = useMemo(() => profiles.filter((p) => p.role === 'admin').length, [profiles]);
  const clientsCount = useMemo(() => profiles.filter((p) => p.role === 'client').length, [profiles]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return profiles.filter((p) => {
      const roleOk = filter === 'all' || p.role === filter;
      const textOk =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.email.toLowerCase().includes(q) ||
        (p.phone || '').toLowerCase().includes(q);
      return roleOk && textOk;
    });
  }, [profiles, filter, search]);

  const handleCreateProvider = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setErrorMsg('');
    setStatusMsg('');
    try {
      await backend.upsertAccountByEmail({
        name,
        email,
        phone,
        role: 'admin',
      });
      setName('');
      setEmail('');
      setPhone('');
      setFormOpen(false);
      setStatusMsg('Fornecedor de Serviço cadastrado/promovido com sucesso!');
      await loadProfiles();
      if (onProfilesChanged) await onProfilesChanged();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao salvar fornecedor.');
    } finally {
      setSaving(false);
    }
  };

  const handleChangeRole = async (target: User, newRole: UserRole) => {
    setBusyId(target.id);
    setErrorMsg('');
    setStatusMsg('');
    try {
      await backend.updateUserRole(target.id, newRole);
      setStatusMsg(`${target.name} agora é ${getRoleDisplayLabel(newRole)}.`);
      await loadProfiles();
      if (onProfilesChanged) await onProfilesChanged();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao alterar perfil.');
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleActive = async (target: User) => {
    const nextActive = target.active === false;
    setBusyId(target.id);
    setErrorMsg('');
    setStatusMsg('');
    try {
      await backend.setUserActive(target.id, nextActive);
      setStatusMsg(`${target.name} ${nextActive ? 'reativado(a)' : 'desativado(a)'} com sucesso.`);
      await loadProfiles();
      if (onProfilesChanged) await onProfilesChanged();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao atualizar status do usuário.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteUser = async (target: User) => {
    if (!window.confirm(`Excluir permanentemente o usuário ${target.name} (${target.email})?`)) return;
    setBusyId(target.id);
    setErrorMsg('');
    setStatusMsg('');
    try {
      await backend.deleteUserProfile(target.id);
      setStatusMsg(`${target.name} excluído(a) com sucesso.`);
      await loadProfiles();
      if (onProfilesChanged) await onProfilesChanged();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao excluir usuário. Se houver agendamentos vinculados, use Desativar.');
    } finally {
      setBusyId(null);
    }
  };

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
      {/* KPIs do Super Admin */}
      <div className="grid grid-cols-3 gap-2.5">
        <div
          className="rounded-[20px] border py-3.5 px-2 text-center"
          style={{
            backgroundColor: 'var(--surface)',
            borderColor: 'var(--border)',
            boxShadow: '0 4px 16px rgba(20, 17, 15, 0.04)',
          }}
        >
          <p className="text-[20px] font-extrabold leading-none">{providersCount}</p>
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
          <p className="text-[20px] font-extrabold leading-none">{clientsCount}</p>
          <p className="mt-1.5 text-[11px] font-medium opacity-60">Clientes</p>
        </div>
        <div
          className="rounded-[20px] border py-3.5 px-2 text-center"
          style={{
            backgroundColor: 'var(--surface)',
            borderColor: 'var(--border)',
            boxShadow: '0 4px 16px rgba(20, 17, 15, 0.04)',
          }}
        >
          <p className="text-[20px] font-extrabold leading-none">{profiles.length}</p>
          <p className="mt-1.5 text-[11px] font-medium opacity-60">Total Contas</p>
        </div>
      </div>

      {/* Cabeçalho + Novo Fornecedor */}
      <div className="flex items-center justify-between px-1">
        <p className="text-[11px] font-bold uppercase tracking-[0.16em] opacity-55 inline-flex items-center gap-1.5">
          <ShieldCheck className="h-3.5 w-3.5" style={{ color: 'var(--brand-accent)' }} />
          GESTÃO DE ACESSOS
        </p>
        <button
          type="button"
          onClick={() => {
            setFormOpen((v) => !v);
            setErrorMsg('');
          }}
          className="brand-btn inline-flex items-center gap-1 rounded-full px-3.5 py-1.5 text-[11px] font-extrabold shadow-sm"
        >
          {formOpen ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
          {formOpen ? 'Fechar' : 'Novo Fornecedor'}
        </button>
      </div>

      {statusMsg && (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-bold text-emerald-800 text-center">
          {statusMsg}
        </div>
      )}

      {errorMsg && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-bold text-rose-700 text-center">
          {errorMsg}
        </div>
      )}

      {formOpen && (
        <form onSubmit={handleCreateProvider} className="brand-card p-4 space-y-3">
          <h3 className="text-sm font-extrabold flex items-center gap-1.5">
            <UserPlus className="h-4 w-4" style={{ color: 'var(--brand-accent)' }} />
            Cadastrar / Promover Fornecedor de Serviço
          </h3>
          <p className="text-[11px] opacity-65">
            O e-mail Google informado entrará diretamente com privilégios de Fornecedor de Serviço (Admin do Studio).
          </p>
          <input
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Nome completo"
            className="w-full rounded-xl border bg-white px-3 py-2 text-xs"
            style={{ borderColor: 'var(--border)' }}
          />
          <input
            required
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="E-mail Google (ex: studio@gmail.com)"
            className="w-full rounded-xl border bg-white px-3 py-2 text-xs"
            style={{ borderColor: 'var(--border)' }}
          />
          <input
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="WhatsApp opcional (ex: +55 81 99999-9999)"
            className="w-full rounded-xl border bg-white px-3 py-2 text-xs"
            style={{ borderColor: 'var(--border)' }}
          />
          <button
            type="submit"
            disabled={saving}
            className="brand-btn w-full rounded-xl py-2.5 text-xs font-extrabold"
          >
            {saving ? 'Salvando...' : 'Salvar Fornecedor de Serviço'}
          </button>
        </form>
      )}

      {/* Busca */}
      <div className="relative">
        <Search className="pointer-events-none absolute left-3.5 top-2.5 h-4 w-4 opacity-45" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Buscar por nome, e-mail ou telefone..."
          className="w-full rounded-2xl border bg-white pl-10 pr-3 py-2 text-xs"
          style={{ borderColor: 'var(--border)' }}
        />
      </div>

      {/* Filtros horizontais */}
      <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-1">
        {[
          { id: 'all', label: 'Todos' },
          { id: 'admin', label: 'Fornecedores' },
          { id: 'client', label: 'Clientes' },
          { id: 'staff', label: 'Colaboradores' },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilter(tab.id as typeof filter)}
            className="shrink-0 whitespace-nowrap rounded-full px-4 py-1.5 text-xs font-bold border transition"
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

      {/* Lista de contas */}
      {loading ? (
        <div className="brand-card p-6 text-center text-xs opacity-65">Carregando contas...</div>
      ) : filtered.length === 0 ? (
        <div className="brand-card p-6 text-center text-xs opacity-65">Nenhuma conta encontrada.</div>
      ) : (
        <div className="space-y-2.5">
          {filtered.map((p) => {
            const isSelf = p.id === currentUser.id || p.role === 'super_admin';
            return (
              <article
                key={p.id}
                className="rounded-[20px] border p-4 space-y-3"
                style={{
                  backgroundColor: 'var(--surface)',
                  borderColor: 'var(--border)',
                  boxShadow: '0 4px 16px rgba(20, 17, 15, 0.04)',
                }}
              >
                <div className="flex items-center gap-3">
                  <img
                    src={
                      p.avatar_url ||
                      `https://api.dicebear.com/9.x/initials/svg?seed=${encodeURIComponent(p.name)}`
                    }
                    alt={p.name}
                    className="h-10 w-10 rounded-full object-cover border shrink-0"
                    style={{ borderColor: 'var(--border)' }}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <p className="text-xs font-extrabold truncate">{p.name}</p>
                      <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${roleBadgeClass(p.role)}`}>
                        {getRoleDisplayLabel(p.role)}
                      </span>
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 font-mono text-[9.5px] font-bold text-slate-600">
                        ID: {p.id.slice(0, 8)}
                      </span>
                      {p.active === false && (
                        <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[9.5px] font-bold text-rose-700">
                          Desativado
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] opacity-65 truncate">{p.email}</p>
                    {p.phone && <p className="text-[10.5px] opacity-55">{p.phone}</p>}
                  </div>

                  {!isSelf && (
                    <div className="relative shrink-0">
                      <button
                        type="button"
                        disabled={busyId === p.id}
                        onClick={() => setOpenMenuId((prev) => (prev === p.id ? null : p.id))}
                        className="rounded-full p-2 hover:bg-slate-100 transition"
                        aria-label="Opções do usuário"
                      >
                        <MoreHorizontal className="h-5 w-5 text-slate-600" />
                      </button>

                      {openMenuId === p.id && (
                        <div
                          className="absolute right-0 top-9 z-30 w-48 rounded-2xl border bg-white p-1.5 shadow-xl space-y-1"
                          style={{ borderColor: 'var(--border)' }}
                        >
                          {(p.role === 'client' || p.role === 'staff') && (
                            <button
                              type="button"
                              disabled={busyId === p.id}
                              onClick={() => {
                                setOpenMenuId(null);
                                handleChangeRole(p, 'admin');
                              }}
                              className="w-full flex items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-bold hover:bg-slate-50"
                            >
                              <UserCheck className="h-3.5 w-3.5 text-emerald-700" />
                              <span>Tornar Fornecedor</span>
                            </button>
                          )}

                          {(p.role === 'admin' || p.role === 'staff') && (
                            <button
                              type="button"
                              disabled={busyId === p.id}
                              onClick={() => {
                                setOpenMenuId(null);
                                handleChangeRole(p, 'client');
                              }}
                              className="w-full flex items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-bold hover:bg-slate-50"
                            >
                              <UserPlus className="h-3.5 w-3.5 text-sky-700" />
                              <span>Mover para Cliente</span>
                            </button>
                          )}

                          <button
                            type="button"
                            disabled={busyId === p.id}
                            onClick={() => {
                              setOpenMenuId(null);
                              handleToggleActive(p);
                            }}
                            className="w-full flex items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-bold hover:bg-slate-50"
                          >
                            {p.active === false ? (
                              <>
                                <RotateCcw className="h-3.5 w-3.5 text-emerald-600" />
                                <span>Reativar</span>
                              </>
                            ) : (
                              <>
                                <PowerOff className="h-3.5 w-3.5 text-amber-600" />
                                <span>Desativar</span>
                              </>
                            )}
                          </button>

                          <button
                            type="button"
                            disabled={busyId === p.id}
                            onClick={() => {
                              setOpenMenuId(null);
                              handleDeleteUser(p);
                            }}
                            className="w-full flex items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-bold text-rose-700 hover:bg-rose-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>Excluir</span>
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
