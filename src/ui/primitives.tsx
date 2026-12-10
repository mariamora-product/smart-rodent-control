import clsx from 'clsx';
import { Tooltip } from './Tooltip';
import { THRESHOLDS as T } from '../domain/rules';
import {
  forwardRef, useEffect, useId, useRef,
  type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type TextareaHTMLAttributes,
} from 'react';
import type { Priority, Severity, StationStatus, WorkOrderStatus } from '../domain/types';
import { IconAlert, IconCalculator, IconCircleCheck, IconDatabase, IconOctagon, IconRadioTower, IconX } from './icons';

// ── Buttons ────────────────────────────────────────────────────────────────

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';
const btn: Record<Variant, string> = {
  primary: 'bg-navy text-white hover:bg-navy-hover shadow-[0_1px_0_rgb(255_255_255/0.12)_inset,0_1px_2px_rgb(10_35_66/0.25)]',
  secondary: 'bg-surface text-ink border border-[#aab3c0] shadow-[0_1px_2px_rgb(10_35_66/0.08)] hover:bg-sunken',
  ghost: 'text-ink-2 hover:bg-sunken hover:text-ink',
  // The final confirm of a destructive action: filled, so it can't be mistaken for the safe option next to it.
  danger: 'bg-critical text-white hover:brightness-95',
};

type Size = 'sm' | 'md' | 'touch';
/** One recipe for every button-looking thing, so links styled as buttons match real buttons exactly.
 *  'touch' is the field app's 44 px target; console and field app share variants, radius and weight. */
export function buttonClass(variant: Variant = 'secondary', size: Size = 'md', className?: string) {
  return clsx(
    'inline-flex items-center justify-center gap-1.5 rounded-lg font-medium whitespace-nowrap transition-colors disabled:opacity-50 disabled:pointer-events-none',
    size === 'sm' ? 'h-8 px-2.5 text-[13px] touchy:h-11' : size === 'touch' ? 'h-11 px-4 text-[15px] gap-2' : 'h-9 px-3.5 text-[13.5px] touchy:h-11',
    btn[variant],
    className,
  );
}

export const Button = forwardRef<HTMLButtonElement, ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: Size; icon?: ReactNode }>(
  function Button({ variant = 'secondary', size = 'md', icon, className, children, type = 'button', ...rest }, ref) {
    return (
      <button
        ref={ref}
        type={type}
        className={buttonClass(variant, size, className)}
        {...rest}
      >
        {icon}
        {children}
      </button>
    );
  },
);

export function IconButton({ label, children, className, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={clsx('inline-flex size-8 shrink-0 items-center justify-center rounded-lg text-ink-3 hover:bg-sunken hover:text-ink touchy:size-11', className)}
      {...rest}
    >
      {children}
    </button>
  );
}

// ── Surfaces ───────────────────────────────────────────────────────────────

export function Card({ className, children, as: Tag = 'div', ...rest }: React.HTMLAttributes<HTMLElement> & { as?: 'div' | 'section' }) {
  return (
    <Tag className={clsx('rounded-[var(--radius-card)] bg-surface shadow-[var(--shadow-card)]', className)} {...rest}>
      {children}
    </Tag>
  );
}

/** Soft teal-and-mint light behind the active tab of a navy tab bar (field app and console on phones). Decorative. */
export function TabGlow({ on }: { on: boolean }) {
  return (
    <span aria-hidden="true" className={clsx('pointer-events-none absolute left-1/2 top-1/2 -z-10 h-24 w-32 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(closest-side,rgb(199_255_218/0.07),rgb(8_126_139/0.09)_50%,transparent)] transition-opacity duration-200 motion-reduce:transition-none', on ? 'opacity-100' : 'opacity-0')} />
  );
}

/** The navy navigation surface's glow (sidebar, mobile tab bars): teal light from the start edge, a faint mint
 *  glow at the far end. Decorative; clipped in its own layer. 'bar' sizes it for a short horizontal bar. */
