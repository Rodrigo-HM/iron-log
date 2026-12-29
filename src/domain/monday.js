// ─── INFORME SEMANAL, SIN ENTRENADOR ────────────────────────────────────────
//
// Para las cuentas que no tienen entrenador: cómo fue la semana, en qué fijarse y
// como mucho dos cambios de la rutina, que solo se hacen al aceptarlos. Sale al hacer
// el último entreno que se buscaba o, si la semana se queda corta, el lunes.
// Reglas: repo entrenador, conocimiento/reglas-entrenador.md §1, §2, §2b, §4 y §5.
// No se guarda: sale siempre de los entrenos. Solo se guardan las respuestas a las
// propuestas (Ajustes, profile.answers). Los gráficos, en week.js.

import { mainExerciseName } from './checkin';
import { pains } from './comment';
import { fellShort } from './effort';
import { similarExercises } from './exercise-library';
import { fatigue, trackKey } from './fatigue';
import { exercisePoints, exerciseTrend, verdict } from './progress';
import { swapExercise, withExercises } from './routine';
import { computeTarget, fmtKg, workingSets } from './target';
import { addDays, reportMonday, weekReport } from './week';
import { getExerciseHistory } from './workouts';

const MAX_PROPOSALS = 2;
const REST_DAYS = 28;    // no se vuelve a tocar un ejercicio, ni a proponer lo rechazado, en 4 semanas
const STUCK = 4;         // sesiones sin mejorar para darlo por parado
const KEEP = 40;         // respuestas que se guardan
const ATTENDANCE = 0.8;
const LOOK_BACK = 182;  // días de historial que se miran: medio año

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const range = ([lo, hi]) => `${lo}-${hi}`;
const list = (parts) => (parts.length < 2 ? parts[0] ?? '' : `${parts.slice(0, -1).join(', ')} y ${parts[parts.length - 1]}`);
const badDay = (c) => c?.sueno === 'mal' || c?.energia === 'baja';
const tiring = (c) => c?.agujetas_llegada === 'si' || c?.dureza === 'dura';

// ─── Semáforo ────────────────────────────────────────────────────────────

function lightText(light) {
  if (!light || light.color === 'sin datos') return `Semáforo: sin datos · Aún hay pocos ejercicios que comparar (${light?.compared ?? 0} de 8).`;
  const n = light.compared && !light.down.length ? `Ninguno de los ${light.compared} ejercicios comparados rinde menos.`
    : light.compared ? `Rinden menos ${light.down.length} de ${plural(light.compared, 'ejercicio', 'ejercicios')}.` : 'Varios ejercicios llevan 3 sesiones por debajo.';
  const what = light.color === 'verde' ? ''
    : light.chosen ? ' Has bajado el peso en muchos con las mismas reps: si lo decidiste tú, no es cansancio.'
      : light.color === 'ámbar' ? ' Una semana así no pide descargar: cuida el sueño y no busques récords.'
        : light.short ? ' Pero vienes de semanas cortas: primero, vuelve a tu ritmo.'
          : ' No es un día suelto: toca aflojar una semana.';
  return `Semáforo: ${light.color} · ${n}${what}`;
}

// ─── Un ejercicio de la rutina ───────────────────────────────────────────

/** Sesiones desde la mejor (si se repite, desde la primera). */
const sinceBest = (points) => {
  const best = points.reduce((b, p, i) => (p.score > points[b].score ? i : b), 0);
  return points.length - 1 - best;
};

/** Sesiones seguidas acabadas con el peso bajado por un aviso (no cuentan los días malos), y de qué peso a cuál. */
function liveDrops(history) {
  let n = 0, from = null, to = null;
  for (const h of history.filter(x => !badDay(x.checkin))) {
    const low = h.sets.filter(s => s.live);
    if (!low.length || low.length === h.sets.length) break;
    if (!n) { from = workingSets(h.sets).w; to = Math.min(...low.map(s => parseFloat(s.kg))); }
    n++;
  }
  return { n, from, to };
}

