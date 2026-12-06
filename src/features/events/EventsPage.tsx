import { useState } from 'react';
import {
  Calendar,
  Camera,
  Check,
  Clock,
  ExternalLink,
  MapPin,
  Pencil,
  Plus,
  Save,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { backend } from '../../infrastructure/backend';
import { formatDateBR, formatMoney, isAdminRole, isSuperAdminRole, type ClinicSettings, type StudioEvent, type User } from '../../domain/types';
import { normalizeBrWhatsApp } from '../booking/BookingHome';

interface EventsPageProps {
  user: User;
  clinic: ClinicSettings;
  events: StudioEvent[];
  onRefresh: () => Promise<void>;
}

function getTodayDateString(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

export function EventsPage({ user, clinic, events, onRefresh }: EventsPageProps) {
  const isAdmin = isAdminRole(user.role);
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [eventDate, setEventDate] = useState(getTodayDateString());
  const [startTime, setStartTime] = useState('14:00');
  const [endTime, setEndTime] = useState('17:00');
  const [location, setLocation] = useState(clinic.address);
  const [priceReais, setPriceReais] = useState('0');
  const [isFree, setIsFree] = useState(true);
  const [spotsTotal, setSpotsTotal] = useState('20');
  const [imageUrl, setImageUrl] = useState('');
  const [uploadingImg, setUploadingImg] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [errorMsg, setErrorMsg] = useState('');

  const resetForm = () => {
    setEditingId(null);
    setTitle('');
    setDescription('');
    setEventDate(getTodayDateString());
    setStartTime('14:00');
    setEndTime('17:00');
    setLocation(clinic.address);
    setPriceReais('0');
    setIsFree(true);
    setSpotsTotal('20');
    setImageUrl('');
    setErrorMsg('');
  };

  const startEdit = (ev: StudioEvent) => {
    setEditingId(ev.id);
    setTitle(ev.title);
    setDescription(ev.description);
    setEventDate(ev.event_date);
    setStartTime(ev.start_time);
    setEndTime(ev.end_time);
    setLocation(ev.location || clinic.address);
    setPriceReais(String((ev.price_cents || 0) / 100));
    setIsFree(ev.is_free);
    setSpotsTotal(String(ev.spots_total || 20));
    setImageUrl(ev.image_url || '');
    setFormOpen(true);
  };

  const handlePhotoUpload = async (file: File | undefined) => {
    if (!file) return;
    setUploadingImg(true);
    setErrorMsg('');
    try {
      const url = await backend.uploadServicePhoto(file);
      setImageUrl(url);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao enviar imagem do evento.');
    } finally {
      setUploadingImg(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    try {
      const priceCents = isFree ? 0 : Math.round((Number(priceReais.replace(',', '.')) || 0) * 100);
      const ownerProviderId = user.role === 'admin' || user.role === 'super_admin' ? user.id : user.provider_id || undefined;
      await backend.saveEvent(editingId, {
        title,
        description,
        event_date: eventDate,
        start_time: startTime,
        end_time: endTime,
        location,
        price_cents: priceCents,
        is_free: isFree,
        spots_total: Number(spotsTotal) || 20,
        image_url: imageUrl,
      }, ownerProviderId);
      resetForm();
      setFormOpen(false);
      await onRefresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao salvar evento.');
    }
  };

  const handleDelete = async (id: number) => {
    setBusyId(id);
    try {
      await backend.deleteEvent(id);
      await onRefresh();
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleReg = async (ev: StudioEvent) => {
    setBusyId(ev.id);
    try {
      await backend.toggleEventRegistration(user, ev.id);
      await onRefresh();
    } finally {
      setBusyId(null);
    }
  };

  const clinicDigits = normalizeBrWhatsApp(clinic.provider_whatsapp);

  return (
    <div className="space-y-4">
      {isAdmin && (
        <div className="flex items-center justify-between px-1">
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] opacity-55">
            EVENTOS DO STUDIO ({events.length})
          </p>
          <button
            type="button"
            onClick={() => {
              if (formOpen) {
                setFormOpen(false);
                resetForm();
              } else {
                resetForm();
                setFormOpen(true);
              }
            }}
            className="brand-btn inline-flex items-center gap-1 rounded-full px-3.5 py-1.5 text-[11px] font-extrabold shadow-sm"
          >
            {formOpen ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
            {formOpen ? 'Fechar' : 'Novo evento'}
          </button>
        </div>
      )}

      {errorMsg && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-bold text-rose-700 text-center">
          {errorMsg}
        </div>
      )}

      {isAdmin && formOpen && (
        <form onSubmit={handleSave} className="brand-card p-4 space-y-3">
          <h2 className="text-sm font-extrabold">
            {editingId ? 'Editar Evento' : 'Cadastrar Evento'}
          </h2>

          <input
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Título do evento (Ex: Workshop de Skincare)"
            className="w-full rounded-xl border bg-white px-3 py-2 text-xs"
            style={{ borderColor: 'var(--border)' }}
          />

          <div className="grid grid-cols-3 gap-2">
            <input
              type="date"
              required
              value={eventDate}
              onChange={(e) => setEventDate(e.target.value)}
              className="col-span-3 sm:col-span-1 rounded-xl border bg-white px-2.5 py-2 text-xs"
              style={{ borderColor: 'var(--border)' }}
            />
            <input
              type="time"
              required
              value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
              className="rounded-xl border bg-white px-2.5 py-2 text-xs"
              style={{ borderColor: 'var(--border)' }}
            />
            <input
              type="time"
              required
              value={endTime}
              onChange={(e) => setEndTime(e.target.value)}
              className="rounded-xl border bg-white px-2.5 py-2 text-xs"
              style={{ borderColor: 'var(--border)' }}
            />
          </div>

          <input
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            placeholder="Local do evento"
            className="w-full rounded-xl border bg-white px-3 py-2 text-xs"
            style={{ borderColor: 'var(--border)' }}
          />

          <div className="grid grid-cols-2 gap-2">
            <input
              type="number"
              step="0.01"
              disabled={isFree}
              value={isFree ? '0' : priceReais}
              onChange={(e) => setPriceReais(e.target.value)}
              placeholder="Ingresso (R$)"
              className="w-full rounded-xl border bg-white px-3 py-2 text-xs disabled:bg-slate-100"
              style={{ borderColor: 'var(--border)' }}
            />
            <input
              type="number"
              min={1}
              value={spotsTotal}
              onChange={(e) => setSpotsTotal(e.target.value)}
              placeholder="Vagas"
              className="w-full rounded-xl border bg-white px-3 py-2 text-xs"
              style={{ borderColor: 'var(--border)' }}
            />
          </div>

          <label className="brand-soft-box flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-bold cursor-pointer">
            <input type="checkbox" checked={isFree} onChange={(e) => setIsFree(e.target.checked)} />
            Evento gratuito
          </label>

          <textarea
            required
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Descrição do evento, cronograma e diferenciais..."
            className="w-full rounded-xl border bg-white px-3 py-2 text-xs"
            style={{ borderColor: 'var(--border)' }}
          />

          <div className="flex items-center justify-between gap-2 rounded-xl border p-2.5" style={{ borderColor: 'var(--border)' }}>
            <label className="inline-flex items-center gap-1.5 text-xs font-bold cursor-pointer">
              <Camera className="h-4 w-4" style={{ color: 'var(--brand-accent)' }} />
              {uploadingImg ? 'Enviando...' : imageUrl ? 'Trocar capa do evento' : 'Adicionar capa'}
              <input
                type="file"
                accept="image/*"
                disabled={uploadingImg}
                className="hidden"
                onChange={(e) => handlePhotoUpload(e.target.files?.[0])}
              />
            </label>
            {imageUrl && (
              <div className="flex items-center gap-2">
                <img src={imageUrl} alt="Capa" className="h-9 w-9 rounded-lg object-cover border" />
                <button
                  type="button"
                  onClick={() => setImageUrl('')}
                  className="text-rose-600 p-1 rounded-lg hover:bg-rose-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
          </div>

          <button
            type="submit"
            className="brand-btn w-full inline-flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-extrabold"
          >
            <Save className="h-3.5 w-3.5" />
            {editingId ? 'Salvar Evento' : 'Publicar Evento'}
          </button>
        </form>
      )}

      {events.length === 0 ? (
        <div
          className="rounded-[24px] border p-8 text-center"
          style={{
            backgroundColor: 'var(--surface)',
            borderColor: 'var(--border)',
            boxShadow: '0 6px 22px rgba(20, 17, 15, 0.045)',
          }}
        >
          <p className="text-xs font-bold">Nenhum evento programado no momento.</p>
          <p className="text-[11px] opacity-65 mt-1">
            {isAdmin
              ? 'Toque em + Novo evento acima para divulgar workshops, cursos ou campanhas.'
              : 'Em breve novidades e eventos especiais do studio aparecerão aqui.'}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {events.map((ev) => {
            const full = ev.registered_count >= ev.spots_total && !ev.user_registered;
            const waText = `Olá! Garanti minha vaga no evento "${ev.title}" (${formatDateBR(ev.event_date)} às ${ev.start_time}).`;
            const waLink = clinicDigits
              ? `https://wa.me/${clinicDigits}?text=${encodeURIComponent(waText)}`
              : `https://wa.me/?text=${encodeURIComponent(waText)}`;

            return (
              <article
                key={ev.id}
                className="rounded-[24px] border overflow-hidden"
                style={{
                  backgroundColor: 'var(--surface)',
                  borderColor: 'var(--border)',
                  boxShadow: '0 8px 28px rgba(20, 17, 15, 0.055)',
                }}
              >
                {ev.image_url && (
                  <div className="relative h-48 w-full bg-slate-900">
                    <img src={ev.image_url} alt={ev.title} className="h-full w-full object-cover" />
                    <span className="absolute top-3.5 left-3.5 rounded-full bg-white/95 px-3 py-1 text-[11px] font-bold shadow-sm">
                      {formatDateBR(ev.event_date)}
                    </span>
                    <span
                      className="absolute top-3.5 right-3.5 rounded-full px-3 py-1 text-[11px] font-bold text-white shadow-sm"
                      style={{ backgroundColor: 'var(--brand-dark)' }}
                    >
                      {ev.is_free ? 'Gratuito' : formatMoney(ev.price_cents)}
                    </span>
                  </div>
                )}

                <div className="p-5 space-y-3.5">
                  {isSuperAdminRole(user.role) && (
                    <div className="flex justify-center">
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 font-mono text-[9.5px] font-bold text-slate-600">
                        ID Evento: #{ev.id}
                      </span>
                    </div>
                  )}
                  {!ev.image_url && (
                    <div className="flex items-center justify-center gap-2">
                      <span
                        className="rounded-full px-3 py-1 text-[11px] font-bold"
                        style={{ backgroundColor: 'var(--brand-soft)', color: 'var(--brand-accent)' }}
                      >
                        {formatDateBR(ev.event_date)}
                      </span>
                      <span className="rounded-full bg-emerald-50 px-3 py-1 text-[11px] font-bold text-emerald-800">
                        {ev.is_free ? 'Gratuito' : formatMoney(ev.price_cents)}
                      </span>
                    </div>
                  )}

                  <h3 className="text-[17px] font-extrabold text-center leading-snug">{ev.title}</h3>
                  <p className="text-xs text-center opacity-70 leading-relaxed">{ev.description}</p>

                  <div
                    className="rounded-[18px] border px-4 py-1 divide-y text-xs"
                    style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)' }}
                  >
                    <div
                      className="flex items-center justify-between gap-2 py-2.5"
                      style={{ borderColor: 'var(--border)' }}
                    >
                      <span className="inline-flex items-center gap-1.5 opacity-60">
                        <Calendar className="h-3.5 w-3.5" />
                        Data
                      </span>
                      <span className="font-bold">{formatDateBR(ev.event_date)}</span>
                    </div>
                    <div
                      className="flex items-center justify-between gap-2 py-2.5"
                      style={{ borderColor: 'var(--border)' }}
                    >
                      <span className="inline-flex items-center gap-1.5 opacity-60">
                        <Clock className="h-3.5 w-3.5" />
                        Horário
                      </span>
                      <span className="font-bold">
                        {ev.start_time}–{ev.end_time}
                      </span>
                    </div>
                    <div
                      className="flex items-center justify-between gap-2 py-2.5"
                      style={{ borderColor: 'var(--border)' }}
                    >
                      <span className="inline-flex items-center gap-1.5 opacity-60">
                        <MapPin className="h-3.5 w-3.5" />
                        Local
                      </span>
                      <span className="font-semibold text-right truncate max-w-[200px]">
                        {ev.location || clinic.address}
                      </span>
                    </div>
                    <div
                      className="flex items-center justify-between gap-2 py-2.5"
                      style={{ borderColor: 'var(--border)' }}
                    >
                      <span className="inline-flex items-center gap-1.5 opacity-60">
                        <Users className="h-3.5 w-3.5" />
                        Vagas
                      </span>
                      <span className="font-bold">
                        {ev.registered_count}/{ev.spots_total} inscritos
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 pt-0.5">
                    {isAdmin ? (
                      <>
                        <button
                          type="button"
                          onClick={() => startEdit(ev)}
                          className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-2xl border bg-white py-2.5 text-xs font-bold"
                          style={{ borderColor: 'var(--border)' }}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          Editar
                        </button>
                        <button
                          type="button"
                          disabled={busyId === ev.id}
                          onClick={() => handleDelete(ev.id)}
                          className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-2xl border border-rose-200 bg-rose-50 py-2.5 text-xs font-bold text-rose-700"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Excluir
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          disabled={full || busyId === ev.id}
                          onClick={() => handleToggleReg(ev)}
                          className={`flex-1 inline-flex items-center justify-center gap-1.5 rounded-2xl py-3 text-xs font-extrabold ${
                            ev.user_registered ? 'brand-btn-dark' : 'brand-btn'
                          }`}
                        >
                          {ev.user_registered && <Check className="h-3.5 w-3.5" />}
                          {full
                            ? 'Vagas esgotadas'
                            : ev.user_registered
                              ? 'Vaga garantida (Cancelar)'
                              : 'Garantir minha vaga'}
                        </button>
                        {ev.user_registered && (
                          <a
                            href={waLink}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center justify-center rounded-2xl bg-[#25D366] p-3 text-white shadow"
                            title="Confirmar presença no WhatsApp"
                          >
                            <ExternalLink className="h-4 w-4" />
                          </a>
                        )}
                      </>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
