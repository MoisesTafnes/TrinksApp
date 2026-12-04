import { useEffect, useState } from 'react';
import {
  Bot,
  BrainCircuit,
  Camera,
  Check,
  ImagePlus,
  Loader2,
  LogOut,
  MapPin,
  Palette,
  Pencil,
  Plus,
  PowerOff,
  QrCode,
  RefreshCw,
  RotateCcw,
  Save,
  Send,
  Sparkles,
  Trash2,
  Volume2,
  Wand2,
} from 'lucide-react';
import { backend } from '../lib/backend';
import {
  applyThemePalette,
  DEFAULT_THEME_PALETTE,
  extractPaletteFromImage,
  POC_BRAND_IMAGES,
  THEME_PRESETS,
  type ThemePalette,
} from '../lib/theme';
import { speakGestVez } from '../lib/voice';
import {
  formatMoney,
  type AbandonedSession,
  type Category,
  type ClinicSettings,
  type Service,
  type StaffMember,
  type User,
  type WhatsAppAgentStatus,
} from '../types';

interface KnowledgeEntry {
  id: number;
  category: string;
  title: string;
  content: string;
  keywords: string;
}

interface AiHealthInfo {
  ok: boolean;
  engine: string;
  geminiConfigured: boolean;
  voice: string;
  categoriesCount: number;
  categories: string[];
  articlesCount: number;
}

interface AdminPanelProps {
  user: User;
  clinic: ClinicSettings;
  categories: Category[];
  services: Service[];
  staff: StaffMember[];
  initialSubTab?: 'palette' | 'whatsapp' | 'ai' | 'services' | 'categories' | 'staff' | 'clinic' | 'abandoned';
  onRefreshAll: () => Promise<void>;
  onOpenWhatsApp: () => void;
  onLogout: () => void;
}