/** Lo que hay que saber de un ejercicio en su día de la rutina. */
function look(ex, dayIndex, ctx) {
  const { past, routine, light, phase, answers, today, bodyWeight } = ctx;
  const history = getExerciseHistory(past, ex.name).filter(h => h.workoutId === dayIndex);
  // Tras un cambio aceptado se le juzga solo con lo de después (se suele aceptar nada más entrenar).
  const changed = answers.filter(a => a.status === 'applied' && a.name === ex.name && a.day === dayIndex).map(a => a.at).sort().pop() ?? '';
  const trend = exerciseTrend(exercisePoints(past, ex.name, { dayIndex, bodyWeight }).filter(p => p.date > changed), today);
  const last = history.slice(0, 3);
  const [now, before] = trend.points.slice(-2).reverse();
  const recovering = !!before && now.score > before.score;
  const done = history[0]?.date >= addDays(today, -7); // si esa semana no lo hizo, no hay nada nuevo que decir
  const spare = (h) => fellShort(ex, workingSets(h.sets).work.at(-1)?.effort);
  return {
    ex, dayIndex, day: routine.days[dayIndex].name, history, trend,
    main: mainExerciseName(routine.days[dayIndex].exercises) === ex.name,
    // En definición, mantener es el objetivo: estar igual no es estar parado (§1).
    stuck: done && phase !== 'cut' && (trend.status === 'same' || (trend.status === 'down' && !recovering)) && sinceBest(trend.points) >= STUCK,
    falling: done && !recovering ? light?.sustained.find(x => x.key === trackKey(routine, ex.name, dayIndex))?.pct ?? null : null,
    done,
    outside: last.filter(h => badDay(h.checkin)).length >= 2,
    easy: last.length > 1 && last.slice(0, 2).every(spare),
    tired: last.length > 1 && last.slice(0, 2).every(h => tiring(h.checkin)),
    live: liveDrops(history),
    // El mismo aviso que sale en el entreno (target.js).
    stalled: !!computeTarget(ex, history, { today, dayIndex, phase })?.stalled,
  };
}

// ─── Propuestas ──────────────────────────────────────────────────────────

const REPS_BASE = 'con menos o más reps se gana un músculo parecido si acabas cerca del fallo, evidencia fuerte (Schoenfeld 2017). Cuándo cambiar, criterio de la app.';
const proposal = (kind, x, weight, title, lines, change) => ({
  ref: `${kind}-${x.dayIndex}-${x.ex.name}`, kind, name: x.ex.name, day: x.dayIndex, weight,
  title: `${x.ex.name}: ${title}`, body: lines.join('\n\n'), change: { day: x.dayIndex, name: x.ex.name, ...change },
});

const fewerSets = (x, why) => proposal('sets', x, 3, 'una serie menos', [
  why,
  `**Si aceptas:** en ${x.day}, de ${x.ex.sets} a ${x.ex.sets - 1} series. Así llegas más fresco a cada una. Si vuelve a subir, puedes recuperarla en Rutinas.`,
  'Base: quitar series cuando se acumula cansancio, práctica habitual de entrenadores. Cuándo hacerlo, criterio de la app.',
], { set: { sets: x.ex.sets - 1 } });

/** Volvió dos veces del mismo salto: uno más pequeño o, si no lo hay, más reps antes de subir (§2b). */
function smallerJump(x, { today, phase }) {
  const { ex, day, history, dayIndex } = x;
  const next = computeTarget(ex, history, { today, dayIndex, phase })?.blocked;
  if (!next) return null;
  const { w } = workingSets(history[0].sets);
  const why = `Has subido dos veces a ${fmtKg(next)} kg y las dos has tenido que volver a ${fmtKg(w)}.`;
  const small = { bar: 2.5, dumbbell: 2 }[ex.loadType];
  if (ex.increment > small) {
    return proposal('step', x, 4, `subir de ${fmtKg(small)} en ${fmtKg(small)} kg`, [
      `${why} Un salto más pequeño cuesta menos de sostener.`,
      `**Si aceptas:** en ${day}, el siguiente peso será ${fmtKg(w + small)} kg.`, 'Base: criterio de la app con tus datos.',
    ], { set: { increment: small } });
  }
  const reps = [ex.reps[0], ex.reps[1] + 2];
  return proposal('wide', x, 4, `de ${range(ex.reps)} a ${range(reps)} reps`, [
    `${why} Con más reps antes de subir llegas con más margen.`,
    `**Si aceptas:** en ${day}, te quedas en ${fmtKg(w)} kg hasta hacer ${reps[1]} en todas y entonces vuelves a probar ${fmtKg(next)}.`,
    'Base: criterio de la app con tus datos.',
  ], { set: { reps, fresh: today } });
}

