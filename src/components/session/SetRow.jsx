import { useEffect, useRef, useState } from 'react';
import { EFFORT_LEVELS } from '../../domain/effort';
import { acceptProposed, isDone, proposedSet } from '../../domain/session';
import { useTapInput } from '../../hooks/useTapInput';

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

function TapInput({ value, fallback, onChange, step, move, min, inputMode, editable, lit }) {
  const { onTouchStart, onTouchMove, onTouchEnd, onClick, onWheel, keyboardOpen, closeKeyboard } = useTapInput({
    value, fallback, onChange, step, move, min,
  });

  const hasValue = value !== '';
  const displayText = hasValue ? value : (fallback ?? '—');
  const filled = hasValue;
  const isPlaceholder = !hasValue;

  if (!editable) {
    return (
      <div className={`set-input ${filled ? 'filled' : ''} ${lit ? 'lit' : ''}`} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <span style={{ color: filled ? 'var(--second)' : 'var(--text-faint)', fontWeight: filled ? 600 : 400 }}>
          {displayText}
        </span>
      </div>
    );
  }

  if (keyboardOpen) {
    return (
      <input
        type="number"
        className={`set-input ${filled ? 'filled' : ''} ${lit ? 'lit' : ''}`}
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
      className={`set-input ${filled ? 'filled' : ''} ${lit ? 'lit' : ''}`}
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
        color: filled ? 'var(--second)' : isPlaceholder ? 'var(--text-faint)' : 'var(--text)',
        fontWeight: filled ? 600 : 400,
      }}>
        {displayText}
      </span>
    </div>
  );
}

/**
 * Una serie. Marcar el esfuerzo (o ✓, si no se pide) da por buenos el peso y las reps en gris.
 * `effortOptional`: se puede poner, pero no hace falta. `onOpen`: se puede abrir tocándola (para corregirla o volver a ella).
 * `lit`: { kg, reps }, los que ha cambiado un aviso.
 */
export function SetRow({ set, si, label, showEffort, effortOptional, started, isActive, prev, goal, moveKg, lit, onOpen, onUpdate, onDone }) {
  const editable = started && isActive;

  const proposed = proposedSet(goal, prev);
  const missing = acceptProposed(set, proposed);
  const canComplete = isDone({ ...set, ...missing }) && (!showEffort || effortOptional || set.effort);
  const accept = () => Object.entries(missing).forEach(([field, value]) => onUpdate(si, field, value));
  const isCompleted = isDone(set);
  // Recién marcada: solo entonces salta el ✓, no al volver a abrir el ejercicio.
  const [just, setJust] = useState(false), wasActive = useRef(isActive);
  useEffect(() => { setJust(wasActive.current && !isActive && isCompleted); wasActive.current = isActive; }, [isActive]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className={`set-block ${set.isTopSet ? 'top-set-row' : ''} ${!started ? 'set-locked' : !isActive ? 'set-done' : 'set-active'} ${isCompleted ? 'set-completed' : ''} ${onOpen ? 'can-open' : ''} ${just ? 'just' : ''}`}>
      <div className="set-row" onClick={onOpen}>
        <span className="set-num">{label}</span>
        <TapInput
          value={set.kg}
          fallback={proposed.kg != null ? String(proposed.kg) : undefined}
          onChange={v => onUpdate(si, 'kg', v)}
          move={moveKg}
          min={0}
          inputMode="decimal"
          lit={lit?.kg}
          editable={editable}
        />
        <TapInput
          value={set.reps}
          fallback={proposed.reps != null ? String(proposed.reps) : undefined}
          onChange={v => onUpdate(si, 'reps', v)}
          step={1}
          min={1}
          inputMode="numeric"
          lit={lit?.reps}
          editable={editable}
        />
        <button
          className={`set-done-btn${editable && canComplete ? ' ready' : ''}`}
          onClick={onOpen ? undefined : () => { accept(); onDone(); }}
          disabled={!onOpen && (!editable || !canComplete)}
          aria-label={onOpen && isCompleted ? `Corregir la serie ${si + 1}` : `Serie ${si + 1} hecha`}
        >
          ✓
        </button>
      </div>
      {showEffort && isActive && started && (
        <div className="set-effort-row">
          <EffortSelector
            value={set.effort}
            prevValue={prev?.effort}
            onChange={val => { if (val) accept(); onUpdate(si, 'effort', val); }}
          />
        </div>
      )}
    </div>
  );
}
