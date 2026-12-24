import { useState, useMemo, useRef, useLayoutEffect } from 'react';
import { Line } from 'react-chartjs-2';
import { Chart as ChartJS, CategoryScale, LinearScale, PointElement, LineElement, Tooltip } from 'chart.js';
import { getExerciseHistory } from '../domain/workouts';
import { currentTheme } from '../adapters/theme';
import { exercisePoints, joinRenamed, routineTrends } from '../domain/progress';
import { plain } from '../domain/exercise-library';
import { fmtKg } from '../domain/target';
import { GuideCard } from '../components/ExerciseGuide';

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, Tooltip);

const DAYS = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];
const MONTHS = ['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];

function SessionSummary({ session }) {
  return (
    <div className="cal-summary">
      {session.isDeload && (
        <div className="cal-summary-deload">Sesión de descarga</div>
      )}
      {session.exercises.map((ex, i) => {
        const validSets = ex.sets.filter(s => s.kg && s.reps);
        if (!validSets.length) return null;
        const topSet = validSets.find(s => s.isTopSet);
        const topKg = topSet
          ? parseFloat(topSet.kg) || 0
          : Math.max(...validSets.map(s => parseFloat(s.kg) || 0));
        const totalVol = Math.round(validSets.reduce((acc, s) => acc + (parseFloat(s.kg) || 0) * (parseInt(s.reps) || 0), 0));
        return (
          <div key={i} className="cal-summary-row">
            <span className="cal-summary-name">{ex.name}</span>
            <span className="cal-summary-stats">{validSets.length} series · {topKg}kg top · {totalVol}kg vol</span>
            {ex.note && <span className="cal-summary-note">📝 {ex.note}</span>}
          </div>
        );
      })}
    </div>
  );
}

function SessionCalendar({ sessions }) {
  const today = new Date();
  const [year, setYear] = useState(today.getFullYear());
  const [month, setMonth] = useState(today.getMonth());
  const [selectedDate, setSelectedDate] = useState(null);

  const sessionsByDay = useMemo(() => {
    const map = new Map();
    for (const s of sessions) {
      const d = new Date(s.date);
      if (d.getFullYear() === year && d.getMonth() === month) {
        const day = d.getDate();
        if (!map.has(day)) map.set(day, []);
        map.get(day).push(s);
      }
    }
    return map;
  }, [sessions, year, month]);

  const firstDay = new Date(year, month, 1).getDay();
  const offset = (firstDay + 6) % 7;
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const cells = [];
  for (let i = 0; i < offset; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);

  const isToday = (d) => d === today.getDate() && month === today.getMonth() && year === today.getFullYear();

  const prevMonth = () => {
    setSelectedDate(null);
    if (month === 0) { setMonth(11); setYear(y => y - 1); }
    else setMonth(m => m - 1);
  };
  const isCurrentMonth = year === today.getFullYear() && month === today.getMonth();
  const nextMonth = () => {
    if (isCurrentMonth) return;
    setSelectedDate(null);
    if (month === 11) { setMonth(0); setYear(y => y + 1); }
    else setMonth(m => m + 1);
  };

  const handleDayClick = (d) => {
    if (!d || !sessionsByDay.has(d)) return;
    setSelectedDate(prev => prev === d ? null : d);
  };

  const selectedSessions = selectedDate ? (sessionsByDay.get(selectedDate) ?? []) : [];

  return (
    <div className="cal-card">
      <div className="cal-nav">
        <button className="cal-nav-btn" onClick={prevMonth}>‹</button>
        <span className="cal-month-label">{MONTHS[month]} {year}</span>
        <button
          className="cal-nav-btn"
          onClick={nextMonth}
          disabled={isCurrentMonth}
          style={{ opacity: isCurrentMonth ? 0.3 : 1, cursor: isCurrentMonth ? 'default' : 'pointer' }}
        >›</button>
      </div>
      <div className="cal-grid">
        {DAYS.map(d => <div key={d} className="cal-day-header">{d}</div>)}
        {cells.map((d, i) => {
          const daySessions = d ? sessionsByDay.get(d) : null;
          const onlyDeload = daySessions && daySessions.length > 0 && daySessions.every(s => s.isDeload);
          return (
            <div
              key={i}
              onClick={() => handleDayClick(d)}
              className={[
                'cal-day',
                !d ? 'empty' : '',
                daySessions ? 'has-session' : '',
                onlyDeload ? 'deload-only' : '',
                d && isToday(d) ? 'today' : '',
                d && selectedDate === d ? 'selected' : '',
              ].join(' ')}
            >
              {d || ''}
            </div>
          );
        })}
      </div>
      {selectedSessions.map((s, i) => <SessionSummary key={i} session={s} />)}
    </div>
  );
}

function formatDate(dateStr) {
  if (!dateStr) return '—';
  const d = new Date(dateStr);
  const year = d.getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' };
  return d.toLocaleDateString('es-ES', { day: 'numeric', month: 'short', ...year });
}

function formatSet(s) {
  let text = `${s.kg}×${s.reps}`;
  if (s.rpe && s.rpe !== '') text += `@${s.rpe}`;
  return text;
}

/** «mar, 22 dic 2026»: en la lista de sesiones no puede haber dudas de qué día fue. */
const fullDate = (iso) => new Date(iso).toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });

