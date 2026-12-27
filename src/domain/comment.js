// ─── COMENTARIO DEL ENTRENO, SIN ENTRENADOR ─────────────────────────────────
//
// Para las cuentas que no tienen entrenador: qué ha ido bien, qué cambiaría y qué
// toca la próxima vez. Son las reglas del comentario del entrenador (repo entrenador:
// scripts/comentario_auto.py y conocimiento/reglas-entrenador.md §2d). Si cambia una,
// cambia la otra. No se guarda: sale siempre de los entrenos y del diario.
// El texto es el mismo Markdown mínimo de sus mensajes (components/Coach.jsx).

import { mainExerciseDone } from './checkin';
import { aimEffort, EFFORT_RANK, failOkOnLast, fellShort, targetRpe } from './effort';
import { EXERCISE_LIBRARY } from './exercise-library';
import { muscleOf, shortRest } from './recovery';
import { computeTarget, fmtKg, snapKg, weightStep, workingSets } from './target';
import { muscleGroups } from './week';
import { bestRecord } from './record';
import { dayOf, getExerciseHistory, isFree } from './workouts';

const NOISE = 2;        // reps de diferencia en total: menos es ruido (§2c)
const BIG_DROP = 0.08;  // bajar el peso más de un 8 % respecto a la última vez
const ORD = ['', '1.ª', '2.ª', '3.ª', '4.ª', '5.ª', '6.ª', '7.ª', '8.ª', '9.ª', '10.ª'];
const PROPER = /^(Smith|Scott|Bayesian|Arnold|V-bar|T|Z)$/;

// Respaldo de cada consejo, en la última línea.
const LIMIT = 'guardar el fallo para la última, evidencia moderada (Refalo 2023-2024).';
const OWN = 'Lo demás, criterio de la app.';
const SOURCES = {
  start: [LIMIT], limit: [LIMIT], end: [LIMIT, OWN],
  weight: ['bajar el peso cerca del fallo da un músculo parecido, evidencia fuerte (Schoenfeld 2017).', OWN],
  margin: ['acabar cerca del fallo, evidencia moderada (Robinson 2024).'],
  worse: [OWN], raised: [OWN], dropped: [OWN],
};
const GOOD_WEIGHT = 'El peso estaba bien, porque sigues en el rango: sobró el fallo. ';

const PAIN = /dol[oi]|duel[eo]|molest|pinch|tir[oó]n|lesi[oó]n|hormigu|calambre|inflam|chasquid|cruj|punzad|sobrecarg|contractur/i;
const NO_PAIN = /\b(sin|ning[uú]n[ao]?|nada de) (ning[uú]n[ao]? )?(molestias?|dolor(es)?)\b|\bno (me |hay |tengo )?(duelen?|molestan?|dolor(es)?|molestias?)( nada)?\b/gi;
const NOTHING = /^\W*(no|nada|ningun[ao]?|ningún|ninguna molestia|todo bien|bien)?\W*$/i;

const num = (v) => { const n = parseFloat(String(v ?? '').replace(',', '.')); return Number.isFinite(n) ? n : null; };
const sum = (list) => list.reduce((t, s) => t + s.reps, 0);
const daysSince = (a, b) => Math.round((new Date(b) - new Date(a)) / 86400000);
const list = (parts) => (parts.length < 2 ? parts[0] ?? '' : `${parts.slice(0, -1).join(', ')} y ${parts[parts.length - 1]}`);
/** El nombre dentro de una frase: en minúscula, menos los nombres propios. */
const short = (name) => name.split(' ').map(w => (PROPER.test(w) ? w : w.toLowerCase())).join(' ');

const doneSets = (sets) => (sets ?? []).map(s => ({ kg: num(s.kg), reps: num(s.reps), effort: s.effort ?? null }))
  .filter(s => s.kg !== null && s.reps !== null);
/** Peso de trabajo y sus series. */
const work = (sets) => {
  const { w, work: done } = workingSets(sets);
  return { w, t: done.map(s => ({ kg: s.kgN, reps: s.repsN, effort: s.effort ?? null })) };
};

