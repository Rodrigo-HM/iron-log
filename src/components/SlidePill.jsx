/** El fondo del elegido en un selector de partes iguales: se desliza al cambiar. `at`: cuál (-1, ninguno) de `of`. */
export const SlidePill = ({ at, of }) => <i className="slide-pill" aria-hidden="true" hidden={at < 0} style={{ '--at': Math.max(0, at), '--of': of }} />;
