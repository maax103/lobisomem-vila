import type { ReactNode } from 'react';

interface BottomActionBarProps {
  children: ReactNode;
  className?: string;
}

export function BottomActionBar({ children, className = '' }: BottomActionBarProps) {
  return (
    <footer
      data-testid="bottom-action-bar"
      className={`fixed bottom-0 left-0 right-0 z-30 border-t border-slate-800 bg-[#080B13]/95 px-4 pt-3 backdrop-blur pb-[max(0.875rem,env(safe-area-inset-bottom))] ${className}`}
    >
      <div className="mx-auto max-w-lg">{children}</div>
    </footer>
  );
}
