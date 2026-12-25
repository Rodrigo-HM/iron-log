import { trainingYear } from '../../domain/profile';

export function YearGrid({ sessions, today, goal }) {
  const { months, total, streak } = trainingYear(sessions, today, goal);
  return (
    <section>
      <div className="year-top">
        <span><b>{total}</b> <span>{total === 1 ? 'entreno' : 'entrenos'} en 12 meses</span></span>
        <span><b>{streak}</b> <span>{streak === 1 ? 'semana seguida' : 'semanas seguidas'}</span></span>
      </div>
      <div className="year" role="img" aria-label="Entrenos de cada semana en los últimos 12 meses">
        {months.map((m, i) => (
          <div key={m.month} className="year-month" style={{ '--i': i }}>
            <span>{m.label}</span>
            {m.weeks.map(w => <i key={w.monday} className={`year-week l${w.level} ${w.future ? 'future' : ''}`} />)}
          </div>
        ))}
      </div>
      <div className="year-key">
        <span>Cada cuadro es una semana</span>
        <span>0 {[0, 1, 2, 3, 4].map(l => <i key={l} className={`year-week l${l}`} />)} {goal} o más</span>
      </div>
    </section>
  );
}
