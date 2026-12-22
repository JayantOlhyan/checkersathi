"use client";
import { AlertTriangle, Check, CircleDashed, Clock3, Loader2, Minus, PencilLine, RotateCcw, UserX } from "lucide-react";
import Link from "next/link";
import { useEffect, useId, useRef } from "react";
import { useT } from "@/lib/i18n";
import type { Status } from "@/lib/service";

export function Logo({ size = 30, name = true }: { size?: number; name?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2 font-display text-[1.35rem] font-[640] tracking-tight">
      <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden="true">
        <path d="M6 22l9 11L34 13" fill="none" stroke="#062d23" strokeWidth="4.600" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M18 18C9 18 5 12 4 5c9 0 14 4 14 13z" fill="#5aa83a" />
        <path d="M18 18c0-8 4-13 13-15 0 8-4 15-13 15z" fill="#8fd46a" />
      </svg>
      {name && "CheckerSathi"}
    </span>
  );
}

export function Notice({ tone = "info", children, action }: { tone?: "info" | "warn" | "error" | "ok"; children: React.ReactNode; action?: React.ReactNode }) {
  const look = { info: "bg-sage", ok: "bg-sage", warn: "bg-amber/40", error: "bg-[#fbe9e6]" }[tone];
  const Icon = tone === "ok" ? Check : AlertTriangle;
  return (
    <div role={tone === "error" ? "alert" : "status"} className={`flex flex-wrap items-start gap-x-3 gap-y-2 rounded-ctl px-4 py-3 text-base ${look}`}>
      {tone !== "info" && <Icon size={20} className="mt-0.5 shrink-0" aria-hidden />}
      <div className="min-w-0 flex-1 basis-52">{children}</div>
      {action}
    </div>
  );
}

export function Field({ label, hint, error, children }: {
  label: string; hint?: React.ReactNode; error?: string | null;
  children: (p: { id: string; "aria-describedby"?: string; "aria-invalid"?: boolean }) => React.ReactNode;
}) {
  const id = useId();
  const described = [hint && `${id}-h`, error && `${id}-e`].filter(Boolean).join(" ") || undefined;
  return (
    <div className="grid gap-1.5">
      <label htmlFor={id} className="font-semibold">{label}</label>
      {children({ id, "aria-describedby": described, "aria-invalid": error ? true : undefined })}
      {hint && <p id={`${id}-h`} className="text-[.95rem] text-soft">{hint}</p>}
      {error && <p id={`${id}-e`} role="alert" className="text-[.95rem] font-medium text-pencil">{error}</p>}
    </div>
  );
}

export const Spinner = () => <Loader2 size={20} className="animate-spin" aria-hidden />;

export function useStatusText() {
  const t = useT();
  return (s: Status) => ({
    unscanned: t("Not scanned", "स्कैन बाकी"), draft: t("Pages not finished", "पन्ने अधूरे"), review: t("To mark", "जाँचनी है"),
    rescan: t("Needs rescan", "दोबारा स्कैन"), approved: t("Approved", "स्वीकृत"), absent: t("Absent", "अनुपस्थित"), exempt: t("Exempt", "छूट"),
  })[s];
}
export function StatusChip({ status }: { status: Status }) {
  const text = useStatusText()(status);
  const [Icon, look] = {
    unscanned: [CircleDashed, "bg-[#eeeee2]"], draft: [Clock3, "bg-amber/60"], review: [PencilLine, "bg-amber/60"],
    rescan: [RotateCcw, "bg-amber"], approved: [Check, "bg-lime"], absent: [UserX, "bg-[#eeeee2]"], exempt: [Minus, "bg-[#eeeee2]"],
  }[status] as [typeof Check, string];
  return <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1 text-[.9rem] font-semibold ${look}`}><Icon size={16} aria-hidden />{text}</span>;
}

/** Native dialog: focus trap, Escape and focus return come from the browser. */
export function Dialog({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const d = ref.current!;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog ref={ref} aria-labelledby={id} onClose={onClose} onClick={(e) => e.target === ref.current && onClose()}
      className="m-auto w-[min(32rem,calc(100vw-32px))] rounded-panel bg-canvas p-0 text-ink backdrop:bg-ink/50">
      <div className="grid gap-4 p-6"><h2 id={id} className="text-2xl">{title}</h2>{open && children}</div>
    </dialog>
  );
}

export function PageHead({ title, sub, back, children }: { title: React.ReactNode; sub?: React.ReactNode; back?: { href: string; label: string }; children?: React.ReactNode }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4 pb-6">
      <div className="min-w-0">
        {back && <Link href={back.href} className="mb-1 inline-flex min-h-11 items-center gap-1.5 font-semibold text-action hover:underline"><span aria-hidden>←</span> {back.label}</Link>}
        <h1 className="text-[clamp(1.65rem,1.3rem+1.4vw,2.2rem)] [overflow-wrap:anywhere]">{title}</h1>
        {sub && <p className="mt-1 text-soft">{sub}</p>}
      </div>
      {children && <div className="flex flex-wrap gap-3">{children}</div>}
    </header>
  );
}
