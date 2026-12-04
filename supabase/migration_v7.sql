-- =============================================================================
-- Migration v7: Sinal de 30% no Pagamento Prévio + Política de Cancelamento (24h)
-- Execute no SQL Editor do Supabase.
-- =============================================================================

alter table public.appointments
  add column if not exists deposit_cents integer not null default 0,
  add column if not exists cancelled_at timestamptz,
  add column if not exists reschedule_deadline timestamptz,
  add column if not exists credit_status text not null default 'none',
  add column if not exists rescheduled_from_id bigint references public.appointments(id) on delete set null;

alter table public.appointments drop constraint if exists appointments_credit_status_check;
alter table public.appointments
  add constraint appointments_credit_status_check
  check (credit_status in ('none', 'available', 'used', 'expired'));

alter table public.appointments drop constraint if exists appointments_payment_status_check;
alter table public.appointments
  add constraint appointments_payment_status_check
  check (payment_status in ('paid', 'unpaid', 'not_required', 'deposit_paid'));

-- Base de conhecimento da IA
update public.ai_knowledge_base
set content = 'Na tela inicial do aplicativo você escolhe o serviço, o profissional, a data e o horário. No Pagamento Prévio você paga apenas um sinal de 30% do valor do serviço via Pix ou Cartão para garantir o horário; os 70% restantes são pagos no dia do atendimento.',
    keywords = 'agendar, pagamento, pix, cartao, preco, valor, marcar, sinal, 30%, entrada'
where title = 'Como funciona o Agendamento com Pagamento Prévio';

insert into public.ai_knowledge_base (category, title, content, keywords)
select
  'Agendamento & Pagamento',
  'Política de Cancelamento e Remarcação',
  'Agendamentos com sinal pago podem ser cancelados pelo app com no mínimo 24 horas de antecedência. O sinal pago não é perdido: ele vira crédito e você tem até 24 horas após o cancelamento para remarcar outro dia ou horário aproveitando o mesmo valor. Com menos de 24h para o atendimento, ou se o prazo de remarcação terminar, entre em contato com o Studio pelo WhatsApp.',
  'cancelar, cancelamento, remarcar, reagendar, desmarcar, credito, sinal, 24 horas, reembolso'
where not exists (
  select 1 from public.ai_knowledge_base where title = 'Política de Cancelamento e Remarcação'
);
