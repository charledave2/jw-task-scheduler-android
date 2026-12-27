import React, { useEffect } from 'react';
import {
  AlertCircle,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CloudOff,
  Search,
  Trophy,
  Users,
} from 'lucide-react';

export const BrandMark: React.FC<{ size?: number; className?: string }> = ({ size = 32, className = '' }) => (
  <div
    className={`inline-flex items-center justify-center shrink-0 rounded-[22%] bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)] ${className}`}
    style={{ width: size, height: size }}
    aria-hidden="true"
  >
    <svg viewBox="0 0 108 108" className="w-full h-full" fill="none">
      <path
        fill="currentColor"
        fillRule="evenodd"
        d="M39,32H65L77,44V51Q69,47 61,52Q54,56 53,64Q52,70 55,76H39Q32,76 32,69V39Q32,32 39,32Z M40,47H61V50H40Z M40,55H53V58H40Z M40,63H49V66H40Z M65,35L73,43H68Q65,43 65,40Z"
      />
      <path
        stroke="currentColor"
        strokeWidth="4.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M42,28V37 M57,28V37"
      />
      <path
        fill="currentColor"
        fillRule="evenodd"
        d="M83,67A14,14 0,1 1,55 67A14,14 0,1 1,83 67Z M61.5,67L64,64.5L67,67.5L74.5,60L77,62.5L67,72.5Z"
      />
    </svg>
  </div>
);

export type ButtonVariant = 'primary' | 'tonal' | 'outlined' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md';

export const Button: React.FC<
  React.ButtonHTMLAttributes<HTMLButtonElement> & {
    variant?: ButtonVariant;
    size?: ButtonSize;
  }
> = ({ variant = 'primary', size = 'md', className = '', type = 'button', ...props }) => {
  const sizeClass =
    size === 'sm'
      ? 'h-9 px-3.5 text-xs gap-1.5 rounded-lg'
      : 'h-11 lg:h-10 px-4 text-sm gap-2 rounded-lg';

  const variantClass =
    variant === 'primary'
      ? 'bg-[var(--md-primary)] text-[var(--md-on-primary)] hover:brightness-95 active:scale-[0.99]'
      : variant === 'tonal'
        ? 'bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)] hover:brightness-95 active:scale-[0.99]'
        : variant === 'outlined'
          ? 'bg-transparent border border-[var(--md-outline-variant)] text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container)] dark:hover:bg-[var(--md-surface-container-high)]'
          : variant === 'danger'
            ? 'bg-transparent text-[var(--md-error)] hover:bg-[var(--md-error-container)]/50'
            : 'bg-transparent text-[var(--md-primary)] hover:bg-[var(--md-secondary-container)]/55';

  return (
    <button
      type={type}
      className={`inline-flex items-center justify-center font-semibold whitespace-nowrap shrink-0 transition-all duration-150 disabled:opacity-45 disabled:pointer-events-none focus-visible:outline-2 focus-visible:outline-[var(--md-primary)] ${sizeClass} ${variantClass} ${className}`}
      {...props}
    />
  );
};

export const SegmentedTabs = <T extends string>({
  items,
  value,
  onChange,
  fullWidth = false,
}: {
  items: ReadonlyArray<{ id: T; label: string; icon?: React.ReactNode }>;
  value: T;
  onChange: (next: T) => void;
  fullWidth?: boolean;
}) => (
  <div
    role="tablist"
    className={`inline-flex items-center gap-1 p-1 rounded-xl bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)]/45 ${
      fullWidth ? 'w-full' : ''
    }`}
  >
    {items.map((item) => {
      const active = value === item.id;
      return (
        <button
          key={item.id}
          type="button"
          role="tab"
          aria-selected={active}
          onClick={() => onChange(item.id)}
          className={`inline-flex items-center justify-center gap-1.5 px-3.5 h-9 rounded-lg text-xs font-semibold transition-all duration-150 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[var(--md-primary)] ${
            fullWidth ? 'flex-1' : ''
          } ${
            active
              ? 'bg-[var(--md-surface-container-lowest)] dark:bg-[var(--md-surface-container-high)] text-[var(--md-on-surface)] shadow-xs'
              : 'text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)]'
          }`}
        >
          {item.icon}
          <span>{item.label}</span>
        </button>
      );
    })}
  </div>
);

