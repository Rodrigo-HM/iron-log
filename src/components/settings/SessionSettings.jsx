import { Sheet } from '../Sheet';
import { Group } from './fields';
import { SpotifySwitch, TestSound, WatchMusic, WorkoutSwitches } from './workout';

/** Panel del engranaje del entreno. `onChange`: ha cambiado algo que se ve en la pantalla. */
export function SessionSettings({ onChange, onClose, showToast }) {
  return (
    <Sheet title="Ajustes del entreno" sub="Son los mismos que en Perfil" onClose={onClose}>
      <Group><WorkoutSwitches hints onChange={onChange} /></Group>
      <Group><SpotifySwitch /><WatchMusic /><TestSound showToast={showToast} /></Group>
    </Sheet>
  );
}
