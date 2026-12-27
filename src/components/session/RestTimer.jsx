import { useState, useEffect, useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { startRest, adjustRest, cancelRest, getRest, onFinish } from '../../adapters/restTimer';
import { extraLabel } from '../../domain/live';
import { nextSetBody } from '../../domain/session';
import { useExit } from '../../hooks/useExit';
import { RecordStrip } from './RecordStrip';
import { fmtTime } from './time';

// ─── REST TIMER ───────────────────────────────────────────────────────────
// La cuenta atrás, los pitidos y la notificación los lleva adapters/restTimer.js
// (nativo en la app Android, web en navegador / iOS). Aquí solo se pinta: una
// barra fija abajo, a la vista aunque se mire otro ejercicio (Spotify, encima).

// El descanso sigue aunque se cambie de pestaña o Android recargue la app: su
// fin (endAt) se guarda con la sesión en curso y al volver se retoma.
// `set`: número de la serie que toca; `away`: se está mirando otro ejercicio; `record`: si la que se acaba de hacer es récord.
export function RestTimer({ seconds, endAt, extra = 0, next, set, away, record, onDone, onEndAtChange }) {
  const box = useRef(null);
  const over = useRef(false); // se ha acabado solo: se enciende antes de irse
  useExit(box, (ghost) => {
    const gone = { opacity: 0, transform: 'translateY(100%)' };
    if (!over.current) return { out: [gone] };
    ghost.classList.add('over');
    ghost.querySelector('text').textContent = fmtTime(0);
    return { out: [{ opacity: 1, transform: 'none' }, { opacity: 1, transform: 'none', offset: 0.8 }, gone], ms: 1300 };
  });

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
    const off = onFinish((rest) => {
      over.current = !!rest; // null: se ha saltado desde la notificación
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

  // Spotify y los avisos se ponen encima, mida lo que mida.
  useLayoutEffect(() => {
    if (box.current?.offsetHeight) document.documentElement.style.setProperty('--rest-h', `${box.current.offsetHeight + (box.current.querySelector('.record')?.offsetHeight ?? 0)}px`);
  });

  const left = Math.max(0, Math.min(1, remaining / seconds));
  // «Objetivo: 40 kg × 9» → «40 kg × 9»: al lado de la cuenta atrás ya se entiende.
  const what = next.lastText.replace(/^(Objetivo|Última vez): /, '') || next.setText;

  return createPortal(
    <div className="rest-timer" role="timer" aria-label="Descanso" ref={box}>
      {record && <RecordStrip record={record} />}
      <svg width="50" height="50" viewBox="0 0 64 64" aria-hidden="true">
        <circle cx="32" cy="32" r="27" fill="none" stroke="var(--border)" strokeWidth="5" />
        <circle className="rest-ring" cx="32" cy="32" r="27" fill="none" stroke="var(--accent)" strokeWidth="5" strokeLinecap="round" pathLength="1" strokeDasharray="1" strokeDashoffset={1 - left} />
        <text x="32" y="37.5" textAnchor="middle" fill="var(--text)" fontSize="15" fontWeight="700" fontFamily="'JetBrains Mono', monospace">{fmtTime(remaining)}</text>
      </svg>
      <div className="rest-next">
        <small>{away || set === 1 ? next.exercise : `Después, serie ${set}`}</small>
        <b>{what}</b>
        {extra > 0 && <small className="rest-extra">{extraLabel(extra)}</small>}
      </div>
      <button className="timer-adj-btn" aria-label="Quitar 30 segundos" onClick={() => handleAdjust(-30)}>−30</button>
      <button className="timer-adj-btn" aria-label="Sumar 30 segundos" onClick={() => handleAdjust(30)}>+30</button>
      <button className="timer-skip-btn" onClick={handleSkip}>Saltar</button>
    </div>,
    document.body,
  );
}
