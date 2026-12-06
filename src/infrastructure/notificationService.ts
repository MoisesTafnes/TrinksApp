import { formatDateBR, formatMoney, paidSoFarCents, type Appointment, type ClinicSettings, type StudioEvent, type User } from '../domain/types';

const NOTIFIED_PAYMENTS_KEY = 'gendlez_notified_payments_v1';
const NOTIFIED_REMINDERS_KEY = 'gendlez_notified_reminders_v1';
const NOTIFIED_EVENTS_KEY = 'gendlez_notified_events_v1';

function loadKeySet(storageKey: string): Set<string> {
  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) return new Set();
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? new Set(arr.map(String)) : new Set();
  } catch {
    return new Set();
  }
}

function saveKeySet(storageKey: string, set: Set<string>): void {
  try {
    localStorage.setItem(storageKey, JSON.stringify(Array.from(set).slice(-300)));
  } catch {
    // ignore
  }
}

export async function requestAppNotificationPermission(): Promise<NotificationPermission | 'unsupported'> {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
  if (Notification.permission === 'granted' || Notification.permission === 'denied') {
    return Notification.permission;
  }
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

export async function showAppNotification(options: {
  title: string;
  body: string;
  icon?: string | null;
  tag?: string;
}): Promise<void> {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission !== 'granted') return;

  const iconUrl = options.icon || '/logo-gendlez-v1.png';
  const badgeUrl = '/logo-gendlez-v1.png';

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg) {
        await reg.showNotification(options.title, {
          body: options.body,
          icon: iconUrl,
          badge: badgeUrl,
          tag: options.tag,
        });
        return;
      }
    }
  } catch {
    // fallback para Notification direta
  }

  try {
    new Notification(options.title, {
      body: options.body,
      icon: iconUrl,
      tag: options.tag,
    });
  } catch {
    // ignore
  }
}

/**
 * Notifica o fornecedor/profissional quando um pagamento é validado para um agendamento.
 */
export function checkAndNotifyValidatedPayments(
  user: User,
  appointments: Appointment[],
  clinic: ClinicSettings
): void {
  if (user.role !== 'admin' && user.role !== 'staff') return;
  const seen = loadKeySet(NOTIFIED_PAYMENTS_KEY);
  const firstRun = seen.size === 0;
  let changed = false;

  for (const appt of appointments) {
    if (appt.status === 'cancelled') continue;
    const isPaidOrDeposit = appt.payment_status === 'paid' || appt.payment_status === 'deposit_paid';
    if (!isPaidOrDeposit) continue;

    const key = `${appt.id}:${appt.payment_status}`;
    if (!seen.has(key)) {
      seen.add(key);
      changed = true;
      // Na primeira carga apenas registra os antigos; notifica em tempo real os novos validados
      if (!firstRun) {
        const paidCents = paidSoFarCents(appt) || appt.amount_cents || 0;
        const label = appt.payment_status === 'deposit_paid' ? 'sinal (30%)' : 'pagamento';
        void showAppNotification({
          title: `Pagamento validado · ${clinic.name || 'Gendlez'}`,
          body: `O(A) cliente ${appt.client_name} realizou o ${label} de ${appt.service_name} (${formatMoney(paidCents)}).`,
          icon: clinic.logo_url || '/logo-gendlez-v1.png',
          tag: `payment-${key}`,
        });
      }
    }
  }

  if (changed) saveKeySet(NOTIFIED_PAYMENTS_KEY, seen);
}

/**
 * Notifica o cliente 2 horas antes e 1 hora antes do horário agendado.
 */
export function checkAndNotifyClientReminders(
  user: User,
  appointments: Appointment[],
  clinic: ClinicSettings
): void {
  if (user.role !== 'client') return;
  const seen = loadKeySet(NOTIFIED_REMINDERS_KEY);
  let changed = false;
  const now = Date.now();

  for (const appt of appointments) {
    if (appt.status === 'cancelled' || appt.status === 'completed') continue;
    const startDt = new Date(`${appt.date}T${appt.start_time}:00`).getTime();
    if (!Number.isFinite(startDt)) continue;
    const diffMinutes = (startDt - now) / 60000;

    if (diffMinutes > 60 && diffMinutes <= 125) {
      const key2h = `${appt.id}:2h`;
      if (!seen.has(key2h)) {
        seen.add(key2h);
        changed = true;
        void showAppNotification({
          title: `Faltam 2 horas · ${clinic.name || 'Gendlez'}`,
          body: `Seu agendamento de ${appt.service_name} com ${appt.staff_name} é hoje às ${appt.start_time}.`,
          icon: clinic.logo_url || '/logo-gendlez-v1.png',
          tag: `reminder-${key2h}`,
        });
      }
    } else if (diffMinutes > 0 && diffMinutes <= 60) {
      const key1h = `${appt.id}:1h`;
      if (!seen.has(key1h)) {
        seen.add(key1h);
        changed = true;
        void showAppNotification({
          title: `Falta 1 hora · ${clinic.name || 'Gendlez'}`,
          body: `Seu horário de ${appt.service_name} começa às ${appt.start_time}. Esperamos por você!`,
          icon: clinic.logo_url || '/logo-gendlez-v1.png',
          tag: `reminder-${key1h}`,
        });
      }
    }
  }

  if (changed) saveKeySet(NOTIFIED_REMINDERS_KEY, seen);
}

/**
 * Notifica os clientes do fornecedor quando novos eventos são publicados.
 */
export function checkAndNotifyProviderEvents(
  user: User,
  events: StudioEvent[],
  clinic: ClinicSettings
): void {
  if (user.role !== 'client') return;
  const seen = loadKeySet(NOTIFIED_EVENTS_KEY);
  const firstRun = seen.size === 0;
  let changed = false;

  for (const ev of events) {
    if (!ev.active) continue;
    const key = String(ev.id);
    if (!seen.has(key)) {
      seen.add(key);
      changed = true;
      if (!firstRun) {
        void showAppNotification({
          title: `Novo evento · ${clinic.name || 'Gendlez'}`,
          body: `${ev.title} — ${formatDateBR(ev.event_date)} às ${ev.start_time}.`,
          icon: clinic.logo_url || '/logo-gendlez-v1.png',
          tag: `event-${key}`,
        });
      }
    }
  }

  if (changed) saveKeySet(NOTIFIED_EVENTS_KEY, seen);
}
