import { useContext, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Icon } from '../components/Icon';
import { CorrectSession } from '../components/progress/CorrectSession';
import { ExerciseDetail } from '../components/progress/ExerciseDetail';
import { ExerciseRow, FormerRow } from '../components/progress/ExerciseRow';
import { MonthCard } from '../components/progress/MonthCard';
import { MuscleVolume } from '../components/progress/MuscleVolume';
import { TREND, TrendTabs } from '../components/Trends';
import { hasWords } from '../domain/exercise-library';
import { blankSession } from '../domain/correct';
import { formerExercises, joinRenamed, routineTrends, trendsBy, verdict } from '../domain/progress';
import { muscleGroups } from '../domain/week';
import { OwnExercises } from '../components/ownExercises';
import { useBack } from '../hooks/useBack';

const SHOWN = 5;
const GOING = { up: ', avanza', same: ', sigue igual', down: ', baja' };

/** El calendario y tus ejercicios. `start`: con qué lista o ejercicio se abre, si se llega desde un atajo de Inicio. `onAdd` guarda uno de otro día que no se apuntó; `onDelete` devuelve si lo ha borrado. */
export function HistoryView({ sessions, routine, settings, start = {}, onCorrect, onAdd, onDelete }) {
  const today = new Date().toISOString().slice(0, 10);
  const bodyWeight = parseFloat(settings?.bodyWeight) || 0;
  const joined = useMemo(() => joinRenamed(sessions, routine), [sessions, routine]);
  const rows = useMemo(() => routineTrends(joined, routine, { bodyWeight, today }), [joined, routine, bodyWeight, today]);
  const former = useMemo(() => formerExercises(joined, routine), [joined, routine]);

  const { own } = useContext(OwnExercises);
  const muscle = (name) => muscleGroups(own.find(e => e.name === name) ?? { name }).join(' ');

  const [month, setMonth] = useState(today.slice(0, 7));
  const [date, setDate] = useState(null); // el día abierto en el calendario
  const [correcting, setCorrecting] = useState(null); // { session, name }: el entreno que se corrige
  const [day, setDay] = useState(null); // día de la rutina; null, todos
  const initial = rows.some(r => r.status !== 'new') ? 'up' : null; // quien empieza ve todos los suyos
  const [status, setStatus] = useState(start.status ?? initial); // null: estén como estén
  const [whole, setWhole] = useState(Boolean(start.status));
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState(start.exercise ?? null); // { name, dayIndex }

  // El detalle empieza arriba; al volver, la lista se queda donde estaba.
  const view = selected ? 'detail' : searching ? 'search' : 'list';
  const scroll = useRef({ detail: 0, search: 0, list: 0 });
  const leave = () => { scroll.current[view] = window.scrollY; };
  useLayoutEffect(() => { window.scrollTo(0, scroll.current[view]); }, [view]);
  const open = (name, dayIndex = null) => { leave(); scroll.current.detail = 0; setSelected({ name, dayIndex }); };
  const openSearch = () => { if (!searching) { leave(); scroll.current.search = 0; setSearching(true); } };
  const closeSearch = () => { document.activeElement?.blur(); setQuery(''); setSearching(false); };
  useBack(searching, closeSearch);

  if (selected) {
    return (
      <ExerciseDetail
        exerciseName={selected.name}
        initialDay={selected.dayIndex}
        routine={routine}
        sessions={joined}
        onBack={() => setSelected(null)}
      />
    );
  }

  const row = (r, withDay) => <ExerciseRow key={`${r.dayIndex}-${r.name}`} row={r} withDay={withDay} onOpen={open} />;
  const old = (e) => <FormerRow key={e.name} {...e} onOpen={open} />;

  const results = () => {
    const mine = rows.filter(r => hasWords(query, `${r.name} ${muscle(r.name)} ${r.dayName}`));
    const others = former.filter(e => hasWords(query, `${e.name} ${muscle(e.name)}`));
    return (
      <>
        {mine.length > 0 && <div className="progress-list">{mine.map(r => row(r, true))}</div>}
        {others.length > 0 && rows.length > 0 && <h3>No están en tu rutina</h3>}
        {others.length > 0 && <div className="progress-list">{others.map(old)}</div>}
        {mine.length + others.length === 0 && <p className="trend-help">{query ? `Sin resultados para «${query}»` : 'Aún no has guardado ningún entreno.'}</p>}
      </>
    );
  };

  const inDay = day === null ? rows : rows.filter(r => r.dayIndex === day);
  const all = !rows.length ? former : status ? trendsBy(inDay, status) : inDay;
  const shown = whole || day !== null ? all : all.slice(0, SHOWN);
  const list = () => (
    <>
      {rows.length > 0 && (
        <>
          <div className="day-filter">
            <button aria-pressed={day === null} onClick={() => { setDay(null); setStatus(initial); }}>Todos</button>
            {routine.days.map((d, i) => {
              const going = verdict(rows.filter(r => r.dayIndex === i).map(r => r.status));
              return (
                <button key={i} aria-pressed={day === i} aria-label={`${d.name}${GOING[going] ?? ''}`} onClick={() => { setDay(i); setStatus(null); }}>
                  {d.name}<i className={`going ${going ?? ''}`} />
                </button>
              );
            })}
          </div>
          <TrendTabs rows={inDay} status={status} onStatus={s => setStatus(s === status ? null : s)} />
        </>
      )}
      {shown.length > 0 && (
        <div className="progress-list">
          {shown.map(r => (rows.length ? row(r, day === null) : old(r)))}
          {shown.length < all.length && <button className="progress-more" onClick={() => setWhole(true)}>Ver los {all.length}</button>}
        </div>
      )}
      <p className="trend-help">
        {!shown.length && `${status ? TREND[status].empty : 'Aún no has guardado ningún entreno.'} `}
        {status && 'Tus 3 últimas sesiones frente a las 3 anteriores.'}
        {status === 'same' && settings?.phase === 'cut' && ' En definición, mantener ya es buen resultado.'}
      </p>
    </>
  );

  return (
    <div className="page progress">
      {!searching && (
        <>
          <h1 className="page-title">Progreso</h1>
          <MonthCard
            sessions={joined} routine={routine} goal={settings?.weeklyGoal || 4} today={today} bodyWeight={bodyWeight}
            month={month} onMonth={setMonth} selected={date} onSelect={setDate}
            onCorrect={(s, name) => setCorrecting({ session: sessions[joined.indexOf(s)], name })} // el guardado, sin nombres unidos
            onAdd={(on, i) => setCorrecting({ session: blankSession(routine.days[i], i, on), name: routine.days[i].name, isNew: true })}
          />
          <MuscleVolume sessions={joined} routine={routine} today={today} />
          <h2>Tus ejercicios</h2>
        </>
      )}
      {/* El mismo campo en los dos casos: si se volviera a crear, se cerraría el teclado. */}
      <div className="progress-search">
        {searching && <button aria-label="Cerrar la búsqueda" onClick={closeSearch}><Icon name="back" /></button>}
        <label key="field">
          <Icon name="search" size={18} />
          <input
            type="text" enterKeyHint="search" autoComplete="off"
            aria-label="Buscar ejercicio o músculo" placeholder="Buscar ejercicio o músculo"
            value={query} onChange={e => setQuery(e.target.value)} onFocus={openSearch}
            onKeyDown={e => { if (e.key === 'Enter') e.target.blur(); }}
          />
          {query && <button aria-label="Borrar" onClick={() => setQuery('')}>✕</button>}
        </label>
      </div>
      {searching ? results() : list()}
      {correcting && (
        <CorrectSession
          {...correcting} sessions={sessions} routine={routine} phase={settings?.phase} today={today}
          onSave={s => { (correcting.isNew ? onAdd : onCorrect)(s); setCorrecting(null); }}
          onDelete={async s => { const ok = await onDelete(s); if (ok) { setCorrecting(null); setDate(null); } return ok; }}
          onClose={() => setCorrecting(null)}
        />
      )}
    </div>
  );
}
