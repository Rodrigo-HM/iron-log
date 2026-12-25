/** Un cambio de hoy, al terminar: ¿solo hoy o también en la rutina? */
export function KeepChange({ change: { def, insteadOf }, always, onChange }) {
  const option = (on, text) => (
    <button className={always === on ? 'on' : ''} aria-pressed={always === on} onClick={() => onChange(on)}>{text}</button>
  );
  return (
    <div className="keep-change">
      <div className="keep-change-text">
        {insteadOf
          ? <>Hoy has hecho <b>{def.name}</b> en vez de <b>{insteadOf}</b>. ¿Lo dejas así?</>
          : <>Hoy has añadido <b>{def.name}</b>. ¿Lo dejas en la rutina?</>}
      </div>
      <div className="keep-change-options">{option(false, 'Solo hoy')}{option(true, 'Siempre')}</div>
    </div>
  );
}
