-- Studio Beleza WB — Migração v4: Base de Conhecimento Categorizada para o Agente de IA (`wb-ai-agent`)
-- Execute este script no SQL Editor do seu projeto Supabase.

create table if not exists public.ai_knowledge_base (
  id bigserial primary key,
  category text not null,
  title text not null,
  content text not null,
  keywords text not null default '',
  active boolean not null default true,
  created_at timestamptz not null default now()
);

alter table public.ai_knowledge_base enable row level security;

drop policy if exists "ai_kb_read_auth" on public.ai_knowledge_base;
create policy "ai_kb_read_auth" on public.ai_knowledge_base
  for select using (auth.uid() is not null);

drop policy if exists "ai_kb_admin_write" on public.ai_knowledge_base;
create policy "ai_kb_admin_write" on public.ai_knowledge_base
  for all using (public.is_admin()) with check (public.is_admin());

do $$
begin
  if (select count(*) from public.ai_knowledge_base) = 0 then
    insert into public.ai_knowledge_base (category, title, content, keywords) values
      ('Sobrancelhas & Fiber Brow', 'O que é o Fiber Brow (Nano Fio Coreano)', 'O Fiber Brow é uma técnica avançada de micropigmentação com nano fios usando tecnologia coreana. Proporciona efeito ultra natural, preenchimento delicado dos fios, alta precisão e harmonia facial sem aspecto marcado. Duração média do atendimento: 90 minutos.', 'fiber brow, sobrancelha, nano fio, coreano, fio a fio, natural'),
      ('Sobrancelhas & Fiber Brow', 'Indicações do Fiber Brow', 'Indicado para quem tem falhas nas sobrancelhas, fios ralos, assimetria ou deseja realçar o olhar mantendo aparência natural. Antes do procedimento, realizamos registro fotográfico de antes e depois e desenho personalizado.', 'falha, sobrancelha, indicacao, assimetria, olhar'),
      ('Cuidados com a Pele', 'Protocolos de Skincare WB (Pele)', 'No Studio Beleza Walkiane Buàrque oferecemos tratamentos de renovação celular, hidratação profunda, proteção avançada e protocolos personalizados com ativos como CB2 Glicolic, Espuma Adstringente Nutritiva, Peeling Nutrigreen, Face Fusion, PDRN e GHK-Cu.', 'pele, skincare, peeling, nutrigreen, pdrn, ghk-cu, hidratacao, limpeza, facial'),
      ('Cuidados com a Pele', 'Benefícios da Renovação Facial', 'Os protocolos faciais melhoram textura, viço, controle de oleosidade, manchas leves e luminosidade imediata, com duração média de 60 minutos e acompanhamento profissional.', 'beneficios, facial, renovacao, manchas, oleosidade, luminosidade'),
      ('Restauração dos Fios', 'Restauração dos Fios — Brows Day 5D', 'Tratamento especializado para estimular o crescimento e fortalecer fios de sobrancelhas, cabelos e barba utilizando o protocolo Brows Day 5D, Brows Blend e Brows 360°, promovendo fios mais vivos, fortes e saudáveis com resultados naturais.', 'restauracao, fios, queda, crescimento, cabelo, barba, brows day, 5d, 360'),
      ('Restauração dos Fios', 'Quem pode fazer Restauração Capilar e de Sobrancelhas', 'Homens e mulheres com afinamento, queda ou falhas em sobrancelhas, entradas capilares ou barba. Na avaliação presencial definimos o número de sessões ideal.', 'homens, mulheres, calvicie, entradas, barba, sessoes'),
      ('Agendamento & Pagamento', 'Como funciona o Agendamento com Pagamento Prévio', 'Na tela inicial do aplicativo você escolhe o serviço, seleciona o profissional responsável, escolhe data e horário (com início e fim exatos) e finaliza com pagamento prévio via Pix ou Cartão.', 'agendar, pagamento, pix, cartao, preco, valor, marcar'),
      ('Agendamento & Pagamento', 'Como funciona a Avaliação Presencial Gratuita', 'A Avaliação Presencial não exige pagamento prévio. Você marca data e horário pelo app, vê nosso endereço completo com link direto para o Google Maps e passa pela análise presencial. Após a avaliação, o profissional pode agendar o procedimento ou iniciar na hora.', 'avaliacao, gratuita, gratis, sem pagamento, presencial'),
      ('Localização & Horários', 'Endereço e Horário de Funcionamento', 'Estamos localizados na Av. Paulista, 1578 - Bela Vista, São Paulo - SP. Atendemos de segunda a sábado das 08:00 às 19:00. O link do Google Maps fica visível no aplicativo e nas mensagens de confirmação.', 'endereco, onde fica, localizacao, maps, google maps, horario, abre, fecha'),
      ('WhatsApp & Confirmação', 'Confirmação de Comparecimento e Lembrete 2h', 'Logo após o agendamento, enviamos uma mensagem automática no WhatsApp. Basta responder CONFIRMAR para confirmar sua presença no sistema. No dia do atendimento, enviamos um lembrete 2 horas antes do horário marcado.', 'confirmar, confirmacao, whatsapp, lembrete, 2 horas'),
      ('Pós-Procedimento & FAQ', 'Cuidados após Fiber Brow e Restauração dos Fios', 'Nas primeiras 48 horas após Fiber Brow, evite molhar em excesso, sauna, piscina, sol direto e uso de ácidos ou maquiagem na região. Siga as orientações passadas pela especialista para máxima fixação.', 'pos, cuidado, depois, molhar, sol, piscina, acido, maquiagem'),
      ('Pós-Procedimento & FAQ', 'Registro Fotográfico Antes e Depois', 'Todo procedimento conta com registro fotográfico profissional de 3 fotos antes e 3 fotos depois para acompanhar sua evolução com segurança e transparência.', 'fotos, antes, depois, registro, acompanhamento');
  end if;
end $$;
