/* nill bank: guarda a conta no Supabase sozinho, sem clicar em backup.
   Se a sessao da nuvem existe e os dados mudaram, envia uma copia nova. */
(function () {
  function check() {
    if (!window.NillDB) return;
    var session = NillDB.session();
    if (!session || !session.user) return;
    var current = localStorage.getItem('nill-demo-accounts') || '';
    if (!current || current === localStorage.getItem('nill-last-cloud-hash')) return;
    NillDB.autoSync();
  }
  setTimeout(check, 1500);
  setInterval(check, 4000);
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'hidden') check();
  });
})();
