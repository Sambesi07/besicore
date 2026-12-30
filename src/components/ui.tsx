import { Calendar, Check, ChevronLeft, ChevronRight, Clock, Minus, Plus, X, type LucideProps } from 'lucide-react';
import {
  useEffect, useId, useLayoutEffect, useRef, useState, type ComponentType, type FormEvent, type HTMLAttributes, type ReactNode,
} from 'react';
import { addMonths, addDays, formatMonth, formatWeekdayDate, formatWeekRange, isISODate, isoWeek, type ISODate, type MonthKey } from '../lib/dates';
import { centsToInput, formatEuro, parseEuro, type Cents } from '../lib/money';
import { dismissToast, useToasts } from '../state/toast';

type Icon = ComponentType<LucideProps>;

export const Glass = ({ className = '', ...props }: HTMLAttributes<HTMLElement>) => <section className={`glass ${className}`} {...props} />;

/** Karte mit einheitlichem Kopf: Icon und Titel links, Kennzahl oder Aktion rechts. */
export function Card({ icon: I, title, href, meta, children, className }: {
  icon?: Icon; title: string; href?: string; meta?: ReactNode; children: ReactNode; className?: string;
}) {
  const id = useId();
  return (
    <Glass aria-labelledby={id} className={className}>
      <header className="card-head">
        {I && <span className="card-icon"><I size={18} strokeWidth={1.9} /></span>}
        <h2 id={id}>{href ? <a className="card-link" href={href}>{title}</a> : title}</h2>
        {meta}
      </header>
      {children}
    </Glass>
  );
}

export const Tile = ({ label, value, tone = '', wide }: { label: string; value: ReactNode; tone?: string; wide?: boolean }) => (
  <Glass className={`tile ${wide ? 'wide' : ''}`}><small>{label}</small><strong className={tone}>{value}</strong></Glass>
);

export const Euro = ({ value, sign }: { value: Cents; sign?: boolean }) => (
  <span className={`num ${value < 0 ? 'danger' : ''}`}>{sign && value > 0 ? '+' : ''}{formatEuro(value)}</span>
);

