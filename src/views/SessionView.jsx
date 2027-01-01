import { useState, useMemo, useEffect, useRef, useCallback, useContext } from 'react';
import { isOn } from '../adapters/preferences';
import { saveActiveSession, loadActiveSession, clearActiveSession, addDiaryTodo } from '../adapters/storage';
import { cancelRest, ensureTimerPermissions, getRest, keepNotification, keepScreenOn } from '../adapters/restTimer';
import { marksOutside, syncWatch, clearWatch, takeWatchActions, onWatchAction } from '../adapters/watch';
import { FREE_DAY, getExerciseHistory } from '../domain/workouts';
import { sameDay } from '../domain/target';
import { needsWarmup } from '../domain/warmup';
import { setRecord } from '../domain/record';
import { restWarnings } from '../domain/recovery';
import { lastSetup } from '../domain/machine';
import { defOf, nextAfterSet, supersetGroup } from '../domain/watchSteps';
import { buildEmptySession, dayContext, extraHistories, snapshotOf, applyTip, retip, watchSid as sidOf, isDiscard } from '../domain/watchBrain';
import { addSet, clearSet, isDone, markWarmup, markWatchSet, putSetBack, removeSet, resumedElapsed, sessionSummary, setField, setNote, setSetup, setsProgress, unfinished, watchRest, withDeload } from '../domain/session';
import { addExercise, alternatives, canLeaveForLater, doneExercises, exerciseDef, leaveForLater, resumeExercise, routineChanges, skipExercise, swapInSession } from '../domain/swap';
import { SessionDone } from '../components/SessionDone';
import { mainExerciseDone } from '../domain/checkin';
import { ExerciseCard } from '../components/session/ExerciseCard';
import { ChangeSheet } from '../components/session/ChangeSheet';
import { KeepChange } from '../components/session/KeepChange';
import { OwnExercises } from '../components/ownExercises';
import { ExercisePicker } from '../components/routine/ExercisePicker';
import { DayPicker } from '../components/session/DayPicker';
import { LoneRecord } from '../components/session/RecordStrip';
import { SetStrip } from '../components/session/SetStrip';
import { RestWarning } from '../components/session/Notices';
import { fmtTime } from '../components/session/time';
import { Icon } from '../components/Icon';
import { useBack } from '../hooks/useBack';
import { SessionSettings } from '../components/settings/SessionSettings';