/** Las series en la línea que se pinta como fichas: "12 @8 · 11 @fallo" (o "50×7 @9" si cambia el peso). */
function setsLine(ss) {
  const mixed = new Set(ss.map(s => s.kg)).size > 1;
  return ss.map(s => `${mixed ? `${fmtKg(s.kg)}×` : ''}${s.reps}${s.effort ? ` @${{ limit: 10, fail: 'fallo' }[s.effort] ?? EFFORT_RANK[s.effort] + 6}` : ''}`).join(' · ');
}

/** Primera serie al fallo que no es la última, y reps que pierde la siguiente con el mismo peso. */
function earlyFail(ss) {
  const i = ss.slice(0, -1).findIndex(s => s.effort === 'fail');
  return i < 0 ? { i: null, drop: null } : { i, drop: ss[i + 1].kg === ss[i].kg ? ss[i].reps - ss[i + 1].reps : null };
}

/** Cuántas reps dejarse en la última, según el esfuerzo que pide el ejercicio. */
const reserve = (def) => (aimEffort(def, 0, 1)[0] === 'hard' ? 'te quede 1 como mucho' : `te queden ${10 - targetRpe(def)[1]}`);

/** Lo más útil que se puede decir de un ejercicio: { weight, type, title, text }, o null. */
function review(e, before, ck) {
  const { sets, prev, ss, rpe, name } = e;
  const [lo, hi] = e.reps;
  const { w, t } = work(sets);
  const { w: pw, t: pt } = prev ? work(prev) : { w: null, t: [] };
  const n = pw === w ? Math.min(t.length, pt.length) : 0;
  const diff = n ? sum(t.slice(0, n)) - sum(pt.slice(0, n)) : null;
  const { i: li, drop } = earlyFail(ss);
  const far = rpe[0] < 9 ? 2 : 3; // reps por debajo del mínimo para bajar peso (D2/D3/D9)
  const under = t.map((s, i) => i).filter(i => t[i].reps < lo);
  const farUnder = under.filter(i => t[i].reps <= lo - far);
  const raised = pw !== null && w > pw;
  const down = e.down ? `a ${fmtKg(e.down)} kg` : 'un salto';
  const tired = before.find(b => b.muscle && b.muscle === e.muscle && b.ss.filter(s => s.effort === 'fail').length >= 2);

  // 1. Primera serie más pesada que el resto y al fallo.
  if (ss.length > 2 && ss[0].kg > w && ss[0].effort === 'fail') {
    return { weight: 4, type: 'start', title: `empezaste muy pesado en ${short(name)}`,
      text: `Abriste con ${fmtKg(ss[0].kg)} kg y fallaste, y las demás las hiciste con ${fmtKg(w)}. Esa primera serie le quita reps a las que más cuentan. Si te gusta abrir pesado, córtala con 1 rep en reserva; si no, todas con ${fmtKg(w)} kg.` };
  }

  // 2. El peso le quedó grande y no lo bajó.
  if ((farUnder.length && farUnder[0] < t.length - 1) || under.length >= 2) {
    const from = `Desde la ${ORD[under[0] + 1]} te quedaste por debajo de ${lo}. `;
    if (raised && !farUnder.length) {
      return { weight: 1, type: 'raised', title: `${short(name)} aún se te hace pesado`,
        text: `${from}Acabas de subir de ${fmtKg(pw)} a ${fmtKg(w)} kg, así que es normal: quédate en este peso hasta llegar a ${lo} en todas.` };
    }
    return { weight: 5, type: 'weight', title: `demasiado peso en ${short(name)}`,
      text: from + (li !== null && ss[li].reps >= lo
        ? `En la ${ORD[li + 1]} fallaste y te pasó factura: déjate 1 rep ahí. Si aun así no llegas a ${lo}, baja ${down} para las que queden.`
        : `Hoy ese peso era mucho: cuando pase, baja ${down} en las que queden. Trabajas igual el músculo y no te sales del rango.`) };
  }

  // 3. Bajó mucho el peso respecto a la última vez (y no fue por pasarse la vez anterior).
  if (pw && w < pw * (1 - BIG_DROP) && pt.length >= 2 && pt.every(s => s.reps >= lo) && e.days <= 28 && !e.note) {
    const easy = t.findIndex(s => s.effort === 'easy' && s.reps >= hi);
    return { weight: easy >= 0 ? 4 : 2, type: 'dropped', title: `te quedaste corto de peso en ${short(name)}`,
      text: `Bajaste de ${fmtKg(pw)} a ${fmtKg(w)} kg, aunque la última vez con ${fmtKg(pw)} entrabas en el rango. ${easy >= 0 ? `La ${ORD[easy + 1]} te sobró: ahí tocaba subir a ${e.up ? `${fmtKg(e.up)} kg` : 'el siguiente peso'}. ` : ''}Si fue por una molestia, la técnica o un cambio de material, apúntalo en la nota.` };
  }

  // 4. Rindió menos con el mismo peso: por qué.
  if (diff !== null && diff <= -NOISE) {
    const causes = [];
    let advice = null;
    if (e.rest) causes.push(`habías entrenado ${e.muscle.toLowerCase()} hace solo ${e.rest.days} día${e.rest.days > 1 ? 's' : ''} (lo normal en ti son ${e.rest.usual})`);
    const [a, b] = [t[n - 1].effort, pt[n - 1].effort].map(x => EFFORT_RANK[x]);
    if (a && b && a < b) {
      causes.push('apretaste menos que la última vez');
      advice = 'No estás más flojo: te quedaban reps. Apura más la última.';
    }
    const cold = ss.length > 1 && ss[0].effort === 'fail' && ss[1].kg === ss[0].kg && ss[1].reps >= ss[0].reps
      && EFFORT_RANK[ss[1].effort] < 4 && !before.some(x => x.muscle === e.muscle);
    if (cold) {
      causes.push('la 1.ª te pilló en frío (la 2.ª te salió igual con más margen)');
      advice ??= 'La próxima vez haz antes las series de aproximación que te pone la app.';
    } else if (li !== null) {
      causes.push(`en la ${ORD[li + 1]} fallaste antes de tiempo`);
      advice ??= `Deja 1 rep en la ${ORD[li + 1]} y mira si aguantas mejor las siguientes.`;
    }
    if (tired) causes.push(`venías cargado de ${short(tired.name)}, con varias series al fallo`);
    if (e.prevPos !== null && e.pos >= e.prevPos + 2) causes.push('lo hiciste más tarde que la última vez');
    if (ck.sueno === 'mal') causes.push('dormiste mal');
    if (ck.energia === 'baja') causes.push('ibas con poca energía');
    if (ck.agujetas_llegada === 'si') causes.push('llegabas con agujetas');
    if (e.days >= 14) causes.push(`llevabas ${e.days} días sin hacerlo`);
    let text = `${-diff} reps menos que la última vez con el mismo peso. `;
    if (causes.length) {
      text += `Lo que puede explicarlo: ${list(causes.slice(0, 3))}. `;
      if (e.rest) text += `Si puedes, deja al menos ${Math.min(e.rest.usual, 4)} días entre los dos entrenos de ${e.muscle.toLowerCase()}. `;
      if (advice || !e.rest) text += advice ?? 'Con eso se entiende: no cambies nada.';
    } else {
      text += `No veo la causa en tus datos${ss.some(s => s.effort) ? '' : ', y sin el esfuerzo marcado no puedo afinar más'}. Un día flojo entra en lo normal; si se repite, míralo en Progreso.`;
    }
    if (under.length && ss.some(s => s.kg < w)) text = `${text.trimEnd()} Bajar a ${fmtKg(Math.min(...ss.map(s => s.kg)))} kg cuando no llegabas fue buena decisión.`;
    return { weight: causes.length ? 4 : 3, type: 'worse', title: `${short(name)} flojeó`, text: text.trim() };
  }

  // 5. Fallo antes de la última y se nota después.
  const last = ss[ss.length - 1];
  const less = diff !== null && diff < 0;
  if (li !== null && drop !== null && (drop >= 2 || (drop >= 1 && (less || ss[li + 1].reps < lo || last.reps < lo)))) {
    let text = `En la ${ORD[li + 1]} fallaste y la siguiente cayó de ${ss[li].reps} a ${ss[li + 1].reps}. `;
    if (less) text += `En total, ${-diff} rep${diff < -1 ? 's' : ''} menos que la última vez. `;
    if (tired) text += `También pesa que venías de ${short(tired.name)} con varias series al fallo. `;
    const good = last.reps >= lo && t.every(s => s.reps >= lo);
    if (last.reps < lo) text += `La última se quedó en ${last.reps}, por debajo de ${lo}. `;
    else if (good) text += GOOD_WEIGHT;
    text += `Corta la ${ORD[li + 1]} con 1 rep en reserva${good ? '.' : ': no hace falta fallar.'}`;
    return { weight: less ? 4 : 3, type: 'limit', title: `te vaciaste pronto en ${short(name)}`, text };
  }

  // 6. Solo falló la última: sobra en los pesados y si luego viene otro de ese músculo.
  if (last.effort === 'fail' && !failOkOnLast(e.def)) {
    return { weight: 2, type: 'end', title: `te sobró el fallo en ${short(name)}`,
      text: 'En la última fallaste y aquí conviene parar antes: apenas da más músculo y, aunque llegues al tope, la app te hará repetir el peso antes de subir.' };
  }
  if (last.effort === 'fail' && e.next) {
    return { weight: 1, type: 'end', title: `te sobró el fallo en ${short(name)}`,
      text: `En la última fallaste y luego venía ${short(e.next)}, del mismo músculo. Guárdate una ahí; donde menos molesta fallar es en el último ejercicio de cada músculo.` };
  }

  // 7. Se dejó reps: la última, lejos del objetivo.
  if (fellShort(e.def, last.effort)) {
    return { weight: 2, type: 'margin', title: `te dejaste margen en ${short(name)}`,
      text: `Acabaste la última con ${last.effort === 'easy' ? '3 o más' : '2'} reps en reserva. Es la serie en la que menos arriesgas: apúrala hasta que ${reserve(e.def)}, aunque te pases del rango.` };
  }
  return null;
}

