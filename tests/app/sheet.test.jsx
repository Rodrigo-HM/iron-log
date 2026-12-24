import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { Sheet } from '../../src/components/Sheet';
import { ExercisePicker } from '../../src/components/routine/ExercisePicker';

const drag = (node, dy, ms = 400) => {
  const at = (type, y, timeStamp) => {
    const e = new MouseEvent(type, { bubbles: true, cancelable: true, clientY: y });
    Object.defineProperty(e, 'timeStamp', { value: timeStamp });
    Object.defineProperty(e, 'pointerId', { value: 1 });
    fireEvent(node, e);
  };
  at('pointerdown', 100, 1000);
  at('pointermove', 100 + dy / 2, 1000 + ms / 2);
  at('pointermove', 100 + dy, 1000 + ms);
  at('pointerup', 100 + dy, 1000 + ms);
};

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

describe('paneles que suben desde abajo', () => {
  const show = () => {
    const onClose = vi.fn(), onDone = vi.fn();
    const view = render(<Sheet title="Color" onClose={onClose} onDone={onDone}>contenido</Sheet>);
    return { onClose, onDone, view, panel: screen.getByRole('dialog'), head: screen.getByText('Color').parentElement };
  };

  it('arrastrar la rayita (o el título) hacia abajo lo cierra, sin guardar', () => {
    const { onClose, onDone, head, panel } = show();
    drag(head, 200);
    expect(panel.style.transform).toBe('translateY(100%)');
    vi.runAllTimers();
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onDone).not.toHaveBeenCalled();
  });
  it('si lo arrastras poco, vuelve a su sitio', () => {
    const { onClose, head, panel } = show();
    drag(head, 40);
    vi.runAllTimers();
    expect(onClose).not.toHaveBeenCalled();
    expect(panel.style.transform).toBe('');
  });
  it('un gesto corto pero rápido también lo cierra', () => {
    const { onClose, head } = show();
    drag(head, 60, 60);
    vi.runAllTimers();
    expect(onClose).toHaveBeenCalledTimes(1);
  });
  it('hacia arriba no se mueve', () => {
    const { onClose, head, panel } = show();
    drag(head, -200);
    vi.runAllTimers();
    expect(onClose).not.toHaveBeenCalled();
    expect(panel.style.transform).toBe('');
  });
  it('mientras está abierto, la página de detrás no se mueve', () => {
    const { view } = show();
    expect([document.documentElement.style.overflow, document.body.style.overflow]).toEqual(['hidden', 'hidden']);
    view.unmount();
    expect([document.documentElement.style.overflow, document.body.style.overflow]).toEqual(['', '']);
  });
  it('un panel encima de otro: el fondo sigue quieto hasta cerrar los dos', () => {
    const Two = ({ top }) => <Sheet title="Abajo" onClose={() => {}}>{top && <Sheet title="Encima" onClose={() => {}} />}</Sheet>;
    const lock = () => document.documentElement.style.overflow;
    const view = render(<Two />);
    view.rerender(<Two top />);
    view.rerender(<Two />);
    expect(lock()).toBe('hidden');
    view.rerender(<Two top />);
    view.unmount();
    expect(lock()).toBe('');
  });
  it('el de elegir ejercicio de la rutina se cierra igual', () => {
    const onCancel = vi.fn();
    const { container } = render(<ExercisePicker onSelect={() => {}} onCancel={onCancel} />);
    drag(container.querySelector('.sheet-head'), 200);
    vi.runAllTimers();
    expect(onCancel).toHaveBeenCalledTimes(1);
  });
});
