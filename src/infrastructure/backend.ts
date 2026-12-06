import {
  CANCEL_MIN_HOURS,
  RESCHEDULE_WINDOW_HOURS,
  calcDepositCents,
  formatMoney,
  getEffectiveCreditStatus,
  hoursUntilAppointment,
  type AbandonedSession,
  type Appointment,
  type AppointmentPhoto,
  type AsaasInvoice,
  type AsaasInvoiceStatus,
  type AuditLog,
  type Category,
  type ClinicSettings,
  type InventoryItem,
  type Product,
  type ProductOrder,
  type Service,
  type StaffMember,
  type StudioEvent,
  type TimeSlot,
  type User,
  type UserRole,
  type WhatsAppAgentStatus,
  type WhatsAppMessage,
} from '../domain/types';
import { isSupabaseConfigured, supabase } from './supabaseClient';
import { DEFAULT_THEME_PALETTE } from './themeEngine';

const LOCAL_DB_KEY = 'wall_studio_local_db_v3';
const LOCAL_USER_KEY = 'wall_studio_local_user_id';
const WPP_USER_KEY = 'gendlez_whatsapp_user_v1';

interface LocalStore {
  clinic: ClinicSettings;
  profiles: User[];
  categories: Category[];
  services: Array<{
    id: number;
    category_id: number;
    name: string;
    description: string;
    price_cents: number;
    duration_minutes: number;
    requires_payment: boolean;
    is_evaluation: boolean;
    active: boolean;
    photos: string[];
    staff_ids: string[];
  }>;
  appointments: Array<{
    id: number;
    client_id: string;
    service_id: number;
    staff_id: string;
    date: string;
    start_time: string;
    end_time: string;
    type: 'paid' | 'evaluation';
    execution_mode: 'scheduled' | 'on_the_spot';
    status: 'pending_confirmation' | 'confirmed' | 'in_progress' | 'completed' | 'cancelled';
    payment_status: 'paid' | 'unpaid' | 'not_required' | 'deposit_paid';
    payment_method: 'pix' | 'card' | null;
    amount_cents: number;
    deposit_cents?: number;
    cancelled_at?: string | null;
    reschedule_deadline?: string | null;
    credit_status?: 'none' | 'available' | 'used' | 'expired';
    rescheduled_from_id?: number | null;
    confirmed_via_whatsapp: boolean;
    confirmed_at: string | null;
    reminder_2h_sent: boolean;
    parent_appointment_id: number | null;
    evaluation_outcome: 'rescheduled' | 'on_the_spot' | null;
    notes: string;
    created_at: string;
  }>;
  photos: AppointmentPhoto[];
  abandoned_sessions: Array<{
    id: number;
    client_id: string;
    visited_at: string;
    last_viewed_service_id: number | null;
    status: 'active' | 'converted' | 'completed';
    day_1_sent_at: string | null;
    day_2_sent_at: string | null;
    day_3_sent_at: string | null;
  }>;
  whatsapp_messages: WhatsAppMessage[];
  whatsapp_agent: WhatsAppAgentStatus;
  events: Array<Omit<StudioEvent, 'registered_count' | 'user_registered'>>;
  event_registrations: Array<{ id: number; event_id: number; user_id: string; created_at: string }>;
  products: Product[];
  product_orders: Array<
    Omit<ProductOrder, 'product_name' | 'product_photo' | 'client_name' | 'client_phone'>
  >;
  audit_logs: AuditLog[];
  nextId: number;
}

function createInitialLocalStore(): LocalStore {
  const now = new Date().toISOString();

  return {
    nextId: 100,
    clinic: {
      id: 1,
      name: 'Gendlez',
      address: 'Av. Paulista, 1578 - Bela Vista, São Paulo - SP, 01310-200',
      google_maps_url:
        'https://www.google.com/maps/search/?api=1&query=Av.+Paulista,+1578+-+Bela+Vista,+Sao+Paulo+-+SP',
      provider_whatsapp: '+55 81 99673-3246',
      provider_name: 'Walkiane Buàrque',
      open_hour: '08:00',
      close_hour: '19:00',
      theme_palette: DEFAULT_THEME_PALETTE,
      logo_url: null,
    },
    profiles: [
      {
        id: 'super-admin-1',
        email: 'moises.tafnes@gmail.com',
        name: 'Moisés Tafnes (Super Admin)',
        avatar_url: 'https://api.dicebear.com/9.x/initials/svg?seed=Moises+Tafnes&backgroundColor=9A723A',
        phone: '+55 81 99673-3246',
        role: 'super_admin',
        specialty: 'Gestor da Plataforma',
        space_slug: 'super-admin',
        created_at: now,
      },
      {
        id: 'admin-1',
        email: 'admin@studiobeleza.com.br',
        name: 'Fornecedor Studio',
        avatar_url: 'https://api.dicebear.com/9.x/initials/svg?seed=Fornecedor+Studio&backgroundColor=0f172a',
        phone: '+55 81 99673-3246',
        role: 'admin',
        specialty: 'Proprietária / Especialista',
        space_slug: 'admin-studio-beleza',
        created_at: now,
      },
      {
        id: 'client-1',
        email: 'cliente.teste@gmail.com',
        name: 'Cliente Teste',
        avatar_url: 'https://api.dicebear.com/9.x/initials/svg?seed=Cliente+Teste&backgroundColor=0284c7',
        phone: '',
        role: 'client',
        specialty: '',
        space_slug: 'espaco-cliente-teste',
        created_at: now,
      },
    ],
    categories: [
      {
        id: 1,
        name: 'Avaliação',
        description: 'Consulta presencial gratuita para diagnóstico personalizado',
        color: '#0284c7',
        sort_order: 1,
      },
      {
        id: 2,
        name: 'Estética Facial',
        description: 'Protocolos de limpeza, renovação e luminosidade facial',
        color: '#059669',
        sort_order: 2,
      },
      {
        id: 3,
        name: 'Estética Corporal',
        description: 'Tratamentos modeladores, drenagem e bem-estar',
        color: '#d97706',
        sort_order: 3,
      },
      {
        id: 4,
        name: 'Harmonização',
        description: 'Procedimentos avançados de contorno e equilíbrio facial',
        color: '#7c3aed',
        sort_order: 4,
      },
    ],
    services: [],
    appointments: [],
    photos: [],
    abandoned_sessions: [],
    whatsapp_messages: [],
    whatsapp_agent: {
      id: 1,
      status: 'disconnected',
      qr_code_base64: null,
      qr_updated_at: null,
      connected_phone: '',
      connected_name: '',
      connected_at: null,
      voice_enabled: true,
      voice_name: 'pt-BR-FranciscaNeural',
      agent_url: '/wpp-api',
      requested_action: 'none',
      last_error: '',
      updated_at: now,
    },
    events: [],
    event_registrations: [],
    products: [],
    product_orders: [],
    audit_logs: [],
  };
}

async function fetchLiveWppStatus(agentUrl?: string, providerId?: string): Promise<Partial<WhatsAppAgentStatus> | null> {
  const candidates = Array.from(
    new Set([agentUrl?.trim(), '/wpp-api'].filter((v): v is string => Boolean(v)))
  );
  const suffix = providerId ? `/sessions/${encodeURIComponent(providerId)}/status` : '/status';

  for (const base of candidates) {
    const clean = base.replace(/\/$/, '');
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 3500);
      const res = await fetch(`${clean}${suffix}`, { signal: controller.signal });
      clearTimeout(timeout);
      const ctype = res.headers.get('content-type') || '';
      if (res.ok && ctype.includes('application/json')) {
        return (await res.json()) as Partial<WhatsAppAgentStatus>;
      }
    } catch {
      // try next candidate
    }
  }
  return null;
}

async function callLiveWppEndpoint(
  path: string,
  method: 'POST' | 'GET',
  body?: object,
  agentUrl?: string,
  providerId?: string
): Promise<Partial<WhatsAppAgentStatus> | null> {
  const candidates = Array.from(
    new Set([agentUrl?.trim(), '/wpp-api'].filter((v): v is string => Boolean(v)))
  );
  const resolvedPath = providerId ? `/sessions/${encodeURIComponent(providerId)}${path}` : path;
  for (const base of candidates) {
    const clean = base.replace(/\/$/, '');
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 4500);
      const res = await fetch(`${clean}${resolvedPath}`, {
        method,
        headers: body ? { 'Content-Type': 'application/json' } : undefined,
        body: body ? JSON.stringify(body) : undefined,
        signal: controller.signal,
      });
      clearTimeout(timeout);
      const ctype = res.headers.get('content-type') || '';
      if (res.ok && ctype.includes('application/json')) {
        return (await res.json()) as Partial<WhatsAppAgentStatus>;
      }
    } catch {
      // try next candidate
    }
  }
  return null;
}

function getLocalStore(): LocalStore {
  const raw = localStorage.getItem(LOCAL_DB_KEY);
  if (!raw) {
    const initial = createInitialLocalStore();
    localStorage.setItem(LOCAL_DB_KEY, JSON.stringify(initial));
    return initial;
  }
  return JSON.parse(raw) as LocalStore;
}

function saveLocalStore(store: LocalStore): void {
  localStorage.setItem(LOCAL_DB_KEY, JSON.stringify(store));
}

function timeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

function minutesToTime(total: number): string {
  const h = Math.floor(total / 60);
  const m = total % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function makeSlug(name: string, email: string): string {
  const base = (name || email.split('@')[0] || 'espaco')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 22);
  return `${base || 'espaco'}-${Math.random().toString(36).slice(2, 6)}`;
}

function buildBookingMessages(params: {
  clinic: ClinicSettings;
  client: { id: string; name: string; phone: string };
  staff: { name: string };
  service: { name: string; category_name: string };
  appointment: {
    id: number;
    date: string;
    start_time: string;
    end_time: string;
    type: 'paid' | 'evaluation';
    payment_status: string;
    amount_cents: number;
    deposit_cents?: number;
  };
}) {
  const { clinic, client, staff, service, appointment } = params;
  const firstName = client.name.split(' ')[0];
  const deposit = appointment.deposit_cents || 0;
  const remaining = Math.max(0, appointment.amount_cents - deposit);
  const paymentLine =
    appointment.payment_status === 'paid'
      ? `Pago (${formatMoney(appointment.amount_cents)})`
      : appointment.payment_status === 'deposit_paid'
        ? `Sinal 30% pago (${formatMoney(deposit)}) • Restante no atendimento: ${formatMoney(remaining)}`
        : `A pagar (${formatMoney(appointment.amount_cents)})`;
  const policyLine =
    appointment.payment_status === 'deposit_paid'
      ? `\n\nℹ️ Cancelamento pelo app com no mínimo ${CANCEL_MIN_HOURS}h de antecedência. O sinal vira crédito e você tem ${RESCHEDULE_WINDOW_HOURS}h para remarcar.`
      : '';

  const clientBody =
    appointment.type === 'evaluation'
      ? `Olá ${firstName}! ✨ Recebemos seu agendamento de *${service.name}* (Avaliação Presencial gratuita) na ${clinic.name}.\n\n📅 Data: ${appointment.date}\n⏰ Horário: ${appointment.start_time} às ${appointment.end_time}\n👩‍⚕️ Responsável: ${staff.name}\n📍 Endereço: ${clinic.address}\n🗺️ Google Maps: ${clinic.google_maps_url}\n\nPara confirmar sua presença no sistema, responda *CONFIRMAR*.`
      : `Olá ${firstName}! ✨ Seu agendamento de *${service.name}* na ${clinic.name} foi registrado!\n\n📅 Data: ${appointment.date}\n⏰ Horário: ${appointment.start_time} às ${appointment.end_time}\n👩‍⚕️ Responsável: ${staff.name}\n💳 Pagamento: ${paymentLine}\n📍 Endereço: ${clinic.address}${policyLine}\n\nPara confirmar seu comparecimento, responda *CONFIRMAR*.`;

  const providerBody = `📋 *Novo Agendamento Recebido*\nCliente: ${client.name} (${client.phone || 'Sem WhatsApp'})\nTipo: ${appointment.type === 'evaluation' ? 'Avaliação Presencial (Sem pagamento)' : 'Agendamento com Pagamento Prévio (sinal 30%)'}\nCategoria: ${service.category_name}\nServiço: ${service.name}\nResponsável: ${staff.name}\nData/Hora: ${appointment.date} • ${appointment.start_time} às ${appointment.end_time}\nValor: ${appointment.type === 'evaluation' ? 'Gratuito' : `${formatMoney(appointment.amount_cents)} • ${paymentLine}`}`;

  return { clientBody, providerBody };
}

function isConfirmationText(text: string): boolean {
  const norm = text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
  return /\b(confirmar|confirmo|confirmado|sim|ok|vou sim|estarei la|combinado)\b/.test(norm);
}