/** Lo bueno en una frase; los récords van juntos: "récords en A y B". */
function goodLine(good) {
  const recs = good.filter(g => g.record).map(g => g.text);
  return list([...(recs.length ? [`récord${recs.length > 1 ? 's' : ''} en ${list(recs)}`] : []), ...good.filter(g => !g.record).map(g => g.text)]);
}

/** A qué peso sube o vuelve cada ejercicio la próxima vez, en una frase. */
function nextTime(exs, session, { sessions, phase }) {
  const up = [], back = [];
  const trainingDates = [...sessions.map(s => s.date), session.date];
  for (const e of exs) {
    const goal = computeTarget(e.def, e.history, { today: session.date, dayIndex: session.workoutId, phase, trainingDates });
    const { w } = work(e.sets), kg = goal?.sets[0]?.kg;
    if (goal?.needsStep) up.push(`al siguiente peso en ${short(e.name)}`);
    else if (kg > w) up.push(`a ${fmtKg(kg)} kg en ${short(e.name)}`);
    else if (kg < w) back.push(`a ${fmtKg(kg)} kg en ${short(e.name)}`);
  }
  const say = [up.length && `sube ${list(up)}`, back.length && `vuelve ${list(back)}`].filter(Boolean).join('; ');
  if (!say) return '**La próxima vez:** los mismos pesos; busca una rep más.';
  return `**La próxima vez:** ${say}.${up.length + back.length < exs.length ? ' En lo demás, el mismo peso y una rep más.' : ''}`;
}

