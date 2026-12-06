import { useState } from 'react';
import { CalendarCheck2, Camera, CheckCircle2, Sparkles, Wallet } from 'lucide-react';
import { backend } from '../../infrastructure/backend';
import type { User } from '../../domain/types';

interface StaffTutorialModalProps {
  user: User;
  clinicName: string;
  onCompleted: (updated: User) => void;
}

export function StaffTutorialModal({ user, clinicName, onCompleted }: StaffTutorialModalProps) {
  const [saving, setSaving] = useState(false);

  const handleConfirm = async () => {
    setSaving(true);
    try {
      localStorage.setItem(`gendlez_staff_tutorial_seen_${user.id}`, '1');
      const updated = await backend
        .updateUserProfile(user.id, { staff_tutorial_seen: true })
        .catch(() => ({ ...user, staff_tutorial_seen: true }));
      onCompleted({ ...updated, staff_tutorial_seen: true });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm">
      <div
        className="w-full max-w-[400px] rounded-[28px] border p-5 shadow-2xl space-y-4"
        style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--text)' }}
      >
        <div className="text-center space-y-1.5">
          <div
            className="mx-auto h-12 w-12 rounded-2xl flex items-center justify-center text-white shadow-md"
            style={{ backgroundColor: 'var(--brand-dark)' }}
          >
            <Sparkles className="h-6 w-6" />
          </div>
          <h2 className="text-lg font-extrabold">Bem-vindo(a) à equipe, {user.name.split(' ')[0]}!</h2>
          <p className="text-xs opacity-75">
            Você agora faz parte dos profissionais de <strong>{clinicName || 'nosso estabelecimento'}</strong>. Veja como usar seu painel:
          </p>
        </div>

        <div className="space-y-2.5 text-xs">
          <div className="flex items-start gap-3 rounded-2xl border p-3" style={{ borderColor: 'var(--border)' }}>
            <CalendarCheck2 className="h-5 w-5 shrink-0 mt-0.5" style={{ color: 'var(--brand-accent)' }} />
            <div>
              <p className="font-extrabold">Sua Agenda Exclusiva</p>
              <p className="text-[11px] opacity-70">
                Você visualiza apenas os horários agendados diretamente para você.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3 rounded-2xl border p-3" style={{ borderColor: 'var(--border)' }}>
            <Camera className="h-5 w-5 shrink-0 mt-0.5" style={{ color: 'var(--brand-accent)' }} />
            <div>
              <p className="font-extrabold">Atendimento e Fotos</p>
              <p className="text-[11px] opacity-70">
                Ao iniciar um atendimento, registre as fotos de Antes e Depois para finalizar a sessão.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3 rounded-2xl border p-3" style={{ borderColor: 'var(--border)' }}>
            <Wallet className="h-5 w-5 shrink-0 mt-0.5" style={{ color: 'var(--brand-accent)' }} />
            <div>
              <p className="font-extrabold">Seu Financeiro</p>
              <p className="text-[11px] opacity-70">
                Acompanhe pagamentos e recebimentos referentes exclusivamente aos seus atendimentos.
              </p>
            </div>
          </div>
        </div>

        <button
          type="button"
          disabled={saving}
          onClick={handleConfirm}
          className="brand-btn w-full inline-flex items-center justify-center gap-2 rounded-2xl py-3 text-xs font-extrabold"
        >
          <CheckCircle2 className="h-4 w-4" />
          {saving ? 'Preparando painel...' : 'Entendi, acessar meu painel'}
        </button>
      </div>
    </div>
  );
}
