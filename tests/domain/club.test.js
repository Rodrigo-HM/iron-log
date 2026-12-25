import { describe, expect, it } from 'vitest';
import { avatarOf, clubName, groupFriends, sinceText } from '../../src/domain/club';

describe('perfil del Club', () => {
  it('el nombre se limpia y, si no vale, no se guarda', () => {
    expect(['Ana', '  Ana   María ', 'José Ñ.', 'x'.repeat(30)].map(clubName)).toEqual(['Ana', 'Ana María', 'José Ñ.', 'x'.repeat(30)]);
    expect(['', '   ', 'x'.repeat(31), null, undefined].map(clubName)).toEqual([null, null, null, null, null]);
  });

  it('los caracteres invisibles, que sirven para hacerse pasar por otro, se quitan', () => {
    expect(clubName('Ana\u202E\u200B')).toBe('Ana');
    expect(clubName('\u200B')).toBeNull();
    expect(clubName('Ana\nEva')).toBe('Ana Eva');
  });

  it('la inicial y su color salen del nombre, y siempre son los mismos', () => {
    expect(avatarOf('álex').initial).toBe('Á');
    expect(avatarOf('🏋️ Leo').initial).toBe('🏋');
    expect(avatarOf('Marta')).toEqual(avatarOf('Marta'));
    expect(new Set(['Ana', 'Eva', 'Leo', 'Marta', 'Dani', 'Lucía', 'Pau'].map(n => avatarOf(n).color)).size).toBeGreaterThan(2);
  });
});

describe('amigos', () => {
  const f = (name, state) => ({ id: name, name, state, since: '2027-01-15T10:00:00Z' });

  it('las peticiones que te hacen, tus amigos y lo que has pedido, por orden alfabético', () => {
    const { asks, friends, sent } = groupFriends([f('Óscar', 'friend'), f('Pau', 'sent'), f('ana', 'friend'), f('Leo', 'asks'), f('Zoe', 'friend')]);
    expect([asks, friends, sent].map(l => l.map(x => x.name))).toEqual([['Leo'], ['ana', 'Óscar', 'Zoe'], ['Pau']]);
  });

  it('desde cuándo, sin decir amigo ni amiga', () => {
    expect(sinceText(f('Ana', 'friend'))).toBe('Amistad desde enero de 2027');
  });
});
