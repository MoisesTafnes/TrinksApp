import {
  formatMoney,
  type AbandonedSession,
  type Appointment,
  type AppointmentPhoto,
  type Category,
  type ClinicSettings,
  type Service,
  type StaffMember,
  type TimeSlot,
  type User,
  type WhatsAppAgentStatus,
  type WhatsAppMessage,
} from '../types';
import { isSupabaseConfigured, supabase } from './supabase';
import { DEFAULT_THEME_PALETTE, POC_BRAND_IMAGES } from './theme';

const LOCAL_DB_KEY = 'wall_studio_local_db_v2';
const LOCAL_USER_KEY = 'wall_studio_local_user_id';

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
    payment_status: 'paid' | 'unpaid' | 'not_required';
    payment_method: 'pix' | 'card' | null;
    amount_cents: number;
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
  nextId: number;
}

function getTomorrow(): string {
  const d = new Date(Date.now() + 24 * 60 * 60 * 1000);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function createInitialLocalStore(): LocalStore {
  const now = new Date().toISOString();
  const tomorrow = getTomorrow();

  return {
    nextId: 100,
    clinic: {
      id: 1,
      name: 'WB — Studio Beleza Walkiane Buàrque',
      address: 'Av. Paulista, 1578 - Bela Vista, São Paulo - SP, 01310-200',
      google_maps_url:
        'https://www.google.com/maps/search/?api=1&query=Av.+Paulista,+1578+-+Bela+Vista,+Sao+Paulo+-+SP',
      provider_whatsapp: '+55 11 99999-0001',
      provider_name: 'Walkiane Buàrque (Prestador)',
      open_hour: '08:00',
      close_hour: '19:00',
      theme_palette: DEFAULT_THEME_PALETTE,
    },
    profiles: [
      {
        id: 'admin-1',
        email: 'admin@studioessence.com.br',
        name: 'Mariana Costa',
        avatar_url: 'https://api.dicebear.com/9.x/initials/svg?seed=Mariana+Costa&backgroundColor=0f172a',
        phone: '+55 11 99999-0001',
        role: 'admin',
        specialty: 'Gestão & Coordenação Clínica',
        space_slug: 'admin-studio-essence',
        created_at: now,
      },
      {
        id: 'staff-1',
        email: 'camila.silva@studioessence.com.br',
        name: 'Dra. Camila Silva',
        avatar_url: 'https://api.dicebear.com/9.x/initials/svg?seed=Camila+Silva&backgroundColor=059669',
        phone: '+55 11 99999-0002',
        role: 'staff',
        specialty: 'Esteticista Facial & Corporal',
        space_slug: 'staff-camila-silva',
        created_at: now,
      },
      {
        id: 'staff-2',
        email: 'rafael.mendes@studioessence.com.br',
        name: 'Dr. Rafael Mendes',
        avatar_url: 'https://api.dicebear.com/9.x/initials/svg?seed=Rafael+Mendes&backgroundColor=4f46e5',
        phone: '+55 11 99999-0003',
        role: 'staff',
        specialty: 'Biomédico Esteta & Harmonização',
        space_slug: 'staff-rafael-mendes',
        created_at: now,
      },
      {
        id: 'client-1',
        email: 'ana.oliveira@gmail.com',
        name: 'Ana Oliveira',
        avatar_url: 'https://api.dicebear.com/9.x/initials/svg?seed=Ana+Oliveira&backgroundColor=0284c7',
        phone: '+55 11 98888-1111',
        role: 'client',
        specialty: '',
        space_slug: 'espaco-ana-oliveira',
        created_at: now,
      },
      {
        id: 'client-2',
        email: 'lucas.pereira@gmail.com',
        name: 'Lucas Pereira',
        avatar_url: 'https://api.dicebear.com/9.x/initials/svg?seed=Lucas+Pereira&backgroundColor=7c3aed',
        phone: '+55 11 97777-2222',
        role: 'client',
        specialty: '',
        space_slug: 'espaco-lucas-pereira',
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
    services: [
      {
        id: 1,
        category_id: 1,
        name: 'Avaliação Presencial Completa',
        description: 'Análise facial e de fios presencial para definir o melhor protocolo personalizado sem custo.',
        price_cents: 0,
        duration_minutes: 30,
        requires_payment: false,
        is_evaluation: true,
        active: true,
        photos: [...POC_BRAND_IMAGES],
        staff_ids: ['staff-1', 'staff-2'],
      },
      {
        id: 2,
        category_id: 4,
        name: 'Fiber Brow — Nano Fio Coreano',
        description: 'Efeito natural das sobrancelhas com tecnologia coreana, preenchimento natural dos fios e autoestima em harmonia.',
        price_cents: 58000,
        duration_minutes: 90,
        requires_payment: true,
        is_evaluation: false,
        active: true,
        photos: ['/poc/fiber-brow.jpg', '/poc/wb-studio-card.png', '/poc/skincare-wb.jpg', '/poc/restauracao-fios.jpg'],
        staff_ids: ['staff-1', 'staff-2'],
      },
      {
        id: 3,
        category_id: 2,
        name: 'Cuidado Avançado com a Pele WB',
        description: 'Renovação da pele, hidratação profunda e proteção avançada com protocolos personalizados.',
        price_cents: 28000,
        duration_minutes: 60,
        requires_payment: true,
        is_evaluation: false,
        active: true,
        photos: ['/poc/skincare-wb.jpg', '/poc/wb-studio-card.png', '/poc/fiber-brow.jpg', '/poc/restauracao-fios.jpg'],
        staff_ids: ['staff-1'],
      },
      {
        id: 4,
        category_id: 4,
        name: 'Restauração dos Fios — Brows Day 5D',
        description: 'Tecnologia avançada para estimular o crescimento e recuperar sobrancelhas, cabelos e barba.',
        price_cents: 42000,
        duration_minutes: 60,
        requires_payment: true,
        is_evaluation: false,
        active: true,
        photos: ['/poc/restauracao-fios.jpg', '/poc/wb-studio-card.png', '/poc/fiber-brow.jpg', '/poc/skincare-wb.jpg'],
        staff_ids: ['staff-2'],
      },
      {
        id: 5,
        category_id: 3,
        name: 'Drenagem Linfática',
        description: 'Massagem terapêutica para redução de retenção de líquidos e bem-estar.',
        price_cents: 15000,
        duration_minutes: 60,
        requires_payment: true,
        is_evaluation: false,
        active: true,
        photos: ['/poc/skincare-wb.jpg', '/poc/wb-studio-card.png', '/poc/restauracao-fios.jpg', '/poc/fiber-brow.jpg'],
        staff_ids: ['staff-1'],
      },
    ],
    appointments: [
      {
        id: 1,
        client_id: 'client-1',
        service_id: 1,
        staff_id: 'staff-1',
        date: tomorrow,
        start_time: '10:00',
        end_time: '10:30',
        type: 'evaluation',
        execution_mode: 'scheduled',
        status: 'pending_confirmation',
        payment_status: 'not_required',
        payment_method: null,
        amount_cents: 0,
        confirmed_via_whatsapp: false,
        confirmed_at: null,
        reminder_2h_sent: false,
        parent_appointment_id: null,
        evaluation_outcome: null,
        notes: 'Avaliação inicial para protocolo facial',
        created_at: now,
      },
      {
        id: 2,
        client_id: 'client-2',
        service_id: 2,
        staff_id: 'staff-2',
        date: tomorrow,
        start_time: '14:00',
        end_time: '15:00',
        type: 'paid',
        execution_mode: 'scheduled',
        status: 'confirmed',
        payment_status: 'paid',
        payment_method: 'pix',
        amount_cents: 18000,
        confirmed_via_whatsapp: true,
        confirmed_at: now,
        reminder_2h_sent: false,
        parent_appointment_id: null,
        evaluation_outcome: null,
        notes: 'Pagamento antecipado via Pix confirmado',
        created_at: now,
      },
    ],
    photos: [],
    abandoned_sessions: [],
    whatsapp_messages: [
      {
        id: 1,
        recipient_role: 'client',
        recipient_phone: '+55 11 98888-1111',
        recipient_name: 'Ana Oliveira',
        user_id: 'client-1',
        appointment_id: 1,
        direction: 'outbound',
        kind: 'booking_client',
        body: `Olá Ana! ✨ Sua Avaliação Presencial Completa foi pré-agendada para ${tomorrow} das 10:00 às 10:30 com Dra. Camila Silva.\n📍 Google Maps: https://www.google.com/maps/search/?api=1&query=Av.+Paulista,+1578+-+Bela+Vista,+Sao+Paulo+-+SP\n\nResponda CONFIRMAR para confirmar seu comparecimento.`,
        created_at: now,
      },
      {
        id: 2,
        recipient_role: 'provider',
        recipient_phone: '+55 11 99999-0001',
        recipient_name: 'Mariana Costa (Prestador)',
        user_id: null,
        appointment_id: 1,
        direction: 'outbound',
        kind: 'booking_provider',
        body: `📋 Nova Agenda (Avaliação Presencial)\nCliente: Ana Oliveira (+55 11 98888-1111)\nServiço: Avaliação Presencial Completa\nResponsável: Dra. Camila Silva\nHorário: ${tomorrow} • 10:00 às 10:30`,
        delivery_status: 'queued',
        sent_as_audio: false,
        created_at: now,
      },
    ],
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
  };
}

async function fetchLiveWppStatus(agentUrl?: string): Promise<Partial<WhatsAppAgentStatus> | null> {
  const candidates = Array.from(
    new Set([agentUrl?.trim(), '/wpp-api'].filter((v): v is string => Boolean(v)))
  );

  for (const base of candidates) {
    const clean = base.replace(/\/$/, '');
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 3500);
      const res = await fetch(`${clean}/status`, { signal: controller.signal });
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
  agentUrl?: string
): Promise<Partial<WhatsAppAgentStatus> | null> {
  const candidates = Array.from(
    new Set([agentUrl?.trim(), '/wpp-api'].filter((v): v is string => Boolean(v)))
  );
  for (const base of candidates) {
    const clean = base.replace(/\/$/, '');
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 4500);
      const res = await fetch(`${clean}${path}`, {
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
  };
}) {
  const { clinic, client, staff, service, appointment } = params;
  const firstName = client.name.split(' ')[0];

  const clientBody =
    appointment.type === 'evaluation'
      ? `Olá ${firstName}! ✨ Recebemos seu agendamento de *${service.name}* (Avaliação Presencial gratuita) na ${clinic.name}.\n\n📅 Data: ${appointment.date}\n⏰ Horário: ${appointment.start_time} às ${appointment.end_time}\n👩‍⚕️ Responsável: ${staff.name}\n📍 Endereço: ${clinic.address}\n🗺️ Google Maps: ${clinic.google_maps_url}\n\nPara confirmar sua presença no sistema, responda *CONFIRMAR*.`
      : `Olá ${firstName}! ✨ Seu agendamento de *${service.name}* na ${clinic.name} foi registrado!\n\n📅 Data: ${appointment.date}\n⏰ Horário: ${appointment.start_time} às ${appointment.end_time}\n👩‍⚕️ Responsável: ${staff.name}\n💳 Pagamento: ${appointment.payment_status === 'paid' ? `Pago (${formatMoney(appointment.amount_cents)})` : formatMoney(appointment.amount_cents)}\n📍 Endereço: ${clinic.address}\n\nPara confirmar seu comparecimento, responda *CONFIRMAR*.`;

  const providerBody = `📋 *Novo Agendamento Recebido*\nCliente: ${client.name} (${client.phone || 'Sem WhatsApp'})\nTipo: ${appointment.type === 'evaluation' ? 'Avaliação Presencial (Sem pagamento)' : 'Agendamento com Pagamento Prévio'}\nCategoria: ${service.category_name}\nServiço: ${service.name}\nResponsável: ${staff.name}\nData/Hora: ${appointment.date} • ${appointment.start_time} às ${appointment.end_time}\nValor: ${appointment.type === 'evaluation' ? 'Gratuito' : formatMoney(appointment.amount_cents)}`;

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
      if (!authUser) return null;
      const { data: profile } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', authUser.id)
        .maybeSingle();
      return (profile as User | null) || null;
    }

    const id = localStorage.getItem(LOCAL_USER_KEY);
    if (!id) return null;
    return getLocalStore().profiles.find((p) => p.id === id) || null;
  },

  async listDemoAccounts(): Promise<User[]> {
    if (isSupabaseConfigured) return [];
    return getLocalStore().profiles;
  },

  async signInWithGoogle(): Promise<void> {
    if (!isSupabaseConfigured || !supabase) {
      throw new Error('Configure VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY para usar o Google OAuth do Supabase.');
    }
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: window.location.origin,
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
    if (error) throw new Error(error.message);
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
      user = {
        id: `client-${Date.now()}`,
        email: cleanEmail,
        name: displayName,
        avatar_url: `https://api.dicebear.com/9.x/initials/svg?seed=${encodeURIComponent(displayName)}&backgroundColor=059669`,
        phone: (payload.phone || '').trim(),
        role: 'client',
        specialty: '',
        space_slug: makeSlug(displayName, cleanEmail),
        created_at: new Date().toISOString(),
      };
      store.profiles.push(user);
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
    return user;
  },

  async updateUserProfile(userId: string, updates: { name?: string; phone?: string }): Promise<User> {
    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase
        .from('profiles')
        .update(updates)
        .eq('id', userId)
        .select('*')
        .single();
      if (error) throw new Error(error.message);
      return data as User;
    }

    const store = getLocalStore();
    const user = store.profiles.find((p) => p.id === userId);
    if (!user) throw new Error('Usuário não encontrado.');
    if (updates.name !== undefined) user.name = updates.name;
    if (updates.phone !== undefined) user.phone = updates.phone;
    saveLocalStore(store);
    return user;
  },

  async signOut(): Promise<void> {
    if (isSupabaseConfigured && supabase) {
      await supabase.auth.signOut();
      return;
    }
    localStorage.removeItem(LOCAL_USER_KEY);
  },

  // ---------------- CLINIC & CATALOG ----------------
  async getClinic(): Promise<ClinicSettings> {
    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase.from('clinic_settings').select('*').eq('id', 1).single();
      if (error) throw new Error(error.message);
      return data as ClinicSettings;
    }
    return getLocalStore().clinic;
  },

  async updateClinic(payload: Partial<ClinicSettings>): Promise<ClinicSettings> {
    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase
        .from('clinic_settings')
        .update(payload)
        .eq('id', 1)
        .select('*')
        .single();
      if (error) throw new Error(error.message);
      return data as ClinicSettings;
    }
    const store = getLocalStore();
    store.clinic = { ...store.clinic, ...payload };
    saveLocalStore(store);
    return store.clinic;
  },

  async getCategories(): Promise<Category[]> {
    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase
        .from('categories')
        .select('*')
        .order('sort_order', { ascending: true })
        .order('id', { ascending: true });
      if (error) throw new Error(error.message);
      return (data || []) as Category[];
    }
    return [...getLocalStore().categories].sort((a, b) => a.sort_order - b.sort_order);
  },

  async createCategory(payload: { name: string; description: string; color: string }): Promise<Category> {
    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase
        .from('categories')
        .insert({ ...payload, sort_order: 10 })
        .select('*')
        .single();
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

  async getStaff(): Promise<StaffMember[]> {
    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase
        .from('profiles')
        .select('id, email, name, specialty, avatar_url, phone')
        .eq('role', 'staff')
        .order('name', { ascending: true });
      if (error) throw new Error(error.message);
      return (data || []) as StaffMember[];
    }
    return getLocalStore().profiles.filter((p) => p.role === 'staff');
  },

  async createStaff(payload: {
    name: string;
    email: string;
    phone: string;
    specialty: string;
  }): Promise<StaffMember> {
    const cleanEmail = payload.email.trim().toLowerCase();
    const avatar = `https://api.dicebear.com/9.x/initials/svg?seed=${encodeURIComponent(payload.name)}&backgroundColor=059669`;

    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase
        .from('profiles')
        .insert({
          email: cleanEmail,
          name: payload.name.trim(),
          phone: payload.phone.trim(),
          specialty: payload.specialty.trim() || 'Especialista',
          avatar_url: avatar,
          role: 'staff',
          space_slug: makeSlug(payload.name, cleanEmail),
        })
        .select('id, email, name, specialty, avatar_url, phone')
        .single();
      if (error) throw new Error(error.message);
      return data as StaffMember;
    }

    const store = getLocalStore();
    const staff: User = {
      id: `staff-${++store.nextId}`,
      email: cleanEmail,
      name: payload.name.trim(),
      phone: payload.phone.trim(),
      specialty: payload.specialty.trim() || 'Especialista',
      avatar_url: avatar,
      role: 'staff',
      space_slug: makeSlug(payload.name, cleanEmail),
      created_at: new Date().toISOString(),
    };
    store.profiles.push(staff);
    saveLocalStore(store);
    return staff;
  },

  async getServices(): Promise<Service[]> {
    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase
        .from('services')
        .select(
          `*,
           categories(name, color),
           service_staff(profiles(id, email, name, specialty, avatar_url, phone))`
        )
        .eq('active', true)
        .order('id', { ascending: true });
      if (error) throw new Error(error.message);

      return (data || []).map((row: any) => ({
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
        photos: Array.isArray(row.photos) && row.photos.length > 0 ? row.photos : [...POC_BRAND_IMAGES],
        staff: (row.service_staff || []).map((ss: any) => ss.profiles).filter(Boolean),
      }));
    }

    const store = getLocalStore();
    return store.services
      .filter((s) => s.active)
      .map((s) => {
        const cat = store.categories.find((c) => c.id === s.category_id);
        const staff = store.profiles.filter((p) => p.role === 'staff' && s.staff_ids.includes(p.id));
        return {
          ...s,
          photos: Array.isArray(s.photos) && s.photos.length > 0 ? s.photos : [...POC_BRAND_IMAGES],
          category_name: cat?.name || 'Geral',
          category_color: cat?.color || '#C59B5F',
          staff,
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
    }
  ): Promise<void> {
    const cleanPhotos = (payload.photos || []).map((p) => p.trim()).filter(Boolean);
    if (cleanPhotos.length < 4) {
      throw new Error(`Cada serviço deve ter no mínimo 4 fotos cadastradas (atual: ${cleanPhotos.length}/4).`);
    }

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
        const { data, error } = await supabase
          .from('services')
          .insert({
            name: payload.name,
            description: payload.description,
            category_id: payload.category_id,
            price_cents: payload.is_evaluation ? 0 : payload.price_cents,
            duration_minutes: payload.duration_minutes,
            is_evaluation: payload.is_evaluation,
            requires_payment: !payload.is_evaluation,
            photos: cleanPhotos,
            active: true,
          })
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
    const clinic = await this.getClinic();
    const services = await this.getServices();
    const service = services.find((s) => s.id === serviceId);
    if (!service) return [];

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
    const duration = service.duration_minutes;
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
  async getAppointments(user: User): Promise<Appointment[]> {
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
      }

      const [{ data, error }, clinic] = await Promise.all([query, this.getClinic()]);
      if (error) throw new Error(error.message);

      return (data || []).map((row: any) => ({
        ...row,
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
          payment_status: bookingType === 'evaluation' ? 'not_required' : 'paid',
          payment_method: bookingType === 'paid' ? payload.paymentMethod || 'pix' : null,
          amount_cents: bookingType === 'evaluation' ? 0 : service.price_cents,
          notes: (payload.notes || '').trim(),
        })
        .select('*')
        .single();
      if (error) throw new Error(error.message);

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
      payment_status: (bookingType === 'evaluation' ? 'not_required' : 'paid') as 'paid' | 'not_required',
      payment_method: bookingType === 'paid' ? payload.paymentMethod || 'pix' : null,
      amount_cents: bookingType === 'evaluation' ? 0 : service.price_cents,
      confirmed_via_whatsapp: false,
      confirmed_at: null,
      reminder_2h_sent: false,
      parent_appointment_id: null,
      evaluation_outcome: null,
      notes: (payload.notes || '').trim(),
      created_at: new Date().toISOString(),
    };
    store.appointments.push(appt);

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
    const list = await this.getAppointments(user);
    return list.find((a) => a.id === apptId)!;
  },

  async cancelAppointment(id: number): Promise<void> {
    if (isSupabaseConfigured && supabase) {
      const { error } = await supabase.from('appointments').update({ status: 'cancelled' }).eq('id', id);
      if (error) throw new Error(error.message);
      return;
    }
    const store = getLocalStore();
    const appt = store.appointments.find((a) => a.id === id);
    if (appt) appt.status = 'cancelled';
    saveLocalStore(store);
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
      const updatedList = await this.getAppointments(user);
      return updatedList.find((a) => a.id === appointmentId)!;
    }

    const store = getLocalStore();
    const row = store.appointments.find((a) => a.id === appointmentId);
    if (row) row.status = 'completed';
    saveLocalStore(store);
    const updatedList = await this.getAppointments(user);
    return updatedList.find((a) => a.id === appointmentId)!;
  },

  // ---------------- WPPCONNECT REAL AGENT & AUDIO ----------------
  async getWhatsAppAgentStatus(): Promise<WhatsAppAgentStatus> {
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
      const { data, error } = await supabase
        .from('whatsapp_agent_status')
        .select('*')
        .eq('id', 1)
        .maybeSingle();
      if (!error && data) {
        base = data as WhatsAppAgentStatus;
      } else if (error) {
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
    const live = await fetchLiveWppStatus(base.agent_url);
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
    patch: Partial<Pick<WhatsAppAgentStatus, 'voice_enabled' | 'voice_name' | 'agent_url'>>
  ): Promise<WhatsAppAgentStatus> {
    await callLiveWppEndpoint('/config', 'POST', patch, patch.agent_url);

    if (isSupabaseConfigured && supabase) {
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
    directAgentUrl?: string
  ): Promise<WhatsAppAgentStatus> {
    const live = await callLiveWppEndpoint(`/${action}`, 'POST', undefined, directAgentUrl);

    if (isSupabaseConfigured && supabase) {
      const nextStatus = live?.status || (action === 'disconnect' ? 'disconnected' : 'starting');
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
};
