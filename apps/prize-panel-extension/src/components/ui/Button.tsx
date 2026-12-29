import clsx from 'clsx';
import type { ButtonHTMLAttributes, ReactNode } from 'react';

type Variant = 'primary' | 'secondary' | 'danger' | 'ghost' | 'action';

const styles: Record<Variant, string> = {
  primary:
    'bg-p-surface text-p-text border border-p-line hover:bg-p-hover active:bg-p-hover disabled:opacity-50',
  action:
    'bg-p-action text-white shadow-sm hover:bg-p-action-hover active:bg-p-action-hover disabled:opacity-50',
  secondary:
    'border border-p-line bg-p-tile text-p-text hover:bg-p-hover hover:border-p-ring active:bg-p-hover disabled:opacity-50',
  danger:
    'border border-p-red bg-p-red-bg text-p-red hover:bg-p-red-bg active:bg-p-red-bg disabled:opacity-50',
  ghost:
    'text-p-muted border border-transparent hover:bg-p-hover hover:text-p-text disabled:opacity-50',
};

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant;
  children: ReactNode;
  fullWidth?: boolean;
};

export function Button({
  variant = 'primary',
  fullWidth,
  className,
  children,
  type = 'button',
  ...rest
}: Props) {
  return (
    <button
      type={type}
      className={clsx(
        'inline-flex min-h-[34px] items-center justify-center rounded-btn px-3 py-1.5 text-xs font-medium transition-colors duration-tap',
        styles[variant],
        fullWidth && 'w-full',
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  );
}
