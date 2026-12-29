import { useState, useEffect, useLayoutEffect, useCallback, useMemo, useRef } from 'react';
import { flushSync } from 'react-dom';
import { ask } from './components/ask';
import { OwnExercises } from './components/ownExercises';
import { hideOwn, ownMarks, ownRoutines, ownSessions, putOwn } from './domain/own';
import { Header } from './components/Header';
import { TabBar, tabOrder } from './components/TabBar';
import { BrandDisc } from './components/Plate';
import { WorkoutDisc } from './components/WorkoutDisc';
import { useBack } from './hooks/useBack';
import { Toast, useToast } from './components/Toast';
import { MondayCard } from './components/MondayReport';
import { LastComment } from './components/SessionComment';
import { HomeView } from './views/HomeView';
import { SessionView } from './views/SessionView';
import { HistoryView } from './views/HistoryView';
import { ProfileView } from './views/ProfileView';
import { RoutinesView } from './views/RoutinesView';
import { ReceivedRoutine } from './components/routine/ReceivedRoutine';
import { FriendLink } from './components/club/FriendLink';
import { PublishRow } from './components/club/Publish';
import { useClub } from './components/club/useClub';
import { ClubView } from './views/ClubView';
import { LoginView } from './views/LoginView';
import { SpotifyMiniPlayer } from './components/SpotifyMiniPlayer';
import { UpdateBanner } from './components/UpdateBanner';
import { CoachCard, useCoachMessages } from './components/Coach';
import { CoachView, useCoachChat } from './components/CoachChat';
import { deloadWeek } from './domain/deload';
import { answered, applyProposal, asMessages, mondayReport } from './domain/monday';
import { mondayOf } from './domain/week';
import { PendingUpload } from './components/home/PendingUpload';
import { DiaryTodoCard } from './components/DiaryTodo';
import { handleAuthCallback, isLoggedIn as spotifyLogged } from './adapters/spotify';
import { onUser } from './adapters/auth';
import { deletePost, postOf } from './adapters/club';
import { closeLink, onLinkOpened, openedLink } from './adapters/links';
import { isOn, lastScreen, rememberScreen } from './adapters/preferences';
import { watchColors } from './domain/themes';
import { chooseTheme, currentTheme, paintSide } from './adapters/theme';
import {
  getAllSessions,
  getSettings,
  saveSettings,
  DEFAULT_SETTINGS,
  getAllRoutines,
  saveRoutine,
  saveAppCache,
  loadAppCache,
  flushPendingCheckins,
  flushPendingSessions,
  queuePendingSession,
  deleteSession,
  withPendingSessions,
  withTimeout,
  loadPendingSessions,
  loadActiveSession,
  saveActiveSession,
  clearActiveSession,
  addDiaryTodo
} from './adapters/storage';
import { dayOf, getNextWorkoutDayIndex } from './domain/workouts';
import './styles/fonts.css';
import './styles/styles.css';
import './styles/motion.css';
import { refreshPushSubscription } from './adapters/webPush';
import { clearWatch, onWatchAction, publishWatchMenu, takeWatchStart } from './adapters/watch';
import { buildWatchMenu, dayContext, importWatchActions, mergeSaved } from './domain/watchBrain';
import { mainExerciseDone } from './domain/checkin';
import { sessionComment } from './domain/comment';
import { sameSession } from './domain/session';
import { keepInRoutine } from './domain/swap';

/** Ajustes que influyen en los pesos y los avisos (src/domain/watchBrain.js). */
const brainOpts = (settings) => ({
  phase: settings?.phase,
  bodyWeight: parseFloat(String(settings?.bodyWeight ?? '').replace(',', '.')) || 0,
  targets: isOn('targets'),
  live: isOn('live'),
  warmup: isOn('warmup'),
});

const Loading = () => <div className="loading" role="status" aria-label="Cargando"><BrandDisc /></div>;

