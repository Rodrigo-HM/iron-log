import { useState } from 'react';
import { AVOID, FOCUS, LEVELS, MAX, maxWeak, toggle, WEAK } from '../../domain/plans';
import { searchExercises } from '../../domain/exercise-library';
import { useBack } from '../../hooks/useBack';
import { BodyMark } from '../BodyMark';
import { FullPage } from '../FullPage';
import { Icon } from '../Icon';

const HINTS = { new: '2 más: días y prioridad', mid: '3 más: días, prioridad y etapa', old: '5 más: para afinar de verdad' };
const STEPS = { new: ['level', 'days'], mid: ['level', 'days', 'phase'], old: ['level', 'days', 'phase', 'avoid'] };
const LEVEL_ICONS = { new: 'load1', mid: 'load2', old: 'load3' };
const PHASES = [{ id: 'cut', label: 'Definición', icon: 'falling' }, { id: 'maintenance', label: 'Mantenimiento', icon: 'steady' }, { id: 'bulk', label: 'Volumen', icon: 'rising' }, { id: 'unknown', label: 'No lo sé', icon: 'help' }];
const ALL = ['Hombro', 'Pecho', 'Abdomen', 'Bíceps', 'Cadera', 'Cuádriceps', 'Espinilla'];
const LEGS = ['Glúteo', 'Femoral'];
const DAYS = [2, 3, 4, 5, 6];
const FOUND = 6;

const Tile = ({ on, onClick, disabled, children }) => <button className={`tile ${on ? 'on' : ''}`} aria-pressed={on} disabled={disabled} onClick={onClick}>{children}</button>;

function Avoid({ list, onChange }) {
  const [query, setQuery] = useState('');
  const flip = (name) => { onChange(toggle(list, name)); setQuery(''); };
  const found = query.trim() ? searchExercises(query).filter(e => !list.includes(e.name)).slice(0, FOUND) : [];
  return (
    <>
      <h2>¿Hay algo que prefieras no hacer?</h2>
      <p className="quiz-sub">Los que quieras, o ninguno. Los cambiamos por otros del mismo músculo.</p>
      <div className="progress-search">
        <label>
          <Icon name="search" size={18} />
          <input type="text" enterKeyHint="search" autoComplete="off" aria-label="Buscar un ejercicio" placeholder="Buscar un ejercicio" value={query} onChange={e => setQuery(e.target.value)} />
          {query && <button aria-label="Borrar" onClick={() => setQuery('')}>✕</button>}
        </label>
      </div>
      {query.trim() ? (
        <div className="tiles one">
          {found.map(e => <Tile key={e.name} on={false} onClick={() => flip(e.name)}>{e.name}</Tile>)}
          {!found.length && <p className="quiz-sub">No está en la biblioteca, así que no saldrá en tu rutina.</p>}
        </div>
      ) : (
        <>
          <div className="picked">
            {list.filter(n => !AVOID.includes(n)).map(n => <button key={n} aria-label={`Quitar ${n} de la lista`} onClick={() => flip(n)}>{n} ✕</button>)}
          </div>
          <p className="quiz-label">Con barra</p>
          <div className="tiles one">{AVOID.map(n => <Tile key={n} on={list.includes(n)} onClick={() => flip(n)}>{n}</Tile>)}</div>
        </>
      )}
      <p className="quiz-sub">Si es porque te duele, consúltalo con un médico o un fisio.</p>
    </>
  );
}

/** La X: fuera del cuestionario de golpe, sin pasar por cada pregunta. También en la rutina recomendada. */
export const ExitQuiz = ({ onClick }) => <button className="round-btn clear" aria-label="Salir del cuestionario" onClick={onClick}><Icon name="close" /></button>;

