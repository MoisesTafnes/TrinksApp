import { useEffect, useState } from 'react';
import { Bot, Check, MapPin, Pencil, Plus, Save, Trash2 } from 'lucide-react';
import { backend } from '../lib/backend';
import {
  formatMoney,
  type AbandonedSession,
  type Category,
  type ClinicSettings,
  type Service,
  type StaffMember,
  type User,
} from '../types';

interface AdminPanelProps {
  user: User;
  clinic: ClinicSettings;
  categories: Category[];
  services: Service[];
  staff: StaffMember[];
  onRefreshAll: () => Promise<void>;
  onOpenWhatsApp: () => void;
}

export function AdminPanel({
  user,
  clinic,
  categories,
  services,
  staff,
  onRefreshAll,
  onOpenWhatsApp,
}: AdminPanelProps) {
  const [tab, setTab] = useState<'services' | 'categories' | 'staff' | 'clinic' | 'abandoned'>('services');
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const [editingServiceId, setEditingServiceId] = useState<number | null>(null);
  const [svcName, setSvcName] = useState('');
  const [svcDesc, setSvcDesc] = useState('');
  const [svcCategoryId, setSvcCategoryId] = useState<number>(categories[0]?.id ?? 1);
  const [svcPriceReais, setSvcPriceReais] = useState('180');
  const [svcDuration, setSvcDuration] = useState('60');
  const [svcIsEval, setSvcIsEval] = useState(false);
  const [svcStaffIds, setSvcStaffIds] = useState<string[]>(staff.map((s) => s.id));

  const [catName, setCatName] = useState('');
  const [catDesc, setCatDesc] = useState('');
  const [catColor, setCatColor] = useState('#059669');

  const [stName, setStName] = useState('');
  const [stEmail, setStEmail] = useState('');
  const [stPhone, setStPhone] = useState('');
  const [stSpecialty, setStSpecialty] = useState('');

  const [clName, setClName] = useState(clinic.name);
  const [clAddress, setClAddress] = useState(clinic.address);
  const [clMapsUrl, setClMapsUrl] = useState(clinic.google_maps_url);
  const [clWhatsapp, setClWhatsapp] = useState(clinic.provider_whatsapp);
  const [clOpen, setClOpen] = useState(clinic.open_hour);
  const [clClose, setClClose] = useState(clinic.close_hour);

  const [abandoned, setAbandoned] = useState<AbandonedSession[]>([]);

  useEffect(() => {
    setClName(clinic.name);
    setClAddress(clinic.address);
    setClMapsUrl(clinic.google_maps_url);
    setClWhatsapp(clinic.provider_whatsapp);
    setClOpen(clinic.open_hour);
    setClClose(clinic.close_hour);
  }, [clinic]);

  const loadAbandoned = () => {
    backend.getAbandonedSessions(user).then(setAbandoned).catch(() => undefined);
  };

  useEffect(() => {
    if (tab === 'abandoned') {
      loadAbandoned();
    }
  }, [tab]);

  const notify = (msg: string) => {
    setStatusMsg(msg);
    setErrorMsg('');
    setTimeout(() => setStatusMsg(''), 3500);
  };

  const resetServiceForm = () => {
    setEditingServiceId(null);
    setSvcName('');
    setSvcDesc('');
    setSvcCategoryId(categories[0]?.id ?? 1);
    setSvcPriceReais('180');
    setSvcDuration('60');
    setSvcIsEval(false);
    setSvcStaffIds(staff.map((s) => s.id));
  };

  const startEditService = (svc: Service) => {
    setEditingServiceId(svc.id);
    setSvcName(svc.name);
    setSvcDesc(svc.description);
    setSvcCategoryId(svc.category_id);
    setSvcPriceReais(String(svc.price_cents / 100));
    setSvcDuration(String(svc.duration_minutes));
    setSvcIsEval(svc.is_evaluation);
    setSvcStaffIds(svc.staff.map((s) => s.id));
  };

  const handleSaveService = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    try {
      const priceCents = svcIsEval ? 0 : Math.round((Number(svcPriceReais.replace(',', '.')) || 0) * 100);
      await backend.saveService(editingServiceId, {
        name: svcName,
        description: svcDesc,
        category_id: Number(svcCategoryId),
        price_cents: priceCents,
        duration_minutes: Number(svcDuration) || 30,
        is_evaluation: svcIsEval,
        requires_payment: !svcIsEval,
        staff_ids: svcStaffIds,
      });
      notify(editingServiceId ? 'Serviço atualizado com sucesso!' : 'Serviço cadastrado com sucesso!');
      resetServiceForm();
      await onRefreshAll();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao salvar serviço.');
    }
  };

  const handleDeleteService = async (id: number) => {
    try {
      await backend.deleteService(id);
      notify('Serviço removido do catálogo.');
      await onRefreshAll();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao remover serviço.');
    }
  };

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    try {
      await backend.createCategory({ name: catName, description: catDesc, color: catColor });
      setCatName('');
      setCatDesc('');
      notify('Categoria criada!');
      await onRefreshAll();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao criar categoria.');
    }
  };

  const handleDeleteCategory = async (id: number) => {
    try {
      await backend.deleteCategory(id);
      notify('Categoria excluída.');
      await onRefreshAll();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao excluir categoria.');
    }
  };

  const handleCreateStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    try {
      await backend.createStaff({ name: stName, email: stEmail, phone: stPhone, specialty: stSpecialty });
      setStName('');
      setStEmail('');
      setStPhone('');
      setStSpecialty('');
      notify('Responsável cadastrado!');
      await onRefreshAll();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao cadastrar colaborador.');
    }
  };

  const handleSaveClinic = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    try {
      await backend.updateClinic({
        name: clName,
        address: clAddress,
        google_maps_url: clMapsUrl,
        provider_whatsapp: clWhatsapp,
        open_hour: clOpen,
        close_hour: clClose,
      });
      notify('Dados da clínica e Google Maps atualizados!');
      await onRefreshAll();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao salvar configurações.');
    }
  };

  const handleSimulateAbandoned = async (clientId: string, day: 1 | 2 | 3) => {
    await backend.simulateAutomation({ clientId, abandonedDay: day });
    notify(`Mensagem de recuperação IA (Dia ${day}/3) disparada no WhatsApp!`);
    loadAbandoned();
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900">Painel do Fornecedor / Admin</h1>
        <p className="text-xs text-slate-500 mt-0.5">
          Cadastre serviços (preço, duração, categoria e responsáveis), configure o Google Maps e monitore a IA.
        </p>
      </div>

      <div className="flex gap-2 overflow-x-auto pb-1">
        {[
          { id: 'services', label: 'Serviços' },
          { id: 'categories', label: 'Categorias' },
          { id: 'staff', label: 'Responsáveis' },
          { id: 'clinic', label: 'Clínica & Maps' },
          { id: 'abandoned', label: 'Recuperação IA (3 dias)' },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id as typeof tab)}
            className={`shrink-0 rounded-full px-4 py-2 text-xs font-bold transition ${
              tab === item.id
                ? 'bg-slate-900 text-white shadow'
                : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {statusMsg && (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-bold text-emerald-800">
          {statusMsg}
        </div>
      )}
      {errorMsg && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-bold text-rose-700">
          {errorMsg}
        </div>
      )}

      {tab === 'services' && (
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-5">
          <form
            onSubmit={handleSaveService}
            className="lg:col-span-2 rounded-3xl border border-slate-200 bg-white p-5 space-y-3 h-fit shadow-sm"
          >
            <h2 className="text-sm font-extrabold text-slate-900">
              {editingServiceId ? 'Editar Serviço' : 'Novo Serviço'}
            </h2>

            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">Nome do serviço</label>
              <input
                required
                value={svcName}
                onChange={(e) => setSvcName(e.target.value)}
                placeholder="Ex: Limpeza de Pele Premium"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">Categoria</label>
              <select
                value={svcCategoryId}
                onChange={(e) => setSvcCategoryId(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Preço (R$)</label>
                <input
                  type="number"
                  step="0.01"
                  disabled={svcIsEval}
                  value={svcIsEval ? '0' : svcPriceReais}
                  onChange={(e) => setSvcPriceReais(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs disabled:bg-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Duração (min)</label>
                <input
                  type="number"
                  min={15}
                  step={15}
                  value={svcDuration}
                  onChange={(e) => setSvcDuration(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                />
              </div>
            </div>

            <label className="flex items-center gap-2 rounded-xl bg-sky-50 px-3 py-2 text-xs font-bold text-sky-900 cursor-pointer">
              <input
                type="checkbox"
                checked={svcIsEval}
                onChange={(e) => setSvcIsEval(e.target.checked)}
                className="rounded text-sky-600"
              />
              É Avaliação Presencial (sem pagamento prévio)
            </label>

            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">Descrição</label>
              <textarea
                rows={2}
                value={svcDesc}
                onChange={(e) => setSvcDesc(e.target.value)}
                placeholder="Detalhes do atendimento..."
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1.5">Responsáveis pelo atendimento</label>
              <div className="space-y-1.5 max-h-36 overflow-y-auto">
                {staff.map((st) => {
                  const checked = svcStaffIds.includes(st.id);
                  return (
                    <label
                      key={st.id}
                      className="flex items-center gap-2 rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs cursor-pointer hover:bg-slate-50"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) => {
                          if (e.target.checked) setSvcStaffIds([...svcStaffIds, st.id]);
                          else setSvcStaffIds(svcStaffIds.filter((id) => id !== st.id));
                        }}
                      />
                      <span className="font-semibold text-slate-800">{st.name}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            <div className="flex gap-2 pt-1">
              {editingServiceId && (
                <button
                  type="button"
                  onClick={resetServiceForm}
                  className="w-1/3 rounded-xl border border-slate-200 py-2.5 text-xs font-bold text-slate-600"
                >
                  Cancelar
                </button>
              )}
              <button
                type="submit"
                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 py-2.5 text-xs font-extrabold text-white hover:bg-emerald-700"
              >
                <Save className="h-3.5 w-3.5" />
                {editingServiceId ? 'Salvar Alterações' : 'Cadastrar Serviço'}
              </button>
            </div>
          </form>

          <div className="lg:col-span-3 space-y-2.5">
            {services.map((svc) => (
              <div
                key={svc.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span
                      className="rounded-full px-2 py-0.5 text-[10px] font-bold text-white"
                      style={{ backgroundColor: svc.category_color }}
                    >
                      {svc.category_name}
                    </span>
                    <span className="text-xs font-extrabold text-slate-900">
                      {svc.is_evaluation ? 'Gratuito (Avaliação)' : formatMoney(svc.price_cents)}
                    </span>
                    <span className="text-xs text-slate-500">• {svc.duration_minutes} min</span>
                  </div>
                  <h3 className="mt-1 text-sm font-bold text-slate-900">{svc.name}</h3>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Responsáveis: {svc.staff.map((s) => s.name).join(', ') || 'Nenhum'}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => startEditService(svc)}
                    className="rounded-xl border border-slate-200 p-2 text-slate-600 hover:bg-slate-100"
                    title="Editar"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteService(svc.id)}
                    className="rounded-xl border border-slate-200 p-2 text-rose-600 hover:bg-rose-50"
                    title="Remover"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'categories' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <form
            onSubmit={handleCreateCategory}
            className="rounded-3xl border border-slate-200 bg-white p-5 space-y-3 h-fit"
          >
            <h2 className="text-sm font-extrabold text-slate-900">Nova Categoria</h2>
            <input
              required
              value={catName}
              onChange={(e) => setCatName(e.target.value)}
              placeholder="Nome da categoria"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
            />
            <input
              value={catDesc}
              onChange={(e) => setCatDesc(e.target.value)}
              placeholder="Descrição curta"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
            />
            <div className="flex items-center gap-3">
              <label className="text-xs font-bold text-slate-600">Cor da etiqueta:</label>
              <input
                type="color"
                value={catColor}
                onChange={(e) => setCatColor(e.target.value)}
                className="h-8 w-14 rounded border border-slate-200"
              />
            </div>
            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-900 py-2.5 text-xs font-bold text-white"
            >
              <Plus className="h-4 w-4" />
              Adicionar Categoria
            </button>
          </form>

          <div className="space-y-2.5">
            {categories.map((c) => (
              <div
                key={c.id}
                className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-4"
              >
                <div className="flex items-center gap-3">
                  <span className="h-4 w-4 rounded-full shrink-0" style={{ backgroundColor: c.color }} />
                  <div>
                    <p className="text-sm font-bold text-slate-900">{c.name}</p>
                    <p className="text-xs text-slate-500">{c.description}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleDeleteCategory(c.id)}
                  className="rounded-xl border border-slate-200 p-2 text-rose-600 hover:bg-rose-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'staff' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <form
            onSubmit={handleCreateStaff}
            className="rounded-3xl border border-slate-200 bg-white p-5 space-y-3 h-fit"
          >
            <h2 className="text-sm font-extrabold text-slate-900">Adicionar Responsável / Colaborador</h2>
            <input
              required
              value={stName}
              onChange={(e) => setStName(e.target.value)}
              placeholder="Nome completo (Ex: Dra. Beatriz Lima)"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
            />
            <input
              required
              type="email"
              value={stEmail}
              onChange={(e) => setStEmail(e.target.value)}
              placeholder="E-mail Google do colaborador"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
            />
            <input
              value={stPhone}
              onChange={(e) => setStPhone(e.target.value)}
              placeholder="WhatsApp (+55 11 ...)"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
            />
            <input
              value={stSpecialty}
              onChange={(e) => setStSpecialty(e.target.value)}
              placeholder="Especialidade"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
            />
            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 py-2.5 text-xs font-bold text-white"
            >
              <Plus className="h-4 w-4" />
              Cadastrar Responsável
            </button>
          </form>

          <div className="space-y-2.5">
            {staff.map((st) => (
              <div
                key={st.id}
                className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-4"
              >
                <div className="flex items-center gap-3">
                  <img src={st.avatar_url || ''} alt={st.name} className="h-10 w-10 rounded-full" />
                  <div>
                    <p className="text-sm font-bold text-slate-900">{st.name}</p>
                    <p className="text-xs text-slate-500">
                      {st.specialty} • {st.email}
                    </p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'clinic' && (
        <form
          onSubmit={handleSaveClinic}
          className="rounded-3xl border border-slate-200 bg-white p-6 space-y-4 max-w-2xl"
        >
          <div className="flex items-center gap-2">
            <MapPin className="h-5 w-5 text-sky-600" />
            <h2 className="text-sm font-extrabold text-slate-900">Endereço, Google Maps & WhatsApp do Prestador</h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-slate-600 mb-1">Nome do Estúdio / Clínica</label>
              <input
                value={clName}
                onChange={(e) => setClName(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-slate-600 mb-1">Endereço completo</label>
              <input
                value={clAddress}
                onChange={(e) => setClAddress(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-slate-600 mb-1">
                Link do endereço no Google Maps (exibido abaixo da avaliação presencial)
              </label>
              <input
                value={clMapsUrl}
                onChange={(e) => setClMapsUrl(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">WhatsApp do Prestador</label>
              <input
                value={clWhatsapp}
                onChange={(e) => setClWhatsapp(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Abre às</label>
                <input
                  type="time"
                  value={clOpen}
                  onChange={(e) => setClOpen(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Fecha às</label>
                <input
                  type="time"
                  value={clClose}
                  onChange={(e) => setClClose(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                />
              </div>
            </div>
          </div>

          <button
            type="submit"
            className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-5 py-2.5 text-xs font-bold text-white hover:bg-slate-800"
          >
            <Check className="h-4 w-4" />
            Salvar Configurações
          </button>
        </form>
      )}

      {tab === 'abandoned' && (
        <div className="space-y-3">
          <div className="flex items-center justify-between rounded-2xl bg-indigo-50 border border-indigo-200 p-4">
            <div className="flex items-center gap-3">
              <Bot className="h-6 w-6 text-indigo-600 shrink-0" />
              <div>
                <p className="text-xs font-extrabold text-indigo-950">
                  Follow-up Automático de Agenda Não Concluída (3 dias)
                </p>
                <p className="text-[11px] text-indigo-700">
                  Clientes que acessaram o sistema e não concluíram o agendamento recebem mensagens da IA no WhatsApp
                  por 3 dias perguntando se precisam de ajuda.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onOpenWhatsApp}
              className="shrink-0 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-bold text-white"
            >
              Ver WhatsApp
            </button>
          </div>

          {abandoned.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-xs text-slate-500">
              Nenhuma visita abandonada registrada ainda.
            </div>
          ) : (
            abandoned.map((sess) => (
              <div
                key={sess.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold text-slate-900">{sess.client_name}</span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        sess.status === 'converted'
                          ? 'bg-emerald-100 text-emerald-800'
                          : sess.status === 'completed'
                            ? 'bg-slate-200 text-slate-700'
                            : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {sess.status === 'converted'
                        ? 'Agendou'
                        : sess.status === 'completed'
                          ? 'Ciclo 3 dias concluído'
                          : 'Em acompanhamento IA'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {sess.client_phone} • Serviço visto: {sess.service_name || 'Página inicial'}
                  </p>
                  <p className="text-[11px] text-slate-500 mt-1">
                    Dia 1: {sess.day_1_sent_at ? '✅ Enviado' : '⏳ Pendente'} • Dia 2:{' '}
                    {sess.day_2_sent_at ? '✅ Enviado' : '⏳ Pendente'} • Dia 3:{' '}
                    {sess.day_3_sent_at ? '✅ Enviado' : '⏳ Pendente'}
                  </p>
                </div>

                {sess.status === 'active' && (
                  <div className="flex gap-1.5">
                    {!sess.day_1_sent_at && (
                      <button
                        type="button"
                        onClick={() => handleSimulateAbandoned(sess.client_id, 1)}
                        className="rounded-xl bg-slate-900 px-3 py-1.5 text-[11px] font-bold text-white"
                      >
                        Simular Dia 1
                      </button>
                    )}
                    {sess.day_1_sent_at && !sess.day_2_sent_at && (
                      <button
                        type="button"
                        onClick={() => handleSimulateAbandoned(sess.client_id, 2)}
                        className="rounded-xl bg-slate-900 px-3 py-1.5 text-[11px] font-bold text-white"
                      >
                        Simular Dia 2
                      </button>
                    )}
                    {sess.day_2_sent_at && !sess.day_3_sent_at && (
                      <button
                        type="button"
                        onClick={() => handleSimulateAbandoned(sess.client_id, 3)}
                        className="rounded-xl bg-slate-900 px-3 py-1.5 text-[11px] font-bold text-white"
                      >
                        Simular Dia 3
                      </button>
                    )}
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