/** Parado: un paso cada vez, del más pequeño al más grande (§2). */
function unstick(x, { routine, answers }) {
  const { ex, day, trend, dayIndex } = x;
  const n = sinceBest(trend.points), why = `Lleva ${n} sesiones sin mejorar (${fmtKg(trend.points.at(-1).kg)} kg).`;
  if ((x.tired || trend.status === 'down') && ex.sets >= 3) return fewerSets(x, `${why} Y ${x.tired ? 'las dos últimas veces llegabas con agujetas o se te hizo duro' : 'va a menos'}.`);
  const tried = answers.some(a => a.ref === `reps-${dayIndex}-${ex.name}` && a.status === 'applied');
  if (!tried && ex.reps[0] >= 8) {
    const reps = ex.reps.map(r => r - 2);
    return proposal('reps', x, 2, `de ${range(ex.reps)} a ${range(reps)} reps, con más peso`, [
      why, `**Si aceptas:** en ${day}, menos reps por serie. Como ya las haces, toca subir de peso.`, `Base: ${REPS_BASE}`,
    ], { set: { reps } });
  }
  if (x.main) return null; // el principal se mantiene
  const [to] = similarExercises(ex.name, routine.days.flatMap(d => d.exercises.map(e => e.name)));
  return to ? proposal('swap', x, 1, `probar ${to.name.toLowerCase()}`, [
    `${why}${tried ? ' Cambiar las reps no ha bastado.' : ''}`,
    `**Si aceptas:** en ${day} harás ${to.name.toLowerCase()} en su lugar, con las mismas series y reps. Tu historial de ${ex.name.toLowerCase()} se queda en Progreso.`,
    'Base: cambiar algún ejercicio de vez en cuando, evidencia débil (Kassiano 2022). Cuándo hacerlo, criterio de la app.',
  ], { to }) : null;
}

const deloadProposal = (light, today) => ({
  ref: `descarga-${today}`, kind: 'deload', name: null, weight: 9, title: 'Una semana de descarga', change: { deload: true },
  body: [
    light.compared ? `Rinden menos ${light.down.length} de ${light.compared} ejercicios, y no es cosa de un día.` : 'Varios ejercicios llevan 3 sesiones por debajo.',
    '**Si aceptas:** 7 días con la mitad de series y el 90 % del peso, desde el lunes (o desde hoy, si la semana ya ha empezado). Después vuelves a tus pesos de antes.',
    'Base: aflojar una semana cuando el rendimiento cae, práctica habitual de entrenadores. Cuándo hacerlo, criterio de la app.',
  ].join('\n\n'),
});

function propose(looks, ctx) {
  const { light, answers, today, hurts } = ctx;
  const recent = answers.filter(a => addDays(a.at, REST_DAYS) > today);
  if (light?.color === 'rojo') {
    const no = light.short || light.chosen || recent.some(a => a.ref.startsWith('descarga-'));
    return no ? [] : [deloadProposal(light, today)];
  }
  if (light?.color === 'ámbar') return []; // primero, ver si se queda en una semana
  const mains = looks.filter(x => x.main && x.stuck).length >= 2; // ya no es cosa de un ejercicio (§2)
  return looks.map(x => {
    if (!x.done || x.ex.scheme === 'topback' || recent.some(a => a.name === x.ex.name)) return null;
    if (x.falling !== null && !x.outside && x.ex.sets >= 3) {
      return fewerSets(x, `Lleva 3 sesiones seguidas por debajo de lo tuyo, un ${Math.round(-x.falling)} % de media.`);
    }
    const p = smallerJump(x, ctx) ?? (x.stuck && !x.outside && !x.easy && !(mains && x.main) ? unstick(x, ctx) : null);
    return hurts && p?.kind !== 'sets' ? null : p; // con una molestia, nada que cargue más
  }).filter(Boolean).sort((a, b) => b.weight - a.weight).slice(0, MAX_PROPOSALS);
}

// ─── Texto ───────────────────────────────────────────────────────────────

