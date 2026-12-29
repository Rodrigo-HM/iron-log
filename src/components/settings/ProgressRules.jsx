import { DAYS as DELOAD_DAYS, PCT as DELOAD_PCT } from '../../domain/deload';
import { EFFORT_LEVELS } from '../../domain/effort';
import { FAIL_REST } from '../../domain/live';
import { GAP_DAYS, STALE_DAYS, STALL } from '../../domain/target';

const Rule = ({ when, children }) => <p><b>{when}</b>{children}</p>;

/**
 * Resumen de las reglas (domain/target.js, live.js, warmup.js y deload.js): si
 * cambian, cambia aquí también. tests/app/rules.test.jsx pasa los ejemplos por el código.
 */
export function ProgressRules() {
  return (
    <div className="rules">
      <h3>Qué peso toca hoy</h3>
      <p>Mira la última vez que hiciste ese ejercicio en ese mismo día de la rutina.</p>
      <Rule when="Lo normal">Mismo peso y 1 rep más. Primero iguala las series (9·8·8 → 9·9·8) y luego sube la primera.</Rule>
      <Rule when="Llegaste al tope en todas">Sube de peso y empieza por el mínimo del rango. Si fallaste alguna serie, antes repite una vez; en máquinas, poleas y aislamientos, fallar solo la última no frena.</Rule>
      <Rule when="Alguna quedó bajo el mínimo">Mismo peso, y le quita reps a la que iba sobrada (10·7·7 → 8·8·8).</Rule>
      <Rule when="Has subido y no llegas">Vuelve al peso anterior si la primera serie queda 2 por debajo del mínimo, o tras 4 sesiones sin llegar al mínimo en todas (3 si no estás en definición).</Rule>
      <Rule when="Estás parado">Tras {STALL} sesiones sin mejorar con el mismo peso te lo dice, con la causa si la ve. El objetivo no cambia.</Rule>
      <Rule when="Vuelves de un parón">Con {GAP_DAYS} días o más sin entrenar, repite el peso aunque tocara subir. Si llevas más de {STALE_DAYS} días sin ese ejercicio, retoma donde lo dejaste.</Rule>

      <h3>Cuánto sube</h3>
      <Rule when="Barra, mancuernas y discos">El salto de tu rutina.</Rule>
      <Rule when="Máquinas y poleas de placas">El salto que sueles hacer, en kilos enteros. Si lo mueves tú, va de 1 en 1.</Rule>

      <h3>Qué significa cada esfuerzo</h3>
      {EFFORT_LEVELS.map(e => <Rule key={e.value} when={e.label}>{e.desc}.</Rule>)}
      <Rule when="«Toca»">Es el que se busca en esa serie. Hasta la penúltima mandan las reps; en la última, sigue hasta el que toque. Fallar no se pide nunca.</Rule>

      <h3>Después de cada serie</h3>
      <p>Ajusta las que te quedan. Tras la última ya no hay nada que cambiar.</p>
      <Rule when="💪 Fácil">Mismo peso y 1-2 reps más, sin pasar del tope. Si te pasaste del tope en 2 o más, sube el peso.</Rule>
      <Rule when="😐 Regular o 😤 Justo">Sigue igual. Solo baja el peso si quedaste muy por debajo del mínimo.</Rule>
      <Rule when="💀 Fallo">{FAIL_REST} s más de descanso y 1 rep menos. Baja el peso si te quedaste en el mínimo o menos, o si es el segundo Fallo sin llegar al tope. Con un peso recién subido te da más margen.</Rule>
      <Rule when="Día flojo">Si en la primera serie haces 2 reps menos que la última vez, mismo peso y sin buscar récord.</Rule>

      <h3>Aproximación</h3>
      <p>Solo en el primer ejercicio grande de cada músculo: 4 reps al 55 % y 3 al 75 % del peso de hoy. Con 100 kg o más, antes 5 al 40 %. No se apuntan.</p>

      <h3>Al acabar la semana</h3>
      <p>El informe puede proponerte cambios, y nada cambia sin tu Aceptar.</p>
      <Rule when="Semana de descarga">{DELOAD_DAYS} días con la mitad de series, al {DELOAD_PCT * 100} % del peso y todo Fácil. No cuenta para tus objetivos.</Rule>

      <h3>Qué no cambia los pesos</h3>
      <p>La marca que te pones como objetivo en Perfil: es solo para verla.</p>
      <p><small>Los límites de los avisos tras cada serie son provisionales: se revisan con tus datos en febrero de 2027.</small></p>
    </div>
  );
}
