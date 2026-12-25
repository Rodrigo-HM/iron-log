import { useState, useMemo, useEffect } from 'react';
import { liveGoal } from '../../domain/live';
import { computeTarget, workingSets } from '../../domain/target';
import { warmupSets } from '../../domain/warmup';
import { deloadTarget } from '../../domain/deload';
import { kgMover } from '../../domain/machine';
import { restAfter, setLabel } from '../../domain/watchSteps';
import { adjustedSummary, isDone, nextSetInfo } from '../../domain/session';
import { guideFor } from '../../domain/exercise-guide';
import { ExerciseGuide } from '../ExerciseGuide';
import { RestTimer } from './RestTimer';
import { SetRow } from './SetRow';
import { NoteField, PrevNote, SetupLine } from './Notes';
import { ExerciseTarget, GoalBox, LiveTip, WarmupBox } from './Notices';

export function ExerciseCard({ exercise, exDef, history, lastSession, dayIndex, phase, trainingDates, started, expanded, isActive, isDeloadSession, bodyWeight, targetsEnabled, liveEnabled, warmup, supersetWith, forceActive, onToggle, onUpdateNote, setup, onUpdateSetup, onWarmupDone, timerSeconds, timerKey, timerEndAt, timerExtra, onTimerEndAtChange, onSetDone, onTimerDone, onUpdateSet, onAddSet, onRemoveSet, onChangeExercise, onResume }) {
  const [activeSet, setActiveSet] = useState(() => {
    const firstIncomplete = exercise.sets.findIndex(s => !isDone(s));
    return firstIncomplete === -1 ? exercise.sets.length : firstIncomplete;
  });

  const [showGuide, setShowGuide] = useState(false);
  const guide = guideFor(exercise.name);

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

  const tagText  = exercise.type === 'basic' ? 'BÁSICO' : exercise.type === 'compound' ? 'COMPUESTO' : 'AISLAMIENTO';
  const tagClass = exercise.type === 'basic' ? 'tag-basic' : exercise.type === 'compound' ? 'tag-comp' : 'tag-iso';

  const handleSetDone = (si) => {
    setActiveSet(si + 1);
    onSetDone(si, restAfter(exDef, exercise, exercise.sets[si]));
  };

  const canAddSets = exercise.type !== 'basic';

  const doneSets = exercise.sets.filter(isDone).length;
  const totalSets = exercise.sets.length;
  const isCompleted = doneSets === totalSets && totalSets > 0 && !exercise.skipped;
  const setsLeft = doneSets < totalSets;
  const collapsedText = exercise.skipped
    ? (doneSets ? `${doneSets} ${doneSets === 1 ? 'serie hecha' : 'series hechas'}` : 'Saltado hoy')
    : isCompleted ? <span className="collapsed-done">✓ completado</span>
    : doneSets > 0 ? `${doneSets}/${totalSets} series`
    : `${totalSets} ${totalSets === 1 ? 'serie' : 'series'}${exercise.later ? ' · dejado para luego' : ''}`;

  return (
    <div className={`exercise-card ${expanded ? 'expanded' : 'collapsed'} ${!expanded && isActive ? 'active-collapsed' : ''} ${!expanded && isCompleted && !isActive ? 'completed-collapsed' : ''} ${exercise.skipped && !doneSets ? 'skipped' : ''}`}>
      <div className="exercise-header" onClick={onToggle} style={{ cursor: 'pointer' }}>
        <div>
          <div className="exercise-name">{exercise.name}</div>
          {exercise.def && (exercise.insteadOf || !exercise.skipped) && (
            <div className="superset-tag">{exercise.insteadOf ? `Hoy, en vez de ${exercise.insteadOf}` : 'Añadido hoy'}</div>
          )}
          {supersetWith && <div className="superset-tag">⇄ Superserie con {supersetWith}</div>}
          {!expanded && (
            <div className="exercise-collapsed-info">
              {collapsedText}
              {exercise.skipped && onResume && (
                <> · <button className="exercise-resume" onClick={e => { e.stopPropagation(); onResume(); }}>{doneSets ? 'Seguir' : 'Hacerlo'}</button></>
              )}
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
          <div className="exercise-top">
            <ExerciseTarget exDef={exDef} deloadSets={isDeloadSession ? exercise.sets.length : undefined} />
            <div className="exercise-top-actions">
              {guide && <button className="guide-btn" onClick={() => setShowGuide(true)}>Cómo se hace</button>}
              {onChangeExercise && setsLeft && <button className="guide-btn" onClick={onChangeExercise}>Cambiar</button>}
            </div>
          </div>
          {showGuide && <ExerciseGuide name={exercise.name} guide={guide} onClose={() => setShowGuide(false)} />}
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

          {exercise.sets.map((set, si) => (
              <SetRow
                key={si}
                set={set}
                si={si}
                label={setLabel(exercise.sets, si)}
                showEffort={!set.isBackOff} // en todas, salvo las back-off de un top set
                started={started}
                isActive={si === activeSet}
                prev={lastSession?.sets?.[si]}
                goal={goalAt(si)} // se ajusta a cómo van las series de hoy (domain/live.js)
                moveKg={moveKg}
                onUpdate={onUpdateSet}
                onDone={() => handleSetDone(si)}
              />
          ))}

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