export function NavGlow({ bar }: { bar?: boolean }) {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
      <div className={clsx('absolute rounded-full bg-[radial-gradient(circle,rgb(8_126_139/0.45),transparent_65%)]', bar ? '-left-24 -top-32 size-64' : '-left-24 -top-24 size-72')} />
      <div className={clsx('absolute rounded-full bg-[radial-gradient(circle,rgb(199_255_218/0.10),transparent_65%)]', bar ? '-bottom-32 -right-20 size-64' : '-bottom-28 -right-24 size-72')} />
    </div>
  );
}

/** The one counter pill: filters, view switches, section headers. 'quiet' for zero or not-selected counts. */
export function CountPill({ n, quiet, className, ...rest }: { n: ReactNode; quiet?: boolean; className?: string } & React.HTMLAttributes<HTMLSpanElement>) {
  return (
    <span className={clsx('tabular inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[11.5px] font-semibold tracking-normal',
      quiet ? 'bg-surface text-ink-3 ring-1 ring-inset ring-line' : 'bg-[#dbe5f4] text-navy', className)} {...rest}>{n}</span>
  );
}

/** Inline notice inside a card or panel: one shape, four tones, same padding and size in both apps. */
// Tinted notices carry a soft edge in their own colour so they hold on grey surfaces too; success text is one step
// darker (emerald-800) to keep 4.5:1 on its tint.
const NOTICE = {
  neutral: 'bg-canvas text-ink-2',
  info: 'bg-[#dbe5f4] text-navy ring-1 ring-inset ring-current/20',
  success: 'bg-healthy-soft text-emerald-800 ring-1 ring-inset ring-current/25',
  warning: 'bg-attention-soft text-attention ring-1 ring-inset ring-current/25',
  error: 'bg-critical-soft text-critical ring-1 ring-inset ring-current/25',
} as const;
export function Notice({ tone = 'neutral', className, children, role }: { tone?: keyof typeof NOTICE; className?: string; children: ReactNode; role?: string }) {
  return <div role={role} className={clsx('rounded-lg px-3 py-2.5 text-[13px] leading-snug', NOTICE[tone], className)}>{children}</div>;
}

/** Small neutral or blue label (zones, device hints, record methods): the badge shape without a status meaning. */
export function Tag({ tone = 'neutral', className, children }: { tone?: 'neutral' | 'blue'; className?: string; children: ReactNode }) {
  return <span className={clsx('inline-flex h-6 items-center gap-1.5 rounded-[7px] px-2 text-[12px] font-medium', tone === 'blue' ? 'bg-[#dbe5f4] text-navy' : 'bg-offline-soft text-ink-2', className)}>{children}</span>;
}

/** A reading tile (label, value, optional context). Shared by the station panel and the field app's task. */
export function Metric({ icon, label, value, sub, warn }: { icon?: ReactNode; label: string; value: string; sub?: string; warn?: boolean }) {
  return (
    <div className={clsx('rounded-lg border px-2.5 py-2', warn ? 'border-attention-fill/70 bg-attention-soft/60' : 'border-line')}>
      <dt className="flex items-center gap-1 text-[11.5px] text-ink-3">{icon}{label}</dt>
      <dd className="tabular mt-0.5 text-[18px] font-semibold tracking-[-0.01em]">{value}</dd>
      {sub && <dd className="text-[11px] text-ink-3">{sub}</dd>}
    </div>
  );
}

export function SectionTitle({ children, action, className, level = 3 }: { children: ReactNode; action?: ReactNode; className?: string; level?: 2 | 3 }) {
  const H = level === 2 ? 'h2' : 'h3';
  return (
    <div className={clsx('flex items-center justify-between gap-3', className)}>
      <H className="text-[12px] font-semibold uppercase tracking-[0.06em] text-ink-3">{children}</H>
      {action}
    </div>
  );
}

