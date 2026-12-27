import { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { isOn } from '../../adapters/preferences';
import {
  addForgotten, copyLastSet, deleteInfo, draftOf, fixedSession, isChanged, nextChanges, otherWithKg,
  removeExercise, removeSetAt, renameExercise, setChanged, setKgEverywhere,
} from '../../domain/correct';
import { EFFORT_LEVELS, effortLabel } from '../../domain/effort';
import { kgMover } from '../../domain/machine';
import { setField, setNote } from '../../domain/session';
import { alternatives } from '../../domain/swap';
import { fmtKg } from '../../domain/target';
import { setLabel } from '../../domain/watchSteps';
import { dayOf, getExerciseHistory } from '../../domain/workouts';
import { useBack } from '../../hooks/useBack';
import { ask } from '../ask';
import { ConfirmModal } from '../ConfirmModal';
import { FullPage } from '../FullPage';
import { OptionsSheet } from '../OptionsSheet';
import { ExercisePicker } from '../routine/ExercisePicker';
import { NoteField } from '../session/Notes';
import { SetRow } from '../session/SetRow';
import { shortDate } from './dates';

const effortOf = (set) => EFFORT_LEVELS.find(l => l.value === set.effort)?.label ?? effortLabel(set.effort);
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** Un entreno ya guardado, para corregirlo o borrarlo, o uno que no se apuntó (`isNew`). `onDelete` devuelve si lo ha podido borrar. */
export function CorrectSession({ session, name, isNew, sessions: now, routine, phase, today, onSave, onDelete, onClose }) {
  const [sessions] = useState(now); // los de al abrirlo: si se vuelven a leer de la nube, `session` ya no sería el mismo
  const [draft, setDraft] = useState(() => draftOf(session));
  const [open, setOpen] = useState(null); // la serie abierta: { ex, set, kg }, con el peso que tenía
  const [sheet, setSheet] = useState(null); // { type: 'more' | 'rename' | 'add' | 'delete', ex }
  const [noting, setNoting] = useState(null); // ejercicio al que se le escribe una nota nueva
  const [deleting, setDeleting] = useState(false);
  const days = routine?.days ?? [];
  const day = dayOf(days, session.workoutId);
  const history = useMemo(() => sessions.filter(s => s !== session), [sessions, session]);

  const changed = isChanged(draft, session);
  const empty = !fixedSession(draft);
  const next = useMemo(
    () => (isOn('targets') ? nextChanges(draft, session, { sessions, day, phase, today }) : []),
    [draft, session, sessions, day, phase, today],
  );
  const inDraft = draft.exercises.map(e => e.name);
  const orphans = next.filter(c => !draft.exercises.some(e => e.name === c.name || e.insteadOf === c.name));

  const leave = async () => {
    if (!changed || await ask({ title: '¿Salir sin guardar?', text: `Se pierde lo que has ${isNew ? 'apuntado' : 'corregido'} en este entreno.`, yes: 'Salir', no: isNew ? 'Seguir' : 'Seguir editando' })) onClose();
  };
  useBack(true, leave);
  const edit = (d) => { setDraft(d); setOpen(null); setSheet(null); setNoting(null); };
  const openSet = (ex, set, d = draft) => setOpen({ ex, set, kg: d.exercises[ex].sets[set].kg });
  // Al apuntar uno entero, cada ✓ abre la siguiente serie sin rellenar.
  const nextBlank = (i, si) => {
    const spots = draft.exercises.flatMap((ex, a) => ex.sets.map((s, b) => ({ a, b, s }))).filter(x => x.a > i || (x.a === i && x.b > si));
    const to = isNew && spots.find(({ s }) => s.kg === '' || s.reps === '');
    if (to) openSet(to.a, to.b); else setOpen(null);
  };
  const addSet = (i) => { const d = copyLastSet(draft, i); edit(d); openSet(i, d.exercises[i].sets.length - 1, d); };
  const addExercise = (picked) => { const d = addForgotten(draft, picked, { day, days }); edit(d); openSet(d.exercises.length - 1, 0, d); };
  const removeSet = (i, si) => edit(draft.exercises[i].sets.length > 1 ? removeSetAt(draft, i, si) : removeExercise(draft, i));
  const remove = async () => {
    setDeleting(true);
    if (!await onDelete(session)) { setDeleting(false); setSheet(null); }
  };

  const nextLine = (c, withName) => (
    <p key={c.name} className="fix-next">
      {withName ? `${c.name}, la próxima vez: ` : 'La próxima vez: '}<b>{c.after ?? 'sin objetivo, eliges tú el peso'}</b>
      {c.before && <><br />{isNew ? 'Sin este entreno' : 'Antes de corregir'}: {c.before}</>}
    </p>
  );

  const openedSet = (ex, i, set, si) => {
    const def = ex.def ?? day?.exercises.find(e => e.name === ex.name) ?? ex;
    const past = getExerciseHistory(history, ex.name).filter(h => h.date <= session.date);
    const others = parseFloat(set.kg) >= 0 && set.kg !== open.kg && open.kg !== '' ? otherWithKg(draft, i, si, open.kg) : 0;
    return (
      <div key={si} className="fix-open">
        <SetRow
          set={set} si={si} label={setLabel(ex.sets, si)} started isActive showEffort effortOptional
          prev={past[0]?.sets[si]} moveKg={kgMover(def, past)}
          onUpdate={(k, field, value) => setDraft(d => setField(d, i, k, field, value))}
          onDone={() => nextBlank(i, si)}
        />
        {others > 0 && (
          <button className="fix-same" onClick={() => edit(setKgEverywhere(draft, i, open.kg, set.kg))}>
            Poner {fmtKg(parseFloat(set.kg))} kg también en {others === 1 ? 'la otra' : `las otras ${others}`}
          </button>
        )}
        <button className="fix-remove" onClick={() => removeSet(i, si)}>Quitar esta serie</button>
      </div>
    );
  };

  const card = (ex, i) => (
    <section key={i} className="fix-card" aria-label={ex.name}>
      <header>
        <h2>{ex.name}{ex.insteadOf && <small>En vez de {ex.insteadOf}</small>}</h2>
        <button aria-label={`Más opciones de ${ex.name}`} onClick={() => setSheet({ type: 'more', ex: i })}>⋯</button>
      </header>
      {ex.sets.map((set, si) => (open?.ex === i && open.set === si ? openedSet(ex, i, set, si) : (
        <button key={si} className={`fix-set ${setChanged(draft, session, i, si) ? 'changed' : ''}`} onClick={() => openSet(i, si)}>
          <span>{setLabel(ex.sets, si)}</span>
          <b>{set.kg !== '' && set.reps !== '' ? `${fmtKg(parseFloat(set.kg))} kg × ${set.reps}` : isNew ? 'Sin rellenar' : 'Sin rellenar: no se guardará'}</b>
          <small>{effortOf(set)}</small>
        </button>
      )))}
      {(ex.note || noting === i) && <NoteField value={ex.note ?? ''} startOpen onChange={text => setDraft(d => setNote(d, i, text))} />}
      {next.filter(c => c.name === ex.name || c.name === ex.insteadOf).map(c => nextLine(c, c.name !== ex.name))}
    </section>
  );

  const picked = sheet?.ex === undefined ? null : draft.exercises[sheet.ex];
  const info = sheet?.type === 'delete' && deleteInfo(session, sessions, days);

  return createPortal(
    <>
      <FullPage
        title={`${isNew ? 'Apuntar' : 'Corregir'} · ${name}, ${shortDate(session.date)}`} onBack={leave}
        footer={(
          <>
            {empty && !isNew && <p className="full-note">No queda ninguna serie. Si no lo hiciste, borra el entreno.</p>}
            <button className="sheet-done" aria-disabled={!changed || empty} onClick={() => { if (changed && !empty) onSave(fixedSession(draft)); }}>{isNew ? 'Guardar entreno' : 'Guardar cambios'}</button>
          </>
        )}
      >
        {draft.exercises.map(card)}
        {orphans.map(c => nextLine(c, true))}
        <button className="fix-add" onClick={() => setSheet({ type: 'add' })}>+ Añadir un ejercicio que falta</button>
        {!isNew && <button className="full-link danger" onClick={() => setSheet({ type: 'delete' })}>Borrar este entreno</button>}
      </FullPage>

      {sheet?.type === 'more' && (
        <OptionsSheet
          title={picked.name} onClose={() => setSheet(null)}
          options={[
            { title: 'Era otro ejercicio', text: 'Las series se quedan; solo cambia el nombre', onClick: () => setSheet({ type: 'rename', ex: sheet.ex }) },
            { title: 'Añadir una serie', text: 'Se te olvidó apuntarla', onClick: () => addSet(sheet.ex) },
            !picked.note && { title: 'Escribir una nota', text: 'La leerá también tu entrenador', onClick: () => { setSheet(null); setNoting(sheet.ex); } },
            {
              title: 'Quitarlo de este entreno', danger: true, onClick: () => edit(removeExercise(draft, sheet.ex)),
              text: `Se ${picked.sets.length === 1 ? 'borra su serie' : `borran sus ${picked.sets.length} series`}. Tu rutina no cambia`,
            },
          ]}
        />
      )}
      {sheet?.type === 'rename' && (() => {
        const { done, similar } = alternatives(picked, { sessions, exclude: inDraft });
        return (
          <ExercisePicker
            title={`No era ${picked.name}, era…`} exclude={inDraft}
            suggested={[{ label: 'Ya los has hecho', items: done }, { label: 'Parecidos', items: similar }]}
            onSelect={x => edit(renameExercise(draft, sheet.ex, x, { day, days }))} onCancel={() => setSheet(null)}
          />
        );
      })()}
      {sheet?.type === 'add' && <ExercisePicker title="Añadir un ejercicio" exclude={inDraft} onSelect={addExercise} onCancel={() => setSheet(null)} />}
      {info && (
        <ConfirmModal
          title={`¿Borrar ${name}, ${shortDate(session.date)}?`}
          message={[
            `Se ${info.sets === 1 ? 'borra' : 'borran'} ${plural(info.sets, 'serie')}${info.diary ? ' y el diario de ese día' : ''}.`,
            info.previous && `Tus próximos pesos saldrán de la vez anterior, el ${shortDate(info.previous)}.`,
            info.next && `Volverá a tocarte ${info.next}.`,
            'No se puede deshacer.',
          ].filter(Boolean).join(' ')}
          busy={deleting} onConfirm={remove} onCancel={() => setSheet(null)}
        />
      )}
    </>,
    document.body,
  );
}
