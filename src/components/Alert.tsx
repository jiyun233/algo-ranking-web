import type { ReactNode } from 'react';

interface AlertProps {
  tone: 'success' | 'error' | 'info';
  children: ReactNode;
  onClose?: () => void;
}

export function Alert({ tone, children, onClose }: AlertProps) {
  return (
    <div className={`alert alert--${tone}`} role="alert">
      <span className="alert__content">{children}</span>
      {onClose ? (
        <button type="button" className="alert__close" onClick={onClose} aria-label="关闭提示">
          ×
        </button>
      ) : null}
    </div>
  );
}