import { useState } from 'react';
import { DAYS as DELOAD_DAYS, PCT as DELOAD_PCT } from '../../domain/deload';
import { EFFORT_LEVELS } from '../../domain/effort';
import { aims, dayCases, deloadCase, liveCases, plateCase, RANGE, stallCase, warmupCase } from '../../domain/rules-examples';
import { backLimit, fmtKg, GAP_DAYS, STALE_DAYS, STALL } from '../../domain/target';
import { HEAVY } from '../../domain/warmup';
import { Icon } from '../Icon';
import { SlidePill } from '../SlidePill';
import { Bars, BeforeAfter, StallLine, WarmupSteps } from './RuleDrawings';

const TABS = [['day', 'Hoy'], ['set', 'Tras cada serie'], ['week', 'La semana']];
const EFFORT = Object.fromEntries(EFFORT_LEVELS.map(e => {
  const [face, name] = e.label.split(' ');
  return [e.value, { ...e, face, name }];
}));
const LEFT = { easy: 3, good: 2, hard: 1 }; // reps que quedaban, en puntos

function Card({ title, verdict, icon, tone = 'keep', note, children }) {
  return (
    <section className="rule-card">
      <header><b>{title}</b><span className={`rule-pill tone-${tone}`}><Icon name={icon} size={15} />{verdict}</span></header>
      {children}
      {note && <p>{note}</p>}
    </section>
  );
}

/** Una serie, la siguiente y qué cambia. */
function AfterSet({ c, name = EFFORT[c.effort].name, icon, verb, note }) {
  const tones = ['old', c.effort];
  return (
    <section className={`rule-set effort-${c.effort}`}>
      <div className="face">{EFFORT[c.effort].face}<b>{name}</b></div>
      <Bars reps={[c.reps, c.next.reps, null]} tone={i => tones[i]} width={104} height={c.reps > RANGE[1] ? 86 : 72} />
      <div className="does">
        <Icon name={icon} /><b>{verb}</b>
        {note && <small>{note}</small>}
        {c.next.kg !== c.kg && <small>{fmtKg(c.kg)} → {fmtKg(c.next.kg)}&nbsp;kg</small>}
        {c.rest > 0 && <small>+{c.rest} s descanso</small>}
      </div>
    </section>
  );
}

function Day({ phase }) {
  const c = dayCases();
  const plate = plateCase();
  return (
    <>
      <h3>Lo que toca según la última vez</h3>
      <p className="rule-key"><i aria-hidden="true" />tu rango de reps, aquí de {RANGE[0]} a {RANGE[1]}</p>
      <Card title="Lo normal" verdict="+1 rep" icon="same"><BeforeAfter {...c.normal} /></Card>
      <Card title="Todas al tope" verdict="Sube" icon="send" tone="up"><BeforeAfter {...c.top} /></Card>
      <Card title="Al tope, pero fallando" verdict="Repite" icon="same" note="En máquinas y poleas, fallar la última no frena"><BeforeAfter {...c.failed} /></Card>
      <Card title="Alguna bajo el mínimo" verdict="Reparte" icon="same"><BeforeAfter {...c.under} /></Card>
      <Card title="Subiste y no llegas" verdict="Vuelve" icon="less" tone="less" note={`Con 2 menos en la 1.ª, o ${backLimit(phase)} sesiones sin llegar`}><BeforeAfter {...c.back} /></Card>
      <Card title={`${STALL} sesiones parado`} verdict="Te avisa" icon="bell" tone="info" note="Reps en total. El objetivo no cambia"><StallLine totals={stallCase().totals} stall={STALL} /></Card>
      <Card title="Vuelves de un parón" verdict="Sin subir" icon="same">
        <div className="rule-gap">
          <div className="tone-up"><b>Normal</b><small>hasta {GAP_DAYS - 1} días</small></div>
          <div className="tone-less"><b>Repite peso</b><small>desde {GAP_DAYS} días</small></div>
          <div className="tone-late"><b>Retoma</b><small>tras {STALE_DAYS} días</small></div>
        </div>
      </Card>

      <h3>Cuánto sube</h3>
      <div className="rule-two">
        <section className="rule-card"><Icon name="load3" size={40} /><b>Barra, mancuernas, discos</b><small>el salto de tu rutina</small></section>
        <section className="rule-card"><span className="rule-stack" aria-hidden="true"><i /><i /><i /><i /><i /></span><b>Placas</b><small>kilos enteros: {plate.from} → {plate.to}</small></section>
      </div>

      <h3>Antes de empezar, aproxima</h3>
      <section className="rule-card">
        <WarmupSteps steps={warmupCase()} />
        <p>Solo en el primer ejercicio grande de cada músculo. La del {warmupCase()[0].pct} %, desde {HEAVY} kg</p>
      </section>
    </>
  );
}

