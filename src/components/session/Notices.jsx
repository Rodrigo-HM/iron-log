// Los recuadros del entreno: objetivo, aproximación, avisos. Solo pintan lo que reciben.

import { useState, useEffect } from 'react';
import { fmtKg } from '../../domain/target';
import { restOf } from '../../domain/routine';
import { lastSummary, restLabel } from '../../domain/session';
import { restAdvice } from '../../domain/warmup';

export function ExerciseTarget({ exDef, deloadSets }) {
  const label = exDef.scheme === 'topback'
    ? `Top ${exDef.topReps[0]}-${exDef.topReps[1]} · Back ${exDef.backReps[0]}-${exDef.backReps[1]} × ${exDef.backSets} · Descanso ${restLabel(restOf(exDef))}`
    : `${deloadSets ?? exDef.sets ?? '?'} × ${exDef.reps[0]}-${exDef.reps[1]} reps · Descanso ${restLabel(restOf(exDef))}`;
  return <div className="exercise-target">{label}</div>;
}

/** `lastDay`: nombre del día, si después lo ha hecho también en otro. */
export function GoalBox({ target, lastSession, lastDay, adjusted }) {
  if (!target) return null;
  const last = lastSummary(lastSession);
  return (
    <div className={`exercise-goal${target.stale ? ' stale' : ''}${target.deload ? ' deload' : ''}`}>
      <div className="exercise-goal-text">{target.text}</div>
      <div className="exercise-goal-reason">{target.reason}</div>
      {adjusted && <div className="exercise-goal-now">Ahora te quedan: {adjusted}</div>}
      {last && <div className="exercise-goal-last">Última vez{lastDay && ` en ${lastDay}`}: {last}</div>}
    </div>
  );
}

export function RestWarning({ warning }) {
  const { muscle, days, usual } = warning;
  return (
    <div className="rest-warning">
      <div className="rest-warning-title">Poco descanso de {muscle}</div>
      <div className="rest-warning-text">
        Lo entrenaste {days === 1 ? 'ayer' : `hace ${days} días`} y lo normal en ti son {usual}. {restAdvice(warning)} Si te sale como siempre, sigue tu objetivo.
      </div>
    </div>
  );
}

// Informativo: no se apunta. Un solo check para todas: el recuadro se pone en
// verde y se recoge. `done` se guarda con el entreno en marcha, para que no
// vuelva al cerrar el ejercicio o la app.
const WARMUP_OUT_MS = 1000; // igual que .warmup-wrap.out en styles.css
export function WarmupBox({ sets, done, onDone }) {
  const [leaving, setLeaving] = useState(false);
  useEffect(() => {
    if (!leaving) return;
    const t = setTimeout(() => setLeaving(false), WARMUP_OUT_MS);
    return () => clearTimeout(t);
  }, [leaving]);
  if (!sets.length || (done && !leaving)) return null;
  const finish = () => {
    if (leaving) return;
    try { navigator.vibrate?.(15); } catch {}
    setLeaving(true);
    onDone();
  };
  return (
    <div className={`warmup-wrap ${leaving ? 'out' : ''}`}>
      <div className="warmup-clip">
        <div className="warmup">
          <div className="warmup-main">
            <div className="warmup-title">{leaving ? 'Aproximación hecha' : 'Aproximación'}</div>
            <div className="warmup-sets">
              {sets.map((s, i) => (
                <span key={i} className="warmup-set">{s.kg > 0 ? `${fmtKg(s.kg)} kg` : 'Sin lastre'} × {s.reps}</span>
              ))}
            </div>
          </div>
          <button className="warmup-check" onClick={finish} aria-label="Aproximación hecha"><span>✓</span></button>
        </div>
      </div>
    </div>
  );
}

// Aviso en directo tras la última serie hecha (src/domain/live.js).
export function LiveTip({ tip }) {
  const [why, setWhy] = useState(false);
  if (!tip) return null;
  return (
    <div className={`live-tip ${tip.drop ? 'drop' : ''}`}>
      <div className="live-tip-label">AVISO · SERIE {tip.at + 1}</div>
      <div className="live-tip-text">{tip.text}</div>
      <button className="live-tip-why" onClick={() => setWhy(w => !w)}>{why ? 'Ocultar' : '¿Por qué?'}</button>
      {why && <div className="live-tip-reason">{tip.why}</div>}
    </div>
  );
}