// ── Status language ────────────────────────────────────────────────────────
// Each status has colour + shape + word. Shapes match the map markers.

/** A hairline in the badge's own colour keeps soft badges legible on grey or hovered backgrounds. */
const BADGE_EDGE = 'ring-1 ring-inset ring-current/20';

export const STATUS_META: Record<StationStatus, { label: string; fg: string; bg: string; hex: string }> = {
  healthy: { label: 'Healthy', fg: 'text-healthy', bg: 'bg-healthy-soft', hex: '#2b9271' },
  attention: { label: 'Attention', fg: 'text-attention', bg: 'bg-attention-soft', hex: '#dc6318' },
  critical: { label: 'Critical', fg: 'text-critical', bg: 'bg-critical-soft', hex: '#eb4650' },
  offline: { label: 'Offline', fg: 'text-offline', bg: 'bg-offline-soft', hex: '#5b6576' },
};

export function StatusGlyph({ status, size = 10, inherit }: { status: StationStatus; size?: number; inherit?: boolean }) {
  const c = 'currentColor';
  return (
    <svg width={size} height={size} viewBox="0 0 10 10" aria-hidden="true" style={inherit ? undefined : { color: STATUS_META[status].hex }}>
      {status === 'healthy' && <circle cx="5" cy="5" r="4.2" fill={c} />}
      {status === 'attention' && <path d="M5 .8 9.4 9H.6L5 .8Z" fill={c} />}
      {status === 'critical' && <path d="M5 .3 9.7 5 5 9.7.3 5 5 .3Z" fill={c} />}
      {status === 'offline' && (
        <>
          <circle cx="5" cy="5" r="3.8" fill="none" stroke={c} strokeWidth="1.4" />
          <path d="M2.3 7.7 7.7 2.3" stroke={c} strokeWidth="1.4" />
        </>
      )}
    </svg>
  );
}

/** What each station status means, built from the same thresholds the rules use. */
export const STATUS_HELP: Record<StationStatus, string> = {
  offline: `No check-in for ${T.offlineAfterHours} h or more. Stations report every 30 minutes, so its readings are out of date.`,
  critical: `A reading is past its critical limit: bait ≤ ${T.baitCriticalPct}%, battery ≤ ${T.batteryCriticalPct}%, or activity at least ${T.activityCriticalRatio}× its usual level (index ${T.activityCriticalMin}+).`,
  attention: `A reading is past its attention limit: bait ≤ ${T.baitAttentionPct}%, battery ≤ ${T.batteryAttentionPct}%, or activity at least ${T.activityAttentionRatio}× its usual level (index ${T.activityAttentionMin}+).`,
  healthy: 'Checked in recently and every reading is within its limits.',
};

export function StatusBadge({ status, className, tip = true }: { status: StationStatus; className?: string; tip?: boolean }) {
  const m = STATUS_META[status];
  const badge = (
    <span className={clsx('inline-flex h-6 items-center gap-1.5 rounded-[7px] px-2 text-[12px] font-medium', BADGE_EDGE, m.bg, m.fg, className)}>
      <StatusGlyph status={status} inherit />
      {m.label}
    </span>
  );
  return tip ? <Tooltip title={<span className="inline-flex items-center gap-1.5"><StatusGlyph status={status} />{m.label}</span>} content={STATUS_HELP[status]}>{badge}</Tooltip> : badge;
}

// Badge style A: soft tint background, icon + label in the dark tone of the same hue.
const SEV: Record<Severity, { cls: string; label: string; Icon: typeof IconAlert }> = {
  critical: { cls: 'bg-critical-soft text-critical ring-1 ring-inset ring-critical-fill/50', label: 'Critical', Icon: IconOctagon },
  high: { cls: 'bg-critical-soft text-critical', label: 'High', Icon: IconOctagon },
  medium: { cls: 'bg-attention-soft text-attention', label: 'Medium', Icon: IconAlert },
  low: { cls: 'bg-offline-soft text-ink-2', label: 'Low', Icon: IconAlert },
};
const SEV_HELP: Record<Severity, string> = {
  critical: 'Activity far above this station’s usual level. Deal with it first.',
  high: 'The station is offline, or bait or battery is past its critical limit.',
  medium: 'Activity clearly above this station’s usual level.',
  low: 'Bait or battery is running low but not yet critical.',
};