/** Las preguntas para recomendar una rutina: más cuanta más experiencia. `onDone` recibe lo que pide advise() de domain/plans.js. `onBack`, desde la primera; `onExit`, salir desde cualquiera. */
export function Quiz({ hidden, onDone, onBack, onExit }) {
  const [a, setA] = useState({ level: null, days: null, focus: null, weak: null, phase: null, avoid: [] });
  const [step, setStep] = useState(0);
  const [backing, setBacking] = useState(false); // la pregunta entra por el lado al que se va
  const set = (part) => setA({ ...a, ...part });
  const steps = STEPS[a.level] ?? STEPS.old;
  const now = steps[step];
  const back = () => { setBacking(true); if (step) setStep(step - 1); else onBack(); };
  useBack(true, back);

  // Lo que ya tiene prioridad no se ofrece como débil; si cambia los días o la prioridad, se queda lo que siga valiendo.
  const focus = a.focus ?? [];
  const weakMax = maxWeak({ days: a.days ?? 0, focus });
  const weakList = WEAK.filter(m => !FOCUS.some(f => focus.includes(f.id) && f.muscles.includes(m)));
  const weak = a.weak && a.weak.filter(m => weakList.includes(m)).slice(0, weakMax);
  const asksWeak = a.level === 'old' && weakMax > 0;

  const ready = { level: a.level, days: a.days && a.focus, phase: a.phase && (!asksWeak || weak), avoid: true }[now];
  const last = step === steps.length - 1;
  const next = () => {
    setBacking(false);
    if (!last) { setStep(step + 1); return; }
    const old = a.level === 'old';
    onDone({ level: a.level, days: a.days, focus, weak: old ? weak ?? [] : [], phase: a.level === 'new' || a.phase === 'unknown' ? null : a.phase, avoid: old ? a.avoid : [] });
  };

  return (
    <FullPage
      hidden={hidden} onBack={back}
      title={<div className="quiz-steps" role="img" aria-label={`Paso ${step + 1} de ${steps.length}`}>{steps.map((s, i) => <i key={s} className={i <= step ? 'on' : ''} />)}</div>}
      right={<ExitQuiz onClick={onExit} />}
      footer={<button className="big-btn" disabled={!ready} onClick={next}>{last ? 'Ver mi rutina' : 'Siguiente'}</button>}
    >
      <div className={`quiz ${backing ? 'back' : ''}`} key={now}>
        {now === 'level' && (
          <>
            <h2>¿Cuánto llevas entrenando con pesas?</h2>
            <div className="tiles one tall">
              {LEVELS.map(l => <Tile key={l.id} on={a.level === l.id} onClick={() => set({ level: l.id })}><Icon name={LEVEL_ICONS[l.id]} size={34} /><span><b>{l.label}</b><small>{HINTS[l.id]}</small></span></Tile>)}
            </div>
            {a.level === 'new' && (
              <p className="home-card">Si tienes una lesión, dolor en el pecho, mareos o un médico te ha dicho que no hagas ejercicio, <b>consúltalo antes de empezar.</b></p>
            )}
          </>
        )}
        {now === 'days' && (
          <>
            <h2>¿Cuántos días puedes ir de verdad?</h2>
            <div className="tiles five">{DAYS.map(n => <Tile key={n} on={a.days === n} onClick={() => set({ days: n })}>{n}</Tile>)}</div>
            <h2>¿Qué quieres priorizar?</h2>
            <p className="quiz-sub">Hasta {MAX}.</p>
            <div className="tiles drawn">
              <Tile on={a.focus?.length === 0} onClick={() => set({ focus: [] })}><BodyMark muscles={ALL} />Todo por igual</Tile>
              {FOCUS.map(f => (
                <Tile key={f.id} on={focus.includes(f.id)} disabled={!focus.includes(f.id) && focus.length >= MAX}
                  onClick={() => { const list = toggle(focus, f.id, MAX); set({ focus: list.length ? list : null }); }}><BodyMark muscles={f.id === 'Glúteo' ? LEGS : f.muscles} />{f.label}</Tile>
              ))}
            </div>
          </>
        )}
        {now === 'phase' && (
          <>
            {asksWeak && (
              <>
                <h2>¿Qué músculos se te quedan atrás?</h2>
                <p className="quiz-sub">{weakMax > 1 ? `Hasta ${weakMax}` : 'Uno'}. Les damos más series.</p>
                <div className="tiles three drawn">
                  <Tile on={weak?.length === 0} onClick={() => set({ weak: [] })}><BodyMark muscles={[]} />Ninguno</Tile>
                  {weakList.map(m => (
                    <Tile key={m} on={!!weak?.includes(m)} disabled={!weak?.includes(m) && (weak?.length ?? 0) >= weakMax}
                      onClick={() => { const list = toggle(weak ?? [], m, weakMax); set({ weak: list.length ? list : null }); }}><BodyMark muscles={[m]} />{m}</Tile>
                  ))}
                </div>
              </>
            )}
            <h2>¿En qué etapa estás?</h2>
            <div className="tiles drawn">{PHASES.map(p => <Tile key={p.id} on={a.phase === p.id} onClick={() => set({ phase: p.id })}><Icon name={p.icon} size={26} />{p.label}</Tile>)}</div>
          </>
        )}
        {now === 'avoid' && <Avoid list={a.avoid} onChange={avoid => set({ avoid })} />}
      </div>
    </FullPage>
  );
}
