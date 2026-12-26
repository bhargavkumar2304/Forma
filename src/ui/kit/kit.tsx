/** FORMA's shared interface parts. Screens compose these; they never restyle them. */
import { ArrowLeft, Award, Check, ClipboardCheck, Dumbbell, Egg, Feather, Flag, Flame, Footprints, Layers, Milestone, Minus, Moon, NotebookPen, Pencil, Plus, Scale, Sunrise, Target, Timer, TrendingUp, Trophy, Weight, X, ArrowUp, ChevronsUp, type LucideIcon } from 'lucide-react';
import { useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type CSSProperties, type ReactNode } from 'react';
import { dismissCelebration, useApp } from '@/state/store';
import { useBackHandler } from '../back';
import { back, href } from '../router';
import s from './kit.module.css';

export { s as kit };
export const cx = (...parts: Array<string | false | null | undefined>): string => parts.filter(Boolean).join(' ');

// ───────────────────────────────────────────────────────────── page

export function Screen(props: { eyebrow?: ReactNode; title?: ReactNode; right?: ReactNode; onBack?: (() => void) | true; bare?: boolean; children: ReactNode; testId?: string }) {
  const { eyebrow, title, right, onBack, bare, children, testId } = props;
  return (
    <main className={cx(s.screen, bare && s.screenBare)} data-testid={testId}>
      {(title || eyebrow || right || onBack) && (
        <header className={s.head}>
          <div className={cx(s.row, s.grow)}>
            {onBack && <IconButton label="Back" onClick={onBack === true ? () => back() : onBack} icon={ArrowLeft} style={{ marginLeft: -10 }} />}
            <div className={s.headText}>
              {eyebrow && <p className="t-label">{eyebrow}</p>}
              {title && <h1 className={cx('t-h1', s.headTitle)}>{title}</h1>}
            </div>
          </div>
          {right && <div className={s.headRight}>{right}</div>}
        </header>
      )}
      {children}
    </main>
  );
}

export function Panel(props: { children: ReactNode; tone?: 'flat' | 'raised' | 'volt'; ticks?: boolean; onClick?: () => void; className?: string; style?: CSSProperties; label?: string; testId?: string }) {
  const { children, tone, ticks, onClick, className, style, label, testId } = props;
  const cls = cx(s.panel, tone === 'flat' && s.panelFlat, tone === 'raised' && s.panelRaised, tone === 'volt' && s.panelVolt, ticks && s.ticks, onClick && s.panelButton, className);
  if (onClick) {
    return (
      <button type="button" className={cls} style={style} onClick={onClick} aria-label={label} data-testid={testId}>
        {children}
      </button>
    );
  }
  return (
    <section className={cls} style={style} aria-label={label} data-testid={testId}>
      {children}
    </section>
  );
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className={s.sectionTitle}>
      <h2 className="t-h3">{children}</h2>
      {action}
    </div>
  );
}

// ───────────────────────────────────────────────────────────── buttons

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'default' | 'primary' | 'quiet' | 'danger';
  size?: 'sm' | 'md' | 'lg';
  block?: boolean;
  icon?: LucideIcon;
  iconRight?: LucideIcon;
}

export function Button({ variant = 'default', size = 'md', block, icon: Icon, iconRight: IconRight, className, children, type, ...rest }: ButtonProps) {
  const px = size === 'sm' ? 15 : 18;
  return (
    <button type={type ?? 'button'} className={cx(s.btn, variant === 'primary' && s.btnPrimary, variant === 'quiet' && s.btnQuiet, variant === 'danger' && s.btnDanger, size === 'sm' && s.btnSm, size === 'lg' && s.btnLg, block && s.btnBlock, className)} {...rest}>
      {Icon && <Icon size={px} strokeWidth={2.2} aria-hidden />}
      {children}
      {IconRight && <IconRight size={px} strokeWidth={2.2} aria-hidden />}
    </button>
  );
}

export function LinkButton({ to, children, variant = 'default', block, icon: Icon, iconRight: IconRight, size = 'md' }: { to: string; children: ReactNode; variant?: ButtonProps['variant']; block?: boolean; icon?: LucideIcon; iconRight?: LucideIcon; size?: ButtonProps['size'] }) {
  return (
    <a href={href(to)} className={cx(s.btn, variant === 'primary' && s.btnPrimary, variant === 'quiet' && s.btnQuiet, size === 'sm' && s.btnSm, size === 'lg' && s.btnLg, block && s.btnBlock)}>
      {Icon && <Icon size={18} strokeWidth={2.2} aria-hidden />}
      {children}
      {IconRight && <IconRight size={18} strokeWidth={2.2} aria-hidden />}
    </a>
  );
}

