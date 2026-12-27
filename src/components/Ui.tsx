import React, { useEffect } from 'react';
import { ChevronLeft, ChevronRight, CloudOff, AlertCircle, CalendarDays, Search, Trophy, CheckCircle2, Users } from 'lucide-react';

export const BrandMark: React.FC<{ size?: number; className?: string }> = ({ size = 32, className = '' }) => (
  <div
    className={`inline-flex items-center justify-center shrink-0 rounded-[28%] bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)] ${className}`}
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

export const ProgressIndicator: React.FC<{ size?: number; label?: string }> = ({ size = 44, label }) => {
  const contained = size >= 32;
  const strokeSize = contained ? size - 14 : size;
  return (
    <div
      className={`inline-flex items-center justify-center rounded-full ${
        contained ? 'bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)]' : 'text-[var(--md-primary)]'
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
        <circle cx="12" cy="12" r="9.5" stroke="currentColor" strokeOpacity="0.2" strokeWidth={contained ? 2.8 : 2.4} />
        <path
          d="M21.5 12a9.5 9.5 0 0 0-9.5-9.5"
          stroke="currentColor"
          strokeWidth={contained ? 2.8 : 2.4}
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
      className={`inline-flex items-center justify-center shrink-0 rounded-full overflow-hidden bg-[var(--md-secondary-container)] text-[var(--md-primary)] font-bold select-none ${className}`}
      style={{ width: size, height: size, fontSize: Math.max(12, Math.round(size * 0.36)) }}
    >
      {photo ? (
        <img src={photo} alt={name || 'Profile photo'} className="w-full h-full object-cover" />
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
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="w-full max-h-[88vh] flex flex-col rounded-[28px] bg-[var(--md-surface-container-high)] text-[var(--md-on-surface)] overflow-hidden"
        style={{ maxWidth }}
      >
        {children}
      </div>
    </div>
  );
};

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
  <div className="flex flex-wrap items-center justify-between gap-2 w-full">
    <div className="flex items-center flex-1 min-w-[200px]">
      <button
        type="button"
        onClick={onPrev}
        aria-label={prevLabel}
        className="inline-flex items-center justify-center w-10 h-10 rounded-full hover:bg-[var(--md-surface-container-high)] text-[var(--md-on-surface)] transition-colors focus-visible:outline-2 focus-visible:outline-[var(--md-primary)]"
      >
        <ChevronLeft className="w-5 h-5" />
      </button>
      <div className="flex-1 flex justify-center text-center min-w-0">{title}</div>
      <button
        type="button"
        onClick={onNext}
        disabled={nextDisabled}
        aria-label={nextLabel}
        className="inline-flex items-center justify-center w-10 h-10 rounded-full hover:bg-[var(--md-surface-container-high)] text-[var(--md-on-surface)] disabled:opacity-35 disabled:pointer-events-none transition-colors focus-visible:outline-2 focus-visible:outline-[var(--md-primary)]"
      >
        <ChevronRight className="w-5 h-5" />
      </button>
    </div>
    {resetAction && <div className="shrink-0">{resetAction}</div>}
  </div>
);

export const LoadingStatePanel: React.FC<{ title: string; description: string }> = ({ title, description }) => (
  <div className="flex flex-col items-center justify-center text-center gap-3 py-12 px-6">
    <ProgressIndicator size={44} label={title} />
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
    <div className="flex flex-col items-center justify-center text-center gap-3 py-10 px-6">
      <div
        className={`w-12 h-12 rounded-2xl inline-flex items-center justify-center ${
          isError
            ? 'bg-[var(--md-error-container)] text-[var(--md-on-error-container)]'
            : 'bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)]'
        }`}
      >
        <IconComp className="w-6 h-6" />
      </div>
      <h3 className="text-base font-semibold text-[var(--md-on-surface)]">{title}</h3>
      <p className="text-sm text-[var(--md-on-surface-variant)] max-w-sm">{description}</p>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="mt-1 px-5 py-2.5 rounded-full text-sm font-semibold bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)] hover:brightness-95 transition-all"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
};

export const SectionTitle: React.FC<{ title: string; action?: string; onAction?: () => void }> = ({
  title,
  action,
  onAction,
}) => (
  <div className="flex items-center justify-between pt-5 pb-2">
    <h2 className="text-base font-bold text-[var(--md-on-surface)]">{title}</h2>
    {action && onAction && (
      <button
        type="button"
        onClick={onAction}
        className="px-2.5 py-1.5 rounded-full text-sm font-medium text-[var(--md-primary)] hover:bg-[var(--md-secondary-container)]/50 transition-colors whitespace-nowrap shrink-0"
      >
        {action}
      </button>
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
      className={`w-full text-left flex items-center gap-3 px-4 py-3.5 rounded-[20px] bg-[var(--md-surface-container-low)] border border-[var(--md-outline-variant)]/70 transition-colors ${
        onClick ? 'hover:bg-[var(--md-surface-container)] cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--md-primary)]' : ''
      }`}
    >
      {photoName !== undefined ? (
        <Avatar name={photoName} size={40} photo={photo} />
      ) : icon ? (
        <div className="w-10 h-10 rounded-full bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)] inline-flex items-center justify-center shrink-0">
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
          <span className="text-xs font-medium text-[var(--md-on-surface-variant)] shrink-0 tabular-nums">
            {trailing}
          </span>
        ) : (
          <div className="shrink-0">{trailing}</div>
        )
      ) : onClick ? (
        <ChevronRight className="w-4 h-4 text-[var(--md-on-surface-variant)] shrink-0" />
      ) : null}
    </Tag>
  );
};

export const EmptyCard: React.FC<{ text: string }> = ({ text }) => (
  <div className="w-full rounded-[20px] bg-[var(--md-surface-container-low)] border border-[var(--md-outline-variant)] px-5 py-5 text-sm text-[var(--md-on-surface-variant)]">
    {text}
  </div>
);

export const MetricCard: React.FC<{ value: string; label: string }> = ({ value, label }) => (
  <div className="flex-1 min-w-0 rounded-[20px] bg-[var(--md-surface-container-low)] border border-[var(--md-outline-variant)]/70 p-4">
    <div className="text-xl font-bold text-[var(--md-on-surface)] tabular-nums">{value}</div>
    <div className="text-xs text-[var(--md-on-surface-variant)] mt-0.5">{label}</div>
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
    className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 disabled:opacity-45 ${
      selected
        ? 'bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)] border-transparent'
        : 'bg-transparent text-[var(--md-on-surface-variant)] border-[var(--md-outline-variant)] hover:bg-[var(--md-surface-container)]'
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
    className={`relative inline-flex items-center w-12 h-7 rounded-full border-2 transition-colors shrink-0 disabled:opacity-45 focus-visible:outline-2 focus-visible:outline-[var(--md-primary)] ${
      checked
        ? 'bg-[var(--md-primary)] border-[var(--md-primary)]'
        : 'bg-[var(--md-surface-container-highest)] border-[var(--md-outline)]'
    }`}
  >
    <span
      className={`inline-block rounded-full transition-transform duration-150 ${
        checked
          ? 'w-5 h-5 translate-x-5.5 bg-[var(--md-on-primary)]'
          : 'w-4 h-4 translate-x-1 bg-[var(--md-outline)]'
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
    <div className="fixed bottom-24 left-1/2 -translate-x-1/2 z-[60] max-w-[92vw] w-fit min-w-[260px] flex items-center gap-3 px-4 py-3 rounded-xl bg-[#2D322D] text-[#EEF2EB] dark:bg-[#DEE4E0] dark:text-[#1C211E] shadow-lg text-sm">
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
    className={`w-full text-left flex items-center gap-3 px-5 py-3.5 transition-colors disabled:opacity-50 ${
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
