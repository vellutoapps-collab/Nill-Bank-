// Vercel Serverless Function: Maily (e-mail institucional) no Neon.
// A connection string fica SO na variavel de ambiente da Vercel
// (DATABASE_URL ou POSTGRES_URL, criada ao conectar o Neon).
// Nunca cole a connection string aqui, no site ou no chat: o repo e publico.
// Sem a variavel, responde 503 e o site mostra erro profissional.
const crypto = require('crypto');

const CONN = process.env.DATABASE_URL || process.env.POSTGRES_URL || process.env.POSTGRES_URL_NON_POOLING || '';

async function sql(query, params = []) {
  if (!CONN) { const e = new Error('db_not_configured'); e.code = 'db_not_configured'; throw e; }
  const host = new URL(CONN).host;
  const r = await fetch(`https://${host}/sql`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Neon-Connection-String': CONN },
    body: JSON.stringify({ query, params })
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error('db_error_' + r.status);
  return data.rows || [];
}

let ready = null;
function ensureTables() {
  if (!ready) ready = (async () => {
    await sql(`CREATE TABLE IF NOT EXISTS maily_accounts (
      email TEXT PRIMARY KEY, nome TEXT DEFAULT '', cargo TEXT DEFAULT '', discord TEXT DEFAULT '',
      pass_hash TEXT NOT NULL, primeiro_acesso BOOLEAN DEFAULT TRUE, onboarding_step TEXT DEFAULT 'ativando',
      photo TEXT DEFAULT '', prefs JSONB DEFAULT '{}'::jsonb, created_at TIMESTAMPTZ DEFAULT now())`);
    await sql(`ALTER TABLE maily_accounts ADD COLUMN IF NOT EXISTS signature JSONB DEFAULT '{}'::jsonb`);
    await sql(`CREATE TABLE IF NOT EXISTS maily_sessions (
      token_hash TEXT PRIMARY KEY, email TEXT NOT NULL, expires_at TIMESTAMPTZ NOT NULL)`);
    await sql(`CREATE TABLE IF NOT EXISTS maily_admin_sessions (
      token_hash TEXT PRIMARY KEY, expires_at TIMESTAMPTZ NOT NULL)`);
    await sql(`CREATE TABLE IF NOT EXISTS maily_candidatures (
      id SERIAL PRIMARY KEY, email TEXT UNIQUE NOT NULL, nome TEXT DEFAULT '', discord TEXT DEFAULT '',
      cargo TEXT DEFAULT '', tempo_leitura INT DEFAULT 0, status TEXT DEFAULT 'Aguardando aprovação',
      enviado_em TIMESTAMPTZ DEFAULT now(), aprovado_em TIMESTAMPTZ)`);
    await sql(`CREATE TABLE IF NOT EXISTS maily_mails (
      id TEXT NOT NULL, owner TEXT NOT NULL, box TEXT NOT NULL, sender TEXT NOT NULL,
      recipients JSONB DEFAULT '[]'::jsonb, cc JSONB DEFAULT '[]'::jsonb,
      subject TEXT DEFAULT '', body TEXT DEFAULT '', attachments JSONB DEFAULT '[]'::jsonb,
      date BIGINT NOT NULL, read BOOLEAN DEFAULT FALSE, fav BOOLEAN DEFAULT FALSE,
      PRIMARY KEY (id, owner))`);
    // Atualiza o boas-vindas antigo (v1) pro template novo, sem duplicar.
    await sql(`UPDATE maily_mails m SET body=replace(replace($1,'__NOME__',CASE WHEN COALESCE(NULLIF(split_part(a.nome,' ',1),''),'')='' THEN '' ELSE ', '||split_part(a.nome,' ',1) END),'__EMAIL__',m.owner)
      FROM maily_accounts a WHERE a.email=m.owner AND m.sender IN ('equipe@nillbnk.site','noreply@maily.co')
      AND m.subject='Bem-vindo(a) ao Maily' AND m.body NOT LIKE '%maily-welcome-v2%'`,
      [welcomeBody('__NOME__', '__EMAIL__').replace('ao Maily, __NOME__.','ao Maily__NOME__.').replace('__NOME__','__NOME__')]);
    // Remetente do sistema: noreply@maily.co. Se ja existir um boas-vindas
    // novo pra mesma conta, apaga o antigo em vez de duplicar; senao renomeia.
    await sql(`DELETE FROM maily_mails old WHERE old.sender='equipe@nillbnk.site'
      AND old.subject='Bem-vindo(a) ao Maily' AND EXISTS (
        SELECT 1 FROM maily_mails novo WHERE novo.owner=old.owner
        AND novo.sender='noreply@maily.co' AND novo.subject='Bem-vindo(a) ao Maily')`);
    await sql(`UPDATE maily_mails SET sender='noreply@maily.co'
      WHERE sender='equipe@nillbnk.site' AND subject='Bem-vindo(a) ao Maily'`);
  })().catch(e => { ready = null; throw e; });
  return ready;
}

const hashPass = (email, pass) => crypto.createHash('sha256').update('maily:' + email + ':' + pass).digest('hex');
const hashToken = t => crypto.createHash('sha256').update('maily-session:' + t).digest('hex');
const newToken = () => crypto.randomBytes(32).toString('hex');
const mailId = () => Array.from(crypto.randomBytes(16), b => 'abcdefghijklmnopqrstuvwxyz0123456789'[b % 36]).join('').replace(/(.{8})(.{8})/, '$1-$2');
function genPass() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789!@#$%';
  return Array.from(crypto.randomBytes(14), b => chars[b % chars.length]).join('');
}
const cleanEmail = e => String(e || '').trim().toLowerCase();
const validEmail = e => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e);