export function SessionView({ day, dayIndex, days, nextDayIndex, onPickDay, sessions, settings, existingSession, deload, onSave, onKeepChanges, onBack, showToast, publish, commentOf }) {
  const free = dayIndex === FREE_DAY; // entreno libre: empieza vacío, al elegir el primer ejercicio
  const { own } = useContext(OwnExercises);
  const [session, setSession] = useState(() =>
    existingSession ? JSON.parse(JSON.stringify(existingSession)) : buildEmptySession(day, dayIndex, !!deload)
  );
  const [started, setStarted] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [timerState, setTimerState] = useState({ seconds: null, key: 0, exIdx: null, endAt: null });
  const timerRef = useRef(null); // { seconds, exIdx, endAt } del descanso en curso, se guarda con la sesión
  const [justDone, setJustDone] = useState(null); // la serie recién marcada, { exIdx, si }: por si es récord
  const [expandedIdx, setExpandedIdx] = useState(0);
  const [resumePrompt, setResumePrompt] = useState(null);
  const [resumed, setResumed] = useState(0); // al retomar o cambiar ejercicios, las tarjetas se montan de nuevo con lo ya hecho
  // Avisos en directo tras cada serie (src/domain/live.js). Activados por defecto.
  const [liveEnabled, setLiveEnabled] = useState(() => isOn('live'));
  // Fechas de todas las sesiones guardadas (para detectar pausas generales en el objetivo).
  const trainingDates = useMemo(() => [...new Set((sessions ?? []).map(s => s.date).filter(Boolean))].sort(), [sessions]);
  // Objetivo del día con la regla del programa (doble progresión). Activado por defecto.
  const [warmupEnabled, setWarmupEnabled] = useState(() => isOn('warmup'));
  const [targetsEnabled, setTargetsEnabled] = useState(() => isOn('targets'));
  const [showSettings, setShowSettings] = useState(false);
  const readSettings = () => { setLiveEnabled(isOn('live')); setWarmupEnabled(isOn('warmup')); setTargetsEnabled(isOn('targets')); };
  // Poco descanso de un músculo: se avisa hasta acabar su primer ejercicio de hoy.
  const restNotices = useMemo(() => (liveEnabled && !existingSession
    ? restWarnings(sessions ?? [], { date: session.date, dayIndex, exercises: day.exercises ?? [] })
    : []), [liveEnabled, existingSession, sessions, session.date, dayIndex, day]);
  const [discardPrompt, setDiscardPrompt] = useState(false);
  const [summaryPrompt, setSummaryPrompt] = useState(null);
  const [changing, setChanging] = useState(() => (free && !existingSession && loadActiveSession()?.dayIndex !== dayIndex ? 'add' : null)); // ejercicio que se quiere cambiar (o 'add': añadir uno)
  const [always, setAlways] = useState([]); // de lo cambiado hoy, lo que se queda en la rutina
  useBack(discardPrompt || !!summaryPrompt, () => { setDiscardPrompt(false); setSummaryPrompt(null); });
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

  // stillGoing: solo se ha mirado otra pantalla, así que ese rato también cuenta.
  const doResume = useCallback((saved, stillGoing) => {
    setSession(saved.session);
    setResumed(n => n + 1);
    // Desde la notificación se le puede haber sumado o quitado tiempo.
    const t = saved.timer && { ...saved.timer, endAt: getRest()?.endAt ?? saved.timer.endAt };
    if (t && t.endAt && t.endAt > Date.now()) {
      timerRef.current = t;
      setTimerState(prev => ({ seconds: t.seconds, key: prev.key + 1, exIdx: t.exIdx, endAt: t.endAt, extra: t.extra ?? 0 }));
    }
    setExpandedIdx(saved.expandedIdx ?? 0);
    setStarted(true);
    const baseElapsed = stillGoing ? resumedElapsed(saved, Date.now()) : saved.elapsed ?? 0;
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
      doResume(saved, true);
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
  };

  // Refs siempre con el último valor, para guardar al momento sin esperar a
  // que React pinte, y desde los handlers de visibilidad.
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

  // Semana de descarga (src/domain/deload.js): el entreno sale ya recortado y,
  // antes de empezar, puede elegir hacerlo normal.
  const deloadChosenRef = useRef(false);
  const setDeloadMode = (on) => edit(withDeload, day, dayIndex, on);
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

  // Un cambio en el entreno (src/domain/session.js): se pinta y se guarda en el móvil.
  const edit = (change, ...args) => {
    const next = change(sessionRef.current, ...args);
    sessionRef.current = next;
    setSession(next);
    persistNow({ session: next });
  };

  // Superseries: ejercicios seguidos unidos con "supersetNext" en la rutina.
  // Tras una serie se pasa al siguiente de la superserie sin descanso; al
  // acabar la vuelta se descansa y se vuelve al primero que tenga series.
  const exDefAt = (i) => defOf(day.exercises, sessionRef.current.exercises[i], i);

  // Datos de hoy para las cuentas (src/domain/watchBrain.js): las mismas aquí, en
  // el reloj y con la app cerrada.
  const brain = useMemo(() => dayContext({
    day, dayIndex, sessions, names: session.exercises.map(e => e.name),
    opts: { phase: settings?.phase, bodyWeight, targets: targetsEnabled, live: liveEnabled, warmup: warmupEnabled },
    // Solo cambian los nombres de los ejercicios, no las series.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [day, dayIndex, sessions, settings?.phase, bodyWeight, targetsEnabled, liveEnabled, warmupEnabled, session.exercises.map(e => e.name).join('|')]);

  // Avisos en directo tras una serie hecha en el móvil o en el reloj.
  // Devuelve los segundos extra de descanso.
  const applyLiveTip = (exIdx, si) => {
    const { session: next, extra } = applyTip(brain, sessionRef.current, exIdx, si);
    if (next) edit(() => next);
    return extra;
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

  // Quitar la última serie: se hace al momento, y se puede deshacer.
  const dropLastSet = (i) => {
    const { name, sets } = sessionRef.current.exercises[i];
    edit(removeSet, i);
    showToast?.(`Serie ${sets.length} quitada`, { label: 'Deshacer', onClick: () => edit(putSetBack, name, sets[sets.length - 1]) });
  };

  const supersetPartners = (i) => {
    const [start, end] = supersetGroup(sessionRef.current.exercises, exDefAt, i);
    if (start === end) return null;
    const names = [];
    for (let j = start; j <= end; j++) if (j !== i) names.push(sessionRef.current.exercises[j]?.name);
    return names.filter(Boolean).join(' y ');
  };

  // ─── Cambiar ejercicios sobre la marcha (src/domain/swap.js) ───────────
  // El descanso en curso sigue: si era del ejercicio tocado, pasa al que toca ahora.
  const rearrange = ({ session: next, focus }, touched) => {
    const t = timerRef.current;
    if (t) {
      const [from, to] = touched === null ? [-1, -1] : supersetGroup(sessionRef.current.exercises, exDefAt, touched);
      const { name } = sessionRef.current.exercises[t.exIdx];
      const same = t.exIdx >= from && t.exIdx <= to ? -1 : next.exercises.findIndex(e => e.name === name);
      const exIdx = same === -1 ? focus : same;
      timerRef.current = { ...t, exIdx };
      setTimerState(prev => ({ ...prev, exIdx }));
    }
    expandedIdxRef.current = focus;
    setExpandedIdx(focus);
    setForcedActive({});
    setJustDone(null);
    setResumed(n => n + 1);
    setChanging(null);
    edit(() => next);
  };
  const canChange = started && !existingSession;
  const canAdd = canChange || (free && !existingSession && !resumePrompt);
  // Se mira cada vez: si se corrige la serie, el récord se rehace o se va.
  const recordEx = session.exercises[justDone?.exIdx];
  const record = recordEx && !existingSession && !session.isDeload && !free ? setRecord({
    def: defOf(day.exercises, recordEx), name: recordEx.name, history: getExerciseHistory(sessions, recordEx.name), sets: recordEx.sets, si: justDone.si,
  }) : null;
  const allDone = session.exercises.every(ex => ex.skipped || ex.sets.every(isDone));
  const inSession = session.exercises.map(e => e.name);
  const pickedDef = (picked, i) => exerciseDef(picked, {
    days: days ?? [day], day, ...(i === undefined ? {} : { old: exDefAt(i), insteadOf: session.exercises[i].insteadOf }),
  });
  const addPicked = (picked) => {
    if (!started) { handleStart(); startedRef.current = true; }
    rearrange(addExercise(session, pickedDef(picked), expandedIdx), null);
  };
  const changeSheet = (i) => {
    const { name, insteadOf } = session.exercises[i];
    const original = (day.exercises ?? []).find(e => e.name === insteadOf && !inSession.includes(insteadOf));
    const exclude = original ? [...inSession, insteadOf] : inSession;
    const { done, similar } = alternatives({ ...exDefAt(i), name }, { sessions, exclude });
    const later = canLeaveForLater(session, i, exDefAt) ? leaveForLater(session, i, exDefAt) : null;
    return (
      <ChangeSheet
        name={name}
        next={later && later.session.exercises[later.focus].name}
        suggested={[
          { label: 'El de tu rutina', items: original ? [{ ex: original }] : [] },
          { label: 'Ya los has hecho', items: done },
          { label: 'Parecidos', items: similar },
        ]}
        exclude={inSession}
        onSwap={picked => rearrange(swapInSession(session, i, pickedDef(picked, i), exDefAt), i)}
        onLater={() => rearrange(later, i)}
        onSkip={() => rearrange(skipExercise(session, i), i)}
        onClose={() => setChanging(null)}
      />
    );
  };

  // ─── RELOJ (Galaxy Watch) Y NOTIFICACIÓN ───────────────────────────────
  // En Android, los dos enseñan la serie que toca y el descanso, y las series
  // marcadas en ellos se apuntan aquí (al momento, o al volver a la app si el
  // móvil estaba bloqueado).
  const [watchOn, setWatchOn] = useState(false);
  const [watchAck, setWatchAck] = useState(0);
  const [forcedActive, setForcedActive] = useState({});
  const watchSid = sidOf(dayIndex, session.date);
  const watchSidRef = useRef(watchSid);
  watchSidRef.current = watchSid;
  // Entreno guardado o descartado: el reloj ya no debe recibir nada más,
  // aunque la vista siga abierta (pantalla de entreno completado y diario).
  const watchEndedRef = useRef(false);

  useEffect(() => {
    if (!started || existingSession) return;
    if (watchEndedRef.current || !marksOutside()) return;
    setWatchOn(true);
    // Al volver a la app, otra vez: Android puede haberla quitado.
    const keep = () => { if (document.visibilityState === 'visible' && !watchEndedRef.current) keepNotification(); };
    keep();
    document.addEventListener('visibilitychange', keep);
    return () => document.removeEventListener('visibilitychange', keep);
  }, [started, existingSession]);

  const applyWatchAction = (a) => {
    if ((a?.type === 'finish' || isDiscard(a)) && a.sid === watchSidRef.current) {
      finishFromWatch(a);
      return;
    }
    // Aproximación marcada en el reloj: desaparece también aquí.
    if (a?.type === 'warmup' && a.sid === watchSidRef.current && sessionRef.current.exercises[a.ex]) {
      edit(markWarmup, a.ex);
      return;
    }
    if (!a || a.type !== 'set' || a.sid !== watchSidRef.current) return;
    const next = markWatchSet(sessionRef.current, a);
    if (!next) return;
    edit(() => next);
    const { rest, endAt, extra } = watchRest(a, applyLiveTip(a.ex, a.set));
    // Si suma segundos, el descanso nuevo llega al reloj por la ruta /ironlog/rest.
    makeSetDoneHandler(a.ex)(a.set === next.exercises[a.ex].sets.length - 1, rest, endAt, extra);
    setJustDone({ exIdx: a.ex, si: a.set });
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

  useEffect(() => {
    if (!watchOn || !started || watchEndedRef.current) return;
    const startIdx = timerState.exIdx ?? expandedIdx;
    syncWatch(
      snapshotOf(brain, session, { sid: watchSid, startIdx, ack: watchAck }),
      { dayIndex, session, elapsed: elapsedRef.current, expandedIdx: startIdx, histories: extraHistories(brain, session) },
    );
  }, [watchOn, started, session, timerState.exIdx, expandedIdx, watchAck, brain, watchSid, dayIndex]);

  const endWatch = () => {
    watchEndedRef.current = true;
    if (!watchOn) return;
    // Sin esto, al guardar cambian el historial y el estado, el efecto de
    // arriba volvía a mandar la sesión y el reloj se quedaba en "Entreno completo".
    setWatchOn(false);
    clearWatch();
  };

  const handleTimerDone = () => {
    timerRef.current = null;
    setJustDone(null);
    setTimerState(prev => ({ seconds: null, key: prev.key, exIdx: null, endAt: null }));
    persistNow();
  };

  const handleTimerEndAtChange = (endAt) => {
    if (timerRef.current) timerRef.current = { ...timerRef.current, endAt };
    persistNow();
  };

  const handleSave = () => {
    const data = sessionSummary(session, started ? elapsed : null, sessions, day.exercises);
    if (!data) {
      onSave(null, 'Añade al menos una serie con datos');
      return;
    }
    setAlways([]);
    setSummaryPrompt(data);
  };
  const left = summaryPrompt && !existingSession ? unfinished(session) : [];
  const leftCount = left.reduce((n, e) => n + e.total - e.done, 0);
  const changes = summaryPrompt && !existingSession && !free ? routineChanges(session) : [];

  // "Terminar" en el reloj: lo mismo que Terminar aquí, sin la confirmación
  // (ya se confirmó en el reloj). La duración, hasta que se pulsó en el reloj.
  const finishFromWatch = (a) => {
    if (watchEndedRef.current || !startedRef.current) return;
    const drop = () => {
      startedRef.current = false;
      clearInterval(intervalRef.current);
      clearActiveSession();
      cancelRest();
      endWatch();
      onBack();
    };
    if (isDiscard(a)) { drop(); return; } // ya se confirmó en el reloj
    const at = Number(a.at) || Date.now();
    const duration = startTimeRef.current
      ? Math.max(0, Math.floor((Math.min(at, Date.now()) - startTimeRef.current) / 1000))
      : elapsedRef.current;
    const data = sessionSummary(sessionRef.current, duration, sessions, day.exercises);
    if (!data) {
      // Nada que guardar: el reloj vuelve al menú. Si se empezó allí, se descarta;
      // si no, la sesión sigue aquí.
      if (sessionRef.current.fromWatch) { drop(); return; }
      endWatch();
      onSave(null, 'El reloj pidió terminar, pero no hay series con datos');
      return;
    }
    confirmSave(data);
  };

  // Terminar: se guarda YA (primero en el móvil, luego se sube) y sale la
  // pantalla de entreno completado; el diario, ahora o más tarde.
  const handleConfirmSave = () => {
    const keep = changes.filter(c => always.includes(c.def.name));
    confirmSave(summaryPrompt);
    if (keep.length) onKeepChanges(dayIndex, keep);
  };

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
      mainExercise: mainExerciseDone(day.exercises, data.filtered.exercises),
      showHunger: settings?.phase !== 'bulk',
    };
    addDiaryTodo(todo);
    setDone({ ...data, todo });
  };

  if (done) {
    return <SessionDone data={done} sessions={sessions} onExit={onBack} publish={publish} commentOf={commentOf} />;
  }

  return (
    <div className={`page session-page ${started ? 'training' : ''}`}>
      <div className="session-header">
        <button className="round-btn clear page-back" aria-label="Atrás" onClick={onBack}><Icon name="back" /></button>
        {onPickDay && !started && !resumePrompt
          ? <DayPicker days={days} dayIndex={dayIndex} nextDayIndex={nextDayIndex} sessions={sessions} onPick={onPickDay} />
          : <div className="session-title">{day.name}</div>}
        {started && (
          <div className="session-chrono">{fmtTime(elapsed)}</div>
        )}
        <button className="round-btn session-gear" aria-label="Ajustes del entreno" onClick={() => setShowSettings(true)}><Icon name="gear" size={20} /></button>
      </div>

      {started && <SetStrip exercises={setsProgress(session)} />}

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
          return ex && ex.sets.some(st => !isDone(st));
        })
        .map(w => <RestWarning key={w.muscle} warning={w} />)}

      {free && !session.exercises.length && !resumePrompt && (
        <p className="free-empty">Añade el primer ejercicio y ve poniendo los demás sobre la marcha. Tu rutina no cambia.</p>
      )}
      {!started && !resumePrompt && !free && (
        <button className="start-session-btn" onClick={handleStart}>
          Iniciar entrenamiento
        </button>
      )}
      {!started && !resumePrompt && !existingSession && !session.isDeload && !free && (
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
        const exDef = defOf(day.exercises, ex, i);
        const history = getExerciseHistory(sessions, ex.name);
        // La de ese mismo día: el ejercicio puede estar en dos, y de ahí sale el objetivo.
        const lastSession = sameDay(history, dayIndex)[0] ?? null;
        return (
          <ExerciseCard
            key={`${resumed}-${i}`}
            exercise={ex}
            exDef={exDef}
            history={history}
            lastSession={lastSession}
            lastDay={lastSession && history[0].date > lastSession.date ? day.name : null}
            dayIndex={dayIndex}
            phase={settings?.phase}
            trainingDates={trainingDates}
            started={started}
            isDeloadSession={!!session.isDeload}
            bodyWeight={bodyWeight}
            targetsEnabled={targetsEnabled}
            liveEnabled={liveEnabled}
            warmup={warmupEnabled && !session.isDeload && needsWarmup(session.exercises.map((e, k) => ({ ...e, main: exDefAt(k).main })), i)}
            expanded={expandedIdx === i && !(ex.skipped && !ex.sets.length)}
            isActive={timerState.exIdx === i || (timerState.exIdx === null && expandedIdx === i)}
            onToggle={() => setExpandedIdx(expandedIdx === i ? -1 : i)}
            timerSeconds={timerState.exIdx === i ? timerState.seconds : null}
            timerKey={timerState.exIdx === i ? timerState.key : 0}
            timerEndAt={timerState.exIdx === i ? timerState.endAt : null}
            timerExtra={timerState.exIdx === i ? timerState.extra ?? 0 : 0}
            timerRecord={record}
            onTimerEndAtChange={handleTimerEndAtChange}
            supersetWith={supersetPartners(i)}
            forceActive={forcedActive[i]}
            onSetDone={(si, restSec) => {
              const extra = applyLiveTip(i, si);
              makeSetDoneHandler(i)(si === ex.sets.length - 1, restSec + extra, undefined, extra);
              setJustDone({ exIdx: i, si });
            }}
            onSetFixed={count => edit(s => retip(brain, s, i, count))}
            onSetUndone={si => {
              if (timerRef.current) { cancelRest(); handleTimerDone(); }
              setJustDone(null);
              edit(s => retip(brain, clearSet(s, i, si), i, si));
            }}
            onTimerDone={handleTimerDone}
            onUpdateSet={(si, field, value) => edit(setField, i, si, field, value)}
            onUpdateNote={text => edit(setNote, i, text)}
            setup={ex.setup ?? lastSetup(sessions, ex.name)}
            onUpdateSetup={text => edit(setSetup, i, text)}
            onWarmupDone={() => edit(markWarmup, i)}
            onAddSet={() => edit(addSet, i)}
            onRemoveSet={() => dropLastSet(i)}
            onChangeExercise={canChange ? () => setChanging(i) : undefined}
            onResume={canChange ? () => rearrange(resumeExercise(session, i), null) : undefined}
          />
        );
      })}
      {record && timerState.exIdx === null && <LoneRecord key={`${justDone.exIdx}-${justDone.si}`} record={record} onDone={() => setJustDone(null)} />}
      {canAdd && <button className={free && allDone ? 'primary-btn' : 'add-exercise-btn'} onClick={() => setChanging('add')}>+ Añadir un ejercicio</button>}
      {changing === 'add' && (
        <ExercisePicker exclude={inSession} done={doneExercises(sessions, { exclude: inSession, own })} onCancel={() => setChanging(null)} onSelect={addPicked} />
      )}
      {Number.isInteger(changing) && session.exercises[changing] && changeSheet(changing)}

      {/* Antes de empezar no hay nada que guardar; en naranja, solo cuando ya no queda nada por hacer. */}
      {(started || existingSession) && (
        <button className={allDone && !(free && canAdd) ? 'primary-btn' : 'secondary-btn'} onClick={handleSave} style={{ marginTop: 16 }}>Guardar sesión</button>
      )}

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

      {showSettings && <SessionSettings onChange={readSettings} onClose={() => setShowSettings(false)} />}

      {summaryPrompt && (
        <div className="deload-modal-overlay" onClick={() => setSummaryPrompt(null)}>
          <div className="deload-modal" onClick={e => e.stopPropagation()}>
            <div className="deload-modal-title">{leftCount ? `Te ${leftCount === 1 ? 'queda 1 serie' : `quedan ${leftCount} series`}` : '¿Terminar el entreno?'}</div>
            {leftCount > 0 && (
              <ul className="sets-left">
                {left.map(e => <li key={e.name}><b>{e.name}</b><span>{e.done ? `${e.total - e.done} de ${e.total}` : e.total}</span></li>)}
              </ul>
            )}
            <div className="deload-modal-text">
              {summaryPrompt.totalSets} {summaryPrompt.totalSets === 1 ? 'serie apuntada' : 'series apuntadas'}. Se guarda ahora mismo; el diario lo puedes responder ahora o más tarde.
            </div>
            {changes.map(c => (
              <KeepChange key={c.def.name} change={c} always={always.includes(c.def.name)}
                onChange={on => setAlways(list => [...list.filter(n => n !== c.def.name), ...(on ? [c.def.name] : [])])} />
            ))}
            <div className="deload-modal-buttons">
              <button className={leftCount ? 'primary-btn' : 'secondary-btn'} onClick={() => setSummaryPrompt(null)}>Seguir entrenando</button>
              <button className={leftCount ? 'secondary-btn' : 'primary-btn'} onClick={handleConfirmSave}>{leftCount ? 'Guardar así' : 'Terminar y guardar'}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
