import { useState } from 'react';
import { guideFor } from '../domain/exercise-guide';
import { Icon } from './Icon';
import { Sheet } from './Sheet';

const Drawing = ({ image, n, alt }) => <img src={`/exercises/${image}-${n}.webp`} alt={alt} width={400} height={400} />;

/** Ficha de un ejercicio: dibujos, pasos y qué comprobar. Los textos están en domain/exercise-guide.js. */
export function ExerciseGuide({ name, guide, onClose, onDone, done }) {
  return (
    <Sheet title={name} onClose={onClose} onDone={onDone} done={done}>
      {guide.image && (
        <div className="guide-pics">
          <Drawing image={guide.image} n={1} alt="Una posición" />
          <Drawing image={guide.image} n={2} alt="La otra posición" />
        </div>
      )}
      <ol className="guide-steps">{guide.steps.map(s => <li key={s}>{s}</li>)}</ol>
      <h3 className="guide-title">Comprueba</h3>
      <ul className="guide-checks">{guide.checks.map(c => <li key={c}>{c}</li>)}</ul>
      {guide.image && (
        <p className="guide-credit">
          {guide.own ? 'Dibujos propios.' : <>Dibujos de <a href="https://repdb.co" target="_blank" rel="noreferrer">RepDB (repdb.co)</a>.</>} Son orientativos: tu máquina puede ser distinta.
        </p>
      )}
    </Sheet>
  );
}

/** Los dos dibujos en pequeño y «Cómo se hace»: al tocar se abre la ficha. Nada si el ejercicio no tiene. */
export function GuideCard({ name }) {
  const [open, setOpen] = useState(false);
  const guide = guideFor(name);
  if (!guide) return null;
  return (
    <>
      <button className="guide-card" onClick={() => setOpen(true)}>
        {guide.image && <span className="guide-card-pics"><Drawing image={guide.image} n={1} alt="" /><Drawing image={guide.image} n={2} alt="" /></span>}
        <span className="guide-card-text">Cómo se hace</span>
        <Icon name="next" size={20} />
      </button>
      {open && <ExerciseGuide name={name} guide={guide} onClose={() => setOpen(false)} />}
    </>
  );
}