// E-mail de boas-vindas (v2): template profissional, azul limpo, sem cara de IA.
const escHtml = s => String(s || '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function welcomeBody(nome, email) {
  const primeiro = escHtml(String(nome || '').trim().split(' ')[0] || '');
  return `<!-- maily-welcome-v2 -->
<div style="max-width:560px;margin:0 auto;font-family:Outfit,Arial,sans-serif;color:#18181b">
  <div style="background:#1663e8;border-radius:16px 16px 0 0;padding:28px 32px;color:#fff">
    <div style="display:flex;align-items:center;gap:10px">
      <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="4" width="20" height="16" rx="3"/><path d="m22 7-10 6L2 7"/></svg>
      <span style="font-size:24px;letter-spacing:-.02em">Maily</span>
    </div>
    <p style="margin:14px 0 0;font-size:15px;color:#dbeafe">E-mail institucional da Nill Bank</p>
  </div>
  <div style="border:1px solid #e4e4e7;border-top:0;border-radius:0 0 16px 16px;padding:28px 32px;background:#fff">
    <h2 style="margin:0 0 12px;font-size:20px;font-weight:500;letter-spacing:-.01em">Bem-vindo(a) ao Maily${primeiro ? ', ' + primeiro : ''}.</h2>
    <p style="margin:0 0 14px;font-size:15px;line-height:1.65;color:#3f3f46">Este é o seu e-mail institucional: <span style="color:#1663e8">${escHtml(email)}</span>. Por aqui você se comunica com a equipe da Nill Bank de forma oficial.</p>
    <p style="margin:0 0 18px;font-size:15px;line-height:1.65;color:#3f3f46">Com o Maily você pode:</p>
    <table cellpadding="0" cellspacing="0" style="width:100%;font-size:15px;color:#3f3f46">
      <tr><td style="padding:7px 0;border-top:1px solid #f0f0f2">Enviar e responder e-mails para a equipe</td></tr>
      <tr><td style="padding:7px 0;border-top:1px solid #f0f0f2">Anexar fotos e arquivos</td></tr>
      <tr><td style="padding:7px 0;border-top:1px solid #f0f0f2">Favoritar, arquivar e organizar suas mensagens</td></tr>
      <tr><td style="padding:7px 0;border-top:1px solid #f0f0f2;border-bottom:1px solid #f0f0f2">Usar no celular ou no computador, como aplicativo</td></tr>
    </table>
    <p style="margin:20px 0 0;font-size:14px;line-height:1.65;color:#71717a">Guarde sua senha em local seguro e não a compartilhe. Em caso de dúvida, fale com a equipe pelo suporte: <span style="color:#1663e8">www.nillbnk.site/suporte</span></p>
    <p style="margin:22px 0 0;font-size:15px;color:#3f3f46">Atenciosamente,<br>Equipe Nill Bank</p>
  </div>
</div>`;
}


