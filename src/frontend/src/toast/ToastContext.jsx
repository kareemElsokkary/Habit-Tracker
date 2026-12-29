import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

const MAX_SHOWN = 4;
const SECONDS = { success: 5, win: 7, error: 9 };
const ICONS = {
  success: 'M5 13l4.5 4.5L19 8',
  win: 'M7 4h10v3a5 5 0 0 1-10 0zM5 5H3v2a4 4 0 0 0 4 4M19 5h2v2a4 4 0 0 1-4 4M10 14h4l1 4H9zM8 20h8',
  error: 'M12 6v8M12 18v.5',
};

const ToastContext = createContext(() => {});
let counter = 0;

function Toast({ toast, onClose }) {
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    if (paused) return undefined;
    const timer = setTimeout(() => onClose(toast.id), SECONDS[toast.type] * 1000);
    return () => clearTimeout(timer);
  }, [paused, toast, onClose]);

  return (
    <li
      className={`toast toast--${toast.type}`}
      onPointerEnter={() => setPaused(true)}
      onPointerLeave={() => setPaused(false)}
    >
      <span className="toast__icon" aria-hidden="true">
        <svg viewBox="0 0 24 24">
          <path d={ICONS[toast.type]} />
        </svg>
      </span>
      <p role={toast.type === 'error' ? 'alert' : undefined}>{toast.text}</p>
      <button
        type="button"
        className="toast__close"
        aria-label="Dismiss notification"
        onClick={() => onClose(toast.id)}
      >
        <span aria-hidden="true">✕</span>
      </button>
    </li>
  );
}

/** Messages from anywhere in the app, as notifications in the corner. */
export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const close = useCallback((id) => setToasts((list) => list.filter((t) => t.id !== id)), []);
  /** type: 'success' | 'win' | 'error'. The same message again replaces the old one. */
  const notify = useCallback((text, type = 'success') => {
    counter += 1;
    const toast = { id: counter, text, type };
    setToasts((list) => [...list.filter((t) => t.text !== text), toast].slice(-MAX_SHOWN));
  }, []);
  const region = useMemo(
    () => (
      <section className="toasts" aria-label="Notifications" aria-live="polite">
        <ul>
          {toasts.map((t) => (
            <Toast key={t.id} toast={t} onClose={close} />
          ))}
        </ul>
      </section>
    ),
    [toasts, close],
  );
  return (
    <ToastContext.Provider value={notify}>
      {children}
      {region}
    </ToastContext.Provider>
  );
}

export const useNotify = () => useContext(ToastContext);

/** Shows an error message as a notification each time it appears. */
export function ErrorToast({ message }) {
  const notify = useNotify();
  useEffect(() => {
    if (message) notify(message, 'error');
  }, [message, notify]);
  return null;
}
