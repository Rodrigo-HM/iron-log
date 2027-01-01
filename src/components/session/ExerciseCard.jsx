import { Fragment, useState, useMemo, useEffect, useRef } from 'react';
import { canAnimate } from '../../adapters/motion';
import { aimEffort } from '../../domain/effort';
import { liveGoal } from '../../domain/live';
import { computeTarget, workingSets } from '../../domain/target';
import { warmupSets } from '../../domain/warmup';
import { deloadTarget } from '../../domain/deload';
import { kgMover } from '../../domain/machine';
import { FREE_DAY } from '../../domain/workouts';
import { restAfter, setLabel } from '../../domain/watchSteps';
import { adjustedSummary, isDone, nextSetInfo } from '../../domain/session';
import { guideFor } from '../../domain/exercise-guide';
import { Fold } from '../Fold';
import { Icon } from '../Icon';
import { ExerciseGuide } from '../ExerciseGuide';
import { RestTimer } from './RestTimer';
import { SetRow } from './SetRow';
import { NoteField, PrevNote, SetupLine } from './Notes';
import { EXERCISE_TYPES } from '../routine/OwnExercise';
import { ExerciseTarget, GoalBox, LiveTip, WarmupBox } from './Notices';

const firstLeft = (sets) => { const i = sets.findIndex(s => !isDone(s)); return i === -1 ? sets.length : i; };

