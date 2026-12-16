import { useEffect, useId, useRef, type ReactNode } from "react";
import { LoaderCircle, X } from "lucide-react";

const currency = new Intl.NumberFormat("en-ZA", {
  style: "currency", currency: "ZAR", minimumFractionDigits: 0, maximumFractionDigits: 2,
});

const dateTime = new Intl.DateTimeFormat("en-ZA", {
  dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Johannesburg",
});

export type AdminAction = (operation: () => Promise<unknown>, success: string) => Promise<boolean>;

export function adminMoney(amount: number) {
  return currency.format(amount);
}

export function adminDate(value?: string) {
  const date = value ? new Date(value) : null;
  return date && Number.isFinite(date.getTime()) ? dateTime.format(date) : "—";
}

export function AdminState({ title, description, action, loading = false }: {
  title: string;
  description?: string;
  action?: ReactNode;
  loading?: boolean;
}) {
  return (
    <div className="admin-card px-6 py-12 text-center" role={loading ? "status" : undefined}>
      {loading && <LoaderCircle aria-hidden="true" className="mx-auto mb-3 size-5 animate-spin text-wine" />}
      <div className="font-serif text-2xl font-semibold text-[#2E1C1E]">{title}</div>
      {description && <p className="mt-1 text-sm text-[#70575B]">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function AdminDialog({ title, subtitle, wide = false, busy = false, onClose, children }: {
  title: string;
  subtitle?: string;
  wide?: boolean;
  busy?: boolean;
  onClose: () => void;
  children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useId();
  useEffect(() => {
    const element = dialog.current;
    if (element && !element.open) element.showModal();
  }, []);

  return (
    <dialog ref={dialog} aria-labelledby={heading} onClose={onClose}
      onCancel={busy ? (event) => event.preventDefault() : undefined}
      className={`admin-dialog ${wide ? "max-w-4xl" : "max-w-xl"}`}>
      <header className="sticky top-0 z-10 flex items-start justify-between gap-3 border-b border-[#EFE3E1] bg-white px-5 py-4 sm:px-7">
        <div className="min-w-0">
          <h2 id={heading} className="break-words font-serif text-3xl font-semibold leading-tight text-wine">{title}</h2>
          {subtitle && <p className="mt-1 text-xs text-[#70575B]">{subtitle}</p>}
        </div>
        <button type="button" className="admin-icon shrink-0" aria-label="Close dialog" disabled={busy} onClick={() => dialog.current?.close()}>
          <X className="size-5" />
        </button>
      </header>
      {children}
    </dialog>
  );
}
