import { useEffect, useState } from 'react';

/** Un aviso corto. Con `action` ({ label, onClick }), un botón y más tiempo para pulsarlo. */
export function Toast({ message, action, show, onHide }) {
  useEffect(() => {
    if (show) {
      const timer = setTimeout(onHide, action ? 6000 : 2500);
      return () => clearTimeout(timer);
    }
  }, [show, action, onHide]);

  return (
    <div className={`toast ${show ? 'show' : ''} ${action ? 'with-action' : ''}`} role="status">
      {message}
      {action && show && <button onClick={() => { action.onClick(); onHide(); }}>{action.label}</button>}
    </div>
  );
}

// Hook para usar toasts fácilmente
export function useToast() {
  const [toast, setToast] = useState({ message: '', show: false });

  const showToast = (message, action) => {
    setToast({ message, action, show: true });
  };

  const hideToast = () => setToast(t => ({ ...t, show: false }));

  return { toast, showToast, hideToast };
}
