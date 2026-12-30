// Progreso, a la derecha: es la que más mira y queda más cerca del pulgar (Rodrigo, 30/12/2026).
const TABS = [
  { id: 'home',     label: 'Inicio',   icon: 'M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6' },
  { id: 'routines', label: 'Rutinas',  icon: 'M4 6h16M4 10h16M4 14h16M4 18h16' },
  { id: 'history',  label: 'Progreso', icon: 'M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z' },
  { id: 'settings', label: 'Perfil',   icon: 'M16 8a4 4 0 11-8 0 4 4 0 018 0z M5 21v-1a6 6 0 016-6h2a6 6 0 016 6v1' }
];
const CLUB_TABS = [
  { id: 'feed',    label: 'Novedades', icon: 'M4 5h16v11H9l-5 4z' },
  { id: 'friends', label: 'Amigos', icon: 'M9 11a3.500 3.500 0 100-7 3.500 3.500 0 000 7zM2.500 20v-1a5 5 0 015-5h3a5 5 0 015 5v1M16 4.300a3.500 3.500 0 010 6.400M18 14.300a5 5 0 013.500 4.700v1' },
  { id: 'me',      label: 'Perfil', icon: TABS[3].icon }
];

function Tab({ tab, active, onChange }) {
  return (
    <button className={`tab ${active ? 'active' : ''}`} onClick={() => onChange(tab.id)}>
      <svg className="tab-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
        <path d={tab.icon} />
      </svg>
      {tab.label}
    </button>
  );
}

/** En qué orden está una pestaña: para saber hacia qué lado se va. */
export const tabOrder = (id) => TABS.findIndex(t => t.id === id);

/** Barra de abajo. `children`: el disco del entreno, en el centro. `club`: la del Club. */
export function TabBar({ active, onChange, club, children }) {
  const side = club ? 1 : 2; // cuántas van a la izquierda del disco
  const tabs = (club ? CLUB_TABS : TABS).map(t => <Tab key={t.id} tab={t} active={active === t.id} onChange={onChange} />);
  const at = club ? -1 : tabOrder(active);
  return (
    <div className={`tab-bar ${club ? 'club' : ''}`}>
      {at >= 0 && <i className="tab-mark" style={{ transform: `translateX(${(at < side ? at : at + 1) * 100}%)` }} />}
      {tabs.slice(0, side)}
      {children}
      {tabs.slice(side)}
    </div>
  );
}