export function IconButton({ icon: Icon, label, lined, size = 20, className, ...rest }: { icon: LucideIcon; label: string; lined?: boolean; size?: number } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" aria-label={label} title={label} className={cx(s.iconBtn, lined && s.iconBtnLined, className)} {...rest}>
      <Icon size={size} strokeWidth={2} aria-hidden />
    </button>
  );
}

// ───────────────────────────────────────────────────────────── choices

export function Chip({ active, onClick, children, icon: Icon }: { active?: boolean; onClick?: () => void; children: ReactNode; icon?: LucideIcon }) {
  if (!onClick) return <span className={cx(s.chip, s.chipStatic)}>{children}</span>;
  return (
    <button type="button" className={cx(s.chip, active && s.chipActive)} aria-pressed={active ?? false} onClick={onClick}>
      {Icon && <Icon size={14} aria-hidden />}
      {children}
    </button>
  );
}

export function Tag({ children, color }: { children: ReactNode; color?: string }) {
  return (
    <span className={cx(s.chip, s.chipStatic)} style={color ? { color, borderColor: `color-mix(in srgb, ${color} 40%, transparent)` } : undefined}>
      {children}
    </span>
  );
}

export function Segmented<T extends string | number>({ options, value, onChange, label }: { options: ReadonlyArray<{ value: T; label: ReactNode }>; value: T; onChange: (value: T) => void; label: string }) {
  return (
    <div className={s.seg} role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button key={String(o.value)} type="button" role="radio" aria-checked={o.value === value} className={cx(s.segItem, o.value === value && s.segItemActive)} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Choice({ active, onClick, title, detail, leading, multi }: { active: boolean; onClick: () => void; title: ReactNode; detail?: ReactNode; leading?: ReactNode; multi?: boolean }) {
  return (
    <button type="button" role={multi ? 'checkbox' : 'radio'} aria-checked={active} className={cx(s.choice, active && s.choiceActive)} onClick={onClick}>
      {leading}
      <span className={s.choiceBody}>
        <span className={s.choiceTitle}>{title}</span>
        {detail && <span className={s.choiceDetail}>{detail}</span>}
      </span>
      <span className={s.choiceMark} style={multi ? { borderRadius: 6 } : undefined} aria-hidden>
        {active && <Check size={14} strokeWidth={3} />}
      </span>
    </button>
  );
}

// ───────────────────────────────────────────────────────────── fields

export function Field({ label, hint, children }: { label: ReactNode; hint?: ReactNode; children: ReactNode }) {
  return (
    <label className={s.field}>
      <span className="t-label">{label}</span>
      {children}
      {hint && <span className={s.fieldHint}>{hint}</span>}
    </label>
  );
}

/** A number box that lets the user type freely and only reports valid numbers. */
export function NumberInput({ value, onChange, unit, min, max, step = 1, placeholder, label, testId }: { value: number | null; onChange: (value: number | null) => void; unit?: string; min?: number; max?: number; step?: number; placeholder?: string; label?: string; testId?: string }) {
  const [text, setText] = useState(value === null ? '' : String(value));
  const last = useRef(value);
  useEffect(() => {
    if (value !== last.current) {
      last.current = value;
      setText(value === null ? '' : String(value));
    }
  }, [value]);
  return (
    <span className={s.inputWrap}>
      <input
        className={s.input}
        type="text"
        inputMode={step < 1 ? 'decimal' : 'numeric'}
        value={text}
        placeholder={placeholder}
        aria-label={label}
        data-testid={testId}
        style={unit ? { paddingRight: 44 } : undefined}
        onChange={(e) => {
          const raw = e.target.value.replace(',', '.');
          if (!/^\d*\.?\d*$/.test(raw)) return;
          setText(raw);
          const n = raw === '' || raw === '.' ? null : Number(raw);
          last.current = n;
          onChange(n);
        }}
        onBlur={() => {
          if (value === null) return;
          const clamped = Math.min(max ?? Infinity, Math.max(min ?? -Infinity, value));
          if (clamped !== value) onChange(clamped);
          setText(String(clamped));
          last.current = clamped;
        }}
      />
      {unit && <span className={s.inputUnit}>{unit}</span>}
    </span>
  );
}

export function TextInput({ value, onChange, placeholder, label, testId }: { value: string; onChange: (value: string) => void; placeholder?: string; label?: string; testId?: string }) {
  return <input className={s.input} type="text" value={value} placeholder={placeholder} aria-label={label} data-testid={testId} onChange={(e) => onChange(e.target.value)} style={{ fontWeight: 500 }} />;
}

/** − value + with a typeable centre. */
export function Stepper({ value, onChange, step = 1, min = 0, max = 9999, unit, label, decimals = 0, testId }: { value: number; onChange: (value: number) => void; step?: number; min?: number; max?: number; unit?: string; label: string; decimals?: number; testId?: string }) {
  const fix = (n: number): number => Number(Math.min(max, Math.max(min, n)).toFixed(Math.max(decimals, 2)));
  const [text, setText] = useState<string | null>(null);
  const shown = text ?? (Number.isInteger(value) ? String(value) : value.toFixed(decimals || 1));
  return (
    <div className={s.stepper} data-testid={testId}>
      <button type="button" className={s.stepperBtn} aria-label={`Less ${label}`} disabled={value <= min} onClick={() => onChange(fix(value - step))}>
        <Minus size={18} aria-hidden />
      </button>
      <div className={s.stepperValue}>
        <input
          className={s.stepperInput}
          type="text"
          inputMode={decimals > 0 ? 'decimal' : 'numeric'}
          aria-label={label}
          value={shown}
          style={{ width: `${Math.max(2, shown.length) + 0.6}ch` }}
          onFocus={(e) => e.target.select()}
          onChange={(e) => {
            const raw = e.target.value.replace(',', '.');
            if (!/^\d*\.?\d*$/.test(raw)) return;
            setText(raw);
            if (raw !== '' && raw !== '.') onChange(fix(Number(raw)));
          }}
          onBlur={() => setText(null)}
        />
        {unit && <span className={s.statUnit}>{unit}</span>}
      </div>
      <button type="button" className={s.stepperBtn} aria-label={`More ${label}`} disabled={value >= max} onClick={() => onChange(fix(value + step))}>
        <Plus size={18} aria-hidden />
      </button>
    </div>
  );
}

// ───────────────────────────────────────────────────────────── readouts

export function Stat({ label, value, unit, sub, color, size }: { label: ReactNode; value: ReactNode; unit?: ReactNode; sub?: ReactNode; color?: string; size?: string }) {
  return (
    <div className={s.stat}>
      <span className="t-label">{label}</span>
      <span className={cx('t-num', s.statValue)} style={{ color, fontSize: size }}>
        {value}
        {unit && <span className={s.statUnit}>{unit}</span>}
      </span>
      {sub && <span className={s.statSub}>{sub}</span>}
    </div>
  );
}

export function Bar({ value, color, height }: { value: number; color?: string; height?: number }) {
  return (
    <div className={s.bar} style={height ? { height } : undefined} role="presentation">
      <div className={s.barFill} style={{ width: `${Math.max(0, Math.min(1, value)) * 100}%`, background: color }} />
    </div>
  );
}

export function Ring({ value, size = 96, stroke = 8, color = 'var(--volt)', track = 'var(--surface-3)', children, label }: { value: number; size?: number; stroke?: number; color?: string; track?: string; children?: ReactNode; label?: string }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(1, value));
  return (
    <div className={s.ring} style={{ width: size, height: size }} role={label ? 'img' : undefined} aria-label={label}>
      <svg width={size} height={size} aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={track} strokeWidth={stroke} />
        <circle className={s.ringArc} cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - v)} />
      </svg>
      {children && <div className={s.ringCenter}>{children}</div>}
    </div>
  );
}

