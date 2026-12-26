import { checkinProgress, checkinQuestions } from '../domain/checkin';

export const diaryTitle = (coach) => (coach ? 'Diario para el entrenador' : 'Diario del entreno');

/** `coach`: la cuenta tiene entrenador y lo lee él. */
export function CheckInForm({ values, onChange, mainExercise, showHunger = true, coach = true }) {
  const set = (k, v) => onChange({ ...values, [k]: values?.[k] === v ? '' : v });
  const { done, total } = checkinProgress(values, showHunger);
  return (
    <div className="checkin">
      <div className="checkin-head">
        <div><b>{diaryTitle(coach)}</b><span>{done} de {total}</span></div>
        <div className="checkin-bar" role="img" aria-label={`${done} de ${total} contestadas`}><i style={{ transform: `scaleX(${done / total})` }} /></div>
      </div>
      <p className="checkin-hint">Contesta lo que quieras. Para quitar una respuesta, tócala otra vez.</p>
      {checkinQuestions(showHunger).map(q => (
        <div key={q.key} className="checkin-q">
          <div className="checkin-label">
            {q.label ?? `Última serie de ${mainExercise}: ¿cuántas reps te dejaste?`}
          </div>
          <div className="checkin-options">
            {q.options.map(([value, text]) => (
              <button
                key={value}
                type="button"
                aria-pressed={values?.[q.key] === value}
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
        <div className="checkin-label">¿Alguna molestia en una articulación?</div>
        <input
          className="checkin-text"
          value={values?.molestia ?? ''}
          onChange={e => onChange({ ...values, molestia: e.target.value })}
          placeholder="Dónde y con qué ejercicio"
        />
      </div>
      <div className="checkin-q">
        <div className="checkin-label">{coach ? '¿Algo más que contarle?' : '¿Algo más que apuntar?'}</div>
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
