import { useEffect, useState } from 'react';
import {
  Bot,
  CheckCheck,
  ExternalLink,
  QrCode,
  Radio,
  RefreshCw,
  Smartphone,
  Square,
  Store,
  Volume2,
} from 'lucide-react';
import { backend } from '../../infrastructure/backend';
import { speakGestVez, stopGestVezVoice } from '../../infrastructure/voiceService';
import type { User, WhatsAppAgentStatus, WhatsAppMessage } from '../../domain/types';

interface WhatsAppAgentPanelProps {
  user: User;
  onOpenAdminQr: () => void;
}

export function WhatsAppAgentPanel({ user, onOpenAdminQr }: WhatsAppAgentPanelProps) {
  const [phoneTab, setPhoneTab] = useState<'client' | 'provider'>('client');
  const [messages, setMessages] = useState<WhatsAppMessage[]>([]);
  const [agentStatus, setAgentStatus] = useState<WhatsAppAgentStatus | null>(null);
  const [speakingId, setSpeakingId] = useState<number | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const isStaffOrAdmin = user.role === 'admin' || user.role === 'staff';

  const loadData = async () => {
    setRefreshing(true);
    try {
      const [msgs, status] = await Promise.all([
        backend.getWhatsAppMessages(user, isStaffOrAdmin ? phoneTab : undefined),
        backend.getWhatsAppAgentStatus(),
      ]);
      setMessages(msgs);
      setAgentStatus(status);
    } catch {
      // ignore
    } finally {
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadData();
    const timer = setInterval(() => {
      backend
        .getWhatsAppMessages(user, isStaffOrAdmin ? phoneTab : undefined)
        .then(setMessages)
        .catch(() => undefined);
    }, 8000);
    return () => {
      clearInterval(timer);
      stopGestVezVoice();
    };
  }, [phoneTab, user.id]);

  const handlePlayVoice = (msg: WhatsAppMessage) => {
    if (speakingId === msg.id) {
      stopGestVezVoice();
      setSpeakingId(null);
      return;
    }
    speakGestVez(msg.body, {
      onStart: () => setSpeakingId(msg.id),
      onEnd: () => setSpeakingId(null),
      onError: () => setSpeakingId(null),
    });
  };

  const kindLabel = (kind: string) => {
    const map: Record<string, string> = {
      booking_client: 'Agenda Cliente',
      booking_provider: 'Aviso Prestador',
      confirmation_reply: 'Mensagem Cliente',
      confirmation_ack: 'Confirmado',
      reminder_2h: 'Lembrete 2h antes',
      abandoned_day_1: 'IA Dia 1/3',
      abandoned_day_2: 'IA Dia 2/3',
      abandoned_day_3: 'IA Dia 3/3',
      ai_chat: 'Assistente IA',
    };
    return map[kind] || kind;
  };

  const deliveryBadge = (msg: WhatsAppMessage) => {
    if (msg.direction === 'inbound') return 'Recebido no WhatsApp';
    if (msg.delivery_status === 'sent') return msg.sent_as_audio ? 'Texto + Áudio PTT' : 'Enviado via WPPConnect';
    if (msg.delivery_status === 'failed') return 'Falha no envio';
    return 'Na fila WPPConnect';
  };

  const connectedDigits = (agentStatus?.connected_phone || '').replace(/\D/g, '');
  const waLink = connectedDigits
    ? `https://wa.me/${connectedDigits}?text=${encodeURIComponent('CONFIRMAR')}`
    : null;

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h1 className="text-lg font-extrabold">WhatsApp WPPConnect & Voz</h1>
          <p className="text-[11px] opacity-70 mt-0.5">
            Envio real via WPPConnect com resposta em áudio (voz GestVez PT-BR).
          </p>
        </div>
        <button
          type="button"
          onClick={loadData}
          className="rounded-xl border p-2 hover:bg-slate-50 shrink-0"
          style={{ borderColor: 'var(--border)' }}
          title="Atualizar mensagens"
        >
          <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {/* Status real da conexão WPPConnect */}
      <div
        className="brand-card p-3.5 flex items-center justify-between gap-3"
        style={
          agentStatus?.status === 'connected'
            ? { borderColor: '#10b981', backgroundColor: '#ecfdf5' }
            : undefined
        }
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <Radio
            className={`h-4 w-4 shrink-0 ${
              agentStatus?.status === 'connected'
                ? 'text-emerald-600'
                : agentStatus?.status === 'qr_ready'
                  ? 'text-amber-600 animate-pulse'
                  : 'text-slate-400'
            }`}
          />
          <div className="min-w-0">
            <p className="text-xs font-extrabold truncate">
              {agentStatus?.status === 'connected'
                ? `WPPConnect Conectado (${agentStatus.connected_phone || 'Ativo'})`
                : agentStatus?.status === 'qr_ready'
                  ? 'QR Code aguardando leitura'
                  : agentStatus?.status === 'starting'
                    ? 'Iniciando WPPConnect...'
                    : 'Agente WPPConnect desconectado'}
            </p>
            <p className="text-[10px] opacity-75">
              {agentStatus?.voice_enabled
                ? 'Resposta automática em áudio (Voz GestVez) ativa'
                : 'Resposta somente em texto'}
            </p>
          </div>
        </div>

        {user.role === 'admin' ? (
          <button
            type="button"
            onClick={onOpenAdminQr}
            className="brand-btn shrink-0 inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-[11px] font-bold"
          >
            <QrCode className="h-3.5 w-3.5" />
            {agentStatus?.status === 'connected' ? 'Gerenciar' : 'Conectar QR'}
          </button>
        ) : (
          waLink && (
            <a
              href={waLink}
              target="_blank"
              rel="noopener noreferrer"
              className="brand-btn shrink-0 inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-[11px] font-bold"
            >
              Confirmar
              <ExternalLink className="h-3 w-3" />
            </a>
          )
        )}
      </div>

      {isStaffOrAdmin && (
        <div className="grid grid-cols-2 rounded-2xl bg-black/5 p-1">
          <button
            type="button"
            onClick={() => setPhoneTab('client')}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl px-2.5 py-2 text-[11px] font-bold transition"
            style={
              phoneTab === 'client' ? { backgroundColor: 'var(--surface)', color: 'var(--text)' } : { color: '#64748b' }
            }
          >
            <Smartphone className="h-3.5 w-3.5 text-emerald-600" />
            Celular Cliente
          </button>
          <button
            type="button"
            onClick={() => setPhoneTab('provider')}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl px-2.5 py-2 text-[11px] font-bold transition"
            style={
              phoneTab === 'provider'
                ? { backgroundColor: 'var(--surface)', color: 'var(--text)' }
                : { color: '#64748b' }
            }
          >
            <Store className="h-3.5 w-3.5 text-indigo-600" />
            Celular Prestador
          </button>
        </div>
      )}

      {/* Histórico real das mensagens + Player de Áudio GestVez */}
      <div className="flex flex-col rounded-3xl border border-slate-200 bg-[#efeae2] overflow-hidden shadow-sm min-h-[380px] max-h-[520px]">
        <div className="flex items-center justify-between bg-[#075e54] px-4 py-3 text-white">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-emerald-500 font-bold">
              <Bot className="h-5 w-5 text-white" />
            </div>
            <div>
              <p className="text-xs font-bold">
                {phoneTab === 'provider' ? 'Celular do Prestador' : 'Agente WPPConnect • Studio Beleza'}
              </p>
              <p className="text-[10px] text-emerald-100">
                {agentStatus?.status === 'connected' ? 'Online • Áudio Voz GestVez ativo' : 'Fila conectada ao WPPConnect'}
              </p>
            </div>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-3.5 space-y-3">
          {messages.length === 0 ? (
            <div className="mx-auto max-w-xs rounded-2xl bg-white/95 p-4 text-center text-xs text-slate-600 shadow-sm">
              Nenhuma mensagem enviada ou recebida ainda.
            </div>
          ) : (
            messages.map((msg) => {
              const isInbound = msg.direction === 'inbound';
              const isPlaying = speakingId === msg.id;
              return (
                <div key={msg.id} className={`flex flex-col ${isInbound ? 'items-end' : 'items-start'}`}>
                  <div
                    className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-xs shadow-sm whitespace-pre-line ${
                      isInbound ? 'bg-[#d9fdd3] text-slate-900 rounded-tr-none' : 'bg-white text-slate-900 rounded-tl-none'
                    }`}
                  >
                    <div className="mb-1 flex items-center justify-between gap-2 text-[10px] font-bold text-emerald-700">
                      <span>{kindLabel(msg.kind)}</span>
                      <span className="text-[9px] text-slate-400">{deliveryBadge(msg)}</span>
                    </div>

                    <p className="leading-relaxed">{msg.body}</p>

                    {/* Áudio MP3 enviado via WPPConnect OU leitura imediata com Voz GestVez */}
                    {msg.audio_url && (
                      <audio controls src={msg.audio_url} className="mt-2 h-8 w-full max-w-[230px]" />
                    )}

                    <div className="mt-2 flex items-center justify-between gap-2 border-t border-black/5 pt-1.5">
                      <button
                        type="button"
                        onClick={() => handlePlayVoice(msg)}
                        className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-[10px] font-bold text-slate-700 hover:bg-slate-200"
                      >
                        {isPlaying ? (
                          <>
                            <Square className="h-2.5 w-2.5 fill-current text-rose-600" />
                            Parar voz
                          </>
                        ) : (
                          <>
                            <Volume2 className="h-3 w-3 text-emerald-700" />
                            Ouvir (Voz GestVez)
                          </>
                        )}
                      </button>

                      <div className="flex items-center gap-1 text-[10px] text-slate-400">
                        <span>
                          {new Date(msg.created_at).toLocaleTimeString('pt-BR', {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                        <CheckCheck className="h-3 w-3 text-sky-500" />
                      </div>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {waLink && (
        <a
          href={waLink}
          target="_blank"
          rel="noopener noreferrer"
          className="brand-btn flex w-full items-center justify-center gap-2 rounded-2xl py-3 text-xs font-extrabold"
        >
          Abrir WhatsApp real para confirmar comparecimento
          <ExternalLink className="h-3.5 w-3.5" />
        </a>
      )}
    </div>
  );
}
