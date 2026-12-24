/* nill bank — aparência: escuro (padrão), claro ou Liquid Glass */
(function () {
  var KEY = 'nill-aparencia';
  var theme = 'escuro';
  try { theme = localStorage.getItem(KEY) || 'escuro'; } catch (e) {}
  if (['escuro', 'claro', 'liquid'].indexOf(theme) < 0) theme = 'escuro';
  document.documentElement.dataset.aparencia = theme;
  if (theme === 'escuro') return;

  var surfaces = [
    '.wallet', '.mini', '.service', '.refer', '.tx-wrap', '.panel', '.card',
    '.send', '.asset', '.to-pill', '.step', '.rules', '.faq', '.link-card',
    '.reward', '.confirm-card', '.menu', '.bottom-nav', '.delete-dialog',
    '.option', '.choice', '.field-card', '.key-row', '.activity-row',
    '.tx-row', '.service-card', '.account-card', '.balance', '.summary',
    '.history', '.details', '.form-card', '.login-card', '.preview'
  ].join(',');

  var css = '';
  if (theme === 'claro') {
    css = [
      'body{background:#f2f2f7!important;color:#111!important}',
      surfaces + '{background:#fff!important;color:#111!important;border:1px solid #e5e5ea!important;box-shadow:0 8px 28px rgba(0,0,0,.06)!important}',
      '.wallet{background:linear-gradient(150deg,#fff,#ececf1)!important}',
      'p,small,.sub,.lead,.panel-copy,.mini-sub,.account-line,.card-num,.wallet-name,.eye-row,.kicker,.convert,.asset-sub,.confirm-title,.menu-email,.disclaimer,.status,.empty,.key-type{color:#6e6e73!important}',
      'input,select,textarea,.control,.username-input,.link-box,.note-field input{background:#fff!important;color:#111!important;border-color:#d1d1d6!important}',
      '.button,.continue,.copy,.cta,.confirm-main,.small-button,.learn{background:#111!important;color:#fff!important}',
      '.button.secondary,.share,.confirm-back,.logout,.back,.square,.top-nav a,.nav-pill{background:#e9e9ee!important;color:#111!important;border-color:#dcdce2!important}',
      '.top-nav a.active{background:#111!important;color:#fff!important}',
      '.confirm-details{background:#f2f2f7!important}',
      '.confirm-row{border-color:#e5e5ea!important}',
      '.confirm-row span:first-child{color:#6e6e73!important}',
      '.key{color:#111!important}',
      '.asset-icon,.confirm-avatar,.menu-avatar,.avatar{background:#e9e9ee!important;color:#111!important}',
      '.confirm-avatar.done{background:#22c55e!important;color:#fff!important}',
      '.overlay{background:rgba(20,20,25,.45)!important}',
      '.toast{background:#111!important;color:#fff!important}',
      '.bottom-nav a{color:#6e6e73!important}',
      '.bottom-nav a.active,.bottom-nav a[aria-current]{color:#111!important}'
    ].join('\n');
  } else {
    /* Liquid Glass só nos botões e menus: fundo e cards continuam os de sempre */
    css = [
      '.button,.continue,.copy,.cta,.confirm-main,.confirm-back,.small-button,.learn,.share,.logout,.back,.square,.top-nav a,.nav-pill,.upload,.delete-account-open,.use-max,.option,.key,.close,.plus,.eye,.remove,.toast,.bottom-nav,.menu,.overlay .confirm-card .confirm-actions button{' +
        'background:linear-gradient(145deg,rgba(255,255,255,.22),rgba(255,255,255,.07) 48%,rgba(255,255,255,.14))!important;color:#fff!important;' +
        'border:1px solid rgba(255,255,255,.38)!important;' +
        'backdrop-filter:blur(18px) saturate(190%)!important;-webkit-backdrop-filter:blur(18px) saturate(190%)!important;' +
        'box-shadow:inset 0 1px 0 rgba(255,255,255,.65),inset 0 -1px 0 rgba(255,255,255,.14),inset 1px 0 0 rgba(255,255,255,.2),0 12px 30px rgba(0,0,0,.38)!important;' +
        'border-radius:999px!important}',
      '.continue,.confirm-main,.cta,.copy{background:linear-gradient(145deg,rgba(255,255,255,.34),rgba(255,255,255,.14))!important}',
      '.top-nav a.active{background:linear-gradient(145deg,rgba(255,255,255,.42),rgba(255,255,255,.2))!important;color:#fff!important}',
      '.bottom-nav{border-radius:999px!important;margin:0 14px 14px!important;padding-left:10px!important;padding-right:10px!important}',
      '.bottom-nav a{color:rgba(255,255,255,.72)!important}',
      '.bottom-nav a.active,.bottom-nav a[aria-current]{color:#fff!important;background:linear-gradient(145deg,rgba(255,255,255,.24),rgba(255,255,255,.08))!important;border:1px solid rgba(255,255,255,.34)!important;border-radius:999px!important;box-shadow:inset 0 1px 0 rgba(255,255,255,.6)!important}',
      '.menu{border-radius:26px!important;background:linear-gradient(150deg,rgba(52,52,56,.72),rgba(28,28,30,.62))!important}',
      '.to-pill,.note-field input,input,select,textarea,.control,.username-input,.link-box{' +
        'background:linear-gradient(145deg,rgba(255,255,255,.16),rgba(255,255,255,.05))!important;' +
        'border:1px solid rgba(255,255,255,.3)!important;' +
        'backdrop-filter:blur(16px) saturate(180%)!important;-webkit-backdrop-filter:blur(16px) saturate(180%)!important;' +
        'box-shadow:inset 0 1px 0 rgba(255,255,255,.5)!important}',
      '.key{border-radius:20px!important}',
      '.option[aria-checked="true"]{border-color:rgba(255,255,255,.75)!important}'
    ].join('\n');
  }

  var style = document.createElement('style');
  style.id = 'nill-aparencia';
  style.textContent = css;
  document.head.appendChild(style);
})();
