import Link from "next/link";
import { forwardRef, type ComponentProps, type ReactNode } from "react";
import { ArrowUpRight, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

type Variant = "primary" | "accent" | "soft" | "ghost" | "outline" | "danger";
type Size = "sm" | "md" | "lg";

const variants: Record<Variant, string> = {
  primary: "bg-ink text-on-ink hover:bg-ink-soft",
  accent: "bg-violet text-white hover:brightness-110",
  soft: "bg-violet-soft text-ink hover:bg-violet/20",
  ghost: "text-ink-soft hover:bg-violet-soft",
  outline: "border border-line bg-panel text-ink hover:border-violet/50",
  danger: "bg-coral-soft text-coral hover:bg-coral hover:text-white",
};
const sizes: Record<Size, string> = {
  sm: "h-9 px-4 text-sm gap-1.5",
  md: "h-11 px-5 text-[15px] gap-2",
  lg: "h-14 px-7 text-base gap-2.5",
};

export function buttonClass(variant: Variant = "primary", size: Size = "md", className?: string) {
  return cn(
    "press inline-flex items-center justify-center rounded-full font-semibold disabled:pointer-events-none disabled:opacity-50 whitespace-nowrap",
    variants[variant],
    sizes[size],
    className,
  );
}

export const Button = forwardRef<HTMLButtonElement, ComponentProps<"button"> & { variant?: Variant; size?: Size; loading?: boolean }>(
  function Button({ variant, size, loading, className, children, disabled, ...props }, ref) {
    return (
      <button ref={ref} className={buttonClass(variant, size, className)} disabled={disabled || loading} {...props}>
        {loading && <Loader2 className="size-4 animate-spin" aria-hidden />}
        {children}
      </button>
    );
  },
);

export function LinkButton({ href, variant, size, className, children, ...rest }: ComponentProps<typeof Link> & { variant?: Variant; size?: Size }) {
  return (
    <Link href={href} className={buttonClass(variant, size, className)} {...rest}>
      {children}
    </Link>
  );
}

/** The round ↗ button from the reference design. */
export function ArrowLink({ href, label, className }: { href: string; label: string; className?: string }) {
  return (
    <Link
      href={href}
      aria-label={label}
      className={cn(
        "grid size-11 shrink-0 place-items-center rounded-full bg-panel text-ink shadow-soft ring-1 ring-line transition hover:bg-ink hover:text-on-ink",
        className,
      )}
    >
      <ArrowUpRight className="size-5" aria-hidden />
    </Link>
  );
}

export function Panel({ className, ...props }: ComponentProps<"div">) {
  return <div className={cn("rounded-[28px] bg-panel p-5 shadow-soft sm:p-6", className)} {...props} />;
}

export function Badge({ tone = "violet", className, children }: { tone?: "violet" | "coral" | "sky" | "mint" | "amber" | "plain"; className?: string; children: ReactNode }) {
  const tones = {
    violet: "bg-violet-soft text-violet",
    coral: "bg-coral-soft text-coral",
    sky: "bg-sky-soft text-sky",
    mint: "bg-mint-soft text-mint",
    amber: "bg-amber-soft text-[#b9850f] dark:text-amber",
    plain: "bg-panel-soft text-muted",
  };
  return <span className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold", tones[tone], className)}>{children}</span>;
}

export const Input = forwardRef<HTMLInputElement, ComponentProps<"input">>(function Input({ className, ...props }, ref) {
  return (
    <input
      ref={ref}
      className={cn(
        "h-12 w-full rounded-2xl border border-line bg-panel px-4 text-[15px] text-ink placeholder:text-muted/70 focus:border-violet focus:outline-none focus:ring-4 focus:ring-violet/15",
        className,
      )}
      {...props}
    />
  );
});

export const Textarea = forwardRef<HTMLTextAreaElement, ComponentProps<"textarea">>(function Textarea({ className, ...props }, ref) {
  return (
    <textarea
      ref={ref}
      className={cn(
        "w-full rounded-2xl border border-line bg-panel px-4 py-3 text-[15px] leading-relaxed text-ink placeholder:text-muted/70 focus:border-violet focus:outline-none focus:ring-4 focus:ring-violet/15",
        className,
      )}
      {...props}
    />
  );
});

export function Field({ label, hint, children, htmlFor }: { label: string; hint?: string; children: ReactNode; htmlFor?: string }) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={htmlFor} className="block text-sm font-semibold text-ink-soft">
        {label}
      </label>
      {children}
      {hint && <p className="text-xs text-muted">{hint}</p>}
    </div>
  );
}

export function Progress({ value, className, tone = "violet" }: { value: number; className?: string; tone?: "violet" | "coral" | "mint" | "amber" | "sky" }) {
  const bar = { violet: "bg-violet", coral: "bg-coral", mint: "bg-mint", amber: "bg-amber", sky: "bg-sky" }[tone];
  return (
    <div className={cn("h-2 w-full overflow-hidden rounded-full bg-violet-soft", className)} role="progressbar" aria-valuenow={Math.round(value)} aria-valuemin={0} aria-valuemax={100}>
      <div className={cn("h-full rounded-full transition-[width] duration-500", bar)} style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
    </div>
  );
}

/** Ring meter for readiness. */
export function Ring({ value, size = 64, label }: { value: number | null; size?: number; label?: string }) {
  const r = (size - 8) / 2;
  const c = 2 * Math.PI * r;
  const v = value ?? 0;
  return (
    <div className="relative grid place-items-center" style={{ width: size, height: size }} aria-label={label ?? `Readiness ${Math.round(v * 100)}%`}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} strokeWidth={6} className="fill-none stroke-violet-soft" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          strokeWidth={6}
          strokeLinecap="round"
          className="ring-draw fill-none stroke-violet transition-[stroke-dashoffset] duration-700"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - v)}
          style={{ ["--full" as string]: c }}
        />
      </svg>
      <span className="absolute text-sm font-bold text-ink">{value === null ? "—" : `${Math.round(v * 100)}`}</span>
    </div>
  );
}

export function EmptyState({ icon, title, body, action }: { icon?: ReactNode; title: string; body: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center rounded-[28px] border-2 border-dashed border-line px-6 py-12 text-center">
      {icon && <div className="mb-4 grid size-14 place-items-center rounded-full bg-violet-soft text-violet">{icon}</div>}
      <h3 className="text-lg font-bold text-ink">{title}</h3>
      <p className="mt-1 max-w-sm text-sm text-muted">{body}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function PageTitle({ title, sub, action }: { title: ReactNode; sub?: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-[28px] font-bold leading-tight tracking-tight text-ink sm:text-[32px]">{title}</h1>
        {sub && <p className="mt-1 text-[15px] text-muted">{sub}</p>}
      </div>
      {action}
    </div>
  );
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-3 flex items-center justify-between gap-3">
      <h2 className="text-xl font-bold tracking-tight text-ink">{children}</h2>
      {action}
    </div>
  );
}