function AfterEachSet() {
  const c = liveCases();
  const aim = aims();
  return (
    <>
      <h3>Reps que te quedaban</h3>
      <div className="rule-efforts">
        {EFFORT_LEVELS.map(({ value, desc }) => (
          <div key={value} className={`effort-${value}`} title={desc}>
            <span>{EFFORT[value].face}</span><b>{EFFORT[value].name}</b>
            <span className="left" role="img" aria-label={EFFORT[value].rir}>{LEFT[value] ? Array.from({ length: LEFT[value] }, (_, i) => <i key={i} />) : <Icon name="close" size={14} />}</span>
          </div>
        ))}
      </div>

      <h3>Qué pasa en la siguiente serie</h3>
      <AfterSet c={c.easy} icon="send" verb="+1-2 reps" note="sin pasar del tope" />
      <AfterSet c={c.over} name="Te pasaste" icon="send" verb="Sube peso" />
      <AfterSet c={c.good} icon="same" verb="Sigue el plan" note="máximo, +1 rep" />
      <AfterSet c={c.hard} icon="same" verb="Sigue igual" note="no te pide más" />
      <AfterSet c={c.short} name="Muy corto" icon="less" verb="Baja peso" />
      <AfterSet c={c.fail} icon="less" verb="−1 rep" />
      <AfterSet c={c.failLow} name="En el mínimo" icon="less" verb="Baja peso" />

      <h3>Si hoy no es tu día</h3>
      <Card title={`${c.weak.last - c.weak.reps} reps menos en la 1.ª`} verdict="Sin récord" icon="same" tone="info">
        <div className="rule-pair">
          <div><Bars reps={[c.weak.last]} width={92} /><small className="rule-kg">última vez</small></div>
          <Icon name="steady" />
          <div><Bars reps={[c.weak.reps]} width={92} tone={() => 'info'} /><small className="rule-kg">hoy</small></div>
        </div>
      </Card>

      <h3>Qué se busca</h3>
      <section className="rule-card">
        <table className="rule-aims">
          <thead><tr><td /><th>1.ª</th><th>2.ª</th><th>Última</th></tr></thead>
          <tbody>
            {[['Barra y libres', aim.free], ['Máquinas y poleas', aim.machine]].map(([label, row]) => (
              <tr key={label}><th>{label}</th>{row.map((es, i) => <td key={i} aria-label={es.map(e => EFFORT[e].name).join(' o ')}>{es.map(e => EFFORT[e].face).join('')}</td>)}</tr>
            ))}
          </tbody>
        </table>
        <p>Fallar no se pide nunca</p>
      </section>
      <p className="rule-foot">Estos límites son provisionales: se revisan con tus datos en febrero de 2027.</p>
    </>
  );
}

function Week({ days }) {
  return (
    <>
      <h3>Al acabar los entrenos</h3>
      <section className="rule-card">
        <div className="rule-week">
          {[...'LMXJVSD'].slice(0, days).map(d => <div key={d}><i><Icon name="check" size={15} /></i><small>{d}</small></div>)}
          <Icon name="steady" />
          <div className="report"><i><Icon name="chart" /></i><small>Informe</small></div>
        </div>
        <p>Si la semana se queda corta, sale el lunes</p>
      </section>

      <h3>Si propone un cambio, decides tú</h3>
      <div className="rule-two">
        <section className="rule-card yes"><Icon name="check" size={28} /><b>Aceptar</b><small>cambia tu rutina</small></section>
        <section className="rule-card"><Icon name="close" size={28} /><b>Rechazar</b><small>todo sigue igual</small></section>
      </div>

      <h3>Si vienes muy cansado</h3>
      <Card title="Semana de descarga" verdict={`${DELOAD_DAYS} días`} icon="less" tone="info">
        <BeforeAfter {...deloadCase()} tone="info" />
        <div className="rule-facts">
          <div><b>½</b><small>series</small></div><div><b>{DELOAD_PCT * 100} %</b><small>del peso</small></div><div><b>{EFFORT.easy.face}</b><small>todo {EFFORT.easy.name}</small></div>
        </div>
      </Card>
      <p className="rule-foot">La marca que te pones como objetivo en Perfil es solo para verla: no cambia los pesos.</p>
    </>
  );
}

/** Las reglas de los pesos en dibujos. Los números salen de domain/rules-examples.js; los textos, si cambia una regla, se repasan aquí. */
export function ProgressRules({ phase, days = 5 }) {
  const [tab, setTab] = useState('day');
  return (
    <div className="rules">
      <div className="seg" role="tablist">
        <SlidePill at={TABS.findIndex(([id]) => id === tab)} of={TABS.length} />
        {TABS.map(([id, label]) => <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)}>{label}</button>)}
      </div>
      {tab === 'day' && <Day phase={phase} />}
      {tab === 'set' && <AfterEachSet />}
      {tab === 'week' && <Week days={days} />}
    </div>
  );
}