/** Lo que ha apuntado que suene a dolor: [{ where, text }]. */
export function pains(session, ck) {
  const texts = [...session.exercises.map(e => [e.name, e.note]), ['diario', ck.nota]]
    .filter(([, t]) => t && PAIN.test(t.replace(NO_PAIN, '')));
  if (ck.molestia && !NOTHING.test(ck.molestia.replace(NO_PAIN, ''))) texts.push(['diario', ck.molestia]);
  return texts.map(([where, text]) => ({ where, text: text.trim() }));
}

/** El mismo ejercicio en la rutina de hoy; si ya no está (cambió de rutina), el de la biblioteca. */
const defOfDone = (ex, day) => ex.def ?? day?.exercises?.find(d => d.name === ex.name)
  ?? EXERCISE_LIBRARY.find(d => d.name === ex.name) ?? { name: ex.name, type: ex.type };

/**
 * El comentario de un entreno guardado: { title, body }, o null si no tiene series.
 * `sessions`: todos los guardados; `days`: los de la rutina activa.
 */
export function sessionComment(session, { sessions = [], days: routineDays = [], phase = null } = {}) {
  const free = isFree(session); // no se compara con los de la rutina
  const planned = routineDays[session.workoutId];
  const day = planned?.exercises?.some(d => session.exercises.some(e => e.name === d.name)) ? planned : null;
  const past = sessions.filter(s => s.date < session.date);
  const ck = session.checkin ?? {};

  const exs = session.exercises.map((ex, pos) => {
    const ss = doneSets(ex.sets);
    if (!ss.length || ex.cut) return null; // dejado con menos de la mitad: no hay nada que comparar
    const before = getExerciseHistory(past, ex.name).filter(h => doneSets(h.sets).length);
    const prev = free ? null : before.find(h => h.workoutId === session.workoutId) ?? before[0] ?? null;
    const def = defOfDone(ex, day);
    const history = [{ date: session.date, workoutId: session.workoutId, sets: ex.sets, checkin: session.checkin }, ...before];
    const { w } = work(ex.sets), { step } = weightStep(def, history);
    const lastDone = getExerciseHistory(past, ex.name, { includeDeloads: true })[0]?.date;
    return {
      name: ex.name, sets: ex.sets, ss, def, history, before, pos,
      prev: prev?.sets ?? null,
      reps: def.reps ?? [8, 10], rpe: targetRpe(def), note: (ex.note ?? '').trim(),
      topback: [def.scheme, ex.scheme].includes('topback'),
      up: step ? snapKg(def, history, w + step) : null, down: step ? snapKg(def, history, w - step) : null,
      muscle: muscleGroups(ex).find(m => m !== 'Otros') ?? null,
      rest: shortRest([...past, session], { date: session.date, dayIndex: session.workoutId, muscle: muscleOf(ex) }),
      days: lastDone ? daysSince(lastDone, session.date) : 0,
      prevPos: prev ? past.find(s => s.date === prev.date && s.workoutId === prev.workoutId).exercises.findIndex(e => e.name === ex.name) : null,
    };
  }).filter(Boolean);
  if (!exs.length) return null;
  exs.forEach((e, i) => { e.next = e.muscle ? exs.slice(i + 1).find(x => x.muscle === e.muscle)?.name ?? null : null; });

  const say = (title, lines) => ({ title: `${(free ? dayOf([], session.workoutId) : day)?.name ?? 'Entreno'}: ${title}`, body: lines.filter(Boolean).join('\n\n') });

  const pain = pains(session, ck);
  if (pain.length) {
    // Con una molestia no se corrige nada ni se manda subir (repo entrenador, safety.md).
    return say('cuida esa molestia', [
      `**Molestias:** has apuntado ${list(pain.map(p => `«${p.text}» (${p.where})`))}.`,
      'Mientras la notes, no subas peso en lo que te molesta. Si el dolor es fuerte, va a más o sigue ahí al día siguiente, baja el peso o deja ese ejercicio y que te vea un médico o fisioterapeuta.',
    ]);
  }
  if (session.isDeload) {
    const hard = exs.filter(e => e.ss.some(s => s.effort && s.effort !== 'easy')).map(e => short(e.name));
    return say('descarga hecha', [
      'Entreno de descarga: no cuenta para tus objetivos. Después vuelves a los pesos de antes.',
      hard.length && `No salió Fácil ${list(hard.slice(0, 4))}${hard.length > 4 ? ' y alguno más' : ''}. En los entrenos de descarga que queden, baja un poco más el peso en cuanto una serie no salga Fácil.`,
    ]);
  }

  // Lo bueno: récord, subida de peso que se sostiene o 2 reps más.
  let good = exs.filter(e => e.prev).flatMap(e => {
    const { w, t } = work(e.sets), { w: pw, t: pt } = work(e.prev);
    const rec = bestRecord({ def: e.def, name: e.name, history: e.before, sets: e.sets });
    const n = Math.min(t.length, pt.length), diff = sum(t.slice(0, n)) - sum(pt.slice(0, n));
    if (rec) return [{ rank: 3, name: e.name, record: true, text: `${short(e.name)} (${fmtKg(rec.kg)} kg × ${rec.reps})` }];
    if (w > pw && t.every(s => s.reps >= e.reps[0])) return [{ rank: 2, name: e.name, text: `subes a ${fmtKg(w)} kg en ${short(e.name)} sin salirte del rango` }];
    return w === pw && diff >= NOISE ? [{ rank: 1, name: e.name, text: `+${diff} reps en ${short(e.name)}` }] : [];
  }).sort((a, b) => b.rank - a.rank);

  // Lo que cambiaría: lo que más pesa, en el orden del entreno. El principal y lo que se repite pesan más.
  const main = day && mainExerciseDone(day.exercises, session.exercises);
  const found = exs.map((e, i) => {
    const r = e.topback ? null : review(e, exs.slice(0, i), ck);
    if (!r) return null;
    const again = e.prev && review({ ...e, sets: e.prev, ss: doneSets(e.prev), prev: null }, [], {})?.type === r.type;
    return { e, ...r, weight: r.weight + (e.name === main) + !!again, text: r.text + (again ? ' Ya te pasó la última vez.' : '') };
  }).filter(Boolean).sort((a, b) => b.weight - a.weight);
  const picked = [...found.slice(0, 2), ...found.slice(2, 3).filter(f => f.weight >= 4)];
  const top = picked[0];
  picked.sort((a, b) => a.e.pos - b.e.pos);

  good = good.filter(g => !picked.some(f => f.type === 'start' && f.e.name === g.name)).slice(0, 3);
  const early = picked.filter(f => f.type === 'limit');
  early.slice(1).forEach(f => { f.text = f.text.replace(GOOD_WEIGHT, ''); }); // la explicación, una sola vez
  const first = !free && !exs.some(e => e.prev);
  const goodTitle = good.length && (!top || (['end', 'margin', 'raised'].includes(top.type) && early.length < 2));
  const rest = goodTitle ? good.slice(1) : good;
  const flat = !free && !good.length && !first && picked.length && picked.every(f => ['end', 'margin', 'limit'].includes(f.type));
  const sources = [...new Set(picked.flatMap(f => SOURCES[f.type]))].sort((a, b) => (a === OWN) - (b === OWN) || (a < b ? -1 : 1));

  const title = goodTitle ? goodLine(good.slice(0, 1))
    : early.length > 1 ? 'fallaste demasiado pronto en varios'
      : top ? top.title : first ? 'primer entreno apuntado' : 'nada que corregir';
  return say(title, [
    rest.length && `**${goodTitle ? 'También bien' : 'Bien'}:** ${goodLine(rest)}.`,
    first && 'La próxima vez que lo hagas te diré qué ha subido, qué ha bajado y por qué.',
    flat && (phase === 'cut' ? 'Hoy mantienes, y en definición eso ya es un buen resultado.' : 'Hoy, más o menos como la última vez.'),
    ...picked.map(f => `### ${f.e.name}\n${setsLine(f.e.ss)}\n${f.text}`),
    !picked.length && (exs.some(e => e.ss.some(s => s.effort))
      ? 'Nada que corregir: el peso y el esfuerzo estuvieron donde tocaba.'
      : 'No veo nada raro en las reps. Si marcas el esfuerzo de cada serie, puedo afinar más.'),
    nextTime(exs, session, { sessions: past, phase }),
    sources.length && `Base: ${sources.length === 1 && sources[0] === OWN ? 'criterio de la app con tus datos.' : sources.map((s, i) => (i ? s[0].toUpperCase() + s.slice(1) : s)).join(' ')}`,
  ]);
}
