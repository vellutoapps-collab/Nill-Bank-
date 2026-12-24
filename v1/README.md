# nill bank

Banco fictício para roleplay no Roblox. Site estático, sem build: é só publicar a pasta.

## Rodar local

```bash
python3 -m http.server 8000
# abrir http://localhost:8000
```

## Publicar

Qualquer hospedagem estática serve (Vercel, Netlify, Hostinger). Domínio comprado: **nillbnk.site**. Aponte o domínio pra hospedagem e publique a pasta inteira. A página `404.html`, `robots.txt` e `sitemap.xml` já estão prontos.

## Como os dados funcionam hoje

Versão demonstrativa: contas, saldo fictício e movimentações ficam no `localStorage` do navegador de cada pessoa (`nill-demo-accounts`). Senha guardada só embaralhada (salt + SHA-256). Pix credita quem recebe quando a conta existe no mesmo navegador, bloqueia chave inexistente, Pix pra si mesmo e valor acima do saldo.

Limite: pessoas em aparelhos diferentes não enxergam a conta uma da outra.

## Ligar o backend de verdade (Supabase)

1. Crie um projeto no Supabase e rode `backend/supabase-schema.sql` no SQL Editor.
2. Ative Auth por e-mail/senha.
3. Na Vercel, em Settings > Environment Variables, cadastre `SUPABASE_URL` e `SUPABASE_ANON_KEY` (veja `.env.example`) e faça um novo deploy. A função `api/config.js` entrega essa configuração pública pro site, e a página `/backup/` conecta sozinha.
4. No front, troque as leituras/escritas de `nill-demo-accounts` por chamadas ao Supabase:
   - abrir conta: `supabase.auth.signUp` + insert em `accounts` (saldo inicial já vem do padrão da tabela)
   - login: `supabase.auth.signInWithPassword`
   - conta/extrato: select em `accounts` e `transactions` (RLS já limita à própria conta)
   - Pix: `supabase.rpc('pix_transfer', { p_key, p_amount_cents, p_description })` — atômico, ninguém edita saldo pelo cliente
5. A chave pública (anon) pode ir no front; a `service_role` nunca.

## Estrutura

- `index.html` — página inicial
- `abrir-conta/` — fluxo de abertura (pessoal, PJ, kids, login, aprovação)
- `acesso/cliente/` — login
- `conta/` — painel da conta
- `pix/`, `pagar/`, `cartoes/`, `extrato/`, `servicos/`
- `programa_de_parceiros/indique-e-ganhe/` — indicação
- `educacao-financeira/dicas-e-aprendizado/`
- `saiba-mais/` — conta PJ e Nill Kids
- `backup/` — exportar/importar backup e backup na nuvem (Supabase)
- `legal/` — termos de uso e privacidade
- `backend/` — schema do Supabase