/** label ⊢────⊣ value, like a dimension on a drawing. */
export function Dim({ label, value }: { label: ReactNode; value: ReactNode }) {
  return (
    <div className={s.dim}>
      <span className="t-label">{label}</span>
      <span className={s.dimLine} aria-hidden />
      <span className={s.dimValue}>{value}</span>
    </div>
  );
}

export function Note({ children, tone, icon: Icon }: { children: ReactNode; tone?: 'warn' | 'danger'; icon?: LucideIcon }) {
  return (
    <div className={cx(s.note, tone === 'warn' && s.noteWarn, tone === 'danger' && s.noteDanger)} role={tone ? 'alert' : undefined}>
      {Icon && <Icon size={17} className={s.noteIcon} aria-hidden />}
      <div>{children}</div>
    </div>
  );
}

export function Empty({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className={s.empty}>
      <p className="t-h3">{title}</p>
      {children && <p className="t-small" style={{ maxWidth: 320 }}>{children}</p>}
      {action}
    </div>
  );
}

// ───────────────────────────────────────────────────────────── sheet

export function Sheet({ open, onClose, title, eyebrow, children, testId }: { open: boolean; onClose: () => void; title: ReactNode; eyebrow?: ReactNode; children: ReactNode; testId?: string }) {
  const id = useId();
  const ref = useRef<HTMLDivElement>(null);
  // Kept in a ref so that a new callback identity does not re-run the effect and steal focus.
  const close = useRef(onClose);
  close.current = onClose;
  useBackHandler(open, () => close.current());
  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') close.current();
    };
    document.addEventListener('keydown', onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    ref.current?.focus();
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
      previous?.focus?.();
    };
  }, [open]);
  if (!open) return null;
  return (
    <div className={s.backdrop} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={s.sheet} role="dialog" aria-modal="true" aria-labelledby={id} tabIndex={-1} ref={ref} data-testid={testId} style={{ outline: 'none' }}>
        <div className={s.sheetHead}>
          <div className={s.headText}>
            {eyebrow && <p className="t-label">{eyebrow}</p>}
            <h2 id={id} className="t-h2">
              {title}
            </h2>
          </div>
          <IconButton icon={X} label="Close" onClick={onClose} />
        </div>
        <div className={s.sheetBody}>{children}</div>
      </div>
    </div>
  );
}