/** Fecha bajo la gráfica: si abarca varios años, solo mes y año, que si no se pisan. */
const axisDate = (iso, points) => (points[0].date.slice(0, 4) === points[points.length - 1].date.slice(0, 4)
  ? formatDate(iso)
  : `${MONTHS[Number(iso.slice(5, 7)) - 1].slice(0, 3).toLowerCase()} ${iso.slice(2, 4)}`);

const fmtReps = (x) => String(Math.round(x * 10) / 10).replace('.', ',');

const STATUS = {
  up:   { label: 'Avanzan', arrow: '↗', empty: 'Ninguno avanza ahora mismo.' },
  same: { label: 'Igual',   arrow: '→', empty: 'Ninguno está igual.' },
  down: { label: 'Bajan',   arrow: '↘', empty: 'Ninguno baja. Bien.' },
};

function Sparkline({ points, status }) {
  const pts = points.slice(-10);
  const W = 64, H = 26, P = 4;
  const ys = pts.map(p => p.score);
  const min = Math.min(...ys), max = Math.max(...ys);
  // Con menos de un 6 % de diferencia no se estira la escala: si no, el ruido parece un cambio.
  const span = Math.max(max - min, max * 0.06);
  const mid = (max + min) / 2;
  const x = (i) => P + (pts.length < 2 ? 0 : i * (W - 2 * P) / (pts.length - 1));
  const y = (v) => H / 2 - (v - mid) / span * (H - 2 * P);
  return (
    <svg className={`spark ${status}`} width={W} height={H} viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
      <polyline points={pts.map((p, i) => `${x(i).toFixed(1)},${y(p.score).toFixed(1)}`).join(' ')} />
      <circle cx={x(pts.length - 1)} cy={y(ys[ys.length - 1])} r="3" />
    </svg>
  );
}

function trendText({ before, now }) {
  const a = `${fmtKg(before.kg)} kg × ${fmtReps(before.reps)}`;
  const b = `${fmtKg(now.kg)} kg × ${fmtReps(now.reps)}`;
  return a === b ? `${b}, sin cambios` : `${a} → ${b}`;
}

function TrendSection({ sessions, routine, settings, status, onStatus, onSelect }) {
  const rows = useMemo(
    () => routineTrends(sessions, routine, { bodyWeight: parseFloat(settings?.bodyWeight) || 0 }),
    [sessions, routine, settings?.bodyWeight]
  );
  const known = rows.filter(r => r.status !== 'new');
  if (!known.length) return null;
  const by = (st) => known.filter(r => r.status === st)
    .sort((a, b) => st === 'same' ? b.streak - a.streak : Math.abs(b.pct) - Math.abs(a.pct));
  const shown = by(status);
  const fresh = rows.filter(r => r.status === 'new');

  return (
    <>
      <div className="section-label">Cómo vas en tu rutina</div>
      <div className="trend-tabs">
        {Object.entries(STATUS).map(([key, st]) => (
          <button
            key={key}
            className={`trend-tab ${key} ${status === key ? 'active' : ''}`}
            aria-pressed={status === key}
            onClick={() => onStatus(key)}
          >
            <span className="trend-tab-count">{by(key).length}</span>
            <span className="trend-tab-label">{st.arrow} {st.label}</span>
          </button>
        ))}
      </div>
      <div className="trend-help">
        Peso y reps por serie: tus 3 últimas sesiones frente a las 3 anteriores.
        {status === 'same' && settings?.phase === 'cut' && ' En definición, mantener ya es buen resultado.'}
      </div>
      {shown.length === 0 && <div className="trend-help">{STATUS[status].empty}</div>}
      {shown.map(r => (
        <button className="trend-row" key={`${r.dayIndex}-${r.name}`} onClick={() => onSelect(r)}>
          <span className="trend-main">
            <span className="trend-name">{r.name}</span>
            <span className="trend-change">{trendText(r)}</span>
            <span className="trend-meta">
              {r.dayName}{r.streak >= 3 ? ` · ${r.streak} sesiones con ${fmtKg(r.points[r.points.length - 1].kg)} kg` : ''}
            </span>
          </span>
          <Sparkline points={r.points} status={r.status} />
        </button>
      ))}
      {fresh.length > 0 && (
        <div className="trend-help trend-fresh">
          Aún con pocas sesiones: {fresh.map(r => r.name).join(', ')}.
        </div>
      )}
    </>
  );
}

