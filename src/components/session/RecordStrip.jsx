import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { recordText } from '../../domain/record';
import { useExit } from '../../hooks/useExit';
import { Burst } from '../Burst';
import { Icon } from '../Icon';

const ALONE_MS = 5000;

/** Un récord recién hecho: sube por detrás de la barra del descanso y se va con ella. */
export const RecordStrip = ({ record }) => (
  <div className="record" role="status">
    <div className="record-in">
      <span className="record-cup"><Icon name="cup" size={20} /><Burst /></span>
      <span><b>Récord</b> · {recordText(record)}</span>
    </div>
  </div>
);

/** Sin descanso después (superserie, última serie): abajo y sola, unos segundos. */
export function LoneRecord({ record, onDone }) {
  const box = useRef(null);
  useExit(box, [{ opacity: 0, transform: 'translateY(100%)' }]);
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    const t = setTimeout(() => done.current(), ALONE_MS);
    return () => clearTimeout(t);
  }, []);
  return createPortal(<div className="record-alone" ref={box}><RecordStrip record={record} /></div>, document.body);
}