export const ProgressIndicator: React.FC<{ size?: number; label?: string }> = ({ size = 40, label }) => {
  const contained = size >= 32;
  const strokeSize = contained ? size - 14 : size;
  return (
    <div
      className={`inline-flex items-center justify-center rounded-full shrink-0 ${
        contained ? 'bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)]' : 'text-current'
      }`}
      style={{ width: size, height: size }}
      role="status"
      aria-label={label || 'Loading'}
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        className="animate-spin"
        style={{ width: strokeSize, height: strokeSize }}
      >
        <circle cx="12" cy="12" r="9.5" stroke="currentColor" strokeOpacity="0.22" strokeWidth={contained ? 2.6 : 2.4} />
        <path
          d="M21.5 12a9.5 9.5 0 0 0-9.5-9.5"
          stroke="currentColor"
          strokeWidth={contained ? 2.6 : 2.4}
          strokeLinecap="round"
        />
      </svg>
    </div>
  );
};

export const Avatar: React.FC<{ name: string; size?: number; photo?: string | null; className?: string }> = ({
  name,
  size = 40,
  photo,
  className = '',
}) => {
  const initial = name.trim().charAt(0).toUpperCase() || '?';
  return (
    <div
      className={`inline-flex items-center justify-center shrink-0 rounded-full overflow-hidden bg-[var(--md-secondary-container)] text-[var(--md-primary)] font-semibold select-none ${className}`}
      style={{ width: size, height: size, fontSize: Math.max(12, Math.round(size * 0.37)) }}
    >
      {photo ? (
        <img src={photo} alt={name || 'Profile photo'} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
      ) : (
        <span>{initial}</span>
      )}
    </div>
  );
};

export const ModalDialog: React.FC<{
  open: boolean;
  onClose: () => void;
  maxWidth?: number;
  children: React.ReactNode;
}> = ({ open, onClose, maxWidth = 480, children }) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="w-full max-h-[88vh] flex flex-col rounded-2xl bg-[var(--md-surface-container-lowest)] dark:bg-[var(--md-surface-container)] text-[var(--md-on-surface)] border border-[var(--md-outline-variant)]/60 shadow-xl overflow-hidden animate-modal-enter"
        style={{ maxWidth }}
      >
        {children}
      </div>
    </div>
  );
};

export const PageIntro: React.FC<{
  title: string;
  description?: string;
  action?: React.ReactNode;
}> = ({ title, description, action }) => (
  <div className="flex flex-wrap items-end justify-between gap-3">
    <div className="min-w-0">
      <h1 className="text-2xl lg:text-[28px] font-semibold text-[var(--md-on-surface)] tracking-tight leading-tight">
        {title}
      </h1>
      {description && (
        <p className="mt-1 text-sm text-[var(--md-on-surface-variant)] leading-relaxed">{description}</p>
      )}
    </div>
    {action && <div className="shrink-0">{action}</div>}
  </div>
);

export const PeriodHeader: React.FC<{
  title: React.ReactNode;
  onPrev: () => void;
  onNext: () => void;
  nextDisabled?: boolean;
  prevLabel?: string;
  nextLabel?: string;
  resetAction?: React.ReactNode;
}> = ({
  title,
  onPrev,
  onNext,
  nextDisabled = false,
  prevLabel = 'Previous',
  nextLabel = 'Next',
  resetAction,
}) => (
  <div className="flex items-center justify-between gap-2 w-full">
    <div className="flex items-center gap-1 min-w-0 flex-1 sm:flex-initial">
      <button
        type="button"
        onClick={onPrev}
        aria-label={prevLabel}
        className="inline-flex items-center justify-center w-9 h-9 rounded-lg hover:bg-[var(--md-surface-container-high)] text-[var(--md-on-surface)] transition-colors focus-visible:outline-2 focus-visible:outline-[var(--md-primary)] shrink-0"
      >
        <ChevronLeft className="w-4 h-4" strokeWidth={1.75} />
      </button>
      <div className="flex-1 sm:flex-initial sm:min-w-[168px] flex justify-center text-center min-w-0">
        {title}
      </div>
      <button
        type="button"
        onClick={onNext}
        disabled={nextDisabled}
        aria-label={nextLabel}
        className="inline-flex items-center justify-center w-9 h-9 rounded-lg hover:bg-[var(--md-surface-container-high)] text-[var(--md-on-surface)] disabled:opacity-35 disabled:pointer-events-none transition-colors focus-visible:outline-2 focus-visible:outline-[var(--md-primary)] shrink-0"
      >
        <ChevronRight className="w-4 h-4" strokeWidth={1.75} />
      </button>
    </div>
    {resetAction && <div className="shrink-0">{resetAction}</div>}
  </div>
);

export const LoadingStatePanel: React.FC<{ title: string; description: string }> = ({ title, description }) => (
  <div className="flex flex-col items-center justify-center text-center gap-3 py-14 px-6">
    <ProgressIndicator size={40} label={title} />
    <p className="text-base font-semibold text-[var(--md-on-surface)]">{title}</p>
    <p className="text-sm text-[var(--md-on-surface-variant)] max-w-sm">{description}</p>
  </div>
);