export function SeverityBadge({ severity, tip = true }: { severity: Severity; tip?: boolean }) {
  const s = SEV[severity];
  const badge = (
    // Text and tint only, like the work-order status badges: the word already says the severity.
    <span className={clsx('inline-flex h-6 items-center rounded-[7px] px-2 text-[12px] font-medium', BADGE_EDGE, s.cls)}>
      {s.label}
    </span>
  );
  return tip ? <Tooltip title={`${s.label} severity`} content={SEV_HELP[severity]}>{badge}</Tooltip> : badge;
}

/** Generic feedback badge (style A) for error / warning / success messages. */
export function FeedbackBadge({ tone, children }: { tone: 'error' | 'warning' | 'success'; children: ReactNode }) {
  const t = {
    error: { cls: 'bg-critical-soft text-critical', Icon: IconOctagon },
    warning: { cls: 'bg-attention-soft text-attention', Icon: IconAlert },
    success: { cls: 'bg-healthy-soft text-healthy', Icon: IconCircleCheck },
  }[tone];
  return (
    <span className={clsx('inline-flex h-6 items-center gap-1 rounded-[7px] px-1.5 pr-2 text-[12px] font-medium', t.cls)}>
      <t.Icon size={13} strokeWidth={2} />
      {children}
    </span>
  );
}

const PRI: Record<Priority, { label: string; bars: number; cls: string }> = {
  urgent: { label: 'Urgent', bars: 4, cls: 'text-critical [&_.bar-on]:bg-critical-fill' },
  high: { label: 'High', bars: 3, cls: 'text-attention [&_.bar-on]:bg-attention-fill' },
  normal: { label: 'Normal', bars: 2, cls: 'text-ink-2' },
  low: { label: 'Low', bars: 1, cls: 'text-ink-3' },
};
export function PriorityBadge({ priority, tip = true }: { priority: Priority; tip?: boolean }) {
  const p = PRI[priority];
  const badge = (
    <span className={clsx('inline-flex items-center gap-1.5 text-[12.5px] font-medium', p.cls)}>
      <span className="flex items-end gap-[2px]" aria-hidden="true">
        {[1, 2, 3, 4].map((i) => (
          <span key={i} className={clsx('w-[3px] rounded-sm', i <= p.bars ? 'bar-on bg-current' : 'bg-line-strong')} style={{ height: 3 + i * 2.5 }} />
        ))}
      </span>
      {p.label}
    </span>
  );
  return tip
    ? <Tooltip title={`${p.label} priority`} content={<>How soon the team should do this work. Suggested from the alert’s severity; the supervisor can change it.</>}>{badge}</Tooltip>
    : badge;
}

