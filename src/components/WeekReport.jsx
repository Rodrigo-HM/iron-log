import { useState } from 'react';
import { effortLabel } from '../domain/effort';

// ─── GRÁFICOS DEL INFORME SEMANAL ───────────────────────────────────────────
// Los datos los prepara src/domain/week.js.

const LETTERS = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];
const EFFORT = ['easy', 'good', 'hard', 'limit', 'fail'].map(k => [k, effortLabel(k)]); // `limit`, solo en semanas de antes
const dec = (x) => String(Math.round(x * 10) / 10).replace('.', ',');
const fmtDay = (iso) => new Date(`${iso}T12:00`).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });

/** Cabecera: qué días entrenó y cuántas series. */
export function WeekDays({ week }) {
  return (
    <div className="wk-block">
      <div className="wk-head">
        <span className="wk-big">{week.trainings}<small>{week.planned ? ` de ${week.planned}` : ''} entrenos</small></span>
        <span className="wk-dates">{fmtDay(week.from)} – {fmtDay(week.to)}</span>
      </div>
      <div className="wk-days">
        {week.days.map((d, i) => (
          <div key={d.date} className={`wk-day${d.names.length ? ' done' : ''}${d.deload ? ' deload' : ''}`}>
            <span className="wk-day-dot">{d.names.length ? '✓' : ''}</span>
            <span className="wk-day-letter">{LETTERS[i]}</span>
            <span className="wk-day-name">{d.names.join(', ')}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function Versus({ week }) {
  const [all, setAll] = useState(false);
  const { up, down, same } = week;
  if (!up.length && !down.length && !same.length) return null;
  const total = up.length + down.length;
  const short = [...up.slice(0, 5), ...down.slice(0, 3)];
  const long = total - short.length > 2; // por 1 o 2 no merece la pena un botón
  const rows = all || !long ? [...up, ...down] : short;
  const max = Math.max(8, ...[...up, ...down].map(r => Math.abs(r.pct)));
  return (
    <div className="wk-block">
      <div className="wk-title">Frente a las 3 últimas veces</div>
      <div className="wk-counts">
        <div className="wk-count up"><strong><i>↗</i>{up.length}</strong><span>Suben</span></div>
        <div className="wk-count same"><strong><i>→</i>{same.length}</strong><span>Igual</span></div>
        <div className="wk-count down"><strong><i>↘</i>{down.length}</strong><span>Bajan</span></div>
      </div>
      {rows.map(r => (
        <div className={`wk-row ${r.status}`} key={`${r.day}-${r.name}`}>
          <div className="wk-row-text"><span>{r.name}</span><strong>{r.text}</strong></div>
          <div className="wk-track"><div className="wk-bar" style={{ width: `${Math.max(3, Math.abs(r.pct) / max * 100)}%` }} /></div>
        </div>
      ))}
      {long && (
        <button className="wk-more" onClick={() => setAll(a => !a)}>{all ? 'Ver menos' : `Ver ${total - short.length} más`}</button>
      )}
      <div className="wk-note">La barra junta peso y reps. Un día suelto peor no cambia nada.</div>
    </div>
  );
}

function Effort({ week }) {
  // Con pocas series marcadas no representa la semana.
  if (week.marked < 10 || week.marked < week.sets / 2) return null;
  return (
    <div className="wk-block">
      <div className="wk-title">Cómo de duras fueron tus series</div>
      <div className="wk-stack">
        {EFFORT.filter(([k]) => week.effort[k]).map(([k]) => (
          <div key={k} className={`wk-seg effort-${k}`} style={{ flexGrow: week.effort[k] }} />
        ))}
      </div>
      <div className="wk-legend">
        {EFFORT.filter(([k]) => k !== 'limit' || week.effort[k]).map(([k, label]) => (
          <div key={k} className={`effort-${k}`}><i /><strong>{week.effort[k]}</strong><span>{label}</span></div>
        ))}
      </div>
      {week.marked < week.sets && <div className="wk-note">De {week.marked} series con el esfuerzo marcado; hiciste {week.sets}.</div>}
    </div>
  );
}

function Muscles({ week }) {
  const max = Math.max(1, ...week.muscles.flatMap(m => [m.sets, m.usual ?? 0]));
  const usual = week.muscles.some(m => m.usual !== null);
  return (
    <div className="wk-block">
      <div className="wk-title">Series por músculo <small>{week.sets} en total</small></div>
      {week.muscles.map(m => (
        <div className="wk-muscle" key={m.name}>
          <span className="wk-muscle-name">{m.name}</span>
          <div className="wk-muscle-track">
            {m.sets > 0 && <div className="wk-bar" style={{ width: `${m.sets / max * 100}%` }} />}
            {m.usual !== null && <div className="wk-usual" style={{ left: `${m.usual / max * 100}%` }} title={`Tu media: ${dec(m.usual)}`} />}
          </div>
          <strong>{m.sets}</strong>
        </div>
      ))}
      <div className="wk-note">Aquí, solo las directas. En Progreso cuentan también las de ayuda.</div>
      {usual && <div className="wk-note"><i className="wk-usual-key" /> Tu media de las 4 semanas anteriores</div>}
    </div>
  );
}

export function WeekCharts({ week }) {
  return <><Versus week={week} /><Effort week={week} /><Muscles week={week} /></>;
}

const LIGHTS = { rojo: 'red', ámbar: 'amber', verde: 'green' };

/** Línea "Semáforo: verde · motivo" del mensaje: el semáforo de descarga. */
export function DeloadLight({ color, text }) {
  return (
    <div className="wk-block wk-light">
      <div className="wk-lights" aria-hidden="true">
        {Object.entries(LIGHTS).map(([k, c]) => <span key={k} className={`${c}${k === color ? ' on' : ''}`} />)}
      </div>
      <div>
        <div className="wk-title">Descarga: {color}</div>
        {text && <div className="wk-light-text">{text}</div>}
      </div>
    </div>
  );
}
