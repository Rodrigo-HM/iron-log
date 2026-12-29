import { useId } from 'react';
import { discText } from '../domain/disc';

/** Un disco de gimnasio con el entreno que toca grabado. */
export function Plate({ name, dayIndex }) {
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
