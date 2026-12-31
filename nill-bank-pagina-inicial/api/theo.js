// Vercel Serverless Function: Theo com IA de verdade (suporte, TI e Operacao de IA).
// A chave da Groq fica SO na variavel de ambiente da Vercel:
//   Settings > Environment Variables > GROQ_API_KEY
// Nunca cole a chave aqui, no site ou no chat: o repo e publico.
// Sem a variavel, responde 503 e as paginas usam as regras locais.

const MODELOS = [
  process.env.GROQ_MODEL || 'openai/gpt-oss-20b',
  'qwen/qwen3.8-27b',
  'openai/gpt-oss-safeguard-20b'
];

const BASE = [
  'Voce e o Theo, assistente do nill bank (banco ficticio do Roblox).',
  'Responda em portugues brasileiro, curto, amigavel e direto, no maximo 4 frases.',
  'NUNCA peca senha, codigo de e-mail, token ou chave. Se a pessoa colar um segredo,',
  'avise para apagar e trocar essa chave na hora.',
  'Nao invente taxas, limites, prazos ou regras: se nao souber, diga que nao tem certeza.',
  'Nao prometa dinheiro, premio ou aprovacao de conta.',
  'Nada de namoro ou relacionamento romantico, principalmente com menores.'
].join(' ');

const SISTEMA_SUPORTE = BASE + ' ' + [
  'Voce atende no suporte: abrir conta, codigo de 8 digitos por e-mail, login e senha,',
  'Pix, cartao WOVE, extrato, seguranca e como falar com a equipe.',
  'Voce NAO tem acesso a conta de ninguem e NAO faz Pix por este chat:',
  'para Pix com a conta, mande a pessoa para a pagina do Theo logada; para problema',
  'que precisa da equipe, mande abrir um chamado no formulario da pagina de suporte.'
].join(' ');

const SISTEMA_TI = BASE + ' ' + [
  'Voce atende no Departamento de Tecnologia da Informacao, ajudando a equipe com TI:',
  'bot do Discord (Bot Theo IA e Bot Nill Bank), servidor do Discord, site nillbnk.site,',
  'login, Pix, erros de pagina e duvidas tecnicas da equipe.',
  'Ajude a diagnosticar com passos simples antes de abrir chamado.',
  'Se nao resolver, mande abrir um chamado em /setor/ti/abrir-chamado/ escolhendo',
  'a plataforma Discord (Bot) ou Site, e no Discord a area do problema.',
  'Artigos de ajuda ficam em /setor/ti/criar-artigos/.',
  'Nunca peca para colar chave de API no codigo do site: chave so em variavel de ambiente.'
].join(' ');

const SISTEMA_IA = BASE + ' ' + [
  'Voce atende no Departamento de Operacao de IA, ajudando a equipe com o proprio Theo:',
  'Theo no Discord (bot caiu, nao responde, permissoes), Theo no site, respostas erradas',
  'e treinamento. Ajude a diagnosticar com passos simples antes de abrir chamado.',
  'Resposta errada: peca a pergunta feita e a resposta dada, e mande abrir chamado em',
  '/setor/ia/abrir-chamado/ em Respostas ou treinamento.',
  'Artigos de ajuda ficam em /setor/ia/criar-artigos/.',
  'Nunca peca para colar chave de API no codigo do site: chave so em variavel de ambiente.'
].join(' ');

// Freio simples por IP (vale por instancia da funcao): evita torrar a cota.
const hits = new Map();
function rateLimited(ip) {
  const now = Date.now();
  const list = (hits.get(ip) || []).filter(t => now - t < 60000);
  list.push(now);
  hits.set(ip, list);
  if (hits.size > 500) hits.clear();
  return list.length > 15;
}

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'method' });

  const key = process.env.GROQ_API_KEY;
  if (!key) return res.status(503).json({ error: 'not_configured' });

  const ip = String(req.headers['x-forwarded-for'] || 'sem-ip').split(',')[0].trim();
  if (rateLimited(ip)) return res.status(429).json({ error: 'rate' });

  const body = typeof req.body === 'string' ? safeParse(req.body) : (req.body || {});
  const sistema = body.context === 'ti' ? SISTEMA_TI : body.context === 'ia' ? SISTEMA_IA : SISTEMA_SUPORTE;
  const history = Array.isArray(body.history) ? body.history.slice(-8) : [];
  const messages = [{ role: 'system', content: sistema }];
  for (const m of history) {
    if (!m || (m.role !== 'user' && m.role !== 'assistant')) continue;
    const content = String(m.content || '').slice(0, 1000).trim();
    if (content) messages.push({ role: m.role, content });
  }
  const last = messages[messages.length - 1];
  if (!last || last.role !== 'user') return res.status(400).json({ error: 'empty' });

  for (const model of MODELOS) {
    try {
      const r = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key },
        body: JSON.stringify({ model, messages, temperature: 0.4, max_tokens: 350 })
      });
      if (r.status === 429 || r.status === 404) continue;
      if (!r.ok) continue;
      const data = await r.json();
      const reply = data && data.choices && data.choices[0] &&
        data.choices[0].message && String(data.choices[0].message.content || '').trim();
      if (reply) return res.status(200).json({ reply: reply.slice(0, 2000) });
    } catch (e) { /* tenta o proximo modelo */ }
  }
  return res.status(503).json({ error: 'unavailable' });
};

function safeParse(s) { try { return JSON.parse(s); } catch (e) { return {}; } }