export function Sheet({ title, onClose, children, footer, onSubmit }: {
  title: string; onClose: () => void; children: ReactNode; footer?: ReactNode; onSubmit?: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useLayoutEffect(() => {
    const el = ref.current!;
    if (!el.open) el.showModal();
    const scroll = document.documentElement.style.overflow;
    document.documentElement.style.overflow = 'hidden';
    return () => { document.documentElement.style.overflow = scroll; el.close(); };
  }, []);
  const submit = (e: FormEvent) => { e.preventDefault(); onSubmit?.(); };
  const inner = (
    <>
      <div className="sheet-body stack">{children}</div>
      {footer && <div className="sheet-foot">{footer}</div>}
    </>
  );
  return (
    <dialog
      ref={ref} className="sheet" aria-labelledby={id}
      onCancel={(e) => { if (e.target === ref.current) { e.preventDefault(); onClose(); } }}
      onMouseDown={(e) => { if (e.target === ref.current) onClose(); }}
    >
      <div className="sheet-head">
        <h2 id={id}>{title}</h2>
        <button type="button" className="icon-btn" aria-label="Schließen" onClick={onClose}><X size={20} /></button>
      </div>
      {onSubmit
        ? <form onSubmit={submit} noValidate style={{ display: 'flex', flexDirection: 'column', minHeight: 0 }}>{inner}</form>
        : inner}
    </dialog>
  );
}

export const Confirm = ({ title, text, action, onConfirm, onClose, children }: {
  title: string; text: string; action: string; onConfirm: () => void; onClose: () => void; children?: ReactNode;
}) => (
  <Sheet title={title} onClose={onClose} footer={
    <>
      <button type="button" className="btn" onClick={onClose}>Abbrechen</button>
      <button type="button" className="btn danger grow" onClick={() => { onConfirm(); onClose(); }}>{action}</button>
    </>
  }>
    <p>{text}</p>
    {children}
  </Sheet>
);

export const Field = ({ label, children, error }: { label: string; children: ReactNode; error?: string | false }) => (
  <label className="field"><span>{label}</span>{children}{error && <em className="error" role="alert" style={{ fontStyle: 'normal' }}>{error}</em>}</label>
);

/** Betragsfeld. Liefert Cent oder null bei ungültiger Eingabe. */
export function MoneyInput({ value, onChange, allowNegative, label, placeholder = '0,00', invalid }: {
  value: string; onChange: (text: string) => void; allowNegative?: boolean; label?: string; placeholder?: string; invalid?: boolean;
}) {
  return (
    <span className="money">
      {allowNegative && (
        // Die iPhone-Zifferntastatur hat kein Minuszeichen.
        <button type="button" className="btn" aria-label="Vorzeichen wechseln" aria-pressed={value.startsWith('-')}
          onClick={() => onChange(value.startsWith('-') ? value.slice(1) : `-${value}`)}>±</button>
      )}
      <input className="input" inputMode="decimal" autoComplete="off" enterKeyHint="done" aria-label={label} placeholder={placeholder}
        aria-invalid={invalid || undefined} value={value} onChange={(e) => onChange(e.target.value)} />
      <i style={{ pointerEvents: 'none' }} aria-hidden="true">€</i>
    </span>
  );
}
export const moneyText = (c: Cents | null | undefined) => (c == null ? '' : centsToInput(c));
export const readMoney = parseEuro;

const openPicker = (el: HTMLInputElement) => { try { el.showPicker?.(); } catch { /* iOS öffnet die Auswahl selbst */ } };

/** Datumsfeld: Systemauswahl, aber unabhängig von der Browsersprache immer deutsch beschriftet. */
export function DateInput({ value, onChange, max, min, label, empty = 'Kein Datum', compact }: {
  value: ISODate | ''; onChange: (d: ISODate) => void; max?: ISODate; min?: ISODate; label?: string; empty?: string; compact?: boolean;
}) {
  return (
    <span className={`picker ${compact ? 'btn' : 'input'}`}>
      <Calendar size={17} aria-hidden="true" />
      <span className="clip">{value ? formatWeekdayDate(value) : empty}</span>
      <input type="date" aria-label={label} value={value} max={max ?? '2199-12-31'} min={min ?? '2000-01-01'} onClick={(e) => openPicker(e.currentTarget)}
        onChange={(e) => {
          const v = e.target.value;
          if (isISODate(v) && v >= (min ?? '2000-01-01') && v <= (max ?? '2199-12-31')) onChange(v);
        }} />
    </span>
  );
}
export const TimeInput = ({ value, onChange, label, empty = 'Keine Uhrzeit' }: { value: string; onChange: (t: string) => void; label?: string; empty?: string }) => (
  <span className="picker input">
    <Clock size={17} aria-hidden="true" />
    <span className="clip">{value ? `${value} Uhr` : empty}</span>
    <input type="time" aria-label={label} value={value} onClick={(e) => openPicker(e.currentTarget)} onChange={(e) => onChange(e.target.value)} />
  </span>
);

export function Segmented<T extends string>({ value, onChange, options, label, stacked }: {
  value: T; onChange: (v: T) => void; options: { value: T; label: string; icon?: Icon }[]; label: string; stacked?: boolean;
}) {
  const move = (step: number) => {
    const i = options.findIndex((o) => o.value === value);
    onChange(options[(i + step + options.length) % options.length].value);
  };
  return (
    <div className={`segmented ${stacked ? 'stacked' : ''}`} role="radiogroup" aria-label={label}
      onKeyDown={(e) => {
        const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
        if (!step) return;
        e.preventDefault();
        move(step);
        const box = e.currentTarget;
        requestAnimationFrame(() => box.querySelector<HTMLElement>('[aria-checked="true"]')?.focus());
      }}>
      {options.map(({ value: v, label: l, icon: I }) => (
        <button key={v} type="button" role="radio" aria-checked={v === value} tabIndex={v === value ? 0 : -1} onClick={() => onChange(v)}>
          {I && <I size={17} strokeWidth={1.9} />}{l}
        </button>
      ))}
    </div>
  );
}

export const Chip = ({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) => (
  <button type="button" className="chip" aria-pressed={on} onClick={onClick}>{children}</button>
);

export const Switch = ({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) => (
  <button type="button" role="switch" className="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)} />
);

export const CheckCircle = ({ on, onClick, label }: { on: boolean; onClick: () => void; label: string }) => (
  <button type="button" role="checkbox" className="check" aria-checked={on} aria-label={label} onClick={onClick}>
    <span>{on && <Check size={15} strokeWidth={3} />}</span>
  </button>
);

/** Ganze Zeile als Ankreuzfeld */
export const CheckRow = ({ on, onChange, children }: { on: boolean; onChange: (v: boolean) => void; children: ReactNode }) => (
  <button type="button" role="checkbox" aria-checked={on} className="check-row" onClick={() => onChange(!on)}>
    <span className={`check ${on ? 'on' : ''}`} style={{ margin: '0 -4px 0 -10px' }}><span>{on && <Check size={15} strokeWidth={3} />}</span></span>
    <span className="grow">{children}</span>
  </button>
);

export const NumberStepper = ({ value, onChange, min, max, label }: { value: number; onChange: (n: number) => void; min: number; max: number; label: string }) => (
  <div className="stepper" role="group" aria-label={label}>
    <button type="button" className="icon-btn" aria-label={`${label} verringern`} disabled={value <= min} onClick={() => onChange(value - 1)}><Minus size={18} /></button>
    <b aria-live="polite">{value}</b>
    <button type="button" className="icon-btn" aria-label={`${label} erhöhen`} disabled={value >= max} onClick={() => onChange(value + 1)}><Plus size={18} /></button>
  </div>
);

const Period = ({ onStep, children, unit, maxed }: { onStep: (n: number) => void; children: ReactNode; unit: string; maxed?: boolean }) => (
  <div className="period">
    <button type="button" className="icon-btn" aria-label={`${unit} zurück`} onClick={() => onStep(-1)}><ChevronLeft size={20} /></button>
    <span aria-live="polite">{children}</span>
    <button type="button" className="icon-btn" aria-label={`${unit} vor`} disabled={maxed} onClick={() => onStep(1)}><ChevronRight size={20} /></button>
  </div>
);
export const MonthStepper = ({ value, onChange, max }: { value: MonthKey; onChange: (m: MonthKey) => void; max?: MonthKey }) => (
  <Period unit="Monat" maxed={!!max && value >= max} onStep={(n) => onChange(addMonths(value, n))}>{formatMonth(value)}</Period>
);
export const WeekStepper = ({ value, onChange, max }: { value: ISODate; onChange: (d: ISODate) => void; max?: ISODate }) => (
  <Period unit="Woche" maxed={!!max && value >= max} onStep={(n) => onChange(addDays(value, 7 * n))}>
    KW {isoWeek(value).week}<small>{formatWeekRange(value)}</small>
  </Period>
);

export const Bar = ({ used, total, label }: { used: number; total: number; label: string }) => {
  const share = total > 0 ? Math.min(1, used / total) : used > 0 ? 1 : 0;
  return (
    <div className={`bar ${used > total ? 'over' : ''}`} role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(share * 100)}>
      <i style={{ transform: `scaleX(${share})` }} />
    </div>
  );
};

export function Toasts() {
  const list = useToasts((s) => s.list);
  const ref = useRef<HTMLDivElement>(null);
  // Als Popover liegt die Meldung auch über geöffneten Dialogen.
  useEffect(() => {
    const el = ref.current;
    if (!el?.showPopover) return;
    if (el.matches(':popover-open')) el.hidePopover();
    if (list.length) el.showPopover();
  }, [list]);
  return (
    <div ref={ref} className="toasts" popover="manual" role="status" style={list.length ? undefined : { display: 'none' }}>
      {list.map((t) => (
        <div key={t.id} className={`toast ${t.error ? 'error' : ''}`}>
          <span>{t.text}</span>
          {t.undo && <button type="button" onClick={() => { t.undo!(); dismissToast(t.id); }}>{t.actionLabel ?? 'Rückgängig'}</button>}
        </div>
      ))}
    </div>
  );
}

/** Entprellter Zustand für Formulare in Dialogen */
export function useForm<T extends object>(initial: T) {
  const [form, setForm] = useState(initial);
  return [form, (patch: Partial<T>) => setForm((f) => ({ ...f, ...patch }))] as const;
}