export const backend = {
  isSupabaseReady: isSupabaseConfigured,

  // ---------------- AUTH ----------------
  async getCurrentUser(): Promise<User | null> {
    if (isSupabaseConfigured && supabase) {
      const { data: sessionData } = await supabase.auth.getSession();
      const authUser = sessionData.session?.user;
      if (!authUser) {
        try {
          const rawWpp = localStorage.getItem(WPP_USER_KEY);
          if (rawWpp) return JSON.parse(rawWpp) as User;
        } catch {
          // ignore
        }
        return null;
      }

      const { data: profile } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', authUser.id)
        .maybeSingle();

      const email = (authUser.email || '').trim().toLowerCase();
      const isMoisesSuper = email === 'moises.tafnes@gmail.com';

      if (profile) {
        const typed = profile as User;
        if (isMoisesSuper && typed.role !== 'super_admin') {
          await supabase.from('profiles').update({ role: 'super_admin' }).eq('id', typed.id);
          return { ...typed, role: 'super_admin' };
        }
        return typed;
      }

      // Fallback caso o usuário autenticado via Google/Apple ainda não tenha linha em public.profiles
      const meta = (authUser.user_metadata || {}) as Record<string, unknown>;
      const rawName =
        (typeof meta.full_name === 'string' && meta.full_name) ||
        (typeof meta.name === 'string' && meta.name) ||
        (email ? email.split('@')[0] : 'Cliente');
      const displayName = rawName.trim() || 'Cliente';
      const avatarUrl =
        (typeof meta.avatar_url === 'string' && meta.avatar_url) ||
        (typeof meta.picture === 'string' && meta.picture) ||
        `https://api.dicebear.com/9.x/initials/svg?seed=${encodeURIComponent(displayName)}&backgroundColor=B87A56`;

      const fallbackSlug = `${displayName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 24) || 'espaco'}-${authUser.id.replace(/-/g, '').slice(0, 5)}`;

      const fallbackUser: User = {
        id: authUser.id,
        email: email || `${authUser.id}@privaterelay.appleid.com`,
        name: displayName,
        avatar_url: avatarUrl,
        phone: typeof meta.phone === 'string' ? meta.phone : '',
        role: isMoisesSuper ? 'super_admin' : 'client',
        specialty: isMoisesSuper ? 'Super Admin Gendlez' : '',
        space_slug: fallbackSlug,
        created_at: new Date().toISOString(),
      };

      const { data: upserted } = await supabase
        .from('profiles')
        .upsert(fallbackUser, { onConflict: 'id' })
        .select('*')
        .maybeSingle();

      return (upserted as User | null) || fallbackUser;
    }

    const id = localStorage.getItem(LOCAL_USER_KEY);
    if (!id) return null;
    return getLocalStore().profiles.find((p) => p.id === id) || null;
  },

  async listDemoAccounts(): Promise<User[]> {
    if (isSupabaseConfigured) return [];
    return getLocalStore().profiles;
  },

  async signInWithWhatsApp(payload: { name: string; phone: string }): Promise<User> {
    const cleanName = payload.name.trim();
    const digits = payload.phone.replace(/\D/g, '');
    if (cleanName.length < 2) {
      throw new Error('Informe seu nome completo (mínimo 2 letras).');
    }
    if (digits.length < 10) {
      throw new Error('Informe um WhatsApp válido com DDD (ex: 81 99999-9999).');
    }

    const normalizedDigits = digits.startsWith('55') && digits.length >= 12 ? digits : `55${digits}`;
    const formattedPhone = `+${normalizedDigits}`;

    const wppUser: User = {
      id: `wpp-${normalizedDigits}`,
      email: `${normalizedDigits}@whatsapp.gendlez.com.br`,
      name: cleanName,
      avatar_url: `https://api.dicebear.com/9.x/initials/svg?seed=${encodeURIComponent(cleanName)}&backgroundColor=B87A56`,
      phone: formattedPhone,
      role: 'client',
      specialty: '',
      space_slug: `wpp-${normalizedDigits.slice(-6)}`,
      created_at: new Date().toISOString(),
    };

    localStorage.setItem(WPP_USER_KEY, JSON.stringify(wppUser));

    if (!isSupabaseConfigured) {
      const store = getLocalStore();
      const existing = store.profiles.find((p) => p.id === wppUser.id || p.phone === formattedPhone);
      if (!existing) {
        store.profiles.push(wppUser);
        saveLocalStore(store);
      }
      localStorage.setItem(LOCAL_USER_KEY, existing?.id || wppUser.id);
    }

    await this.logAction(wppUser, {
      action: 'auth.login_whatsapp',
      entity_type: 'auth',
      entity_id: wppUser.id,
      summary: `${wppUser.name} entrou via WhatsApp (${formattedPhone})`,
    });

    return wppUser;
  },

  async signInWithGoogle(): Promise<void> {
    if (!isSupabaseConfigured || !supabase) {
      throw new Error('Configure VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY para usar o Google OAuth do Supabase.');
    }
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: window.location.origin,
        queryParams: {
          access_type: 'offline',
          prompt: 'select_account',
        },
      },
    });
    if (error) throw new Error(error.message);
  },

  async signInWithApple(): Promise<void> {
    if (!isSupabaseConfigured || !supabase) {
      throw new Error('Configure VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY para usar o Login com Apple no Supabase.');
    }
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'apple',
      options: {
        redirectTo: window.location.origin,
      },
    });
    if (error) {
      const msg = error.message || '';
      if (/not enabled|unsupported provider/i.test(msg)) {
        throw new Error(
          'Login com Apple ainda não está ativo no Supabase. Ative em Authentication → Providers → Apple no painel do Supabase.'
        );
      }
      throw new Error(msg);
    }
  },

  async signInDemoGoogle(payload: { email: string; name?: string; phone?: string }): Promise<User> {
    const cleanEmail = payload.email.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      throw new Error('Informe um e-mail Google válido.');
    }

    const store = getLocalStore();
    let user = store.profiles.find((p) => p.email.toLowerCase() === cleanEmail);

    if (!user) {
      const displayName = (payload.name || cleanEmail.split('@')[0]).trim();
      const isMoisesSuper = cleanEmail === 'moises.tafnes@gmail.com';
      user = {
        id: `${isMoisesSuper ? 'super-admin' : 'client'}-${Date.now()}`,
        email: cleanEmail,
        name: displayName,
        avatar_url: `https://api.dicebear.com/9.x/initials/svg?seed=${encodeURIComponent(displayName)}&backgroundColor=059669`,
        phone: (payload.phone || '').trim(),
        role: isMoisesSuper ? 'super_admin' : 'client',
        specialty: isMoisesSuper ? 'Gestor da Plataforma' : '',
        space_slug: makeSlug(displayName, cleanEmail),
        created_at: new Date().toISOString(),
      };
      store.profiles.push(user);
    } else if (cleanEmail === 'moises.tafnes@gmail.com' && user.role !== 'super_admin') {
      user.role = 'super_admin';
    } else if (payload.phone && !user.phone) {
      user.phone = payload.phone.trim();
    }

    if (user.role === 'client') {
      const hasActive = store.abandoned_sessions.some(
        (s) => s.client_id === user!.id && s.status === 'active'
      );
      if (!hasActive) {
        store.abandoned_sessions.push({
          id: ++store.nextId,
          client_id: user.id,
          visited_at: new Date().toISOString(),
          last_viewed_service_id: null,
          status: 'active',
          day_1_sent_at: null,
          day_2_sent_at: null,
          day_3_sent_at: null,
        });
      }
    }

    saveLocalStore(store);
    localStorage.setItem(LOCAL_USER_KEY, user.id);
    await this.logAction(user, {
      action: 'auth.login',
      entity_type: 'auth',
      entity_id: user.id,
      summary: `Login realizado por ${user.name} (${user.email})`,
    });
    return user;
  },

  async updateUserProfile(
    userId: string,
    updates: {
      name?: string;
      phone?: string;
      avatar_url?: string;
      provider_id?: string | null;
      staff_tutorial_seen?: boolean;
    }
  ): Promise<User> {
    if (userId.startsWith('sandbox-')) {
      const storageKey = `gendlez_sandbox_profile_${userId}`;
      let base: User | null = null;
      try {
        const raw = localStorage.getItem(storageKey);
        if (raw) base = JSON.parse(raw) as User;
      } catch {
        // ignore
      }
      const updated: User = {
        id: userId,
        email: base?.email || `${userId}@sandbox.gendlez.com.br`,
        name: updates.name ?? base?.name ?? (userId.includes('admin') ? 'Fornecedor Sandbox' : 'Cliente Sandbox'),
        avatar_url: updates.avatar_url ?? base?.avatar_url ?? null,
        phone: updates.phone ?? base?.phone ?? '',
        role: base?.role || (userId.includes('admin') ? 'admin' : 'client'),
        specialty: base?.specialty || '',
        space_slug: base?.space_slug || userId,
        created_at: base?.created_at || new Date().toISOString(),
      };
      localStorage.setItem(storageKey, JSON.stringify(updated));
      return updated;
    }

    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase
        .from('profiles')
        .update(updates)
        .eq('id', userId)
        .select('*')
        .maybeSingle();
      if (error) throw new Error(error.message);

      let saved = data as User | null;
      if (!saved) {
        const current = await this.getCurrentUser().catch(() => null);
        if (!current) {
          throw new Error('Perfil não encontrado ou sem permissão para atualizar.');
        }
        const merged: User = { ...current, ...updates };
        const upsertRes = await supabase
          .from('profiles')
          .upsert(merged, { onConflict: 'id' })
          .select('*')
          .maybeSingle();
        if (upsertRes.error) throw new Error(upsertRes.error.message);
        saved = (upsertRes.data as User | null) || merged;
      }

      await this.logAction(saved, {
        action: updates.avatar_url ? 'profile.avatar_updated' : 'profile.updated',
        entity_type: 'profile',
        entity_id: userId,
        summary: updates.avatar_url
          ? `${saved.name} alterou a foto de perfil`
          : `${saved.name} atualizou os dados do perfil (${Object.keys(updates).join(', ')})`,
      });
      return saved;
    }

    const store = getLocalStore();
    const user = store.profiles.find((p) => p.id === userId);
    if (!user) throw new Error('Usuário não encontrado.');
    if (updates.name !== undefined) user.name = updates.name;
    if (updates.phone !== undefined) user.phone = updates.phone;
    if (updates.avatar_url !== undefined) user.avatar_url = updates.avatar_url;
    saveLocalStore(store);
    await this.logAction(user, {
      action: updates.avatar_url ? 'profile.avatar_updated' : 'profile.updated',
      entity_type: 'profile',
      entity_id: userId,
      summary: updates.avatar_url
        ? `${user.name} alterou a foto de perfil`
        : `${user.name} atualizou os dados do perfil (${Object.keys(updates).join(', ')})`,
    });
    return user;
  },

  async uploadAvatarPhoto(userId: string, file: File): Promise<User> {
    const compressToDataUrl = (f: File): Promise<string> =>
      new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          const img = new Image();
          img.onload = () => {
            const maxDim = 360;
            const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
            const w = Math.max(1, Math.round(img.width * scale));
            const h = Math.max(1, Math.round(img.height * scale));
            const canvas = document.createElement('canvas');
            canvas.width = w;
            canvas.height = h;
            const ctx = canvas.getContext('2d');
            if (!ctx) {
              resolve(String(reader.result));
              return;
            }
            ctx.drawImage(img, 0, 0, w, h);
            resolve(canvas.toDataURL('image/jpeg', 0.85));
          };
          img.onerror = () => resolve(String(reader.result));
          img.src = String(reader.result);
        };
        reader.onerror = () => reject(new Error('Não foi possível ler a imagem.'));
        reader.readAsDataURL(f);
      });

    let avatarUrl: string | null = null;
    if (isSupabaseConfigured && supabase && !userId.startsWith('sandbox-')) {
      try {
        const ext = file.name.split('.').pop()?.toLowerCase() || 'jpg';
        const filePath = `avatars/${userId}-${Date.now()}.${ext}`;
        const { error } = await supabase.storage
          .from('procedure-photos')
          .upload(filePath, file, { upsert: true });
        if (!error) {
          const { data } = supabase.storage.from('procedure-photos').getPublicUrl(filePath);
          avatarUrl = data.publicUrl;
        }
      } catch {
        // fallback para DataURL comprimido abaixo
      }
    }
    if (!avatarUrl) {
      avatarUrl = await compressToDataUrl(file);
    }
    return this.updateUserProfile(userId, { avatar_url: avatarUrl });
  },

  async hasProviderPaymentCredentials(providerId: string): Promise<boolean> {
    if (!providerId) return false;
    if (isSupabaseConfigured && supabase) {
      try {
        const { data, error } = await supabase
          .from('provider_payment_credentials')
          .select('configured')
          .eq('provider_id', providerId)
          .maybeSingle();
        if (!error && data?.configured) return true;
      } catch {
        // fallback local
      }
    }
    return Boolean(localStorage.getItem(`gendlez_provider_keys_${providerId}`));
  },

  async saveProviderPaymentCredentials(
    providerId: string,
    apiKey: string,
    apiSecret: string
  ): Promise<void> {
    const cleanKey = apiKey.trim();
    const cleanSecret = apiSecret.trim();
    if (!cleanKey || !cleanSecret) {
      throw new Error('Informe a Chave de API e a Secret.');
    }

    // Criptografia client-side com Web Crypto (SHA-256 / AES-GCM) para nunca armazenar texto puro localmente
    const enc = new TextEncoder();
    const rawMaterial = await crypto.subtle.digest('SHA-256', enc.encode(`${providerId}:gendlez-vault`));
    const aesKey = await crypto.subtle.importKey('raw', rawMaterial, 'AES-GCM', false, ['encrypt']);
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const cipherBuf = await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv },
      aesKey,
      enc.encode(JSON.stringify({ k: cleanKey, s: cleanSecret }))
    );
    const localBlob = btoa(String.fromCharCode(...iv, ...new Uint8Array(cipherBuf)));
    localStorage.setItem(`gendlez_provider_keys_${providerId}`, localBlob);

    if (isSupabaseConfigured && supabase) {
      try {
        const { error } = await supabase.rpc('save_provider_payment_credentials', {
          p_provider_id: providerId,
          p_api_key: cleanKey,
          p_api_secret: cleanSecret,
        });
        if (!error) return;
      } catch {
        // fallback já salvo criptografado localmente caso migration_v11 ainda não tenha sido rodada
      }
    }
  },

  async signOut(): Promise<void> {
    localStorage.removeItem(WPP_USER_KEY);
    if (isSupabaseConfigured && supabase) {
      await supabase.auth.signOut();
      return;
    }
    localStorage.removeItem(LOCAL_USER_KEY);
  },

  // ---------------- CLINIC & CATALOG ----------------
  async resolveProviderIdBySlugOrId(slugOrId: string): Promise<string | null> {
    const clean = (slugOrId || '').trim();
    if (!clean) return null;
    if (isSupabaseConfigured && supabase) {
      const { data: bySlug } = await supabase
        .from('profiles')
        .select('id, role')
        .eq('space_slug', clean)
        .in('role', ['admin', 'super_admin'])
        .maybeSingle();
      if (bySlug?.id) return bySlug.id;

      const { data: byClinicSlug } = await supabase
        .from('clinic_settings')
        .select('owner_id')
        .eq('slug', clean)
        .maybeSingle();
      if (byClinicSlug?.owner_id) return byClinicSlug.owner_id;

      if (/^[0-9a-f-]{36}$/i.test(clean)) {
        const { data: byId } = await supabase
          .from('profiles')
          .select('id, role')
          .eq('id', clean)
          .in('role', ['admin', 'super_admin'])
          .maybeSingle();
        if (byId?.id) return byId.id;
      }
      return null;
    }
    const found = getLocalStore().profiles.find(
      (p) => (p.role === 'admin' || p.role === 'super_admin') && (p.space_slug === clean || p.id === clean)
    );
    return found?.id || null;
  },

  async getClinic(providerId?: string): Promise<ClinicSettings> {
    const buildBlankClinic = (ownerId: string): ClinicSettings => {
      const cachedRaw = localStorage.getItem(`gendlez_clinic_override_${ownerId}`);
      const cached = cachedRaw ? (JSON.parse(cachedRaw) as Partial<ClinicSettings>) : {};
      return {
        id: 0,
        owner_id: ownerId,
        name: cached.name || '',
        address: cached.address || '',
        google_maps_url: cached.google_maps_url || '',
        latitude: cached.latitude ?? null,
        longitude: cached.longitude ?? null,
        provider_whatsapp: cached.provider_whatsapp || '',
        provider_name: cached.provider_name || '',
        open_hour: cached.open_hour || '08:00',
        close_hour: cached.close_hour || '19:00',
        theme_palette: cached.theme_palette || DEFAULT_THEME_PALETTE,
        logo_url: cached.logo_url ?? null,
        onboarding_completed: cached.onboarding_completed ?? false,
        wpp_session_name: cached.wpp_session_name || `gendlez-${ownerId.slice(0, 8)}`,
      };
    };

    if (isSupabaseConfigured && supabase) {
      if (providerId) {
        const { data: owned, error: ownedErr } = await supabase
          .from('clinic_settings')
          .select('*')
          .eq('owner_id', providerId)
          .maybeSingle();
        if (!ownedErr && owned) {
          return owned as ClinicSettings;
        }
        // Check legacy row id=1 ONLY if owned by this provider or if no owner_id column exists & provider is the first admin
        const { data: legacy } = await supabase.from('clinic_settings').select('*').eq('id', 1).maybeSingle();
        if (legacy && (legacy as any).owner_id === providerId) {
          return legacy as ClinicSettings;
        }
        // Never leak Walkiane's studio to a different provider!
        return buildBlankClinic(providerId);
      }

      const { data, error } = await supabase.from('clinic_settings').select('*').eq('id', 1).single();
      if (error) throw new Error(error.message);
      return data as ClinicSettings;
    }

    if (providerId) {
      const store = getLocalStore();
      if (store.clinic.owner_id === providerId || (!store.clinic.owner_id && providerId === 'admin-1')) {
        return store.clinic;
      }
      return buildBlankClinic(providerId);
    }
    return getLocalStore().clinic;
  },

  async updateClinic(payload: Partial<ClinicSettings>, providerId?: string): Promise<ClinicSettings> {
    if (providerId) {
      const prevRaw = localStorage.getItem(`gendlez_clinic_override_${providerId}`);
      const prev = prevRaw ? (JSON.parse(prevRaw) as Partial<ClinicSettings>) : {};
      localStorage.setItem(
        `gendlez_clinic_override_${providerId}`,
        JSON.stringify({ ...prev, ...payload, owner_id: providerId })
      );
    }

    if (isSupabaseConfigured && supabase) {
      if (providerId) {
        const { data: existing } = await supabase
          .from('clinic_settings')
          .select('id, owner_id')
          .eq('owner_id', providerId)
          .maybeSingle();

        if (existing?.id) {
          const { data, error } = await supabase
            .from('clinic_settings')
            .update(payload)
            .eq('id', existing.id)
            .select('*')
            .maybeSingle();
          if (!error && data) return data as ClinicSettings;
        } else {
          // Try inserting a new row for this provider (requires migration_v11.sql)
          const insertRow = {
            owner_id: providerId,
            name: payload.name || 'Meu Estúdio',
            address: payload.address || '',
            google_maps_url: payload.google_maps_url || '',
            latitude: payload.latitude ?? null,
            longitude: payload.longitude ?? null,
            provider_whatsapp: payload.provider_whatsapp || '',
            provider_name: payload.provider_name || '',
            open_hour: payload.open_hour || '08:00',
            close_hour: payload.close_hour || '19:00',
            theme_palette: payload.theme_palette || DEFAULT_THEME_PALETTE,
            logo_url: payload.logo_url ?? null,
            onboarding_completed: payload.onboarding_completed ?? false,
            wpp_session_name: payload.wpp_session_name || `gendlez-${providerId.slice(0, 8)}`,
          };
          const { data, error } = await supabase
            .from('clinic_settings')
            .insert(insertRow)
            .select('*')
            .maybeSingle();
          if (!error && data) return data as ClinicSettings;
          // If migration_v11 hasn't been run yet, return isolated local cache without touching id=1
          return { id: 0, ...insertRow, ...payload } as ClinicSettings;
        }
      }

      const { data, error } = await supabase
        .from('clinic_settings')
        .update(payload)
        .eq('id', 1)
        .select('*')
        .maybeSingle();
      if (error && 'logo_url' in payload && /logo_url/i.test(error.message)) {
        const { logo_url: _omitted, ...withoutLogo } = payload;
        const retry = await supabase
          .from('clinic_settings')
          .update(withoutLogo)
          .eq('id', 1)
          .select('*')
          .maybeSingle();
        if (retry.error) throw new Error(retry.error.message);
        if (!retry.data) {
          throw new Error('Permissão insuficiente para atualizar o fornecedor. Execute a migration_v11.sql no Supabase.');
        }
        await this.logAction(null, {
          action: 'clinic.updated',
          entity_type: 'clinic',
          entity_id: 1,
          summary: `Configurações do fornecedor atualizadas (${Object.keys(withoutLogo).join(', ')})`,
        });
        return retry.data as ClinicSettings;
      }
      if (error) throw new Error(error.message);
      if (!data) {
        throw new Error('Permissão insuficiente para atualizar o fornecedor. Execute a migration_v11.sql no Supabase.');
      }
      await this.logAction(null, {
        action: 'clinic.updated',
        entity_type: 'clinic',
        entity_id: 1,
        summary: `Configurações do fornecedor atualizadas (${Object.keys(payload).join(', ')})`,
      });
      return data as ClinicSettings;
    }

    if (providerId) {
      return this.getClinic(providerId);
    }

    const store = getLocalStore();
    store.clinic = { ...store.clinic, ...payload };
    saveLocalStore(store);
    await this.logAction(null, {
      action: 'clinic.updated',
      entity_type: 'clinic',
      entity_id: 1,
      summary: `Configurações da empresa atualizadas (${Object.keys(payload).join(', ')})`,
    });
    return store.clinic;
  },

  async getCategories(providerId?: string): Promise<Category[]> {
    if (isSupabaseConfigured && supabase) {
      let query = supabase
        .from('categories')
        .select('*')
        .order('sort_order', { ascending: true })
        .order('id', { ascending: true });
      if (providerId) {
        query = query.eq('provider_id', providerId);
      }
      const { data, error } = await query;
      if (error && providerId && /provider_id/i.test(error.message)) {
        const retry = await supabase
          .from('categories')
          .select('*')
          .order('sort_order', { ascending: true })
          .order('id', { ascending: true });
        if (retry.error) throw new Error(retry.error.message);
        return (retry.data || []) as Category[];
      }
      if (error) throw new Error(error.message);
      return (data || []) as Category[];
    }
    return [...getLocalStore().categories].sort((a, b) => a.sort_order - b.sort_order);
  },

  async createCategory(payload: { name: string; description: string; color: string }, providerId?: string): Promise<Category> {
    if (isSupabaseConfigured && supabase) {
      const insertRow: Record<string, any> = { ...payload, sort_order: 10 };
      if (providerId) insertRow.provider_id = providerId;
      let { data, error } = await supabase
        .from('categories')
        .insert(insertRow)
        .select('*')
        .single();
      if (error && providerId && /provider_id/i.test(error.message)) {
        const retry = await supabase
          .from('categories')
          .insert({ ...payload, sort_order: 10 })
          .select('*')
          .single();
        data = retry.data;
        error = retry.error;
      }
      if (error) throw new Error(error.message);
      return data as Category;
    }
    const store = getLocalStore();
    const cat: Category = { id: ++store.nextId, ...payload, sort_order: 10 };
    store.categories.push(cat);
    saveLocalStore(store);
    return cat;
  },

  async deleteCategory(id: number): Promise<void> {
    if (isSupabaseConfigured && supabase) {
      const { error } = await supabase.from('categories').delete().eq('id', id);
      if (error) throw new Error('Remova os serviços vinculados a esta categoria antes de excluí-la.');
      return;
    }
    const store = getLocalStore();
    if (store.services.some((s) => s.active && s.category_id === id)) {
      throw new Error('Remova os serviços desta categoria antes de excluí-la.');
    }
    store.categories = store.categories.filter((c) => c.id !== id);
    saveLocalStore(store);
  },

  async getStaff(providerId?: string): Promise<StaffMember[]> {
    if (isSupabaseConfigured && supabase) {
      let query = supabase
        .from('profiles')
        .select('id, email, name, specialty, avatar_url, phone, role, provider_id')
        .in('role', ['staff', 'admin', 'super_admin'])
        .order('name', { ascending: true });

      const { data, error } = await query;
      if (error) {
        const fallback = await supabase
          .from('profiles')
          .select('id, email, name, specialty, avatar_url, phone, role')
          .in('role', ['staff', 'admin', 'super_admin'])
          .order('name', { ascending: true });
        if (fallback.error) throw new Error(fallback.error.message);
        const rows = (fallback.data || []) as any[];
        return (providerId ? rows.filter((r) => r.id === providerId) : rows) as StaffMember[];
      }

      let filtered = (data || []) as any[];
      if (providerId) {
        filtered = filtered.filter((r) => r.id === providerId || r.provider_id === providerId);
      }

      // Attach service_ids from service_staff
      const { data: links } = await supabase.from('service_staff').select('service_id, staff_id');
      const linkMap = new Map<string, number[]>();
      for (const row of links || []) {
        const arr = linkMap.get(row.staff_id) || [];
        arr.push(Number(row.service_id));
        linkMap.set(row.staff_id, arr);
      }

      return filtered.map((r) => ({
        ...r,
        service_ids: linkMap.get(r.id) || [],
      })) as StaffMember[];
    }
    return getLocalStore().profiles.filter(
      (p) =>
        (p.role === 'staff' || p.role === 'admin' || p.role === 'super_admin') &&
        (!providerId || p.id === providerId || p.provider_id === providerId)
    );
  },

  async getAllProfiles(): Promise<User[]> {
    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .order('created_at', { ascending: true });
      if (error) throw new Error(error.message);
      return (data || []) as User[];
    }
    return [...getLocalStore().profiles];
  },

  async logAction(
    actor: Pick<User, 'id' | 'name' | 'email' | 'role'> | null | undefined,
    entry: {
      action: string;
      entity_type: string;
      entity_id?: string | number | null;
      summary: string;
      metadata?: Record<string, any>;
    }
  ): Promise<void> {
    try {
      const resolvedActor = actor || (await this.getCurrentUser().catch(() => null));
      const payload = {
        actor_id: resolvedActor?.id || null,
        actor_name: resolvedActor?.name || 'Sistema',
        actor_email: resolvedActor?.email || '',
        actor_role: resolvedActor?.role || 'client',
        action: entry.action,
        entity_type: entry.entity_type,
        entity_id: entry.entity_id !== undefined && entry.entity_id !== null ? String(entry.entity_id) : null,
        summary: entry.summary,
        metadata: entry.metadata || {},
      };

      if (isSupabaseConfigured && supabase) {
        await supabase.from('audit_logs').insert(payload);
        return;
      }

      const store = getLocalStore();
      store.audit_logs = store.audit_logs || [];
      store.audit_logs.unshift({
        id: ++store.nextId,
        ...payload,
        created_at: new Date().toISOString(),
      });
      if (store.audit_logs.length > 500) {
        store.audit_logs = store.audit_logs.slice(0, 500);
      }
      saveLocalStore(store);
    } catch {
      // Nunca interromper o fluxo principal caso a tabela audit_logs ainda não exista
    }
  },

  async getAuditLogs(limit = 200): Promise<AuditLog[]> {
    if (isSupabaseConfigured && supabase) {
      try {
        const { data, error } = await supabase
          .from('audit_logs')
          .select('*')
          .order('id', { ascending: false })
          .limit(limit);
        if (!error && data) {
          return data as AuditLog[];
        }
      } catch {
        // Fallback local se migration_v9.sql ainda não foi executada
      }
    }
    const store = getLocalStore();
    return [...(store.audit_logs || [])].slice(0, limit);
  },

  async updateUserRole(userId: string, role: UserRole): Promise<void> {
    if (isSupabaseConfigured && supabase) {
      const { error } = await supabase.from('profiles').update({ role }).eq('id', userId);
      if (error) throw new Error(error.message);
      await this.logAction(null, {
        action: 'role.updated',
        entity_type: 'profile',
        entity_id: userId,
        summary: `Perfil ${userId} alterado para ${role}`,
      });
      return;
    }
    const store = getLocalStore();
    const row = store.profiles.find((p) => p.id === userId);
    if (!row) throw new Error('Conta não encontrada.');
    row.role = role;
    saveLocalStore(store);
    await this.logAction(null, {
      action: 'role.updated',
      entity_type: 'profile',
      entity_id: userId,
      summary: `Perfil de ${row.name} alterado para ${role}`,
    });
  },

  async setUserActive(userId: string, active: boolean): Promise<void> {
    if (isSupabaseConfigured && supabase) {
      const { error } = await supabase.from('profiles').update({ active }).eq('id', userId);
      if (error) throw new Error(error.message);
      return;
    }
    const store = getLocalStore();
    const row = store.profiles.find((p) => p.id === userId);
    if (row) {
      row.active = active;
      saveLocalStore(store);
    }
  },

  async setUserBlocked(userId: string, blocked: boolean): Promise<void> {
    if (isSupabaseConfigured && supabase) {
      const { error } = await supabase.from('profiles').update({ blocked }).eq('id', userId);
      if (error) throw new Error(error.message);
      return;
    }
    const store = getLocalStore();
    const row = store.profiles.find((p) => p.id === userId);
    if (row) {
      row.blocked = blocked;
      saveLocalStore(store);
    }
  },

  async deleteUserProfile(userId: string): Promise<void> {
    if (isSupabaseConfigured && supabase) {
      // Limpar vínculos que bloqueiam exclusão por FK (on delete restrict)
      await supabase.from('service_staff').delete().eq('staff_id', userId);
      await supabase.from('appointment_photos').delete().eq('uploaded_by', userId);
      await supabase.from('appointments').delete().or(`staff_id.eq.${userId},client_id.eq.${userId}`);
      await supabase.from('whatsapp_messages').update({ user_id: null }).eq('user_id', userId);
      const { error } = await supabase.from('profiles').delete().eq('id', userId);
      if (error) throw new Error(error.message);
      return;
    }
    const store = getLocalStore();
    store.profiles = store.profiles.filter((p) => p.id !== userId);
    store.appointments = store.appointments.filter((a) => a.staff_id !== userId && a.client_id !== userId);
    for (const svc of store.services) {
      svc.staff_ids = svc.staff_ids.filter((id) => id !== userId);
    }
    saveLocalStore(store);
  },

  async upsertAccountByEmail(payload: {
    name: string;
    email: string;
    phone?: string;
    role: 'admin' | 'client' | 'staff';
  }): Promise<void> {
    const cleanEmail = payload.email.trim().toLowerCase();
    const cleanName = payload.name.trim();
    const cleanPhone = (payload.phone || '').trim();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      throw new Error('Informe um e-mail Google válido.');
    }

    if (isSupabaseConfigured && supabase) {
      const { data: existing } = await supabase
        .from('profiles')
        .select('id')
        .ilike('email', cleanEmail)
        .maybeSingle();

      if (existing) {
        const { error } = await supabase
          .from('profiles')
          .update({
            role: payload.role,
            ...(cleanName ? { name: cleanName } : {}),
            ...(cleanPhone ? { phone: cleanPhone } : {}),
          })
          .eq('id', existing.id);
        if (error) throw new Error(error.message);
      } else {
        const avatar = `https://api.dicebear.com/9.x/initials/svg?seed=${encodeURIComponent(cleanName || cleanEmail)}&backgroundColor=0f172a`;
        const { error } = await supabase.from('profiles').insert({
          email: cleanEmail,
          name: cleanName || cleanEmail.split('@')[0],
          phone: cleanPhone,
          specialty: payload.role === 'admin' ? 'Fornecedor de Serviço' : '',
          avatar_url: avatar,
          role: payload.role,
          space_slug: makeSlug(cleanName || cleanEmail, cleanEmail),
        });
        if (error) throw new Error(error.message);
      }
      return;
    }

    const store = getLocalStore();
    const existing = store.profiles.find((p) => p.email.toLowerCase() === cleanEmail);
    if (existing) {
      existing.role = payload.role;
      if (cleanName) existing.name = cleanName;
      if (cleanPhone) existing.phone = cleanPhone;
    } else {
      store.profiles.push({
        id: `${payload.role}-${++store.nextId}`,
        email: cleanEmail,
        name: cleanName || cleanEmail.split('@')[0],
        avatar_url: `https://api.dicebear.com/9.x/initials/svg?seed=${encodeURIComponent(cleanName || cleanEmail)}&backgroundColor=0f172a`,
        phone: cleanPhone,
        role: payload.role,
        specialty: payload.role === 'admin' ? 'Fornecedor de Serviço' : '',
        space_slug: makeSlug(cleanName || cleanEmail, cleanEmail),
        created_at: new Date().toISOString(),
      });
    }
    saveLocalStore(store);
  },

  async createStaff(
    payload: {
      name: string;
      email: string;
      phone: string;
      specialty: string;
      service_ids?: number[];
    },
    providerId?: string
  ): Promise<StaffMember> {
    const cleanEmail = payload.email.trim().toLowerCase();
    const avatar = `https://api.dicebear.com/9.x/initials/svg?seed=${encodeURIComponent(payload.name)}&backgroundColor=059669`;

    if (isSupabaseConfigured && supabase) {
      // Check if user already exists (e.g. already logged in as client)
      const { data: existing } = await supabase
        .from('profiles')
        .select('id')
        .ilike('email', cleanEmail)
        .maybeSingle();

      let staffRow: any = null;
      if (existing?.id) {
        const updatePayload: Record<string, any> = {
          name: payload.name.trim(),
          phone: payload.phone.trim(),
          specialty: payload.specialty.trim() || 'Especialista',
          role: 'staff',
          staff_tutorial_seen: false,
          ...(providerId ? { provider_id: providerId } : {}),
        };
        const { data, error } = await supabase
          .from('profiles')
          .update(updatePayload)
          .eq('id', existing.id)
          .select('id, email, name, specialty, avatar_url, phone, provider_id')
          .single();
        if (error) throw new Error(error.message);
        staffRow = data;
      } else {
        const insertPayload: Record<string, any> = {
          email: cleanEmail,
          name: payload.name.trim(),
          phone: payload.phone.trim(),
          specialty: payload.specialty.trim() || 'Especialista',
          avatar_url: avatar,
          role: 'staff',
          space_slug: makeSlug(payload.name, cleanEmail),
          staff_tutorial_seen: false,
          ...(providerId ? { provider_id: providerId } : {}),
        };
        const { data, error } = await supabase
          .from('profiles')
          .insert(insertPayload)
          .select('id, email, name, specialty, avatar_url, phone, provider_id')
          .single();
        if (error) throw new Error(error.message);
        staffRow = data;
      }

      if (payload.service_ids && staffRow?.id) {
        await this.assignStaffServices(staffRow.id, payload.service_ids);
      }
      return { ...(staffRow as StaffMember), service_ids: payload.service_ids || [] };
    }

    const store = getLocalStore();
    const existingLocal = store.profiles.find((p) => p.email.toLowerCase() === cleanEmail);
    if (existingLocal) {
      existingLocal.name = payload.name.trim();
      existingLocal.phone = payload.phone.trim();
      existingLocal.specialty = payload.specialty.trim() || 'Especialista';
      existingLocal.role = 'staff';
      existingLocal.provider_id = providerId || existingLocal.provider_id;
      existingLocal.staff_tutorial_seen = false;
      saveLocalStore(store);
      if (payload.service_ids) await this.assignStaffServices(existingLocal.id, payload.service_ids);
      return { ...existingLocal, service_ids: payload.service_ids || [] };
    }

    const staff: User = {
      id: `staff-${++store.nextId}`,
      email: cleanEmail,
      name: payload.name.trim(),
      phone: payload.phone.trim(),
      specialty: payload.specialty.trim() || 'Especialista',
      avatar_url: avatar,
      role: 'staff',
      provider_id: providerId || null,
      staff_tutorial_seen: false,
      space_slug: makeSlug(payload.name, cleanEmail),
      created_at: new Date().toISOString(),
    };
    store.profiles.push(staff);
    saveLocalStore(store);
    if (payload.service_ids) await this.assignStaffServices(staff.id, payload.service_ids);
    return { ...staff, service_ids: payload.service_ids || [] };
  },

  async assignStaffServices(staffId: string, serviceIds: number[]): Promise<void> {
    const cleanIds = Array.from(new Set((serviceIds || []).map(Number).filter((n) => n > 0)));
    if (isSupabaseConfigured && supabase) {
      await supabase.from('service_staff').delete().eq('staff_id', staffId);
      if (cleanIds.length > 0) {
        const { error } = await supabase
          .from('service_staff')
          .insert(cleanIds.map((sid) => ({ service_id: sid, staff_id: staffId })));
        if (error) throw new Error(error.message);
      }
      return;
    }
    const store = getLocalStore();
    for (const svc of store.services) {
      const has = cleanIds.includes(svc.id);
      const exists = svc.staff_ids.includes(staffId);
      if (has && !exists) svc.staff_ids.push(staffId);
      if (!has && exists) svc.staff_ids = svc.staff_ids.filter((id) => id !== staffId);
    }
    saveLocalStore(store);
  },

  async promoteClientToStaff(
    clientId: string,
    providerId: string,
    specialty: string,
    serviceIds: number[]
  ): Promise<void> {
    if (isSupabaseConfigured && supabase) {
      const { error } = await supabase
        .from('profiles')
        .update({
          role: 'staff',
          provider_id: providerId,
          specialty: specialty.trim() || 'Profissional',
          staff_tutorial_seen: false,
        })
        .eq('id', clientId);
      if (error) throw new Error(error.message);
      await this.assignStaffServices(clientId, serviceIds);
      return;
    }
    const store = getLocalStore();
    const prof = store.profiles.find((p) => p.id === clientId);
    if (!prof) throw new Error('Cliente não encontrado.');
    prof.role = 'staff';
    prof.provider_id = providerId;
    prof.specialty = specialty.trim() || 'Profissional';
    prof.staff_tutorial_seen = false;
    saveLocalStore(store);
    await this.assignStaffServices(clientId, serviceIds);
  },

  async removeStaffFromTeam(staffId: string): Promise<void> {
    if (isSupabaseConfigured && supabase) {
      await supabase.from('service_staff').delete().eq('staff_id', staffId);
      const { error } = await supabase
        .from('profiles')
        .update({ role: 'client', provider_id: null, specialty: '' })
        .eq('id', staffId);
      if (error) throw new Error(error.message);
      return;
    }
    const store = getLocalStore();
    const prof = store.profiles.find((p) => p.id === staffId);
    if (prof) {
      prof.role = 'client';
      prof.provider_id = null;
      prof.specialty = '';
    }
    for (const svc of store.services) {
      svc.staff_ids = svc.staff_ids.filter((id) => id !== staffId);
    }
    saveLocalStore(store);
  },

  async getServices(providerId?: string): Promise<Service[]> {
    if (isSupabaseConfigured && supabase) {
      let effectivePid = providerId;
      if (!effectivePid) {
        const { data: defaultClinic } = await supabase
          .from('clinic_settings')
          .select('owner_id')
          .eq('id', 1)
          .maybeSingle();
        if (defaultClinic?.owner_id) {
          effectivePid = defaultClinic.owner_id;
        }
      }

      let query = supabase
        .from('services')
        .select(
          `*,
           categories(name, color),
           service_staff(profiles(id, email, name, specialty, avatar_url, phone))`
        )
        .eq('active', true)
        .order('id', { ascending: true });
      if (effectivePid) {
        query = query.eq('provider_id', effectivePid);
      }

      const [{ data, error }, fallbackStaff, superProfilesRes, clinicInfo] = await Promise.all([
        query,
        this.getStaff(effectivePid).catch(() => [] as StaffMember[]),
        effectivePid
          ? supabase.from('profiles').select('id').eq('role', 'super_admin')
          : Promise.resolve({ data: [] as Array<{ id: string }> }),
        this.getClinic(effectivePid).catch(() => null),
      ]);
      if (error && effectivePid && /provider_id/i.test(error.message)) {
        // migration_v11 not yet run: never leak Walkiane's services to a new provider
        return [];
      }
      if (error) throw new Error(error.message);

      let rows = data || [];
      if (effectivePid) {
        const superIds = ((superProfilesRes as any)?.data || [])
          .map((p: { id: string }) => p.id)
          .filter((sid: string) => sid !== effectivePid);
        if (superIds.length > 0) {
          const { data: superSvcs } = await supabase
            .from('services')
            .select(
              `*,
               categories(name, color),
               service_staff(profiles(id, email, name, specialty, avatar_url, phone))`
            )
            .eq('active', true)
            .in('provider_id', superIds)
            .order('id', { ascending: true });
          if (superSvcs && superSvcs.length > 0) {
            const seenIds = new Set(rows.map((r: any) => r.id));
            rows = [...rows, ...superSvcs.filter((r: any) => !seenIds.has(r.id))];
          }
        }
      }

      const safeDefaultStaff: StaffMember[] =
        fallbackStaff.length > 0
          ? fallbackStaff
          : effectivePid
            ? [
                {
                  id: effectivePid,
                  name: clinicInfo?.provider_name || clinicInfo?.name || 'Responsável',
                  specialty: 'Especialista',
                  avatar_url: null,
                  phone: clinicInfo?.provider_whatsapp || '',
                },
              ]
            : [];

      return rows.map((row: any) => {
        const linkedStaff = (row.service_staff || []).map((ss: any) => ss.profiles).filter(Boolean);
        return {
          id: row.id,
          category_id: row.category_id,
          category_name: row.categories?.name || 'Geral',
          category_color: row.categories?.color || '#C59B5F',
          name: row.name,
          description: row.description,
          price_cents: row.price_cents,
          duration_minutes: row.duration_minutes,
          requires_payment: Boolean(row.requires_payment),
          is_evaluation: Boolean(row.is_evaluation),
          active: Boolean(row.active),
          photos: Array.isArray(row.photos) ? row.photos.filter(Boolean) : [],
          staff: linkedStaff.length > 0 ? linkedStaff : safeDefaultStaff,
        };
      });
    }

    const store = getLocalStore();
    const superIds = new Set(store.profiles.filter((p) => p.role === 'super_admin').map((p) => p.id));
    const fallbackStaff = store.profiles.filter(
      (p) => (p.role === 'staff' || p.role === 'admin') && (!providerId || p.id === providerId || p.provider_id === providerId)
    );
    const ownSvcs = store.services.filter((s: any) => s.active && (!providerId || s.provider_id === providerId));
    const superSvcs = providerId
      ? store.services.filter((s: any) => s.active && superIds.has(s.provider_id) && s.provider_id !== providerId)
      : [];
    return [...ownSvcs, ...superSvcs].map((s) => {
        const cat = store.categories.find((c) => c.id === s.category_id);
        const linkedStaff = store.profiles.filter(
          (p) => (p.role === 'staff' || p.role === 'admin') && s.staff_ids.includes(p.id)
        );
        return {
          ...s,
          photos: Array.isArray(s.photos) ? s.photos.filter(Boolean) : [],
          category_name: cat?.name || 'Geral',
          category_color: cat?.color || '#C59B5F',
          staff: linkedStaff.length > 0 ? linkedStaff : fallbackStaff,
        };
      });
  },

  async uploadServicePhoto(file: File): Promise<string> {
    if (isSupabaseConfigured && supabase) {
      const ext = file.name.split('.').pop()?.toLowerCase() || 'jpg';
      const filePath = `services/${Date.now()}-${Math.random().toString(36).slice(2, 7)}.${ext}`;
      const { error } = await supabase.storage
        .from('procedure-photos')
        .upload(filePath, file, { upsert: true });
      if (error) throw new Error(error.message);
      const { data } = supabase.storage.from('procedure-photos').getPublicUrl(filePath);
      return data.publicUrl;
    }

    return new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error('Não foi possível ler a imagem.'));
      reader.readAsDataURL(file);
    });
  },

  async saveService(
    id: number | null,
    payload: {
      name: string;
      description: string;
      category_id: number;
      price_cents: number;
      duration_minutes: number;
      is_evaluation: boolean;
      requires_payment: boolean;
      photos: string[];
      staff_ids: string[];
    },
    providerId?: string
  ): Promise<void> {
    const cleanPhotos = (payload.photos || []).map((p) => p.trim()).filter(Boolean);

    if (isSupabaseConfigured && supabase) {
      let serviceId = id;
      if (serviceId) {
        const { error } = await supabase
          .from('services')
          .update({
            name: payload.name,
            description: payload.description,
            category_id: payload.category_id,
            price_cents: payload.is_evaluation ? 0 : payload.price_cents,
            duration_minutes: payload.duration_minutes,
            is_evaluation: payload.is_evaluation,
            requires_payment: !payload.is_evaluation,
            photos: cleanPhotos,
          })
          .eq('id', serviceId);
        if (error) throw new Error(error.message);
        await supabase.from('service_staff').delete().eq('service_id', serviceId);
      } else {
        const insertRow: Record<string, any> = {
          name: payload.name,
          description: payload.description,
          category_id: payload.category_id,
          price_cents: payload.is_evaluation ? 0 : payload.price_cents,
          duration_minutes: payload.duration_minutes,
          is_evaluation: payload.is_evaluation,
          requires_payment: !payload.is_evaluation,
          photos: cleanPhotos,
          active: true,
          ...(providerId ? { provider_id: providerId } : {}),
        };
        const { data, error } = await supabase
          .from('services')
          .insert(insertRow)
          .select('id')
          .single();
        if (error) throw new Error(error.message);
        serviceId = data.id;
      }

      if (payload.staff_ids.length > 0 && serviceId) {
        await supabase
          .from('service_staff')
          .insert(payload.staff_ids.map((sid) => ({ service_id: serviceId, staff_id: sid })));
      }
      return;
    }

    const store = getLocalStore();
    if (id) {
      const svc = store.services.find((s) => s.id === id);
      if (svc) {
        Object.assign(svc, payload, {
          photos: cleanPhotos,
          price_cents: payload.is_evaluation ? 0 : payload.price_cents,
          requires_payment: !payload.is_evaluation,
        });
      }
    } else {
      store.services.push({
        id: ++store.nextId,
        ...payload,
        photos: cleanPhotos,
        price_cents: payload.is_evaluation ? 0 : payload.price_cents,
        requires_payment: !payload.is_evaluation,
        active: true,
      });
    }
    saveLocalStore(store);
  },

  async deleteService(id: number): Promise<void> {
    if (isSupabaseConfigured && supabase) {
      const { error } = await supabase.from('services').update({ active: false }).eq('id', id);
      if (error) throw new Error(error.message);
      return;
    }
    const store = getLocalStore();
    const svc = store.services.find((s) => s.id === id);
    if (svc) svc.active = false;
    saveLocalStore(store);
  },

  // ---------------- AVAILABILITY & VISITS ----------------
  async getAvailability(serviceId: number, staffId: string, date: string): Promise<TimeSlot[]> {
    let duration = 60;
    let providerOwnerId: string | undefined;

    if (isSupabaseConfigured && supabase) {
      const { data: svcRow } = await supabase
        .from('services')
        .select('duration_minutes, provider_id')
        .eq('id', serviceId)
        .maybeSingle();
      if (!svcRow) return [];
      duration = svcRow.duration_minutes || 60;
      providerOwnerId = svcRow.provider_id || undefined;
    } else {
      const services = await this.getServices();
      const service = services.find((s) => s.id === serviceId);
      if (!service) return [];
      duration = service.duration_minutes;
    }

    const clinic = await this.getClinic(providerOwnerId);

    let booked: Array<{ start_time: string; end_time: string }> = [];
    if (isSupabaseConfigured && supabase) {
      const { data } = await supabase
        .from('appointments')
        .select('start_time, end_time')
        .eq('staff_id', staffId)
        .eq('date', date)
        .neq('status', 'cancelled');
      booked = (data || []) as Array<{ start_time: string; end_time: string }>;
    } else {
      booked = getLocalStore().appointments.filter(
        (a) => a.staff_id === staffId && a.date === date && a.status !== 'cancelled'
      );
    }

    const openMin = timeToMinutes(clinic.open_hour || '08:00');
    const closeMin = timeToMinutes(clinic.close_hour || '19:00');
    const slots: TimeSlot[] = [];

    for (let t = openMin; t + duration <= closeMin; t += 30) {
      const end = t + duration;
      const conflict = booked.some((b) => t < timeToMinutes(b.end_time) && end > timeToMinutes(b.start_time));
      slots.push({
        start_time: minutesToTime(t),
        end_time: minutesToTime(end),
        available: !conflict,
      });
    }
    return slots;
  },

  async recordClientVisit(user: User, serviceId?: number): Promise<void> {
    if (user.role !== 'client') return;
    if (isSupabaseConfigured && supabase) {
      const { data: existing } = await supabase
        .from('abandoned_sessions')
        .select('id')
        .eq('client_id', user.id)
        .eq('status', 'active')
        .order('id', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (existing) {
        await supabase
          .from('abandoned_sessions')
          .update({
            visited_at: new Date().toISOString(),
            ...(serviceId ? { last_viewed_service_id: serviceId } : {}),
          })
          .eq('id', existing.id);
      } else {
        await supabase.from('abandoned_sessions').insert({
          client_id: user.id,
          last_viewed_service_id: serviceId || null,
          status: 'active',
        });
      }
      return;
    }

    const store = getLocalStore();
    const existing = store.abandoned_sessions.find((s) => s.client_id === user.id && s.status === 'active');
    if (existing) {
      existing.visited_at = new Date().toISOString();
      if (serviceId) existing.last_viewed_service_id = serviceId;
    } else {
      store.abandoned_sessions.push({
        id: ++store.nextId,
        client_id: user.id,
        visited_at: new Date().toISOString(),
        last_viewed_service_id: serviceId || null,
        status: 'active',
        day_1_sent_at: null,
        day_2_sent_at: null,
        day_3_sent_at: null,
      });
    }
    saveLocalStore(store);
  },

  // ---------------- APPOINTMENTS ----------------
  async getAppointments(user: User, providerId?: string): Promise<Appointment[]> {
    if (isSupabaseConfigured && supabase) {
      let query = supabase
        .from('appointments')
        .select(
          `*,
           client:profiles!appointments_client_id_fkey(name, email, phone, avatar_url, space_slug),
           staff:profiles!appointments_staff_id_fkey(name, specialty, avatar_url),
           services(name, duration_minutes, is_evaluation, requires_payment, categories(name, color)),
           appointment_photos(*)`
        )
        .order('date', { ascending: false })
        .order('start_time', { ascending: false });

      if (user.role === 'client') {
        query = query.eq('client_id', user.id);
      } else if (user.role === 'staff') {
        query = query.eq('staff_id', user.id);
      } else if (user.role === 'admin') {
        query = query.eq('provider_id', providerId || user.id);
      } else if (providerId) {
        query = query.eq('provider_id', providerId);
      }

      const [{ data, error }, clinic] = await Promise.all([query, this.getClinic(providerId || (user.role === 'admin' ? user.id : user.provider_id || undefined))]);
      if (error && /provider_id/i.test(error.message)) {
        // migration_v11 not yet run: only return empty for non-legacy admins so Walkiane's appointments don't leak
        return [];
      }
      if (error) throw new Error(error.message);

      return (data || []).map((row: any) => ({
        ...row,
        deposit_cents: row.deposit_cents ?? 0,
        cancelled_at: row.cancelled_at ?? null,
        reschedule_deadline: row.reschedule_deadline ?? null,
        credit_status: getEffectiveCreditStatus(row),
        rescheduled_from_id: row.rescheduled_from_id ?? null,
        client_name: row.client?.name || 'Cliente',
        client_email: row.client?.email || '',
        client_phone: row.client?.phone || '',
        client_avatar: row.client?.avatar_url || null,
        client_space_slug: row.client?.space_slug || '',
        service_name: row.services?.name || '',
        duration_minutes: row.services?.duration_minutes || 30,
        is_evaluation: Boolean(row.services?.is_evaluation),
        requires_payment: Boolean(row.services?.requires_payment),
        category_name: row.services?.categories?.name || 'Geral',
        category_color: row.services?.categories?.color || '#059669',
        staff_name: row.staff?.name || '',
        staff_specialty: row.staff?.specialty || '',
        staff_avatar: row.staff?.avatar_url || null,
        clinic_address: clinic.address,
        google_maps_url: clinic.google_maps_url,
        photos: row.appointment_photos || [],
      }));
    }

    const store = getLocalStore();
    const filtered =
      user.role === 'client'
        ? store.appointments.filter((a) => a.client_id === user.id)
        : store.appointments;

    return [...filtered]
      .sort((a, b) => (a.date === b.date ? b.start_time.localeCompare(a.start_time) : b.date.localeCompare(a.date)))
      .map((a) => {
        const client = store.profiles.find((p) => p.id === a.client_id);
        const staff = store.profiles.find((p) => p.id === a.staff_id);
        const svc = store.services.find((s) => s.id === a.service_id);
        const cat = store.categories.find((c) => c.id === svc?.category_id);
        const photos = store.photos.filter((p) => p.appointment_id === a.id);
        return {
          ...a,
          deposit_cents: a.deposit_cents ?? 0,
          cancelled_at: a.cancelled_at ?? null,
          reschedule_deadline: a.reschedule_deadline ?? null,
          credit_status: getEffectiveCreditStatus(a),
          rescheduled_from_id: a.rescheduled_from_id ?? null,
          client_name: client?.name || 'Cliente',
          client_email: client?.email || '',
          client_phone: client?.phone || '',
          client_avatar: client?.avatar_url || null,
          client_space_slug: client?.space_slug || '',
          service_name: svc?.name || '',
          duration_minutes: svc?.duration_minutes || 30,
          is_evaluation: Boolean(svc?.is_evaluation),
          requires_payment: Boolean(svc?.requires_payment),
          category_name: cat?.name || 'Geral',
          category_color: cat?.color || '#059669',
          staff_name: staff?.name || '',
          staff_specialty: staff?.specialty || '',
          staff_avatar: staff?.avatar_url || null,
          clinic_address: store.clinic.address,
          google_maps_url: store.clinic.google_maps_url,
          photos,
        };
      });
  },

  async createAppointment(
    user: User,
    payload: {
      serviceId: number;
      staffId: string;
      date: string;
      startTime: string;
      type: 'paid' | 'evaluation';
      paymentMethod: 'pix' | 'card' | null;
      notes?: string;
      creditFromId?: number;
    }
  ): Promise<Appointment> {
    const services = await this.getServices();
    const service = services.find((s) => s.id === payload.serviceId);
    if (!service) throw new Error('Serviço não encontrado.');

    const startMin = timeToMinutes(payload.startTime);
    const endTime = minutesToTime(startMin + service.duration_minutes);
    const bookingType: 'paid' | 'evaluation' =
      payload.type === 'evaluation' || service.is_evaluation ? 'evaluation' : 'paid';
    const clinic = await this.getClinic();
    const staffMember = service.staff.find((s) => s.id === payload.staffId) || { name: 'Profissional' };

    // Remarcação com crédito do sinal de um agendamento cancelado
    let creditOrigin: { id: number; deposit_cents: number; payment_method: 'pix' | 'card' | null } | null = null;
    if (payload.creditFromId) {
      const origin = await this.getRawAppointment(payload.creditFromId);
      if (!origin || origin.client_id !== user.id) throw new Error('Agendamento de origem não encontrado.');
      if (getEffectiveCreditStatus(origin) !== 'available') {
        throw new Error('O prazo de 24h para remarcar com o crédito terminou. Entre em contato com o Studio.');
      }
      creditOrigin = {
        id: origin.id,
        deposit_cents: origin.deposit_cents || 0,
        payment_method: origin.payment_method || null,
      };
    }

    let paymentStatus: 'paid' | 'unpaid' | 'not_required' | 'deposit_paid' = 'not_required';
    let depositCents = 0;
    let paymentMethod: 'pix' | 'card' | null = null;
    if (bookingType === 'paid') {
      if (creditOrigin) {
        paymentStatus = 'deposit_paid';
        depositCents = creditOrigin.deposit_cents;
        paymentMethod = creditOrigin.payment_method || 'pix';
      } else if (payload.paymentMethod) {
        paymentStatus = 'deposit_paid';
        depositCents = calcDepositCents(service.price_cents);
        paymentMethod = payload.paymentMethod;
      } else {
        paymentStatus = 'unpaid';
      }
    }
    const amountCents = bookingType === 'evaluation' ? 0 : service.price_cents;
    const finalNotes = [
      (payload.notes || '').trim(),
      creditOrigin ? `Remarcado do agendamento #${creditOrigin.id} (sinal reaproveitado)` : '',
    ]
      .filter(Boolean)
      .join(' • ');

    if (isSupabaseConfigured && supabase) {
      const { data: created, error } = await supabase
        .from('appointments')
        .insert({
          client_id: user.id,
          service_id: service.id,
          staff_id: payload.staffId,
          date: payload.date,
          start_time: payload.startTime,
          end_time: endTime,
          type: bookingType,
          execution_mode: 'scheduled',
          status: 'pending_confirmation',
          payment_status: paymentStatus,
          payment_method: paymentMethod,
          amount_cents: amountCents,
          deposit_cents: depositCents,
          rescheduled_from_id: creditOrigin?.id ?? null,
          notes: finalNotes,
        })
        .select('*')
        .single();
      if (error) throw new Error(error.message);

      if (creditOrigin) {
        await supabase.from('appointments').update({ credit_status: 'used' }).eq('id', creditOrigin.id);
      }

      await supabase
        .from('abandoned_sessions')
        .update({ status: 'converted' })
        .eq('client_id', user.id)
        .eq('status', 'active');

      const { clientBody, providerBody } = buildBookingMessages({
        clinic,
        client: user,
        staff: staffMember,
        service,
        appointment: created,
      });

      await supabase.from('whatsapp_messages').insert([
        {
          recipient_role: 'client',
          recipient_phone: user.phone || 'Sem WhatsApp',
          recipient_name: user.name,
          user_id: user.id,
          appointment_id: created.id,
          direction: 'outbound',
          kind: 'booking_client',
          body: clientBody,
          delivery_status: 'queued',
        },
        {
          recipient_role: 'provider',
          recipient_phone: clinic.provider_whatsapp,
          recipient_name: clinic.provider_name,
          user_id: null,
          appointment_id: created.id,
          direction: 'outbound',
          kind: 'booking_provider',
          body: providerBody,
          delivery_status: 'queued',
        },
      ]);

      await this.logAction(user, {
        action: creditOrigin ? 'appointment.rescheduled' : 'appointment.created',
        entity_type: 'appointment',
        entity_id: created.id,
        summary: creditOrigin
          ? `${user.name} remarcou ${service.name} no fornecedor ${clinic.name} para ${payload.date} às ${payload.startTime}`
          : `${user.name} agendou ${service.name} no fornecedor ${clinic.name} para ${payload.date} às ${payload.startTime}`,
        metadata: {
          client_name: user.name,
          provider_name: clinic.name,
          service_name: service.name,
          staff_name: staffMember.name,
          date: payload.date,
          start_time: payload.startTime,
        },
      });

      const list = await this.getAppointments(user);
      return list.find((a) => a.id === created.id)!;
    }

    const store = getLocalStore();
    const apptId = ++store.nextId;
    const appt = {
      id: apptId,
      client_id: user.id,
      service_id: service.id,
      staff_id: payload.staffId,
      date: payload.date,
      start_time: payload.startTime,
      end_time: endTime,
      type: bookingType,
      execution_mode: 'scheduled' as const,
      status: 'pending_confirmation' as const,
      payment_status: paymentStatus,
      payment_method: paymentMethod,
      amount_cents: amountCents,
      deposit_cents: depositCents,
      cancelled_at: null,
      reschedule_deadline: null,
      credit_status: 'none' as const,
      rescheduled_from_id: creditOrigin?.id ?? null,
      confirmed_via_whatsapp: false,
      confirmed_at: null,
      reminder_2h_sent: false,
      parent_appointment_id: null,
      evaluation_outcome: null,
      notes: finalNotes,
      created_at: new Date().toISOString(),
    };
    store.appointments.push(appt);
    if (creditOrigin) {
      const originRow = store.appointments.find((a) => a.id === creditOrigin!.id);
      if (originRow) originRow.credit_status = 'used';
    }

    store.abandoned_sessions.forEach((s) => {
      if (s.client_id === user.id && s.status === 'active') s.status = 'converted';
    });

    const { clientBody, providerBody } = buildBookingMessages({
      clinic,
      client: user,
      staff: staffMember,
      service,
      appointment: appt,
    });

    store.whatsapp_messages.push(
      {
        id: ++store.nextId,
        recipient_role: 'client',
        recipient_phone: user.phone || 'Sem WhatsApp',
        recipient_name: user.name,
        user_id: user.id,
        appointment_id: apptId,
        direction: 'outbound',
        kind: 'booking_client',
        body: clientBody,
        created_at: new Date().toISOString(),
      },
      {
        id: ++store.nextId,
        recipient_role: 'provider',
        recipient_phone: clinic.provider_whatsapp,
        recipient_name: clinic.provider_name,
        user_id: null,
        appointment_id: apptId,
        direction: 'outbound',
        kind: 'booking_provider',
        body: providerBody,
        created_at: new Date().toISOString(),
      }
    );

    saveLocalStore(store);
    await this.logAction(user, {
      action: creditOrigin ? 'appointment.rescheduled' : 'appointment.created',
      entity_type: 'appointment',
      entity_id: apptId,
      summary: creditOrigin
        ? `${user.name} remarcou ${service.name} no fornecedor ${clinic.name} para ${payload.date} às ${payload.startTime}`
        : `${user.name} agendou ${service.name} no fornecedor ${clinic.name} para ${payload.date} às ${payload.startTime}`,
      metadata: {
        client_name: user.name,
        provider_name: clinic.name,
        service_name: service.name,
        staff_name: staffMember.name,
        date: payload.date,
        start_time: payload.startTime,
      },
    });
    const list = await this.getAppointments(user);
    return list.find((a) => a.id === apptId)!;
  },

  async getRawAppointment(id: number): Promise<{
    id: number;
    client_id: string;
    date: string;
    start_time: string;
    status: string;
    payment_status: string;
    payment_method: 'pix' | 'card' | null;
    deposit_cents: number;
    credit_status: 'none' | 'available' | 'used' | 'expired';
    reschedule_deadline: string | null;
  } | null> {
    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase.from('appointments').select('*').eq('id', id).maybeSingle();
      if (error) throw new Error(error.message);
      if (!data) return null;
      return {
        ...data,
        deposit_cents: data.deposit_cents ?? 0,
        credit_status: data.credit_status ?? 'none',
        reschedule_deadline: data.reschedule_deadline ?? null,
      };
    }
    const row = getLocalStore().appointments.find((a) => a.id === id);
    if (!row) return null;
    return {
      ...row,
      deposit_cents: row.deposit_cents ?? 0,
      credit_status: row.credit_status ?? 'none',
      reschedule_deadline: row.reschedule_deadline ?? null,
    };
  },

  /**
   * Cancela um agendamento aplicando a política:
   * - Cliente com sinal pago só cancela com no mínimo 24h de antecedência.
   * - Sinal pago vira crédito com 24h para remarcar.
   */
  async cancelAppointment(
    user: User,
    id: number
  ): Promise<{ creditAvailable: boolean; creditCents: number; deadline: string | null }> {
    const row = await this.getRawAppointment(id);
    if (!row) throw new Error('Agendamento não encontrado.');

    const hasDeposit =
      (row.payment_status === 'deposit_paid' || row.payment_status === 'paid') && (row.deposit_cents || 0) > 0;

    if (user.role === 'client' && hasDeposit && hoursUntilAppointment(row) < CANCEL_MIN_HOURS) {
      throw new Error(
        `Cancelamentos com sinal pago só podem ser feitos com no mínimo ${CANCEL_MIN_HOURS}h de antecedência. Entre em contato com o Studio.`
      );
    }

    const nowIso = new Date().toISOString();
    const deadline = hasDeposit
      ? new Date(Date.now() + RESCHEDULE_WINDOW_HOURS * 3_600_000).toISOString()
      : null;
    const update = {
      status: 'cancelled' as const,
      cancelled_at: nowIso,
      ...(hasDeposit ? { credit_status: 'available' as const, reschedule_deadline: deadline } : {}),
    };

    if (isSupabaseConfigured && supabase) {
      const { error } = await supabase.from('appointments').update(update).eq('id', id);
      if (error) throw new Error(error.message);
    } else {
      const store = getLocalStore();
      const appt = store.appointments.find((a) => a.id === id);
      if (appt) Object.assign(appt, update);
      saveLocalStore(store);
    }

    await this.logAction(user, {
      action: 'appointment.cancelled',
      entity_type: 'appointment',
      entity_id: id,
      summary: `Agendamento #${id} cancelado por ${user.name}${hasDeposit ? ' (crédito de sinal liberado por 24h)' : ''}`,
    });

    return { creditAvailable: hasDeposit, creditCents: hasDeposit ? row.deposit_cents : 0, deadline };
  },

  // ---------------- EVALUATION ACTION ----------------
  async handleEvaluationAction(
    user: User,
    evaluation: Appointment,
    payload: {
      mode: 'reschedule' | 'on_the_spot';
      serviceId: number;
      staffId: string;
      date?: string;
      startTime?: string;
      paymentStatus: 'paid' | 'unpaid';
      paymentMethod: 'pix' | 'card' | null;
      notes?: string;
    }
  ): Promise<Appointment> {
    const services = await this.getServices();
    const service = services.find((s) => s.id === payload.serviceId);
    if (!service) throw new Error('Serviço não encontrado.');
    const clinic = await this.getClinic();

    const now = new Date();
    const isSpot = payload.mode === 'on_the_spot';
    const chosenDate =
      isSpot || !payload.date
        ? `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
        : payload.date;
    const chosenStart =
      isSpot || !payload.startTime
        ? `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
        : payload.startTime;
    const endTime = minutesToTime(timeToMinutes(chosenStart) + service.duration_minutes);

    if (isSupabaseConfigured && supabase) {
      const { data: created, error } = await supabase
        .from('appointments')
        .insert({
          client_id: evaluation.client_id,
          service_id: service.id,
          staff_id: payload.staffId,
          date: chosenDate,
          start_time: chosenStart,
          end_time: endTime,
          type: 'paid',
          execution_mode: isSpot ? 'on_the_spot' : 'scheduled',
          status: isSpot ? 'in_progress' : 'pending_confirmation',
          payment_status: payload.paymentStatus,
          payment_method: payload.paymentStatus === 'paid' ? payload.paymentMethod || 'pix' : null,
          amount_cents: service.price_cents,
          confirmed_via_whatsapp: isSpot,
          confirmed_at: isSpot ? now.toISOString() : null,
          parent_appointment_id: evaluation.id,
          notes: (payload.notes || '').trim(),
        })
        .select('*')
        .single();
      if (error) throw new Error(error.message);

      await supabase
        .from('appointments')
        .update({
          status: 'completed',
          evaluation_outcome: isSpot ? 'on_the_spot' : 'rescheduled',
        })
        .eq('id', evaluation.id);

      if (!isSpot) {
        const staffMember = service.staff.find((s) => s.id === payload.staffId) || { name: 'Profissional' };
        const { clientBody, providerBody } = buildBookingMessages({
          clinic,
          client: {
            id: evaluation.client_id,
            name: evaluation.client_name,
            phone: evaluation.client_phone,
          },
          staff: staffMember,
          service,
          appointment: created,
        });
        await supabase.from('whatsapp_messages').insert([
          {
            recipient_role: 'client',
            recipient_phone: evaluation.client_phone || 'Sem WhatsApp',
            recipient_name: evaluation.client_name,
            user_id: evaluation.client_id,
            appointment_id: created.id,
            direction: 'outbound',
            kind: 'booking_client',
            body: clientBody,
            delivery_status: 'queued',
          },
          {
            recipient_role: 'provider',
            recipient_phone: clinic.provider_whatsapp,
            recipient_name: clinic.provider_name,
            user_id: null,
            appointment_id: created.id,
            direction: 'outbound',
            kind: 'booking_provider',
            body: providerBody,
            delivery_status: 'queued',
          },
        ]);
      }

      await this.logAction(user, {
        action: payload.mode === 'reschedule' ? 'appointment.rescheduled' : 'appointment.created',
        entity_type: 'appointment',
        entity_id: created.id,
        summary: `${evaluation.client_name} (${payload.mode === 'reschedule' ? 'remarcado pós-avaliação' : 'atendido na hora'}) em ${service.name} no fornecedor ${clinic.name}`,
        metadata: {
          client_name: evaluation.client_name,
          provider_name: clinic.name,
          service_name: service.name,
        },
      });

      const list = await this.getAppointments(user);
      return list.find((a) => a.id === created.id)!;
    }

    const store = getLocalStore();
    const newId = ++store.nextId;
    const newAppt = {
      id: newId,
      client_id: evaluation.client_id,
      service_id: service.id,
      staff_id: payload.staffId,
      date: chosenDate,
      start_time: chosenStart,
      end_time: endTime,
      type: 'paid' as const,
      execution_mode: (isSpot ? 'on_the_spot' : 'scheduled') as 'on_the_spot' | 'scheduled',
      status: (isSpot ? 'in_progress' : 'pending_confirmation') as 'in_progress' | 'pending_confirmation',
      payment_status: payload.paymentStatus,
      payment_method: payload.paymentStatus === 'paid' ? payload.paymentMethod || 'pix' : null,
      amount_cents: service.price_cents,
      confirmed_via_whatsapp: isSpot,
      confirmed_at: isSpot ? now.toISOString() : null,
      reminder_2h_sent: false,
      parent_appointment_id: evaluation.id,
      evaluation_outcome: null,
      notes: (payload.notes || '').trim(),
      created_at: now.toISOString(),
    };
    store.appointments.push(newAppt);

    const evalRow = store.appointments.find((a) => a.id === evaluation.id);
    if (evalRow) {
      evalRow.status = 'completed';
      evalRow.evaluation_outcome = isSpot ? 'on_the_spot' : 'rescheduled';
    }

    if (!isSpot) {
      const staffMember = service.staff.find((s) => s.id === payload.staffId) || { name: 'Profissional' };
      const { clientBody, providerBody } = buildBookingMessages({
        clinic,
        client: {
          id: evaluation.client_id,
          name: evaluation.client_name,
          phone: evaluation.client_phone,
        },
        staff: staffMember,
        service,
        appointment: newAppt,
      });
      store.whatsapp_messages.push(
        {
          id: ++store.nextId,
          recipient_role: 'client',
          recipient_phone: evaluation.client_phone || 'Sem WhatsApp',
          recipient_name: evaluation.client_name,
          user_id: evaluation.client_id,
          appointment_id: newId,
          direction: 'outbound',
          kind: 'booking_client',
          body: clientBody,
          created_at: now.toISOString(),
        },
        {
          id: ++store.nextId,
          recipient_role: 'provider',
          recipient_phone: clinic.provider_whatsapp,
          recipient_name: clinic.provider_name,
          user_id: null,
          appointment_id: newId,
          direction: 'outbound',
          kind: 'booking_provider',
          body: providerBody,
          created_at: now.toISOString(),
        }
      );
    }

    saveLocalStore(store);
    const list = await this.getAppointments(user);
    return list.find((a) => a.id === newId)!;
  },

  // ---------------- 3 BEFORE + 3 AFTER PHOTOS ----------------
  async uploadProcedurePhoto(
    user: User,
    appointmentId: number,
    phase: 'before' | 'after',
    slotIndex: 1 | 2 | 3,
    file: File
  ): Promise<Appointment> {
    if (isSupabaseConfigured && supabase) {
      const ext = file.name.split('.').pop()?.toLowerCase() || 'jpg';
      const filePath = `appt-${appointmentId}/${phase}-${slotIndex}-${Date.now()}.${ext}`;
      const { error: uploadErr } = await supabase.storage
        .from('procedure-photos')
        .upload(filePath, file, { upsert: true });
      if (uploadErr) throw new Error(uploadErr.message);

      const { data: pub } = supabase.storage.from('procedure-photos').getPublicUrl(filePath);
      const { error: dbErr } = await supabase.from('appointment_photos').upsert(
        {
          appointment_id: appointmentId,
          phase,
          slot_index: slotIndex,
          file_url: pub.publicUrl,
          uploaded_by: user.id,
        },
        { onConflict: 'appointment_id,phase,slot_index' }
      );
      if (dbErr) throw new Error(dbErr.message);

      await supabase
        .from('appointments')
        .update({ status: 'in_progress' })
        .eq('id', appointmentId)
        .in('status', ['pending_confirmation', 'confirmed']);

      const list = await this.getAppointments(user);
      return list.find((a) => a.id === appointmentId)!;
    }

    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error('Falha ao ler imagem.'));
      reader.readAsDataURL(file);
    });

    const store = getLocalStore();
    const existing = store.photos.find(
      (p) => p.appointment_id === appointmentId && p.phase === phase && p.slot_index === slotIndex
    );
    if (existing) {
      existing.file_url = dataUrl;
      existing.created_at = new Date().toISOString();
    } else {
      store.photos.push({
        id: ++store.nextId,
        appointment_id: appointmentId,
        phase,
        slot_index: slotIndex,
        file_url: dataUrl,
        uploaded_by: user.id,
        created_at: new Date().toISOString(),
      });
    }

    const appt = store.appointments.find((a) => a.id === appointmentId);
    if (appt && (appt.status === 'pending_confirmation' || appt.status === 'confirmed')) {
      appt.status = 'in_progress';
    }
    saveLocalStore(store);

    const list = await this.getAppointments(user);
    return list.find((a) => a.id === appointmentId)!;
  },

  async deleteProcedurePhoto(user: User, appointmentId: number, photoId: number): Promise<Appointment> {
    if (isSupabaseConfigured && supabase) {
      await supabase.from('appointment_photos').delete().eq('id', photoId);
      const list = await this.getAppointments(user);
      return list.find((a) => a.id === appointmentId)!;
    }
    const store = getLocalStore();
    store.photos = store.photos.filter((p) => p.id !== photoId);
    saveLocalStore(store);
    const list = await this.getAppointments(user);
    return list.find((a) => a.id === appointmentId)!;
  },

  async completeProcedure(user: User, appointmentId: number): Promise<Appointment> {
    const list = await this.getAppointments(user);
    const appt = list.find((a) => a.id === appointmentId);
    if (!appt) throw new Error('Atendimento não encontrado.');

    const beforeCount = appt.photos.filter((p) => p.phase === 'before').length;
    const afterCount = appt.photos.filter((p) => p.phase === 'after').length;
    if (beforeCount < 3 || afterCount < 3) {
      throw new Error(
        `Para concluir o procedimento, envie obrigatoriamente 3 fotos do ANTES (${beforeCount}/3) e 3 fotos do DEPOIS (${afterCount}/3).`
      );
    }

    if (isSupabaseConfigured && supabase) {
      const { error } = await supabase.from('appointments').update({ status: 'completed' }).eq('id', appointmentId);
      if (error) throw new Error(error.message);
      await this.consumeInventoryForService(
        appt.service_id,
        user.role === 'admin' ? user.id : user.provider_id || undefined
      ).catch(() => undefined);
      const updatedList = await this.getAppointments(user);
      return updatedList.find((a) => a.id === appointmentId)!;
    }

    const store = getLocalStore();
    const row = store.appointments.find((a) => a.id === appointmentId);
    if (row) row.status = 'completed';
    saveLocalStore(store);
    await this.consumeInventoryForService(
      appt.service_id,
      user.role === 'admin' ? user.id : user.provider_id || undefined
    ).catch(() => undefined);
    const updatedList = await this.getAppointments(user);
    return updatedList.find((a) => a.id === appointmentId)!;
  },

  // ---------------- WPPCONNECT REAL AGENT & AUDIO ----------------
  async getWhatsAppAgentStatus(providerId?: string): Promise<WhatsAppAgentStatus> {
    let base: WhatsAppAgentStatus = {
      id: 1,
      status: 'disconnected',
      qr_code_base64: null,
      qr_updated_at: null,
      connected_phone: '',
      connected_name: '',
      connected_at: null,
      voice_enabled: true,
      voice_name: 'pt-BR-FranciscaNeural',
      agent_url: '/wpp-api',
      requested_action: 'none',
      last_error: '',
      updated_at: new Date().toISOString(),
    };

    if (isSupabaseConfigured && supabase) {
      let query = supabase.from('whatsapp_agent_status').select('*');
      query = providerId ? query.eq('provider_id', providerId) : query.eq('id', 1);
      const { data, error } = await query.maybeSingle();
      if (!error && data) {
        base = data as WhatsAppAgentStatus;
      } else if (error && !/provider_id/i.test(error.message)) {
        base.last_error = error.message;
      }
    } else {
      const store = getLocalStore();
      if (!store.whatsapp_agent) {
        store.whatsapp_agent = createInitialLocalStore().whatsapp_agent;
        saveLocalStore(store);
      }
      base = store.whatsapp_agent;
    }

    // Consulta ao vivo o container WPPConnect (/wpp-api ou agent_url) para garantir QR Code imediato
    const live = await fetchLiveWppStatus(base.agent_url, providerId);
    if (live) {
      base = {
        ...base,
        status: live.status || base.status,
        qr_code_base64: live.qr_code_base64 ?? base.qr_code_base64,
        qr_updated_at: live.qr_updated_at ?? base.qr_updated_at,
        connected_phone: live.connected_phone ?? base.connected_phone,
        connected_name: live.connected_name ?? base.connected_name,
        connected_at: live.connected_at ?? base.connected_at,
        last_error: live.last_error ?? base.last_error,
      };
      if (!isSupabaseConfigured) {
        const store = getLocalStore();
        store.whatsapp_agent = base;
        saveLocalStore(store);
      }
    }

    return base;
  },

  async updateWhatsAppAgentConfig(
    patch: Partial<Pick<WhatsAppAgentStatus, 'voice_enabled' | 'voice_name' | 'agent_url'>>,
    providerId?: string
  ): Promise<WhatsAppAgentStatus> {
    await callLiveWppEndpoint('/config', 'POST', patch, patch.agent_url, providerId);

    if (isSupabaseConfigured && supabase && !providerId) {
      const { data, error } = await supabase
        .from('whatsapp_agent_status')
        .update({ ...patch, updated_at: new Date().toISOString() })
        .eq('id', 1)
        .select('*')
        .single();
      if (error) throw new Error(error.message);
      return data as WhatsAppAgentStatus;
    }

    const store = getLocalStore();
    store.whatsapp_agent = {
      ...(store.whatsapp_agent || createInitialLocalStore().whatsapp_agent),
      ...patch,
      updated_at: new Date().toISOString(),
    };
    saveLocalStore(store);
    return store.whatsapp_agent;
  },

  async requestWhatsAppAgentAction(
    action: 'connect' | 'disconnect' | 'restart',
    directAgentUrl?: string,
    providerId?: string
  ): Promise<WhatsAppAgentStatus> {
    const live = await callLiveWppEndpoint(`/${action}`, 'POST', undefined, directAgentUrl, providerId);

    if (isSupabaseConfigured && supabase) {
      const nextStatus = live?.status || (action === 'disconnect' ? 'disconnected' : 'starting');
      if (providerId) {
        const { data: existing } = await supabase
          .from('whatsapp_agent_status')
          .select('id')
          .eq('provider_id', providerId)
          .maybeSingle();
        if (existing?.id) {
          const { data } = await supabase
            .from('whatsapp_agent_status')
            .update({
              requested_action: live ? 'none' : action,
              status: nextStatus,
              ...(action === 'disconnect' ? { qr_code_base64: null, connected_phone: '' } : {}),
              updated_at: new Date().toISOString(),
            })
            .eq('id', existing.id)
            .select('*')
            .maybeSingle();
          if (data) return { ...(data as WhatsAppAgentStatus), ...(live || {}) };
        }
        return {
          id: 0,
          status: nextStatus as WhatsAppAgentStatus['status'],
          qr_code_base64: live?.qr_code_base64 ?? null,
          qr_updated_at: live?.qr_updated_at ?? null,
          connected_phone: live?.connected_phone ?? '',
          connected_name: live?.connected_name ?? '',
          connected_at: live?.connected_at ?? null,
          voice_enabled: true,
          voice_name: 'pt-BR-FranciscaNeural',
          agent_url: '/wpp-api',
          requested_action: 'none',
          last_error: live?.last_error ?? '',
          updated_at: new Date().toISOString(),
        };
      }
      const { data, error } = await supabase
        .from('whatsapp_agent_status')
        .update({
          requested_action: live ? 'none' : action,
          status: nextStatus,
          ...(action === 'disconnect' ? { qr_code_base64: null, connected_phone: '' } : {}),
          updated_at: new Date().toISOString(),
        })
        .eq('id', 1)
        .select('*')
        .single();
      if (error) throw new Error(error.message);
      return { ...(data as WhatsAppAgentStatus), ...(live || {}) };
    }

    const store = getLocalStore();
    store.whatsapp_agent = {
      ...(store.whatsapp_agent || createInitialLocalStore().whatsapp_agent),
      requested_action: live ? 'none' : action,
      status: live?.status || (action === 'disconnect' ? 'disconnected' : 'starting'),
      qr_code_base64: action === 'disconnect' ? null : (live?.qr_code_base64 ?? null),
      ...(action === 'disconnect' ? { connected_phone: '' } : {}),
      updated_at: new Date().toISOString(),
    };
    saveLocalStore(store);
    return store.whatsapp_agent;
  },

  async getWhatsAppMessages(user: User, roleFilter?: 'client' | 'provider'): Promise<WhatsAppMessage[]> {
    if (isSupabaseConfigured && supabase) {
      let query = supabase.from('whatsapp_messages').select('*').order('id', { ascending: true });
      if (user.role === 'client') {
        query = query.eq('recipient_role', 'client').eq('user_id', user.id);
      } else if (roleFilter) {
        query = query.eq('recipient_role', roleFilter);
      }
      const { data, error } = await query;
      if (error) throw new Error(error.message);
      return (data || []) as WhatsAppMessage[];
    }

    const store = getLocalStore();
    if (user.role === 'client') {
      return store.whatsapp_messages.filter(
        (m) => m.recipient_role === 'client' && m.user_id === user.id
      );
    }
    return roleFilter
      ? store.whatsapp_messages.filter((m) => m.recipient_role === roleFilter)
      : store.whatsapp_messages;
  },

  async sendInboundWhatsApp(
    actor: User,
    params: { text: string; targetUserId?: string; appointmentId?: number }
  ): Promise<{ confirmedAppointmentId: number | null }> {
    const cleanText = params.text.trim();
    if (!cleanText) return { confirmedAppointmentId: null };

    if (isSupabaseConfigured && supabase) {
      const uid = params.targetUserId || actor.id;
      const { data: profile } = await supabase.from('profiles').select('*').eq('id', uid).maybeSingle();
      const clientName = profile?.name || actor.name;
      const clientPhone = profile?.phone || actor.phone || 'WhatsApp';

      await supabase.from('whatsapp_messages').insert({
        recipient_role: 'client',
        recipient_phone: clientPhone,
        recipient_name: clientName,
        user_id: uid,
        appointment_id: params.appointmentId || null,
        direction: 'inbound',
        kind: 'confirmation_reply',
        body: cleanText,
      });

      if (isConfirmationText(cleanText)) {
        const { data: pending } = params.appointmentId
          ? await supabase
              .from('appointments')
              .select('id, date, start_time, end_time, services(name)')
              .eq('id', params.appointmentId)
              .eq('status', 'pending_confirmation')
              .maybeSingle()
          : await supabase
              .from('appointments')
              .select('id, date, start_time, end_time, services(name)')
              .eq('client_id', uid)
              .eq('status', 'pending_confirmation')
              .order('date', { ascending: true })
              .limit(1)
              .maybeSingle();

        if (pending) {
          await supabase
            .from('appointments')
            .update({
              status: 'confirmed',
              confirmed_via_whatsapp: true,
              confirmed_at: new Date().toISOString(),
            })
            .eq('id', pending.id);

          await supabase.from('whatsapp_messages').insert({
            recipient_role: 'client',
            recipient_phone: clientPhone,
            recipient_name: clientName,
            user_id: uid,
            appointment_id: pending.id,
            direction: 'outbound',
            kind: 'confirmation_ack',
            body: `Presença CONFIRMADA! ✅ Obrigado, ${clientName.split(' ')[0]}! Seu atendimento em ${pending.date} (${pending.start_time} às ${pending.end_time}) já aparece como confirmado no sistema.`,
          });
          return { confirmedAppointmentId: pending.id };
        }
      }

      const clinic = await this.getClinic();
      await supabase.from('whatsapp_messages').insert({
        recipient_role: 'client',
        recipient_phone: clientPhone,
        recipient_name: clientName,
        user_id: uid,
        appointment_id: params.appointmentId || null,
        direction: 'outbound',
        kind: 'ai_chat',
        body: `Oi ${clientName.split(' ')[0]}! 👋 Sou o assistente da ${clinic.name}. Posso te ajudar a finalizar seu agendamento ou abrir nosso endereço no Google Maps: ${clinic.google_maps_url}`,
      });
      return { confirmedAppointmentId: null };
    }

    const store = getLocalStore();
    const uid = params.targetUserId || actor.id;
    const profile = store.profiles.find((p) => p.id === uid) || actor;

    store.whatsapp_messages.push({
      id: ++store.nextId,
      recipient_role: 'client',
      recipient_phone: profile.phone || 'WhatsApp',
      recipient_name: profile.name,
      user_id: profile.id,
      appointment_id: params.appointmentId || null,
      direction: 'inbound',
      kind: 'confirmation_reply',
      body: cleanText,
      created_at: new Date().toISOString(),
    });

    if (isConfirmationText(cleanText)) {
      const pending = params.appointmentId
        ? store.appointments.find(
            (a) => a.id === params.appointmentId && a.status === 'pending_confirmation'
          )
        : store.appointments.find(
            (a) => a.client_id === profile.id && a.status === 'pending_confirmation'
          );

      if (pending) {
        pending.status = 'confirmed';
        pending.confirmed_via_whatsapp = true;
        pending.confirmed_at = new Date().toISOString();
        const svc = store.services.find((s) => s.id === pending.service_id);

        store.whatsapp_messages.push({
          id: ++store.nextId,
          recipient_role: 'client',
          recipient_phone: profile.phone || 'WhatsApp',
          recipient_name: profile.name,
          user_id: profile.id,
          appointment_id: pending.id,
          direction: 'outbound',
          kind: 'confirmation_ack',
          body: `Presença CONFIRMADA! ✅ Obrigado, ${profile.name.split(' ')[0]}! Seu atendimento de *${svc?.name || 'Serviço'}* em ${pending.date} (${pending.start_time} às ${pending.end_time}) já aparece como confirmado no sistema.`,
          created_at: new Date().toISOString(),
        });
        saveLocalStore(store);
        return { confirmedAppointmentId: pending.id };
      }
    }

    store.whatsapp_messages.push({
      id: ++store.nextId,
      recipient_role: 'client',
      recipient_phone: profile.phone || 'WhatsApp',
      recipient_name: profile.name,
      user_id: profile.id,
      appointment_id: params.appointmentId || null,
      direction: 'outbound',
      kind: 'ai_chat',
      body: `Oi ${profile.name.split(' ')[0]}! 👋 Sou o assistente da ${store.clinic.name}. Nosso endereço fica em ${store.clinic.address} (${store.clinic.google_maps_url}). Como posso ajudar no seu agendamento?`,
      created_at: new Date().toISOString(),
    });
    saveLocalStore(store);
    return { confirmedAppointmentId: null };
  },

  async simulateAutomation(params: {
    appointmentId?: number;
    abandonedDay?: 1 | 2 | 3;
    clientId?: string;
  }): Promise<void> {
    const clinic = await this.getClinic();

    if (isSupabaseConfigured && supabase) {
      if (params.appointmentId) {
        const { data: appt } = await supabase
          .from('appointments')
          .select('*, profiles!appointments_client_id_fkey(name, phone), services(name)')
          .eq('id', params.appointmentId)
          .single();
        if (appt) {
          await supabase.from('whatsapp_messages').insert({
            recipient_role: 'client',
            recipient_phone: appt.profiles?.phone || 'WhatsApp',
            recipient_name: appt.profiles?.name || 'Cliente',
            user_id: appt.client_id,
            appointment_id: appt.id,
            direction: 'outbound',
            kind: 'reminder_2h',
            body: `⏰ *Lembrete — Faltam 2 horas!* Olá ${(appt.profiles?.name || 'Cliente').split(' ')[0]}, lembramos do seu horário (${appt.date}, ${appt.start_time} às ${appt.end_time}) para *${appt.services?.name}*.\n📍 ${clinic.address}\n🗺️ ${clinic.google_maps_url}`,
          });
          await supabase.from('appointments').update({ reminder_2h_sent: true }).eq('id', appt.id);
        }
      }

      if (params.abandonedDay && params.clientId) {
        const { data: client } = await supabase
          .from('profiles')
          .select('id, name, phone')
          .eq('id', params.clientId)
          .single();
        if (client) {
          const day = params.abandonedDay;
          const texts: Record<1 | 2 | 3, string> = {
            1: `Oi ${client.name.split(' ')[0]}! 🤖✨ Notamos que você entrou no sistema da ${clinic.name}, mas não concluiu seu agendamento. Precisa de ajuda? (Dia 1/3)`,
            2: `Olá ${client.name.split(' ')[0]}! 💬 Seu agendamento ainda está em aberto. Posso ajudar a escolher um horário ou marcar sua Avaliação Presencial gratuita? (Dia 2/3)`,
            3: `Oi ${client.name.split(' ')[0]}! 🌟 Último aviso do nosso assistente: quando quiser concluir seu agendamento, basta entrar no seu espaço ou responder aqui. (Dia 3/3)`,
          };
          await supabase.from('whatsapp_messages').insert({
            recipient_role: 'client',
            recipient_phone: client.phone || 'WhatsApp',
            recipient_name: client.name,
            user_id: client.id,
            direction: 'outbound',
            kind: `abandoned_day_${day}`,
            body: texts[day],
          });
          const col = `day_${day}_sent_at`;
          await supabase
            .from('abandoned_sessions')
            .update({
              [col]: new Date().toISOString(),
              ...(day === 3 ? { status: 'completed' } : {}),
            })
            .eq('client_id', client.id)
            .eq('status', 'active');
        }
      }
      return;
    }

    const store = getLocalStore();
    if (params.appointmentId) {
      const appt = store.appointments.find((a) => a.id === params.appointmentId);
      if (appt) {
        const client = store.profiles.find((p) => p.id === appt.client_id);
        const svc = store.services.find((s) => s.id === appt.service_id);
        store.whatsapp_messages.push({
          id: ++store.nextId,
          recipient_role: 'client',
          recipient_phone: client?.phone || 'WhatsApp',
          recipient_name: client?.name || 'Cliente',
          user_id: appt.client_id,
          appointment_id: appt.id,
          direction: 'outbound',
          kind: 'reminder_2h',
          body: `⏰ *Lembrete — Faltam 2 horas!* Olá ${(client?.name || 'Cliente').split(' ')[0]}, lembramos do seu horário (${appt.date}, ${appt.start_time} às ${appt.end_time}) para *${svc?.name || 'Atendimento'}*.\n📍 ${clinic.address}\n🗺️ ${clinic.google_maps_url}`,
          created_at: new Date().toISOString(),
        });
        appt.reminder_2h_sent = true;
      }
    }

    if (params.abandonedDay && params.clientId) {
      const client = store.profiles.find((p) => p.id === params.clientId);
      if (client) {
        const day = params.abandonedDay;
        const texts: Record<1 | 2 | 3, string> = {
          1: `Oi ${client.name.split(' ')[0]}! 🤖✨ Notamos que você entrou no sistema da ${clinic.name}, mas não concluiu seu agendamento. Precisa de ajuda? (Dia 1/3)`,
          2: `Olá ${client.name.split(' ')[0]}! 💬 Seu agendamento ainda está em aberto. Posso ajudar a escolher um horário ou marcar sua Avaliação Presencial gratuita? (Dia 2/3)`,
          3: `Oi ${client.name.split(' ')[0]}! 🌟 Último aviso do nosso assistente: quando quiser concluir seu agendamento, basta entrar no seu espaço ou responder aqui. (Dia 3/3)`,
        };
        store.whatsapp_messages.push({
          id: ++store.nextId,
          recipient_role: 'client',
          recipient_phone: client.phone || 'WhatsApp',
          recipient_name: client.name,
          user_id: client.id,
          appointment_id: null,
          direction: 'outbound',
          kind: `abandoned_day_${day}`,
          body: texts[day],
          created_at: new Date().toISOString(),
        });
        const sess = store.abandoned_sessions.find(
          (s) => s.client_id === client.id && s.status === 'active'
        );
        if (sess) {
          const nowIso = new Date().toISOString();
          if (day === 1) sess.day_1_sent_at = nowIso;
          if (day === 2) sess.day_2_sent_at = nowIso;
          if (day === 3) {
            sess.day_3_sent_at = nowIso;
            sess.status = 'completed';
          }
        }
      }
    }
    saveLocalStore(store);
  },

  async getAbandonedSessions(user: User): Promise<AbandonedSession[]> {
    if (isSupabaseConfigured && supabase) {
      let query = supabase
        .from('abandoned_sessions')
        .select('*, profiles(name, phone), services(name)')
        .order('id', { ascending: false });
      if (user.role === 'client') {
        query = query.eq('client_id', user.id);
      }
      const { data, error } = await query;
      if (error) throw new Error(error.message);
      return (data || []).map((row: any) => ({
        ...row,
        client_name: row.profiles?.name || 'Cliente',
        client_phone: row.profiles?.phone || '',
        service_name: row.services?.name || null,
      }));
    }

    const store = getLocalStore();
    const list =
      user.role === 'client'
        ? store.abandoned_sessions.filter((s) => s.client_id === user.id)
        : store.abandoned_sessions;
    return [...list].reverse().map((s) => {
      const client = store.profiles.find((p) => p.id === s.client_id);
      const svc = store.services.find((sv) => sv.id === s.last_viewed_service_id);
      return {
        ...s,
        client_name: client?.name || 'Cliente',
        client_phone: client?.phone || '',
        service_name: svc?.name || null,
      };
    });
  },

  // ---------------- PAGAMENTOS & EVENTOS ----------------
  async markAppointmentPaid(
    appointmentId: number,
    paymentMethod: 'pix' | 'card',
    kind: 'deposit' | 'full' = 'full'
  ): Promise<void> {
    if (isSupabaseConfigured && supabase) {
      let update: Record<string, any> = { payment_status: 'paid', payment_method: paymentMethod };
      if (kind === 'deposit') {
        const { data: row } = await supabase
          .from('appointments')
          .select('amount_cents')
          .eq('id', appointmentId)
          .single();
        update = {
          payment_status: 'deposit_paid',
          payment_method: paymentMethod,
          deposit_cents: calcDepositCents(row?.amount_cents || 0),
        };
      }
      const { error } = await supabase.from('appointments').update(update).eq('id', appointmentId);
      if (error) throw new Error(error.message);
      return;
    }

    const store = getLocalStore();
    const row = store.appointments.find((a) => a.id === appointmentId);
    if (!row) throw new Error('Agendamento não encontrado.');
    if (kind === 'deposit') {
      row.payment_status = 'deposit_paid';
      row.deposit_cents = calcDepositCents(row.amount_cents);
    } else {
      row.payment_status = 'paid';
    }
    row.payment_method = paymentMethod;
    saveLocalStore(store);
  },

  async getEvents(user: User | null, providerId?: string): Promise<StudioEvent[]> {
    if (isSupabaseConfigured && supabase) {
      try {
        let evQuery = supabase.from('studio_events').select('*').eq('active', true).order('event_date', { ascending: true });
        if (providerId) {
          evQuery = evQuery.eq('provider_id', providerId);
        }
        const [{ data: rows, error }, { data: regs }] = await Promise.all([
          evQuery,
          user
            ? supabase.from('event_registrations').select('event_id, user_id')
            : Promise.resolve({ data: [] as Array<{ event_id: number; user_id: string }> }),
        ]);
        if (error && providerId && /provider_id/i.test(error.message)) {
          return [];
        }
        if (!error && rows) {
          const regList = (regs || []) as Array<{ event_id: number; user_id: string }>;
          return rows.map((row: any) => {
            const eventRegs = regList.filter((r) => Number(r.event_id) === Number(row.id));
            return {
              ...row,
              registered_count: eventRegs.length,
              user_registered: Boolean(user && eventRegs.some((r) => r.user_id === user.id)),
            } as StudioEvent;
          });
        }
      } catch {
        // Fallback local se migration_v5.sql ainda não foi executada no Supabase
      }
    }

    const store = getLocalStore();
    const evs = store.events || [];
    const regs = store.event_registrations || [];
    return evs
      .filter((e) => e.active)
      .map((e) => {
        const eventRegs = regs.filter((r) => r.event_id === e.id);
        return {
          ...e,
          registered_count: eventRegs.length,
          user_registered: Boolean(user && eventRegs.some((r) => r.user_id === user.id)),
        };
      });
  },

  async saveEvent(
    id: number | null,
    payload: {
      title: string;
      description: string;
      event_date: string;
      start_time: string;
      end_time: string;
      location: string;
      price_cents: number;
      is_free: boolean;
      spots_total: number;
      image_url: string;
    },
    providerId?: string
  ): Promise<void> {
    if (isSupabaseConfigured && supabase) {
      try {
        const rowData: Record<string, any> = {
          title: payload.title.trim(),
          description: payload.description.trim(),
          event_date: payload.event_date,
          start_time: payload.start_time,
          end_time: payload.end_time,
          location: payload.location.trim(),
          price_cents: payload.is_free ? 0 : payload.price_cents,
          is_free: payload.is_free,
          spots_total: Math.max(1, payload.spots_total || 20),
          image_url: payload.image_url.trim(),
          active: true,
        };
        if (id) {
          const { error } = await supabase.from('studio_events').update(rowData).eq('id', id);
          if (!error) return;
        } else {
          if (providerId) rowData.provider_id = providerId;
          let { error } = await supabase.from('studio_events').insert(rowData);
          if (error && providerId && /provider_id/i.test(error.message)) {
            delete rowData.provider_id;
            const retry = await supabase.from('studio_events').insert(rowData);
            error = retry.error;
          }
          if (!error) {
            // Enfileira aviso de novo evento via WhatsApp para os clientes com telefone cadastrado
            try {
              const { data: clients } = await supabase
                .from('profiles')
                .select('id, name, phone')
                .eq('role', 'client')
                .neq('phone', '');
              const msgs = (clients || [])
                .filter((c: any) => String(c.phone || '').replace(/\D/g, '').length >= 10)
                .map((c: any) => ({
                  recipient_role: 'client',
                  recipient_phone: c.phone,
                  recipient_name: c.name || 'Cliente',
                  user_id: c.id,
                  appointment_id: null,
                  direction: 'outbound',
                  kind: 'event_announcement',
                  delivery_status: 'queued',
                  body: `Olá ${c.name || 'Cliente'}! Temos um novo evento: *${rowData.title}* em ${rowData.event_date} às ${rowData.start_time}${rowData.location ? ` (${rowData.location})` : ''}. Garanta sua vaga no app!`,
                }));
              if (msgs.length > 0) {
                await supabase.from('whatsapp_messages').insert(msgs);
              }
            } catch {
              // não bloqueia criação do evento se fila WhatsApp falhar
            }
            return;
          }
        }
      } catch {
        // Fallback local se studio_events ainda não existir no schema cache
      }
    }

    const store = getLocalStore();
    store.events = store.events || [];
    if (id) {
      const idx = store.events.findIndex((e) => e.id === id);
      if (idx >= 0) {
        store.events[idx] = {
          ...store.events[idx],
          ...payload,
          price_cents: payload.is_free ? 0 : payload.price_cents,
        };
      }
    } else {
      store.events.push({
        id: ++store.nextId,
        ...payload,
        price_cents: payload.is_free ? 0 : payload.price_cents,
        active: true,
        created_at: new Date().toISOString(),
      });
    }
    saveLocalStore(store);
  },

  async deleteEvent(id: number): Promise<void> {
    if (isSupabaseConfigured && supabase) {
      const { error } = await supabase.from('studio_events').delete().eq('id', id);
      if (error) throw new Error(error.message);
      return;
    }
    const store = getLocalStore();
    store.events = (store.events || []).filter((e) => e.id !== id);
    store.event_registrations = (store.event_registrations || []).filter((r) => r.event_id !== id);
    saveLocalStore(store);
  },

  async toggleEventRegistration(user: User, eventId: number): Promise<void> {
    if (isSupabaseConfigured && supabase) {
      const { data: existing } = await supabase
        .from('event_registrations')
        .select('id')
        .eq('event_id', eventId)
        .eq('user_id', user.id)
        .maybeSingle();

      if (existing) {
        const { error } = await supabase.from('event_registrations').delete().eq('id', existing.id);
        if (error) throw new Error(error.message);
      } else {
        const { error } = await supabase.from('event_registrations').insert({
          event_id: eventId,
          user_id: user.id,
        });
        if (error) throw new Error(error.message);
      }
      return;
    }

    const store = getLocalStore();
    store.event_registrations = store.event_registrations || [];
    const existingIdx = store.event_registrations.findIndex(
      (r) => r.event_id === eventId && r.user_id === user.id
    );
    if (existingIdx >= 0) {
      store.event_registrations.splice(existingIdx, 1);
    } else {
      store.event_registrations.push({
        id: ++store.nextId,
        event_id: eventId,
        user_id: user.id,
        created_at: new Date().toISOString(),
      });
    }
    saveLocalStore(store);
  },

  // ---------------- PRODUTOS & PEDIDOS ----------------
  async getProducts(providerId?: string): Promise<Product[]> {
    if (isSupabaseConfigured && supabase) {
      try {
        let query = supabase
          .from('products')
          .select('*')
          .eq('active', true)
          .order('id', { ascending: false });
        if (providerId) {
          const { data: defaultClinic } = await supabase
            .from('clinic_settings')
            .select('owner_id')
            .eq('id', 1)
            .maybeSingle();
          if (defaultClinic?.owner_id === providerId) {
            query = query.or(`provider_id.eq.${providerId},provider_id.is.null`);
          } else {
            query = query.eq('provider_id', providerId);
          }
        }
        const { data, error } = await query;
        if (error && providerId && /provider_id/i.test(error.message)) {
          return [];
        }
        if (!error && data) {
          return data.map((row: any) => ({
            ...row,
            photos: Array.isArray(row.photos) ? row.photos.filter(Boolean) : [],
          })) as Product[];
        }
      } catch {
        // Fallback local se migration_v6.sql ainda não foi executada no Supabase
      }
    }

    const store = getLocalStore();
    return [...(store.products || [])]
      .filter((p) => p.active)
      .sort((a, b) => b.id - a.id);
  },

  async saveProduct(
    id: number | null,
    payload: {
      name: string;
      category: string;
      description: string;
      price_cents: number;
      stock_qty: number;
      photos: string[];
    },
    providerId?: string
  ): Promise<void> {
    const cleanPhotos = payload.photos.map((u) => u.trim()).filter(Boolean);
    const cleanCategory = payload.category.trim() || 'Skincare';
    const stockQty = Math.max(0, Math.floor(payload.stock_qty || 0));

    if (isSupabaseConfigured && supabase) {
      const rowData: Record<string, any> = {
        name: payload.name.trim(),
        category: cleanCategory,
        description: payload.description.trim(),
        price_cents: Math.max(0, Math.round(payload.price_cents || 0)),
        stock_qty: stockQty,
        photos: cleanPhotos,
        active: true,
      };
      if (id) {
        const { error } = await supabase.from('products').update(rowData).eq('id', id);
        if (error) throw new Error(error.message);
      } else {
        if (providerId) rowData.provider_id = providerId;
        let { error } = await supabase.from('products').insert(rowData);
        if (error && providerId && /provider_id/i.test(error.message)) {
          delete rowData.provider_id;
          const retry = await supabase.from('products').insert(rowData);
          error = retry.error;
        }
        if (error) throw new Error(error.message);
      }
      return;
    }

    const store = getLocalStore();
    store.products = store.products || [];
    if (id) {
      const idx = store.products.findIndex((p) => p.id === id);
      if (idx >= 0) {
        store.products[idx] = {
          ...store.products[idx],
          name: payload.name.trim(),
          category: cleanCategory,
          description: payload.description.trim(),
          price_cents: Math.max(0, Math.round(payload.price_cents || 0)),
          stock_qty: stockQty,
          photos: cleanPhotos,
        };
      }
    } else {
      store.products.push({
        id: ++store.nextId,
        name: payload.name.trim(),
        category: cleanCategory,
        description: payload.description.trim(),
        price_cents: Math.max(0, Math.round(payload.price_cents || 0)),
        stock_qty: stockQty,
        photos: cleanPhotos,
        active: true,
        created_at: new Date().toISOString(),
      });
    }
    saveLocalStore(store);
  },

  // ---------------- ESTOQUE INTERNO DO ESTABELECIMENTO ----------------
  async getInventory(providerId?: string): Promise<InventoryItem[]> {
    const cacheKey = `gendlez_inventory_v1_${providerId || 'default'}`;
    if (isSupabaseConfigured && supabase && providerId) {
      try {
        const { data, error } = await supabase
          .from('provider_inventory')
          .select('*')
          .eq('provider_id', providerId)
          .order('id', { ascending: false });
        if (!error && data) {
          return data.map((r: any) => ({
            ...r,
            linked_service_ids: Array.isArray(r.linked_service_ids) ? r.linked_service_ids.map(Number) : [],
          })) as InventoryItem[];
        }
      } catch {
        // fallback local
      }
    }
    try {
      const raw = localStorage.getItem(cacheKey);
      return raw ? (JSON.parse(raw) as InventoryItem[]) : [];
    } catch {
      return [];
    }
  },

  async notifyLowInventoryWhatsApp(itemName: string, yieldRemaining: number, providerId?: string): Promise<void> {
    if (yieldRemaining > 3) return;
    try {
      const clinic = await this.getClinic(providerId);
      const phone = clinic.provider_whatsapp || '';
      if (!phone.replace(/\D/g, '')) return;
      const body = `⚠️ Alerta de Estoque (${clinic.name || 'Gendlez'}): o produto *${itemName}* está com rendimento baixo (${yieldRemaining} aplicação(ões) restante(s)). É necessário realizar uma nova compra!`;
      if (isSupabaseConfigured && supabase) {
        await supabase.from('whatsapp_messages').insert({
          recipient_role: 'provider',
          recipient_phone: phone,
          recipient_name: clinic.provider_name || clinic.name || 'Fornecedor',
          user_id: providerId || null,
          appointment_id: null,
          direction: 'outbound',
          kind: 'low_stock_alert',
          delivery_status: 'queued',
          body,
        });
      }
      await callLiveWppEndpoint('/send', 'POST', { phone, message: body }).catch(() => null);
    } catch {
      // nunca interrompe o fluxo principal
    }
  },

  async saveInventoryItem(
    id: number | null,
    payload: {
      name: string;
      entry_date: string;
      expiry_date: string;
      yield_remaining: number;
      linked_service_ids: number[];
    },
    providerId?: string
  ): Promise<void> {
    const cleanYield = Math.max(0, Math.floor(payload.yield_remaining || 0));
    const cleanServices = Array.from(new Set((payload.linked_service_ids || []).map(Number).filter((n) => n > 0)));

    if (isSupabaseConfigured && supabase && providerId) {
      try {
        const rowData = {
          provider_id: providerId,
          name: payload.name.trim(),
          entry_date: payload.entry_date,
          expiry_date: payload.expiry_date,
          yield_remaining: cleanYield,
          linked_service_ids: cleanServices,
          ...(cleanYield <= 3 ? { low_stock_alert_sent_at: new Date().toISOString() } : {}),
        };
        if (id) {
          const { error } = await supabase.from('provider_inventory').update(rowData).eq('id', id);
          if (!error) {
            await this.notifyLowInventoryWhatsApp(payload.name.trim(), cleanYield, providerId);
            return;
          }
        } else {
          const { error } = await supabase.from('provider_inventory').insert(rowData);
          if (!error) {
            await this.notifyLowInventoryWhatsApp(payload.name.trim(), cleanYield, providerId);
            return;
          }
        }
      } catch {
        // fallback local
      }
    }

    const cacheKey = `gendlez_inventory_v1_${providerId || 'default'}`;
    const list = await this.getInventory(providerId);
    if (id) {
      const idx = list.findIndex((x) => x.id === id);
      if (idx >= 0) {
        list[idx] = {
          ...list[idx],
          name: payload.name.trim(),
          entry_date: payload.entry_date,
          expiry_date: payload.expiry_date,
          yield_remaining: cleanYield,
          linked_service_ids: cleanServices,
        };
      }
    } else {
      list.unshift({
        id: Date.now(),
        provider_id: providerId || null,
        name: payload.name.trim(),
        entry_date: payload.entry_date,
        expiry_date: payload.expiry_date,
        yield_remaining: cleanYield,
        linked_service_ids: cleanServices,
        created_at: new Date().toISOString(),
      });
    }
    localStorage.setItem(cacheKey, JSON.stringify(list));
    await this.notifyLowInventoryWhatsApp(payload.name.trim(), cleanYield, providerId);
  },

  async deleteInventoryItem(id: number, providerId?: string): Promise<void> {
    if (isSupabaseConfigured && supabase) {
      const { error } = await supabase.from('provider_inventory').delete().eq('id', id);
      if (!error) return;
    }
    const cacheKey = `gendlez_inventory_v1_${providerId || 'default'}`;
    const list = (await this.getInventory(providerId)).filter((x) => x.id !== id);
    localStorage.setItem(cacheKey, JSON.stringify(list));
  },

  async consumeInventoryForService(serviceId: number, providerId?: string): Promise<void> {
    const items = await this.getInventory(providerId);
    const linked = items.filter((item) => (item.linked_service_ids || []).includes(Number(serviceId)));
    for (const item of linked) {
      const nextYield = Math.max(0, (item.yield_remaining || 0) - 1);
      await this.saveInventoryItem(
        item.id,
        {
          name: item.name,
          entry_date: item.entry_date,
          expiry_date: item.expiry_date,
          yield_remaining: nextYield,
          linked_service_ids: item.linked_service_ids,
        },
        providerId
      );
    }
  },

  async deleteProduct(id: number): Promise<void> {
    if (isSupabaseConfigured && supabase) {
      const { error } = await supabase.from('products').delete().eq('id', id);
      if (error) throw new Error(error.message);
      return;
    }

    const store = getLocalStore();
    store.products = (store.products || []).filter((p) => p.id !== id);
    store.product_orders = (store.product_orders || []).filter((o) => o.product_id !== id);
    saveLocalStore(store);
  },

  async getProductOrders(user: User): Promise<ProductOrder[]> {
    if (isSupabaseConfigured && supabase) {
      try {
        let query = supabase
          .from('product_orders')
          .select(
            `*,
             product:products(name, photos),
             client:profiles!product_orders_client_id_fkey(name, phone)`
          )
          .order('id', { ascending: false });

        if (user.role === 'client') {
          query = query.eq('client_id', user.id);
        }

        const { data, error } = await query;
        if (!error && data) {
          return data.map((row: any) => {
            const photos = Array.isArray(row.product?.photos) ? row.product.photos : [];
            return {
              id: row.id,
              product_id: row.product_id,
              product_name: row.product?.name || 'Produto',
              product_photo: photos[0] || '',
              client_id: row.client_id,
              client_name: row.client?.name || 'Cliente',
              client_phone: row.client?.phone || '',
              quantity: row.quantity,
              unit_price_cents: row.unit_price_cents,
              total_cents: row.total_cents,
              payment_method: row.payment_method,
              payment_status: row.payment_status,
              delivery_mode: row.delivery_mode,
              notes: row.notes || '',
              created_at: row.created_at,
            } as ProductOrder;
          });
        }
      } catch {
        // Fallback local se migration_v6.sql ainda não foi executada no Supabase
      }
    }

    const store = getLocalStore();
    const list =
      user.role === 'client'
        ? (store.product_orders || []).filter((o) => o.client_id === user.id)
        : store.product_orders || [];

    return [...list]
      .sort((a, b) => b.id - a.id)
      .map((o) => {
        const prod = (store.products || []).find((p) => p.id === o.product_id);
        const client = store.profiles.find((p) => p.id === o.client_id);
        return {
          ...o,
          product_name: prod?.name || 'Produto',
          product_photo: prod?.photos?.[0] || '',
          client_name: client?.name || 'Cliente',
          client_phone: client?.phone || '',
        };
      });
  },

  async createProductOrder(
    user: User,
    payload: {
      productId: number;
      quantity: number;
      paymentMethod: 'pix' | 'card' | 'whatsapp';
      deliveryMode: 'pickup' | 'delivery';
      notes?: string;
    }
  ): Promise<ProductOrder> {
    const products = await this.getProducts();
    const product = products.find((p) => p.id === payload.productId);
    if (!product) throw new Error('Produto não encontrado.');

    const qty = Math.max(1, Math.floor(payload.quantity || 1));
    if (product.stock_qty > 0 && qty > product.stock_qty) {
      throw new Error(`Apenas ${product.stock_qty} unidade(s) em estoque.`);
    }

    const unitPrice = product.price_cents || 0;
    const totalCents = unitPrice * qty;
    const paymentStatus: 'pending' | 'paid' = payload.paymentMethod === 'whatsapp' ? 'pending' : 'paid';

    if (isSupabaseConfigured && supabase) {
      const { data: created, error } = await supabase
        .from('product_orders')
        .insert({
          product_id: product.id,
          client_id: user.id,
          quantity: qty,
          unit_price_cents: unitPrice,
          total_cents: totalCents,
          payment_method: payload.paymentMethod,
          payment_status: paymentStatus,
          delivery_mode: payload.deliveryMode,
          notes: (payload.notes || '').trim(),
        })
        .select('*')
        .single();
      if (error) throw new Error(error.message);

      if (product.stock_qty > 0) {
        await supabase
          .from('products')
          .update({ stock_qty: Math.max(0, product.stock_qty - qty) })
          .eq('id', product.id);
      }

      try {
        const clinic = await this.getClinic();
        const methodStr = payload.paymentMethod === 'card' ? 'Cartão' : 'Pix';
        const deliveryStr = payload.deliveryMode === 'delivery' ? 'Entrega' : 'Retirada no local';
        await supabase.from('whatsapp_messages').insert({
          recipient_role: 'provider',
          recipient_phone: clinic.provider_whatsapp,
          recipient_name: clinic.provider_name,
          user_id: null,
          appointment_id: null,
          direction: 'outbound',
          kind: 'product_order_provider',
          body: `🛍️ *Novo Pedido de Produto #${created.id}*\nCliente: ${user.name} (${user.phone || 'Sem telefone'})\nProduto: ${product.name} (${qty}x)\nValor: ${formatMoney(totalCents)} (${methodStr})\nEntrega: ${deliveryStr}`,
          delivery_status: 'queued',
        });
      } catch {
        // Não bloqueia pedido se fila WhatsApp falhar
      }

      return {
        id: created.id,
        product_id: product.id,
        product_name: product.name,
        product_photo: product.photos[0] || '',
        client_id: user.id,
        client_name: user.name,
        client_phone: user.phone || '',
        quantity: qty,
        unit_price_cents: unitPrice,
        total_cents: totalCents,
        payment_method: payload.paymentMethod,
        payment_status: paymentStatus,
        delivery_mode: payload.deliveryMode,
        notes: (payload.notes || '').trim(),
        created_at: created.created_at,
      };
    }

    const store = getLocalStore();
    store.products = store.products || [];
    store.product_orders = store.product_orders || [];

    const prodInStore = store.products.find((p) => p.id === product.id);
    if (prodInStore && prodInStore.stock_qty > 0) {
      prodInStore.stock_qty = Math.max(0, prodInStore.stock_qty - qty);
    }

    const orderId = ++store.nextId;
    const createdAt = new Date().toISOString();
    store.product_orders.push({
      id: orderId,
      product_id: product.id,
      client_id: user.id,
      quantity: qty,
      unit_price_cents: unitPrice,
      total_cents: totalCents,
      payment_method: payload.paymentMethod,
      payment_status: paymentStatus,
      delivery_mode: payload.deliveryMode,
      notes: (payload.notes || '').trim(),
      created_at: createdAt,
    });
    saveLocalStore(store);

    return {
      id: orderId,
      product_id: product.id,
      product_name: product.name,
      product_photo: product.photos[0] || '',
      client_id: user.id,
      client_name: user.name,
      client_phone: user.phone || '',
      quantity: qty,
      unit_price_cents: unitPrice,
      total_cents: totalCents,
      payment_method: payload.paymentMethod,
      payment_status: paymentStatus,
      delivery_mode: payload.deliveryMode,
      notes: (payload.notes || '').trim(),
      created_at: createdAt,
    };
  },

  async updateProductOrderStatus(
    orderId: number,
    paymentStatus: 'paid' | 'cancelled',
    paymentMethod?: 'pix' | 'card' | 'whatsapp'
  ): Promise<void> {
    if (isSupabaseConfigured && supabase) {
      const updatePayload: Record<string, any> = { payment_status: paymentStatus };
      if (paymentMethod) updatePayload.payment_method = paymentMethod;
      const { error } = await supabase.from('product_orders').update(updatePayload).eq('id', orderId);
      if (error) throw new Error(error.message);
      return;
    }

    const store = getLocalStore();
    const order = (store.product_orders || []).find((o) => o.id === orderId);
    if (!order) throw new Error('Pedido não encontrado.');
    order.payment_status = paymentStatus;
    if (paymentMethod) order.payment_method = paymentMethod;
    saveLocalStore(store);
  },

  // ---------------- SUPER ADMIN & ASAAS RENTABILIDADE ----------------
  async getAsaasInvoices(): Promise<AsaasInvoice[]> {
    const localKey = 'gendlez_asaas_invoices_v1';
    const readLocal = (): AsaasInvoice[] => {
      try {
        const raw = localStorage.getItem(localKey);
        return raw ? (JSON.parse(raw) as AsaasInvoice[]) : [];
      } catch {
        return [];
      }
    };

    if (isSupabaseConfigured && supabase) {
      try {
        const { data, error } = await supabase
          .from('asaas_invoices')
          .select('*')
          .order('created_at', { ascending: false });
        if (!error && data) {
          return data as AsaasInvoice[];
        }
      } catch {
        // Fallback local se migration_v10.sql ainda não foi executada
      }
    }
    return readLocal();
  },

  async syncAllAsaasCharges(): Promise<AsaasInvoice[]> {
    try {
      const res = await fetch('/api/asaas/payments?list=true');
      if (res.ok) {
        const data = (await res.json()) as { payments?: any[] };
        const items = data.payments || [];
        if (items.length > 0) {
          const localKey = 'gendlez_asaas_invoices_v1';
          const mapped: AsaasInvoice[] = items.map((p, idx) => ({
            id: idx + 1,
            provider_id: null,
            provider_name: p.provider_name || 'Cobrança',
            provider_email: p.provider_email || '',
            asaas_payment_id: p.asaas_payment_id,
            reference_month: p.reference_month,
            amount_cents: p.amount_cents,
            due_date: p.due_date,
            status: p.status,
            boleto_url: p.boleto_url || '',
            digitable_line: p.digitable_line || '',
            paid_at: p.paid_at || null,
            created_at: p.created_at || new Date().toISOString(),
          }));
          localStorage.setItem(localKey, JSON.stringify(mapped));
          return mapped;
        }
      }
    } catch {
      // Fallback para leitura padrão caso /api/asaas/payments esteja indisponível
    }
    return this.getAsaasInvoices();
  },

  async saveAsaasInvoice(payload: Omit<AsaasInvoice, 'id' | 'created_at'>): Promise<AsaasInvoice> {
    if (isSupabaseConfigured && supabase) {
      try {
        const { data, error } = await supabase
          .from('asaas_invoices')
          .insert(payload)
          .select('*')
          .maybeSingle();
        if (!error && data) {
          await this.logAction(null, {
            action: 'asaas.invoice_created',
            entity_type: 'asaas_invoice',
            entity_id: payload.asaas_payment_id,
            summary: `Cobrança Asaas ${payload.asaas_payment_id} (${payload.provider_name}) gerada em Pendentes`,
          });
          return data as AsaasInvoice;
        }
      } catch {
        // fallback local
      }
    }

    const localKey = 'gendlez_asaas_invoices_v1';
    const localList: AsaasInvoice[] = (() => {
      try {
        return JSON.parse(localStorage.getItem(localKey) || '[]') as AsaasInvoice[];
      } catch {
        return [];
      }
    })();
    const item: AsaasInvoice = {
      id: Date.now() + Math.floor(Math.random() * 1000),
      ...payload,
      created_at: new Date().toISOString(),
    };
    localList.unshift(item);
    localStorage.setItem(localKey, JSON.stringify(localList));
    await this.logAction(null, {
      action: 'asaas.invoice_created',
      entity_type: 'asaas_invoice',
      entity_id: payload.asaas_payment_id,
      summary: `Cobrança Asaas ${payload.asaas_payment_id} (${payload.provider_name}) gerada em Pendentes`,
    });
    return item;
  },

  async generateAsaasInvoicesForMonth(payload: {
    referenceMonth: string;
    dueDate: string;
    amountCents: number;
    providers: User[];
  }): Promise<AsaasInvoice[]> {
    const existing = await this.getAsaasInvoices();
    const existingKeys = new Set(existing.map((i) => `${i.provider_email.toLowerCase()}__${i.reference_month}`));
    const created: AsaasInvoice[] = [];

    const targets = payload.providers.filter(
      (p) => (p.role === 'admin' || p.role === 'super_admin') && !existingKeys.has(`${p.email.toLowerCase()}__${payload.referenceMonth}`)
    );

    for (const provider of targets) {
      let asaasId = `pay_gendlez_${payload.referenceMonth.replace('-', '')}_${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
      let boletoUrl = `https://sandbox.asaas.com/b/pdf/${asaasId}`;
      let digitableLine = `34191.79001 01043.510047 91020.150008 8 ${Math.floor(10000000000000 + Math.random() * 89999999999999)}`;

      // Tenta gerar boleto real na API Asaas Sandbox (/api/asaas/payments)
      try {
        const res = await fetch('/api/asaas/payments', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            billingType: 'BOLETO',
            value: Number((payload.amountCents / 100).toFixed(2)),
            dueDate: payload.dueDate,
            description: `Mensalidade Gendlez ${payload.referenceMonth} - ${provider.name}`,
            externalReference: `invoice_${provider.id}_${payload.referenceMonth}`,
            customer: {
              name: provider.name,
              email: provider.email,
              mobilePhone: provider.phone || undefined,
            },
          }),
        });
        if (res.ok) {
          const asaasData = (await res.json()) as {
            id?: string;
            bankSlipUrl?: string;
            invoiceUrl?: string;
            identificationField?: string;
          };
          if (asaasData.id) asaasId = asaasData.id;
          if (asaasData.bankSlipUrl || asaasData.invoiceUrl) {
            boletoUrl = asaasData.bankSlipUrl || asaasData.invoiceUrl || boletoUrl;
          }
          if (asaasData.identificationField) {
            digitableLine = asaasData.identificationField;
          }
        }
      } catch {
        // Mantém fallback resiliente caso /api/asaas/payments esteja indisponível
      }

      const rowPayload = {
        provider_id: provider.id,
        provider_name: provider.name,
        provider_email: provider.email,
        asaas_payment_id: asaasId,
        reference_month: payload.referenceMonth,
        amount_cents: payload.amountCents,
        due_date: payload.dueDate,
        status: 'pending' as AsaasInvoiceStatus,
        boleto_url: boletoUrl,
        digitable_line: digitableLine,
        paid_at: null,
      };

      if (isSupabaseConfigured && supabase) {
        try {
          const { data, error } = await supabase
            .from('asaas_invoices')
            .insert(rowPayload)
            .select('*')
            .maybeSingle();
          if (!error && data) {
            created.push(data as AsaasInvoice);
            continue;
          }
        } catch {
          // fallback local
        }
      }

      const localKey = 'gendlez_asaas_invoices_v1';
      const localList: AsaasInvoice[] = (() => {
        try {
          return JSON.parse(localStorage.getItem(localKey) || '[]') as AsaasInvoice[];
        } catch {
          return [];
        }
      })();
      const item: AsaasInvoice = {
        id: Date.now() + Math.floor(Math.random() * 1000),
        ...rowPayload,
        created_at: new Date().toISOString(),
      };
      localList.unshift(item);
      localStorage.setItem(localKey, JSON.stringify(localList));
      created.push(item);
    }

    if (created.length > 0) {
      await this.logAction(null, {
        action: 'asaas.invoices_generated',
        entity_type: 'asaas_invoice',
        entity_id: payload.referenceMonth,
        summary: `Gerados ${created.length} boleto(s) Asaas para ${payload.referenceMonth} (vencimento ${payload.dueDate})`,
      });
    }

    return created;
  },

  async updateAsaasInvoiceStatus(invoiceId: number, status: AsaasInvoiceStatus): Promise<void> {
    const paidAt = status === 'paid' ? new Date().toISOString() : null;
    if (isSupabaseConfigured && supabase) {
      try {
        const { error } = await supabase
          .from('asaas_invoices')
          .update({ status, paid_at: paidAt })
          .eq('id', invoiceId);
        if (!error) {
          await this.logAction(null, {
            action: 'asaas.invoice_status_updated',
            entity_type: 'asaas_invoice',
            entity_id: invoiceId,
            summary: `Boleto Asaas #${invoiceId} atualizado para ${status === 'paid' ? 'Pago' : status}`,
          });
          return;
        }
      } catch {
        // fallback local
      }
    }

    const localKey = 'gendlez_asaas_invoices_v1';
    try {
      const list = JSON.parse(localStorage.getItem(localKey) || '[]') as AsaasInvoice[];
      const target = list.find((i) => i.id === invoiceId);
      if (target) {
        target.status = status;
        target.paid_at = paidAt;
        localStorage.setItem(localKey, JSON.stringify(list));
        await this.logAction(null, {
          action: 'asaas.invoice_status_updated',
          entity_type: 'asaas_invoice',
          entity_id: invoiceId,
          summary: `Boleto Asaas #${invoiceId} (${target.provider_name}) atualizado para ${status === 'paid' ? 'Pago' : status}`,
        });
      }
    } catch {
      // ignore
    }
  },
};