export const WO_STATUS_META: Record<WorkOrderStatus, { label: string; cls: string; dot: string }> = {
  new: { label: 'New', cls: 'bg-teal-soft text-[#06606a]', dot: 'bg-brand' },
  assigned: { label: 'Assigned', cls: 'bg-[#dbe5f4] text-navy', dot: 'bg-navy' },
  in_progress: { label: 'In progress', cls: 'bg-attention-soft text-attention', dot: 'bg-attention-fill' },
  completed: { label: 'Completed', cls: 'bg-healthy-soft text-healthy', dot: 'bg-healthy-fill' },
  cancelled: { label: 'Cancelled', cls: 'bg-surface text-ink-2 ring-1 ring-inset ring-line-strong', dot: 'bg-ink-3' },
};
/** `hold`: started but paused (parts, access…). Shown as its own grey "On hold" so it never reads as work happening. */
export function WorkOrderStatusBadge({ status, hold, review }: { status: WorkOrderStatus; hold?: boolean; review?: boolean }) {
  // Can't be done: waiting for the supervisor's decision. Amber, as it asks for action.
  if (review && (status === 'assigned' || status === 'in_progress')) {
    return <span className={clsx('inline-flex h-6 items-center rounded-[7px] px-2 text-[12px] font-medium', BADGE_EDGE, 'bg-attention-soft text-attention')}>Needs review</span>;
  }
  if (hold && status === 'in_progress') {
    return <span className={clsx('inline-flex h-6 items-center rounded-[7px] px-2 text-[12px] font-medium', BADGE_EDGE, 'bg-offline-soft text-ink-2')}>On hold</span>;
  }
  const m = WO_STATUS_META[status];
  return (
    // Text and tint already say the status; a dot or check would repeat it, so the badge carries neither.
    <span className={clsx('inline-flex h-6 items-center rounded-[7px] px-2 text-[12px] font-medium', BADGE_EDGE, m.cls)}>
      {m.label}
    </span>
  );
}

// ── Provenance: the trust layer of the product ─────────────────────────────

export type Source = 'simulated' | 'official' | 'derived';
const SRC: Record<Source, { label: string; cls: string; Icon: typeof IconAlert; title: string }> = {
  simulated: {
    label: 'SRC sensors',
    cls: 'bg-teal-soft text-[#06606a]', Icon: IconRadioTower,
    title: 'Readings from SRC smart bait stations (activity, bait, battery) every 30 minutes, and the alerts and work orders that follow. Simulated in this demo.',
  },
  official: {
    label: 'VMM open data',
    cls: 'bg-[#dbe5f4] text-navy', Icon: IconDatabase,
    title: 'Public rat-control records from the Flanders Environment Agency (VMM), via GBIF. Records are not population counts.',
  },
  derived: {
    label: 'Derived',
    cls: 'bg-[#ece8fb] text-[#4a3aa0]', Icon: IconCalculator,
    title: 'Calculated from the data on screen with the rules on the About page. No predictions.',
  },
};
export function SourceTag({ source, label, className, tip = true }: { source: Source; label?: string; className?: string; tip?: boolean }) {
  const s = SRC[source];
  const tag = (
    <span className={clsx('inline-flex h-5 items-center gap-1 rounded-full px-2 text-[11px] font-semibold whitespace-nowrap ring-1 ring-inset ring-current/25', s.cls, className)}>
      <s.Icon size={12} strokeWidth={2.1} aria-hidden="true" className="shrink-0" />
      {label ?? s.label}
    </span>
  );
  return tip ? <Tooltip className="inline-flex rounded-full outline-offset-2" title={<span className="inline-flex items-center gap-1.5"><s.Icon size={13} className="text-ink-3" />{s.label}</span>} content={s.title}>{tag}</Tooltip> : tag;
}

// ── Data display ───────────────────────────────────────────────────────────

export function Meter({ value, warn, crit, label }: { value: number; warn: number; crit: number; label: string }) {
  const tone = value <= crit ? 'bg-critical-fill' : value <= warn ? 'bg-attention-fill' : 'bg-navy/70';
  return (
    <div className="flex items-center gap-2" role="meter" aria-valuenow={value} aria-valuemin={0} aria-valuemax={100} aria-label={label}>
      <div className="h-1.5 w-14 overflow-hidden rounded-full bg-sunken">
        <div className={clsx('h-full rounded-full', tone)} style={{ width: `${value}%` }} />
      </div>
      <span className={clsx('tabular w-9 text-right text-[12.5px]', value <= warn ? 'font-semibold text-ink' : 'text-ink-2')}>{value}%</span>
    </div>
  );
}

