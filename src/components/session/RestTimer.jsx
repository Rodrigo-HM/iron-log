import { useState, useEffect, useRef } from 'react';
import { startRest, adjustRest, cancelRest, getRest, onFinish } from '../../adapters/restTimer';
import { nextSetBody } from '../../domain/session';
import { fmtTime } from './time';

// ─── REST TIMER ───────────────────────────────────────────────────────────
// La cuenta atrás, los pitidos y la notificación los lleva adapters/restTimer.js
// (nativo en la app Android, web en navegador / iOS). Aquí solo se pinta.

// El descanso sigue aunque se cambie de pestaña o Android recargue la app: su
// fin (endAt) se guarda con la sesión en curso y al volver se retoma.
export function RestTimer({ seconds, endAt, extra = 0, next, onDone, onEndAtChange, hidden = false }) {
  const endAtRef = useRef(endAt ?? Date.now() + seconds * 1000);
  const [remaining, setRemaining] = useState(() => Math.max(0, Math.ceil(((endAt ?? Date.now() + seconds * 1000) - Date.now()) / 1000)));
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;
  const onEndAtChangeRef = useRef(onEndAtChange);
  onEndAtChangeRef.current = onEndAtChange;

  useEffect(() => {
    const myEnd = endAtRef.current;
    // Descanso que terminó mientras no se veía la sesión.
    if (myEnd <= Date.now() + 300) {
      setRemaining(0);
      const t = setTimeout(() => onDoneRef.current?.(), 0);
      return () => clearTimeout(t);
    }
    // Si ya está en marcha (se volvió de otra pestaña), no se reinicia.
    const running = getRest();
    if (!running || running.endAt !== myEnd) {
      startRest({ endAt: myEnd, title: 'Descanso', body: nextSetBody(next), next });
    }
    const off = onFinish(() => {
      setRemaining(0);
      setTimeout(() => onDoneRef.current?.(), 0);
    });
    const interval = setInterval(() => {
      const rest = getRest();
      if (rest && rest.endAt !== endAtRef.current) {
        endAtRef.current = rest.endAt;
        onEndAtChangeRef.current?.(rest.endAt);
      }
      setRemaining(Math.max(0, Math.ceil((endAtRef.current - Date.now()) / 1000)));
    }, 250);
    return () => {
      // No se cancela: el descanso sigue (y pita) aunque esta vista desaparezca.
      off();
      clearInterval(interval);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleAdjust = async (delta) => {
    const end = await adjustRest(delta);
    if (end) {
      endAtRef.current = end;
      onEndAtChangeRef.current?.(end);
      setRemaining(Math.max(0, Math.ceil((end - Date.now()) / 1000)));
    }
  };

  const handleSkip = async () => {
    await cancelRest();
    onDoneRef.current?.();
  };

  const pct = Math.max(0, remaining / seconds);
  const circumference = 2 * Math.PI * 26;
  const dashoffset = circumference * (1 - pct);

  return (
    <>
    <div className="rest-timer" style={hidden ? { display: 'none' } : undefined}>
      <svg width="64" height="64" viewBox="0 0 64 64">
        <circle cx="32" cy="32" r="26" fill="none" stroke="var(--border)" strokeWidth="4" />
        <circle
          cx="32" cy="32" r="26"
          fill="none"
          stroke={remaining <= 10 ? 'var(--red)' : 'var(--accent)'}
          strokeWidth="4"
          strokeDasharray={circumference}
          strokeDashoffset={dashoffset}
          strokeLinecap="round"
          style={{ transform: 'rotate(-90deg)', transformOrigin: '32px 32px', transition: 'stroke-dashoffset 0.25s linear' }}
        />
        <text x="32" y="37" textAnchor="middle" fill="var(--text)" fontSize="14" fontFamily="'JetBrains Mono', monospace" fontWeight="700">
          {fmtTime(remaining)}
        </text>
      </svg>
      <div className="timer-controls">
        <button className="timer-adj-btn" onClick={() => handleAdjust(-30)}>−30s</button>
        <button className="timer-adj-btn" onClick={() => handleAdjust(30)}>+30s</button>
        <button className="timer-skip-btn" onClick={handleSkip}>Saltar</button>
      </div>
    </div>
      {extra > 0 && !hidden && (
        <div className="timer-extra">+{extra} s sumados a tu descanso: la serie ha ido al límite y aún te quedan más.</div>
      )}
    </>
  );
}
