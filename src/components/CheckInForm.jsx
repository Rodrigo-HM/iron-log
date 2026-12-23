import { CHECKIN_QUESTIONS } from '../domain/checkin';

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
