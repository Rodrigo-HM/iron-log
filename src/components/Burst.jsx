const COLORS = ['var(--accent)', 'var(--second)', 'var(--text)'];
const PIECES = Array.from({ length: 22 }, (_, i) => {
  const angle = (i / 22) * 2 * Math.PI, far = 78 + ((i * 37) % 60); // siempre igual, sin parecer un círculo
  return { '--x': `${Math.round(Math.cos(angle) * far)}px`, '--y': `${Math.round(Math.sin(angle) * far)}px`, '--c': COLORS[i % 3] };
});

/** Discos que saltan una vez. Solo para un récord: si saliera siempre, dejaría de decir algo. */
export const Burst = () => <span className="burst" aria-hidden="true">{PIECES.map((style, i) => <i key={i} style={style} />)}</span>;
