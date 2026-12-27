import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Burst } from './Burst';
import { canAnimate } from '../adapters/motion';
import { CountUp } from './CountUp';
import { Icon } from './Icon';
import { CheckInForm, diaryTitle } from './CheckInForm';
import { DoneComment } from './SessionComment';
import { cleanCheckin } from '../domain/checkin';
import { fmtKg } from '../domain/target';
import { isSessionPending, saveDiary } from '../adapters/storage';
import { useWaiting } from '../hooks/useWaiting';
import { funComparison, fmtTons, sessionsVolume } from '../domain/fun';

const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

function fmtTime(sec) {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  return h ? `${h}h ${String(m).padStart(2, '0')}min` : `${m}:${String(s).padStart(2, '0')}`;
}

const whole = (n) => String(Math.round(n));

/** ¿Ya está en la nube? Se mira cada segundo (lo sube App en segundo plano). */
export function useUploaded(date, workoutId) {
  const [uploaded, setUploaded] = useState(() => !isSessionPending(date, workoutId));
  useEffect(() => {
    if (uploaded) return;
    const t = setInterval(() => {
      if (!isSessionPending(date, workoutId)) setUploaded(true);
    }, 1000);
    return () => clearInterval(t);
  }, [date, workoutId, uploaded]);
  return uploaded;
}

/**
 * Pantalla al terminar el entreno: ya está guardado (en el móvil seguro; en
 * la nube en cuanto haya red). Resumen, comparación divertida y el diario:
 * ahora o más tarde (queda pendiente en Inicio). `publish`: con el Club encendido,
 * lo que enseña para publicarlo. `commentOf`: sin entrenador, el comentario de un entreno.
 */