const RECENT = 20;

const CHART_FONT = { family: 'JetBrains Mono', size: 10 };

function MiniChart({ title, points, value, color, stepped, unit, showDates }) {
  const vals = points.map(value);
  const min = Math.min(...vals), max = Math.max(...vals);
  // Eje con números redondos: el menor paso que deja 4 líneas o menos.
  const step = [1, 2, 5, 10, 20, 50, 100].find(x => (Math.ceil((max + 0.1) / x) - Math.floor((min - 0.1) / x)) <= 4) ?? 200;
  const lo = Math.max(0, Math.floor((min - 0.1) / step) * step);
  const hi = Math.ceil((max + 0.1) / step) * step;
  return (
    <div className="mini-chart">
      <div className="mini-chart-head">
        <span>{title}</span>
        <strong>{fmtReps(vals[vals.length - 1])} {unit}</strong>
      </div>
      <div className="mini-chart-canvas" style={{ height: showDates ? 132 : 112 }}>
        <Line
          data={{
            labels: points.map(p => axisDate(p.date, points)),
            datasets: [{
              data: vals,
              borderColor: color,
              backgroundColor: color,
              borderWidth: 2,
              stepped: stepped ? 'before' : false,
              pointRadius: points.length > 30 ? 0 : 3,
              pointHitRadius: 14,
            }]
          }}
          options={{
            responsive: true,
            maintainAspectRatio: false,
            animation: false,
            interaction: { mode: 'index', intersect: false },
            plugins: {
              legend: { display: false },
              tooltip: {
                displayColors: false,
                callbacks: { label: (c) => { const p = points[c.dataIndex]; return `${p.sets} × ${fmtKg(p.kg)} kg × ${fmtReps(p.reps)} reps`; } }
              }
            },
            scales: {
              x: { grid: { display: false }, ticks: { display: !!showDates, align: 'inner', color: '#888', maxTicksLimit: 5, maxRotation: 0, font: CHART_FONT } },
              y: {
                min: lo, max: hi,
                grid: { color: '#262626' },
                afterFit: (axis) => { axis.width = 44; },
                ticks: { color: '#888', stepSize: step, font: CHART_FONT, callback: (v) => fmtReps(v) }
              }
            }
          }}
        />
      </div>
    </div>
  );
}

function ExerciseDetail({ exerciseName, initialDay = null, routine, sessions, onBack }) {
  const days = (routine?.days ?? [])
    .map((d, i) => ({ i, name: d.name, has: (d.exercises ?? []).some(e => e.name === exerciseName) }))
    .filter(d => d.has);
  const [day, setDay] = useState(days.length > 1 ? initialDay : null);
  const [all, setAll] = useState(false);
  const [whole, setWhole] = useState(false);

  const history = getExerciseHistory(sessions, exerciseName).filter(h => day === null || h.workoutId === day);
  const points = exercisePoints(sessions, exerciseName, { dayIndex: day });
  const shown = all ? points : points.slice(-12);

  return (
    <div className="page">
      <div className="session-header">
        <button className="back-btn" onClick={onBack}>← Atrás</button>
      </div>
      <h1 className="exercise-heading">{exerciseName}</h1>

      <GuideCard name={exerciseName} />

      {days.length > 1 && (
        <div className="chip-row">
          {[{ i: null, name: 'Todos los días' }, ...days].map(d => (
            <button key={d.i ?? 'all'} className={`chip ${day === d.i ? 'active' : ''}`} aria-pressed={day === d.i} onClick={() => setDay(d.i)}>{d.name}</button>
          ))}
        </div>
      )}

      {shown.length > 0 && (
        <div className="progress-charts">
          <MiniChart title="Peso" unit="kg" points={shown} value={p => p.kg} color={currentTheme().accent} stepped />
          <MiniChart title="Reps por serie" unit="reps" points={shown} value={p => p.reps} color="#60a5fa" showDates />
          {points.length > 12 && (
            <button className="chart-range" onClick={() => setAll(a => !a)}>
              {all ? 'Ver solo las 12 últimas' : `Ver las ${points.length} sesiones`}
            </button>
          )}
        </div>
      )}

      <div className="section-label">Historial</div>
      {history.slice(0, whole ? undefined : RECENT).map((h, i) => {
        const setsStr = h.sets.map((s, idx) => {
          const text = formatSet(s);
          return s.isTopSet ? <span key={idx} className="top-set">{text}</span> : text;
        }).reduce((acc, el, idx) => acc.concat(idx > 0 ? '  ·  ' : '', el), []);

        return (
          <div className="history-item" key={i}>
            <div className="history-date">{fullDate(h.date)}</div>
            <div className="history-sets">{setsStr}</div>
          </div>
        );
      })}
      {!whole && history.length > RECENT && (
        <button className="chart-range" onClick={() => setWhole(true)}>Ver {history.length - RECENT} más antiguas</button>
      )}
    </div>
  );
}

