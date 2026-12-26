/** Cuánto va del entreno: una raya por serie, juntas las de cada ejercicio. */
export function SetStrip({ exercises }) {
  const sum = (key) => exercises.reduce((n, e) => n + e[key], 0);
  const [done, total] = [sum('done'), sum('total')];
  return (
    <div className="set-strip" role="progressbar" aria-label="Series hechas" aria-valuemin={0} aria-valuemax={total} aria-valuenow={done} aria-valuetext={`${done} de ${total} series`}>
      {exercises.map((e, i) => (
        <span key={i} style={{ flexGrow: e.total }}>
          {Array.from({ length: e.total }, (_, k) => <i key={k} className={k < e.done ? 'on' : ''} />)}
        </span>
      ))}
    </div>
  );
}
