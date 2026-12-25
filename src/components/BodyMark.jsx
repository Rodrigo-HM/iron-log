// Un muñeco por piezas, de frente o de espaldas. Las coordenadas, sobre 40 × 64.
const limb = (x, y, w, h, r = Math.min(w, h) / 2) => [x, y, w, h, r];
const both = (x, y, w, h, r) => [limb(x, y, w, h, r), limb(40 - x - w, y, w, h, r)];
const FRONT = {
  Hombro: both(6.5, 13.5, 6, 6), Pecho: both(13.3, 13.5, 6.2, 7.5, 2.6), Abdomen: [limb(14.5, 22, 11, 9.5, 3)],
  Bíceps: both(5.6, 20.5, 5, 9), Cadera: [limb(13.6, 32.5, 12.8, 4.5, 2.2)], Cuádriceps: both(13, 38, 6.4, 13), Espinilla: both(13.8, 52, 4.8, 10),
};
const BACK = {
  Hombro: FRONT.Hombro, Espalda: both(13.3, 13.5, 6.2, 15.5, 3), Tríceps: FRONT.Bíceps,
  Glúteo: both(13.2, 30, 6.4, 7.5, 3), Femoral: both(13, 38.5, 6.4, 12.5), Gemelo: FRONT.Espinilla,
};
const BEHIND = ['Espalda', 'Tríceps', 'Glúteo', 'Femoral', 'Gemelo'];

/** Dónde está cada músculo: se marcan los de `muscles`; de espaldas si alguno solo se ve por detrás. */
export function BodyMark({ muscles }) {
  const parts = muscles.some(m => BEHIND.includes(m)) && !muscles.includes('Bíceps') ? BACK : FRONT;
  return (
    <svg className="body-mark" width="35" height="56" viewBox="0 0 40 64" aria-hidden="true">
      <circle cx="20" cy="6.5" r="4.8" />
      {both(4.6, 30.5, 4.4, 9).map((r, i) => <Piece key={i} at={r} />)}
      {Object.entries(parts).flatMap(([name, list]) => list.map((r, i) => <Piece key={name + i} at={r} on={muscles.includes(name)} />))}
    </svg>
  );
}
const Piece = ({ at: [x, y, w, h, r], on }) => <rect className={on ? 'on' : undefined} x={x} y={y} width={w} height={h} rx={r} />;