export const StatePanel: React.FC<{
  icon: 'cloud-off' | 'error' | 'calendar' | 'search' | 'trophy' | 'task-alt' | 'groups';
  title: string;
  description: string;
  isError?: boolean;
  actionLabel?: string | null;
  onAction?: () => void;
}> = ({ icon, title, description, isError = false, actionLabel, onAction }) => {
  const IconComp =
    icon === 'cloud-off'
      ? CloudOff
      : icon === 'error'
        ? AlertCircle
        : icon === 'calendar'
          ? CalendarDays
          : icon === 'search'
            ? Search
            : icon === 'trophy'
              ? Trophy
              : icon === 'task-alt'
                ? CheckCircle2
                : Users;

  return (
    <div className="flex flex-col items-center justify-center text-center gap-3 py-12 px-6 rounded-2xl bg-[var(--md-surface-container-lowest)] dark:bg-[var(--md-surface-container)]/60 border border-[var(--md-outline-variant)]/55">
      <div
        className={`w-11 h-11 rounded-xl inline-flex items-center justify-center ${
          isError
            ? 'bg-[var(--md-error-container)] text-[var(--md-on-error-container)]'
            : 'bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)]'
        }`}
      >
        <IconComp className="w-5 h-5" strokeWidth={1.75} />
      </div>
      <h3 className="text-base font-semibold text-[var(--md-on-surface)]">{title}</h3>
      <p className="text-sm text-[var(--md-on-surface-variant)] max-w-sm leading-relaxed">{description}</p>
      {actionLabel && onAction && (
        <Button onClick={onAction} className="mt-1">
          {actionLabel}
        </Button>
      )}
    </div>
  );
};

export const SectionTitle: React.FC<{ title: string; action?: string; onAction?: () => void }> = ({
  title,
  action,
  onAction,
}) => (
  <div className="flex items-center justify-between pt-2 pb-2.5">
    <h2 className="text-lg font-semibold text-[var(--md-on-surface)] tracking-tight">{title}</h2>
    {action && onAction && (
      <Button variant="ghost" size="sm" onClick={onAction}>
        {action}
      </Button>
    )}
  </div>
);

export const RowCard: React.FC<{
  title: string;
  subtitle?: string;
  trailing?: React.ReactNode;
  icon?: React.ReactNode;
  photoName?: string;
  photo?: string | null;
  onClick?: () => void;
}> = ({ title, subtitle, trailing, icon, photoName, photo, onClick }) => {
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={`w-full text-left flex items-center gap-3.5 px-4 py-3 rounded-xl bg-[var(--md-surface-container-lowest)] dark:bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)]/55 transition-colors ${
        onClick
          ? 'hover:bg-[var(--md-surface-container)] dark:hover:bg-[var(--md-surface-container-high)] cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--md-primary)]'
          : ''
      }`}
    >
      {photoName !== undefined ? (
        <Avatar name={photoName} size={38} photo={photo} />
      ) : icon ? (
        <div className="w-9 h-9 rounded-lg bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)] inline-flex items-center justify-center shrink-0">
          {icon}
        </div>
      ) : null}
      <div className="flex-1 min-w-0">
        <div className="text-sm font-semibold text-[var(--md-on-surface)] truncate">{title}</div>
        {subtitle && (
          <div className="text-xs text-[var(--md-on-surface-variant)] mt-0.5 line-clamp-2">{subtitle}</div>
        )}
      </div>
      {trailing !== undefined ? (
        typeof trailing === 'string' ? (
          <span className="text-xs font-medium text-[var(--md-on-surface-variant)] shrink-0 tabular-nums whitespace-nowrap">
            {trailing}
          </span>
        ) : (
          <div className="shrink-0">{trailing}</div>
        )
      ) : onClick ? (
        <ChevronRight className="w-4 h-4 text-[var(--md-on-surface-variant)] shrink-0" strokeWidth={1.75} />
      ) : null}
    </Tag>
  );
};

export const EmptyCard: React.FC<{ text: string; actionLabel?: string; onAction?: () => void }> = ({
  text,
  actionLabel,
  onAction,
}) => (
  <div className="w-full rounded-xl bg-[var(--md-surface-container-lowest)] dark:bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)]/55 px-5 py-4 flex flex-wrap items-center justify-between gap-3">
    <span className="text-sm text-[var(--md-on-surface-variant)]">{text}</span>
    {actionLabel && onAction && (
      <Button variant="tonal" size="sm" onClick={onAction}>
        {actionLabel}
      </Button>
    )}
  </div>
);