function ExerciseRow({ name, info, onOpen }) {
  return (
    <div className="exercise-list-item" onClick={() => onOpen(name)}>
      <div>
        <div className="exercise-list-name">{name}</div>
        <div className="exercise-list-stat">
          {info.count} {info.count === 1 ? 'sesión' : 'sesiones'} · última {formatDate(info.lastDate)}
        </div>
      </div>
      <div className="workout-arrow">›</div>
    </div>
  );
}

export function HistoryView({ sessions, routine, settings, initialStatus = 'up' }) {
  const [selected, setSelected] = useState(null); // { name, dayIndex }
  const [status, setStatus] = useState(initialStatus);
  const scrollRef = useRef(0);
  const open = (name, dayIndex = null) => { scrollRef.current = window.scrollY; setSelected({ name, dayIndex }); };
  // El detalle empieza arriba; al volver, la lista se queda donde estaba.
  useLayoutEffect(() => { window.scrollTo(0, selected ? 0 : scrollRef.current); }, [selected]);
  const [search, setSearch] = useState('');
  const joined = useMemo(() => joinRenamed(sessions, routine), [sessions, routine]);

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

  const exMap = new Map();
  for (const session of joined) {
    for (const ex of session.exercises) {
      if (!exMap.has(ex.name)) exMap.set(ex.name, { count: 0, lastDate: '' });
      const e = exMap.get(ex.name);
      e.count++;
      if (session.date > e.lastDate) e.lastDate = session.date;
    }
  }

  // Los de la rutina, en su orden; los que ya no se hacen, del más reciente al más antiguo.
  const planned = [...new Set((routine?.days ?? []).flatMap(d => d.exercises ?? []).map(e => e.name))];
  const matches = ([name]) => plain(name).includes(plain(search));
  const current = planned.filter(n => exMap.has(n)).map(n => [n, exMap.get(n)]).filter(matches);
  const former = [...exMap].filter(([n]) => !planned.includes(n)).filter(matches)
    .sort((a, b) => b[1].lastDate.localeCompare(a[1].lastDate));

  if (exMap.size === 0) {
    return (
      <div className="page">
        <SessionCalendar sessions={sessions} />
        <div className="section-label">Progresión por ejercicio</div>
        <div className="empty-state">
          <div className="empty-state-text">
            No hay datos todavía.<br />
            Importa tu histórico de Jefit en <strong>Más → Datos</strong>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="page">
      <SessionCalendar sessions={sessions} />
      <TrendSection
        sessions={sessions}
        routine={routine}
        settings={settings}
        status={status}
        onStatus={setStatus}
        onSelect={r => open(r.name, r.dayIndex)}
      />
      <div className="exercise-search-wrap" style={{ margin: '28px 0 16px' }}>
        <input
          className="exercise-search"
          type="text"
          placeholder="Buscar ejercicio..."
          value={search}
          onChange={e => setSearch(e.target.value)}
        />
        {search && (
          <button className="exercise-search-clear" onClick={() => setSearch('')}>✕</button>
        )}
      </div>
      {current.length + former.length === 0 && (
        <div className="empty-state" style={{ marginTop: 16 }}>
          <div className="empty-state-text">Sin resultados para "{search}"</div>
        </div>
      )}
      {current.length > 0 && <div className="section-label">Los de tu rutina</div>}
      {current.map(([name, info]) => <ExerciseRow key={name} name={name} info={info} onOpen={open} />)}
      {former.length > 0 && <div className="section-label" style={{ marginTop: 24 }}>{planned.length ? 'Los que ya no haces' : 'Todos los ejercicios'}</div>}
      {former.map(([name, info]) => <ExerciseRow key={name} name={name} info={info} onOpen={open} />)}
    </div>
  );
}
