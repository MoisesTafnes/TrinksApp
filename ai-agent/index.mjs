import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import cors from 'cors';
import { createClient } from '@supabase/supabase-js';
import { DEFAULT_KNOWLEDGE } from './knowledge-default.mjs';
import { synthesizeGestVezVoice } from './tts.mjs';

const PORT = Number(process.env.PORT || 3006);
const DATA_DIR = path.join(process.cwd(), 'data');
const KB_FILE = path.join(DATA_DIR, 'knowledge.json');
const CONFIG_FILE = path.join(DATA_DIR, 'ai-config.json');

fs.mkdirSync(DATA_DIR, { recursive: true });

const SUPABASE_URL = (process.env.SUPABASE_URL || '').trim();
const SUPABASE_SERVICE_ROLE_KEY = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
const supabase =
  SUPABASE_URL && SUPABASE_SERVICE_ROLE_KEY
    ? createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)
    : null;

function readConfig() {
  let saved = {};
  if (fs.existsSync(CONFIG_FILE)) {
    try {
      saved = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8'));
    } catch {
      saved = {};
    }
  }
  return {
    geminiApiKey: String(saved.geminiApiKey || process.env.GEMINI_API_KEY || '').trim(),
    voiceName: String(saved.voiceName || process.env.WPP_VOICE_NAME || 'pt-BR-FranciscaNeural').trim(),
    personaPrompt: String(
      saved.personaPrompt ||
        'Você é a assistente oficial do WB Studio Beleza Walkiane Buàrque. Seja acolhedora, clara, objetiva e responda sempre em Português do Brasil.'
    ).trim(),
  };
}

function writeConfig(patch) {
  const current = readConfig();
  const next = { ...current, ...patch };
  fs.writeFileSync(CONFIG_FILE, JSON.stringify(next, null, 2), 'utf8');
  return next;
}

function readLocalKnowledge() {
  if (!fs.existsSync(KB_FILE)) {
    fs.writeFileSync(KB_FILE, JSON.stringify(DEFAULT_KNOWLEDGE, null, 2), 'utf8');
    return [...DEFAULT_KNOWLEDGE];
  }
  try {
    const list = JSON.parse(fs.readFileSync(KB_FILE, 'utf8'));
    return Array.isArray(list) && list.length > 0 ? list : [...DEFAULT_KNOWLEDGE];
  } catch {
    return [...DEFAULT_KNOWLEDGE];
  }
}

function writeLocalKnowledge(list) {
  fs.writeFileSync(KB_FILE, JSON.stringify(list, null, 2), 'utf8');
}

async function getKnowledgeBase() {
  if (supabase) {
    try {
      const { data, error } = await supabase
        .from('ai_knowledge_base')
        .select('*')
        .eq('active', true)
        .order('category', { ascending: true })
        .order('id', { ascending: true });
      if (!error && Array.isArray(data) && data.length > 0) {
        return data;
      }
    } catch {
      // fallback para arquivo local
    }
  }
  return readLocalKnowledge().filter((item) => item.active !== false);
}