export const MetricCard: React.FC<{ value: string; label: string; hint?: string }> = ({ value, label, hint }) => (
  <div className="min-w-0 rounded-2xl bg-[var(--md-surface-container-lowest)] dark:bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)]/55 p-4">
    <div className="text-xs font-medium text-[var(--md-on-surface-variant)] truncate">{label}</div>
    <div className="mt-1 text-2xl font-semibold text-[var(--md-on-surface)] tabular-nums leading-tight">{value}</div>
    {hint && <div className="mt-1 text-xs text-[var(--md-on-surface-variant)] truncate">{hint}</div>}
  </div>
);

export const FilterButton: React.FC<{
  selected: boolean;
  onClick: () => void;
  children: React.ReactNode;
  disabled?: boolean;
}> = ({ selected, onClick, children, disabled = false }) => (
  <button
    type="button"
    disabled={disabled}
    onClick={onClick}
    className={`inline-flex items-center gap-1.5 px-3 h-9 rounded-lg text-xs border transition-colors whitespace-nowrap shrink-0 disabled:opacity-45 focus-visible:outline-2 focus-visible:outline-[var(--md-primary)] ${
      selected
        ? 'bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)] border-transparent font-semibold'
        : 'bg-[var(--md-surface-container-lowest)] dark:bg-[var(--md-surface-container)] text-[var(--md-on-surface-variant)] border-[var(--md-outline-variant)]/70 hover:bg-[var(--md-surface-container)] hover:text-[var(--md-on-surface)] font-medium'
    }`}
  >
    {children}
  </button>
);

export const AppSwitch: React.FC<{
  checked: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
  ariaLabel?: string;
}> = ({ checked, onChange, disabled = false, ariaLabel }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={ariaLabel}
    disabled={disabled}
    onClick={() => onChange(!checked)}
    className={`relative inline-flex items-center w-11 h-6 rounded-full border-2 transition-colors shrink-0 disabled:opacity-45 focus-visible:outline-2 focus-visible:outline-[var(--md-primary)] ${
      checked
        ? 'bg-[var(--md-primary)] border-[var(--md-primary)]'
        : 'bg-[var(--md-surface-container-highest)] border-[var(--md-outline)]'
    }`}
  >
    <span
      className={`inline-block rounded-full transition-transform duration-150 ${
        checked
          ? 'w-4 h-4 translate-x-5 bg-[var(--md-on-primary)]'
          : 'w-3.5 h-3.5 translate-x-0.5 bg-[var(--md-outline)]'
      }`}
    />
  </button>
);

export const Snackbar: React.FC<{
  message: string | null;
  actionLabel?: string;
  onAction?: () => void;
  onDismiss: () => void;
}> = ({ message, actionLabel, onAction, onDismiss }) => {
  if (!message) return null;
  return (
    <div className="fixed bottom-24 lg:bottom-6 left-1/2 lg:left-[calc(50%+124px)] -translate-x-1/2 z-[60] max-w-[92vw] w-fit min-w-[260px] flex items-center gap-3 px-4 py-3 rounded-xl bg-[#242925] text-[#F1F5F0] dark:bg-[#E2E8E3] dark:text-[#181C19] shadow-lg text-sm">
      <span className="flex-1">{message}</span>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="font-semibold text-[#B0F1C2] dark:text-[#12512E] hover:underline whitespace-nowrap shrink-0"
        >
          {actionLabel}
        </button>
      )}
      <button
        type="button"
        onClick={onDismiss}
        className="text-xs opacity-75 hover:opacity-100 whitespace-nowrap shrink-0"
      >
        Dismiss
      </button>
    </div>
  );
};

export const RadioRow: React.FC<{
  label: string;
  subtitle?: string;
  leading?: React.ReactNode;
  selected: boolean;
  disabled?: boolean;
  onClick: () => void;
}> = ({ label, subtitle, leading, selected, disabled = false, onClick }) => (
  <button
    type="button"
    role="radio"
    aria-checked={selected}
    disabled={disabled}
    onClick={onClick}
    className={`w-full text-left flex items-center gap-3 px-5 py-3 transition-colors disabled:opacity-50 ${
      selected
        ? 'bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)]'
        : 'hover:bg-[var(--md-surface-container)] text-[var(--md-on-surface)]'
    }`}
  >
    {leading && <div className="shrink-0">{leading}</div>}
    <div className="flex-1 min-w-0">
      <div className="text-sm font-medium truncate">{label}</div>
      {subtitle && <div className="text-xs opacity-80 truncate">{subtitle}</div>}
    </div>
    <span
      className={`w-5 h-5 rounded-full border-2 inline-flex items-center justify-center shrink-0 ${
        selected ? 'border-[var(--md-primary)]' : 'border-[var(--md-outline)]'
      }`}
    >
      {selected && <span className="w-2.5 h-2.5 rounded-full bg-[var(--md-primary)]" />}
    </span>
  </button>
);
