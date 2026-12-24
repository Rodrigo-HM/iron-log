import { describe, expect, it } from 'vitest';
import { chatBrief, chatProposal, chatState, nextCheck, timeline } from '../../src/domain/chat';

const NOW = Date.parse('2026-01-10T12:00:00Z');
const ago = (minutes) => new Date(NOW - minutes * 60000).toISOString();
const row = (over) => ({ id: 1, question: '¿Qué hago hoy?', answer: null, note: null, status: 'waiting', created_at: ago(0), asked_at: ago(0), read_at: null, ...over });
const answered = (over) => row({ status: 'answered', answer: 'Descansa.', ...over });
const msg = (id, created_at, over) => ({ id, kind: 'session', created_at, status: null, proposal_ref: null, ...over });

describe('cómo va una pregunta', () => {
  it('esperando está pensando, y a los 4 minutos es que algo ha fallado', () => {
    expect(chatState(row(), NOW)).toBe('thinking');
    expect(chatState(row({ asked_at: ago(3.9) }), NOW)).toBe('thinking');
    expect(chatState(row({ asked_at: ago(4.1) }), NOW)).toBe('late');
  });
  it('reintentar cuenta desde el reintento, no desde la pregunta', () => {
    expect(chatState(row({ created_at: ago(60), asked_at: ago(1) }), NOW)).toBe('thinking');
  });
  it('contestada o fallida se queda así', () => {
    expect(chatState(answered({ asked_at: ago(60) }), NOW)).toBe('answered');
    expect(chatState(row({ status: 'failed' }), NOW)).toBe('failed');
  });
});

describe('cada cuánto se mira si ha contestado', () => {
  it('a menudo mientras piensa, menos si tarda, y deja de mirar', () => {
    expect(nextCheck([row()], NOW)).toBe(3000);
    expect(nextCheck([row({ asked_at: ago(6) })], NOW)).toBe(20000);
    expect(nextCheck([row({ asked_at: ago(16) })], NOW)).toBeNull();
    expect(nextCheck([answered()], NOW)).toBeNull();
    expect(nextCheck([], NOW)).toBeNull();
  });
  it('con varias manda la que más prisa tiene', () => {
    expect(nextCheck([row({ asked_at: ago(6) }), row({ id: 2 })], NOW)).toBe(3000);
  });
});

describe('lo que dice Inicio', () => {
  it('pensando, respuesta sin leer o nada', () => {
    expect(chatBrief([answered(), row({ id: 2 })], NOW)).toBe('thinking');
    expect(chatBrief([answered()], NOW)).toBe('new');
    expect(chatBrief([answered({ read_at: ago(0) })], NOW)).toBeNull();
    expect(chatBrief([row({ status: 'failed' })], NOW)).toBeNull();
    expect(chatBrief([], NOW)).toBeNull();
  });
});

describe('la conversación', () => {
  const kinds = (items) => items.map(i => i.day ? 'día' : i.msg ? `m${i.msg.id}` : `p${i.row.id}`);

  it('comentarios y preguntas juntos, lo último abajo', () => {
    const items = timeline([msg(8, ago(10)), msg(7, ago(5000))], [row({ id: 1, created_at: ago(60) }), row({ id: 2, created_at: ago(5) })]);
    expect(kinds(items)).toEqual(['m7', 'día', 'p1', 'm8', 'p2']);
  });
  it('el día sale una vez, delante de la primera pregunta de ese día', () => {
    const items = timeline([], [row({ id: 1, created_at: '2026-01-08T12:00:00Z' }), row({ id: 2, created_at: '2026-01-10T11:00:00Z' }), row({ id: 3, created_at: '2026-01-10T11:30:00Z' })]);
    expect(kinds(items)).toEqual(['día', 'p1', 'día', 'p2', 'p3']);
    expect(items.filter(i => i.day).map(i => i.day)).toEqual(['2026-01-08', '2026-01-10']);
  });
  it('la propuesta que sale de una pregunta va con ella, no suelta', () => {
    const p = msg(9, ago(4), { kind: 'proposal', proposal_ref: 'chat-2', status: 'pending' });
    const chat = [answered({ id: 2 })];
    expect(chatProposal(chat[0], [p])).toBe(p);
    expect(kinds(timeline([p], chat))).toEqual(['día', 'p2']);
    // Si la pregunta ya no está cargada, la propuesta no se pierde.
    expect(kinds(timeline([p], []))).toEqual(['m9']);
  });
});