/** An operator's initials: solid deep mint with navy, the same everywhere (lists, tables, notes, field app). */
export function Avatar({ initials, className }: { initials: string; className?: string }) {
  return (
    <span className={clsx('mint-on-light inline-flex size-6 shrink-0 items-center justify-center rounded-full text-[10.5px] font-semibold', className)}>
      {initials}
    </span>
  );
}

export function EmptyState({ icon, illustration, title, body, action }: { icon?: ReactNode; illustration?: string; title: string; body?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 px-6 py-10 text-center">
      {/* Illustrations are transparent PNG/WebP, so they sit on any background. */}
      {illustration && <img src={illustration} alt="" className="mb-2 w-[136px] sm:w-[168px] max-w-full" />}
      {!illustration && icon && <div className="mb-1 flex size-10 items-center justify-center rounded-full bg-sunken text-ink-3">{icon}</div>}
      <p className="font-medium text-ink">{title}</p>
      {body && <p className="max-w-sm text-[13px] text-ink-3">{body}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

// ── Form controls ──────────────────────────────────────────────────────────

const control =
  'rounded-lg border border-ink-4 bg-surface px-3 text-[13.5px] text-ink placeholder:text-ink-3 hover:border-ink-3 focus:border-brand focus:outline-none focus:ring-3 focus:ring-brand/15 disabled:bg-sunken';

/** Field messages share one look: hint in grey, error in critical text (no icon), both linked to the control. */
export type FieldA11y = { 'aria-describedby'?: string; 'aria-invalid'?: true; 'aria-required'?: true };
export function Field({ label, hint, error, required, children }: {
  label: string; hint?: string; error?: string | null; required?: boolean;
  children: (id: string, a11y: FieldA11y) => ReactNode;
}) {
  const id = useId();
  const msg = `${id}-msg`;
  const a11y: FieldA11y = { 'aria-describedby': error || hint ? msg : undefined, 'aria-invalid': error ? true : undefined, 'aria-required': required ? true : undefined };
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-[12.5px] font-medium text-ink-2">
        {label}{required && <span className="text-critical" aria-hidden="true"> *</span>}
      </label>
      {children(id, a11y)}
      {error ? (
        <p id={msg} className="text-[12.5px] font-medium text-critical">{error}</p>
      ) : hint ? <p id={msg} className="text-[12px] text-ink-3">{hint}</p> : null}
    </div>
  );
}

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(function Input({ className, ...p }, ref) {
  return <input ref={ref} className={clsx(control, 'h-9 touchy:h-11', !/\bw-/.test(className ?? '') && 'w-full', p['aria-invalid'] && invalidCls, className)} {...p} />;
});
export { Select } from './Select';
export { DateTimeField } from './DateTimeField';
const invalidCls = '!border-critical ring-3 ring-critical/15';
export function Textarea({ className, ...p }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={clsx(control, 'w-full min-h-[84px] py-2 leading-snug', p['aria-invalid'] && invalidCls, className)} {...p} />;
}

export function Segmented<T extends string>({ value, onChange, options, label, dark, touch }: { value: T; onChange: (v: T) => void; options: { value: T; label: string; /** Shown as a count pill after the label. */ count?: number }[]; label: string; dark?: boolean; /** 44 px targets for the field app */ touch?: boolean }) {
  return (
    <div role="radiogroup" aria-label={label} className={clsx('inline-flex rounded-lg p-0.5', dark ? 'bg-white/10' : 'bg-[#e3e8ee]')}>
      {options.map((o) => (
        <button
          key={o.value}
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={clsx(
            touch ? 'inline-flex h-11 items-center justify-center rounded-md px-4 text-[14px] font-medium transition-colors' : 'inline-flex h-7 items-center justify-center rounded-md px-2.5 text-[12.5px] font-medium transition-colors touchy:h-11',
            value === o.value ? (dark ? 'bg-mint text-navy' : 'bg-surface text-navy shadow-[0_1px_2px_rgba(10,35,66,0.12),0_0_0_1px_rgba(10,35,66,0.08)]') : dark ? 'text-white/70 hover:text-white' : 'text-ink-2 hover:text-ink',
          )}
        >
          {o.label}
          {o.count !== undefined && (
            dark ? <span className="tabular ml-1.5 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-white/15 px-1.5 text-[11.5px] font-semibold">{o.count}</span>
              : <CountPill n={o.count} quiet={o.count === 0} className={clsx('ml-1.5', o.count !== 0 && '!bg-navy !text-white')} />
          )}
        </button>
      ))}
    </div>
  );
}

// ── Dialog (native <dialog>: focus trap, Esc and top-layer for free) ───────

export function Dialog({ open, onClose, title, description, children, footer, width = 520 }: {
  open: boolean; onClose: () => void; title: string; description?: ReactNode; children: ReactNode; footer?: ReactNode; width?: number;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  // Phones: a bottom sheet (slides up from the bottom edge, grab handle, buttons full width in thumb reach).
  // Wider screens: a centred dialog.
  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
      className="sheet mx-0 mb-0 mt-auto max-h-[92dvh] w-full max-w-none rounded-t-2xl bg-surface p-0 text-ink shadow-[var(--shadow-pop)] sm:m-auto sm:max-h-[calc(100dvh-32px)] sm:w-[calc(100vw-32px)] sm:rounded-2xl sm:[max-width:var(--dlg-w)]"
      style={{ ['--dlg-w' as string]: `${width}px` }}
      aria-labelledby="dlg-title"
    >
      {open && (
        // tabIndex -1 + autofocus on the panel: opening does not land focus (and a ring) on the close button,
        // and on phones it does not pop the keyboard. Tab still reaches every control in order.
        <div tabIndex={-1} autoFocus className="flex max-h-[92dvh] flex-col outline-none sm:max-h-[calc(100dvh-32px)]">
          <div aria-hidden="true" className="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-line-strong sm:hidden" />
          <header className="flex items-start justify-between gap-4 border-b border-line px-5 pb-3.5 pt-2.5 sm:py-4">
            <div>
              <h2 id="dlg-title" className="text-[15px] font-semibold">{title}</h2>
              {description && <div className="mt-0.5 text-[13px] text-ink-3">{description}</div>}
            </div>
            <IconButton label="Close" onClick={onClose} className="-mr-1.5 -mt-1 touchy:-mr-3 touchy:-mt-2.5"><IconX /></IconButton>
          </header>
          <div className="overflow-y-auto px-5 py-4">{children}</div>
          {footer && <footer className="flex gap-2 border-t border-line bg-canvas/60 px-5 py-3 pb-[max(12px,env(safe-area-inset-bottom))] max-sm:[&>*]:flex-1 sm:justify-end">{footer}</footer>}
        </div>
      )}
    </dialog>
  );
}

/** Phones and tablets: details open full screen, so they get an app bar with a clear way back
 *  (top-left, where people look for it), plus an optional slot on the right. */
export function BackBar({ label, onBack, children, persistent }: { label: string; onBack: () => void; children?: ReactNode; /** Always shown (the field app has no side panel to fall back to). */ persistent?: boolean }) {
  return (
    <div className={clsx('sticky top-0 z-20 flex h-12 shrink-0 items-center gap-2 border-b border-line bg-surface px-1.5 pt-[env(safe-area-inset-top)]', !persistent && 'lg:hidden')}>
      <button type="button" onClick={onBack} className="inline-flex h-11 items-center gap-1 rounded-lg pl-1.5 pr-3 text-[14px] font-medium text-navy active:bg-canvas">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m15 18-6-6 6-6" /></svg>
        {label}
      </button>
      {children && <div className="ml-auto flex items-center gap-1 pr-1">{children}</div>}
    </div>
  );
}
