import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { Toast, useToast } from '../../src/components/Toast';

afterEach(() => vi.useRealTimers());

let show;
function Page() {
  const { toast, showToast, hideToast } = useToast();
  show = showToast;
  return <Toast {...toast} onHide={hideToast} />;
}
const visible = () => document.querySelector('.toast').classList.contains('show');
const wait = (ms) => act(() => { vi.advanceTimersByTime(ms); });

describe('avisos cortos', () => {
  it('con «Deshacer» da más tiempo; al pulsarlo se va', () => {
    vi.useFakeTimers();
    render(<Page />);
    const undo = vi.fn();
    act(() => show('Serie 3 quitada', { label: 'Deshacer', onClick: undo }));
    wait(4000);
    expect(visible()).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Deshacer' }));
    expect(undo).toHaveBeenCalledTimes(1);
    expect(visible()).toBe(false);
    act(() => show('Guardado'));
    expect(screen.queryByRole('button')).toBeNull();
    wait(2600);
    expect(visible()).toBe(false);
  });

  it('otro aviso mientras tanto empieza su propio tiempo', () => {
    vi.useFakeTimers();
    render(<Page />);
    act(() => show('Uno', { label: 'Deshacer', onClick: () => {} }));
    wait(5000);
    act(() => show('Dos', { label: 'Deshacer', onClick: () => {} }));
    wait(3000);
    expect(visible()).toBe(true);
  });
});
