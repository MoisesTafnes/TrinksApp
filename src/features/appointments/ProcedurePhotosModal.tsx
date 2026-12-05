import { useState } from 'react';
import { Camera, CheckCircle2, Lock, Trash2, Upload, X } from 'lucide-react';
import { backend } from '../../infrastructure/backend';
import type { Appointment, AppointmentPhoto, User } from '../../domain/types';

interface ProcedurePhotosModalProps {
  user: User;
  appointment: Appointment;
  onClose: () => void;
  onUpdated: (updated: Appointment) => Promise<void>;
}

export function ProcedurePhotosModal({
  user,
  appointment,
  onClose,
  onUpdated,
}: ProcedurePhotosModalProps) {
  const [appt, setAppt] = useState<Appointment>(appointment);
  const [uploadingKey, setUploadingKey] = useState<string | null>(null);
  const [completing, setCompleting] = useState(false);
  const [socialConsent, setSocialConsent] = useState(false);
  const [error, setError] = useState('');

  const beforePhotos = appt.photos.filter((p) => p.phase === 'before');
  const afterPhotos = appt.photos.filter((p) => p.phase === 'after');
  const beforeDone = beforePhotos.length === 3;
  const allDone = beforePhotos.length === 3 && afterPhotos.length === 3;

  const getPhoto = (phase: 'before' | 'after', slotIndex: 1 | 2 | 3): AppointmentPhoto | undefined =>
    appt.photos.find((p) => p.phase === phase && p.slot_index === slotIndex);

  const handleUpload = async (phase: 'before' | 'after', slotIndex: 1 | 2 | 3, file: File | undefined) => {
    if (!file) return;
    const key = `${phase}-${slotIndex}`;
    setUploadingKey(key);
    setError('');
    try {
      const updated = await backend.uploadProcedurePhoto(user, appt.id, phase, slotIndex, file);
      setAppt(updated);
      await onUpdated(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao enviar foto.');
    } finally {
      setUploadingKey(null);
    }
  };

  const handleDelete = async (photoId: number) => {
    setError('');
    try {
      const updated = await backend.deleteProcedurePhoto(user, appt.id, photoId);
      setAppt(updated);
      await onUpdated(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao remover foto.');
    }
  };

  const handleCompleteProcedure = async () => {
    setCompleting(true);
    setError('');
    try {
      const updated = await backend.completeProcedure(user, appt.id);
      setAppt(updated);
      await onUpdated(updated);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível concluir o procedimento.');
    } finally {
      setCompleting(false);
    }
  };

  const renderPhaseSlots = (phase: 'before' | 'after', locked: boolean) => {
    const slots: Array<1 | 2 | 3> = [1, 2, 3];
    return (
      <div className="grid grid-cols-3 gap-3">
        {slots.map((slotIndex) => {
          const existing = getPhoto(phase, slotIndex);
          const key = `${phase}-${slotIndex}`;
          const isUploading = uploadingKey === key;

          return (
            <div
              key={key}
              className={`relative aspect-square rounded-2xl border-2 border-dashed overflow-hidden flex flex-col items-center justify-center transition ${
                locked
                  ? 'border-slate-200 bg-slate-100 opacity-60'
                  : existing
                    ? 'border-emerald-500 bg-slate-900'
                    : 'border-slate-300 bg-slate-50 hover:border-emerald-500'
              }`}
            >
              {existing ? (
                <>
                  <img
                    src={existing.file_url}
                    alt={`${phase} ${slotIndex}`}
                    className="h-full w-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => handleDelete(existing.id)}
                    className="absolute right-1.5 top-1.5 rounded-full bg-slate-950/75 p-1.5 text-white hover:bg-rose-600"
                    title="Remover foto"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                  <span className="absolute bottom-1.5 left-1.5 rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-bold text-white">
                    Foto {slotIndex}
                  </span>
                </>
              ) : (
                <label
                  className={`flex h-full w-full flex-col items-center justify-center p-2 text-center ${
                    locked ? 'cursor-not-allowed' : 'cursor-pointer'
                  }`}
                >
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    disabled={locked || isUploading}
                    className="hidden"
                    onChange={(e) => handleUpload(phase, slotIndex, e.target.files?.[0])}
                  />
                  {locked ? (
                    <Lock className="h-5 w-5 text-slate-400 mb-1" />
                  ) : isUploading ? (
                    <Upload className="h-5 w-5 text-emerald-600 animate-bounce mb-1" />
                  ) : (
                    <Camera className="h-5 w-5 text-slate-500 mb-1" />
                  )}
                  <span className="text-[11px] font-bold text-slate-600">
                    {isUploading ? 'Enviando...' : `Foto ${slotIndex}`}
                  </span>
                </label>
              )}
            </div>
          );
        })}
      </div>
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm">
      <div className="w-full max-w-xl max-h-[92vh] overflow-y-auto rounded-3xl bg-white p-6 text-slate-900 shadow-2xl">
        <div className="flex items-start justify-between border-b border-slate-100 pb-4">
          <div>
            <span className="inline-flex items-center gap-1 rounded-full bg-slate-900 px-2.5 py-0.5 text-[10px] font-bold text-white">
              Protocolo Fotográfico Obrigatório
            </span>
            <h3 className="mt-1.5 text-base font-extrabold text-slate-900">{appt.service_name}</h3>
            <p className="text-xs text-slate-500">
              Cliente: <strong>{appt.client_name}</strong> • {appt.date} ({appt.start_time} às {appt.end_time})
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-5 space-y-6">
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <div>
                <h4 className="text-sm font-extrabold text-slate-900">1. Antes do Procedimento</h4>
                <p className="text-[11px] text-slate-500">Envie 3 fotos obrigatórias antes de iniciar</p>
              </div>
              <span
                className={`rounded-full px-2.5 py-1 text-xs font-extrabold ${
                  beforeDone ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                }`}
              >
                {beforePhotos.length}/3 fotos
              </span>
            </div>
            {renderPhaseSlots('before', false)}
          </div>

          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <div>
                <h4 className="text-sm font-extrabold text-slate-900">2. Depois do Procedimento</h4>
                <p className="text-[11px] text-slate-500">
                  {beforeDone
                    ? 'Envie 3 fotos do resultado final para concluir'
                    : 'Complete as 3 fotos do ANTES para liberar as fotos do DEPOIS'}
                </p>
              </div>
              <span
                className={`rounded-full px-2.5 py-1 text-xs font-extrabold ${
                  afterPhotos.length === 3 ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-700'
                }`}
              >
                {afterPhotos.length}/3 fotos
              </span>
            </div>
            {renderPhaseSlots('after', !beforeDone)}
          </div>
        </div>

        {error && (
          <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
            {error}
          </div>
        )}

        <label className="mt-4 flex items-start gap-2.5 rounded-2xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700 cursor-pointer">
          <input
            type="checkbox"
            checked={socialConsent}
            onChange={(e) => {
              const checked = e.target.checked;
              setSocialConsent(checked);
              if (checked) {
                backend
                  .logAction(user, {
                    action: 'consent.image_social',
                    entity_type: 'appointment',
                    entity_id: appt.id,
                    summary: `Consentimento expresso de uso de imagem em redes sociais registrado para ${appt.client_name} (Agendamento #${appt.id})`,
                  })
                  .catch(() => undefined);
              }
            }}
            className="mt-0.5 h-4 w-4 rounded accent-[#2E1428]"
          />
          <span>
            <strong>Consentimento de Uso de Imagem (LGPD):</strong> Cliente autorizou expressamente a divulgação das
            fotos de antes/depois nas redes sociais do estabelecimento.
          </span>
        </label>

        <div className="mt-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-t border-slate-100 pt-4">
          <div className="text-xs font-semibold text-slate-600">
            Total enviado: <strong>{beforePhotos.length + afterPhotos.length}/6</strong> fotos obrigatórias
          </div>

          {appt.status === 'completed' ? (
            <div className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-100 px-4 py-2.5 text-xs font-extrabold text-emerald-800">
              <CheckCircle2 className="h-4 w-4" />
              Procedimento Concluído
            </div>
          ) : (
            <button
              type="button"
              disabled={!allDone || completing}
              onClick={handleCompleteProcedure}
              className="inline-flex items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-5 py-3 text-xs font-extrabold text-white shadow hover:bg-emerald-700 disabled:opacity-45 disabled:cursor-not-allowed"
            >
              <CheckCircle2 className="h-4 w-4" />
              {completing ? 'Finalizando...' : 'Finalizar Procedimento (6/6 fotos)'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