// ───────────────────────────────────────────────────────────── chrome

export function TabBar({ tabs, active }: { tabs: ReadonlyArray<{ id: string; label: string; icon: LucideIcon }>; active: string }) {
  return (
    <nav className={s.tabbar} aria-label="Main">
      <div className={s.tabbarInner}>
        {tabs.map((t) => (
          <a key={t.id} href={href(t.id)} className={cx(s.tab, active === t.id && s.tabActive)} aria-current={active === t.id ? 'page' : undefined} data-testid={`tab-${t.id}`}>
            <t.icon size={21} strokeWidth={active === t.id ? 2.3 : 1.9} aria-hidden />
            <span>{t.label}</span>
          </a>
        ))}
      </div>
    </nav>
  );
}

const ACHIEVEMENT_ICONS: Record<string, LucideIcon> = { pencil: Pencil, layers: Layers, flame: Flame, sunrise: Sunrise, feather: Feather, dumbbell: Dumbbell, trophy: Trophy, stairs: ChevronsUp, 'arrow-up': ArrowUp, timer: Timer, weight: Weight, scale: Scale, clipboard: ClipboardCheck, trending: TrendingUp, egg: Egg, target: Target, notebook: NotebookPen, footprints: Footprints, moon: Moon, flag: Flag, milestone: Milestone };

export function AchievementIcon({ name, size = 20 }: { name?: string; size?: number }) {
  const Icon = (name && ACHIEVEMENT_ICONS[name]) || Award;
  return <Icon size={size} strokeWidth={2.1} aria-hidden />;
}

export function Overlays() {
  const toast = useApp((st) => st.toast);
  const celebrations = useApp((st) => st.celebrations);
  const shown = celebrations.slice(0, 3);
  useEffect(() => {
    if (shown.length === 0) return;
    const first = shown[0];
    if (!first) return;
    const timer = setTimeout(() => dismissCelebration(first.id), 4200);
    return () => clearTimeout(timer);
  }, [shown]);
  return (
    <>
      <div className={s.celebrate} aria-live="polite">
        {shown.map((c) => (
          <button key={c.id} type="button" className={s.celebrateCard} onClick={() => dismissCelebration(c.id)} data-testid="celebration">
            <span className={s.celebrateIcon}>{c.kind === 'level' ? <ChevronsUp size={22} aria-hidden /> : <AchievementIcon name={c.kind === 'quest' ? 'target' : c.icon} size={22} />}</span>
            <span className={s.grow} style={{ display: 'grid', gap: 2 }}>
              <span className="t-label" style={{ color: 'var(--volt)' }}>
                {c.kind === 'achievement' ? 'Achievement' : c.kind === 'level' ? 'Level up' : c.kind === 'chain' ? 'New exercise unlocked' : 'Weekly goal done'}
                {c.xp ? ` · +${c.xp} XP` : ''}
              </span>
              <span className="t-h3">{c.title}</span>
              <span className="t-small">{c.detail}</span>
            </span>
          </button>
        ))}
      </div>
      {toast && (
        <div className={s.toast} role="status" key={toast.id}>
          {toast.text}
        </div>
      )}
    </>
  );
}
