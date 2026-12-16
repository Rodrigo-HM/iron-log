import { Component } from 'react';

// Si algo de la interfaz falla, en vez de quedarse la pantalla vacía se
// muestra el error (para poder enviarlo) y un botón para recargar. Los datos
// de la sesión en curso están guardados en el dispositivo y se recuperan.
export class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    try {
      localStorage.setItem('iron_log_last_error', JSON.stringify({
        at: new Date().toISOString(),
        message: String(error?.message ?? error),
        stack: String(error?.stack ?? '').slice(0, 2000),
        component: String(info?.componentStack ?? '').slice(0, 1500)
      }));
    } catch {}
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    return (
      <div style={{ padding: '48px 20px', color: '#f5f5f5', fontFamily: 'system-ui, sans-serif' }}>
        <h2 style={{ fontSize: 20, marginBottom: 12 }}>Algo ha fallado</h2>
        <p style={{ fontSize: 14, color: '#a3a3a3', marginBottom: 16 }}>
          Tu entreno en curso está guardado. Pulsa recargar para seguir.
          Si se repite, haz una captura de este texto.
        </p>
        <pre style={{
          fontSize: 11, whiteSpace: 'pre-wrap', wordBreak: 'break-word',
          background: '#141414', border: '1px solid #262626', padding: 12,
          maxHeight: '40vh', overflow: 'auto', marginBottom: 20
        }}>
          {String(error?.message ?? error)}
          {'\n\n'}
          {String(error?.stack ?? '').slice(0, 800)}
        </pre>
        <button
          onClick={() => window.location.reload()}
          style={{
            width: '100%', padding: 14, fontSize: 15, fontWeight: 700,
            background: '#f5f5f5', color: '#0a0a0a', border: 'none'
          }}
        >
          Recargar
        </button>
      </div>
    );
  }
}
