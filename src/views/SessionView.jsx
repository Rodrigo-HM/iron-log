import { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import { getExerciseHistory } from '../lib/workouts';
import { EFFORT_LEVELS } from '../lib/effort';
import { liveAdvice, liveGoal, limitRest, restExtra, extraLabel } from '../lib/live';
import { saveActiveSession, loadActiveSession, clearActiveSession, addDiaryTodo } from '../lib/storage';
import { SessionDone } from '../components/SessionDone';
import { useTapInput } from '../lib/useTapInput';
import { mainExerciseName } from '../components/CheckInForm';
import { computeTarget, fmtKg, workingSets } from '../lib/target';
import { needsWarmup, pendingWarmup, warmupSets, warmupText } from '../lib/warmup';
import { restWarnings } from '../lib/recovery';
import { deloadSetCount, deloadTarget } from '../lib/deload';
import { kgMover, lastSetup } from '../lib/machine';
import { startRest, adjustRest, cancelRest, getRest, onFinish, ensureTimerPermissions, keepScreenOn, setWatchSession } from '../lib/restTimer';
import { watchStatus, syncWatch, clearWatch, takeWatchActions, onWatchAction, nextAfterSet, buildWatchSnapshot } from '../lib/watch';

// ─── HELPERS ─────────────────────────────────────────────────────────────

function getInitialSets(exDef, isDeload = false) {
  const sets = [];
  const count = (n) => (isDeload ? deloadSetCount(n, exDef.type) : n);
  if (exDef.scheme === 'topback') {
    sets.push({ kg: '', reps: '', effort: null, isTopSet: true });
    for (let i = 0; i < count(exDef.backSets); i++) {
      sets.push({ kg: '', reps: '', effort: null, isBackOff: true });
    }
  } else {
    for (let i = 0; i < count(exDef.sets); i++) {
      sets.push({ kg: '', reps: '', effort: null });
    }
  }
  return sets;
}

function buildEmptySession(day, dayIndex, isDeload = false) {
  return {
    date: new Date().toISOString().split('T')[0],
    workoutId: dayIndex,
    ...(isDeload ? { isDeload: true } : {}),
    exercises: (day.exercises ?? []).map(ex => ({
      name: ex.name,
      type: ex.type,
      scheme: ex.scheme || null,
      sets: getInitialSets(ex, isDeload)
    }))
  };
}

function fmtTime(sec) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

// ─── REST TIMER ───────────────────────────────────────────────────────────
// La cuenta atrás, los pitidos y la notificación los lleva lib/restTimer.js
// (nativo en la app Android, web en navegador / iOS). Aquí solo se pinta.

// El descanso sigue aunque se cambie de pestaña o Android recargue la app: su
// fin (endAt) se guarda con la sesión en curso y al volver se retoma.
function RestTimer({ seconds, endAt, extra = 0, next, onDone, onEndAtChange, hidden = false }) {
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

// Texto de la notificación del descanso: qué serie toca y qué se hizo la
// última vez en esa misma serie.
function nextSetInfo(exercise, lastSession, goalAt, extra = 0, warmups = []) {
  const sets = exercise.sets ?? [];
  const i = sets.findIndex(st => st.kg === '' || st.reps === '');
  if (i === -1) return { exercise: exercise.name, setText: '', lastText: '' };
  const goal = goalAt(i);
  const prev = lastSession?.sets?.[i];
  const hasPrev = prev && prev.kg !== '' && prev.kg != null && prev.reps !== '' && prev.reps != null;
  let lastText = '';
  if (warmups.length && !exercise.warmupDone) lastText = warmupText(warmups);
  else if (goal) lastText = goal.kg != null ? `Objetivo: ${fmtKg(goal.kg)} kg × ${goal.reps}` : `Objetivo: ${goal.down ? 'baja' : 'sube'} peso × ${goal.reps}`;
  else if (hasPrev) lastText = `Última vez: ${String(prev.kg).replace('.', ',')} kg × ${prev.reps}`;
  return {
    exercise: exercise.name,
    setText: `${extra > 0 ? `${extraLabel(extra)} · ` : ''}Serie ${i + 1} de ${sets.length}`,
    lastText,
  };
}

// Lo que se hizo la última vez, en una línea: "100 × 10 · 10 · 9 · 8".
function lastSummary(lastSession, unit = '') {
  const sets = (lastSession?.sets ?? []).filter(st => st.kg !== '' && st.kg != null && st.reps !== '' && st.reps != null);
  if (!sets.length) return '';
  const groups = [];
  for (const st of sets) {
    const kg = String(st.kg).replace('.', ',');
    const g = groups[groups.length - 1];
    if (g && g.kg === kg) g.reps.push(st.reps); else groups.push({ kg, reps: [st.reps] });
  }
  return groups.map(g => `${g.kg}${unit} × ${g.reps.join(' · ')}`).join(' + ');
}

// Series que quedan, si el objetivo ya no es el del principio: "47,5 kg × 8 · 8".
function adjustedSummary(exercise, target, goalAt) {
  const left = exercise.sets
    .map((st, i) => ({ st, i }))
    .filter(({ st }) => st.kg === '' || st.reps === '')
    .map(({ i }) => ({ goal: goalAt(i), base: target?.sets?.[i] }));
  if (left.length === exercise.sets.length || !left.length) return '';
  if (left.some(x => !x.goal || x.goal.kg == null)) return '';
  if (left.every(x => x.base && x.base.kg === x.goal.kg && Number(x.base.reps) === Number(x.goal.reps))) return '';
  return lastSummary({ sets: left.map(x => x.goal) }, ' kg');
}

function GoalBox({ target, lastSession, adjusted }) {
  if (!target) return null;
  const last = lastSummary(lastSession);
  return (
    <div className={`exercise-goal${target.stale ? ' stale' : ''}${target.deload ? ' deload' : ''}`}>
      <div className="exercise-goal-text">{target.text}</div>
      <div className="exercise-goal-reason">{target.reason}</div>
      {adjusted && <div className="exercise-goal-now">Ahora te quedan: {adjusted}</div>}
      {last && <div className="exercise-goal-last">Última vez: {last}</div>}
    </div>
  );
}

function RestWarning({ warning }) {
  const { muscle, exercise, days, usual } = warning;
  return (
    <div className="rest-warning">
      <div className="rest-warning-title">Poco descanso de {muscle}</div>
      <div className="rest-warning-text">
        Lo entrenaste {days === 1 ? 'ayer' : `hace ${days} días`} y lo normal en ti son {usual}. No te saltes la
        aproximación en {exercise} ni busques récord en la primera. Si te sale como siempre, sigue tu objetivo.
      </div>
    </div>
  );
}

// Informativo: no se apunta. Un solo check para todas: el recuadro se pone en
// verde y se recoge. `done` se guarda con el entreno en marcha, para que no
// vuelva al cerrar el ejercicio o la app.
const WARMUP_OUT_MS = 1000; // igual que .warmup-wrap.out en styles.css
function WarmupBox({ sets, done, onDone }) {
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

function nextSetBody(next) {
  if (!next) return '';
  return ['Siguiente: ' + next.exercise, next.setText.toLowerCase(), next.lastText.replace('Última vez:', 'la última vez')]
    .filter(Boolean).join(' · ');
}

// ─── NOTAS POR EJERCICIO ─────────────────────────────────────────────────
// Se guardan con la sesión (campo "note" del ejercicio), salen la próxima vez
// y le llegan al entrenador.

function fmtShortDate(iso) {
  const [, m, d] = (iso ?? '').split('-');
  return d && m ? `${Number(d)}/${Number(m)}` : '';
}

// Ajustes fijos de la máquina (asiento, agarre…). Se guardan con la sesión en la
// que se escriben (campo "setup") y salen siempre, a diferencia de la nota.
function SetupLine({ value, onChange }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  useEffect(() => { setDraft(value); }, [value]);
  if (!editing) {
    return (
      <button className={value ? 'setup-line' : 'note-add-btn'} onClick={() => setEditing(true)}>
        {value ? <><span className="setup-label">⚙ Ajustes:</span> {value}</> : '⚙ Añadir ajustes fijos (asiento, agarre…)'}
      </button>
    );
  }
  const commit = () => {
    const t = draft.trim();
    if (t !== value) onChange(t);
    setEditing(false);
  };
  return (
    <input
      className="note-input setup-input"
      type="text"
      autoFocus
      placeholder="Asiento 3, pecho 2, agarre neutro…"
      value={draft}
      maxLength={120}
      onChange={e => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); }}
    />
  );
}

function PrevNote({ history, setup, onKeep }) {
  const today = new Date().toISOString().slice(0, 10);
  const prev = (history ?? []).find(h => h.note && h.date !== today);
  if (!prev || prev.note.trim() === setup) return null;
  return (
    <div className="prev-note">
      <span className="prev-note-label">📝 Nota del {fmtShortDate(prev.date)}:</span> {prev.note}
      {!setup && prev.note.trim().length <= 120 && (
        <button className="prev-note-keep" onClick={() => onKeep(prev.note.trim())}>Dejar como ajuste fijo</button>
      )}
    </div>
  );
}

function NoteField({ value, onChange }) {
  const [open, setOpen] = useState(!!value);
  const [draft, setDraft] = useState(value);
  useEffect(() => { setDraft(value); if (value) setOpen(true); }, [value]);
  if (!open) {
    return (
      <button className="note-add-btn" onClick={() => setOpen(true)}>📝 Añadir nota</button>
    );
  }
  const commit = () => {
    const t = draft.trim();
    if (t !== value) onChange(t);
    if (!t) setOpen(false);
  };
  return (
    <textarea
      className="note-input"
      rows={2}
      autoFocus={!value}
      placeholder="Ajustes de la máquina, molestias, cómo ha ido…"
      value={draft}
      maxLength={300}
      onChange={e => setDraft(e.target.value)}
      onBlur={commit}
    />
  );
}

// ─── EFFORT SELECTOR ─────────────────────────────────────────────────────

function EffortSelector({ value, prevValue, onChange }) {
  const showPrev = !value && prevValue;
  return (
    <div className="effort-selector">
      {EFFORT_LEVELS.map(lvl => {
        const isActive = value === lvl.value;
        const isPrev = showPrev && prevValue === lvl.value;
        return (
          <button
            key={lvl.value}
            className={`effort-btn ${isActive ? 'active' : ''} ${isPrev ? 'prev' : ''}`}
            onClick={() => onChange(value === lvl.value ? null : lvl.value)}
            title={lvl.desc}
          >
            <span>{lvl.label}</span>
            <span className="effort-rir">{lvl.rir}</span>
          </button>
        );
      })}
    </div>
  );
}

// ─── SUGGESTION BOX ──────────────────────────────────────────────────────

function ExerciseTarget({ exDef, deloadSets }) {
  const label = exDef.scheme === 'topback'
    ? `Top ${exDef.topReps[0]}-${exDef.topReps[1]} · Back ${exDef.backReps[0]}-${exDef.backReps[1]} × ${exDef.backSets} · Descanso ${Math.round((exDef.restBetweenSets ?? 150) / 60)}min`
    : `${deloadSets ?? exDef.sets ?? '?'} × ${exDef.reps[0]}-${exDef.reps[1]} reps · Descanso ${Math.round((exDef.restBetweenSets ?? 120) / 60)}min`;
  return <div className="exercise-target">{label}</div>;
}

// Aviso en directo tras la última serie hecha (src/lib/live.js).
function LiveTip({ tip }) {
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

// ─── EXERCISE CARD ────────────────────────────────────────────────────────

function TapInput({ value, fallback, onChange, step, move, min, inputMode, editable }) {
  const { onTouchStart, onTouchMove, onTouchEnd, onClick, onWheel, keyboardOpen, closeKeyboard } = useTapInput({
    value, fallback, onChange, step, move, min,
  });

  const hasValue = value !== '';
  const displayText = hasValue ? value : (fallback ?? '—');
  const filled = hasValue;
  const isPlaceholder = !hasValue;

  if (!editable) {
    return (
      <div className={`set-input ${filled ? 'filled' : ''}`} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <span style={{ color: filled ? 'var(--accent)' : 'var(--text-faint)', fontWeight: filled ? 600 : 400 }}>
          {displayText}
        </span>
      </div>
    );
  }

  if (keyboardOpen) {
    return (
      <input
        type="number"
        className={`set-input ${filled ? 'filled' : ''}`}
        inputMode={inputMode}
        value={value}
        placeholder={fallback ?? '—'}
        autoFocus
        onChange={e => onChange(e.target.value)}
        onBlur={closeKeyboard}
        style={{ touchAction: 'none' }}
      />
    );
  }

  return (
    <div
      className={`set-input ${filled ? 'filled' : ''}`}
      style={{
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        cursor: 'pointer', touchAction: 'none',
      }}
      onTouchStart={onTouchStart}
      onTouchMove={onTouchMove}
      onTouchEnd={onTouchEnd}
      onClick={onClick}
      onWheel={onWheel}
    >
      <span style={{
        color: filled ? 'var(--accent)' : isPlaceholder ? 'var(--text-faint)' : 'var(--text)',
        fontWeight: filled ? 600 : 400,
      }}>
        {displayText}
      </span>
    </div>
  );
}

function SetRow({ set, si, label, useEffort, showEffort, started, isActive, prev, goal, moveKg, onUpdate, onDone }) {
  const editable = started && isActive;

  const canComplete = set.kg !== '' && set.reps !== '' && (!showEffort || set.effort);
  const isCompleted = set.kg !== '' && set.reps !== '';

  return (
    <div className={`set-block ${set.isTopSet ? 'top-set-row' : ''} ${!started ? 'set-locked' : !isActive ? 'set-done' : 'set-active'} ${isCompleted ? 'set-completed' : ''}`}>
      <div className="set-row">
        <span className="set-num">{label}</span>
        <TapInput
          value={set.kg}
          fallback={goal ? (goal.kg != null ? String(goal.kg) : undefined) : prev?.kg}
          onChange={v => onUpdate(si, 'kg', v)}
          move={moveKg}
          min={0}
          inputMode="decimal"
          editable={editable}
        />
        <TapInput
          value={set.reps}
          fallback={goal ? String(goal.reps) : prev?.reps}
          onChange={v => onUpdate(si, 'reps', v)}
          step={1}
          min={1}
          inputMode="numeric"
          editable={editable}
        />
        <button
          className={`set-done-btn${editable && canComplete ? ' ready' : ''}`}
          onClick={onDone}
          disabled={!editable || !canComplete}
          title="Completar serie → iniciar descanso"
        >
          ✓
        </button>
      </div>
      {showEffort && isActive && started && (
        <div className="set-effort-row">
          <EffortSelector
            value={set.effort}
            prevValue={prev?.effort}
            onChange={val => onUpdate(si, 'effort', val)}
          />
        </div>
      )}
    </div>
  );
}

function ExerciseCard({ exercise, exDef, history, lastSession, dayIndex, phase, trainingDates, started, expanded, isActive, isDeloadSession, bodyWeight, targetsEnabled, liveEnabled, warmup, supersetWith, forceActive, onToggle, onUpdateNote, setup, onUpdateSetup, onWarmupDone, timerSeconds, timerKey, timerEndAt, timerExtra, onTimerEndAtChange, onSetDone, onTimerDone, onUpdateSet, onAddSet, onRemoveSet }) {
  const [activeSet, setActiveSet] = useState(() => {
    const firstIncomplete = exercise.sets.findIndex(s => s.kg === '' || s.reps === '');
    return firstIncomplete === -1 ? exercise.sets.length : firstIncomplete;
  });

  // Serie marcada desde el reloj: se pasa a la siguiente igual que con ✓.
  useEffect(() => {
    if (forceActive) setActiveSet(forceActive.set);
  }, [forceActive?.n]); // eslint-disable-line react-hooks/exhaustive-deps

  const target = useMemo(() => {
    if (isDeloadSession) {
      try { return deloadTarget(exDef, history, { dayIndex, nSets: exercise.sets.length, bodyWeight }); } catch { return null; }
    }
    if (!targetsEnabled) return null;
    try { return computeTarget(exDef, history, { dayIndex, phase, trainingDates }); } catch { return null; }
  }, [targetsEnabled, isDeloadSession, exercise.sets.length, bodyWeight, exDef, history, dayIndex, phase, trainingDates]);

  const moveKg = useMemo(() => kgMover(exDef, history), [exDef, history]);
  const lastKg = useMemo(() => workingSets(lastSession?.sets).w, [lastSession]);
  const warmups = warmup ? warmupSets(exDef, history, target?.sets?.[0]?.kg ?? lastKg) : [];

  const goalAt = (si) => liveGoal({
    exDef, base: target?.sets?.[si], prevReps: lastSession?.sets?.[si]?.reps ?? '',
    tip: exercise.liveTip, sets: exercise.sets, si, live: liveEnabled && !isDeloadSession,
  });

  const useEffort = true; // desde el 18/12/2026 también en aislamientos

  const tagText  = exercise.type === 'basic' ? 'BÁSICO' : exercise.type === 'compound' ? 'COMPUESTO' : 'AISLAMIENTO';
  const tagClass = exercise.type === 'basic' ? 'tag-basic' : exercise.type === 'compound' ? 'tag-comp' : 'tag-iso';

  const handleUpdateSet = onUpdateSet;

  const handleSetDone = (si) => {
    const set = exercise.sets[si];
    const isLast = si === exercise.sets.length - 1;
    setActiveSet(si + 1);
    const restSec = set.isTopSet
      ? (exDef.restTopToBackoff ?? 240)
      : (exDef.restBetweenSets ?? (exercise.type === 'iso' ? 120 : 150));
    onSetDone(isLast, restSec, undefined, si);
  };

  const canAddSets = exercise.type !== 'basic';

  const doneSets = exercise.sets.filter(s => s.kg !== '' && s.reps !== '').length;
  const totalSets = exercise.sets.length;
  const isCompleted = doneSets === totalSets && totalSets > 0;

  return (
    <div className={`exercise-card ${expanded ? 'expanded' : 'collapsed'} ${!expanded && isActive ? 'active-collapsed' : ''} ${!expanded && isCompleted && !isActive ? 'completed-collapsed' : ''}`}>
      <div className="exercise-header" onClick={onToggle} style={{ cursor: 'pointer' }}>
        <div>
          <div className="exercise-name">{exercise.name}</div>
          {supersetWith && <div className="superset-tag">⇄ Superserie con {supersetWith}</div>}
          {!expanded && (
            <div className="exercise-collapsed-info">
              {isCompleted ? <span className="collapsed-done">✓ completado</span> : doneSets > 0 ? `${doneSets}/${totalSets} series` : `${totalSets} ${totalSets === 1 ? 'serie' : 'series'}`}
              {isActive && timerSeconds !== null && <span className="collapsed-timer"> · descansando</span>}
            </div>
          )}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span className={`exercise-tag ${tagClass}`}>{tagText}</span>
          <span className="exercise-chevron">{expanded ? '▲' : '▼'}</span>
        </div>
      </div>

      {timerSeconds !== null && (
        <RestTimer
          key={timerKey}
          seconds={timerSeconds}
          endAt={timerEndAt}
          extra={timerExtra}
          next={nextSetInfo(exercise, lastSession, goalAt, timerExtra, warmups)}
          onDone={onTimerDone}
          onEndAtChange={onTimerEndAtChange}
          hidden={!expanded}
        />
      )}

      {expanded && (
        <div className="exercise-body">
          <ExerciseTarget exDef={exDef} deloadSets={isDeloadSession ? exercise.sets.length : undefined} />
          <WarmupBox sets={warmups} done={!!exercise.warmupDone} onDone={onWarmupDone} />
          <GoalBox target={target} lastSession={lastSession} adjusted={started ? adjustedSummary(exercise, target, goalAt) : ''} />
          {setup && <SetupLine value={setup} onChange={onUpdateSetup} />}
          <PrevNote history={history} setup={setup} onKeep={onUpdateSetup} />

          <div className="set-row header">
            <span></span>
            <span className="set-label">Kg</span>
            <span className="set-label">Reps</span>
            <span></span>
          </div>

          {exercise.sets.map((set, si) => {
            const isTopSet = set.isTopSet;
            const isBackOff = set.isBackOff;
            const backoffIdx = exercise.sets.filter((s, idx) => s.isBackOff && idx <= si).length;
            const label = isTopSet ? 'TOP' : isBackOff ? `B${backoffIdx}` : si + 1;
            const prev = lastSession?.sets?.[si];
            // Esfuerzo en todas las series (salvo las back-off de un top set)
            const showEffort = useEffort && !isBackOff;
            // El objetivo se ajusta a cómo van las series de hoy (src/lib/live.js).
            const goal = goalAt(si);

            return (
              <SetRow
                key={si}
                set={set}
                si={si}
                label={label}
                useEffort={useEffort}
                showEffort={showEffort}
                started={started}
                isActive={si === activeSet}
                prev={prev}
                goal={goal}
                moveKg={moveKg}
                onUpdate={handleUpdateSet}
                onDone={() => handleSetDone(si)}
              />
            );
          })}

          <LiveTip tip={exercise.liveTip} />

          <NoteField value={exercise.note ?? ''} onChange={onUpdateNote} />
          {!setup && <SetupLine value="" onChange={onUpdateSetup} />}

          {canAddSets && started && (
            <div className="set-actions">
              <button className="add-set-btn" onClick={onAddSet}>+ Serie</button>
              {exercise.sets.length > 1 && (
                <button className="remove-set-btn" onClick={onRemoveSet}>− Última</button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ─── SESSION VIEW ─────────────────────────────────────────────────────────

export function SessionView({ day, dayIndex, sessions, settings, existingSession, deload, onSave, onBack }) {
  const [session, setSession] = useState(() =>
    existingSession ? JSON.parse(JSON.stringify(existingSession)) : buildEmptySession(day, dayIndex, !!deload)
  );
  const [started, setStarted] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [timerState, setTimerState] = useState({ seconds: null, key: 0, exIdx: null, endAt: null });
  const timerRef = useRef(null); // { seconds, exIdx, endAt } del descanso en curso, se guarda con la sesión
  const [expandedIdx, setExpandedIdx] = useState(0);
  const [resumePrompt, setResumePrompt] = useState(null);
  // Avisos en directo tras cada serie (src/lib/live.js). Activados por defecto.
  const [liveEnabled] = useState(() => localStorage.getItem('live_tips_enabled') !== 'false');
  // Fechas de todas las sesiones guardadas (para detectar pausas generales en el objetivo).
  const trainingDates = useMemo(() => [...new Set((sessions ?? []).map(s => s.date).filter(Boolean))].sort(), [sessions]);
  // Objetivo del día con la regla del programa (doble progresión). Activado por defecto.
  const [warmupEnabled] = useState(() => localStorage.getItem('warmup_sets_enabled') !== 'false');
  const [targetsEnabled] = useState(() => localStorage.getItem('program_targets_enabled') !== 'false');
  // Poco descanso de un músculo: se avisa hasta acabar su primer ejercicio de hoy.
  const restNotices = useMemo(() => (liveEnabled && !existingSession
    ? restWarnings(sessions ?? [], { date: session.date, dayIndex, exercises: day.exercises ?? [] })
    : []), [liveEnabled, existingSession, sessions, session.date, dayIndex, day]);
  const [discardPrompt, setDiscardPrompt] = useState(false);
  const [summaryPrompt, setSummaryPrompt] = useState(null);
  const [done, setDone] = useState(null); // entreno guardado: pantalla de "¡completado!"
  const startTimeRef = useRef(null);
  const intervalRef = useRef(null);

  useEffect(() => {
    return () => {
      clearInterval(intervalRef.current);
      keepScreenOn(false);
      // El descanso no se cancela aquí (cambiar de pestaña no debe cortarlo):
      // se cancela al guardar o descartar la sesión.
    };
  }, []);

  const RESUME_AUTO_MS = 30 * 60 * 1000;

  const doResume = useCallback((saved) => {
    setSession(saved.session);
    const t = saved.timer;
    if (t && t.endAt && t.endAt > Date.now()) {
      timerRef.current = t;
      setTimerState(prev => ({ seconds: t.seconds, key: prev.key + 1, exIdx: t.exIdx, endAt: t.endAt, extra: t.extra ?? 0 }));
    }
    setExpandedIdx(saved.expandedIdx ?? 0);
    setStarted(true);
    const baseElapsed = saved.elapsed ?? 0;
    startTimeRef.current = Date.now() - baseElapsed * 1000;
    setElapsed(baseElapsed);
    keepScreenOn(true);
    intervalRef.current = setInterval(() => {
      setElapsed(Math.floor((Date.now() - startTimeRef.current) / 1000));
    }, 1000);
  }, []);

  // Detectar sesión a medias guardada en localStorage al montar
  useEffect(() => {
    if (existingSession) return;
    const saved = loadActiveSession();
    if (!saved || saved.dayIndex !== dayIndex) return;
    if (!saved.session?.exercises?.length) return;
    const lastInteraction = saved.lastInteractionAt ?? saved.savedAt ?? 0;
    if (Date.now() - lastInteraction < RESUME_AUTO_MS) {
      doResume(saved);
      return;
    }
    setResumePrompt(saved);
  }, [existingSession, dayIndex, doResume]);

  const resumeSession = () => {
    const saved = resumePrompt;
    setResumePrompt(null);
    if (!saved) return;
    doResume(saved);
  };

  const discardResume = () => {
    setResumePrompt(null);
    clearActiveSession();
    cancelRest();
    clearWatch();
    setWatchSession(false);
  };

  // Refs siempre con el último valor, para guardar de forma síncrona desde
  // los updaters de setState y desde los handlers de visibilidad.
  const startedRef = useRef(false);
  const sessionRef = useRef(session);
  const elapsedRef = useRef(0);
  const expandedIdxRef = useRef(0);
  startedRef.current = started;
  sessionRef.current = session;
  elapsedRef.current = elapsed;
  expandedIdxRef.current = expandedIdx;

  const persistNow = useCallback((overrides = {}) => {
    if (!startedRef.current) return;
    saveActiveSession({
      dayIndex,
      session: sessionRef.current,
      elapsed: elapsedRef.current,
      expandedIdx: expandedIdxRef.current,
      timer: timerRef.current,
      lastInteractionAt: Date.now(),
      ...overrides,
    });
  }, [dayIndex]);

  // Persistir cuando la app se va al background — Android puede congelar el
  // WebView justo después y los effects pendientes nunca se ejecutarían.
  useEffect(() => {
    const flush = () => {
      if (!startedRef.current) return;
      saveActiveSession({
        dayIndex,
        session: sessionRef.current,
        elapsed: elapsedRef.current,
        expandedIdx: expandedIdxRef.current,
        timer: timerRef.current,
      });
    };
    const onVisibility = () => { if (document.visibilityState === 'hidden') flush(); };
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [dayIndex]);

  // Tick del cronómetro: refresca elapsed sin tocar lastInteractionAt.
  useEffect(() => {
    if (!started) return;
    saveActiveSession({ dayIndex, session, elapsed, expandedIdx, timer: timerRef.current });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [elapsed]);

  // Semana de descarga (src/lib/deload.js): el entreno sale ya recortado y,
  // antes de empezar, puede elegir hacerlo normal.
  const deloadChosenRef = useRef(false);
  const setDeloadMode = (on) => setSession(prev => {
    const next = buildEmptySession(day, dayIndex, on);
    next.exercises.forEach((ex, i) => {
      const { note, setup } = prev.exercises[i] ?? {};
      if (note) ex.note = note;
      if (setup !== undefined) ex.setup = setup;
    });
    return next;
  });
  // La respuesta puede llegar de la nube con la vista ya abierta.
  useEffect(() => {
    if (existingSession || startedRef.current || deloadChosenRef.current || !!session.isDeload === !!deload) return;
    setDeloadMode(!!deload);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [!!deload]);
  const bodyWeight = parseFloat(String(settings?.bodyWeight ?? '').replace(',', '.')) || 0;

  const handleStart = () => {
    setStarted(true);
    startTimeRef.current = Date.now();
    intervalRef.current = setInterval(() => {
      setElapsed(Math.floor((Date.now() - startTimeRef.current) / 1000));
    }, 1000);
    ensureTimerPermissions();
    keepScreenOn(true);
  };

  const updateSet = useCallback((exIdx, setIdx, field, value) => {
    setSession(prev => {
      const copy = JSON.parse(JSON.stringify(prev));
      copy.exercises[exIdx].sets[setIdx][field] = value;
      sessionRef.current = copy;
      persistNow({ session: copy });
      return copy;
    });
  }, [persistNow]);

  const makeUpdateSet = (exIdx) => (setIdx, field, value) => {
    setSession(prev => {
      const copy = JSON.parse(JSON.stringify(prev));
      copy.exercises[exIdx].sets[setIdx][field] = value;


      sessionRef.current = copy;
      persistNow({ session: copy });
      return copy;
    });
  };

  const makeUpdateNote = (exIdx) => (text) => {
    setSession(prev => {
      const copy = JSON.parse(JSON.stringify(prev));
      if (text) copy.exercises[exIdx].note = text; else delete copy.exercises[exIdx].note;
      sessionRef.current = copy;
      persistNow({ session: copy });
      return copy;
    });
  };

  // Se guarda aunque quede vacío: así se borran los de sesiones anteriores.
  const makeUpdateSetup = (exIdx) => (text) => {
    setSession(prev => {
      const copy = JSON.parse(JSON.stringify(prev));
      copy.exercises[exIdx].setup = text;
      sessionRef.current = copy;
      persistNow({ session: copy });
      return copy;
    });
  };

  const markWarmupDone = (exIdx) => {
    setSession(prev => {
      const copy = JSON.parse(JSON.stringify(prev));
      copy.exercises[exIdx].warmupDone = true;
      sessionRef.current = copy;
      persistNow({ session: copy });
      return copy;
    });
  };

  const addSet = (exIdx) => {
    setSession(prev => {
      const copy = JSON.parse(JSON.stringify(prev));
      const type = copy.exercises[exIdx].type;
      copy.exercises[exIdx].sets.push({ kg: '', reps: '', effort: null });
      sessionRef.current = copy;
      persistNow({ session: copy });
      return copy;
    });
  };

  const removeSet = (exIdx) => {
    setSession(prev => {
      const copy = JSON.parse(JSON.stringify(prev));
      if (copy.exercises[exIdx].sets.length > 1) {
        copy.exercises[exIdx].sets.pop();
      }
      sessionRef.current = copy;
      persistNow({ session: copy });
      return copy;
    });
  };

  // Superseries: ejercicios seguidos unidos con "supersetNext" en la rutina.
  // Tras una serie se pasa al siguiente de la superserie sin descanso; al
  // acabar la vuelta se descansa y se vuelve al primero que tenga series.
  const exDefAt = (i) => {
    const ex = sessionRef.current.exercises[i];
    return (day.exercises ?? []).find(d => d.name === ex?.name) ?? (day.exercises ?? [])[i] ?? {};
  };
  const supersetGroup = (i) => {
    const n = sessionRef.current.exercises.length;
    let start = i, end = i;
    while (start > 0 && exDefAt(start - 1).supersetNext) start--;
    while (end < n - 1 && exDefAt(end).supersetNext) end++;
    return [start, end];
  };

  // Avisos en directo (src/lib/live.js) tras una serie hecha en el móvil o en
  // el reloj. Marca `live` las series hechas con el peso bajado por un aviso
  // (no cuentan para el peso de trabajo) y guarda el aviso en la serie (`tip`)
  // y en el ejercicio (`liveTip`). Devuelve los segundos extra de descanso.
  const applyLiveTip = (exIdx, si) => {
    const cur = sessionRef.current;
    if (!liveEnabled || cur.isDeload) return 0;
    const copy = JSON.parse(JSON.stringify(cur));
    const ex = copy.exercises[exIdx];
    const set = ex?.sets?.[si];
    if (!set) return 0;
    const def = exDefAt(exIdx);
    const history = getExerciseHistory(sessions, ex.name);
    let target = null;
    if (targetsEnabled) {
      try { target = computeTarget(def, history, { dayIndex, phase: settings?.phase, trainingDates }); } catch {}
    }
    const kgNow = parseFloat(String(set.kg).replace(',', '.'));
    const prevTip = ex.liveTip;
    let changed = false;
    // `liveFrom`: peso desde el que un aviso le hizo bajar. Lo que venga después
    // con menos peso no cuenta, aunque no sea justo el que decía el aviso.
    if (ex.liveFrom != null && kgNow < ex.liveFrom) { set.live = true; changed = true; }
    let tip = null;
    try { tip = liveAdvice({ exDef: def, sets: ex.sets, si, target, history, dayIndex, from: ex.liveFrom ?? null }); } catch {}
    if (tip) {
      set.tip = tip.code;
      if (tip.drop && ex.liveFrom == null) ex.liveFrom = kgNow;
      ex.liveTip = { ...tip, kg: tip.kg ?? (prevTip?.kg != null ? kgNow : null) };
      changed = true;
    }
    if (changed) {
      sessionRef.current = copy;
      setSession(copy);
      persistNow({ session: copy });
    }
    return restExtra(tip);
  };

  // endAtOverride: fin del descanso que ya empezó en el reloj. extra: segundos de
  // `restSec` que ha sumado un aviso (se explica junto a la cuenta atrás).
  const makeSetDoneHandler = (exIdx) => (isLast, restSec, endAtOverride, extra = 0) => {
    const exs = sessionRef.current.exercises;
    const { target, rest } = nextAfterSet(exs, exDefAt, exIdx, isLast);

    if (!rest) {
      // Siguiente ejercicio de la superserie: sin descanso.
      timerRef.current = null;
      cancelRest();
      setTimerState(prev => ({ seconds: null, key: prev.key + 1, exIdx: null, endAt: null }));
    } else {
      const endAt = endAtOverride ?? Date.now() + restSec * 1000;
      timerRef.current = target !== null ? { seconds: restSec, exIdx: target, endAt, extra } : null;
      setTimerState(prev => ({ seconds: restSec, key: prev.key + 1, exIdx: target, endAt, extra }));
    }
    if (target !== null && target !== exIdx) {
      expandedIdxRef.current = target;
      setExpandedIdx(target);
    }
    persistNow();
  };

  const supersetPartners = (i) => {
    const [start, end] = supersetGroup(i);
    if (start === end) return null;
    const names = [];
    for (let j = start; j <= end; j++) if (j !== i) names.push(sessionRef.current.exercises[j]?.name);
    return names.filter(Boolean).join(' y ');
  };

  // ─── RELOJ (Galaxy Watch) ──────────────────────────────────────────────
  // Con un reloj conectado: el reloj enseña la serie que toca y el descanso,
  // y las series marcadas en él se apuntan aquí (al momento, o al volver a la
  // app si el móvil estaba bloqueado).
  const [watchOn, setWatchOn] = useState(false);
  const [watchAck, setWatchAck] = useState(0);
  const [forcedActive, setForcedActive] = useState({});
  const watchSid = `${dayIndex}-${session.date}`;
  const watchSidRef = useRef(watchSid);
  watchSidRef.current = watchSid;
  // Entreno guardado o descartado: el reloj ya no debe recibir nada más,
  // aunque la vista siga abierta (pantalla de entreno completado y diario).
  const watchEndedRef = useRef(false);

  useEffect(() => {
    if (!started || existingSession) return;
    let alive = true;
    const check = () => watchStatus().then(st => {
      if (!alive || watchEndedRef.current) return;
      const on = (st?.nodes ?? 0) > 0;
      setWatchOn(prev => prev || on);
      if (on) setWatchSession(true);
    });
    check();
    const onVis = () => { if (document.visibilityState === 'visible') check(); };
    document.addEventListener('visibilitychange', onVis);
    return () => { alive = false; document.removeEventListener('visibilitychange', onVis); };
  }, [started, existingSession]);

  const applyWatchAction = (a) => {
    if (a?.type === 'finish' && a.sid === watchSidRef.current) {
      finishFromWatch(a);
      return;
    }
    // Aproximación marcada en el reloj: desaparece también aquí.
    if (a?.type === 'warmup' && a.sid === watchSidRef.current && sessionRef.current.exercises[a.ex]) {
      const copy = JSON.parse(JSON.stringify(sessionRef.current));
      copy.exercises[a.ex].warmupDone = true;
      sessionRef.current = copy;
      setSession(copy);
      persistNow({ session: copy });
      return;
    }
    if (!a || a.type !== 'set' || a.sid !== watchSidRef.current) return;
    const cur = sessionRef.current;
    const ex = cur.exercises[a.ex];
    if (!ex || !ex.sets[a.set]) return;
    const copy = JSON.parse(JSON.stringify(cur));
    const st = copy.exercises[a.ex].sets[a.set];
    st.kg = String(a.kg ?? '');
    st.reps = String(a.reps ?? '');
    if (a.effort) st.effort = a.effort;
    sessionRef.current = copy;
    setSession(copy);
    persistNow({ session: copy });
    const tipExtra = applyLiveTip(a.ex, a.set);
    let extra = a.extra || 0; // los que ya ha sumado el reloj (van en a.rest y a.endAt)
    const isLast = a.set === copy.exercises[a.ex].sets.length - 1;
    let endAt = a.rest > 0 && a.endAt ? a.endAt : undefined;
    let restSec = a.rest || 0;
    // +30 s por ir Al límite si el reloj no los ha sumado (app del reloj antigua o peso
    // cambiado a mano): solo si al descanso del reloj le quedan más de 5 s
    // (si el móvil recibe la serie tarde, no se reabre un descanso ya acabado).
    // El descanso nuevo del móvil llega al reloj por la ruta /ironlog/rest.
    if (!extra && tipExtra > 0 && restSec > 0 && (!endAt || endAt - Date.now() > 5000)) {
      extra = tipExtra;
      restSec += extra;
      if (endAt) endAt += extra * 1000;
    }
    makeSetDoneHandler(a.ex)(isLast, Math.max(1, restSec), endAt, extra);
    setForcedActive(prev => ({ ...prev, [a.ex]: { set: a.set + 1, n: (prev[a.ex]?.n ?? 0) + 1 } }));
  };
  const applyWatchRef = useRef(applyWatchAction);
  applyWatchRef.current = applyWatchAction;

  useEffect(() => {
    if (!watchOn || !started) return;
    let busy = false;
    const take = async () => {
      if (busy) return;
      busy = true;
      try {
        const { actions, lastId } = await takeWatchActions();
        actions.forEach(a => applyWatchRef.current(a));
        if (lastId) setWatchAck(lastId);
      } finally {
        busy = false;
      }
    };
    take();
    const off = onWatchAction(take);
    const onVis = () => { if (document.visibilityState === 'visible') take(); };
    document.addEventListener('visibilitychange', onVis);
    return () => { off(); document.removeEventListener('visibilitychange', onVis); };
  }, [watchOn, started]);

  const watchHistories = useMemo(
    () => session.exercises.map(ex => getExerciseHistory(sessions, ex.name)),
    // Solo cambian los nombres de los ejercicios, no las series.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [sessions, session.exercises.map(e => e.name).join('|')]
  );

  useEffect(() => {
    if (!watchOn || !started || watchEndedRef.current) return;
    const defAt = (i) => (day.exercises ?? []).find(d => d.name === session.exercises[i]?.name) ?? (day.exercises ?? [])[i] ?? {};
    const targetAt = (i) => {
      if (session.isDeload) {
        try { return deloadTarget(defAt(i), watchHistories[i], { dayIndex, nSets: session.exercises[i].sets.length, bodyWeight }); } catch { return null; }
      }
      if (!targetsEnabled) return null;
      try { return computeTarget(defAt(i), watchHistories[i], { dayIndex, phase: settings?.phase, trainingDates }); } catch { return null; }
    };
    const startIdx = timerState.exIdx ?? expandedIdx;
    const tipAt = liveEnabled && !session.isDeload ? (i) => session.exercises[i]?.liveTip ?? null : null;
    // Descanso extra si la serie acaba Al límite: lo suma el reloj al momento.
    const limitRestAt = tipAt ? (i, si, kg) => {
      try {
        return limitRest({ exDef: defAt(i), sets: session.exercises[i].sets, si, kg });
      } catch { return null; }
    } : null;
    const warmupAt = warmupEnabled && !session.isDeload
      ? (i) => pendingWarmup(session.exercises, i, defAt(i), watchHistories[i], targetAt(i))
      : null;
    syncWatch(buildWatchSnapshot({
      warmupAt,
      tipAt,
      limitRestAt,
      sid: watchSid,
      title: day.name,
      exercises: session.exercises,
      defAt,
      historyAt: (i) => watchHistories[i],
      targetAt,
      startIdx,
      ack: watchAck,
    }));
  }, [watchOn, started, session, timerState.exIdx, expandedIdx, watchAck, watchHistories, targetsEnabled, warmupEnabled, day, watchSid, dayIndex, settings?.phase, bodyWeight]);

  const endWatch = () => {
    watchEndedRef.current = true;
    if (!watchOn) return;
    // Sin esto, al guardar cambian el historial y el estado, el efecto de
    // arriba volvía a mandar la sesión y el reloj se quedaba en "Entreno completo".
    setWatchOn(false);
    clearWatch();
    setWatchSession(false);
  };

  const handleTimerDone = () => {
    timerRef.current = null;
    setTimerState(prev => ({ seconds: null, key: prev.key, exIdx: null, endAt: null }));
    persistNow();
  };

  const handleTimerEndAtChange = (endAt) => {
    if (timerRef.current) timerRef.current = { ...timerRef.current, endAt };
    persistNow();
  };

  // Resumen de lo que se guarda (solo las series con peso y reps), o null si no hay ninguna.
  const buildSummary = (src, durationSeconds) => {
    const filtered = JSON.parse(JSON.stringify(src));
    filtered.exercises = filtered.exercises
      .map(({ warmupDone: _hecha, ...ex }) => ({ ...ex, sets: ex.sets.filter(s => s.kg !== '' && s.reps !== '') }))
      .filter(ex => ex.sets.length > 0);

    if (filtered.exercises.length === 0) return null;
    filtered.durationSeconds = durationSeconds;

    // Calcular resumen
    let totalVolume = 0;
    let totalSets = 0;
    let totalReps = 0;
    const prs = [];
    for (const ex of filtered.exercises) {
      const history = getExerciseHistory(sessions, ex.name);
      let bestPrevWeight = 0;
      let bestPrevReps = 0;
      for (const past of history) {
        for (const s of past.sets ?? []) {
          const kg = parseFloat(s.kg);
          const reps = parseInt(s.reps);
          if (!isNaN(kg) && kg > bestPrevWeight) bestPrevWeight = kg;
          if (!isNaN(reps) && reps > bestPrevReps) bestPrevReps = reps;
        }
      }
      let bestNowWeight = 0;
      let bestNowReps = 0;
      for (const s of ex.sets) {
        const kg = parseFloat(s.kg);
        const reps = parseInt(s.reps);
        if (!isNaN(kg) && !isNaN(reps)) {
          totalVolume += kg * reps;
          totalSets += 1;
          totalReps += reps;
          if (kg > bestNowWeight) bestNowWeight = kg;
          if (reps > bestNowReps) bestNowReps = reps;
        }
      }
      if (history.length > 0) {
        if (bestNowWeight > bestPrevWeight) prs.push({ name: ex.name, type: 'weight', value: bestNowWeight });
        else if (bestNowReps > bestPrevReps && bestNowWeight >= bestPrevWeight) {
          prs.push({ name: ex.name, type: 'reps', value: bestNowReps });
        }
      }
    }

    return {
      filtered,
      durationSeconds: filtered.durationSeconds,
      totalVolume: Math.round(totalVolume),
      totalSets,
      totalReps,
      prs,
    };
  };

  const handleSave = () => {
    const data = buildSummary(session, started ? elapsed : null);
    if (!data) {
      onSave(null, 'Añade al menos una serie con datos');
      return;
    }
    setSummaryPrompt(data);
  };

  // "Terminar" en el reloj: lo mismo que Terminar aquí, sin la confirmación
  // (ya se confirmó en el reloj). La duración, hasta que se pulsó en el reloj.
  const finishFromWatch = (a) => {
    if (watchEndedRef.current || !startedRef.current) return;
    const at = Number(a.at) || Date.now();
    const duration = startTimeRef.current
      ? Math.max(0, Math.floor((Math.min(at, Date.now()) - startTimeRef.current) / 1000))
      : elapsedRef.current;
    const data = buildSummary(sessionRef.current, duration);
    if (!data) {
      // Nada que guardar: el reloj vuelve a "sin entreno" y la sesión sigue aquí.
      endWatch();
      onSave(null, 'El reloj pidió terminar, pero no hay series con datos');
      return;
    }
    confirmSave(data);
  };

  // Terminar: se guarda YA (primero en el móvil, luego se sube) y sale la
  // pantalla de entreno completado; el diario, ahora o más tarde.
  const handleConfirmSave = () => confirmSave(summaryPrompt);

  const confirmSave = (data) => {
    if (!data) return;
    setSummaryPrompt(null);
    clearInterval(intervalRef.current);
    clearActiveSession();
    cancelRest();
    endWatch();
    if (existingSession) {
      onSave(data.filtered);
      return;
    }
    onSave(data.filtered, null, { stay: true });
    const todo = {
      date: data.filtered.date,
      workoutId: data.filtered.workoutId,
      dayName: day.name,
      mainExercise: mainExerciseName(day.exercises),
      showHunger: settings?.phase !== 'bulk',
    };
    addDiaryTodo(todo);
    setDone({ ...data, todo });
  };

  if (done) {
    return <SessionDone data={done} sessions={sessions} onExit={onBack} />;
  }

  return (
    <div className="page">
      <div className="session-header">
        <button className="back-btn" onClick={onBack}>← Atrás</button>
        <div className="session-title">{day.name}</div>
        {started && (
          <div className="session-chrono">{fmtTime(elapsed)}</div>
        )}
      </div>

      {session.isDeload ? (
        <div className="deload-banner">
          <strong>Entreno de descarga.</strong> Mitad de series, 90 % del peso y todo Fácil. No cuenta para tus
          próximos objetivos: después vuelves al peso de siempre.
          {!started && !existingSession && (
            <button className="deload-switch" onClick={() => { deloadChosenRef.current = true; setDeloadMode(false); }}>Hoy, entreno normal</button>
          )}
        </div>
      ) : deload && !started && !existingSession && (
        <div className="deload-banner">Estás en semana de descarga, pero hoy has elegido entreno normal.</div>
      )}

      {!session.isDeload && restNotices
        .filter(w => {
          const ex = session.exercises.find(e => e.name === w.exercise);
          return ex && ex.sets.some(st => st.kg === '' || st.reps === '');
        })
        .map(w => <RestWarning key={w.muscle} warning={w} />)}

      {!started && !resumePrompt && (
        <button className="start-session-btn" onClick={handleStart}>
          Iniciar entrenamiento
        </button>
      )}
      {!started && !resumePrompt && !existingSession && !session.isDeload && (
        <button className="deload-link" onClick={() => { deloadChosenRef.current = true; setDeloadMode(true); }}>
          Hacer hoy un entreno de descarga
        </button>
      )}

      {resumePrompt && (
        <div className="deload-modal-overlay">
          <div className="deload-modal" onClick={e => e.stopPropagation()}>
            <div className="deload-modal-title">Sesión a medias</div>
            <div className="deload-modal-text">
              Tienes una sesión sin terminar de <strong>{day.name}</strong>. ¿Quieres retomarla o empezar de cero?
            </div>
            <div className="deload-modal-buttons">
              <button className="secondary-btn" onClick={discardResume}>Empezar de cero</button>
              <button className="primary-btn" onClick={resumeSession}>Retomar</button>
            </div>
          </div>
        </div>
      )}

      {session.exercises.map((ex, i) => {
        const exDef = (day.exercises ?? []).find(d => d.name === ex.name) ?? day.exercises[i];
        const history = getExerciseHistory(sessions, ex.name);
        const lastSession = history.length > 0 ? history[0] : null;
        return (
          <ExerciseCard
            key={i}
            exercise={ex}
            exDef={exDef}
            history={history}
            lastSession={lastSession}
            dayIndex={dayIndex}
            phase={settings?.phase}
            trainingDates={trainingDates}
            started={started}
            isDeloadSession={!!session.isDeload}
            bodyWeight={bodyWeight}
            targetsEnabled={targetsEnabled}
            liveEnabled={liveEnabled}
            warmup={warmupEnabled && !session.isDeload && needsWarmup(session.exercises, i)}
            expanded={expandedIdx === i}
            isActive={timerState.exIdx === i || (timerState.exIdx === null && expandedIdx === i)}
            onToggle={() => setExpandedIdx(expandedIdx === i ? -1 : i)}
            timerSeconds={timerState.exIdx === i ? timerState.seconds : null}
            timerKey={timerState.exIdx === i ? timerState.key : 0}
            timerEndAt={timerState.exIdx === i ? timerState.endAt : null}
            timerExtra={timerState.exIdx === i ? timerState.extra ?? 0 : 0}
            onTimerEndAtChange={handleTimerEndAtChange}
            supersetWith={supersetPartners(i)}
            forceActive={forcedActive[i]}
            onSetDone={(isLast, restSec, endAt, si) => {
              const extra = si != null ? applyLiveTip(i, si) : 0;
              makeSetDoneHandler(i)(isLast, restSec + extra, endAt, extra);
            }}
            onTimerDone={handleTimerDone}
            onUpdateSet={makeUpdateSet(i)}
            onUpdateNote={makeUpdateNote(i)}
            setup={ex.setup ?? lastSetup(sessions, ex.name)}
            onUpdateSetup={makeUpdateSetup(i)}
            onWarmupDone={() => markWarmupDone(i)}
            onAddSet={() => addSet(i)}
            onRemoveSet={() => removeSet(i)}
          />
        );
      })}

      <button className="primary-btn" onClick={handleSave} style={{ marginTop: 16 }}>
        Guardar sesión
      </button>

      {started && (
        <button className="discard-session-btn" onClick={() => setDiscardPrompt(true)}>
          Descartar sesión
        </button>
      )}

      {discardPrompt && (
        <div className="deload-modal-overlay" onClick={() => setDiscardPrompt(false)}>
          <div className="deload-modal" onClick={e => e.stopPropagation()}>
            <div className="deload-modal-title">¿Descartar sesión?</div>
            <div className="deload-modal-text">
              Se perderán todos los datos de esta sesión. Esta acción no se puede deshacer.
            </div>
            <div className="deload-modal-buttons">
              <button className="secondary-btn" onClick={() => setDiscardPrompt(false)}>Cancelar</button>
              <button className="danger-btn" onClick={() => { clearActiveSession(); cancelRest(); endWatch(); onBack(); }}>Descartar</button>
            </div>
          </div>
        </div>
      )}

      {summaryPrompt && (
        <div className="deload-modal-overlay" onClick={() => setSummaryPrompt(null)}>
          <div className="deload-modal" onClick={e => e.stopPropagation()}>
            <div className="deload-modal-title">¿Terminar el entreno?</div>
            <div className="deload-modal-text">
              {summaryPrompt.totalSets} {summaryPrompt.totalSets === 1 ? 'serie apuntada' : 'series apuntadas'}. Se guarda ahora mismo; el diario lo puedes responder ahora o más tarde.
            </div>
            <div className="deload-modal-buttons">
              <button className="secondary-btn" onClick={() => setSummaryPrompt(null)}>Seguir entrenando</button>
              <button className="primary-btn" onClick={handleConfirmSave}>Terminar y guardar</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
