import { useEffect, useId, useState } from 'react';
import { discText, workoutStatus } from '../domain/disc';
import { getRest, onFinish } from '../adapters/restTimer';
import { endSavedRest, loadActiveSession } from '../adapters/storage';
import { useHold } from '../hooks/useHold';
import { DayList } from './DayList';
import { fmtTime } from './session/time';

const readStatus = () => workoutStatus(loadActiveSession(), getRest()?.endAt ?? null, Date.now());

/** Un disco de gimnasio con el entreno que toca grabado. */
function Plate({ name, dayIndex }) {
  const id = useId();
  const { top, bottom, size } = discText(name, dayIndex);
  // Las letras de los dos arcos quedan centradas entre el agujero y el borde.
  const mid = 21.75, half = size * 0.35;
  const arc = (r, sweep) => `M${32 - r} 32 A${r} ${r} 0 0 ${sweep} ${32 + r} 32`;
  return (
    <svg viewBox="0 0 64 64">
      <circle className="disc-plate" cx="32" cy="32" r="32" />
      <circle className="disc-hole" cx="32" cy="32" r="13" />
      <circle className="disc-hub" cx="32" cy="32" r="5" />
      <path id={`${id}t`} d={arc(mid - half, 1)} fill="none" />
      <path id={`${id}b`} d={arc(mid + half, 0)} fill="none" />
      <text className="disc-name" fontSize={size}><textPath href={`#${id}t`} startOffset="50%">{top}</textPath></text>
      <text className="disc-name low" fontSize={size}><textPath href={`#${id}b`} startOffset="50%">{bottom}</textPath></text>
    </svg>
  );
}

/** El disco con el nombre de la app: al entrar y mientras carga. */
export const BrandDisc = () => <span className="disc-spin" aria-hidden="true"><Plate name="IRON LOG" /></span>;

/** El mismo disco con el entreno en marcha: el borde se vacía con el descanso. */
function Rim({ full, children, big }) {
  return (
    <svg viewBox="0 0 64 64">
      <circle className="disc-track" cx="32" cy="32" r="28.5" />
      {full > 0 && (
        <circle className="disc-rim" cx="32" cy="32" r="28.5" pathLength="100" strokeDasharray={full < 1 ? `${full * 100} 200` : undefined} transform="rotate(-90 32 32)" />
      )}
      <text className={big ? 'disc-set' : 'disc-time'} x="32" y={big ? 41.5 : 37.5}>{children}</text>
    </svg>
  );
}

/**
 * Botón del centro de la barra: abre el entreno que toca o vuelve al que está en curso.
 * Mantenerlo pulsado saca los demás días para abrir otro; con uno en curso, no.
 */
export function WorkoutDisc({ days, dayIndex, sessions, trainedToday, onClick, onPick }) {
  const [status, setStatus] = useState(readStatus);
  const [picking, setPicking] = useState(false);
  const close = () => setPicking(false);
  const press = useHold(picking ? close : onClick, !status && !picking && days.length ? () => setPicking(true) : null);
  const day = days[dayIndex];

  useEffect(() => {
    const tick = () => setStatus(prev => {
      const next = readStatus();
      return JSON.stringify(prev) === JSON.stringify(next) ? prev : next;
    });
    const interval = setInterval(tick, 250);
    const off = onFinish(() => { endSavedRest(); tick(); });
    return () => { clearInterval(interval); off(); };
  }, []);

  const resting = status?.left > 0;
  const off = !status && trainedToday;
  const label = resting ? 'Descanso' : status ? (status.set ? 'Te toca' : 'Terminar') : off ? 'Siguiente' : 'Entrenar';
  return (
    <>
      {picking && <DayList days={days} nextDayIndex={dayIndex} sessions={sessions} onPick={onPick} onClose={close} />}
      <button className={`tab tab-disc ${off ? 'off' : ''} ${picking ? 'picking' : ''}`} {...press} aria-label={status ? 'Volver al entreno' : `Entrenar: ${day?.name ?? 'elige una rutina'}`}>
        <span className="disc" aria-hidden="true">
          {!status && <Plate name={day?.name} dayIndex={dayIndex} />}
          {resting && <Rim full={status.left / status.total}>{fmtTime(status.left)}</Rim>}
          {status && !resting && <Rim full={1} big>{status.set ? `${status.set}/${status.of}` : '✓'}</Rim>}
        </span>
        <span className="disc-label">{label}</span>
      </button>
    </>
  );
}
