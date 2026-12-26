import { useState } from 'react';
import { saveRoutine, deleteRoutine, setActiveRoutine } from '../adapters/storage';
import { advise, planOf, planTypes } from '../domain/plans';
import { dayMinutes, emptyRoutine, freeName, sameDays } from '../domain/routine';
import { wasReceived } from '../domain/share';
import { SlidePill } from '../components/SlidePill';
import { ask } from '../components/ask';
import { Icon } from '../components/Icon';
import { Quiz } from '../components/routine/Quiz';
import { RoutineDetail } from '../components/routine/RoutineDetail';
import { WeekStrip } from '../components/routine/WeekStrip';
import { RoutineEditor } from '../components/routine/RoutineEditor';

const FILTERS = [
  { id: 'all', label: 'Todas', ok: () => true },
  ...[2, 3, 4, 5, 6].map(n => ({ id: n, label: `${n} días`, ok: ({ routine }) => routine.days.length === n })),
  { id: 'glute', label: 'Glúteo', ok: ({ plan }) => plan.glute },
  { id: 'starter', label: 'Para empezar', ok: ({ plan }) => plan.starter },
];

const originText = (r) => (planOf(r) ? 'Del catálogo' : wasReceived(r) ? 'Te la pasaron' : 'La creaste tú');
const daysText = ({ days }) => `${days.length} ${days.length === 1 ? 'día' : 'días'}`;
function minutesText({ days }) {
  const all = days.map(dayMinutes), [lo, hi] = [Math.min(...all), Math.max(...all)];
  return lo === hi ? `${lo} min` : `${lo}-${hi} min`;
}

function Mine({ routines, activeId, fresh, nextDay, onOpen, onEdit, onNew, onQuiz }) {
  const active = routines.find(r => r.id === activeId);
  const others = routines.filter(r => r.id !== activeId);
  return (
    <>
      {!routines.length && (
        <section className="home-card">
          <h2>Aún no tienes ninguna</h2>
          <p>Te recomendamos una con unas preguntas, o eliges del catálogo.</p>
          <button className="big-btn" onClick={onQuiz}>Recomiéndame una</button>
        </section>
      )}
      {active && (
        <section key={active.id} className={`home-card using ${active.id === fresh ? 'fresh' : ''}`} aria-label="Rutina en uso">
          <div className="using-head"><span className="in-use">En uso</span><button className="pill-btn" onClick={() => onEdit(active)}>Editar</button></div>
          <button className="using-open" onClick={() => onOpen(active)}>
            <h2>{active.name}</h2>
            <ul>{active.days.map((d, i) => <li key={i}><b>{d.name}{i === nextDay && <em>Te toca</em>}</b><span>{d.exercises.length} ejercicios · {dayMinutes(d)} min</span></li>)}</ul>
          </button>
        </section>
      )}
      {others.length > 0 && (
        <>
          {active && <h2 className="routines-title">Las otras</h2>}
          <div className="set-group-box">
            {others.map(r => (
              <button key={r.id} className={`line ${r.id === fresh ? 'fresh' : ''}`} onClick={() => onOpen(r)}>
                <span className="line-label">{r.name}<small>{originText(r)} · {daysText(r)}</small></span>
                <span className="line-next"><Icon name="next" size={18} /></span>
              </button>
            ))}
          </div>
        </>
      )}
      <button className="big-btn soft" onClick={onNew}>Crear una desde cero</button>
    </>
  );
}

/** Un tipo de rutina: cuántos días se elige dentro. `options`, los que pasan el filtro. */
function PlanCard({ name, options, using, onOpen }) {
  const [picked, setPicked] = useState(null);
  const at = Math.max(0, options.findIndex(({ plan }) => plan === (picked ?? using)));
  const { plan, routine } = options[at];
  return (
    <section className="home-card plan" style={{ '--n': options.length }}>
      {options.length > 1 && (
        <div className="seg plan-days">
          <SlidePill at={at} of={options.length} />
          {options.map(o => <button key={o.plan.id} aria-label={`${o.routine.days.length} días por semana`} aria-pressed={o.plan === plan} onClick={() => setPicked(o.plan)}>{o.routine.days.length}</button>)}
        </div>
      )}
      <button className="plan-open" onClick={() => onOpen(routine)}>
        <b>{name}</b>
        <small>{daysText(routine)} · {minutesText(routine)}{plan === using && <em className="in-use">En uso</em>}</small>
        <WeekStrip days={routine.days} />
        <span className="plan-why">{plan.starter && 'Si nunca has entrenado. '}{plan.why}</span>
      </button>
    </section>
  );
}

function Catalog({ activeName, onOpen, onQuiz }) {
  const [filter, setFilter] = useState('all');
  const { ok } = FILTERS.find(f => f.id === filter);
  const using = activeName && planOf({ name: activeName });
  return (
    <>
      <button className="home-card advise" onClick={onQuiz}>
        <span><b>Recomiéndame una</b><small>Unas preguntas y te digo cuál te va</small></span><Icon name="next" />
      </button>
      <div className="day-chips">
        {FILTERS.map(f => <button key={f.id} className={f.id === filter ? 'on' : ''} aria-pressed={f.id === filter} onClick={() => setFilter(f.id)}>{f.label}</button>)}
      </div>
      <p className="plan-key"><i className="half upper" /> Parte de arriba <i className="half lower" /> Pierna</p>
      {planTypes.map(({ name, options }) => ({ name, options: options.filter(ok) })).filter(t => t.options.length)
        .map(t => <PlanCard key={t.name} {...t} using={using} onOpen={onOpen} />)}
    </>
  );
}