export function AdminPanel({
  user,
  clinic,
  categories,
  services,
  staff,
  initialSubTab = 'palette',
  onRefreshAll,
  onOpenWhatsApp,
  onLogout,
}: AdminPanelProps) {
  const [tab, setTab] = useState<
    'palette' | 'whatsapp' | 'ai' | 'services' | 'categories' | 'staff' | 'clinic' | 'abandoned'
  >(initialSubTab);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // Estado WPPConnect QR Code & Voz GestVez
  const [wppStatus, setWppStatus] = useState<WhatsAppAgentStatus | null>(null);
  const [wppBusy, setWppBusy] = useState(false);

  // Estado Agente de IA + Base Categorizada (`wb-ai-agent`)
  const [aiHealth, setAiHealth] = useState<AiHealthInfo | null>(null);
  const [kbEntries, setKbEntries] = useState<KnowledgeEntry[]>([]);
  const [kbFilterCat, setKbFilterCat] = useState<string>('Todas');
  const [geminiKeyInput, setGeminiKeyInput] = useState('');
  const [aiTestQuestion, setAiTestQuestion] = useState('');
  const [aiTestReply, setAiTestReply] = useState('');
  const [aiTesting, setAiTesting] = useState(false);
  const [kbCategory, setKbCategory] = useState('Sobrancelhas & Fiber Brow');
  const [kbTitle, setKbTitle] = useState('');
  const [kbKeywords, setKbKeywords] = useState('');
  const [kbContent, setKbContent] = useState('');

  // Paleta de cores do negócio
  const [palette, setPalette] = useState<ThemePalette>(clinic.theme_palette || DEFAULT_THEME_PALETTE);
  const [extracting, setExtracting] = useState(false);

  // Serviços (mínimo 4 fotos obrigatórias)
  const [editingServiceId, setEditingServiceId] = useState<number | null>(null);
  const [svcName, setSvcName] = useState('');
  const [svcDesc, setSvcDesc] = useState('');
  const [svcCategoryId, setSvcCategoryId] = useState<number>(categories[0]?.id ?? 1);
  const [svcPriceReais, setSvcPriceReais] = useState('280');
  const [svcDuration, setSvcDuration] = useState('60');
  const [svcIsEval, setSvcIsEval] = useState(false);
  const [svcStaffIds, setSvcStaffIds] = useState<string[]>(staff.map((s) => s.id));
  const [svcPhotos, setSvcPhotos] = useState<string[]>([]);
  const [uploadingSvcPhoto, setUploadingSvcPhoto] = useState(false);

  const [catName, setCatName] = useState('');
  const [catDesc, setCatDesc] = useState('');
  const [catColor, setCatColor] = useState('#C59B5F');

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
    if (clinic.theme_palette) {
      setPalette(clinic.theme_palette);
    }
  }, [clinic]);

  const loadAbandoned = () => {
    backend.getAbandonedSessions(user).then(setAbandoned).catch(() => undefined);
  };

  useEffect(() => {
    setTab(initialSubTab);
  }, [initialSubTab]);

  useEffect(() => {
    if (tab === 'abandoned') {
      loadAbandoned();
    }
  }, [tab]);

  const loadWppStatus = () => {
    backend
      .getWhatsAppAgentStatus()
      .then((s) => {
        setWppStatus(s);
      })
      .catch(() => undefined);
  };

  useEffect(() => {
    if (tab !== 'whatsapp') return;
    loadWppStatus();
    const timer = setInterval(loadWppStatus, 3000);
    return () => clearInterval(timer);
  }, [tab]);

  const loadAiData = async () => {
    try {
      const [hRes, kbRes] = await Promise.all([
        fetch('/ai-api/health'),
        fetch('/ai-api/knowledge'),
      ]);
      if (hRes.ok) setAiHealth((await hRes.json()) as AiHealthInfo);
      if (kbRes.ok) {
        const kbData = (await kbRes.json()) as { entries?: KnowledgeEntry[] };
        setKbEntries(kbData.entries || []);
      }
    } catch {
      // ignore if ai container offline
    }
  };

  useEffect(() => {
    if (tab === 'ai') {
      loadAiData();
    }
  }, [tab]);

  const handleSaveGeminiKey = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    try {
      const res = await fetch('/ai-api/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ geminiApiKey: geminiKeyInput.trim() }),
      });
      if (!res.ok) throw new Error('Falha ao salvar chave no container wb-ai-agent.');
      setGeminiKeyInput('');
      notify('Chave do Google Gemini salva no container de IA!');
      await loadAiData();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao configurar Gemini.');
    }
  };

  const handleTestAi = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!aiTestQuestion.trim()) return;
    setAiTesting(true);
    setErrorMsg('');
    try {
      const res = await fetch('/ai-api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: aiTestQuestion.trim(),
          clientName: user.name,
          includeAudio: false,
        }),
      });
      if (!res.ok) throw new Error('Container de IA indisponível.');
      const data = (await res.json()) as { reply: string; matchedCategory?: string };
      setAiTestReply(data.reply);
      await speakGestVez(data.reply);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao consultar o agente de IA.');
    } finally {
      setAiTesting(false);
    }
  };

  const handleAddKnowledge = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    try {
      const res = await fetch('/ai-api/knowledge', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          category: kbCategory,
          title: kbTitle,
          keywords: kbKeywords,
          content: kbContent,
        }),
      });
      if (!res.ok) throw new Error('Erro ao cadastrar conhecimento na IA.');
      setKbTitle('');
      setKbKeywords('');
      setKbContent('');
      notify('Conhecimento adicionado à base da IA!');
      await loadAiData();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao salvar conhecimento.');
    }
  };

  const handleDeleteKnowledge = async (id: number) => {
    try {
      await fetch(`/ai-api/knowledge/${id}`, { method: 'DELETE' });
      notify('Item removido da base da IA.');
      await loadAiData();
    } catch {
      // ignore
    }
  };

  const handleWppAction = async (action: 'connect' | 'restart' | 'disconnect') => {
    setWppBusy(true);
    setErrorMsg('');
    try {
      const next = await backend.requestWhatsAppAgentAction(action, '/wpp-api');
      setWppStatus(next);
      notify(
        action === 'disconnect'
          ? 'WhatsApp desconectado.'
          : 'Solicitação enviada ao WPPConnect! Aguardando QR Code...'
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao comunicar com o WPPConnect.');
    } finally {
      setWppBusy(false);
    }
  };

  const handleToggleVoice = async (enabled: boolean) => {
    setErrorMsg('');
    try {
      const next = await backend.updateWhatsAppAgentConfig({ voice_enabled: enabled });
      setWppStatus(next);
      notify(enabled ? 'Respostas em áudio (Voz GestVez) ativadas!' : 'Respostas em áudio desativadas.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao atualizar voz.');
    }
  };

  const notify = (msg: string) => {
    setStatusMsg(msg);
    setErrorMsg('');
    setTimeout(() => setStatusMsg(''), 3500);
  };

  const previewPalette = (next: ThemePalette) => {
    setPalette(next);
    applyThemePalette(next);
  };

  const handleExtractFromUrl = async (src: string, label: string) => {
    setExtracting(true);
    setErrorMsg('');
    try {
      const extracted = await extractPaletteFromImage(src, label);
      previewPalette(extracted);
      notify(`Paleta extraída de "${label}"! Clique em Salvar Paleta para aplicar a todos os usuários.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao extrair paleta.');
    } finally {
      setExtracting(false);
    }
  };

  const handleExtractFromFile = async (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      handleExtractFromUrl(String(reader.result), file.name.replace(/\.[^.]+$/, ''));
    };
    reader.readAsDataURL(file);
  };

  const handleSavePalette = async () => {
    setErrorMsg('');
    try {
      await backend.updateClinic({ theme_palette: palette });
      applyThemePalette(palette);
      notify('Paleta de cores do negócio salva e aplicada ao sistema completo!');
      await onRefreshAll();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao salvar paleta.');
    }
  };

  const resetServiceForm = () => {
    setEditingServiceId(null);
    setSvcName('');
    setSvcDesc('');
    setSvcCategoryId(categories[0]?.id ?? 1);
    setSvcPriceReais('280');
    setSvcDuration('60');
    setSvcIsEval(false);
    setSvcStaffIds(staff.map((s) => s.id));
    setSvcPhotos([]);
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
    setSvcPhotos(svc.photos || []);
  };

  const handleServicePhotosUpload = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploadingSvcPhoto(true);
    setErrorMsg('');
    try {
      const uploaded: string[] = [];
      for (const file of Array.from(files)) {
        const url = await backend.uploadServicePhoto(file);
        uploaded.push(url);
      }
      setSvcPhotos((prev) => [...prev, ...uploaded]);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao enviar foto do serviço.');
    } finally {
      setUploadingSvcPhoto(false);
    }
  };

  const handleSaveService = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (svcPhotos.length < 4) {
      setErrorMsg(`Cada serviço deve ter no mínimo 4 fotos cadastradas (atual: ${svcPhotos.length}/4).`);
      return;
    }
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
        photos: svcPhotos,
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

  const pocCards = [
    { src: '/poc/fiber-brow.jpg', label: 'WB Fiber Brow' },
    { src: '/poc/skincare-wb.jpg', label: 'WB Studio Beleza' },
    { src: '/poc/restauracao-fios.jpg', label: 'WB Restauração' },
  ];

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-lg font-extrabold">Perfil do Administrador</h1>
        <p className="text-xs opacity-70 mt-0.5">
          Personalize a paleta de cores do sistema com a identidade do negócio e gerencie serviços (mín. 4 fotos).
        </p>
      </div>

      {/* Sub-abas */}
      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {[
          { id: 'palette', label: 'Paleta & Marca' },
          { id: 'whatsapp', label: 'WhatsApp (QR Code)' },
          { id: 'ai', label: 'IA & Base' },
          { id: 'services', label: 'Serviços (4+ fotos)' },
          { id: 'categories', label: 'Categorias' },
          { id: 'staff', label: 'Responsáveis' },
          { id: 'clinic', label: 'Clínica & Maps' },
          { id: 'abandoned', label: 'IA (3 dias)' },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id as typeof tab)}
            className="shrink-0 rounded-full px-3.5 py-1.5 text-[11px] font-bold border transition"
            style={
              tab === item.id
                ? { backgroundColor: 'var(--brand-dark)', color: '#fff', borderColor: 'var(--brand-dark)' }
                : { backgroundColor: 'var(--surface)', color: 'var(--text)', borderColor: 'var(--border)' }
            }
          >
            {item.label}
          </button>
        ))}
      </div>

      {statusMsg && (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-bold text-emerald-800">
          {statusMsg}
        </div>
      )}
      {errorMsg && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-bold text-rose-700">
          {errorMsg}
        </div>
      )}

      {/* TAB: WHATSAPP WPPCONNECT REAL (QR CODE + VOZ GESTVEZ) */}
      {tab === 'whatsapp' && (
        <div className="space-y-4">
          <div className="brand-card p-4 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <QrCode className="h-4 w-4" style={{ color: 'var(--brand-primary)' }} />
                <h2 className="text-xs font-extrabold uppercase tracking-wider">
                  Conectar WhatsApp ao Agente (WPPConnect)
                </h2>
              </div>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${
                  wppStatus?.status === 'connected'
                    ? 'bg-emerald-100 text-emerald-800'
                    : wppStatus?.status === 'qr_ready'
                      ? 'bg-amber-100 text-amber-800'
                      : 'bg-slate-100 text-slate-600'
                }`}
              >
                {wppStatus?.status === 'connected'
                  ? 'Conectado'
                  : wppStatus?.status === 'qr_ready'
                    ? 'QR Pronto'
                    : wppStatus?.status === 'starting'
                      ? 'Iniciando...'
                      : 'Desconectado'}
              </span>
            </div>

            {wppStatus?.last_error && (
              <div className="rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-[11px] text-rose-700">
                {wppStatus.last_error}
              </div>
            )}

            {/* Área do QR Code ao vivo */}
            {wppStatus?.qr_code_base64 ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-4 flex flex-col items-center text-center space-y-3">
                <img
                  src={wppStatus.qr_code_base64}
                  alt="QR Code WPPConnect"
                  className="h-56 w-56 rounded-xl border border-slate-100 object-contain"
                />
                <p className="text-xs font-bold text-slate-800">
                  Abra o WhatsApp no celular → Aparelhos conectados → Conectar aparelho
                </p>
                <p className="text-[11px] text-slate-500">
                  Atualizando status automaticamente a cada 3 segundos...
                </p>
              </div>
            ) : wppStatus?.status === 'starting' ? (
              <div className="rounded-2xl border border-dashed p-6 flex flex-col items-center text-center gap-2">
                <Loader2 className="h-7 w-7 animate-spin" style={{ color: 'var(--brand-primary)' }} />
                <p className="text-xs font-bold">Iniciando navegador WPPConnect e gerando QR Code...</p>
                <p className="text-[11px] opacity-70">
                  Aguarde alguns segundos. Se não aparecer, verifique se o container `wb-wppconnect` está ativo (`docker compose up -d --build`).
                </p>
              </div>
            ) : wppStatus?.status === 'connected' ? (
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 space-y-1.5">
                <p className="text-xs font-extrabold text-emerald-900">WhatsApp conectado e ativo!</p>
                <p className="text-[11px] text-emerald-800">
                  Número conectado: <strong>{wppStatus.connected_phone || 'Sessão autenticada'}</strong>{' '}
                  {wppStatus.connected_name ? `(${wppStatus.connected_name})` : ''}
                </p>
              </div>
            ) : (
              <div className="rounded-2xl border border-dashed p-4 text-center text-xs opacity-75">
                Clique abaixo para gerar o QR Code e parear o WhatsApp da clínica com o agente WPPConnect.
              </div>
            )}

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={wppBusy}
                onClick={() => handleWppAction(wppStatus?.status === 'qr_ready' ? 'restart' : 'connect')}
                className="brand-btn inline-flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-bold"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                {wppStatus?.status === 'qr_ready' ? 'Gerar Novo QR' : 'Conectar WhatsApp'}
              </button>
              <button
                type="button"
                disabled={wppBusy || wppStatus?.status === 'disconnected'}
                onClick={() => handleWppAction('disconnect')}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 py-2.5 text-xs font-bold text-rose-700 disabled:opacity-45"
              >
                <PowerOff className="h-3.5 w-3.5" />
                Desconectar
              </button>
            </div>
          </div>

          {/* Configuração de Áudio — Voz do GestVez */}
          <div className="brand-card p-4 space-y-3">
            <div className="flex items-center gap-2">
              <Volume2 className="h-4 w-4" style={{ color: 'var(--brand-primary)' }} />
              <h2 className="text-xs font-extrabold uppercase tracking-wider">
                Resposta em Áudio (Mesma Voz do GestVez)
              </h2>
            </div>

            <label className="brand-soft-box flex items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-xs font-bold cursor-pointer">
              <span>Enviar respostas do WhatsApp também em áudio PTT</span>
              <input
                type="checkbox"
                checked={wppStatus?.voice_enabled ?? true}
                onChange={(e) => handleToggleVoice(e.target.checked)}
              />
            </label>

            <p className="text-[11px] opacity-75">
              Perfil configurado: <strong>Voz Feminina PT-BR (Francisca / Maria • Rate 1.2x • Pitch 1.1)</strong> —
              idêntica ao monitor de chamadas do GestVez.
            </p>

            <button
              type="button"
              onClick={() =>
                speakGestVez(
                  `Olá! Aqui é a assistente do ${clinic.name}. Seu atendimento está confirmado e enviaremos um lembrete duas horas antes!`
                )
              }
              className="brand-btn-dark w-full inline-flex items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-bold"
            >
              <Volume2 className="h-4 w-4" />
              Testar Voz do GestVez agora
            </button>
          </div>
        </div>
      )}

      {/* TAB: AGENTE DE IA EM CONTAINER (GOOGLE GEMINI + BASE POR CATEGORIAS) */}
      {tab === 'ai' && (
        <div className="space-y-4">
          <div className="brand-card p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <BrainCircuit className="h-4 w-4" style={{ color: 'var(--brand-primary)' }} />
                <h2 className="text-xs font-extrabold uppercase tracking-wider">
                  Agente de IA em Container (`wb-ai-agent`)
                </h2>
              </div>
              <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-bold text-emerald-800">
                {aiHealth?.ok ? 'Online' : 'Conectando...'}
              </span>
            </div>

            <div className="rounded-2xl p-3 text-xs space-y-1" style={{ backgroundColor: 'var(--bg)', border: '1px solid var(--border)' }}>
              <p>
                Motor ativo: <strong>{aiHealth?.engine || 'Google Gemini / Base Categorizada'}</strong>
              </p>
              <p>
                Voz oficial: <strong>{aiHealth?.voice || 'pt-BR-FranciscaNeural (Voz GestVez)'}</strong>
              </p>
              <p>
                Conhecimento carregado: <strong>{aiHealth?.articlesCount || kbEntries.length} artigos</strong> em{' '}
                <strong>{aiHealth?.categoriesCount || 6} categorias</strong>
              </p>
            </div>

            <form onSubmit={handleSaveGeminiKey} className="space-y-2">
              <label className="block text-[11px] font-bold opacity-75">
                Chave Google Gemini API ({aiHealth?.geminiConfigured ? 'Configurada ✅' : 'Opcional — IA do Google'})
              </label>
              <div className="flex gap-2">
                <input
                  type="password"
                  value={geminiKeyInput}
                  onChange={(e) => setGeminiKeyInput(e.target.value)}
                  placeholder="Cole sua GEMINI_API_KEY aqui..."
                  className="flex-1 rounded-xl border px-3 py-2 text-xs"
                  style={{ borderColor: 'var(--border)' }}
                />
                <button type="submit" className="brand-btn rounded-xl px-4 py-2 text-xs font-bold">
                  Ativar
                </button>
              </div>
            </form>
          </div>

          <div className="brand-card p-4 space-y-3">
            <h3 className="text-xs font-extrabold uppercase tracking-wider">Testar IA + Voz GestVez</h3>
            <form onSubmit={handleTestAi} className="flex gap-2">
              <input
                value={aiTestQuestion}
                onChange={(e) => setAiTestQuestion(e.target.value)}
                placeholder="Ex: Como funciona o Fiber Brow?"
                className="flex-1 rounded-xl border px-3 py-2 text-xs"
                style={{ borderColor: 'var(--border)' }}
              />
              <button
                type="submit"
                disabled={aiTesting || !aiTestQuestion.trim()}
                className="brand-btn rounded-xl px-3.5 py-2 text-xs font-bold inline-flex items-center gap-1"
              >
                <Send className="h-3.5 w-3.5" />
                {aiTesting ? '...' : 'Perguntar'}
              </button>
            </form>

            {aiTestReply && (
              <div className="brand-soft-box rounded-2xl p-3 text-xs space-y-2">
                <p className="whitespace-pre-line leading-relaxed">{aiTestReply}</p>
                <button
                  type="button"
                  onClick={() => speakGestVez(aiTestReply)}
                  className="inline-flex items-center gap-1 rounded-full bg-white px-3 py-1 text-[11px] font-bold shadow-sm"
                >
                  <Volume2 className="h-3.5 w-3.5" style={{ color: 'var(--brand-primary)' }} />
                  Ouvir novamente
                </button>
              </div>
            )}
          </div>

          <form onSubmit={handleAddKnowledge} className="brand-card p-4 space-y-2.5">
            <h3 className="text-xs font-extrabold uppercase tracking-wider">Adicionar Conhecimento à IA</h3>
            <select
              value={kbCategory}
              onChange={(e) => setKbCategory(e.target.value)}
              className="w-full rounded-xl border px-3 py-2 text-xs font-semibold"
              style={{ borderColor: 'var(--border)' }}
            >
              {[
                'Sobrancelhas & Fiber Brow',
                'Cuidados com a Pele',
                'Restauração dos Fios',
                'Agendamento & Pagamento',
                'Localização & Horários',
                'WhatsApp & Confirmação',
                'Pós-Procedimento & FAQ',
              ].map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
            <input
              required
              value={kbTitle}
              onChange={(e) => setKbTitle(e.target.value)}
              placeholder="Título (Ex: Duração da Avaliação Presencial)"
              className="w-full rounded-xl border px-3 py-2 text-xs"
              style={{ borderColor: 'var(--border)' }}
            />
            <input
              value={kbKeywords}
              onChange={(e) => setKbKeywords(e.target.value)}
              placeholder="Palavras-chave separadas por vírgula"
              className="w-full rounded-xl border px-3 py-2 text-xs"
              style={{ borderColor: 'var(--border)' }}
            />
            <textarea
              required
              rows={3}
              value={kbContent}
              onChange={(e) => setKbContent(e.target.value)}
              placeholder="Explicação completa que a IA vai usar para responder ao cliente..."
              className="w-full rounded-xl border px-3 py-2 text-xs"
              style={{ borderColor: 'var(--border)' }}
            />
            <button
              type="submit"
              className="brand-btn w-full rounded-xl py-2.5 text-xs font-bold inline-flex items-center justify-center gap-1.5"
            >
              <Plus className="h-4 w-4" />
              Salvar Conhecimento na IA
            </button>
          </form>

          <div className="space-y-2.5">
            <div className="flex gap-1.5 overflow-x-auto pb-1">
              {['Todas', ...Array.from(new Set(kbEntries.map((e) => e.category)))].map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setKbFilterCat(cat)}
                  className="shrink-0 rounded-full px-3 py-1 text-[10px] font-bold border"
                  style={
                    kbFilterCat === cat
                      ? { backgroundColor: 'var(--brand-dark)', color: '#fff', borderColor: 'var(--brand-dark)' }
                      : { backgroundColor: 'var(--surface)', color: 'var(--text)', borderColor: 'var(--border)' }
                  }
                >
                  {cat}
                </button>
              ))}
            </div>

            {kbEntries
              .filter((e) => kbFilterCat === 'Todas' || e.category === kbFilterCat)
              .map((entry) => (
                <div key={entry.id} className="brand-card p-3.5 space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span
                        className="inline-block rounded-full px-2 py-0.5 text-[9px] font-bold"
                        style={{ backgroundColor: 'var(--brand-soft)', color: 'var(--brand-accent)' }}
                      >
                        {entry.category}
                      </span>
                      <h4 className="mt-1 text-xs font-extrabold">{entry.title}</h4>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteKnowledge(entry.id)}
                      className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <p className="text-[11px] opacity-80 leading-relaxed">{entry.content}</p>
                </div>
              ))}
          </div>
        </div>
      )}

      {/* TAB: PALETA DE CORES DO SISTEMA COMPLETO */}
      {tab === 'palette' && (
        <div className="space-y-4">
          {/* Imagens POC da Marca WB */}
          <div className="brand-card p-4 space-y-3">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4" style={{ color: 'var(--brand-primary)' }} />
              <h2 className="text-xs font-extrabold uppercase tracking-wider">
                Identidade Visual POC — Studio Beleza WB
              </h2>
            </div>
            <p className="text-[11px] opacity-75">
              Toque em qualquer imagem do negócio abaixo (ou envie sua própria arte) para extrair a paleta de cores e
              aplicar no app inteiro:
            </p>

            <div className="grid grid-cols-3 gap-2">
              {pocCards.map((item) => (
                <button
                  key={item.src}
                  type="button"
                  disabled={extracting}
                  onClick={() => handleExtractFromUrl(item.src, item.label)}
                  className="group rounded-2xl border overflow-hidden text-left transition hover:scale-[1.02]"
                  style={{ borderColor: 'var(--border)' }}
                >
                  <img src={item.src} alt={item.label} className="h-24 w-full object-cover" />
                  <div className="p-1.5 bg-white">
                    <p className="text-[10px] font-bold truncate">{item.label}</p>
                    <p className="text-[9px] opacity-65 flex items-center gap-0.5">
                      <Wand2 className="h-2.5 w-2.5" /> Extrair cores
                    </p>
                  </div>
                </button>
              ))}
            </div>

            <label
              className="flex items-center justify-center gap-2 rounded-2xl border border-dashed py-2.5 text-xs font-bold cursor-pointer hover:opacity-80"
              style={{ borderColor: 'var(--brand-primary)', color: 'var(--brand-accent)' }}
            >
              <ImagePlus className="h-4 w-4" />
              Enviar imagem do seu negócio para gerar paleta
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => handleExtractFromFile(e.target.files?.[0])}
              />
            </label>
          </div>

          {/* Paletas Prontas */}
          <div className="brand-card p-4 space-y-2.5">
            <div className="flex items-center gap-2">
              <Palette className="h-4 w-4" style={{ color: 'var(--brand-primary)' }} />
              <h2 className="text-xs font-extrabold uppercase tracking-wider">Paletas Prontas</h2>
            </div>

            <div className="space-y-2">
              {THEME_PRESETS.map((preset) => {
                const active = palette.preset_id === preset.preset_id;
                return (
                  <button
                    key={preset.preset_id}
                    type="button"
                    onClick={() => previewPalette(preset)}
                    className="flex w-full items-center justify-between rounded-2xl border p-2.5 text-left transition"
                    style={
                      active
                        ? { borderColor: 'var(--brand-primary)', backgroundColor: 'var(--brand-soft)' }
                        : { borderColor: 'var(--border)' }
                    }
                  >
                    <div>
                      <p className="text-xs font-bold">{preset.name}</p>
                      <p className="text-[10px] opacity-65">
                        {preset.brand_dark} • {preset.brand_primary} • {preset.bg_color}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      {[preset.brand_dark, preset.brand_mid, preset.brand_primary, preset.bg_color].map((hex, i) => (
                        <span
                          key={`${preset.preset_id}-${i}`}
                          className="h-5 w-5 rounded-full border border-black/15"
                          style={{ backgroundColor: hex }}
                        />
                      ))}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Ajuste Fino de Cores */}
          <div className="brand-card p-4 space-y-3">
            <h2 className="text-xs font-extrabold uppercase tracking-wider">Personalização Fina</h2>
            <div className="grid grid-cols-2 gap-2.5">
              {[
                { key: 'brand_dark', label: 'Topo / Escuro' },
                { key: 'brand_mid', label: 'Gradiente Médio' },
                { key: 'brand_primary', label: 'Principal (Botões)' },
                { key: 'brand_accent', label: 'Destaque / Hover' },
                { key: 'bg_color', label: 'Fundo do App' },
                { key: 'border_color', label: 'Bordas dos Cards' },
              ].map((field) => {
                const val = palette[field.key as keyof ThemePalette] as string;
                return (
                  <label
                    key={field.key}
                    className="flex items-center justify-between rounded-xl border p-2 text-[11px] font-semibold"
                    style={{ borderColor: 'var(--border)' }}
                  >
                    <span>{field.label}</span>
                    <input
                      type="color"
                      value={val}
                      onChange={(e) =>
                        previewPalette({
                          ...palette,
                          preset_id: 'custom',
                          name: 'Personalizada',
                          [field.key]: e.target.value,
                        })
                      }
                      className="h-7 w-9 rounded border border-black/10 cursor-pointer"
                    />
                  </label>
                );
              })}
            </div>

            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => previewPalette(DEFAULT_THEME_PALETTE)}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2.5 text-xs font-bold"
                style={{ borderColor: 'var(--border)' }}
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Padrão WB
              </button>
              <button
                type="button"
                onClick={handleSavePalette}
                className="brand-btn flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-extrabold"
              >
                <Save className="h-3.5 w-3.5" />
                Salvar Paleta no Sistema
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TAB: SERVIÇOS (MÍNIMO 4 FOTOS OBRIGATÓRIAS) */}
      {tab === 'services' && (
        <div className="space-y-4">
          <form onSubmit={handleSaveService} className="brand-card p-4 space-y-3">
            <h2 className="text-sm font-extrabold">
              {editingServiceId ? 'Editar Serviço' : 'Novo Serviço (Mínimo 4 fotos)'}
            </h2>

            <input
              required
              value={svcName}
              onChange={(e) => setSvcName(e.target.value)}
              placeholder="Nome do serviço"
              className="w-full rounded-xl border px-3 py-2 text-xs"
              style={{ borderColor: 'var(--border)' }}
            />

            <select
              value={svcCategoryId}
              onChange={(e) => setSvcCategoryId(Number(e.target.value))}
              className="w-full rounded-xl border px-3 py-2 text-xs"
              style={{ borderColor: 'var(--border)' }}
            >
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>

            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                step="0.01"
                disabled={svcIsEval}
                value={svcIsEval ? '0' : svcPriceReais}
                onChange={(e) => setSvcPriceReais(e.target.value)}
                placeholder="Preço (R$)"
                className="w-full rounded-xl border px-3 py-2 text-xs disabled:bg-slate-100"
                style={{ borderColor: 'var(--border)' }}
              />
              <input
                type="number"
                min={15}
                step={15}
                value={svcDuration}
                onChange={(e) => setSvcDuration(e.target.value)}
                placeholder="Duração (min)"
                className="w-full rounded-xl border px-3 py-2 text-xs"
                style={{ borderColor: 'var(--border)' }}
              />
            </div>

            <label className="brand-soft-box flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-bold cursor-pointer">
              <input
                type="checkbox"
                checked={svcIsEval}
                onChange={(e) => setSvcIsEval(e.target.checked)}
              />
              É Avaliação Presencial (sem pagamento prévio)
            </label>

            <textarea
              rows={2}
              value={svcDesc}
              onChange={(e) => setSvcDesc(e.target.value)}
              placeholder="Descrição do atendimento..."
              className="w-full rounded-xl border px-3 py-2 text-xs"
              style={{ borderColor: 'var(--border)' }}
            />

            {/* Fotos obrigatórias do serviço (mínimo 4) */}
            <div className="rounded-2xl border p-3 space-y-2.5" style={{ borderColor: 'var(--border)' }}>
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold">Fotos do Serviço (mínimo 4)</span>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${
                    svcPhotos.length >= 4 ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                  }`}
                >
                  {svcPhotos.length}/4 fotos
                </span>
              </div>

              {svcPhotos.length > 0 && (
                <div className="grid grid-cols-4 gap-2">
                  {svcPhotos.map((url, idx) => (
                    <div key={`${url}-${idx}`} className="relative aspect-square rounded-xl overflow-hidden border">
                      <img src={url} alt={`Serviço ${idx + 1}`} className="h-full w-full object-cover" />
                      <button
                        type="button"
                        onClick={() => setSvcPhotos((prev) => prev.filter((_, i) => i !== idx))}
                        className="absolute top-1 right-1 rounded-full bg-black/75 p-1 text-white"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <div className="grid grid-cols-2 gap-2">
                <label
                  className="flex items-center justify-center gap-1.5 rounded-xl border border-dashed py-2 text-[11px] font-bold cursor-pointer"
                  style={{ borderColor: 'var(--brand-primary)' }}
                >
                  <Camera className="h-3.5 w-3.5" />
                  {uploadingSvcPhoto ? 'Enviando...' : 'Adicionar fotos'}
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    disabled={uploadingSvcPhoto}
                    className="hidden"
                    onChange={(e) => handleServicePhotosUpload(e.target.files)}
                  />
                </label>

                <button
                  type="button"
                  onClick={() => setSvcPhotos([...POC_BRAND_IMAGES])}
                  className="rounded-xl border py-2 text-[11px] font-bold"
                  style={{ borderColor: 'var(--border)' }}
                >
                  Usar 4 fotos WB (POC)
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold opacity-75 mb-1.5">Responsáveis pelo atendimento</label>
              <div className="space-y-1.5">
                {staff.map((st) => {
                  const checked = svcStaffIds.includes(st.id);
                  return (
                    <label
                      key={st.id}
                      className="flex items-center gap-2 rounded-xl border px-2.5 py-1.5 text-xs cursor-pointer"
                      style={{ borderColor: 'var(--border)' }}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) => {
                          if (e.target.checked) setSvcStaffIds([...svcStaffIds, st.id]);
                          else setSvcStaffIds(svcStaffIds.filter((id) => id !== st.id));
                        }}
                      />
                      <span className="font-semibold">{st.name}</span>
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
                  className="w-1/3 rounded-xl border py-2.5 text-xs font-bold"
                  style={{ borderColor: 'var(--border)' }}
                >
                  Cancelar
                </button>
              )}
              <button
                type="submit"
                disabled={svcPhotos.length < 4}
                className="brand-btn flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-extrabold"
              >
                <Save className="h-3.5 w-3.5" />
                {svcPhotos.length < 4
                  ? `Adicione ${4 - svcPhotos.length} foto(s) para salvar`
                  : editingServiceId
                    ? 'Salvar Alterações'
                    : 'Cadastrar Serviço'}
              </button>
            </div>
          </form>

          <div className="space-y-2.5">
            {services.map((svc) => (
              <div key={svc.id} className="brand-card p-3.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span
                      className="rounded-full px-2 py-0.5 text-[10px] font-bold text-white"
                      style={{ backgroundColor: svc.category_color }}
                    >
                      {svc.category_name}
                    </span>
                    <span className="text-xs font-extrabold">
                      {svc.is_evaluation ? 'Gratuito' : formatMoney(svc.price_cents)}
                    </span>
                    <span className="text-[11px] opacity-65">• {svc.photos.length} fotos</span>
                  </div>
                  <h3 className="mt-1 text-xs font-bold truncate">{svc.name}</h3>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => startEditService(svc)}
                    className="rounded-xl border p-2 hover:bg-slate-50"
                    style={{ borderColor: 'var(--border)' }}
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteService(svc.id)}
                    className="rounded-xl border p-2 text-rose-600 hover:bg-rose-50"
                    style={{ borderColor: 'var(--border)' }}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB: CATEGORIAS */}
      {tab === 'categories' && (
        <div className="space-y-3">
          <form onSubmit={handleCreateCategory} className="brand-card p-4 space-y-2.5">
            <h2 className="text-xs font-extrabold uppercase tracking-wider">Nova Categoria</h2>
            <input
              required
              value={catName}
              onChange={(e) => setCatName(e.target.value)}
              placeholder="Nome da categoria"
              className="w-full rounded-xl border px-3 py-2 text-xs"
              style={{ borderColor: 'var(--border)' }}
            />
            <input
              value={catDesc}
              onChange={(e) => setCatDesc(e.target.value)}
              placeholder="Descrição curta"
              className="w-full rounded-xl border px-3 py-2 text-xs"
              style={{ borderColor: 'var(--border)' }}
            />
            <div className="flex items-center gap-3">
              <label className="text-xs font-bold">Cor da etiqueta:</label>
              <input
                type="color"
                value={catColor}
                onChange={(e) => setCatColor(e.target.value)}
                className="h-8 w-14 rounded border"
              />
            </div>
            <button type="submit" className="brand-btn w-full rounded-xl py-2.5 text-xs font-bold inline-flex items-center justify-center gap-1.5">
              <Plus className="h-4 w-4" />
              Adicionar Categoria
            </button>
          </form>

          {categories.map((c) => (
            <div key={c.id} className="brand-card p-3.5 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <span className="h-4 w-4 rounded-full shrink-0" style={{ backgroundColor: c.color }} />
                <div>
                  <p className="text-xs font-bold">{c.name}</p>
                  <p className="text-[11px] opacity-65">{c.description}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => handleDeleteCategory(c.id)}
                className="rounded-xl border p-2 text-rose-600"
                style={{ borderColor: 'var(--border)' }}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* TAB: RESPONSÁVEIS */}
      {tab === 'staff' && (
        <div className="space-y-3">
          <form onSubmit={handleCreateStaff} className="brand-card p-4 space-y-2.5">
            <h2 className="text-xs font-extrabold uppercase tracking-wider">Novo Responsável</h2>
            <input
              required
              value={stName}
              onChange={(e) => setStName(e.target.value)}
              placeholder="Nome completo"
              className="w-full rounded-xl border px-3 py-2 text-xs"
              style={{ borderColor: 'var(--border)' }}
            />
            <input
              required
              type="email"
              value={stEmail}
              onChange={(e) => setStEmail(e.target.value)}
              placeholder="E-mail Google"
              className="w-full rounded-xl border px-3 py-2 text-xs"
              style={{ borderColor: 'var(--border)' }}
            />
            <input
              value={stPhone}
              onChange={(e) => setStPhone(e.target.value)}
              placeholder="WhatsApp"
              className="w-full rounded-xl border px-3 py-2 text-xs"
              style={{ borderColor: 'var(--border)' }}
            />
            <input
              value={stSpecialty}
              onChange={(e) => setStSpecialty(e.target.value)}
              placeholder="Especialidade"
              className="w-full rounded-xl border px-3 py-2 text-xs"
              style={{ borderColor: 'var(--border)' }}
            />
            <button type="submit" className="brand-btn w-full rounded-xl py-2.5 text-xs font-bold inline-flex items-center justify-center gap-1.5">
              <Plus className="h-4 w-4" />
              Cadastrar Responsável
            </button>
          </form>

          {staff.map((st) => (
            <div key={st.id} className="brand-card p-3.5 flex items-center gap-3">
              <img src={st.avatar_url || ''} alt={st.name} className="h-9 w-9 rounded-full" />
              <div className="min-w-0">
                <p className="text-xs font-bold truncate">{st.name}</p>
                <p className="text-[11px] opacity-65 truncate">
                  {st.specialty} • {st.email}
                </p>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* TAB: CLÍNICA & GOOGLE MAPS */}
      {tab === 'clinic' && (
        <form onSubmit={handleSaveClinic} className="brand-card p-4 space-y-3">
          <div className="flex items-center gap-2">
            <MapPin className="h-4 w-4" style={{ color: 'var(--brand-primary)' }} />
            <h2 className="text-xs font-extrabold uppercase tracking-wider">Endereço, Maps & WhatsApp</h2>
          </div>

          <input
            value={clName}
            onChange={(e) => setClName(e.target.value)}
            placeholder="Nome do Estúdio"
            className="w-full rounded-xl border px-3 py-2 text-xs"
            style={{ borderColor: 'var(--border)' }}
          />
          <input
            value={clAddress}
            onChange={(e) => setClAddress(e.target.value)}
            placeholder="Endereço completo"
            className="w-full rounded-xl border px-3 py-2 text-xs"
            style={{ borderColor: 'var(--border)' }}
          />
          <input
            value={clMapsUrl}
            onChange={(e) => setClMapsUrl(e.target.value)}
            placeholder="Link Google Maps"
            className="w-full rounded-xl border px-3 py-2 text-xs"
            style={{ borderColor: 'var(--border)' }}
          />
          <input
            value={clWhatsapp}
            onChange={(e) => setClWhatsapp(e.target.value)}
            placeholder="WhatsApp do Prestador"
            className="w-full rounded-xl border px-3 py-2 text-xs"
            style={{ borderColor: 'var(--border)' }}
          />
          <div className="grid grid-cols-2 gap-2">
            <input
              type="time"
              value={clOpen}
              onChange={(e) => setClOpen(e.target.value)}
              className="w-full rounded-xl border px-3 py-2 text-xs"
              style={{ borderColor: 'var(--border)' }}
            />
            <input
              type="time"
              value={clClose}
              onChange={(e) => setClClose(e.target.value)}
              className="w-full rounded-xl border px-3 py-2 text-xs"
              style={{ borderColor: 'var(--border)' }}
            />
          </div>

          <button type="submit" className="brand-btn w-full rounded-xl py-2.5 text-xs font-bold inline-flex items-center justify-center gap-1.5">
            <Check className="h-4 w-4" />
            Salvar Configurações
          </button>
        </form>
      )}

      {/* TAB: RECUPERAÇÃO IA 3 DIAS */}
      {tab === 'abandoned' && (
        <div className="space-y-3">
          <div className="brand-soft-box rounded-2xl p-3.5 space-y-2">
            <div className="flex items-center gap-2">
              <Bot className="h-4 w-4" style={{ color: 'var(--brand-accent)' }} />
              <p className="text-xs font-extrabold">Follow-up IA de 3 dias</p>
            </div>
            <p className="text-[11px] opacity-80">
              Clientes que acessam o app e não concluem o agendamento recebem mensagens da IA no WhatsApp por 3 dias.
            </p>
            <button type="button" onClick={onOpenWhatsApp} className="brand-btn rounded-xl px-3 py-1.5 text-[11px] font-bold">
              Abrir WhatsApp IA
            </button>
          </div>

          {abandoned.length === 0 ? (
            <div className="brand-card p-6 text-center text-xs opacity-65">Nenhuma visita pendente registrada.</div>
          ) : (
            abandoned.map((sess) => (
              <div key={sess.id} className="brand-card p-3.5 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold">{sess.client_name}</span>
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold">
                    {sess.status === 'converted' ? 'Agendou' : sess.status === 'completed' ? '3/3 concluído' : 'Ativo'}
                  </span>
                </div>
                <p className="text-[11px] opacity-70">
                  Dia 1: {sess.day_1_sent_at ? '✅' : '⏳'} • Dia 2: {sess.day_2_sent_at ? '✅' : '⏳'} • Dia 3:{' '}
                  {sess.day_3_sent_at ? '✅' : '⏳'}
                </p>
                {sess.status === 'active' && (
                  <div className="flex gap-1.5">
                    {!sess.day_1_sent_at && (
                      <button
                        type="button"
                        onClick={() => handleSimulateAbandoned(sess.client_id, 1)}
                        className="brand-btn-dark rounded-lg px-2.5 py-1 text-[10px] font-bold"
                      >
                        Simular Dia 1
                      </button>
                    )}
                    {sess.day_1_sent_at && !sess.day_2_sent_at && (
                      <button
                        type="button"
                        onClick={() => handleSimulateAbandoned(sess.client_id, 2)}
                        className="brand-btn-dark rounded-lg px-2.5 py-1 text-[10px] font-bold"
                      >
                        Simular Dia 2
                      </button>
                    )}
                    {sess.day_2_sent_at && !sess.day_3_sent_at && (
                      <button
                        type="button"
                        onClick={() => handleSimulateAbandoned(sess.client_id, 3)}
                        className="brand-btn-dark rounded-lg px-2.5 py-1 text-[10px] font-bold"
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

      <div className="pt-2">
        <button
          type="button"
          onClick={onLogout}
          className="w-full inline-flex items-center justify-center gap-2 rounded-2xl border border-rose-200 bg-rose-50 py-3 text-xs font-bold text-rose-700 hover:bg-rose-100"
        >
          <LogOut className="h-4 w-4" />
          Sair da conta ({user.name})
        </button>
      </div>
    </div>
  );
}
