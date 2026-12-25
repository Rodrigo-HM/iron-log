/** Los días de la rutina, para elegir cuál se ve. */
export function DayChips({ days, selected, onSelect, children }) {
  return (
    <div className="day-chips">
      {days.map((d, i) => (
        <button key={i} style={{ '--i': i }} className={i === selected ? 'on' : ''} aria-pressed={i === selected} onClick={() => onSelect(i)}>{d.name || `Día ${i + 1}`}</button>
      ))}
      {children}
    </div>
  );
}
