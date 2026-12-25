import { avatarOf } from '../../domain/club';

export function Avatar({ name, big }) {
  const { initial, color } = avatarOf(name);
  return <span className={`avatar ${big ? 'big' : ''}`} style={{ background: color }} aria-hidden="true">{initial}</span>;
}
