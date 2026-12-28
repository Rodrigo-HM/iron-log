/** Resumen de las reglas (domain/target.js y live.js): si cambian, cambia aquí también. */
export function ProgressRules() {
  return (
    <div className="rules">
      <h3>Escala de esfuerzo</h3>
      <p>Las reps que te quedaban. 💪 Fácil: 3 o más · 😐 Regular: 2 · 😤 Justo: 1 o ninguna · 💀 Fallo: intentaste otra y no salió (apunta solo las completas).</p>
      <p>«Toca» marca lo que se busca en cada serie. Pesados o libres: Regular en la primera y Justo en la última. Máquinas, poleas y aislamientos: Justo desde la segunda. Con el esfuerzo en @8, Regular en todas.</p>
      <p>Hasta la penúltima mandan las reps: para al llegar, o antes si la siguiente no la ves clara. En la última manda el esfuerzo: sigue hasta Justo aunque te pases. Fallar no se pide nunca.</p>

      <h3>Objetivo del día</h3>
      <p>Peso de trabajo: el de más series. +1 rep cada vez: primero se igualan las series (9·8·8 → 9·9·8) y luego sube la primera.</p>
      <p>Tope en todas → sube un salto, si no fallaste ninguna (en máquinas, poleas y aislamientos, fallar la última vale). Con el esfuerzo en @8, tampoco más duro que Regular.</p>
      <p>Tras subir: primero el mínimo en todas. Vuelve al peso anterior si la primera serie queda 2 por debajo del mínimo o no llegas en 4 sesiones (3 fuera de definición).</p>

      <h3>Avisos en directo</h3>
      <p>Sobre todo con 💀 o 💪, y nunca en la última serie. Con 😐 o 😤, solo si quedas muy por debajo del mínimo: baja el peso.</p>
      <p>💀 antes de la última → +30 s de descanso, y mismo peso con 1 rep menos. Baja el peso si hiciste el mínimo o menos, o si es la segunda 💀 sin llegar al tope (con un peso recién subido o un salto grande, solo si quedaste 2 o 3 por debajo).</p>
      <p>💪 → 2 o más por encima del tope: sube un salto; en el tope: quédate ahí y apura solo en la última; en el rango: busca 1-2 reps más.</p>
      <p>Primera serie 2 reps peor que la última vez con el mismo peso → día flojo: sin buscar récord.</p>
      <p><small>Umbrales provisionales: se revisan con tus datos en febrero de 2027.</small></p>

      <h3>Descargas y cambios</h3>
      <p>Se proponen en el informe semanal; nada cambia sin tu Aceptar.</p>

      <h3>Tus marcas</h3>
      <p>El objetivo que pones en Perfil es solo para verlo: no cambia los pesos del entreno.</p>
    </div>
  );
}