function normalizeStr(s) {
  return String(s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function searchKnowledge(entries, query) {
  const normQuery = normalizeStr(query);
  const tokens = normQuery.split(/[^a-z0-9]+/).filter((t) => t.length >= 2);
  if (tokens.length === 0) return entries.slice(0, 3);

  const scored = entries.map((entry) => {
    const cat = normalizeStr(entry.category);
    const title = normalizeStr(entry.title);
    const keywords = normalizeStr(entry.keywords);
    const content = normalizeStr(entry.content);
    let score = 0;

    for (const token of tokens) {
      if (keywords.includes(token)) score += 6;
      if (title.includes(token)) score += 5;
      if (cat.includes(token)) score += 4;
      if (content.includes(token)) score += 2;
    }
    return { entry, score };
  });

  scored.sort((a, b) => b.score - a.score);
  const top = scored.filter((s) => s.score > 0).slice(0, 4).map((s) => s.entry);
  return top.length > 0 ? top : entries.slice(0, 3);
}

async function getLiveClinicAndServicesContext(providerId = '') {
  let clinic = {
    name: 'Gendlez',
    address: 'Av. Paulista, 1578 - Bela Vista, São Paulo - SP',
    google_maps_url:
      'https://www.google.com/maps/search/?api=1&query=Av.+Paulista,+1578+-+Bela+Vista,+Sao+Paulo+-+SP',
    open_hour: '08:00',
    close_hour: '19:00',
  };
  let servicesText = '';

  if (supabase) {
    try {
      let clinicQuery = supabase.from('clinic_settings').select('*');
      clinicQuery = providerId && providerId !== 'default'
        ? clinicQuery.eq('owner_id', providerId)
        : clinicQuery.eq('id', 1);

      let svcQuery = supabase
        .from('services')
        .select('name, price_cents, duration_minutes, is_evaluation, categories(name)')
        .eq('active', true)
        .order('id', { ascending: true });
      if (providerId && providerId !== 'default') {
        svcQuery = svcQuery.eq('provider_id', providerId);
      }

      const [{ data: cl }, { data: svcs }] = await Promise.all([
        clinicQuery.maybeSingle(),
        svcQuery,
      ]);
      if (cl) clinic = cl;
      if (svcs && svcs.length > 0) {
        servicesText = svcs
          .map((s) => {
            const p = s.is_evaluation
              ? 'Gratuito (Avaliação Presencial)'
              : (s.price_cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
            return `- [${s.categories?.name || 'Serviço'}] ${s.name}: ${p} (${s.duration_minutes} min)`;
          })
          .join('\n');
      }
    } catch {
      // keep fallback
    }
  }

  return { clinic, servicesText };
}

async function buildAiReply({ message, clientName = 'Cliente', verifiedContext = '', providerId = '' }) {
  const cfg = readConfig();
  const entries = await getKnowledgeBase();
  const matched = searchKnowledge(entries, message);
  const { clinic, servicesText } = await getLiveClinicAndServicesContext(providerId);

  const kbContext = matched
    .map((m) => `Categoria: ${m.category}\nTítulo: ${m.title}\nInformação: ${m.content}`)
    .join('\n\n');

  const fullKbSummary = entries
    .map((e) => `• [${e.category}] ${e.title}: ${e.content}`)
    .join('\n');

  if (cfg.geminiApiKey) {
    try {
      const prompt = `Você é a assistente virtual oficial de ${clinic.name}. Seja acolhedora, clara, objetiva e responda sempre em Português do Brasil (adequado tanto para leitura no WhatsApp quanto para ser falado em áudio, sem excesso de símbolos).

Clínica: ${clinic.name}
Endereço: ${clinic.address}
Google Maps: ${clinic.google_maps_url}
Horário: ${clinic.open_hour} às ${clinic.close_hour}

${servicesText ? `Catálogo de Serviços e Preços Atuais:\n${servicesText}\n` : ''}
${verifiedContext ? `VERIFICAÇÃO OFICIAL NO BANCO DE DADOS (use estes dados exatamente como confirmados):\n${verifiedContext}\n` : ''}
Base de Conhecimento Categorizada:
${fullKbSummary}

Cliente: ${clientName}
Pergunta do cliente: "${message}"`;

      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(cfg.geminiApiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: { temperature: 0.4, maxOutputTokens: 450 },
          }),
        }
      );

      if (res.ok) {
        const gData = await res.json();
        const text = gData.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
        if (text) {
          return {
            reply: text,
            engine: 'Google Gemini 2.0 Flash',
            matchedCategory: matched[0]?.category || 'Geral',
            matchedTitles: matched.map((m) => m.title),
          };
        }
      }
    } catch (err) {
      console.warn('[AI] Gemini fallback ativado:', err?.message || err);
    }
  }

  // Fallback inteligente estruturado na base de conhecimento por categorias
  if (verifiedContext) {
    return {
      reply: verifiedContext,
      engine: 'IA Categorizada + Banco Supabase',
      matchedCategory: 'WhatsApp & Confirmação',
      matchedTitles: ['Confirmação de Agenda'],
    };
  }

  const first = clientName.split(' ')[0];
  const lower = normalizeStr(message);
  let reply = '';

  if (lower.includes('preco') || lower.includes('valor') || lower.includes('quanto custa') || lower.includes('servico')) {
    reply = `Olá ${first}! Aqui estão os principais atendimentos do ${clinic.name}:\n${servicesText || kbContext}\n\nSe preferir, você também pode agendar uma Avaliação Presencial gratuita direto pelo aplicativo!`;
  } else if (lower.includes('endereco') || lower.includes('onde') || lower.includes('mapa') || lower.includes('horario')) {
    reply = `Olá ${first}! Estamos na ${clinic.address}, atendendo das ${clinic.open_hour} às ${clinic.close_hour}. Link direto no Google Maps: ${clinic.google_maps_url}`;
  } else if (matched.length > 0) {
    const primary = matched[0];
    const extra = matched[1] ? `\n\nTambém sobre ${matched[1].category}: ${matched[1].content}` : '';
    reply = `Oi ${first}! Sobre ${primary.category} (${primary.title}): ${primary.content}${extra}\n\nPosso te ajudar a agendar seu horário ou uma avaliação presencial gratuita?`;
  } else {
    reply = `Oi ${first}! Sou a assistente inteligente do ${clinic.name}. Posso tirar dúvidas sobre Fiber Brow, cuidados com a pele, restauração dos fios, valores ou marcar sua avaliação presencial!`;
  }

  return {
    reply,
    engine: 'IA Categorizada (Base Local)',
    matchedCategory: matched[0]?.category || 'Geral',
    matchedTitles: matched.map((m) => m.title),
  };
}