export function ExerciseCard({ exercise, exDef, history, lastSession, lastDay, dayIndex, phase, trainingDates, started, expanded, isActive, isDeloadSession, bodyWeight, targetsEnabled, liveEnabled, warmup, supersetWith, forceActive, onToggle, onUpdateNote, setup, onUpdateSetup, onWarmupDone, timerSeconds, timerKey, timerEndAt, timerExtra, timerRecord, onTimerEndAtChange, onSetDone, onSetFixed, onSetUndone, onTimerDone, onUpdateSet, onAddSet, onRemoveSet, onChangeExercise, onResume }) {
  const [activeSet, setActiveSet] = useState(() => firstLeft(exercise.sets)); // la que toca
  const [fixing, setFixing] = useState(null); // la ya hecha que se está corrigiendo: { si, was }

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


  // Con una serie más o una menos, la que toca es la misma si sigue ahí; si no, la primera sin hacer.
  const count = useRef(exercise.sets.length);
  useEffect(() => {
    const kept = Math.min(count.current, exercise.sets.length);
    count.current = exercise.sets.length;
    setActiveSet(a => (a < kept ? a : firstLeft(exercise.sets)));
    setFixing(f => (f && f.si < kept ? f : null));
  }, [exercise.sets.length]); // eslint-disable-line react-hooks/exhaustive-deps

  // Corregir una serie hecha: no toca el descanso, y lo que se deja a medias se queda como estaba.
  const closeFix = () => {
    const { si, was } = fixing, now = exercise.sets[si];
    if (!isDone(now) || (was.effort && !now.effort)) for (const key of ['kg', 'reps', 'effort']) onUpdateSet(si, key, was[key]);
    onSetFixed(activeSet);
    setFixing(null);
  };
  // Marcada sin querer: vuelve a ser la que toca.
  const undoSet = () => {
    onSetUndone(fixing.si);
    setActiveSet(fixing.si);
    setFixing(null);
  };
  const openSet = (si) => {
    if (fixing) closeFix();
    if (si !== activeSet) setFixing({ si, was: exercise.sets[si] });
  };
  const current = fixing?.si ?? activeSet;

  // Que la serie siguiente no quede debajo de la barra del descanso.
  const body = useRef(null);
  const showNext = useRef(false);
  useEffect(() => {
    if (!showNext.current) return;
    showNext.current = false;
    body.current?.querySelector('.set-active')?.scrollIntoView?.({ block: 'nearest', behavior: canAnimate() ? 'smooth' : 'auto' });
  }, [activeSet]);

  // El aviso, encima de la serie que toca; y los números que ha cambiado en ella, señalados.
  const tip = exercise.liveTip;
  const litAt = (si) => {
    if (si !== activeSet || tip?.at !== si - 1) return undefined;
    const [was, now] = [target?.sets?.[si], goalAt(si)];
    return was && now ? { kg: Number(was.kg) !== Number(now.kg), reps: Number(was.reps) !== Number(now.reps) } : undefined;
  };

  const handleSetDone = (si) => {
    if (fixing) { closeFix(); return; }
    showNext.current = true;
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
    : isCompleted ? <span className="collapsed-done"><Icon name="check" size={14} />Hecho</span>
    : doneSets > 0 ? `${doneSets}/${totalSets} series`
    : `${totalSets} ${totalSets === 1 ? 'serie' : 'series'}${exercise.later ? ' · dejado para luego' : ''}`;

  return (
    <div className={`exercise-card ${expanded ? 'expanded' : 'collapsed'} ${!expanded && isActive ? 'active-collapsed' : ''} ${!expanded && isCompleted && !isActive ? 'completed-collapsed' : ''} ${exercise.skipped && !doneSets ? 'skipped' : ''}`}>
      <div className="exercise-header" onClick={onToggle} style={{ cursor: 'pointer' }}>
        <div>
          <div className="exercise-name">{exercise.name}</div>
          {exercise.def && (exercise.insteadOf || !(exercise.skipped || dayIndex === FREE_DAY)) && (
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
          <span className="exercise-tag">{EXERCISE_TYPES[exercise.type] ?? EXERCISE_TYPES.iso}</span>
          <span className="exercise-chevron"><Icon name="open" size={18} /></span>
        </div>
      </div>

      {timerSeconds !== null && (
        <RestTimer
          key={timerKey}
          seconds={timerSeconds}
          endAt={timerEndAt}
          extra={timerExtra}
          record={timerRecord}
          next={nextSetInfo(exercise, lastSession, goalAt, timerExtra, warmups)}
          set={firstLeft(exercise.sets) + 1}
          away={!expanded}
          onDone={onTimerDone}
          onEndAtChange={onTimerEndAtChange}
        />
      )}

      <Fold open={expanded}>
        <div className="exercise-body" ref={body}>
          <div className="exercise-top">
            <ExerciseTarget exDef={exDef} deloadSets={isDeloadSession ? exercise.sets.length : undefined} />
            <div className="exercise-top-actions">
              {guide && <button className="guide-btn" onClick={() => setShowGuide(true)}>Cómo se hace</button>}
              {onChangeExercise && setsLeft && <button className="guide-btn" onClick={onChangeExercise}>Cambiar</button>}
            </div>
          </div>
          {showGuide && <ExerciseGuide name={exercise.name} guide={guide} onClose={() => setShowGuide(false)} />}
          <WarmupBox sets={warmups} done={!!exercise.warmupDone} onDone={onWarmupDone} />
          <GoalBox target={target} lastSession={lastSession} lastDay={lastDay} adjusted={started ? adjustedSummary(exercise, target, goalAt) : ''} />
          {setup && <SetupLine value={setup} onChange={onUpdateSetup} />}
          <PrevNote history={history} setup={setup} onKeep={onUpdateSetup} />

          <div className="set-row header">
            <span></span>
            <span className="set-label">Kg</span>
            <span className="set-label">Reps</span>
            <span></span>
          </div>

          {exercise.sets.map((set, si) => (
            <Fragment key={si}>
              {si === activeSet && <LiveTip key={tip?.at} tip={tip} />}
              {si === fixing?.si && (
                <div className="fixing">
                  Corrigiendo la serie {si + 1}
                  {si === activeSet - 1 && <button onClick={undoSet}>Aún no la he hecho</button>}
                </div>
              )}
              <SetRow
                set={set}
                si={si}
                label={setLabel(exercise.sets, si)}
                showEffort={!set.isBackOff} // en todas, salvo las back-off de un top set
                fixing={si === fixing?.si}
                aim={isDeloadSession ? undefined : aimEffort(exDef, si, exercise.sets.length)}
                started={started}
                isActive={si === current}
                onOpen={started && si !== current && (si < activeSet || (fixing && si === activeSet)) ? () => openSet(si) : undefined}
                lit={litAt(si)}
                prev={lastSession?.sets?.[si]}
                goal={goalAt(si)} // se ajusta a cómo van las series de hoy (domain/live.js)
                moveKg={moveKg}
                onUpdate={onUpdateSet}
                onDone={() => handleSetDone(si)}
              />
            </Fragment>
          ))}
          {activeSet >= totalSets && <LiveTip tip={tip} />}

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
      </Fold>
    </div>
  );
}
