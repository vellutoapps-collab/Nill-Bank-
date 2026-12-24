// Vercel Serverless Function: entrega pro site só a configuração pública
// do Supabase, lida das variáveis de ambiente da Vercel.
// Na Vercel, em Settings > Environment Variables, cadastre:
//   SUPABASE_URL      = https://seuprojeto.supabase.co
//   SUPABASE_ANON_KEY = chave pública (anon) do projeto
// A chave secreta (service_role) NUNCA entra aqui.
module.exports = (req, res) => {
  const url =
    process.env.SUPABASE_URL ||
    process.env.NEXT_PUBLIC_SUPABASE_URL ||
    process.env.VITE_SUPABASE_URL ||
    '';
  const anonKey =
    process.env.SUPABASE_ANON_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    process.env.VITE_SUPABASE_ANON_KEY ||
    '';
  res.setHeader('Cache-Control', 'no-store');
  res.status(200).json({
    supabaseUrl: url.replace(/\/+$/, ''),
    supabaseAnonKey: anonKey,
    configured: Boolean(url && anonKey)
  });
};
