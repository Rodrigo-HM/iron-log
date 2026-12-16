// Diario después de entrenar: las mismas preguntas que el entrenador hace en
// el chat (skill "check-in" del repo entrenador). Los valores son los que
// acepta scripts/diario.py, así el entrenador los lee tal cual.

export const CHECKIN_QUESTIONS = [
  { key: 'dureza', label: '¿Cómo fue la sesión?', options: [['facil', 'Fácil'], ['normal', 'Normal'], ['dura', 'Dura']] },
  { key: 'rir_ultima', label: null, options: [['0', '0 (fallo)'], ['1', '1'], ['2', '2'], ['3+', '3 o más']] },
  { key: 'bombeo', label: 'Bombeo en los músculos de hoy', options: [['poco', 'Poco'], ['bien', 'Bien'], ['mucho', 'Mucho']] },
  { key: 'agujetas_llegada', label: '¿Llegabas con agujetas de la última vez?', options: [['no', 'No'], ['algo', 'Algo'], ['si', 'Sí']] },
  { key: 'sueno', label: '¿Cómo dormiste anoche?', options: [['mal', 'Mal'], ['normal', 'Normal'], ['bien', 'Bien']] },
  { key: 'energia', label: 'Energía en el entreno', options: [['baja', 'Baja'], ['normal', 'Normal'], ['alta', 'Alta']] },
  { key: 'hambre', label: 'Hambre de la dieta', options: [['no', 'No'], ['algo', 'Algo'], ['mucha', 'Mucha']] },
];

/** Ejercicio principal del día: el marcado como principal o el primer compuesto. */
export function mainExerciseName(dayExercises = []) {
  const marked = dayExercises.find(e => e.main);
  if (marked) return marked.name;
  const compound = dayExercises.find(e => e.type === 'basic' || e.type === 'compound');
  return (compound ?? dayExercises[0])?.name ?? 'el ejercicio principal';
}

/** Quita lo vacío; devuelve null si no se contestó nada. */
export function cleanCheckin(values) {
  const out = {};
  for (const [k, v] of Object.entries(values ?? {})) {
    const s = typeof v === 'string' ? v.trim() : v;
    if (s) out[k] = s;
  }
  return Object.keys(out).length ? out : null;
}

export function CheckInForm({ values, onChange, mainExercise, showHunger = true }) {
  const set = (k, v) => onChange({ ...values, [k]: values?.[k] === v ? '' : v });
  return (
    <div className="checkin">
      <div className="checkin-title">Diario para el entrenador</div>
      <div className="checkin-hint">Opcional. Toca para elegir; vuelve a tocar para quitar.</div>
      {CHECKIN_QUESTIONS.filter(q => showHunger || q.key !== 'hambre').map(q => (
        <div key={q.key} className="checkin-q">
          <div className="checkin-label">
            {q.label ?? `Última serie de ${mainExercise}: ¿cuántas reps te dejaste?`}
          </div>
          <div className="checkin-options">
            {q.options.map(([value, text]) => (
              <button
                key={value}
                type="button"
                className={`checkin-chip ${values?.[q.key] === value ? 'on' : ''}`}
                onClick={() => set(q.key, value)}
              >
                {text}
              </button>
            ))}
          </div>
        </div>
      ))}
      <div className="checkin-q">
        <div className="checkin-label">¿Alguna molestia en una articulación? (dónde y con qué ejercicio)</div>
        <input
          className="checkin-text"
          value={values?.molestia ?? ''}
          onChange={e => onChange({ ...values, molestia: e.target.value })}
          placeholder="Nada"
        />
      </div>
      <div className="checkin-q">
        <div className="checkin-label">Nota (lo que quieras contarle)</div>
        <textarea
          className="checkin-text"
          rows={2}
          value={values?.nota ?? ''}
          onChange={e => onChange({ ...values, nota: e.target.value })}
        />
      </div>
    </div>
  );
}
