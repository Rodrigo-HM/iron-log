import { useState } from 'react';

/** Resumen de las reglas (domain/target.js y live.js): si cambian, cambia aquí también. */
export function ProgressRules() {
  const [open, setOpen] = useState(false);
  return (
    <div
      className="setting-card"
      style={{ cursor: 'pointer', userSelect: 'none' }}
      onClick={() => setOpen(o => !o)}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ fontSize: 13, color: 'var(--text-dim)' }}>
          💪 3+ · 😐 2 · 😤 1 · 💀 0 reps en reserva
        </div>
        <span style={{ fontSize: 12, color: 'var(--text-faint)', marginLeft: 8 }}>
          {open ? '▲' : '▼'}
        </span>
      </div>

      {open && (
        <div style={{ fontSize: 12, lineHeight: 1.8, color: 'var(--text-dim)', marginTop: 14 }} onClick={e => e.stopPropagation()}>
          <div style={{ marginBottom: 8 }}><strong style={{ color: 'var(--accent)' }}>ESCALA DE ESFUERZO</strong></div>
          <div>💪 Fácil: 3 o más en reserva (@7) · 😐 Regular: 2 (@8) · 😤 Justo: 1 (@9) · 💀 Al límite: 0, no salía otra (@10)</div>
          <div style={{ fontSize: 11, marginTop: 2 }}>En todas las series, también en aislamientos.</div>

          <div style={{ margin: '14px 0 8px' }}><strong style={{ color: 'var(--text)' }}>OBJETIVO DEL DÍA</strong></div>
          <div>Peso de trabajo: el de más series. +1 rep cada vez: primero se igualan las series (9·8·8 → 9·9·8) y luego sube la primera.</div>
          <div>Tope en todas → sube un salto, si el esfuerzo fue el del programa: con objetivo @8-9 ninguna «Al límite»; con @9-10, solo la última.</div>
          <div>Tras subir: primero el mínimo en todas. Vuelve al peso anterior si la primera serie queda 2 por debajo del mínimo o no llegas en 4 sesiones (3 fuera de definición).</div>

          <div style={{ margin: '14px 0 8px' }}><strong style={{ color: 'var(--text)' }}>AVISOS EN DIRECTO</strong></div>
          <div>Sobre todo con 💀 o 💪, y nunca en la última serie. Con 😐 o 😤, solo si quedas muy por debajo del mínimo: baja el peso.</div>
          <div>💀 antes de la última → +30 s de descanso, y mismo peso con 1 rep menos. Baja el peso si hiciste el mínimo o menos, o si es la segunda 💀 sin llegar al tope (con un peso recién subido o un salto grande, solo si quedaste 2 o 3 por debajo).</div>
          <div>💪 → 2 o más por encima del tope: sube un salto; en el tope: apura más; en el rango: busca 1-2 reps más.</div>
          <div>Primera serie 2 reps peor que la última vez con el mismo peso → día flojo: sin buscar récord.</div>
          <div style={{ fontSize: 11, marginTop: 4 }}>Umbrales provisionales: se revisan con tus datos en febrero de 2027.</div>

          <div style={{ margin: '14px 0 8px' }}><strong style={{ color: 'var(--text)' }}>DESCARGAS Y CAMBIOS</strong></div>
          <div>Los decide el entrenador en el informe del lunes; nada cambia sin tu Aceptar.</div>
        </div>
      )}
    </div>
  );
}
