export default function AvisoConfig() {
  return (
    <div className="auth-container">
      <div className="auth-card">
        <h1 className="auth-title">Falta configurar Supabase</h1>
        <p className="auth-subtitle">
          Crea el archivo <code>.env.local</code> (o las variables de entorno de tu hosting) con
          <br />
          <code>NEXT_PUBLIC_SUPABASE_URL</code> y <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code>.
        </p>
        <p className="text-muted">Los pasos están en el README.</p>
      </div>
    </div>
  );
}
