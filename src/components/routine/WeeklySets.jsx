import { weeklySets } from '../../domain/routine';

const FULL = 20; // series con las que se llena la barra

/** Series por semana de cada músculo. */
export function WeeklySets({ days }) {
  const list = weeklySets(days);
  if (!list.length) return null;
  return (
    <section className="home-card weekly-sets">
      <h2>Series por semana</h2>
      <ul>
        {list.map(({ muscle, sets }) => (
          <li key={muscle}>
            <span>{muscle}</span><b>{String(sets).replace('.', ',')}</b>
            <i style={{ width: `${Math.min(100, (sets / FULL) * 100)}%` }} />
          </li>
        ))}
      </ul>
      <p>En los músculos que solo ayudan, cada serie cuenta la mitad.</p>
    </section>
  );
}
