import { useEffect, useState } from 'react';
import {
  Bot,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Compass,
  ExternalLink,
  ImagePlus,
  Loader2,
  MapPin,
  Palette,
  Plus,
  QrCode,
  RefreshCw,
  Sparkles,
  Store,
} from 'lucide-react';
import { backend } from '../../infrastructure/backend';
import { applyThemePalette, DEFAULT_THEME_PALETTE, THEME_PRESETS, type ThemePalette } from '../../infrastructure/themeEngine';
import type { Category, ClinicSettings, Service, User, WhatsAppAgentStatus } from '../../domain/types';

interface ProviderOnboardingModalProps {
  user: User;
  clinic: ClinicSettings;
  categories: Category[];
  services: Service[];
  onCompleted: () => Promise<void>;
}

export function ProviderOnboardingModal({
  user,
  clinic,
  categories,
  services,
  onCompleted,
}: ProviderOnboardingModalProps) {
  const [step, setStep] = useState(0);
  const [fantasyName, setFantasyName] = useState(clinic.name || '');
  const [ownerName, setOwnerName] = useState(clinic.provider_name || user.name || '');
  const [logoUrl, setLogoUrl] = useState<string | null>(clinic.logo_url || null);
  const [uploadingLogo, setUploadingLogo] = useState(false);

  const [palette, setPalette] = useState<ThemePalette>(clinic.theme_palette || DEFAULT_THEME_PALETTE);
  const [address, setAddress] = useState(clinic.address || '');
  const [latitude, setLatitude] = useState(clinic.latitude ? String(clinic.latitude) : '');
  const [longitude, setLongitude] = useState(clinic.longitude ? String(clinic.longitude) : '');
  const [locating, setLocating] = useState(false);

  const [wppStatus, setWppStatus] = useState<WhatsAppAgentStatus | null>(null);
  const [wppBusy, setWppBusy] = useState(false);

  const [svcName, setSvcName] = useState('');
  const [svcPrice, setSvcPrice] = useState('150');
  const [svcDuration, setSvcDuration] = useState('60');
  const [svcEval, setSvcEval] = useState(false);
  const [svcCategoryId, setSvcCategoryId] = useState<number>(categories[0]?.id || 0);
  const [addingSvc, setAddingSvc] = useState(false);
  const [addedServices, setAddedServices] = useState<string[]>(services.map((s) => s.name));

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (step !== 4) return;
    let active = true;
    const poll = () => {
      backend
        .getWhatsAppAgentStatus(user.id)
        .then((st) => {
          if (active) setWppStatus(st);
        })
        .catch(() => undefined);
    };
    poll();
    const timer = setInterval(poll, 3000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [step, user.id]);

  const handleUploadLogo = async (file: File) => {
    setUploadingLogo(true);
    setError('');
    try {
      const url = await backend.uploadServicePhoto(file);
      setLogoUrl(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao enviar logomarca.');
    } finally {
      setUploadingLogo(false);
    }
  };

  const handleUseMyLocation = () => {
    if (!navigator.geolocation) {
      setError('Geolocalização não suportada neste navegador.');
      return;
    }
    setLocating(true);
    setError('');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude.toFixed(6);
        const lng = pos.coords.longitude.toFixed(6);
        setLatitude(lat);
        setLongitude(lng);
        setLocating(false);
      },
      () => {
        setError('Não foi possível obter sua localização. Informe latitude e longitude manualmente.');
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const mapsUrl =
    latitude.trim() && longitude.trim()
      ? `https://www.google.com/maps?q=${encodeURIComponent(`${latitude.trim()},${longitude.trim()}`)}`
      : address.trim()
      ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address.trim())}`
      : '';

  const handleConnectWpp = async () => {
    setWppBusy(true);
    setError('');
    try {
      const st = await backend.requestWhatsAppAgentAction('connect', undefined, user.id);
      setWppStatus(st);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao gerar QR Code do WhatsApp.');
    } finally {
      setWppBusy(false);
    }
  };

  const handleQuickAddService = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!svcName.trim()) return;
    setAddingSvc(true);
    setError('');
    try {
      let catId = svcCategoryId || categories[0]?.id;
      if (!catId) {
        const createdCat = await backend.createCategory(
          { name: 'Geral', description: 'Serviços do estabelecimento', color: palette.brand_primary },
          user.id
        );
        catId = createdCat.id;
        setSvcCategoryId(catId);
      }
      await backend.saveService(
        null,
        {
          name: svcName.trim(),
          description: '',
          category_id: catId,
          price_cents: svcEval ? 0 : Math.round(Number(svcPrice.replace(',', '.') || 0) * 100),
          duration_minutes: Math.max(10, Number(svcDuration) || 60),
          is_evaluation: svcEval,
          requires_payment: !svcEval,
          photos: [],
          staff_ids: [user.id],
        },
        user.id
      );
      setAddedServices((prev) => [...prev, svcName.trim()]);
      setSvcName('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao cadastrar serviço.');
    } finally {
      setAddingSvc(false);
    }
  };

  const handleFinish = async () => {
    if (!fantasyName.trim()) {
      setStep(1);
      setError('Informe o Nome Fantasia do seu estabelecimento.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const latNum = latitude.trim() ? Number(latitude.replace(',', '.')) : null;
      const lngNum = longitude.trim() ? Number(longitude.replace(',', '.')) : null;
      await backend.updateClinic(
        {
          name: fantasyName.trim(),
          provider_name: ownerName.trim() || user.name,
          logo_url: logoUrl,
          theme_palette: palette,
          address: address.trim(),
          latitude: Number.isFinite(latNum) ? latNum : null,
          longitude: Number.isFinite(lngNum) ? lngNum : null,
          google_maps_url: mapsUrl,
          onboarding_completed: true,
        },
        user.id
      );
      applyThemePalette(palette);
      await onCompleted();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao salvar configuração inicial.');
    } finally {
      setSaving(false);
    }
  };

  const stepsCount = 6;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm">
      <div
        className="w-full max-w-[430px] max-h-[90dvh] overflow-y-auto rounded-[28px] border p-5 shadow-2xl space-y-4"
        style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--text)' }}
      >
        {/* Indicador de progresso */}
        <div className="flex items-center justify-between gap-2">
          <span className="text-[10px] font-extrabold uppercase tracking-widest opacity-60">
            Configuração Inicial · Passo {step + 1} de {stepsCount}
          </span>
          <div className="flex gap-1">
            {Array.from({ length: stepsCount }).map((_, idx) => (
              <span
                key={idx}
                className="h-1.5 rounded-full transition-all"
                style={{
                  width: idx === step ? 20 : 8,
                  backgroundColor: idx <= step ? 'var(--brand-primary)' : 'var(--border)',
                }}
              />
            ))}
          </div>
        </div>

        {error && (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700">
            {error}
          </div>
        )}

        {/* Passo 0: Boas-vindas & Tutorial */}
        {step === 0 && (
          <div className="space-y-3.5">
            <div className="text-center space-y-1.5">
              <div
                className="mx-auto h-12 w-12 rounded-2xl flex items-center justify-center text-white shadow-md"
                style={{ backgroundColor: 'var(--brand-dark)' }}
              >
                <Sparkles className="h-6 w-6" />
              </div>
              <h2 className="text-xl font-extrabold">Bem-vindo(a) à Gendlez!</h2>
              <p className="text-xs opacity-75">
                Preparamos um espaço exclusivo para o seu estabelecimento. Veja o que você pode fazer:
              </p>
            </div>

            <div className="space-y-2 text-xs">
              {[
                { title: '1. Identidade & Cores', desc: 'Personalize nome fantasia, logomarca transparente e tema do sistema.' },
                { title: '2. Agente de WhatsApp Próprio', desc: 'Conecte seu WhatsApp via QR Code com um agente de IA exclusivo.' },
                { title: '3. Equipe & Funcionários', desc: 'Cadastre profissionais por e-mail e defina quais serviços cada um realiza.' },
                { title: '4. Link Exclusivo para Clientes', desc: 'Seus clientes acessam somente o seu espaço pelo seu link dedicado.' },
              ].map((item) => (
                <div
                  key={item.title}
                  className="rounded-2xl border p-3"
                  style={{ borderColor: 'var(--border)' }}
                >
                  <p className="font-extrabold">{item.title}</p>
                  <p className="text-[11px] opacity-70 mt-0.5">{item.desc}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Passo 1: Nome Fantasia, Responsável & Logomarca Transparente */}
        {step === 1 && (
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <Store className="h-5 w-5" style={{ color: 'var(--brand-accent)' }} />
              <h2 className="text-base font-extrabold">Dados do Estabelecimento</h2>
            </div>

            <div>
              <label className="block text-xs font-bold mb-1">Nome Fantasia *</label>
              <input
                type="text"
                value={fantasyName}
                onChange={(e) => setFantasyName(e.target.value)}
                placeholder="Ex: Studio Essence Beleza"
                className="w-full rounded-xl border px-3 py-2.5 text-sm"
                style={{ borderColor: 'var(--border)' }}
              />
            </div>

            <div>
              <label className="block text-xs font-bold mb-1">Nome do Responsável *</label>
              <input
                type="text"
                value={ownerName}
                onChange={(e) => setOwnerName(e.target.value)}
                placeholder="Seu nome completo"
                className="w-full rounded-xl border px-3 py-2.5 text-sm"
                style={{ borderColor: 'var(--border)' }}
              />
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-bold">Logomarca (recomendado fundo transparente PNG)</label>
              <div className="flex items-center gap-3">
                <div
                  className="h-16 w-16 rounded-2xl border flex items-center justify-center overflow-hidden shrink-0"
                  style={{
                    borderColor: 'var(--border)',
                    backgroundImage:
                      'linear-gradient(45deg, #eee 25%, transparent 25%), linear-gradient(-45deg, #eee 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #eee 75%), linear-gradient(-45deg, transparent 75%, #eee 75%)',
                    backgroundSize: '12px 12px',
                    backgroundPosition: '0 0, 0 6px, 6px -6px, -6px 0',
                  }}
                >
                  {logoUrl ? (
                    <img src={logoUrl} alt="Logo" className="h-full w-full object-contain p-1" />
                  ) : (
                    <ImagePlus className="h-5 w-5 opacity-40" />
                  )}
                </div>
                <label
                  className="flex-1 cursor-pointer rounded-xl border px-3 py-2.5 text-center text-xs font-bold"
                  style={{ borderColor: 'var(--border)' }}
                >
                  {uploadingLogo ? 'Enviando logo...' : 'Enviar logomarca transparente'}
                  <input
                    type="file"
                    accept="image/png,image/webp,image/svg+xml,image/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleUploadLogo(f);
                    }}
                  />
                </label>
              </div>
            </div>
          </div>
        )}

        {/* Passo 2: Selecionar Cor do Sistema */}
        {step === 2 && (
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <Palette className="h-5 w-5" style={{ color: 'var(--brand-accent)' }} />
              <h2 className="text-base font-extrabold">Selecionar cor do sistema</h2>
            </div>
            <p className="text-xs opacity-70">
              Escolha a paleta visual que melhor combina com o seu estabelecimento (inclui opções em Modo Noturno).
            </p>
            <select
              value={palette.preset_id}
              onChange={(e) => {
                const chosen = THEME_PRESETS.find((p) => p.preset_id === e.target.value);
                if (chosen) {
                  setPalette(chosen);
                  applyThemePalette(chosen);
                }
              }}
              className="w-full rounded-xl border px-3 py-3 text-xs font-bold"
              style={{ borderColor: 'var(--border)' }}
            >
              {THEME_PRESETS.map((preset) => (
                <option key={preset.preset_id} value={preset.preset_id}>
                  {preset.name}
                </option>
              ))}
            </select>

            <div className="flex items-center justify-between rounded-2xl border p-3" style={{ borderColor: 'var(--border)' }}>
              <span className="text-xs font-bold">{palette.name}</span>
              <div className="flex items-center">
                {[palette.brand_dark, palette.brand_primary, palette.bg_color].map((hex, idx) => (
                  <span
                    key={idx}
                    className="h-6 w-6 rounded-full border border-black/15 -ml-1 first:ml-0"
                    style={{ backgroundColor: hex }}
                  />
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Passo 3: Localização Exata (GPS ou Lat/Lng -> Google Maps) */}
        {step === 3 && (
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <MapPin className="h-5 w-5" style={{ color: 'var(--brand-accent)' }} />
              <h2 className="text-base font-extrabold">Localização no Google Maps</h2>
            </div>

            <div>
              <label className="block text-xs font-bold mb-1">Endereço completo</label>
              <input
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Rua, número, bairro, cidade - UF"
                className="w-full rounded-xl border px-3 py-2.5 text-sm"
                style={{ borderColor: 'var(--border)' }}
              />
            </div>

            <button
              type="button"
              onClick={handleUseMyLocation}
              disabled={locating}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl border py-2.5 text-xs font-bold"
              style={{ borderColor: 'var(--border)' }}
            >
              {locating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Compass className="h-4 w-4" style={{ color: 'var(--brand-accent)' }} />}
              {locating ? 'Obtendo localização...' : 'Utilizar minha localização'}
            </button>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] font-bold mb-1">Latitude exata</label>
                <input
                  type="text"
                  value={latitude}
                  onChange={(e) => setLatitude(e.target.value)}
                  placeholder="-23.561414"
                  className="w-full rounded-xl border px-3 py-2 text-xs"
                  style={{ borderColor: 'var(--border)' }}
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold mb-1">Longitude exata</label>
                <input
                  type="text"
                  value={longitude}
                  onChange={(e) => setLongitude(e.target.value)}
                  placeholder="-46.655881"
                  className="w-full rounded-xl border px-3 py-2 text-xs"
                  style={{ borderColor: 'var(--border)' }}
                />
              </div>
            </div>

            {mapsUrl && (
              <a
                href={mapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-bold underline"
                style={{ color: 'var(--brand-accent)' }}
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Testar localização exata no Google Maps
              </a>
            )}
          </div>
        )}

        {/* Passo 4: QR Code WhatsApp & Agente IA Exclusivo */}
        {step === 4 && (
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <Bot className="h-5 w-5" style={{ color: 'var(--brand-accent)' }} />
              <h2 className="text-base font-extrabold">WhatsApp & Agente IA Exclusivo</h2>
            </div>
            <p className="text-xs opacity-75">
              Conecte o WhatsApp do seu estabelecimento. Um agente de IA dedicado será ativado exclusivamente para responder seus clientes com seus serviços e localização.
            </p>

            <div className="rounded-2xl border p-4 text-center space-y-3" style={{ borderColor: 'var(--border)' }}>
              {wppStatus?.status === 'connected' ? (
                <div className="space-y-1 text-emerald-700">
                  <CheckCircle2 className="h-8 w-8 mx-auto" />
                  <p className="text-sm font-extrabold">WhatsApp Conectado!</p>
                  {wppStatus.connected_phone && <p className="text-xs">{wppStatus.connected_phone}</p>}
                </div>
              ) : wppStatus?.qr_code_base64 ? (
                <div className="space-y-2">
                  <img
                    src={wppStatus.qr_code_base64}
                    alt="QR Code WhatsApp"
                    className="mx-auto h-48 w-48 rounded-xl border bg-white p-2"
                  />
                  <p className="text-[11px] opacity-70">Abra o WhatsApp &gt; Aparelhos conectados &gt; Conectar aparelho</p>
                </div>
              ) : (
                <div className="space-y-2 py-2">
                  <QrCode className="h-10 w-10 mx-auto opacity-40" />
                  <p className="text-xs opacity-70">
                    Status: <strong>{wppStatus?.status === 'starting' ? 'Gerando QR Code...' : 'Aguardando conexão'}</strong>
                  </p>
                </div>
              )}

              <button
                type="button"
                disabled={wppBusy}
                onClick={handleConnectWpp}
                className="brand-btn w-full inline-flex items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-bold"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${wppBusy ? 'animate-spin' : ''}`} />
                {wppStatus?.qr_code_base64 ? 'Atualizar QR Code' : 'Gerar QR Code do meu WhatsApp'}
              </button>
            </div>
          </div>
        )}

        {/* Passo 5: Cadastrar Serviços (ou fazer depois) */}
        {step === 5 && (
          <div className="space-y-3">
            <h2 className="text-base font-extrabold">Cadastre seus Serviços (Opcional)</h2>
            <p className="text-xs opacity-70">
              Você pode cadastrar seus serviços agora ou clicar em concluir para cadastrar depois no painel.
            </p>

            <form onSubmit={handleQuickAddService} className="space-y-2 rounded-2xl border p-3" style={{ borderColor: 'var(--border)' }}>
              <input
                type="text"
                value={svcName}
                onChange={(e) => setSvcName(e.target.value)}
                placeholder="Nome do serviço (ex: Design de Sobrancelhas)"
                className="w-full rounded-xl border px-3 py-2 text-xs"
                style={{ borderColor: 'var(--border)' }}
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  step="0.01"
                  disabled={svcEval}
                  value={svcPrice}
                  onChange={(e) => setSvcPrice(e.target.value)}
                  placeholder="Preço (R$)"
                  className="w-full rounded-xl border px-3 py-2 text-xs"
                  style={{ borderColor: 'var(--border)' }}
                />
                <input
                  type="number"
                  value={svcDuration}
                  onChange={(e) => setSvcDuration(e.target.value)}
                  placeholder="Duração (min)"
                  className="w-full rounded-xl border px-3 py-2 text-xs"
                  style={{ borderColor: 'var(--border)' }}
                />
              </div>
              <label className="flex items-center gap-2 text-xs">
                <input type="checkbox" checked={svcEval} onChange={(e) => setSvcEval(e.target.checked)} />
                <span>Avaliação presencial gratuita</span>
              </label>
              <button
                type="submit"
                disabled={addingSvc || !svcName.trim()}
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-bold"
                style={{ borderColor: 'var(--border)' }}
              >
                <Plus className="h-3.5 w-3.5" />
                {addingSvc ? 'Adicionando...' : 'Adicionar serviço'}
              </button>
            </form>

            {addedServices.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {addedServices.map((name, i) => (
                  <span
                    key={`${name}-${i}`}
                    className="rounded-full border px-2.5 py-1 text-[11px] font-bold"
                    style={{ borderColor: 'var(--border)' }}
                  >
                    ✓ {name}
                  </span>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Rodapé de Navegação */}
        <div className="flex items-center justify-between gap-2 pt-2 border-t" style={{ borderColor: 'var(--border)' }}>
          {step > 0 ? (
            <button
              type="button"
              onClick={() => setStep((s) => s - 1)}
              className="inline-flex items-center gap-1 rounded-xl border px-3.5 py-2.5 text-xs font-bold"
              style={{ borderColor: 'var(--border)' }}
            >
              <ChevronLeft className="h-4 w-4" />
              Voltar
            </button>
          ) : (
            <span />
          )}

          {step < stepsCount - 1 ? (
            <button
              type="button"
              onClick={() => {
                if (step === 1 && !fantasyName.trim()) {
                  setError('Informe o Nome Fantasia antes de avançar.');
                  return;
                }
                setError('');
                setStep((s) => s + 1);
              }}
              className="brand-btn inline-flex items-center gap-1 rounded-xl px-4 py-2.5 text-xs font-extrabold"
            >
              <span>{step === 4 ? 'Avançar / Conectar depois' : 'Próximo'}</span>
              <ChevronRight className="h-4 w-4" />
            </button>
          ) : (
            <button
              type="button"
              disabled={saving}
              onClick={handleFinish}
              className="brand-btn inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-extrabold"
            >
              <CheckCircle2 className="h-4 w-4" />
              {saving ? 'Salvando...' : addedServices.length === 0 ? 'Cadastrar depois & Concluir' : 'Concluir configuração'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
