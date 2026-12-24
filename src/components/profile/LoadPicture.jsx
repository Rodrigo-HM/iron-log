import { PLATES } from '../../domain/plates';

const COLOR = Object.fromEntries(PLATES.map(p => [p.kg, p.color]));
// Ancho y alto con que se dibuja cada disco.
const SIZE = { 25: [10, 44], 20: [9, 44], 15: [8, 44], 10: [7, 44], 5: [6, 27], 2.5: [5, 21], 2: [5, 19], 1.5: [4, 17], 1.25: [4, 16], 1: [4, 15], 0.5: [3, 13] };
const W = 128, MID = 24, GAP = 1.5, METAL = '#6e6e6e';

const Metal = ({ x, w, h }) => <rect x={x} y={MID - h / 2} width={w} height={h} rx="2" fill={METAL} />;

function Plate({ kg, x, w, missing }) {
  const h = SIZE[kg][1];
  return missing
    ? <rect x={x + 0.75} y={MID - h / 2 + 0.75} width={Math.max(1, w - 1.5)} height={h - 1.5} rx="2" fill="var(--bg)" stroke={COLOR[kg]} strokeWidth="1.500" strokeDasharray="3 2.500" />
    : <rect x={x} y={MID - h / 2} width={w} height={h} rx="2.200" fill={COLOR[kg]} />;
}

/** Discos en fila desde `x` hacia un lado (`dir` 1 o -1); si no caben en `room`, se estrechan. */
function Side({ have, missing, x, dir = 1, room, scale = 1 }) {
  const list = [...have.map(kg => ({ kg })), ...missing.map(kg => ({ kg, missing: true }))];
  const full = list.reduce((t, p) => t + SIZE[p.kg][0] * scale + GAP, 0);
  const k = Math.min(1, room / full);
  let at = x;
  return list.map((p, i) => {
    const w = SIZE[p.kg][0] * scale * k, left = dir > 0 ? at : at - w;
    at += dir * (w + GAP * k);
    return <Plate key={i} {...p} x={left} w={w} />;
  });
}

function Stack({ share }) {
  const n = 8;
  return (
    <>
      <Metal x={48} w={3} h={46} /><Metal x={77} w={3} h={46} />
      {Array.from({ length: n }, (_, i) => {
        const y = 41 - i * 5.4, fill = Math.max(0, Math.min(1, share * n - i));
        return (
          <g key={i}>
            <rect x="40" y={y} width="48" height="4.400" rx="1.200" fill="#3d3d3d" />
            {fill > 0 && <rect x="40" y={y} width={48 * fill} height="4.400" rx="1.200" fill="var(--accent)" />}
          </g>
        );
      })}
    </>
  );
}

/** Dibujo de una marca (domain/plates.js): discos puestos y, en hueco, los que faltan. */
export function LoadPicture({ picture: { kind, have, missing }, share, width = W }) {
  let body;
  if (kind === 'stack') body = <Stack share={share} />;
  else if (kind === 'belt') {
    const full = [...have, ...missing].reduce((t, kg) => t + SIZE[kg][0] * 1.3 + GAP, 0), x = MID + 40 - Math.min(full, 100) / 2;
    body = <><Metal x={x - 13} w={Math.min(full, 100) + 26} h={5} /><Side have={have} missing={missing} x={x} room={100} scale={1.3} /></>;
  } else {
    const short = kind === 'dumbbell';
    body = (
      <>
        {short ? <Metal x={22} w={84} h={7} /> : <><Metal x={1} w={126} h={4} /><Metal x={4} w={42} h={7} /><Metal x={82} w={42} h={7} /></>}
        <Metal x={short ? 43 : 46} w={3} h={13} /><Metal x={short ? 82 : 79} w={3} h={13} />
        <Side have={have} missing={missing} x={short ? 41.5 : 44.5} dir={-1} room={41} />
        <Side have={have} missing={missing} x={short ? 86.5 : 83.5} room={41} />
      </>
    );
  }
  return <svg className="load" aria-hidden="true" width={width} height={(width * 48) / W} viewBox={`0 0 ${W} 48`}>{body}</svg>;
}
