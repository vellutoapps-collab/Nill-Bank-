/* nill bank — backup + Supabase
   Sem configurar nada, o backup local funciona (exportar/importar arquivo
   e cópias automáticas neste navegador). Com a URL e a chave pública
   (anon) do Supabase salvas na página /backup/, dá pra entrar com
   e-mail e senha do Supabase Auth e guardar/restaurar o backup na nuvem,
   protegido por RLS (cada pessoa só vê o próprio backup). */
(function () {
  var CONFIG_KEY = 'nill-supabase-config';
  var SESSION_KEY = 'nill-supabase-session';
  var SNAP_KEY = 'nill-backup-snapshots';
  var DATA_KEYS = ['nill-demo-accounts', 'nill-aparencia'];

  function readJSON(key, fallback) {
    try { return JSON.parse(localStorage.getItem(key) || 'null') ?? fallback; }
    catch (e) { return fallback; }
  }

  var NillDB = {
    /* ---------- configuração do Supabase ---------- */
    config: function () {
      var saved = readJSON(CONFIG_KEY, {});
      var preset = window.NILL_SUPABASE || {
        url: 'https://psqqqgmdvwlhcilmhbnq.supabase.co',
        anonKey: 'sb_publishable__WUPAGC4v5ePi_muhJI-Mw_cFDdpVq-'
      };
      return {
        url: String(saved.url || preset.url || '').replace(/\/+$/, ''),
        anonKey: String(saved.anonKey || preset.anonKey || '')
      };
    },
    saveConfig: function (url, anonKey) {
      localStorage.setItem(CONFIG_KEY, JSON.stringify({
        url: String(url || '').trim().replace(/\/+$/, ''),
        anonKey: String(anonKey || '').trim()
      }));
    },
    loadRemoteConfig: async function () {
      if (this.configured()) return this.config();
      try {
        var res = await fetch('/api/config');
        if (!res.ok) return this.config();
        var body = await res.json();
        if (body && body.configured) {
          this.saveConfig(body.supabaseUrl, body.supabaseAnonKey);
        }
      } catch (e) { /* fora da Vercel, segue com a config salva */ }
      return this.config();
    },
    configured: function () {
      var c = this.config();
      return /^https:\/\/.+\.supabase\.co$/.test(c.url) && c.anonKey.length > 20;
    },

    /* ---------- backup local ---------- */
    collect: function () {
      var data = {};
      DATA_KEYS.forEach(function (key) {
        var value = localStorage.getItem(key);
        if (value !== null) data[key] = value;
      });
      var accounts = readJSON('nill-demo-accounts', []);
      return {
        app: 'nill-bank',
        version: 1,
        createdAt: new Date().toISOString(),
        accounts: Array.isArray(accounts) ? accounts.length : 0,
        data: data
      };
    },
    validate: function (backup) {
      if (!backup || backup.app !== 'nill-bank' || !backup.data || typeof backup.data !== 'object') {
        throw new Error('Esse arquivo não é um backup do nill bank.');
      }
      if (backup.data['nill-demo-accounts']) {
        var parsed = JSON.parse(backup.data['nill-demo-accounts']);
        if (!Array.isArray(parsed)) throw new Error('As contas do backup estão quebradas.');
      }
      return backup;
    },
    snapshot: function (label) {
      var snaps = readJSON(SNAP_KEY, []);
      snaps.unshift({ label: label || 'Cópia automática', backup: this.collect() });
      snaps = snaps.slice(0, 5);
      localStorage.setItem(SNAP_KEY, JSON.stringify(snaps));
      return snaps;
    },
    snapshots: function () { return readJSON(SNAP_KEY, []); },
    restore: function (backup) {
      this.validate(backup);
      this.snapshot('Antes de restaurar');
      Object.keys(backup.data).forEach(function (key) {
        if (DATA_KEYS.indexOf(key) >= 0) localStorage.setItem(key, backup.data[key]);
      });
      sessionStorage.removeItem('nill-current-email');
    },
    download: function () {
      var backup = this.collect();
      var blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'nill-bank-backup-' + backup.createdAt.slice(0, 10) + '.json';
      a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
      return backup;
    },

    /* ---------- Supabase (REST, sem biblioteca) ---------- */
    _fetch: async function (path, options) {
      var c = this.config();
      if (!this.configured()) throw new Error('Configura a URL e a chave pública do Supabase primeiro.');
      options = options || {};
      var session = readJSON(SESSION_KEY, null);
      var headers = Object.assign({
        apikey: c.anonKey,
        'Content-Type': 'application/json'
      }, options.headers || {});
      if (session && session.access_token && !options.anon) {
        headers.Authorization = 'Bearer ' + session.access_token;
      }
      var res = await fetch(c.url + path, Object.assign({}, options, { headers: headers }));
      var text = await res.text();
      var body = null;
      try { body = text ? JSON.parse(text) : null; } catch (e) { body = text; }
      if (!res.ok) {
        var msg = (body && (body.message || body.msg || body.error_description || body.error)) || ('Erro ' + res.status);
        throw new Error(msg);
      }
      return body;
    },
    testConnection: async function () {
      await this._fetch('/auth/v1/health', { anon: true });
      return true;
    },
    signUp: async function (email, password) {
      var body = await this._fetch('/auth/v1/signup', {
        method: 'POST', anon: true,
        body: JSON.stringify({ email: email, password: password })
      });
      if (body && body.access_token) localStorage.setItem(SESSION_KEY, JSON.stringify(body));
      return body;
    },
    signIn: async function (email, password) {
      var body = await this._fetch('/auth/v1/token?grant_type=password', {
        method: 'POST', anon: true,
        body: JSON.stringify({ email: email, password: password })
      });
      localStorage.setItem(SESSION_KEY, JSON.stringify(body));
      return body;
    },
    verifyCode: async function (email, token) {
      var code = String(token || '').replace(/\D/g, '');
      var types = ['signup', 'email'];
      var lastError = null;
      for (var i = 0; i < types.length; i++) {
        try {
          var body = await this._fetch('/auth/v1/verify', {
            method: 'POST', anon: true,
            body: JSON.stringify({ type: types[i], email: email, token: code })
          });
          if (body && body.access_token) localStorage.setItem(SESSION_KEY, JSON.stringify(body));
          return body;
        } catch (e) { lastError = e; }
      }
      throw lastError;
    },
    resendCode: async function (email) {
      return this._fetch('/auth/v1/resend', {
        method: 'POST', anon: true,
        body: JSON.stringify({ type: 'signup', email: email })
      });
    },
    /* chave Pix na forma canonica: sem @, sem espacos, CPF/telefone so
       digitos. Quem envia e quem recebe usam a MESMA normalizacao,
       senao "@usuario" nunca casa com "usuario" e o Pix nao chega. */
    pixNormKey: function (key) {
      var k = String(key || '').trim().toLowerCase().replace(/\s+/g, '');
      if (!k) return '';
      if (k.indexOf('@') === 0) k = k.slice(1);
      var digits = k.replace(/\D/g, '');
      if (digits.length >= 10 && /^[+()\-.\d]+$/.test(k)) {
        if (digits.length === 13 && digits.indexOf('55') === 0) digits = digits.slice(2);
        return digits;
      }
      return k;
    },
    /* variantes pra achar Pix antigo gravado sem normalizar */
    pixKeyVariants: function (key) {
      var raw = String(key || '').trim().toLowerCase();
      var norm = this.pixNormKey(key);
      var out = [norm, raw, '@' + norm];
      if (/^\d{11}$/.test(norm)) {
        out.push(norm.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4'));
        out.push('55' + norm);
      }
      return out.filter(function (v, i) { return v && out.indexOf(v) === i; });
    },
    pixSendCloud: async function (destino, valor, descricao, de) {
      var cfg = this.config();
      if (!cfg || !this.configured()) return false;
      var r = await fetch(cfg.url + '/rest/v1/pix_pendentes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', apikey: cfg.anonKey, Authorization: 'Bearer ' + cfg.anonKey, Prefer: 'return=minimal' },
        body: JSON.stringify({ destino: this.pixNormKey(destino), valor: valor, descricao: descricao || '', de: de || '' })
      });
      return r.ok;
    },
    _pixInflight: false,
    _pixWatcher: false,
    pixToast: function (message) {
      try {
        var el = document.getElementById('nill-pix-toast');
        if (!el) {
          el = document.createElement('div');
          el.id = 'nill-pix-toast';
          el.setAttribute('role', 'status');
          el.setAttribute('aria-live', 'polite');
          el.style.cssText = 'position:fixed;left:50%;bottom:28px;transform:translate(-50%,16px);z-index:99999;background:#111;color:#fff;padding:14px 20px;border-radius:999px;font:500 15px Outfit,system-ui,sans-serif;box-shadow:0 12px 32px rgba(0,0,0,.28);opacity:0;pointer-events:none;transition:opacity .3s,transform .3s;max-width:min(92vw,480px);text-align:center';
          document.body.appendChild(el);
        }
        el.textContent = message;
        requestAnimationFrame(function () { el.style.opacity = '1'; el.style.transform = 'translate(-50%,0)'; });
        clearTimeout(el._timer);
        el._timer = setTimeout(function () { el.style.opacity = '0'; el.style.transform = 'translate(-50%,16px)'; }, 4200);
      } catch (e) {}
    },
    _pixNotify: function (items, balance, source) {
      if (!items || !items.length) return;
      var total = items.reduce(function (s, i) { return s + Number(i.amount || 0); }, 0);
      var money = function (v) { return Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }); };
      var from = items.length === 1 && items[0].from ? ' de ' + items[0].from : '';
      this.pixToast('Pix recebido: +' + money(total) + from);
      try {
        window.dispatchEvent(new CustomEvent('nill-pix-recebido', {
          detail: { count: items.length, total: total, items: items, balance: balance, source: source || 'cloud' }
        }));
      } catch (e) {}
    },
    /* e-mail da conta neste aparelho: sessao atual ou conta lembrada
       (quem so reabriu o site sem logar de novo tambem recebe) */
    _pixCurrentEmail: function () {
      var email = sessionStorage.getItem('nill-current-email') || localStorage.getItem('nill-current-email') || '';
      if (!email) {
        try { email = (JSON.parse(localStorage.getItem('nill-remembered') || 'null') || {}).email || ''; } catch (e) {}
      }
      return String(email || '').trim().toLowerCase();
    },
    pixReceiveCloud: async function () {
      if (this._pixInflight) return 0;
      var cfg = this.config();
      if (!cfg || !this.configured()) return 0;
      var email = this._pixCurrentEmail();
      if (!email) return 0;
      this._pixInflight = true;
      try {
        var accounts = [];
        try { accounts = JSON.parse(localStorage.getItem('nill-demo-accounts') || '[]'); } catch (e) {}
        var idx = accounts.findIndex(function (a) { return String(a.email || '').trim().toLowerCase() === email; });
        if (idx < 0) return 0;
        var account = accounts[idx];
        var seenKeys = {};
        var self = this;
        var rawKeys = [account.email, account.username, account.pixKey]
          .concat((account.pixKeys || []).map(function (k) { return k && k.value; }));
        var keys = [];
        rawKeys.forEach(function (k) {
          self.pixKeyVariants(k).forEach(function (v) {
            if (v && !seenKeys[v]) { seenKeys[v] = 1; keys.push(v); }
          });
        });
        var items = [];
        var seenRows = {};
        for (var i = 0; i < 1; i++) {
          try {
            var orFilter = keys.map(function (k) { return 'destino.eq.' + encodeURIComponent(k); }).join(',');
            var r = await fetch(cfg.url + '/rest/v1/pix_pendentes?or=(' + orFilter + ')&recebido=eq.false&select=*', {
              headers: { apikey: cfg.anonKey, Authorization: 'Bearer ' + cfg.anonKey }
            });
            var rows = r.ok ? await r.json() : [];
            if (!Array.isArray(rows) || !rows.length) {
              /* reserva: busca chave por chave (e-mail incluso), caso o
                 or= tropece em alguma chave com caractere especial */
              rows = [];
              for (var q = 0; q < keys.length; q++) {
                try {
                  var rq = await fetch(cfg.url + '/rest/v1/pix_pendentes?destino=eq.' + encodeURIComponent(keys[q]) + '&recebido=eq.false&select=*', {
                    headers: { apikey: cfg.anonKey, Authorization: 'Bearer ' + cfg.anonKey }
                  });
                  if (rq.ok) rows = rows.concat(await rq.json());
                } catch (e) {}
              }
            }
            for (var j = 0; j < rows.length; j++) {
              var row = rows[j];
              if (seenRows[row.id]) continue;
              seenRows[row.id] = 1;
              /* reserva a linha antes de creditar: outra aba/aparelho
                 não credita o mesmo Pix de novo */
              var claim = await fetch(cfg.url + '/rest/v1/pix_pendentes?id=eq.' + encodeURIComponent(row.id) + '&recebido=eq.false', {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json', apikey: cfg.anonKey, Authorization: 'Bearer ' + cfg.anonKey, Prefer: 'return=representation' },
                body: JSON.stringify({ recebido: true })
              });
              if (!claim.ok) continue;
              var claimed = null;
              try { claimed = await claim.json(); } catch (e) {}
              if (!Array.isArray(claimed) || !claimed.length) continue;
              account.balance = Math.round((Number(account.balance || 0) + Number(row.valor || 0)) * 100) / 100;
              account.transactions = account.transactions || [];
              account.transactions.push({ type: 'Pix recebido', recipient: row.de || '', amount: Number(row.valor || 0), description: row.descricao || '', direction: 'in', date: Date.now() });
              items.push({ amount: Number(row.valor || 0), from: row.de || '', description: row.descricao || '' });
            }
          } catch (e) {}
        }
        if (items.length) {
          /* relê antes de salvar pra não apagar mudança de outra aba */
          var fresh = [];
          try { fresh = JSON.parse(localStorage.getItem('nill-demo-accounts') || '[]'); } catch (e) {}
          var fIdx = fresh.findIndex(function (a) { return String(a.email || '').trim().toLowerCase() === email; });
          if (fIdx >= 0 && fresh[fIdx] !== account) {
            var base = fresh[fIdx];
            var added = items.reduce(function (s, it) { return s + it.amount; }, 0);
            base.balance = Math.round((Number(base.balance || 0) + added) * 100) / 100;
            base.transactions = (base.transactions || []).concat(account.transactions.slice(-items.length));
            accounts = fresh; account = base;
          }
          localStorage.setItem('nill-demo-accounts', JSON.stringify(accounts));
          this._pixNotify(items, account.balance, 'cloud');
        }
        return items.length;
      } finally {
        this._pixInflight = false;
      }
    },
    /* Pix recebido atualiza sozinho: confere a nuvem a cada 6s
       (e ao voltar pra aba), sem precisar dar refresh */
    startPixWatcher: function () {
      if (this._pixWatcher) return;
      this._pixWatcher = true;
      var self = this;
      var check = function () {
        if (!self._pixCurrentEmail()) return;
        self.pixReceiveCloud();
      };
      setTimeout(check, 600);
      setInterval(check, 6000);
      document.addEventListener('visibilitychange', check);
      window.addEventListener('focus', check);
      window.addEventListener('online', check);
      /* outra aba creditou (admin, Pix local ou nuvem): avisa aqui */
      window.addEventListener('storage', function (ev) {
        if (ev.key !== 'nill-demo-accounts' || !ev.newValue) return;
        var email = sessionStorage.getItem('nill-current-email') || localStorage.getItem('nill-current-email');
        if (!email) return;
        var find = function (raw) {
          try {
            var list = JSON.parse(raw || '[]');
            return list.find(function (a) { return String(a.email || '').trim().toLowerCase() === email; }) || null;
          } catch (e) { return null; }
        };
        var before = find(ev.oldValue), after = find(ev.newValue);
        if (!after) return;
        var diff = Math.round((Number(after.balance || 0) - Number(before ? before.balance || 0 : 0)) * 100) / 100;
        if (diff <= 0) return;
        var txs = (after.transactions || []).filter(function (t) { return t.direction === 'in'; });
        var last = txs[txs.length - 1] || {};
        self._pixNotify([{ amount: diff, from: last.recipient || '', description: last.description || '' }], after.balance, 'storage');
      });
    },
    signOut: function () { localStorage.removeItem(SESSION_KEY); },
    ensureSession: async function () {
      var s = this.session();
      if (!s || !s.user) return null;
      var expires = s.expires_at ? s.expires_at * 1000 : 0;
      if (expires && expires > Date.now() + 60000) return s;
      if (!s.refresh_token) return s;
      try {
        var body = await this._fetch('/auth/v1/token?grant_type=refresh_token', {
          method: 'POST', anon: true,
          body: JSON.stringify({ refresh_token: s.refresh_token })
        });
        if (body && body.access_token) {
          if (!body.user) body.user = s.user;
          localStorage.setItem(SESSION_KEY, JSON.stringify(body));
          return body;
        }
      } catch (e) { localStorage.removeItem(SESSION_KEY); return null; }
      return s;
    },
    session: function () { return readJSON(SESSION_KEY, null); },
    userEmail: function () {
      var s = this.session();
      return (s && s.user && s.user.email) || '';
    },
    uploadBackup: async function () {
      var s = this.session();
      if (!s || !s.user) throw new Error('Entra na sua conta do Supabase primeiro.');
      var backup = this.collect();
      await this._fetch('/rest/v1/backups', {
        method: 'POST',
        headers: { Prefer: 'return=minimal' },
        body: JSON.stringify({ owner_id: s.user.id, email: s.user.email, payload: backup })
      });
      return backup;
    },
    listCloudBackups: async function () {
      var s = this.session();
      if (!s || !s.user) throw new Error('Entra na sua conta do Supabase primeiro.');
      return this._fetch('/rest/v1/backups?select=id,created_at,payload&order=created_at.desc&limit=10');
    },
    /* guarda sozinho no Supabase: entra ou cria a conta da nuvem com o
       mesmo e-mail e senha do site e envia o backup. Nunca trava o site. */
    autoSync: async function (email, password) {
      try {
        await this.loadRemoteConfig();
        if (!this.configured()) return 'sem-config';
        var s = await this.ensureSession();
        if ((!s || !s.user) && email && password) {
          try { await this.signIn(email, password); }
          catch (e) { await this.signUp(email, password); }
          s = this.session();
        }
        if (!s || !s.user) return 'sem-sessao';
        await this.uploadBackup();
        try {
          localStorage.setItem('nill-last-cloud-hash', localStorage.getItem('nill-demo-accounts') || '');
        } catch (e) {}
        return 'guardado';
      } catch (e) { try{localStorage.setItem('nill-sync-erro',String(e&&e.message||e));}catch(_){} return 'erro'; }
    },
    /* traz a conta da nuvem pra este aparelho: entra no Supabase com o
       mesmo e-mail e senha, baixa o backup mais novo e restaura aqui. */
    restoreFromCloud: async function (email, password) {
      await this.loadRemoteConfig();
      if (!this.configured()) return false;
      await this.signIn(email, password);
      var backups = await this.listCloudBackups();
      if (!backups || !backups.length || !backups[0].payload) return false;
      this.restore(backups[0].payload);
      try {
        localStorage.setItem('nill-last-cloud-hash', localStorage.getItem('nill-demo-accounts') || '');
      } catch (e) {}
      return true;
    },
    pixTransfer: async function (key, amountCents, description) {
      return this._fetch('/rest/v1/rpc/pix_transfer', {
        method: 'POST',
        body: JSON.stringify({ p_key: key, p_amount_cents: amountCents, p_description: description || '' })
      });
    }
  };

  window.NillDB = NillDB;
  NillDB.startPixWatcher();
})();