function howItWent(week, { phase, goal, first }) {
  const cut = phase === 'cut';
  if (week.days.every(d => !d.names.length || d.deload)) return 'Semana de descarga hecha. Ahora vuelves a tus pesos de antes.';
  const missed = goal - week.trainings;
  const missing = missed > 0 && !first ? ` ${missed === 1 ? 'Faltó 1 entreno' : `Faltaron ${missed} entrenos`}: sigue por donde ibas, no hace falta juntarlos.` : '';
  const v = verdict([...week.up, ...week.same, ...week.down].map(r => r.status));
  const text = {
    up: `Suben más ejercicios de los que bajan. ${cut ? 'En definición, eso es más que mantener.' : 'Vas por buen camino.'}`,
    same: cut ? 'Te mantienes, y en definición eso ya es un buen resultado.' : 'Más o menos como las últimas veces. Es normal: no todas las semanas se sube.',
    down: 'Bajan más ejercicios de los que suben. Una semana suelta no cambia nada.',
  }[v] ?? 'Aún no hay con qué comparar: cuando repitas estos entrenos verás qué sube y qué baja.'.replace('Aún', first ? 'Primera semana apuntada: aún' : 'Aún');
  return text + missing;
}

/** En qué fijarse esta semana: lo que más ayuda, dos cosas como mucho. */
function watchFor(looks, week, inWeek, { phase, routine, past, today, light }) {
  const out = [];
  const drop = looks.filter(x => x.done && x.live.n >= 3).sort((a, b) => b.live.n - a.live.n)[0];
  if (drop) out.push(`${drop.ex.name}: ${drop.live.n} sesiones seguidas bajando de ${fmtKg(drop.live.from)} a ${fmtKg(drop.live.to)} kg. En ${drop.day}, empieza con ${fmtKg(drop.live.to)} kg y vuelve a subir desde ahí.`);
  const mains = looks.filter(x => x.main && x.stuck);
  if (mains.length >= 2 && light?.color !== 'rojo') out.push(`${list(mains.map(x => x.ex.name))} llevan varias sesiones igual. Con varios ejercicios grandes parados a la vez, lo primero es dormir y comer bien, no cambiar la rutina.`);
  const diaries = inWeek.map(s => s.checkin).filter(Boolean);
  const slept = diaries.filter(c => c.sueno === 'mal').length, low = diaries.filter(c => c.energia === 'baja').length;
  if (slept >= 2) out.push(`Dormiste mal en ${slept} de ${inWeek.length} entrenos. Es lo que más te puede ayudar ahora.`);
  else if (low >= 2) out.push(`Fuiste con poca energía en ${low} de ${inWeek.length} entrenos. Mira cómo duermes y qué comes antes de entrenar.`);
  const early = inWeek.flatMap(s => s.exercises).flatMap(e => e.sets.slice(0, -1));
  const failed = early.filter(s => s.effort === 'fail').length;
  if (failed >= 4 && failed >= early.length / 4) out.push(`En ${failed} series fallaste antes de la última. Para cuando no veas clara la siguiente: te quedarán más reps para las demás.`);
  const easy = looks.filter(x => x.stuck && x.easy);
  if (easy.length) out.push(`En ${list(easy.slice(0, 3).map(x => x.ex.name.toLowerCase()))} no mejoras, pero acabas con reps de sobra: apura la última.`);
  const weeks = [0, 1, 2, 3].map(w => past.filter(s => s.date >= addDays(today, -7 * (w + 1)) && s.date < addDays(today, -7 * w)).length);
  const avg = weeks.reduce((a, b) => a + b, 0) / 4, fits = Math.round(avg);
  const turn = Math.round(new Date(today) / (7 * 86400000)) % 4 === 0; // un lunes de cada cuatro, para no repetirlo
  if (turn && fits >= 2 && weeks.every(Boolean) && avg < routine.days.length * ATTENDANCE && fits < routine.days.length) {
    out.push(`Llevas 4 semanas entrenando unos ${fits} días y tu rutina es de ${routine.days.length}. En Rutinas, «Recomiéndame una» te da una pensada para ${fits}.`);
  }
  // En definición no hay propuestas por estar parado: se dice que mantener vale.
  const flat = phase === 'cut' ? looks.filter(x => x.done && x.stalled).slice(0, 3) : [];
  if (flat.length) out.push(`${list(flat.map(x => x.ex.name))}: 4 sesiones o más sin mejorar con el mismo peso. En definición, ${flat.length > 1 ? 'mantenerlos' : 'mantenerlo'} ya es buen resultado: no cambies nada.`);
  if (week.marked < week.sets / 2) out.push('Marca el esfuerzo de cada serie: con eso la app acierta más con los pesos.');
  if (!out.length) out.push(phase === 'cut' ? 'Nada especial: mantén los pesos y no te vacíes en las primeras series.' : 'Nada especial: busca una rep más donde puedas.');
  return out.slice(0, 2).map(t => `- ${t}`).join('\n');
}