export function SessionDone({ data, sessions, onExit, publish, commentOf }) {
  const { todo } = data;
  const uploaded = useUploaded(todo.date, todo.workoutId);
  const waiting = useWaiting(!uploaded);
  const [mode, setMode] = useState('ask'); // ask | form | saving | saved
  const [values, setValues] = useState({});
  const [diaryInCloud, setDiaryInCloud] = useState(false);

  const fun = useMemo(() => funComparison(data.totalVolume), [data.totalVolume]);
  const month = useMemo(() => {
    const ym = todo.date.slice(0, 7);
    const others = (sessions ?? []).filter(s => s.date?.startsWith(ym) && !(s.date === todo.date && s.workoutId === todo.workoutId));
    const total = sessionsVolume(others) + data.totalVolume;
    const count = others.length + 1;
    return { total, count, name: MONTHS[Number(ym.slice(5, 7)) - 1] };
  }, [sessions, todo, data.totalVolume]);

  useLayoutEffect(() => { window.scrollTo(0, 0); }, []); // se viene de «Guardar sesión», abajo del todo
  const answer = cleanCheckin(values);
  // Con el diario guardado se rehace: explica mejor los días flojos y ve las molestias.
  const comment = commentOf?.(mode === 'saved' ? { ...data.filtered, checkin: answer } : data.filtered);

  const diary = useRef(null);
  const openDiary = () => {
    setMode('form');
    requestAnimationFrame(() => diary.current?.scrollIntoView?.({ behavior: canAnimate() ? 'smooth' : 'auto' }));
  };

  const handleSaveDiary = async () => {
    if (!answer) return;
    setMode('saving');
    const inCloud = await saveDiary(todo.date, todo.workoutId, answer);
    setDiaryInCloud(inCloud);
    setMode('saved');
  };

  return (
    <div className="page done-page">
      <div className="done-hero">
        <div className="done-check">✓{data.prs.length > 0 && <Burst />}</div>
        <div className="done-title">¡Entreno completado!</div>
        <div className="done-sub">{todo.dayName}</div>
        <div className={`done-status ${uploaded ? 'ok' : ''}`}>
          {uploaded ? '✓ Guardado en tu cuenta' : waiting ? 'Guardado en el móvil. Se subirá solo cuando haya conexión.' : 'Guardado en el móvil · subiendo…'}
        </div>
      </div>

      {fun && (
        <div className="done-fun">
          <span className="done-fun-emoji">{fun.emoji}</span>
          <span>{fun.text}</span>
        </div>
      )}
      {month.count > 1 && (
        <div className="done-month">En {month.name}: {month.count} entrenos y {fmtTons(month.total)} levantadas</div>
      )}

      <div className="summary-stats">
        {data.durationSeconds !== null && data.durationSeconds !== undefined && (
          <div className="summary-stat">
            <span className="summary-stat-label">Duración</span>
            <span className="summary-stat-value"><CountUp from={0} value={data.durationSeconds} format={s => fmtTime(Math.round(s))} /></span>
          </div>
        )}
        <div className="summary-stat">
          <span className="summary-stat-label">Volumen</span>
          <span className="summary-stat-value"><CountUp from={0} value={data.totalVolume} format={kg => (kg === data.totalVolume ? kg : Math.round(kg)).toLocaleString('es-ES')} /> <small>kg</small></span>
        </div>
        <div className="summary-stat">
          <span className="summary-stat-label">Series</span>
          <span className="summary-stat-value"><CountUp from={0} value={data.totalSets} format={whole} /></span>
        </div>
        <div className="summary-stat">
          <span className="summary-stat-label">Reps totales</span>
          <span className="summary-stat-value"><CountUp from={0} value={data.totalReps} format={whole} /></span>
        </div>
      </div>

      {data.prs.length > 0 && (
        <div className="summary-prs">
          <div className="summary-prs-title">🏆 Récords nuevos</div>
          {data.prs.map((pr, i) => (
            <div key={i} className="summary-pr" style={{ '--i': i }}>
              <span className="summary-pr-name">{pr.name}</span>
              <span className="summary-pr-value">{pr.kg ? `${fmtKg(pr.kg)} kg × ${pr.reps}` : `${pr.reps} reps`}</span>
            </div>
          ))}
        </div>
      )}

      {comment && <DoneComment comment={comment} />}

      {publish?.({ session: data.filtered, title: todo.dayName, prs: data.prs })}

      <div className="done-diary" ref={diary}>
        {mode === 'ask' && (
          <>
            <div className="done-diary-title"><Icon name="edit" size={18} />{diaryTitle(!commentOf)}</div>
            <div className="done-diary-text">{commentOf && 'Con cómo dormiste y qué notaste, el comentario acierta más. '}Un minuto. Si ahora no puedes, te lo dejo pendiente en Inicio.</div>
            <div className="deload-modal-buttons">
              <button className="secondary-btn" onClick={onExit}>Más tarde</button>
              <button className="primary-btn" onClick={openDiary}>Responder ahora</button>
            </div>
          </>
        )}
        {(mode === 'form' || mode === 'saving') && (
          <>
            <CheckInForm values={values} onChange={setValues} mainExercise={todo.mainExercise} showHunger={todo.showHunger} coach={!commentOf} />
            <div className="deload-modal-buttons">
              <button className="secondary-btn" onClick={onExit} disabled={mode === 'saving'}>Más tarde</button>
              <button className="primary-btn" onClick={handleSaveDiary} disabled={!answer || mode === 'saving'}>
                {mode === 'saving' ? 'Guardando…' : 'Guardar diario'}
              </button>
            </div>
          </>
        )}
        {mode === 'saved' && (
          <div className="done-diary-saved">
            ✓ Diario guardado {diaryInCloud ? 'en tu cuenta' : 'en el móvil (se subirá solo)'}
          </div>
        )}
      </div>

      {mode !== 'form' && mode !== 'saving' && (
        <button className={`${mode === 'ask' ? 'secondary-btn' : 'primary-btn'} done-exit`} onClick={onExit}>Volver al inicio</button>
      )}
    </div>
  );
}
