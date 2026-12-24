import { describe, expect, it } from 'vitest';
import { digest, parseSets, weeklySections } from '../../src/domain/coach';

describe('un mensaje del entrenador, en corto', () => {
  it('comentario de un entreno: la primera frase y el primer consejo, sin las series', () => {
    const body = '**También bien:** +2 reps en remo.\n\n### Press\n60×8 @9 · 60×7 @10\nLa última fue al límite.\n\n### Curl\nOtra cosa.\n\nBase: consenso';
    expect(digest({ kind: 'session', body })).toEqual({ lead: 'También bien: +2 reps en remo.', point: { title: 'Press', text: 'La última fue al límite.' } });
  });
  it('informe semanal: los apartados en negrita también cuentan', () => {
    const body = 'Semáforo: verde · vas bien\n**Cómo fue.** has entrenado 4 días.\n**Progresa**\n- Press';
    expect(digest({ kind: 'weekly', body })).toEqual({ lead: null, point: { title: 'Cómo fue', text: 'Has entrenado 4 días.' } });
  });
  it('solo texto, solo una lista o nada', () => {
    expect(digest({ kind: 'info', body: 'Hola.\nMás.' })).toEqual({ lead: 'Hola.', point: null });
    expect(digest({ kind: 'info', body: '- **Sube** el descanso' })).toEqual({ lead: 'Sube el descanso', point: null });
    expect(digest({ kind: 'info', body: null })).toEqual({ lead: null, point: null });
    expect(digest({ kind: 'session', body: '### Press\n60×8 @9 · 60×7 @10' })).toEqual({ lead: null, point: null });
  });
  it('las series solo son series si lo son todas', () => {
    expect(parseSets('60×8 @9 · 8 @10')).toHaveLength(2);
    expect(parseSets('60×8 y ya')).toBeNull();
  });
  it('los apartados del informe', () => {
    expect(weeklySections('**Uno.** texto\n**Dos**')).toBe('### Uno\nTexto\n### Dos');
  });
});
