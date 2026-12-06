import type { ThemePalette } from '../infrastructure/themeEngine';

export type UserRole = 'super_admin' | 'admin' | 'staff' | 'client';

export function isSuperAdminRole(role?: UserRole | null): boolean {
  return role === 'super_admin';
}

export function isAdminRole(role?: UserRole | null): boolean {
  return role === 'admin' || role === 'super_admin';
}

export function isStaffOrAdminRole(role?: UserRole | null): boolean {
  return role === 'staff' || role === 'admin' || role === 'super_admin';
}

export function getRoleDisplayLabel(role: UserRole): string {
  switch (role) {
    case 'super_admin':
      return 'Super Admin';
    case 'admin':
      return 'Fornecedor de Serviço';
    case 'staff':
      return 'Colaborador';
    default:
      return 'Cliente';
  }
}

export interface User {
  id: string;
  email: string;
  name: string;
  avatar_url: string | null;
  phone: string;
  role: UserRole;
  specialty: string;
  space_slug: string;
  provider_id?: string | null;
  staff_tutorial_seen?: boolean;
  active?: boolean;
  blocked?: boolean;
  created_at: string;
}

export interface ClinicSettings {
  id: number;
  owner_id?: string | null;
  slug?: string | null;
  name: string;
  address: string;
  google_maps_url: string;
  latitude?: number | null;
  longitude?: number | null;
  provider_whatsapp: string;
  provider_name: string;
  open_hour: string;
  close_hour: string;
  theme_palette?: ThemePalette | null;
  logo_url?: string | null;
  onboarding_completed?: boolean;
  wpp_session_name?: string | null;
}

export interface Category {
  id: number;
  name: string;
  description: string;
  color: string;
  sort_order: number;
}

export interface StaffMember {
  id: string;
  email?: string;
  name: string;
  specialty: string;
  avatar_url: string | null;
  phone: string;
  provider_id?: string | null;
  service_ids?: number[];
}

export interface Service {
  id: number;
  category_id: number;
  category_name: string;
  category_color: string;
  name: string;
  description: string;
  price_cents: number;
  duration_minutes: number;
  requires_payment: boolean;
  is_evaluation: boolean;
  active: boolean;
  photos: string[];
  staff: StaffMember[];
}

export interface TimeSlot {
  start_time: string;
  end_time: string;
  available: boolean;
}

export interface AppointmentPhoto {
  id: number;
  appointment_id: number;
  phase: 'before' | 'after';
  slot_index: 1 | 2 | 3;
  file_url: string;
  uploaded_by: string;
  created_at: string;
}

export interface Appointment {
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
  deposit_cents: number;
  cancelled_at: string | null;
  reschedule_deadline: string | null;
  credit_status: 'none' | 'available' | 'used' | 'expired';
  rescheduled_from_id: number | null;
  confirmed_via_whatsapp: boolean;
  confirmed_at: string | null;
  reminder_2h_sent: boolean;
  parent_appointment_id: number | null;
  evaluation_outcome: 'rescheduled' | 'on_the_spot' | null;
  notes: string;
  created_at: string;
  client_name: string;
  client_email: string;
  client_phone: string;
  client_avatar: string | null;
  client_space_slug: string;
  service_name: string;
  duration_minutes: number;
  is_evaluation: boolean;
  requires_payment: boolean;
  category_name: string;
  category_color: string;
  staff_name: string;
  staff_specialty: string;
  staff_avatar: string | null;
  clinic_address: string;
  google_maps_url: string;
  photos: AppointmentPhoto[];
}

export interface WhatsAppMessage {
  id: number;
  recipient_role: 'client' | 'provider';
  recipient_phone: string;
  recipient_name: string;
  user_id: string | null;
  appointment_id: number | null;
  direction: 'outbound' | 'inbound';
  kind: string;
  body: string;
  delivery_status?: 'queued' | 'sent' | 'failed' | 'received';
  audio_url?: string | null;
  sent_as_audio?: boolean;
  created_at: string;
}

export interface WhatsAppAgentStatus {
  id: number;
  status: 'disconnected' | 'starting' | 'qr_ready' | 'connected';
  qr_code_base64: string | null;
  qr_updated_at: string | null;
  connected_phone: string;
  connected_name: string;
  connected_at: string | null;
  voice_enabled: boolean;
  voice_name: string;
  agent_url: string;
  requested_action: 'none' | 'connect' | 'disconnect' | 'restart';
  last_error: string;
  updated_at: string;
}

