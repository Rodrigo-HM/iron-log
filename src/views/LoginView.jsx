import { useEffect, useState } from 'react';
import { justDeleted, onLoginError, signIn, signInWithGoogle } from '../adapters/auth';
import { acceptInvite, inviteInLink } from '../adapters/invites';
import { PrivacyPage } from '../components/PrivacyPage';
import { isIos, isStandalone } from '../adapters/webPush';

const GoogleLogo = () => (
  <svg width="18" height="18" viewBox="0 0 48 48" style={{ flexShrink: 0 }}>
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/>
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/>
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/>
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.18 1.48-4.97 2.31-8.16 2.31-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/>
      <path fill="none" d="M0 0h48v48H0z"/>
  </svg>
);

const OPENED = {
  rutina: ['Te han pasado una rutina', 'Entra con tu cuenta para verla y copiarla.'],
  amigo: ['Te han mandado un enlace del Club', 'Entra con tu cuenta para verlo.'],
};

/** Entrar. Con un enlace de invitación, crear la cuenta con Google. `opened`: ha abierto el enlace de una rutina ('rutina') o de un amigo ('amigo'). */
export function LoginView({ opened }) {
  const [invite, setInvite] = useState(inviteInLink);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState(null);
  const [privacy, setPrivacy] = useState(false);
  const [deleted, setDeleted] = useState(false);
  useEffect(() => { if (justDeleted()) setDeleted(true); }, []);
  useEffect(() => onLoginError(setMessage), []);

  const attempt = async (action) => {
    setLoading(true);
    setMessage(null);
    try { setMessage(await action() ?? null); } catch { setMessage('Sin conexión: prueba otra vez'); }
    setLoading(false);
  };
  const google = async (hint) => (await signInWithGoogle(hint)).error?.message;
  const handleSubmit = (e) => {
    e.preventDefault();
    attempt(async () => {
      if (!invite) return (await signIn(email, password)).error?.message;
      if (!await acceptInvite(invite, email.trim())) return 'Este enlace ya no vale: se ha usado, ha caducado o se ha anulado. Pide otro.';
      return google(email.trim());
    });
  };

  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', justifyContent: 'center', padding: '0 24px' }}>
      <div style={{ marginBottom: 40 }}>
        <div className="brand" style={{ justifyContent: 'center', marginBottom: 8 }}>
          <span className="brand-logo"><span className="brand-accent">IRON</span>LOG</span>
        </div>
        <div style={{ textAlign: 'center', fontFamily: "'JetBrains Mono', monospace", fontSize: 10, letterSpacing: '0.2em', color: 'var(--text-faint)', textTransform: 'uppercase' }}>
          Track · Progress · Dominate
        </div>
      </div>

      <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {invite && (
          <p className="login-note">
            <b>Te han invitado a Iron Log.</b> Escribe el correo de tu cuenta de Google: solo ese podrá usar la invitación.
          </p>
        )}
        {deleted && <p className="login-note" role="status"><b>Cuenta borrada</b> Tu cuenta y tus datos se han borrado.</p>}
        {opened && !invite && <p className="login-note"><b>{OPENED[opened][0]}</b> {OPENED[opened][1]}</p>}
        <input
          type="email"
          autoComplete="email"
          placeholder={invite ? 'Tu correo de Google' : 'Email'}
          value={email}
          onChange={e => setEmail(e.target.value)}
          required
          className="setting-input"
          style={{ width: '100%', padding: '14px 16px', fontSize: 16 }}
        />
        {!invite && (
          <input
            type="password"
            autoComplete="current-password"
            placeholder="Contraseña"
            value={password}
            onChange={e => setPassword(e.target.value)}
            required
            className="setting-input"
            style={{ width: '100%', padding: '14px 16px', fontSize: 16 }}
          />
        )}

        {message && <div role="alert" style={{ fontSize: 13, color: 'var(--red)', textAlign: 'center', padding: '8px 0' }}>{message}</div>}

        {invite
          ? <button type="submit" disabled={loading} className="google-btn"><GoogleLogo />Continuar con Google</button>
          : <button type="submit" className="primary-btn" style={{ marginTop: 8, marginBottom: 0 }} disabled={loading}>{loading ? 'Cargando...' : 'Entrar'}</button>}
      </form>

      {invite ? (
        <>
          {isIos() && !isStandalone() && (
            <p className="login-note">Cuando hayas entrado, pulsa Compartir → Añadir a pantalla de inicio y abre Iron Log siempre desde ese icono.</p>
          )}
          <p className="login-note small">
            Al continuar aceptas que se guarden tus entrenos y, solo si los apuntas, tu peso, sueño y molestias. Quien te invita ve cuántos días entrenas, y puedes borrarlo todo cuando quieras en Ajustes.
          </p>
          <button className="login-link" onClick={() => { setInvite(null); setMessage(null); }}>Ya tengo cuenta: entrar</button>
        </>
      ) : (
        <>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, margin: '20px 0' }}>
            <div style={{ flex: 1, height: 1, background: 'var(--border)' }} />
            <span style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 10, color: 'var(--text-faint)', letterSpacing: '0.15em' }}>O</span>
            <div style={{ flex: 1, height: 1, background: 'var(--border)' }} />
          </div>
          <button onClick={() => attempt(() => google())} disabled={loading} className="google-btn"><GoogleLogo />Continuar con Google</button>
          <p className="login-note">Para crear una cuenta necesitas una invitación: abre el enlace que te hayan mandado.</p>
        </>
      )}
      <button className="login-link" onClick={() => setPrivacy(true)}>Privacidad</button>
      {privacy && <PrivacyPage onBack={() => setPrivacy(false)} />}
    </div>
  );
}