/** Quién ha entrado. Cada cuenta tiene su propia pantalla (`key`): al cambiar no queda nada de la anterior. */
export default function App() {
  const [user, setUser] = useState(undefined);
  // Códigos de los enlaces abiertos y aún por ver: de una rutina y de un amigo.
  const [links, setLinks] = useState(() => ({ rutina: openedLink('rutina'), amigo: openedLink('amigo') }));
  const setLink = (kind, code) => setLinks(all => ({ ...all, [kind]: code }));

  useEffect(() => {
    handleAuthCallback();
    return onUser(setUser);
  }, []);
  useEffect(() => {
    const off = ['rutina', 'amigo'].map(kind => onLinkOpened(kind, code => setLink(kind, code)));
    return () => off.forEach(stop => stop());
  }, []);
  useEffect(() => { if (user === null) publishWatchMenu(null, null); }, [user]);

  if (user === undefined) return <Loading />;
  if (user === null) return <LoginView opened={links.rutina ? 'rutina' : links.amigo ? 'amigo' : null} />;
  return <Main key={user.id} user={user} links={links} onLinkClosed={kind => { closeLink(kind); setLink(kind, null); }} />;
}

function Main({ user, links, onLinkClosed }) {
  const [tab, setTab] = useState(() => lastScreen().tab);
  const [sessionDayIndex, setSessionDayIndex] = useState(() => lastScreen().day);
  const [theme, setTheme] = useState(() => currentTheme());
  const cache = loadAppCache();
  const [storedSessions, setSessions] = useState(() => withPendingSessions(cache?.sessions ?? []));
  const [settings, setSettings] = useState(cache?.settings ?? DEFAULT_SETTINGS);
  const [storedRoutines, setRoutines] = useState(cache?.routines ?? []);
  // Lo guardado, con los ejercicios propios como son ahora (nombre, material, músculos).
  const own = settings.profile?.exercises;
  const sessions = useMemo(() => ownSessions(storedSessions, own), [storedSessions, own]);
  const routines = useMemo(() => ownRoutines(storedRoutines, own), [storedRoutines, own]);
  const activeRoutine = routines.find(r => r.isActive) ?? null;
  const [loading, setLoading] = useState(!cache);
  const [dataRead, setDataRead] = useState(!!cache); // ya hay rutina y sesiones (o se ha intentado)
  const sessionsRef = useRef(storedSessions);
  const settingsRef = useRef(settings);
  const routinesRef = useRef(storedRoutines);
  sessionsRef.current = storedSessions;
  settingsRef.current = settings;
  routinesRef.current = storedRoutines;
  const [spotifyEnabled, setSpotifyEnabledState] = useState(() => isOn('spotify'));
  const { toast, showToast, hideToast } = useToast();
  const coach = useCoachMessages();
  const coachChat = useCoachChat(coach.refresh);
  const club = useClub();
  const [side, setSide] = useState('log'); // siempre se abre en entrenar
  const [clubTab, setClubTab] = useState('feed');
  const [coachStart, setCoachStart] = useState('read');
  // Sin entrenador, el informe semanal sale de los entrenos (domain/monday.js), y las descargas, de sus respuestas.
  const answers = settings.profile?.answers;
  const today = new Date().toISOString().split('T')[0];
  const monday = useMemo(() => (coach.none ? mondayReport({
    sessions, routine: activeRoutine, today, goal: settings.weeklyGoal || 4, phase: settings.phase, answers, bodyWeight: brainOpts(settings).bodyWeight,
  }) : null), [coach.none, sessions, activeRoutine, today, settings.weeklyGoal, settings.phase, settings.bodyWeight, answers]);
  const deload = deloadWeek(coach.none ? asMessages(answers) : coach.messages); // semana de descarga aceptada, o null
  const showToastRef = useRef(showToast);
  showToastRef.current = showToast;

  // Lo que hizo el reloj con la app cerrada se pasa aquí antes de enseñar nada
  // (ver "Entrenos empezados en el reloj", más abajo).
  const [watchRead, setWatchRead] = useState(false);
  const [progressStart, setProgressStart] = useState({}); // con qué lista o ejercicio se abre Progreso
  const [routinesStart, setRoutinesStart] = useState(null); // abrir Rutinas en el cuestionario o creando una
  const [sessionKey, setSessionKey] = useState(0);

  useEffect(() => {
    const sync = () => setSpotifyEnabledState(isOn('spotify'));
    window.addEventListener('spotify-settings-change', sync);
    return () => window.removeEventListener('spotify-settings-change', sync);
  }, []);

  const refreshRoutines = useCallback(async () => {
    const all = await getAllRoutines();
    setRoutines(all);
    saveAppCache({ sessions: sessionsRef.current, settings: settingsRef.current, routines: all });
  }, []);

  useEffect(() => {
    coach.refresh();
    refreshPushSubscription();
    flushPendingSessions()
      .then(() => flushPendingCheckins())
      .catch(() => {});
    let cancelled = false;
    const safety = setTimeout(() => { if (!cancelled) { setLoading(false); setDataRead(true); } }, 8000);
    (async () => {
      if (!loadAppCache()) setLoading(true);
      try {
        const [allSessions, allRoutines] = await Promise.all([
          getAllSessions(),
          getAllRoutines()
        ]);
        if (cancelled) return;
        setSessions(allSessions);
        setRoutines(allRoutines);
        const newSettings = await getSettings();
        if (cancelled) return;
        setSettings(newSettings);
        saveAppCache({ sessions: allSessions, routines: allRoutines, settings: newSettings });
      } catch (err) {
        console.error('Error loading data:', err);
      }
      if (!cancelled) { setLoading(false); setDataRead(true); }
    })();
    return () => { cancelled = true; clearTimeout(safety); };
  }, [user, refreshRoutines]);

  const refreshSessions = useCallback(async () => {
    const allSessions = await getAllSessions();
    setSessions(allSessions);
    saveAppCache({ sessions: allSessions, routines: routinesRef.current, settings: settingsRef.current });
  }, []);

  const refreshAll = useCallback(async () => {
    const saved = await getSettings();
    setSettings(saved);
    settingsRef.current = saved; // lo usa la caché antes de volver a pintar
    await refreshSessions();
    await refreshRoutines();
  }, [refreshSessions, refreshRoutines]);

  // Reintenta subir lo pendiente al volver la red o al volver a la app.
  useEffect(() => {
    const retry = async () => {
      if (!loadPendingSessions().length) return;
      try {
        const left = await flushPendingSessions();
        await flushPendingCheckins();
        await refreshSessions();
        if (left === 0) showToastRef.current('Sesión pendiente subida ✓');
      } catch {}
    };
    const onVisible = () => { if (document.visibilityState === 'visible') retry(); };
    window.addEventListener('online', retry);
    document.addEventListener('visibilitychange', onVisible);
    const interval = setInterval(retry, 60000);
    return () => {
      window.removeEventListener('online', retry);
      document.removeEventListener('visibilitychange', onVisible);
      clearInterval(interval);
    };
  }, [user, refreshSessions]);

  // ─── Entrenos empezados en el reloj ───────────────────────────────────
  // El reloj lo guarda todo y lo manda en cuanto puede. Al abrir la app, y cada
  // vez que se empieza uno en el reloj con la app abierta, se pasa aquí: los
  // terminados se guardan y el que esté en curso se abre como uno más.
  const importRef = useRef(null);
  importRef.current = async (all) => {
    if (!activeRoutine) return; // sin rutina no se puede: se queda en la cola
    const actions = await takeWatchStart(all);
    if (!actions.length) return;
    const days = activeRoutine?.days ?? [];
    const opts = brainOpts(settings);
    const before = loadActiveSession();
    // Con los ejercicios cambiados hoy en el móvil, que no están en la rutina.
    const namesIn = (day, running) => [...(day.exercises ?? []), ...(running?.session?.exercises ?? [])].map(e => e.name);
    const { finished, active } = importWatchActions(
      actions,
      (i) => {
        const day = dayOf(days, i);
        return day ? dayContext({ day, dayIndex: i, sessions, opts, names: namesIn(day, before) }) : null;
      },
      before,
    );
    // Se cierra la pantalla del entreno (si estaba abierta) para que no escriba encima.
    if (tab === 'session') flushSync(() => { setTab('home'); setSessionDayIndex(null); });
    for (const s of finished) {
      const same = sessions.find(x => x.date === s.date && x.workoutId === s.workoutId);
      handleSaveSession(same ? mergeSaved(same, s) : s, null, { stay: true });
      const day = dayOf(days, s.workoutId);
      if (day) {
        addDiaryTodo({
          date: s.date, workoutId: s.workoutId, dayName: day.name,
          mainExercise: mainExerciseDone(day.exercises, s.exercises), showHunger: settings?.phase !== 'bulk',
        });
      }
    }
    if (active) {
      saveActiveSession({
        dayIndex: active.dayIndex,
        session: active.session,
        elapsed: Math.max(0, Math.floor((Date.now() - active.startedAt) / 1000)),
        expandedIdx: active.expandedIdx ?? 0,
        timer: active.timer ?? null,
        lastInteractionAt: active.lastAt,
      });
      setSessionKey(k => k + 1);
      // Editando una rutina no se cambia de pantalla: se perderían los cambios.
      if (tab === 'routines') showToast('Entreno empezado en el reloj: ábrelo con el disco de abajo');
      else handleOpenWorkout(active.dayIndex);
    } else {
      clearActiveSession();
      clearWatch();
      if (tab === 'session') handleBackFromSession();
    }
    if (finished.length) showToast('Entreno del reloj guardado ✓');
  };

  const ready = !loading && dataRead;
  useEffect(() => {
    if (!ready) return;
    let alive = true;
    // Sin entreno en curso, el reloj vuelve al menú (limpia lo que quedara de
    // una sesión ya guardada).
    const first = importRef.current(true).catch(() => {}).then(() => {
      if (!alive) return;
      if (!loadActiveSession()?.session?.exercises?.length) clearWatch();
      setWatchRead(true);
    });
    const check = () => first.then(() => { if (alive) return importRef.current(false); }).catch(() => {});
    const onVisible = () => { if (document.visibilityState === 'visible') check(); };
    const off = onWatchAction(check);
    document.addEventListener('visibilitychange', onVisible);
    return () => { alive = false; off(); document.removeEventListener('visibilitychange', onVisible); };
  }, [ready]);

  // El menú del reloj: los días de la rutina, ya preparados. Se rehace si cambia
  // algo que influye y al volver a la app (puede ser otro día).
  useEffect(() => {
    if (!ready || !watchRead) return;
    const publish = () => {
      try {
        const { menu, brain } = buildWatchMenu({
          routine: activeRoutine, sessions, opts: brainOpts(settings), weeklyGoal: settings?.weeklyGoal, deload, accent: theme.watch, colors: watchColors(theme),
        });
        publishWatchMenu(menu, brain);
      } catch (err) {
        console.error(err);
      }
    };
    const t = setTimeout(publish, 1200);
    const onVisible = () => { if (document.visibilityState === 'visible') publish(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => { clearTimeout(t); document.removeEventListener('visibilitychange', onVisible); };
    // `tab`: los interruptores de Ajustes no pasan por `settings`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, watchRead, activeRoutine, sessions, settings, deload?.from, deload?.to, tab, theme]);

  const handleSettingsChange = async (newSettings) => {
    setSettings(newSettings);
    try {
      await saveSettings(newSettings);
      saveAppCache({ sessions: sessionsRef.current, routines: routinesRef.current, settings: newSettings });
      return true;
    } catch {
      showToast('Sin conexión: el ajuste no se ha guardado');
      return false;
    }
  };

  /** Crear o cambiar un ejercicio propio. El nombre de una marca va con él, en el mismo guardado. */
  const handleSaveOwn = async (ex, before, { off } = {}) => {
    const { profile } = settingsRef.current, list = profile?.exercises ?? [];
    const renamed = before && before !== ex.name.trim();
    if (renamed && loadActiveSession()) { showToast('Termina el entreno en marcha antes de cambiarle el nombre'); return false; }
    const exercises = off ? hideOwn(list, before) : putOwn(list, ex, before);
    const next = { ...settingsRef.current, profile: { ...profile, exercises, ...(renamed && profile?.marks ? { marks: ownMarks(profile.marks, exercises) } : {}) } };
    // Al cambiar uno, primero se guarda: si falla, la rutina y el historial se quedarían con nombres distintos.
    if (!before) setSettings(next);
    try {
      await withTimeout(saveSettings(next), 10000);
      if (before) setSettings(next);
      saveAppCache({ sessions: sessionsRef.current, routines: routinesRef.current, settings: next });
      return true;
    } catch {
      showToast(before ? 'Sin conexión: el ejercicio no ha cambiado' : 'Sin conexión: puedes usarlo ya, pero no sale aún en tus ejercicios');
      return false;
    }
  };
  const ownExercises = { own: own ?? [], onSave: handleSaveOwn };

  const handleThemeChange = (id) => {
    chooseTheme(id);
    setTheme(currentTheme());
  };

  const goSide = (to, inside = 'feed') => { setSide(to); setClubTab(inside); window.scrollTo(0, 0); };
  const handleClubSwitch = async () => {
    try {
      const me = await club.refresh();
      if (me) await club.save({ active: !club.on });
      else goSide('club'); // lo primero, crear el perfil
    } catch { showToast('No se ha podido: mira la conexión y prueba otra vez'); }
  };

  // Hacia dónde se va, para que la pantalla entre por ese lado ('' si no es de una pestaña a otra).
  const [way, setWay] = useState('');
  const handleTabChange = (newTab) => {
    const [from, to] = [tab, newTab].map(tabOrder);
    setWay(from < 0 || to < 0 || from === to ? '' : to > from ? 'next' : 'prev');
    setSide('log');
    setProgressStart({});
    setRoutinesStart(null);
    window.scrollTo(0, 0);
    setSessionDayIndex(null);
    setTab(newTab);
    rememberScreen(newTab);
  };

  // El disco de la barra: el entreno en curso o, si no hay, el que toca.
  const nextDayIndex = getNextWorkoutDayIndex(sessions, activeRoutine?.days?.length ?? 0);
  const handleOpenNext = () => {
    if (!activeRoutine?.days?.length) { handleTabChange('routines'); return; }
    const active = loadActiveSession();
    handleOpenWorkout(active?.session?.exercises?.length && active.dayIndex != null ? active.dayIndex : nextDayIndex);
  };

  const handleOpenWorkout = (dayIndex) => {
    const active = loadActiveSession();
    if (active?.session?.exercises?.length && active.dayIndex != null && active.dayIndex !== dayIndex) {
      showToast('Ya tienes un entreno en curso');
      return;
    }
    setWay('');
    setSide('log');
    setSessionDayIndex(dayIndex);
    setTab('session');
    rememberScreen('session', dayIndex);
  };

  // Guardar un entreno: primero en el móvil (al instante, no se pierde aunque
  // no haya red ni se cierre la app) y después se sube en segundo plano.
  // Con stay, la pantalla del entreno se queda (enseña "¡completado!").
  const handleSaveSession = (session, errorMsg, opts = {}) => {
    if (errorMsg) { showToast(errorMsg); return; }
    hideToast(); // un «Deshacer» del entreno ya no vale
    queuePendingSession(session);
    setSessions(prev => {
      const next = withPendingSessions(prev);
      saveAppCache({ sessions: next, routines: routinesRef.current, settings: settingsRef.current });
      return next;
    });
    (async () => {
      try {
        await flushPendingSessions();
        await flushPendingCheckins();
        await withTimeout(refreshSessions(), 10000);
      } catch (err) {
        console.error(err); // sigue en el móvil; se reintenta solo
      }
    })();
    if (!opts.stay) {
      showToast('Sesión guardada ✓');
      setTimeout(() => {
        handleBackFromSession();
      }, 600);
    }
  };

  // Lo publicado es una copia: corregir o borrar el entreno no la toca. Se ofrece borrarla.
  const offerUnpublish = async (session, text) => {
    if (!club.me) return;
    try {
      const id = await postOf(session);
      if (!id || !await ask({ title: '¿Borrar también la publicación?', text, yes: 'Borrar', no: 'Dejarla' })) return;
      await deletePost(id, session);
      showToast('Publicación borrada');
    } catch { showToast('Sin conexión: mira en el Club si estaba publicado'); }
  };

  // Corregir o borrar un entreno de otro día, desde Progreso.
  const handleCorrectSession = (session) => {
    handleSaveSession(session, null, { stay: true });
    showToast('Entreno corregido ✓');
    offerUnpublish(session, 'Este entreno está publicado en el Club, y allí sigue como estaba.');
  };
  const handleAddSession = (session) => {
    handleSaveSession(session, null, { stay: true });
    showToast('Entreno apuntado ✓');
  };
  const handleDeleteSession = async (session) => {
    try {
      await withTimeout(deleteSession(session), 25000);
    } catch (err) {
      console.error(err);
      showToast('Sin conexión: el entreno no se ha borrado');
      return false;
    }
    setSessions(prev => {
      const next = prev.filter(s => !sameSession(s, session));
      saveAppCache({ sessions: next, routines: routinesRef.current, settings: settingsRef.current });
      return next;
    });
    showToast('Entreno borrado');
    refreshSessions().catch(() => {});
    offerUnpublish(session, 'Este entreno estaba publicado en el Club, y allí sigue.');
    return true;
  };

  // «Siempre» al terminar un entreno con ejercicios cambiados. Se parte de la rutina
  // de la nube: el entrenador ha podido cambiarla con la app abierta.
  const handleKeepChanges = async (dayIndex, changes) => {
    try {
      const routine = ownRoutines(await withTimeout(getAllRoutines(), 10000), settingsRef.current.profile?.exercises).find(r => r.id === activeRoutine.id);
      await saveRoutine({ ...routine, days: routine.days.map((d, i) => (i === dayIndex ? keepInRoutine(d, changes) : d)) });
      await refreshRoutines();
      showToast('Rutina cambiada ✓');
    } catch (err) {
      console.error(err);
      showToast('Sin conexión: la rutina no ha cambiado. Cámbiala luego en Rutinas');
    }
  };

  // Informe semanal sin entrenador: aceptar hace el cambio en el momento. Como arriba, sobre la rutina de la nube.
  const handleAnswerProposal = async (proposal, status) => {
    try {
      if (status === 'applied' && proposal.kind !== 'deload') {
        const routine = ownRoutines(await withTimeout(getAllRoutines(), 10000), settingsRef.current.profile?.exercises).find(r => r.id === activeRoutine.id);
        if (!routine?.days[proposal.day]?.exercises.some(e => e.name === proposal.name)) {
          await refreshRoutines();
          showToast('Ese ejercicio ya no está en tu rutina');
          return;
        }
        await saveRoutine(applyProposal(routine, proposal, today));
        await refreshRoutines();
      }
    } catch (err) {
      console.error(err);
      showToast('Sin conexión: la rutina no ha cambiado. Prueba luego');
      return;
    }
    const { profile } = settingsRef.current;
    const saved = await handleSettingsChange({ ...settingsRef.current, profile: { ...profile, answers: answered(profile?.answers, proposal, status, today, monday.date) } });
    if (saved) showToast(status === 'rejected' ? 'Rechazada: todo sigue igual' : proposal.kind === 'deload' ? 'Semana de descarga aceptada ✓' : 'Rutina cambiada ✓');
  };

  const handleBackFromSession = () => {
    window.scrollTo(0, 0); // que se vea marcarse el día en «Tu semana»
    setTab('home');
    setSessionDayIndex(null);
    rememberScreen('home');
  };

  // Entrenando no hay barra: se sale con la flecha o con el atrás del móvil, y el entreno sigue.
  const inSession = tab === 'session' && sessionDayIndex !== null && !!activeRoutine;
  // Entrenando no hay Club. Con él apagado solo se entra a crear el perfil.
  const inClub = side === 'club' && !inSession && (club.on || !club.me);
  const inCoach = tab === 'coach' && !inClub;
  // Sin entrenador, los entrenos los comenta la app con sus reglas.
  const commentOf = coach.none
    ? s => sessionComment(ownSessions([s], settings.profile?.exercises)[0], { sessions, days: activeRoutine?.days, phase: settings.phase })
    : null;
  // El último entreno y el informe: arriba, lo más nuevo. El informe, entero hasta que hay un entreno después.
  const trainedThisWeek = sessions.some(s => s.date >= mondayOf(today));
  useLayoutEffect(() => { paintSide(inClub); return () => paintSide(false); }, [inClub, theme]);
  const handleOpenCoach = (start) => { setCoachStart(start); setTab('coach'); rememberScreen('coach'); };
  const showRoutines = () => { onLinkClosed('rutina'); handleTabChange('routines'); };
  // El atrás del móvil: de cualquier pantalla a Inicio, si no hay dentro nada abierto que cerrar antes.
  useBack(true, () => {
    if (inSession) handleBackFromSession();
    else if (inClub) goSide('log');
    else if (tab !== 'home') handleTabChange('home');
  });

  if (loading || !watchRead) return <Loading />;

  let currentView;
  if (inSession) {
    const day = dayOf(activeRoutine.days, sessionDayIndex);
    const today = new Date().toISOString().split('T')[0];
    const saved = sessions.find(
      s => s.date === today && s.workoutId === sessionDayIndex
    );
    // Si hay uno en curso (empezado en el reloj el mismo día), manda ese; al guardar se juntan.
    const running = loadActiveSession();
    const again = !!saved && running?.dayIndex === sessionDayIndex && !!running.session?.fromWatch;
    const existingSession = again ? undefined : saved;
    currentView = (
      <SessionView
        key={`${sessionKey}-${sessionDayIndex}`}
        day={day}
        days={activeRoutine.days}
        nextDayIndex={nextDayIndex}
        onPickDay={handleOpenWorkout}
        dayIndex={sessionDayIndex}
        sessions={sessions}
        settings={settings}
        existingSession={existingSession}
        deload={deload}
        onSave={(s, err, o) => handleSaveSession(s && again ? mergeSaved(saved, s) : s, err, o)}
        onKeepChanges={handleKeepChanges}
        publish={club.on ? data => <PublishRow data={data} kg={club.me.kg} /> : null}
        commentOf={commentOf}
        onBack={handleBackFromSession}
        showToast={showToast}
      />
    );
  } else if (inClub) {
    currentView = <ClubView club={club} tab={clubTab} onTab={setClubTab} onLeave={() => goSide('log')} showToast={showToast} />;
  } else if (tab === 'home') {
    currentView = (
      <HomeView
        sessions={sessions}
        settings={settings}
        activeRoutine={activeRoutine}
        deload={deload}
        onSettingsChange={handleSettingsChange}
        onGoToRoutines={(start) => { handleTabChange('routines'); setRoutinesStart(start); }}
        onOpenProgress={(start) => { handleTabChange('history'); setProgressStart(start); }}
        onOpenProfile={() => handleTabChange('settings')}
      >
        <UpdateBanner showToast={showToast} />
        <PendingUpload sessions={sessions} />
        <DiaryTodoCard sessions={sessions} showToast={showToast} onSaved={() => refreshSessions().catch(() => {})} coach={!commentOf} />
        {commentOf && (!monday || trainedThisWeek) && <LastComment sessions={sessions} commentOf={commentOf} />}
        {monday && <MondayCard report={monday} short={sessions.some(s => s.date >= monday.date)} onAnswer={handleAnswerProposal} />}
        <CoachCard messages={coach.messages} chat={coachChat.chat} onOpen={handleOpenCoach} />
      </HomeView>
    );
  } else if (inCoach) {
    currentView = (
      <CoachView
        messages={coach.messages}
        setMessages={coach.setMessages}
        refresh={coach.refresh}
        chat={coachChat}
        start={coachStart}
        data={{ sessions, routine: activeRoutine, bodyWeight: parseFloat(String(settings.bodyWeight ?? '').replace(',', '.')) || 0 }}
        showToast={showToast}
        onBack={() => handleTabChange('home')}
      />
    );
  } else if (tab === 'history') {
    currentView = <HistoryView sessions={sessions} routine={activeRoutine} settings={settings} start={progressStart} onCorrect={handleCorrectSession} onAdd={handleAddSession} onDelete={handleDeleteSession} />;
  } else if (tab === 'routines') {
    currentView = (
      <RoutinesView
        routines={routines}
        activeRoutineId={activeRoutine?.id ?? null}
        settings={settings}
        onSettingsChange={handleSettingsChange}
        start={routinesStart}
        nextDay={nextDayIndex}
        onRoutinesChange={refreshRoutines}
        showToast={showToast}
      />
    );
  } else if (tab === 'settings') {
    currentView = (
      <ProfileView
        sessions={sessions}
        routines={routines}
        settings={settings}
        activeRoutine={activeRoutine}
        theme={theme.id}
        onThemeChange={handleThemeChange}
        onSettingsChange={handleSettingsChange}
        onDataChange={refreshAll}
        clubOn={club.on}
        onClubSwitch={handleClubSwitch}
        showToast={showToast}
      />
    );
  }

  return (
    <OwnExercises.Provider value={ownExercises}>
      {!inCoach && !inSession && <Header side={inClub ? 'club' : 'log'} onSide={club.on ? goSide : null} />}
      <div className={`way ${way}`}>{currentView}</div>
      {inSession && spotifyEnabled && spotifyLogged() && <SpotifyMiniPlayer />}
      {!inSession && !inCoach && !(inClub && !club.me) && (
        <TabBar club={inClub} active={inClub ? clubTab : tab} onChange={inClub ? to => goSide('club', to) : handleTabChange}>
          <WorkoutDisc
            days={activeRoutine?.days ?? []}
            dayIndex={nextDayIndex}
            trainedToday={sessions.some(s => s.date === new Date().toISOString().split('T')[0])}
            sessions={sessions}
            onClick={handleOpenNext}
            onPick={handleOpenWorkout}
          />
        </TabBar>
      )}
      {links.rutina && (
        <ReceivedRoutine
          key={links.rutina}
          token={links.rutina}
          onCopied={() => { showRoutines(); showToast('Copiada a tus rutinas ✓'); refreshRoutines().catch(() => {}); }}
          onRoutines={showRoutines}
          onClose={() => onLinkClosed('rutina')}
          showToast={showToast}
        />
      )}
      {links.amigo && (
        <FriendLink
          key={links.amigo}
          code={links.amigo}
          club={club}
          onFriends={() => { onLinkClosed('amigo'); setTab('home'); goSide('club', 'friends'); }}
          onClose={() => onLinkClosed('amigo')}
          showToast={showToast}
        />
      )}
      <Toast message={toast.message} action={toast.action} show={toast.show} onHide={hideToast} />
    </OwnExercises.Provider>
  );
}
