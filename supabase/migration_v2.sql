-- Studio Beleza WB (Walkiane Buàrque) — Migração incremental v2
-- Execute este script no SQL Editor do Supabase caso já tenha rodado o schema.sql anterior.

alter table public.clinic_settings
  add column if not exists theme_palette jsonb;

alter table public.services
  add column if not exists photos jsonb not null default '[]'::jsonb;

update public.clinic_settings
set
  name = case
    when name = 'Studio Essence — Estética & Bem-Estar' then 'WB — Studio Beleza Walkiane Buàrque'
    else name
  end,
  theme_palette = coalesce(
    theme_palette,
    '{
      "preset_id": "wb-champagne",
      "name": "WB Ouro Champagne & Ônix",
      "brand_dark": "#14110F",
      "brand_mid": "#2E2218",
      "brand_primary": "#C59B5F",
      "brand_accent": "#9A723A",
      "bg_color": "#FBF7F0",
      "surface_color": "#FFFFFF",
      "border_color": "#E8DAC6",
      "text_color": "#1C1814"
    }'::jsonb
  )
where id = 1;

update public.services
set photos = '["/poc/fiber-brow.jpg","/poc/skincare-wb.jpg","/poc/restauracao-fios.jpg","/poc/wb-studio-card.png"]'::jsonb
where jsonb_array_length(coalesce(photos, '[]'::jsonb)) < 4;

do $$
declare
  cat_eval bigint;
  cat_facial bigint;
  cat_harm bigint;
  camila_id uuid;
  rafael_id uuid;
  s_id bigint;
begin
  select id into cat_eval from public.categories where name = 'Avaliação' limit 1;
  select id into cat_facial from public.categories where name = 'Estética Facial' limit 1;
  select id into cat_harm from public.categories where name = 'Harmonização' limit 1;
  select id into camila_id from public.profiles where role = 'staff' order by created_at asc limit 1;
  select id into rafael_id from public.profiles where role = 'staff' order by created_at desc limit 1;

  if cat_harm is not null and not exists (select 1 from public.services where name = 'Fiber Brow — Nano Fio Coreano') then
    insert into public.services (category_id, name, description, price_cents, duration_minutes, requires_payment, is_evaluation, active, photos)
    values (
      cat_harm,
      'Fiber Brow — Nano Fio Coreano',
      'Efeito natural das sobrancelhas com tecnologia coreana, preenchimento fio a fio e beleza em harmonia.',
      58000,
      90,
      true,
      false,
      true,
      '["/poc/fiber-brow.jpg","/poc/wb-studio-card.png","/poc/skincare-wb.jpg","/poc/restauracao-fios.jpg"]'::jsonb
    )
    returning id into s_id;
    if camila_id is not null then
      insert into public.service_staff (service_id, staff_id) values (s_id, camila_id) on conflict do nothing;
    end if;
  end if;

  if cat_facial is not null and not exists (select 1 from public.services where name = 'Cuidado Avançado com a Pele WB') then
    insert into public.services (category_id, name, description, price_cents, duration_minutes, requires_payment, is_evaluation, active, photos)
    values (
      cat_facial,
      'Cuidado Avançado com a Pele WB',
      'Renovação da pele, hidratação profunda e proteção avançada com protocolos personalizados.',
      28000,
      60,
      true,
      false,
      true,
      '["/poc/skincare-wb.jpg","/poc/wb-studio-card.png","/poc/fiber-brow.jpg","/poc/restauracao-fios.jpg"]'::jsonb
    )
    returning id into s_id;
    if camila_id is not null then
      insert into public.service_staff (service_id, staff_id) values (s_id, camila_id) on conflict do nothing;
    end if;
  end if;

  if cat_eval is not null and not exists (select 1 from public.services where name = 'Restauração dos Fios — Brows Day 5D') then
    insert into public.services (category_id, name, description, price_cents, duration_minutes, requires_payment, is_evaluation, active, photos)
    values (
      cat_harm,
      'Restauração dos Fios — Brows Day 5D',
      'Tecnologia avançada para estimular o crescimento e recuperar sobrancelhas, cabelos e barba.',
      42000,
      60,
      true,
      false,
      true,
      '["/poc/restauracao-fios.jpg","/poc/wb-studio-card.png","/poc/fiber-brow.jpg","/poc/skincare-wb.jpg"]'::jsonb
    )
    returning id into s_id;
    if rafael_id is not null then
      insert into public.service_staff (service_id, staff_id) values (s_id, rafael_id) on conflict do nothing;
    end if;
  end if;
end $$;
