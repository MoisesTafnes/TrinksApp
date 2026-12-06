import { useEffect, useState } from 'react';
import {
  Bot,
  BrainCircuit,
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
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
  Settings2,
  Share2,
  Sparkles,
  Trash2,
  UserPlus,
  Users,
  Volume2,
  X,
} from 'lucide-react';
import { backend } from '../../infrastructure/backend';
import {
  applyThemePalette,
  DEFAULT_THEME_PALETTE,
  extractPaletteFromImage,
  THEME_PRESETS,
  type ThemePalette,
} from '../../infrastructure/themeEngine';
import { speakGestVez } from '../../infrastructure/voiceService';
import {
  formatMoney,
  type AbandonedSession,
  type Category,
  type ClinicSettings,
  type Service,
  type StaffMember,
  type User,
  type WhatsAppAgentStatus,
} from '../../domain/types';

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
  initialSubTab?: 'ai' | 'categories' | 'staff' | 'clinic' | 'palette' | 'abandoned';
  onRefreshAll: () => Promise<void>;
  onUserUpdated: (user: User) => void;
  onLogout: () => void;
}

export function getUserInitials(name: string): string {
  const parts = String(name || 'WB')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'WB';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function WhatsAppSymbolSvg({ className = 'h-7 w-7' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
      <path
        fill="#25D366"
        d="M16 3C8.82 3 3 8.82 3 16c0 2.31.6 4.48 1.66 6.37L3 29l6.81-1.61A12.93 12.93 0 0 0 16 29c7.18 0 13-5.82 13-13S23.18 3 16 3Z"
      />
      <path
        fill="#FFFFFF"
        fillRule="evenodd"
        clipRule="evenodd"
        d="M12.22 9.95c-.28-.62-.57-.63-.84-.64h-.72c-.25 0-.65.09-.99.46-.34.37-1.3 1.27-1.3 3.09 0 1.82 1.33 3.58 1.52 3.83.18.25 2.57 4.1 6.35 5.59 3.14 1.24 3.78.99 4.46.93.68-.06 2.2-.9 2.51-1.77.31-.87.31-1.61.22-1.77-.09-.15-.34-.25-.71-.43-.37-.19-2.2-1.08-2.54-1.21-.34-.12-.59-.19-.84.19-.25.37-.96 1.21-1.18 1.46-.22.25-.43.28-.8.09-.37-.18-1.57-.58-2.99-1.84-1.1-.98-1.85-2.2-2.06-2.57-.22-.37-.02-.57.16-.75.17-.17.37-.43.56-.65.19-.22.25-.37.37-.62.12-.25.06-.46-.03-.65-.09-.18-.81-1.99-1.14-2.71Z"
      />
    </svg>
  );
}

export function ProfileAvatarPicker({
  user,
  onUpdated,
}: {
  user: User;
  onUpdated: (user: User) => void;
}) {
  const [open, setOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [err, setErr] = useState('');

  const hasCustomAvatar = Boolean(user.avatar_url && !user.avatar_url.includes('api.dicebear.com'));
  const initials = getUserInitials(user.name);

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    setUploading(true);
    setErr('');
    try {
      const updated = await backend.uploadAvatarPhoto(user.id, file);
      onUpdated(updated);
      setOpen(false);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Erro ao salvar foto de perfil.');
    } finally {
      setUploading(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="relative group rounded-full focus:outline-none"
        title="Alterar foto de perfil"
      >
        {hasCustomAvatar ? (
          <img
            src={user.avatar_url || ''}
            alt={user.name}
            className="h-20 w-20 rounded-full object-cover border-4 border-white shadow-md"
          />
        ) : (
          <div
            className="h-20 w-20 rounded-full flex items-center justify-center text-2xl font-extrabold text-white border-4 border-white shadow-md"
            style={{ backgroundColor: 'var(--brand-primary)' }}
          >
            {initials}
          </div>
        )}
        <span className="absolute -bottom-0.5 -right-0.5 flex h-7 w-7 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700 shadow-sm group-hover:scale-105 transition">
          <Camera className="h-3.5 w-3.5" />
        </span>
      </button>

      {open && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-sm">
          <div className="w-full max-w-[340px] rounded-[24px] bg-white p-5 text-slate-900 shadow-2xl space-y-3.5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
              <h3 className="text-sm font-extrabold">Foto de Perfil</h3>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-full p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {err && (
              <div className="rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-xs text-rose-700">
                {err}
              </div>
            )}

            <div className="space-y-2">
              <label className="flex w-full items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-slate-50 py-3 text-xs font-bold text-slate-800 cursor-pointer hover:bg-slate-100">
                <ImagePlus className="h-4 w-4" />
                {uploading ? 'Enviando...' : 'Escolher da galeria'}
                <input
                  type="file"
                  accept="image/*"
                  disabled={uploading}
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    e.target.value = '';
                    handleFile(f);
                  }}
                />
              </label>

              <label className="brand-btn flex w-full items-center justify-center gap-2 rounded-2xl py-3 text-xs font-extrabold cursor-pointer">
                <Camera className="h-4 w-4" />
                {uploading ? 'Enviando...' : 'Tirar foto agora'}
                <input
                  type="file"
                  accept="image/*"
                  capture="user"
                  disabled={uploading}
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    e.target.value = '';
                    handleFile(f);
                  }}
                />
              </label>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export function AdminPanel({
  user,
  clinic,
  categories,
  services,
  staff,
  initialSubTab = 'ai',
  onRefreshAll,
  onUserUpdated,
  onLogout,
}: AdminPanelProps) {
  const [studioOpen, setStudioOpen] = useState(false);
  const [tab, setTab] = useState<'ai' | 'categories' | 'staff' | 'clinic' | 'palette' | 'abandoned'>(
    initialSubTab
  );
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // Paletas & Preferências rápidas
  const [requireUpfront, setRequireUpfront] = useState<boolean>(() => {
    try {
      return localStorage.getItem('wb_require_upfront_payment') !== 'false';
    } catch {
      return true;
    }
  });
  const [showWppPopover, setShowWppPopover] = useState(false);
  const [savingBusinessWpp, setSavingBusinessWpp] = useState(false);

  // Serviços direto no Perfil do Admin
  const [serviceFormOpen, setServiceFormOpen] = useState(false);
  const [editingServiceId, setEditingServiceId] = useState<number | null>(null);
  const [svcName, setSvcName] = useState('');
  const [svcDesc, setSvcDesc] = useState('');
  const [svcCategoryId, setSvcCategoryId] = useState<number>(categories[0]?.id ?? 0);
  const [inlineNewCatOpen, setInlineNewCatOpen] = useState(false);
  const [inlineNewCatName, setInlineNewCatName] = useState('');
  const [creatingInlineCat, setCreatingInlineCat] = useState(false);
  const [svcPriceReais, setSvcPriceReais] = useState('280');
  const [svcDuration, setSvcDuration] = useState('60');
  const [svcIsEval, setSvcIsEval] = useState(false);
  const [svcStaffIds, setSvcStaffIds] = useState<string[]>(() =>
    staff.length > 0 ? staff.map((s) => s.id) : [user.id]
  );
  const [svcPhotos, setSvcPhotos] = useState<string[]>([]);
  const [uploadingSvcPhoto, setUploadingSvcPhoto] = useState(false);
  const [serviceFeedback, setServiceFeedback] = useState('');

  // Estado WPPConnect QR Code & Voz GestVez (sempre monitorado no Perfil)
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

  // Paleta customizada
  const [showAllPalettes, setShowAllPalettes] = useState(false);
  const [palette, setPalette] = useState<ThemePalette>(clinic.theme_palette || DEFAULT_THEME_PALETTE);
  const [extracting, setExtracting] = useState(false);

  const [catName, setCatName] = useState('');
  const [catDesc, setCatDesc] = useState('');
  const [catColor, setCatColor] = useState('#C59B5F');

  const ownerProviderId = user.role === 'admin' || user.role === 'super_admin' ? user.id : user.provider_id || undefined;

  const [stName, setStName] = useState('');
  const [stEmail, setStEmail] = useState('');
  const [stPhone, setStPhone] = useState('');
  const [stSpecialty, setStSpecialty] = useState('');
  const [stServiceIds, setStServiceIds] = useState<number[]>([]);
  const [teamProfiles, setTeamProfiles] = useState<User[]>([]);
  const [editingStaffId, setEditingStaffId] = useState<string | null>(null);
  const [editingStaffServices, setEditingStaffServices] = useState<number[]>([]);
  const [promotingClient, setPromotingClient] = useState<User | null>(null);
  const [promoteSpecialty, setPromoteSpecialty] = useState('');
  const [promoteServiceIds, setPromoteServiceIds] = useState<number[]>([]);

  const [clName, setClName] = useState(clinic.name);
  const [clProvider, setClProvider] = useState(clinic.provider_name);
  const [clLogoUrl, setClLogoUrl] = useState(clinic.logo_url || '');
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [savingIdentity, setSavingIdentity] = useState(false);
  const [identityFeedback, setIdentityFeedback] = useState('');
  const [businessWppFeedback, setBusinessWppFeedback] = useState('');
  const [clAddress, setClAddress] = useState(clinic.address);
  const [clMapsUrl, setClMapsUrl] = useState(clinic.google_maps_url);
  const [clWhatsapp, setClWhatsapp] = useState(clinic.provider_whatsapp);
  const [clOpen, setClOpen] = useState(clinic.open_hour);
  const [clClose, setClClose] = useState(clinic.close_hour);

  const [apiKeyInput, setApiKeyInput] = useState('');
  const [apiSecretInput, setApiSecretInput] = useState('');
  const [keysConfigured, setKeysConfigured] = useState(false);
  const [savingKeys, setSavingKeys] = useState(false);

  const [abandoned, setAbandoned] = useState<AbandonedSession[]>([]);

  useEffect(() => {
    setClName(clinic.name);
    setClProvider(clinic.provider_name);
    setClLogoUrl(clinic.logo_url || '');
    setClAddress(clinic.address);
    setClMapsUrl(clinic.google_maps_url);
    setClWhatsapp(clinic.provider_whatsapp);
    setClOpen(clinic.open_hour);
    setClClose(clinic.close_hour);
    if (clinic.theme_palette) {
      setPalette(clinic.theme_palette);
    }
  }, [clinic]);

  const loadWppStatus = () => {
    backend
      .getWhatsAppAgentStatus(ownerProviderId)
      .then((s) => setWppStatus(s))
      .catch(() => undefined);
  };

  const loadTeamProfiles = () => {
    backend
      .getAllProfiles()
      .then((list) => setTeamProfiles(list))
      .catch(() => undefined);
  };

  useEffect(() => {
    loadTeamProfiles();
    if (user.role === 'admin') {
      backend
        .hasProviderPaymentCredentials(user.id)
        .then(setKeysConfigured)
        .catch(() => undefined);
    }
  }, [staff.length, user.id, user.role]);

  useEffect(() => {
    loadWppStatus();
    const timer = setInterval(loadWppStatus, 3000);
    return () => clearInterval(timer);
  }, []);

  const loadAbandoned = () => {
    backend.getAbandonedSessions(user).then(setAbandoned).catch(() => undefined);
  };

  const loadAiData = async () => {
    try {
      const [hRes, kbRes] = await Promise.all([fetch('/ai-api/health'), fetch('/ai-api/knowledge')]);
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
    if (!studioOpen) return;
    if (tab === 'abandoned') loadAbandoned();
    if (tab === 'ai') loadAiData();
  }, [studioOpen, tab]);

  const notify = (msg: string) => {
    setStatusMsg(msg);
    setErrorMsg('');
    setTimeout(() => setStatusMsg(''), 3500);
  };

  const handleSelectPresetPalette = async (preset: ThemePalette) => {
    setPalette(preset);
    applyThemePalette(preset);
    try {
      await backend.updateClinic({ theme_palette: preset }, ownerProviderId);
      await onRefreshAll();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao salvar paleta.');
    }
  };

  const handleToggleUpfront = () => {
    const next = !requireUpfront;
    setRequireUpfront(next);
    try {
      localStorage.setItem('wb_require_upfront_payment', String(next));
      window.dispatchEvent(new CustomEvent('wb-preferences-changed'));
    } catch {
      // ignore
    }
  };

  const handleSaveIdentity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (clName.trim().length < 2) {
      setErrorMsg('Informe o Nome Fantasia do estabelecimento (mínimo 2 caracteres).');
      return;
    }
    if (clProvider.trim().length < 2) {
      setErrorMsg('Informe o nome do responsável (mínimo 2 caracteres).');
      return;
    }
    setSavingIdentity(true);
    setErrorMsg('');
    try {
      await backend.updateClinic({
        name: clName.trim(),
        provider_name: clProvider.trim(),
        logo_url: clLogoUrl.trim() || null,
      }, ownerProviderId);
      notify('Alterado com sucesso!');
      setIdentityFeedback('Alterado com sucesso!');
      setTimeout(() => setIdentityFeedback(''), 4000);
      await onRefreshAll();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao salvar identidade da empresa.');
    } finally {
      setSavingIdentity(false);
    }
  };

  const handleUploadLogo = async (file: File | undefined) => {
    if (!file) return;
    setUploadingLogo(true);
    setErrorMsg('');
    try {
      const url = await backend.uploadServicePhoto(file);
      setClLogoUrl(url);
      await backend.updateClinic({ logo_url: url }, ownerProviderId);
      notify('Alterado com sucesso!');
      setIdentityFeedback('Alterado com sucesso!');
      setTimeout(() => setIdentityFeedback(''), 4000);
      await onRefreshAll();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao enviar logo.');
    } finally {
      setUploadingLogo(false);
    }
  };

  const handleSaveBusinessWhatsapp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clWhatsapp.trim()) return;
    setSavingBusinessWpp(true);
    setErrorMsg('');
    try {
      await backend.updateClinic({ provider_whatsapp: clWhatsapp.trim() }, ownerProviderId);
      notify('Alterado com sucesso!');
      setBusinessWppFeedback('Alterado com sucesso!');
      setTimeout(() => setBusinessWppFeedback(''), 4000);
      await onRefreshAll();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao salvar WhatsApp da empresa.');
    } finally {
      setSavingBusinessWpp(false);
    }
  };

  const handleToggleVoice = async (enabled: boolean) => {
    setErrorMsg('');
    try {
      const next = await backend.updateWhatsAppAgentConfig({ voice_enabled: enabled });
      setWppStatus(next);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao atualizar voz.');
    }
  };

  const handleWppAction = async (action: 'connect' | 'restart' | 'disconnect') => {
    setWppBusy(true);
    setErrorMsg('');
    try {
      const next = await backend.requestWhatsAppAgentAction(action, '/wpp-api', ownerProviderId);
      setWppStatus(next);
      if (action === 'disconnect') setShowWppPopover(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao comunicar com o WPPConnect.');
    } finally {
      setWppBusy(false);
    }
  };

  const handleSaveGeminiKey = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    try {
      const res = await fetch('/ai-api/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ geminiApiKey: geminiKeyInput.trim() }),
      });
      if (!res.ok) throw new Error('Falha ao salvar chave no container de IA.');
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

  const previewPalette = (next: ThemePalette) => {
    setPalette(next);
    applyThemePalette(next);
  };

  const handleExtractFromFile = async (file: File | undefined) => {
    if (!file) return;
    setExtracting(true);
    setErrorMsg('');
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const extracted = await extractPaletteFromImage(String(reader.result), file.name.replace(/\.[^.]+$/, ''));
        previewPalette(extracted);
        notify('Paleta extraída! Clique em Salvar Paleta para aplicar.');
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Erro ao extrair paleta.');
      } finally {
        setExtracting(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSavePalette = async () => {
    setErrorMsg('');
    try {
      await backend.updateClinic({ theme_palette: palette }, ownerProviderId);
      applyThemePalette(palette);
      notify('Paleta salva no sistema completo!');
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
    setSvcStaffIds(staff.length > 0 ? staff.map((s) => s.id) : [user.id]);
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
    setSvcStaffIds(svc.staff.length > 0 ? svc.staff.map((s) => s.id) : [user.id]);
    setSvcPhotos(svc.photos || []);
    setServiceFormOpen(true);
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
    try {
      let resolvedCatId = Number(svcCategoryId);
      if (!resolvedCatId || !categories.some((c) => c.id === resolvedCatId)) {
        const createdCat = await backend.createCategory(
          { name: inlineNewCatName.trim() || 'Geral', description: '', color: '#C59B5F' },
          ownerProviderId
        );
        resolvedCatId = createdCat.id;
        setSvcCategoryId(resolvedCatId);
      }
      const priceCents = svcIsEval ? 0 : Math.round((Number(svcPriceReais.replace(',', '.')) || 0) * 100);
      const assignedStaff = svcStaffIds.length > 0 ? svcStaffIds : [user.id];
      await backend.saveService(editingServiceId, {
        name: svcName,
        description: svcDesc,
        category_id: resolvedCatId,
        price_cents: priceCents,
        duration_minutes: Number(svcDuration) || 30,
        is_evaluation: svcIsEval,
        requires_payment: !svcIsEval,
        photos: svcPhotos,
        staff_ids: assignedStaff,
      }, ownerProviderId);
      const msg = editingServiceId ? 'Serviço atualizado com sucesso!' : 'Serviço cadastrado com sucesso!';
      notify(msg);
      setServiceFeedback(msg);
      setTimeout(() => setServiceFeedback(''), 4500);
      resetServiceForm();
      setServiceFormOpen(false);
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
      await backend.createCategory({ name: catName, description: catDesc, color: catColor }, ownerProviderId);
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
      await backend.createStaff(
        { name: stName, email: stEmail, phone: stPhone, specialty: stSpecialty, service_ids: stServiceIds },
        ownerProviderId
      );
      setStName('');
      setStEmail('');
      setStPhone('');
      setStSpecialty('');
      setStServiceIds([]);
      notify('Funcionário cadastrado e vinculado aos serviços!');
      await onRefreshAll();
      loadTeamProfiles();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao cadastrar colaborador.');
    }
  };

  const handleSaveStaffServices = async (staffId: string) => {
    setErrorMsg('');
    try {
      await backend.assignStaffServices(staffId, editingStaffServices);
      setEditingStaffId(null);
      notify('Serviços do profissional atualizados!');
      await onRefreshAll();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao atualizar serviços.');
    }
  };

  const handlePromoteClient = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!promotingClient || !ownerProviderId) return;
    setErrorMsg('');
    try {
      await backend.promoteClientToStaff(
        promotingClient.id,
        ownerProviderId,
        promoteSpecialty,
        promoteServiceIds
      );
      setPromotingClient(null);
      setPromoteSpecialty('');
      setPromoteServiceIds([]);
      notify(`${promotingClient.name} agora faz parte da sua equipe de profissionais!`);
      await onRefreshAll();
      loadTeamProfiles();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao promover cliente.');
    }
  };

  const handleToggleStaffActive = async (member: User) => {
    const nextActive = member.active === false;
    await backend.setUserActive(member.id, nextActive);
    notify(`${member.name} ${nextActive ? 'reativado(a)' : 'desativado(a)'}!`);
    loadTeamProfiles();
    await onRefreshAll();
  };

  const handleToggleClientBlocked = async (client: User) => {
    const nextBlocked = !client.blocked;
    await backend.setUserBlocked(client.id, nextBlocked);
    notify(`${client.name} ${nextBlocked ? 'bloqueado(a)' : 'desbloqueado(a)'}!`);
    loadTeamProfiles();
  };

  const handleSaveClinic = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    try {
      await backend.updateClinic({
        name: clName,
        provider_name: clProvider,
        logo_url: clLogoUrl || null,
        address: clAddress,
        google_maps_url: clMapsUrl,
        provider_whatsapp: clWhatsapp,
        open_hour: clOpen,
        close_hour: clClose,
      }, ownerProviderId);
      notify('Dados da clínica e Google Maps atualizados!');
      await onRefreshAll();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao salvar configurações.');
    }
  };

  const handleSavePaymentKeys = async (e: React.FormEvent) => {
    e.preventDefault();
    if (user.role !== 'admin') return;
    setSavingKeys(true);
    setErrorMsg('');
    try {
      await backend.saveProviderPaymentCredentials(user.id, apiKeyInput, apiSecretInput);
      setApiKeyInput('');
      setApiSecretInput('');
      setKeysConfigured(true);
      notify('Chave cadastrada com sucesso');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao salvar credenciais.');
    } finally {
      setSavingKeys(false);
    }
  };

  const handleSimulateAbandoned = async (clientId: string, day: 1 | 2 | 3) => {
    await backend.simulateAutomation({ clientId, abandonedDay: day });
    notify(`Mensagem de recuperação IA (Dia ${day}/3) disparada no WhatsApp!`);
    loadAbandoned();
  };

  const voiceEnabled = wppStatus?.voice_enabled ?? true;
  const isWppConnected = wppStatus?.status === 'connected';
  const staffOptions: Array<{ id: string; name: string }> =
    staff.length > 0 ? staff : [{ id: user.id, name: user.name }];

  return (
    <div className="space-y-6">
      {/* Cabeçalho centralizado do Perfil com troca de foto */}
      <header className="flex flex-col items-center text-center pt-1 gap-2.5">
        <ProfileAvatarPicker user={user} onUpdated={onUserUpdated} />
        <p className="text-xs opacity-65">Toque na foto para alterar • {user.name}</p>
      </header>

      {/* Link exclusivo do fornecedor para clientes */}
      <button
        type="button"
        onClick={async () => {
          const url = `${window.location.origin}/?fornecedor=${encodeURIComponent(user.space_slug || user.id)}`;
          if (navigator.share) {
            try {
              await navigator.share({
                title: clinic.name || 'Agendamento',
                text: `Agende seu horário em ${clinic.name || 'nosso estabelecimento'}:`,
                url,
              });
              return;
            } catch {
              // fallback para clipboard
            }
          }
          await navigator.clipboard?.writeText(url);
          notify('Link do estabelecimento copiado!');
        }}
        className="w-full flex items-center justify-center gap-2 rounded-[20px] border px-4 py-3 text-xs font-bold transition hover:opacity-90"
        style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
      >
        <Share2 className="h-4 w-4" style={{ color: 'var(--brand-accent)' }} />
        <span>Compartilhar link do seu estabelecimento</span>
      </button>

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

      {/* PALETA DA MARCA (mostra somente a selecionada; "Ver mais cores" abre as demais) */}
      <section className="space-y-2.5">
        <p className="text-center text-[11px] font-bold uppercase tracking-[0.16em] opacity-55">
          PALETA DA MARCA
        </p>

        <div className="space-y-2.5">
          {(showAllPalettes ? THEME_PRESETS : [palette]).map((preset) => {
            const active = palette.preset_id === preset.preset_id;
            return (
              <button
                key={preset.preset_id}
                type="button"
                onClick={() => {
                  handleSelectPresetPalette(preset);
                  setShowAllPalettes(false);
                }}
                className="flex w-full items-center justify-between gap-3 rounded-[20px] border px-4 py-3.5 text-left transition"
                style={{
                  backgroundColor: 'var(--surface)',
                  borderColor: active ? 'var(--brand-primary)' : 'var(--border)',
                  borderWidth: active ? '1.5px' : '1px',
                  boxShadow: active
                    ? '0 4px 16px rgba(197, 155, 95, 0.14)'
                    : '0 3px 12px rgba(20, 17, 15, 0.035)',
                }}
              >
                <div className="min-w-0">
                  <p className="text-[13.5px] font-extrabold truncate">{preset.name}</p>
                </div>

                <div className="flex items-center shrink-0">
                  {[preset.brand_dark, preset.brand_primary, preset.bg_color].map((hex, idx) => (
                    <span
                      key={`${preset.preset_id}-sw-${idx}`}
                      className="h-6 w-6 rounded-full border border-black/10 -ml-1 first:ml-0"
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
              </button>
            );
          })}
        </div>

        <div className="flex justify-center pt-0.5">
          <button
            type="button"
            onClick={() => setShowAllPalettes((v) => !v)}
            className="inline-flex items-center gap-1 rounded-full border bg-white px-3.5 py-1 text-[11px] font-bold opacity-75 hover:opacity-100"
            style={{ borderColor: 'var(--border)' }}
          >
            <Palette className="h-3 w-3" style={{ color: 'var(--brand-accent)' }} />
            {showAllPalettes ? 'Mostrar apenas selecionada' : `Ver mais cores (+${Math.max(0, THEME_PRESETS.length - 1)})`}
          </button>
        </div>
      </section>

      {/* PREFERÊNCIAS (WhatsApp da empresa + switches) */}
      <section className="space-y-2.5">
        <p className="text-center text-[11px] font-bold uppercase tracking-[0.16em] opacity-55">
          PREFERÊNCIAS
        </p>

        <div className="space-y-2.5">
          {user.role === 'admin' && (
            <form
              onSubmit={handleSavePaymentKeys}
              className="rounded-[20px] border p-4 space-y-2.5"
              style={{
                backgroundColor: 'var(--surface)',
                borderColor: 'var(--border)',
                boxShadow: '0 3px 12px rgba(20, 17, 15, 0.035)',
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <div>
                  <label className="block text-[13px] font-bold">Chave de API & Secret (Pagamentos)</label>
                  <p className="text-[11px] opacity-60">Armazenamento criptografado e exclusivo do fornecedor</p>
                </div>
                {keysConfigured && (
                  <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[10px] font-bold text-emerald-700 shrink-0">
                    Chave cadastrada com sucesso
                  </span>
                )}
              </div>

              <div>
                <label className="block text-[11.5px] font-bold mb-1">Chave de API</label>
                <input
                  type="password"
                  required
                  value={apiKeyInput}
                  onChange={(e) => setApiKeyInput(e.target.value)}
                  placeholder="Cole sua Chave de API"
                  autoComplete="new-password"
                  className="w-full rounded-xl border bg-white px-3 py-2 text-xs font-semibold"
                  style={{ borderColor: 'var(--border)' }}
                />
              </div>

              <div>
                <label className="block text-[11.5px] font-bold mb-1">Secret</label>
                <input
                  type="password"
                  required
                  value={apiSecretInput}
                  onChange={(e) => setApiSecretInput(e.target.value)}
                  placeholder="Cole sua Secret"
                  autoComplete="new-password"
                  className="w-full rounded-xl border bg-white px-3 py-2 text-xs font-semibold"
                  style={{ borderColor: 'var(--border)' }}
                />
              </div>

              <button
                type="submit"
                disabled={savingKeys}
                className="brand-btn w-full rounded-xl py-2.5 text-xs font-bold inline-flex items-center justify-center gap-1.5"
              >
                <Save className="h-3.5 w-3.5" />
                {savingKeys ? 'Criptografando e salvando...' : 'Salvar Chaves'}
              </button>
            </form>
          )}
          {/* Identidade da Empresa: Nome Fantasia + Responsável + Logo */}
          <form
            onSubmit={handleSaveIdentity}
            className="rounded-[20px] border p-4 space-y-2.5"
            style={{
              backgroundColor: 'var(--surface)',
              borderColor: 'var(--border)',
              boxShadow: '0 3px 12px rgba(20, 17, 15, 0.035)',
            }}
          >
            <div>
              <label className="block text-[13px] font-bold">Nome Fantasia da Empresa</label>
              <p className="text-[11px] opacity-60">Aparece no topo de todas as páginas</p>
            </div>
            <input
              type="text"
              required
              value={clName}
              onChange={(e) => setClName(e.target.value)}
              placeholder="Ex: WB — Studio Beleza Walkiane Buàrque"
              className="w-full rounded-xl border bg-white px-3 py-2 text-xs font-semibold"
              style={{ borderColor: 'var(--border)' }}
            />

            <div>
              <label className="block text-[12px] font-bold">Responsável (rodapé da Agenda)</label>
              <input
                type="text"
                required
                value={clProvider}
                onChange={(e) => setClProvider(e.target.value)}
                placeholder="Nome da profissional responsável"
                className="mt-1 w-full rounded-xl border bg-white px-3 py-2 text-xs font-semibold"
                style={{ borderColor: 'var(--border)' }}
              />
            </div>

            <div className="flex items-center justify-between gap-2 pt-0.5">
              <div className="flex items-center gap-2.5">
                <img
                  src={clLogoUrl || '/logo-gendlez-v1.png'}
                  alt="Logo da empresa"
                  className="h-10 w-10 rounded-xl object-contain border bg-black/5 p-0.5"
                  style={{ borderColor: 'var(--border)' }}
                />
                <label className="inline-flex items-center gap-1.5 rounded-xl border border-dashed px-3 py-1.5 text-[11px] font-bold cursor-pointer bg-white hover:bg-black/5">
                  <Camera className="h-3.5 w-3.5" />
                  {uploadingLogo ? 'Enviando...' : 'Alterar logo'}
                  <input
                    type="file"
                    accept="image/*"
                    disabled={uploadingLogo}
                    className="hidden"
                    onChange={(e) => {
                      handleUploadLogo(e.target.files?.[0]);
                      e.currentTarget.value = '';
                    }}
                  />
                </label>
              </div>
              <button
                type="submit"
                disabled={savingIdentity || uploadingLogo}
                className="brand-btn rounded-xl px-4 py-2 text-xs font-bold"
              >
                {savingIdentity ? '...' : 'Salvar'}
              </button>
            </div>
            {identityFeedback && (
              <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-[11px] font-extrabold text-emerald-800 text-center">
                {identityFeedback}
              </p>
            )}
          </form>

          {/* WhatsApp Oficial da Empresa */}
          <form
            onSubmit={handleSaveBusinessWhatsapp}
            className="rounded-[20px] border p-4 space-y-2"
            style={{
              backgroundColor: 'var(--surface)',
              borderColor: 'var(--border)',
              boxShadow: '0 3px 12px rgba(20, 17, 15, 0.035)',
            }}
          >
            <label className="block text-[13px] font-bold">
              WhatsApp da Empresa (atendimento e confirmações)
            </label>
            <div className="flex gap-2">
              <input
                type="tel"
                required
                value={clWhatsapp}
                onChange={(e) => setClWhatsapp(e.target.value)}
                placeholder="81996733246"
                className="flex-1 rounded-xl border bg-white px-3 py-2 text-xs font-semibold"
                style={{ borderColor: 'var(--border)' }}
              />
              <button
                type="submit"
                disabled={savingBusinessWpp}
                className="brand-btn rounded-xl px-4 py-2 text-xs font-bold"
              >
                {savingBusinessWpp ? '...' : 'Salvar'}
              </button>
            </div>
            {businessWppFeedback && (
              <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-[11px] font-extrabold text-emerald-800 text-center">
                {businessWppFeedback}
              </p>
            )}
          </form>

          {/* Switch 1: Pagamento prévio obrigatório */}
          <div
            className="flex items-center justify-between gap-3 rounded-[20px] border px-4 py-3.5"
            style={{
              backgroundColor: 'var(--surface)',
              borderColor: 'var(--border)',
              boxShadow: '0 3px 12px rgba(20, 17, 15, 0.035)',
            }}
          >
            <div>
              <p className="text-[13.5px] font-bold">Pagamento prévio obrigatório</p>
              <p className="text-[11px] opacity-60">Exige Pix antes de confirmar</p>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={requireUpfront}
              onClick={handleToggleUpfront}
              className="relative inline-flex h-7 w-12 shrink-0 items-center rounded-full p-0.5 transition-colors"
              style={{ backgroundColor: requireUpfront ? 'var(--brand-primary)' : '#DDD6CC' }}
            >
              <span
                className={`inline-block h-6 w-6 rounded-full bg-white shadow transition-transform ${
                  requireUpfront ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          {/* Switch 2: Resposta em áudio (Voz GestVez PT-BR) */}
          <div
            className="flex items-center justify-between gap-3 rounded-[20px] border px-4 py-3.5"
            style={{
              backgroundColor: 'var(--surface)',
              borderColor: 'var(--border)',
              boxShadow: '0 3px 12px rgba(20, 17, 15, 0.035)',
            }}
          >
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <p className="text-[13.5px] font-bold">Resposta em áudio</p>
                <button
                  type="button"
                  onClick={() =>
                    speakGestVez(
                      `Olá! Aqui é a assistente do ${clinic.name}. Voz GestVez ativa em português do Brasil.`
                    )
                  }
                  title="Ouvir Voz GestVez"
                  className="rounded-full p-1 hover:bg-black/5 opacity-60 hover:opacity-100"
                >
                  <Volume2 className="h-3.5 w-3.5" />
                </button>
              </div>
              <p className="text-[11px] opacity-60">Voz GestVez PT-BR</p>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={voiceEnabled}
              onClick={() => handleToggleVoice(!voiceEnabled)}
              className="relative inline-flex h-7 w-12 shrink-0 items-center rounded-full p-0.5 transition-colors"
              style={{ backgroundColor: voiceEnabled ? 'var(--brand-primary)' : '#DDD6CC' }}
            >
              <span
                className={`inline-block h-6 w-6 rounded-full bg-white shadow transition-transform ${
                  voiceEnabled ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>
        </div>
      </section>

      {/* ABAIXO DE PREFERÊNCIAS: Símbolo WhatsApp se conectado, ou QR Code se desconectado */}
      <section id="profile-whatsapp-qr" className="flex flex-col items-center">
        {isWppConnected ? (
          <div className="flex flex-col items-center gap-2 py-1">
            <button
              type="button"
              onClick={() => setShowWppPopover((v) => !v)}
              title="WhatsApp Conectado"
              className="relative flex h-14 w-14 items-center justify-center rounded-full bg-white border border-emerald-200 shadow-md transition hover:scale-105"
            >
              <WhatsAppSymbolSvg className="h-8 w-8" />
              <span className="absolute -bottom-0.5 -right-0.5 h-3.5 w-3.5 rounded-full border-2 border-white bg-emerald-500" />
            </button>

            {showWppPopover && (
              <div
                className="flex items-center gap-2.5 rounded-full border px-3.5 py-1.5 text-[11px] shadow-sm"
                style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
              >
                <span className="font-semibold text-emerald-800">
                  {wppStatus?.connected_phone || 'Conectado'}
                </span>
                <button
                  type="button"
                  disabled={wppBusy}
                  onClick={() => handleWppAction('disconnect')}
                  className="font-bold text-rose-600 hover:underline inline-flex items-center gap-1"
                >
                  <PowerOff className="h-3 w-3" />
                  Desconectar
                </button>
              </div>
            )}
          </div>
        ) : (
          <div
            className="w-full rounded-[24px] border p-5 flex flex-col items-center text-center space-y-3"
            style={{
              backgroundColor: 'var(--surface)',
              borderColor: 'var(--border)',
              boxShadow: '0 6px 22px rgba(20, 17, 15, 0.045)',
            }}
          >
            <div className="flex items-center gap-2">
              <QrCode className="h-4 w-4" style={{ color: 'var(--brand-primary)' }} />
              <p className="text-xs font-extrabold uppercase tracking-wider">Conectar WhatsApp</p>
            </div>

            {wppStatus?.last_error && (
              <div className="w-full rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-[11px] text-rose-700">
                {wppStatus.last_error}
              </div>
            )}

            {wppStatus?.qr_code_base64 ? (
              <>
                <img
                  src={wppStatus.qr_code_base64}
                  alt="QR Code WPPConnect"
                  className="h-56 w-56 rounded-2xl border border-slate-100 bg-white p-2 object-contain"
                />
                <p className="text-xs font-semibold opacity-80">
                  Escaneie no WhatsApp → Aparelhos conectados
                </p>
                <button
                  type="button"
                  disabled={wppBusy}
                  onClick={() => handleWppAction('restart')}
                  className="inline-flex items-center gap-1.5 rounded-xl border px-4 py-2 text-xs font-bold"
                  style={{ borderColor: 'var(--border)' }}
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Gerar Novo QR
                </button>
              </>
            ) : wppStatus?.status === 'starting' ? (
              <div className="py-4 flex flex-col items-center gap-2">
                <Loader2 className="h-7 w-7 animate-spin" style={{ color: 'var(--brand-primary)' }} />
                <p className="text-xs font-bold">Gerando QR Code do WhatsApp...</p>
              </div>
            ) : (
              <button
                type="button"
                disabled={wppBusy}
                onClick={() => handleWppAction('connect')}
                className="brand-btn inline-flex items-center gap-1.5 rounded-2xl px-5 py-3 text-xs font-extrabold"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Gerar QR Code do WhatsApp
              </button>
            )}
          </div>
        )}
      </section>

      {/* SERVIÇOS (Direto no Perfil do Administrador) */}
      <section className="space-y-3">
        <div className="flex items-center justify-between px-1">
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] opacity-55">
            SERVIÇOS ({services.length})
          </p>
          <button
            type="button"
            onClick={() => {
              if (serviceFormOpen) {
                setServiceFormOpen(false);
                resetServiceForm();
              } else {
                resetServiceForm();
                setServiceFormOpen(true);
              }
            }}
            className="brand-btn inline-flex items-center gap-1 rounded-full px-3.5 py-1.5 text-[11px] font-extrabold shadow-sm"
          >
            {serviceFormOpen ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
            {serviceFormOpen ? 'Fechar' : 'Novo serviço'}
          </button>
        </div>

        {serviceFormOpen && (
          <form onSubmit={handleSaveService} className="brand-card p-4 space-y-3">
            <h2 className="text-sm font-extrabold">
              {editingServiceId ? 'Editar Serviço' : 'Cadastrar Serviço'}
            </h2>

            <input
              required
              value={svcName}
              onChange={(e) => setSvcName(e.target.value)}
              placeholder="Título do serviço (Ex: Fiber Brow)"
              className="w-full rounded-xl border bg-white px-3 py-2 text-xs"
              style={{ borderColor: 'var(--border)' }}
            />

            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <select
                  value={svcCategoryId}
                  onChange={(e) => setSvcCategoryId(Number(e.target.value))}
                  className="flex-1 rounded-xl border bg-white px-3 py-2 text-xs"
                  style={{ borderColor: 'var(--border)' }}
                >
                  {categories.length === 0 && <option value={0}>Sem categoria (crie uma ao lado)</option>}
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => setInlineNewCatOpen((v) => !v)}
                  className="shrink-0 inline-flex items-center gap-1 rounded-xl border bg-white px-2.5 py-2 text-[11px] font-bold"
                  style={{ borderColor: 'var(--border)' }}
                >
                  <Plus className="h-3.5 w-3.5" style={{ color: 'var(--brand-accent)' }} />
                  Nova categoria
                </button>
              </div>

              {inlineNewCatOpen && (
                <div className="flex items-center gap-2 rounded-xl border bg-slate-50/80 p-2" style={{ borderColor: 'var(--border)' }}>
                  <input
                    type="text"
                    value={inlineNewCatName}
                    onChange={(e) => setInlineNewCatName(e.target.value)}
                    placeholder="Nome da nova categoria"
                    className="flex-1 rounded-lg border bg-white px-2.5 py-1.5 text-xs"
                    style={{ borderColor: 'var(--border)' }}
                  />
                  <button
                    type="button"
                    disabled={creatingInlineCat || !inlineNewCatName.trim()}
                    onClick={async () => {
                      if (!inlineNewCatName.trim()) return;
                      setCreatingInlineCat(true);
                      setErrorMsg('');
                      try {
                        const created = await backend.createCategory(
                          { name: inlineNewCatName.trim(), description: '', color: '#C59B5F' },
                          ownerProviderId
                        );
                        setSvcCategoryId(created.id);
                        setInlineNewCatName('');
                        setInlineNewCatOpen(false);
                        notify(`Categoria "${created.name}" criada para você!`);
                        await onRefreshAll();
                      } catch (err) {
                        setErrorMsg(err instanceof Error ? err.message : 'Erro ao criar categoria.');
                      } finally {
                        setCreatingInlineCat(false);
                      }
                    }}
                    className="brand-btn rounded-lg px-3 py-1.5 text-[11px] font-bold"
                  >
                    {creatingInlineCat ? 'Salvando...' : 'Criar'}
                  </button>
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                step="0.01"
                disabled={svcIsEval}
                value={svcIsEval ? '0' : svcPriceReais}
                onChange={(e) => setSvcPriceReais(e.target.value)}
                placeholder="Preço (R$)"
                className="w-full rounded-xl border bg-white px-3 py-2 text-xs disabled:bg-slate-100"
                style={{ borderColor: 'var(--border)' }}
              />
              <div className="relative">
                <Clock className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 opacity-45" />
                <input
                  type="number"
                  required
                  min={15}
                  step={5}
                  value={svcDuration}
                  onChange={(e) => setSvcDuration(e.target.value)}
                  placeholder="Duração (min)"
                  className="w-full rounded-xl border bg-white pl-8 pr-3 py-2 text-xs"
                  style={{ borderColor: 'var(--border)' }}
                />
              </div>
            </div>

            <label className="brand-soft-box flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-bold cursor-pointer">
              <input
                type="checkbox"
                checked={svcIsEval}
                onChange={(e) => setSvcIsEval(e.target.checked)}
              />
              É Avaliação Presencial gratuita
            </label>

            <textarea
              required
              rows={3}
              value={svcDesc}
              onChange={(e) => setSvcDesc(e.target.value)}
              placeholder="Descrição do serviço..."
              className="w-full rounded-xl border bg-white px-3 py-2 text-xs"
              style={{ borderColor: 'var(--border)' }}
            />

            {/* Upload e remoção livre de fotos */}
            <div className="rounded-2xl border p-3 space-y-2.5" style={{ borderColor: 'var(--border)' }}>
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold">Fotos do serviço ({svcPhotos.length})</span>
                <label
                  className="inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-bold cursor-pointer border"
                  style={{ borderColor: 'var(--brand-primary)', color: 'var(--brand-accent)' }}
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
              </div>

              {svcPhotos.length > 0 ? (
                <div className="grid grid-cols-4 gap-2">
                  {svcPhotos.map((url, idx) => (
                    <div key={`${url}-${idx}`} className="relative aspect-square rounded-xl overflow-hidden border">
                      <img src={url} alt={`Serviço ${idx + 1}`} className="h-full w-full object-cover" />
                      <button
                        type="button"
                        onClick={() => setSvcPhotos((prev) => prev.filter((_, i) => i !== idx))}
                        className="absolute top-1 right-1 rounded-full bg-black/75 p-1 text-white"
                        title="Remover foto"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-[11px] opacity-60 text-center py-1">
                  Nenhuma foto adicionada ainda (opcional).
                </p>
              )}
            </div>

            <div>
              <label className="block text-xs font-bold opacity-75 mb-1.5">Profissionais</label>
              <div className="space-y-1.5">
                {staffOptions.map((st) => {
                  const checked = svcStaffIds.includes(st.id);
                  return (
                    <label
                      key={st.id}
                      className="flex items-center gap-2 rounded-xl border bg-white px-2.5 py-1.5 text-xs cursor-pointer"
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

            <button
              type="submit"
              className="brand-btn w-full inline-flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-extrabold"
            >
              <Save className="h-3.5 w-3.5" />
              {editingServiceId ? 'Salvar Alterações' : 'Cadastrar Serviço'}
            </button>
          </form>
        )}

        {serviceFeedback && (
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-extrabold text-emerald-800 text-center shadow-xs">
            {serviceFeedback}
          </div>
        )}

        {services.length === 0 ? (
          <div className="brand-card p-5 text-center text-xs opacity-65">
            Nenhum serviço cadastrado ainda. Toque em <strong>+ Novo serviço</strong> para começar.
          </div>
        ) : (
          <div className="space-y-2.5">
            {services.map((svc) => (
              <div key={svc.id} className="brand-card p-3.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  {svc.photos[0] && (
                    <img
                      src={svc.photos[0]}
                      alt={svc.name}
                      className="h-12 w-12 rounded-xl object-cover shrink-0 border"
                      style={{ borderColor: 'var(--border)' }}
                    />
                  )}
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
                      <span className="text-[11px] opacity-65">• {svc.duration_minutes} min</span>
                    </div>
                    <h3 className="mt-1 text-xs font-bold truncate">{svc.name}</h3>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => startEditService(svc)}
                    className="rounded-xl border p-2 hover:bg-slate-50"
                    style={{ borderColor: 'var(--border)' }}
                    title="Editar serviço"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteService(svc.id)}
                    className="rounded-xl border p-2 text-rose-600 hover:bg-rose-50"
                    style={{ borderColor: 'var(--border)' }}
                    title="Excluir serviço"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Acordeão discreto para configurações extras do Studio (sem scrollbar horizontal) */}
      <section className="space-y-3 pt-1">
        <button
          type="button"
          onClick={() => setStudioOpen((v) => !v)}
          className="flex w-full items-center justify-between rounded-[20px] border px-4 py-3 text-xs font-bold opacity-80 hover:opacity-100 transition"
          style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
        >
          <span className="inline-flex items-center gap-2">
            <Settings2 className="h-4 w-4" style={{ color: 'var(--brand-accent)' }} />
            Mais configurações do Studio (IA, Equipe e Maps)
          </span>
          {studioOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
        </button>

        {studioOpen && (
          <div className="space-y-4">
            <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-1">
              {[
                { id: 'ai', label: 'IA & Base' },
                { id: 'categories', label: 'Categorias' },
                { id: 'staff', label: 'Responsáveis' },
                { id: 'clinic', label: 'Clínica & Maps' },
                { id: 'palette', label: 'Cores Custom' },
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

            {tab === 'ai' && (
              <div className="space-y-4">
                <div className="brand-card p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <BrainCircuit className="h-4 w-4" style={{ color: 'var(--brand-primary)' }} />
                      <h2 className="text-xs font-extrabold uppercase tracking-wider">Agente de IA</h2>
                    </div>
                    <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-bold text-emerald-800">
                      {aiHealth?.ok ? 'Online' : 'Conectando...'}
                    </span>
                  </div>

                  <div
                    className="rounded-2xl p-3 text-xs space-y-1"
                    style={{ backgroundColor: 'var(--bg)', border: '1px solid var(--border)' }}
                  >
                    <p>
                      Motor ativo: <strong>{aiHealth?.engine || 'Google Gemini / Base Categorizada'}</strong>
                    </p>
                    <p>
                      Voz oficial: <strong>{aiHealth?.voice || 'pt-BR-FranciscaNeural (Voz GestVez)'}</strong>
                    </p>
                    <p>
                      Conhecimento carregado:{' '}
                      <strong>{aiHealth?.articlesCount || kbEntries.length} artigos</strong> em{' '}
                      <strong>{aiHealth?.categoriesCount || 7} categorias</strong>
                    </p>
                  </div>

                  <form onSubmit={handleSaveGeminiKey} className="space-y-2">
                    <label className="block text-[11px] font-bold opacity-75">
                      Chave Google Gemini API ({aiHealth?.geminiConfigured ? 'Configurada' : 'Opcional'})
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
                      placeholder="Ex: Como funciona o agendamento?"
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
                  <h3 className="text-xs font-extrabold uppercase tracking-wider">Adicionar Conhecimento</h3>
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
                    placeholder="Título"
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
                    placeholder="Explicação completa que a IA vai usar..."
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
                  <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-1">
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

            {tab === 'palette' && (
              <div className="space-y-4">
                <div className="brand-card p-4 space-y-3">
                  <div className="flex items-center gap-2">
                    <Sparkles className="h-4 w-4" style={{ color: 'var(--brand-primary)' }} />
                    <h2 className="text-xs font-extrabold uppercase tracking-wider">Extrair Cores de Imagem</h2>
                  </div>

                  <label
                    className="flex items-center justify-center gap-2 rounded-2xl border border-dashed py-3 text-xs font-bold cursor-pointer hover:opacity-80"
                    style={{ borderColor: 'var(--brand-primary)', color: 'var(--brand-accent)' }}
                  >
                    <ImagePlus className="h-4 w-4" />
                    {extracting ? 'Extraindo cores...' : 'Enviar imagem do seu negócio'}
                    <input
                      type="file"
                      accept="image/*"
                      disabled={extracting}
                      className="hidden"
                      onChange={(e) => handleExtractFromFile(e.target.files?.[0])}
                    />
                  </label>
                </div>

                <div className="brand-card p-4 space-y-3">
                  <div className="flex items-center gap-2">
                    <Palette className="h-4 w-4" style={{ color: 'var(--brand-primary)' }} />
                    <h2 className="text-xs font-extrabold uppercase tracking-wider">Personalização Fina</h2>
                  </div>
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
                      Salvar Paleta
                    </button>
                  </div>
                </div>
              </div>
            )}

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
                  <button
                    type="submit"
                    className="brand-btn w-full rounded-xl py-2.5 text-xs font-bold inline-flex items-center justify-center gap-1.5"
                  >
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

            {tab === 'staff' && (
              <div className="space-y-4">
                {/* Cadastrar Funcionário por E-mail + Serviços */}
                <form onSubmit={handleCreateStaff} className="brand-card p-4 space-y-2.5">
                  <div className="flex items-center gap-2">
                    <UserPlus className="h-4 w-4" style={{ color: 'var(--brand-accent)' }} />
                    <h2 className="text-xs font-extrabold uppercase tracking-wider">Adicionar Funcionário / Profissional</h2>
                  </div>
                  <p className="text-[11px] opacity-65">
                    O funcionário entra com o mesmo link dos clientes usando o e-mail Google abaixo e vê apenas os agendamentos dele.
                  </p>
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
                    placeholder="E-mail Google do funcionário"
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
                    required
                    value={stSpecialty}
                    onChange={(e) => setStSpecialty(e.target.value)}
                    placeholder="Com o que trabalha (ex: Designer de Sobrancelhas)"
                    className="w-full rounded-xl border px-3 py-2 text-xs"
                    style={{ borderColor: 'var(--border)' }}
                  />

                  {services.length > 0 && (
                    <div className="space-y-1.5 pt-1">
                      <p className="text-[11px] font-bold">Serviços que este profissional realiza:</p>
                      <div className="grid grid-cols-1 gap-1.5 max-h-36 overflow-y-auto rounded-xl border p-2.5" style={{ borderColor: 'var(--border)' }}>
                        {services.map((svc) => {
                          const checked = stServiceIds.includes(svc.id);
                          return (
                            <label key={svc.id} className="flex items-center gap-2 text-xs cursor-pointer">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={(e) => {
                                  setStServiceIds((prev) =>
                                    e.target.checked ? [...prev, svc.id] : prev.filter((id) => id !== svc.id)
                                  );
                                }}
                              />
                              <span className="truncate">{svc.name}</span>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  <button
                    type="submit"
                    className="brand-btn w-full rounded-xl py-2.5 text-xs font-bold inline-flex items-center justify-center gap-1.5"
                  >
                    <Plus className="h-4 w-4" />
                    Cadastrar Funcionário
                  </button>
                </form>

                {/* Lista de Funcionários da Equipe */}
                <div className="space-y-2">
                  <p className="text-[11px] font-extrabold uppercase tracking-wider opacity-60 flex items-center gap-1.5">
                    <Users className="h-3.5 w-3.5" />
                    Equipe ({staff.length})
                  </p>
                  {staff.map((st) => {
                    const profRecord = teamProfiles.find((p) => p.id === st.id);
                    const isSelf = st.id === user.id;
                    const isInactive = profRecord?.active === false;
                    const isEditing = editingStaffId === st.id;
                    return (
                      <div key={st.id} className="brand-card p-3.5 space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <img src={st.avatar_url || ''} alt={st.name} className="h-9 w-9 rounded-full shrink-0" />
                            <div className="min-w-0">
                              <p className="text-xs font-bold truncate">
                                {st.name} {isInactive && <span className="text-rose-600">(Desativado)</span>}
                              </p>
                              <p className="text-[11px] opacity-65 truncate">
                                {st.specialty} • {st.email}
                              </p>
                            </div>
                          </div>
                          {!isSelf && (
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => {
                                  if (isEditing) {
                                    setEditingStaffId(null);
                                  } else {
                                    setEditingStaffId(st.id);
                                    setEditingStaffServices(st.service_ids || []);
                                  }
                                }}
                                className="rounded-lg border px-2 py-1 text-[10px] font-bold"
                                style={{ borderColor: 'var(--border)' }}
                              >
                                Serviços
                              </button>
                              {profRecord && (
                                <button
                                  type="button"
                                  onClick={() => handleToggleStaffActive(profRecord)}
                                  className="rounded-lg border px-2 py-1 text-[10px] font-bold"
                                  style={{ borderColor: 'var(--border)' }}
                                >
                                  {isInactive ? 'Reativar' : 'Desativar'}
                                </button>
                              )}
                            </div>
                          )}
                        </div>

                        {isEditing && (
                          <div className="space-y-2 pt-2 border-t" style={{ borderColor: 'var(--border)' }}>
                            <p className="text-[11px] font-bold">Marque os serviços que {st.name} realiza:</p>
                            <div className="grid grid-cols-1 gap-1.5 max-h-36 overflow-y-auto">
                              {services.map((svc) => (
                                <label key={svc.id} className="flex items-center gap-2 text-xs cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={editingStaffServices.includes(svc.id)}
                                    onChange={(e) => {
                                      setEditingStaffServices((prev) =>
                                        e.target.checked ? [...prev, svc.id] : prev.filter((id) => id !== svc.id)
                                      );
                                    }}
                                  />
                                  <span className="truncate">{svc.name}</span>
                                </label>
                              ))}
                            </div>
                            <button
                              type="button"
                              onClick={() => handleSaveStaffServices(st.id)}
                              className="brand-btn w-full rounded-xl py-2 text-xs font-bold"
                            >
                              Salvar Serviços do Profissional
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Clientes que acessaram o link (Tornar Funcionário ou Bloquear) */}
                {(() => {
                  const clients = teamProfiles.filter(
                    (p) => p.role === 'client' && (!p.provider_id || p.provider_id === ownerProviderId)
                  );
                  if (clients.length === 0) return null;
                  return (
                    <div className="space-y-2 pt-2 border-t" style={{ borderColor: 'var(--border)' }}>
                      <p className="text-[11px] font-extrabold uppercase tracking-wider opacity-60">
                        Clientes ({clients.length}) — Promover ou Bloquear
                      </p>
                      {clients.map((cl) => (
                        <div key={cl.id} className="brand-card p-3 space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <p className="text-xs font-bold truncate">
                                {cl.name} {cl.blocked && <span className="text-rose-600">(Bloqueado)</span>}
                              </p>
                              <p className="text-[10.5px] opacity-65 truncate">{cl.email}</p>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => {
                                  setPromotingClient(cl);
                                  setPromoteSpecialty('');
                                  setPromoteServiceIds([]);
                                }}
                                className="brand-btn rounded-lg px-2.5 py-1 text-[10px] font-bold"
                              >
                                Tornar Funcionário
                              </button>
                              <button
                                type="button"
                                onClick={() => handleToggleClientBlocked(cl)}
                                className="rounded-lg border px-2 py-1 text-[10px] font-bold"
                                style={{ borderColor: 'var(--border)' }}
                              >
                                {cl.blocked ? 'Desbloquear' : 'Bloquear'}
                              </button>
                            </div>
                          </div>

                          {promotingClient?.id === cl.id && (
                            <form onSubmit={handlePromoteClient} className="space-y-2 pt-2 border-t" style={{ borderColor: 'var(--border)' }}>
                              <input
                                required
                                value={promoteSpecialty}
                                onChange={(e) => setPromoteSpecialty(e.target.value)}
                                placeholder="Com o que trabalha (ex: Esteticista)"
                                className="w-full rounded-xl border px-3 py-2 text-xs"
                                style={{ borderColor: 'var(--border)' }}
                              />
                              {services.length > 0 && (
                                <div className="grid grid-cols-1 gap-1.5 max-h-32 overflow-y-auto rounded-xl border p-2" style={{ borderColor: 'var(--border)' }}>
                                  {services.map((svc) => (
                                    <label key={svc.id} className="flex items-center gap-2 text-xs cursor-pointer">
                                      <input
                                        type="checkbox"
                                        checked={promoteServiceIds.includes(svc.id)}
                                        onChange={(e) => {
                                          setPromoteServiceIds((prev) =>
                                            e.target.checked ? [...prev, svc.id] : prev.filter((id) => id !== svc.id)
                                          );
                                        }}
                                      />
                                      <span className="truncate">{svc.name}</span>
                                    </label>
                                  ))}
                                </div>
                              )}
                              <div className="flex gap-2">
                                <button type="submit" className="brand-btn flex-1 rounded-xl py-2 text-xs font-bold">
                                  Confirmar Funcionário
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setPromotingClient(null)}
                                  className="rounded-xl border px-3 py-2 text-xs font-bold"
                                  style={{ borderColor: 'var(--border)' }}
                                >
                                  Cancelar
                                </button>
                              </div>
                            </form>
                          )}
                        </div>
                      ))}
                    </div>
                  );
                })()}
              </div>
            )}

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

                <button
                  type="submit"
                  className="brand-btn w-full rounded-xl py-2.5 text-xs font-bold inline-flex items-center justify-center gap-1.5"
                >
                  <Check className="h-4 w-4" />
                  Salvar Configurações
                </button>
              </form>
            )}

            {tab === 'abandoned' && (
              <div className="space-y-3">
                <div className="brand-soft-box rounded-2xl p-3.5 space-y-2">
                  <div className="flex items-center gap-2">
                    <Bot className="h-4 w-4" style={{ color: 'var(--brand-accent)' }} />
                    <p className="text-xs font-extrabold">Follow-up IA de 3 dias</p>
                  </div>
                  <p className="text-[11px] opacity-80">
                    Clientes que acessam o app e não concluem o agendamento recebem mensagens da IA automaticamente no WhatsApp real via WPPConnect por 3 dias.
                  </p>
                </div>

                {abandoned.length === 0 ? (
                  <div className="brand-card p-6 text-center text-xs opacity-65">Nenhuma visita pendente registrada.</div>
                ) : (
                  abandoned.map((sess) => (
                    <div key={sess.id} className="brand-card p-3.5 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold">{sess.client_name}</span>
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold">
                          {sess.status === 'converted'
                            ? 'Agendou'
                            : sess.status === 'completed'
                              ? '3/3 concluído'
                              : 'Ativo'}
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
          </div>
        )}
      </section>

      <div className="pt-1">
        <button
          type="button"
          onClick={onLogout}
          className="w-full inline-flex items-center justify-center gap-2 rounded-full border border-rose-200 bg-white hover:bg-rose-50 py-3.5 text-xs font-extrabold text-rose-700 shadow-xs transition active:scale-[0.985]"
        >
          <LogOut className="h-4 w-4" />
          Sair da conta
        </button>
      </div>
    </div>
  );
}