/**
 * El informe de la última semana acabada: { date, week, title, body, proposals }, o null
 * si no entrenó. `date`: el lunes que la cierra, aunque salga antes. `answers`: las respuestas guardadas; las de este informe salen en su
 * sitio, con su `status`.
 */
export function mondayReport({ sessions, routine, today, goal, phase, answers = [], bodyWeight = 0 }) {
  if (!routine?.days?.length) return null;
  const date = reportMonday(sessions, { goal, today });
  const past = (sessions ?? []).filter(s => s.date < date && s.date >= addDays(date, -LOOK_BACK));
  const week = weekReport(past, routine, date, { bodyWeight });
  if (!week) return null;
  const inWeek = past.filter(s => s.date >= week.from);
  const light = fatigue(past, routine, { today: date, goal, bodyWeight });
  const pain = inWeek.flatMap(s => pains(s, s.checkin ?? {}));
  const ctx = { past, routine, light, phase, goal, today: date, bodyWeight, hurts: pain.length > 0, answers: answers.filter(a => a.week !== date), first: past.length === inWeek.length };
  const looks = routine.days.flatMap((d, i) => d.exercises.map(ex => look(ex, i, ctx)));

  const mine = answers.filter(a => a.week === date);
  const rest = mine.some(a => a.kind === 'deload'); // con una descarga, nada más esa semana
  const open = rest ? [] : propose(looks, ctx).filter(p => !mine.some(a => a.ref === p.ref || (a.name && a.name === p.name)));
  const proposals = [...mine, ...open].slice(0, Math.max(mine.length, MAX_PROPOSALS));
  const [, m, d] = week.from.split('-').map(Number);
  return {
    date, week: { ...week, planned: goal },
    title: `Semana del ${d}/${m}: ${week.trainings > goal ? plural(week.trainings, 'entreno', 'entrenos') : `${week.trainings} de ${plural(goal, 'entreno', 'entrenos')}`}`,
    body: [
      `### Cómo fue\n${howItWent(week, ctx)}`,
      lightText(light),
      ...(pain.length ? [`### Ojo\nApuntaste ${list([...new Set(pain.map(p => `«${p.text}»`))])}. Mientras lo notes, no subas peso ahí. Si el dolor es fuerte, va a más o vuelve cada vez, deja ese ejercicio y que te vea un médico o fisioterapeuta.`] : []),
      `### En qué fijarte\n${watchFor(looks, week, inWeek, ctx)}`,
      ...(proposals.length ? [] : ['### Propuestas\nNinguna: sigue con la misma rutina.']),
    ].join('\n\n'),
    proposals,
  };
}

// ─── Aceptar o rechazar ──────────────────────────────────────────────────

/** La rutina con el cambio de una propuesta hecho. */
export function applyProposal(routine, { change }, today) {
  if (change.deload) return routine;
  const edit = (ex) => (change.to ? swapExercise(ex, change.to) : { ...ex, ...change.set, ...(change.set.fresh ? { fresh: today } : {}) });
  return {
    ...routine,
    days: routine.days.map((d, i) => (i === change.day ? withExercises(d, d.exercises.map(ex => (ex.name === change.name ? edit(ex) : ex))) : d)),
  };
}

/** Las respuestas con esta puesta (sustituye a la anterior). `week`: el lunes de su informe. De las de otras semanas no hace falta el texto. */
export function answered(answers, { ref, name, day, kind, title, body, change }, status, at, week) {
  const others = (answers ?? []).filter(a => a.ref !== ref || a.week !== week)
    .map(({ title: t, body: b, change: c, ...a }) => (a.week === week ? { ...a, title: t, body: b, change: c } : a));
  return [...others, { ref, name, day, kind, title, body, change, status, at, week }].slice(-KEEP);
}

/** Las descargas aceptadas, como las propuestas del entrenador (domain/deload.js). */
export const asMessages = (answers) => (answers ?? []).filter(a => a.ref.startsWith('descarga-'))
  .map(a => ({ kind: 'proposal', proposal_ref: a.ref, status: a.status, responded_at: `${a.at}T12:00` }));
