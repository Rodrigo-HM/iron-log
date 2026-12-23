// Exportar, importar y añadir entrenos de JEFIT. Al importar, primero se guarda
// todo lo nuevo y solo al final se borra lo que sobra: si algo falla a medias,
// no se ha perdido nada y se puede repetir.

import { supabase } from './supabase';
import { readBackup, planSessions } from '../domain/backup';
import {
  dropLocalSessions, getAllRoutines, getAllSessions, getSettings, readSessions, saveRoutine, saveSettings, setActiveRoutine,
} from './storage';

const BATCH = 100;

async function inBatches(list, send) {
  for (let i = 0; i < list.length; i += BATCH) {
    const { error } = await send(list.slice(i, i + BATCH));
    if (error) throw error;
  }
}

const toRow = (s) => ({
  workout_id: s.workoutId ?? null,
  date: s.date,
  exercises: s.exercises,
  duration_seconds: s.durationSeconds ?? null,
  is_deload: s.isDeload ?? false,
  checkin: s.checkin ?? null,
});

async function applyPlan({ add, change }) {
  const { data: { user } } = await supabase.auth.getUser();
  await inBatches(add.map(s => ({ user_id: user.id, ...toRow(s) })), rows => supabase.from('sessions').insert(rows));
  for (const { id, session } of change) {
    const { error } = await supabase.from('sessions').update(toRow(session)).eq('id', id);
    if (error) throw error;
  }
}

const remove = (table, ids) => inBatches(ids, part => supabase.from(table).delete().in('id', part));

export async function exportAllData() {
  return {
    version: 2,
    exportedAt: new Date().toISOString(),
    sessions: await getAllSessions(),
    routines: await getAllRoutines(),
    settings: await getSettings(),
  };
}

/** Añade los entrenos que falten. Devuelve cuántos. */
export async function addMissingSessions(sessions) {
  const plan = planSessions(await readSessions(), sessions, 'missing');
  await applyPlan(plan);
  return plan.add.length;
}

export async function importAllData(data) {
  const { merge, sessions, routines, settings } = readBackup(data);
  const plan = planSessions(await readSessions(), sessions, merge ? 'dates' : 'all');
  const oldRoutines = await getAllRoutines();

  await applyPlan(plan);
  if (merge) {
    for (const r of routines) {
      const id = await saveRoutine({ id: oldRoutines.find(o => o.name === r.name)?.id, name: r.name, days: r.days });
      if (r.isActive) await setActiveRoutine(id);
    }
  } else {
    await saveSettings(settings);
    if (routines.length) {
      const { data: { user } } = await supabase.auth.getUser();
      const { error } = await supabase.from('routines')
        .insert(routines.map(r => ({ user_id: user.id, name: r.name, days: r.days, is_active: !!r.isActive })));
      if (error) throw error;
      await remove('routines', oldRoutines.map(r => r.id));
    }
  }
  await remove('sessions', plan.remove);
  if (!merge) dropLocalSessions();
  return { sessions: sessions.length, routines: routines.length };
}