export interface AbandonedSession {
  id: number;
  client_id: string;
  visited_at: string;
  last_viewed_service_id: number | null;
  status: 'active' | 'converted' | 'completed';
  day_1_sent_at: string | null;
  day_2_sent_at: string | null;
  day_3_sent_at: string | null;
  client_name: string;
  client_phone: string;
  service_name: string | null;
}

export interface StudioEvent {
  id: number;
  title: string;
  description: string;
  event_date: string;
  start_time: string;
  end_time: string;
  location: string;
  price_cents: number;
  is_free: boolean;
  spots_total: number;
  registered_count: number;
  user_registered: boolean;
  image_url: string;
  active: boolean;
  created_at: string;
}

export interface Product {
  id: number;
  name: string;
  category: string;
  description: string;
  price_cents: number;
  stock_qty: number;
  photos: string[];
  active: boolean;
  created_at: string;
}

export interface ProductOrder {
  id: number;
  product_id: number;
  product_name: string;
  product_photo: string;
  client_id: string;
  client_name: string;
  client_phone: string;
  quantity: number;
  unit_price_cents: number;
  total_cents: number;
  payment_method: 'pix' | 'card' | 'whatsapp';
  payment_status: 'pending' | 'paid' | 'cancelled';
  delivery_mode: 'pickup' | 'delivery';
  notes: string;
  created_at: string;
}

export interface InventoryItem {
  id: number;
  provider_id?: string | null;
  name: string;
  entry_date: string;
  expiry_date: string;
  yield_remaining: number;
  linked_service_ids: number[];
  low_stock_alert_sent_at?: string | null;
  created_at: string;
}

export interface AuditLog {
  id: number;
  actor_id: string | null;
  actor_name: string;
  actor_email: string;
  actor_role: UserRole;
  action: string;
  entity_type: string;
  entity_id: string | null;
  summary: string;
  metadata: Record<string, any>;
  created_at: string;
}

// Regras de negócio: sinal do pagamento prévio e política de cancelamento
export const DEPOSIT_RATE = 0.3;
export const CANCEL_MIN_HOURS = 24;
export const RESCHEDULE_WINDOW_HOURS = 24;

export function calcDepositCents(priceCents: number): number {
  return Math.round((priceCents || 0) * DEPOSIT_RATE);
}

export function hoursUntilAppointment(appt: { date: string; start_time: string }): number {
  const start = new Date(`${appt.date}T${appt.start_time}:00`);
  return (start.getTime() - Date.now()) / 3_600_000;
}

export function getEffectiveCreditStatus(appt: {
  credit_status?: Appointment['credit_status'];
  reschedule_deadline?: string | null;
}): Appointment['credit_status'] {
  const status = appt.credit_status || 'none';
  if (status === 'available' && appt.reschedule_deadline && new Date(appt.reschedule_deadline).getTime() < Date.now()) {
    return 'expired';
  }
  return status;
}

export function paidSoFarCents(appt: Pick<Appointment, 'payment_status' | 'amount_cents' | 'deposit_cents'>): number {
  if (appt.payment_status === 'paid') return appt.amount_cents || 0;
  if (appt.payment_status === 'deposit_paid') return appt.deposit_cents || 0;
  return 0;
}

export function formatDateTimeBR(iso: string): string {
  const d = new Date(iso);
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')} às ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export function formatMoney(cents: number): string {
  return (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

export function formatDateBR(dateStr: string): string {
  const [y, m, d] = dateStr.split('-');
  if (!y || !m || !d) return dateStr;
  return `${d}/${m}/${y}`;
}

export type AsaasInvoiceStatus = 'pending' | 'paid' | 'overdue' | 'cancelled';

export interface AsaasInvoice {
  id: number;
  provider_id: string | null;
  provider_name: string;
  provider_email: string;
  asaas_payment_id: string;
  reference_month: string; // YYYY-MM
  amount_cents: number;
  due_date: string; // YYYY-MM-DD
  status: AsaasInvoiceStatus;
  boleto_url: string;
  digitable_line: string;
  paid_at: string | null;
  created_at: string;
}