async function auth(req) {
  const t = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  if (!t) return null;
  const rows = await sql('SELECT email FROM maily_sessions WHERE token_hash=$1 AND expires_at>now()', [hashToken(t)]);
  return rows[0] ? rows[0].email : null;
}
// Acesso administrativo (candidatures): senha definida SO na Vercel,
// em MAILY_ADMIN_PASSWORD (texto) ou MAILY_ADMIN_PASSWORD_HASH
// (SHA-256 hex de 'maily-admin:' + senha). Sem a variavel, bloqueia tudo.
const ADMIN_PASS = process.env.MAILY_ADMIN_PASSWORD || '';
const ADMIN_HASH = String(process.env.MAILY_ADMIN_PASSWORD_HASH || '').trim().toLowerCase();
const adminConfigured = () => !!(ADMIN_PASS || ADMIN_HASH);
const hashAdmin = pass => crypto.createHash('sha256').update('maily-admin:' + pass).digest('hex');
function adminPassOk(pass) {
  if (!pass || !adminConfigured()) return false;
  const expected = ADMIN_HASH || hashAdmin(ADMIN_PASS);
  const got = Buffer.from(hashAdmin(pass)), exp = Buffer.from(expected);
  return got.length === exp.length && crypto.timingSafeEqual(got, exp);
}
async function adminAuth(req) {
  const t = String(req.headers['x-maily-admin'] || '');
  if (!t) return false;
  const rows = await sql('SELECT 1 FROM maily_admin_sessions WHERE token_hash=$1 AND expires_at>now()', [hashToken(t)]);
  return !!rows[0];
}
const pubAccount = a => a && ({
  email: a.email, nome: a.nome, cargo: a.cargo, discord: a.discord,
  primeiroAcesso: !!a.primeiro_acesso, onboardingStep: a.onboarding_step,
  photo: a.photo || '', prefs: a.prefs || {}, signature: a.signature || {}
});
const pubMail = m => ({
  id: m.id, owner: m.owner, box: m.box, from: m.sender, to: m.recipients || [], cc: m.cc || [],
  subject: m.subject, body: m.body, attachments: m.attachments || [],
  date: Number(m.date), read: !!m.read, fav: !!m.fav
});

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const action = (req.query && req.query.action) || '';
  let body = req.body || {};
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch (e) { body = {}; } }
  const fail = (code, error) => res.status(code).json({ ok: false, error });
  try {
    if (action === 'health') {
      if (!CONN) return fail(503, 'db_not_configured');
      await ensureTables();
      return res.json({ ok: true, db: 'neon' });
    }
    await ensureTables();

    if (action === 'candidature_create') {
      const email = cleanEmail(body.email);
      if (!validEmail(email)) return fail(400, 'invalid_email');
      await sql(`INSERT INTO maily_candidatures (email,nome,discord,cargo,tempo_leitura)
        VALUES ($1,$2,$3,$4,$5)
        ON CONFLICT (email) DO UPDATE SET nome=EXCLUDED.nome,discord=EXCLUDED.discord,
          cargo=EXCLUDED.cargo,tempo_leitura=EXCLUDED.tempo_leitura,
          status=CASE WHEN maily_candidatures.status='Aprovado' THEN 'Aprovado' ELSE 'Aguardando aprovação' END,
          enviado_em=now()`,
        [email, String(body.nome || '').slice(0, 120), String(body.discord || '').slice(0, 80),
         String(body.cargo || '').slice(0, 80), Math.max(0, parseInt(body.tempoLeitura) || 0)]);
      return res.json({ ok: true });
    }

    if (action === 'admin_status') {
      return res.json({ ok: true, configured: adminConfigured(),
        authenticated: adminConfigured() ? await adminAuth(req) : false });
    }
    if (action === 'admin_login') {
      if (!adminConfigured()) return fail(503, 'admin_not_configured');
      if (!adminPassOk(String(body.senha || ''))) return fail(401, 'invalid_credentials');
      const token = newToken();
      await sql("INSERT INTO maily_admin_sessions (token_hash,expires_at) VALUES ($1,now()+interval '12 hours')",
        [hashToken(token)]);
      return res.json({ ok: true, token });
    }
    if (action === 'admin_logout') {
      const t = String(req.headers['x-maily-admin'] || '');
      if (t) await sql('DELETE FROM maily_admin_sessions WHERE token_hash=$1', [hashToken(t)]);
      return res.json({ ok: true });
    }
    if (action === 'candidatures_list' || action === 'candidature_approve' || action === 'account_create_global') {
      if (!adminConfigured()) return fail(503, 'admin_not_configured');
      if (!(await adminAuth(req))) return fail(401, 'unauthorized');
    }

    if (action === 'candidatures_list') {
      const rows = await sql(`SELECT c.email,c.nome,c.discord,c.cargo,c.tempo_leitura,c.status,c.enviado_em,
        (a.email IS NOT NULL) AS has_account FROM maily_candidatures c
        LEFT JOIN maily_accounts a ON a.email=c.email ORDER BY c.enviado_em DESC`);
      return res.json({ ok: true, candidatures: rows.map(c => ({
        email: c.email, nome: c.nome, discord: c.discord, cargo: c.cargo,
        tempoLeitura: c.tempo_leitura, status: c.status, enviadoEm: c.enviado_em,
        hasAccount: !!c.has_account })) });
    }

    if (action === 'candidature_approve') {
      const email = cleanEmail(body.email);
      if (!validEmail(email)) return fail(400, 'invalid_email');
      let cand = (await sql('SELECT * FROM maily_candidatures WHERE email=$1', [email]))[0];
      if (!cand) {
        // Candidatura antiga, registrada só no aparelho (antes do Neon):
        // cria na nuvem com os dados enviados e aprova na sequência.
        await sql(`INSERT INTO maily_candidatures (email,nome,discord,cargo,tempo_leitura)
          VALUES ($1,$2,$3,$4,$5) ON CONFLICT (email) DO NOTHING`,
          [email, String(body.nome || '').slice(0, 120), String(body.discord || '').slice(0, 80),
           String(body.cargo || '').slice(0, 80), Math.max(0, parseInt(body.tempoLeitura) || 0)]);
        cand = (await sql('SELECT * FROM maily_candidatures WHERE email=$1', [email]))[0];
      }
      if (!cand) return fail(404, 'not_found');
      const senha = genPass();
      await sql(`INSERT INTO maily_accounts (email,nome,cargo,discord,pass_hash,primeiro_acesso,onboarding_step)
        VALUES ($1,$2,$3,$4,$5,TRUE,'ativando')
        ON CONFLICT (email) DO UPDATE SET nome=EXCLUDED.nome,cargo=EXCLUDED.cargo,discord=EXCLUDED.discord,
          pass_hash=EXCLUDED.pass_hash,primeiro_acesso=TRUE,onboarding_step='ativando'`,
        [email, cand.nome, cand.cargo, cand.discord, hashPass(email, senha)]);
      await sql("UPDATE maily_candidatures SET status='Aprovado',aprovado_em=now() WHERE email=$1", [email]);
      const has = await sql("SELECT 1 FROM maily_mails WHERE owner=$1 AND sender IN ('noreply@maily.co','equipe@nillbnk.site') AND subject='Bem-vindo(a) ao Maily' LIMIT 1", [email]);
      if (!has.length) await sql(`INSERT INTO maily_mails (id,owner,box,sender,recipients,cc,subject,body,attachments,date,read,fav)
        VALUES ($1,$2,'inbox','noreply@maily.co',$3,'[]'::jsonb,'Bem-vindo(a) ao Maily',$4,'[]'::jsonb,$5,FALSE,FALSE)`,
        [mailId(), email, JSON.stringify([email]), welcomeBody(cand.nome, email), Date.now()]);
      return res.json({ ok: true, email, senha });
    }

    if (action === 'account_create_global') {
      // Conta global de setor (ex.: tecnologia-informacao@ti.nillbnk.site),
      // criada só pelo admin, com senha aleatória gerada aqui no servidor.
      // Primeiro acesso igual ao das candidaturas aprovadas: ativação,
      // trocar a senha, web app, notificações, foto/cookies.
      const email = cleanEmail(body.email);
      const nome = String(body.nome || '').trim().slice(0, 120);
      const cargo = String(body.cargo || nome).trim().slice(0, 120);
      if (!validEmail(email) || !/@[a-z0-9-]+\.nillbnk\.site$/.test(email)) return fail(400, 'invalid_email');
      if (!nome) return fail(400, 'invalid_name');
      const senha = genPass();
      await sql(`INSERT INTO maily_accounts (email,nome,cargo,discord,pass_hash,primeiro_acesso,onboarding_step)
        VALUES ($1,$2,$3,'',$4,TRUE,'ativando')
        ON CONFLICT (email) DO UPDATE SET nome=EXCLUDED.nome,cargo=EXCLUDED.cargo,
          pass_hash=EXCLUDED.pass_hash,primeiro_acesso=TRUE,onboarding_step='ativando'`,
        [email, nome, cargo, hashPass(email, senha)]);
      await sql(`INSERT INTO maily_candidatures (email,nome,discord,cargo,tempo_leitura,status,aprovado_em)
        VALUES ($1,$2,'',$3,0,'Aprovado',now())
        ON CONFLICT (email) DO UPDATE SET nome=EXCLUDED.nome,cargo=EXCLUDED.cargo,
          status='Aprovado',aprovado_em=now()`, [email, nome, cargo]);
      const has = await sql("SELECT 1 FROM maily_mails WHERE owner=$1 AND sender IN ('noreply@maily.co','equipe@nillbnk.site') AND subject='Bem-vindo(a) ao Maily' LIMIT 1", [email]);
      if (!has.length) await sql(`INSERT INTO maily_mails (id,owner,box,sender,recipients,cc,subject,body,attachments,date,read,fav)
        VALUES ($1,$2,'inbox','noreply@maily.co',$3,'[]'::jsonb,'Bem-vindo(a) ao Maily',$4,'[]'::jsonb,$5,FALSE,FALSE)`,
        [mailId(), email, JSON.stringify([email]), welcomeBody(nome, email), Date.now()]);
      return res.json({ ok: true, email, senha });
    }

    if (action === 'login') {
      const email = cleanEmail(body.email), pass = String(body.senha || '').trim();
      const acc = (await sql('SELECT * FROM maily_accounts WHERE email=$1', [email]))[0];
      if (!acc || acc.pass_hash !== hashPass(email, pass)) return fail(401, 'invalid_credentials');
      const token = newToken();
      await sql('INSERT INTO maily_sessions (token_hash,email,expires_at) VALUES ($1,$2,now()+interval \'365 days\')',
        [hashToken(token), email]);
      return res.json({ ok: true, token, account: pubAccount(acc) });
    }

    const me = await auth(req);
    if (!me) return fail(401, 'unauthorized');

    if (action === 'me') {
      const acc = (await sql('SELECT * FROM maily_accounts WHERE email=$1', [me]))[0];
      if (!acc) return fail(401, 'unauthorized');
      return res.json({ ok: true, account: pubAccount(acc) });
    }
    if (action === 'logout') {
      const t = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
      await sql('DELETE FROM maily_sessions WHERE token_hash=$1', [hashToken(t)]);
      return res.json({ ok: true });
    }
    if (action === 'change_password') {
      const pass = String(body.senha || '').trim();
      if (pass.length < 8) return fail(400, 'weak_password');
      await sql("UPDATE maily_accounts SET pass_hash=$1,onboarding_step='webapp' WHERE email=$2", [hashPass(me, pass), me]);
      return res.json({ ok: true });
    }
    if (action === 'onboarding') {
      const step = String(body.step || '').slice(0, 40);
      const done = body.primeiroAcesso === false;
      await sql('UPDATE maily_accounts SET onboarding_step=$1,primeiro_acesso=CASE WHEN $2 THEN FALSE ELSE primeiro_acesso END WHERE email=$3',
        [step, done, me]);
      return res.json({ ok: true });
    }
    if (action === 'photo') {
      const photo = String(body.photo || '');
      if (photo.length > 400000) return fail(413, 'too_large');
      await sql('UPDATE maily_accounts SET photo=$1 WHERE email=$2', [photo, me]);
      return res.json({ ok: true });
    }
    if (action === 'prefs') {
      await sql('UPDATE maily_accounts SET prefs=$1::jsonb WHERE email=$2', [JSON.stringify(body.prefs || {}), me]);
      return res.json({ ok: true });
    }
    if (action === 'signature') {
      const sig = body.signature || {};
      const clean = {
        enabled: sig.enabled !== false,
        nome: String(sig.nome || '').trim().slice(0, 120),
        cargo: String(sig.cargo || '').trim().slice(0, 120),
        setor: String(sig.setor || '').trim().slice(0, 120),
        contato: String(sig.contato || '').trim().slice(0, 120),
        texto: String(sig.texto || '').trim().slice(0, 500)
      };
      if (clean.enabled && !clean.nome) return fail(400, 'signature_name_required');
      await sql('UPDATE maily_accounts SET signature=$1::jsonb WHERE email=$2', [JSON.stringify(clean), me]);
      return res.json({ ok: true, signature: clean });
    }
    if (action === 'mails_list') {
      const rows = await sql('SELECT * FROM maily_mails WHERE owner=$1 ORDER BY date DESC LIMIT 500', [me]);
      const emails = new Set();
      for (const m of rows) {
        if (m.sender) emails.add(m.sender);
        for (const e of [...(m.recipients || []), ...(m.cc || [])]) emails.add(e);
      }
      const people = {};
      if (emails.size) {
        const accs = await sql('SELECT email,nome,photo FROM maily_accounts');
        for (const a of accs) if (emails.has(a.email))
          people[a.email] = { nome: a.nome || '', photo: a.photo || '' };
      }
      return res.json({ ok: true, mails: rows.map(pubMail), people });
    }
    if (action === 'mail_send' || action === 'mail_draft') {
      const to = (body.to || []).map(cleanEmail).filter(validEmail);
      const cc = (body.cc || []).map(cleanEmail).filter(validEmail);
      if (action === 'mail_send' && !to.length) return fail(400, 'no_recipient');
      const subject = String(body.subject || '').slice(0, 300);
      const html = String(body.body || '').slice(0, 200000);
      const attachments = Array.isArray(body.attachments) ? body.attachments.slice(0, 10) : [];
      if (JSON.stringify(attachments).length > 3000000) return fail(413, 'too_large');
      const now = Date.now();
      if (body.draftId) await sql("DELETE FROM maily_mails WHERE id=$1 AND owner=$2 AND box='drafts'", [String(body.draftId), me]);
      const id = mailId();
      const insert = (owner, box, read) => sql(`INSERT INTO maily_mails
        (id,owner,box,sender,recipients,cc,subject,body,attachments,date,read,fav)
        VALUES ($1,$2,$3,$4,$5::jsonb,$6::jsonb,$7,$8,$9::jsonb,$10,$11,FALSE)
        ON CONFLICT (id,owner) DO NOTHING`,
        [id, owner, box, me, JSON.stringify(to), JSON.stringify(cc), subject, html,
         JSON.stringify(attachments), now, read]);
      if (action === 'mail_draft') { await insert(me, 'drafts', true); }
      else {
        await insert(me, 'sent', true);
        for (const rcpt of [...new Set([...to, ...cc])]) if (rcpt !== me) await insert(rcpt, 'inbox', false);
      }
      return res.json({ ok: true, id });
    }
    if (action === 'mail_update') {
      const id = String(body.id || '');
      if (body.delete) await sql('DELETE FROM maily_mails WHERE id=$1 AND owner=$2', [id, me]);
      else {
        const sets = [], params = [id, me];
        if (['inbox', 'sent', 'drafts', 'archive', 'spam', 'trash'].includes(body.box)) { params.push(body.box); sets.push(`box=$${params.length}`); }
        if (typeof body.read === 'boolean') { params.push(body.read); sets.push(`read=$${params.length}`); }
        if (typeof body.fav === 'boolean') { params.push(body.fav); sets.push(`fav=$${params.length}`); }
        if (!sets.length) return fail(400, 'nothing_to_update');
        await sql(`UPDATE maily_mails SET ${sets.join(',')} WHERE id=$1 AND owner=$2`, params);
      }
      return res.json({ ok: true });
    }
    return fail(400, 'unknown_action');
  } catch (e) {
    if (e.code === 'db_not_configured') return fail(503, 'db_not_configured');
    return fail(500, 'server_error');
  }
};
