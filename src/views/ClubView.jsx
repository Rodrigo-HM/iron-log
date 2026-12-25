import { Feed } from '../components/club/Feed';
import { Friends } from '../components/club/Friends';
import { Me } from '../components/club/Me';
import { NewProfile } from '../components/club/NewProfile';
import { Icon } from '../components/Icon';

/** El otro lado de la app. Sin perfil, lo primero es crearlo. `tab`: 'feed', 'friends' o 'me'. */
export function ClubView({ club, tab, onTab, onLeave, showToast }) {
  if (!club.me) {
    return (
      <div className="page club">
        <button className="round-btn clear" aria-label="Volver" onClick={onLeave}><Icon name="back" /></button>
        <NewProfile showToast={showToast} onSave={name => club.save({ name })} />
      </div>
    );
  }
  return (
    <div className="page club">
      {tab === 'me'
        ? <Me me={club.me} onSave={club.save} onRemove={async () => { await club.remove(); onLeave(); }} showToast={showToast} />
        : tab === 'friends' ? <Friends code={club.me.code} showToast={showToast} />
          : <Feed me={club.me} onFriends={() => onTab('friends')} showToast={showToast} />}
    </div>
  );
}