const app = express();
app.use(cors());
app.use(express.json({ limit: '2mb' }));

app.get('/health', async (_req, res) => {
  const cfg = readConfig();
  const entries = await getKnowledgeBase();
  const categories = Array.from(new Set(entries.map((e) => e.category)));
  res.json({
    ok: true,
    engine: cfg.geminiApiKey ? 'Google Gemini 2.0 Flash' : 'IA Categorizada Local',
    geminiConfigured: Boolean(cfg.geminiApiKey),
    voice: `${cfg.voiceName} (Voz GestVez PT-BR)`,
    voiceName: cfg.voiceName,
    categoriesCount: categories.length,
    categories,
    articlesCount: entries.length,
  });
});

app.get('/knowledge', async (_req, res) => {
  const entries = await getKnowledgeBase();
  res.json({ entries });
});

app.post('/knowledge', async (req, res) => {
  const { category, title, content, keywords } = req.body || {};
  if (!category?.trim() || !title?.trim() || !content?.trim()) {
    res.status(400).json({ error: 'Categoria, título e conteúdo são obrigatórios.' });
    return;
  }

  const item = {
    category: category.trim(),
    title: title.trim(),
    content: content.trim(),
    keywords: String(keywords || '').trim(),
    active: true,
  };

  if (supabase) {
    try {
      const { data, error } = await supabase.from('ai_knowledge_base').insert(item).select('*').single();
      if (!error && data) {
        res.status(201).json({ entry: data });
        return;
      }
    } catch {
      // fall back to local json
    }
  }

  const list = readLocalKnowledge();
  const created = { id: Date.now(), ...item };
  list.push(created);
  writeLocalKnowledge(list);
  res.status(201).json({ entry: created });
});

app.delete('/knowledge/:id', async (req, res) => {
  const id = Number(req.params.id);
  if (supabase) {
    try {
      await supabase.from('ai_knowledge_base').delete().eq('id', id);
    } catch {
      // ignore
    }
  }
  const list = readLocalKnowledge().filter((e) => Number(e.id) !== id);
  writeLocalKnowledge(list);
  res.json({ ok: true });
});

app.post('/config', (req, res) => {
  const { geminiApiKey, voiceName, personaPrompt } = req.body || {};
  const next = writeConfig({
    ...(geminiApiKey !== undefined ? { geminiApiKey: String(geminiApiKey).trim() } : {}),
    ...(voiceName !== undefined ? { voiceName: String(voiceName).trim() } : {}),
    ...(personaPrompt !== undefined ? { personaPrompt: String(personaPrompt).trim() } : {}),
  });
  res.json({
    ok: true,
    geminiConfigured: Boolean(next.geminiApiKey),
    voiceName: next.voiceName,
  });
});

app.post('/tts', async (req, res) => {
  const { text, voiceName } = req.body || {};
  if (!text?.trim()) {
    res.status(400).json({ error: 'Texto é obrigatório para síntese de voz.' });
    return;
  }
  const cfg = readConfig();
  const audio = await synthesizeGestVezVoice(text, voiceName || cfg.voiceName || 'pt-BR-FranciscaNeural');
  if (!audio) {
    res.status(500).json({ error: 'Falha ao gerar áudio em Português.' });
    return;
  }
  res.setHeader('Content-Type', 'audio/mpeg');
  res.setHeader('Cache-Control', 'no-store');
  res.send(audio.buffer);
});

app.post('/chat', async (req, res) => {
  const { message, clientName, verifiedContext, includeAudio, providerId } = req.body || {};
  if (!message?.trim()) {
    res.status(400).json({ error: 'Mensagem é obrigatória.' });
    return;
  }
  const result = await buildAiReply({
    message: message.trim(),
    clientName: clientName || 'Cliente',
    verifiedContext: typeof verifiedContext === 'string' ? verifiedContext : '',
    providerId: typeof providerId === 'string' ? providerId.trim() : '',
  });
  let audioBase64DataUrl = null;
  if (includeAudio) {
    const cfg = readConfig();
    const audio = await synthesizeGestVezVoice(result.reply, cfg.voiceName);
    audioBase64DataUrl = audio?.base64DataUrl || null;
  }
  res.json({ ...result, audioBase64DataUrl });
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`WB Studio AI + GestVez Voice Container rodando na porta ${PORT}`);
});