/** `start`: 'quiz' o 'new' para entrar directamente al cuestionario o a crear una (desde Inicio). */
export function RoutinesView({ routines, activeRoutineId, settings, onSettingsChange, onRoutinesChange, showToast, start, nextDay }) {
  const [tab, setTab] = useState('mine');
  // Pantallas abiertas, una encima de otra: { type: 'quiz' | 'detail' | 'edit', … }.
  const [open, setOpen] = useState(() => (start === 'quiz' ? [{ type: 'quiz' }] : start === 'new' ? [{ type: 'edit', routine: emptyRoutine() }] : []));
  const [busy, setBusy] = useState(false);
  const [fresh, setFresh] = useState(null); // la que se acaba de crear o de poner en uso, para señalarla
  const push = (screen) => setOpen(list => [...list, screen]);
  const pop = () => setOpen(list => list.slice(0, -1));
  const exit = () => setOpen([]); // a la pestaña donde estabas
  const home = (to = 'mine') => { setOpen([]); setTab(to); window.scrollTo(0, 0); };
  const edit = (routine) => push({ type: 'edit', routine: routine.id ? { id: routine.id, name: routine.name, days: routine.days } : { ...routine, name: freeName(routine.name, routines) } });

  const attempt = async (what, fn) => {
    setBusy(true);
    try { await fn(); } catch (err) { showToast(`${what}: ${err.message}`); } finally { setBusy(false); }
  };

  const save = (draft) => attempt('Error al guardar', async () => {
    const id = await saveRoutine(draft);
    if (!activeRoutineId) await setActiveRoutine(id); // la primera ya es la que usas
    setFresh(id);
    home();
    showToast('Rutina guardada ✓');
    await onRoutinesChange();
  });

  /** Usar una guardada, o una copia de la del catálogo. `answers`: si viene del cuestionario, pone también tus ajustes. */
  const use = (routine, answers) => attempt('Error', async () => {
    const had = routine.id ? routine : routines.find(r => sameDays(r.days, routine.days));
    // Se releen aunque falle: si la copia ya se guardó, al repetir se usa esa.
    try {
      const using = had?.id ?? await saveRoutine({ ...routine, name: freeName(routine.name, routines) });
      setFresh(using);
      await setActiveRoutine(using);
    } finally { await onRoutinesChange(); }
    home();
    showToast('Rutina activa cambiada ✓');
    if (answers) onSettingsChange?.({ ...settings, weeklyGoal: routine.days.length, ...(answers.phase ? { phase: answers.phase } : {}) });
  });

  const remove = async (id) => {
    if (!await ask({ title: '¿Borrar esta rutina?', text: 'No se puede deshacer. Tus entrenos no se tocan.', yes: 'Borrar' })) return;
    attempt('Error', async () => {
      await deleteRoutine(id);
      home();
      showToast('Rutina eliminada');
      await onRoutinesChange();
    });
  };

  const finishQuiz = (answers) => {
    const { name, days, reasons } = advise(answers);
    push({ type: 'detail', routine: { name, days }, reasons, answers });
  };

  const layer = (screen, i) => {
    const hidden = i < open.length - 1;
    if (screen.type === 'quiz') return <Quiz key={i} hidden={hidden} onDone={finishQuiz} onBack={pop} onExit={exit} />;
    if (screen.type === 'edit') return <RoutineEditor key={i} routine={screen.routine} onSave={save} onCancel={pop} saving={busy} showToast={showToast} />;
    const { routine, reasons, answers } = screen;
    return (
      <RoutineDetail
        key={i} hidden={hidden} routine={routine} reasons={reasons} busy={busy} inUse={!!routine.id && routine.id === activeRoutineId}
        onUse={() => use(routine, answers)} onEdit={() => edit(routine)} onBack={pop} onExit={answers && exit}
        onDelete={routine.id && (() => remove(routine.id))} onCatalog={answers && (() => home('catalog'))} showToast={showToast}
      />
    );
  };

  return (
    <>
      <div className="page routines" hidden={open.length > 0}>
        <h1 className="page-title">Rutinas</h1>
        <div className="seg" role="tablist">
          <SlidePill at={tab === 'mine' ? 0 : 1} of={2} />
          {[['mine', 'Mis rutinas'], ['catalog', 'Catálogo']].map(([id, label]) => (
            <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)}>{label}</button>
          ))}
        </div>
        {tab === 'mine' ? (
          <Mine
            routines={routines} activeId={activeRoutineId} fresh={fresh} nextDay={nextDay} onOpen={routine => push({ type: 'detail', routine })} onEdit={edit}
            onNew={() => edit(emptyRoutine())} onQuiz={() => push({ type: 'quiz' })}
          />
        ) : (
          <Catalog activeName={routines.find(r => r.id === activeRoutineId)?.name} onOpen={routine => push({ type: 'detail', routine })} onQuiz={() => push({ type: 'quiz' })} />
        )}
      </div>
      {open.map(layer)}
    </>
  );
}
