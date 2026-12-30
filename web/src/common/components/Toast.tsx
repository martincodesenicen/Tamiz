import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import styles from './Toast.module.css';

export type ToastTone = 'success' | 'error' | 'info';

interface ToastItem {
  id: number;
  tone: ToastTone;
  message: string;
}

interface TimerRegistry {
  [id: number]: number;
}

interface ToastContextValue {
  notify: (message: string, tone?: ToastTone) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const nextIdRef = useRef(1);
  const timersRef = useRef<TimerRegistry>({});

  const dismiss = useCallback((id: number) => {
    const timer = timersRef.current[id];
    if (timer !== undefined) {
      window.clearTimeout(timer);
      delete timersRef.current[id];
    }
    setItems((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const notify = useCallback(
    (message: string, tone: ToastTone = 'info') => {
      const id = nextIdRef.current++;
      setItems((prev) => [...prev.slice(-3), { id, tone, message }]);
      const duration = tone === 'error' ? 6000 : 3800;
      const timer = window.setTimeout(() => dismiss(id), duration);
      timersRef.current[id] = timer;
    },
    [dismiss]
  );

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      for (const id of Object.keys(timers)) {
        const key = Number(id);
        window.clearTimeout(timers[key]);
        delete timers[key];
      }
    };
  }, []);

  return (
    <ToastContext.Provider value={{ notify }}>
      {children}
      {createPortal(
        <div className={styles.viewport} aria-live="polite" aria-relevant="additions text">
          {items.map((item) => (
            <div
              key={item.id}
              role={item.tone === 'error' ? 'alert' : 'status'}
              className={`${styles.toast} ${styles[item.tone]}`}
            >
              <div className={styles.content}>
                {item.tone === 'success' ? (
                  <CheckCircle2 className={styles.icon} aria-hidden="true" />
                ) : item.tone === 'error' ? (
                  <AlertCircle className={styles.icon} aria-hidden="true" />
                ) : (
                  <Info className={styles.icon} aria-hidden="true" />
                )}
                <span>{item.message}</span>
              </div>
              <button
                type="button"
                className={styles.dismiss}
                onClick={() => dismiss(item.id)}
                aria-label="Cerrar notificación"
              >
                <X aria-hidden="true" />
              </button>
            </div>
          ))}
        </div>,
        document.body
      )}
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error('useToast debe usarse dentro de ToastProvider.');
  }
  return ctx;
}