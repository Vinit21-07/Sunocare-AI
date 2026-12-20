import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import clsx from "clsx";
import { AlertCircle, CheckCircle2, Info, TriangleAlert, X } from "lucide-react";

export type ToastVariant = "info" | "success" | "warning" | "danger";

export interface ToastInput {
  title: string;
  description?: string;
  variant?: ToastVariant;
  duration?: number;
}

export interface ToastItem extends ToastInput {
  id: string;
  variant: ToastVariant;
}

export interface ToastContextValue {
  toast: (input: ToastInput) => void;
  dismissToast: (id: string) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export interface ToastProviderProps {
  children: ReactNode;
}

const variantClasses: Record<ToastVariant, string> = {
  info: "border-info-200 bg-white text-ink-900",
  success: "border-success-200 bg-white text-ink-900",
  warning: "border-warning-200 bg-white text-ink-900",
  danger: "border-danger-200 bg-white text-ink-900",
};

const variantIcons: Record<ToastVariant, ReactNode> = {
  info: <Info className="h-5 w-5 text-info-600 shrink-0" aria-hidden="true" />,
  success: <CheckCircle2 className="h-5 w-5 text-success-600 shrink-0" aria-hidden="true" />,
  warning: <TriangleAlert className="h-5 w-5 text-warning-600 shrink-0" aria-hidden="true" />,
  danger: <AlertCircle className="h-5 w-5 text-danger-600 shrink-0" aria-hidden="true" />,
};

export function ToastProvider({ children }: ToastProviderProps) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const timersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());

  const dismissToast = useCallback((id: string) => {
    const existingTimer = timersRef.current.get(id);
    if (existingTimer) {
      clearTimeout(existingTimer);
      timersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const toast = useCallback(
    ({ title, description, variant = "info", duration = 4000 }: ToastInput) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      setToasts((prev) => [...prev, { id, title, description, variant, duration }]);

      if (duration > 0) {
        const timer = setTimeout(() => {
          dismissToast(id);
        }, duration);
        timersRef.current.set(id, timer);
      }
    },
    [dismissToast]
  );

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      timers.forEach((timer) => clearTimeout(timer));
      timers.clear();
    };
  }, []);

  return (
    <ToastContext.Provider value={{ toast, dismissToast }}>
      {children}
      <div
        aria-live="polite"
        aria-atomic="false"
        className="pointer-events-none fixed bottom-4 right-4 z-50 flex w-full max-w-sm flex-col gap-2.5 p-2"
      >
        {toasts.map((item) => (
          <div
            key={item.id}
            role="status"
            className={clsx(
              "pointer-events-auto flex items-start gap-3 rounded-xl border p-4 shadow-md transition-all duration-200 ease-out",
              variantClasses[item.variant]
            )}
          >
            {variantIcons[item.variant]}
            <div className="flex-1 min-w-0">
              <p className="text-small font-semibold text-ink-900">{item.title}</p>
              {item.description && (
                <p className="mt-0.5 text-caption text-ink-600">{item.description}</p>
              )}
            </div>
            <button
              type="button"
              onClick={() => dismissToast(item.id)}
              aria-label="Dismiss notification"
              className="rounded-md p-1 text-ink-400 hover:bg-ink-100 hover:text-ink-700 transition-colors cursor-pointer"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const context = useContext(ToastContext);
  if (!context) {
    throw new Error("useToast must be used within a ToastProvider");
  }
  return context;
}
