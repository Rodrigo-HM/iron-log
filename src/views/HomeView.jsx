import { HowItWorks } from '../components/home/HowItWorks';
import { TrendsCard } from '../components/home/TrendsCard';
import { WeekCard } from '../components/home/WeekCard';
import { WeightCard } from '../components/home/WeightCard';

/** Lo de un vistazo: `children` (avisos y entrenador), la semana, cómo vas y el peso. Entrenar, con el disco de la barra. */
export function HomeView({ sessions, settings, activeRoutine, deload, onSettingsChange, onGoToRoutines, onOpenProgress, onOpenProfile, children }) {
  const today = new Date().toISOString().slice(0, 10);
  return (
    <div className="page home">
      {children}
      {deload && (
        <div className="deload-banner">
          <strong>Semana de descarga</strong> hasta el {new Date(`${deload.to}T12:00`).toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' })}.
          Tus entrenos salen con la mitad de series y el 90 % del peso.
        </div>
      )}
      {activeRoutine?.days?.length ? (
        <>
          <WeekCard sessions={sessions} routine={activeRoutine} goal={settings.weeklyGoal || 4} today={today} />
          <TrendsCard sessions={sessions} routine={activeRoutine} bodyWeight={settings.bodyWeight} onOpen={onOpenProgress} />
        </>
      ) : (
        <section className="start">
          <h1>¿Con qué rutina empiezas?</h1>
          <p>Luego la puedes cambiar cuando quieras.</p>
          <button className="home-card on" onClick={() => onGoToRoutines('quiz')}><b>Recomiéndame una</b><small>Unas preguntas y listo. También si nunca has entrenado.</small></button>
          <button className="home-card" onClick={() => onGoToRoutines('new')}><b>Ya tengo la mía</b><small>Apúntala con los ejercicios de la app.</small></button>
          <button className="full-link" onClick={() => onGoToRoutines()}>Ir a Rutinas</button>
        </section>
      )}
      {!sessions.length && <HowItWorks />}
      <WeightCard settings={settings} today={today} onChange={onSettingsChange} onOpen={onOpenProfile} />
    </div>
  );
}
