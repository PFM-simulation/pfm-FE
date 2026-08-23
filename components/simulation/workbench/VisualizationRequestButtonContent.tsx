import type { ReactNode } from 'react';
import { Loader2 } from 'lucide-react';

interface VisualizationRequestButtonContentProps {
  icon: ReactNode;
  label: string;
  isPending: boolean;
  pendingLabel: string;
}

/** 시각화 action의 원래 내용을 유지하면서 pending 상태를 독립 overlay로 표현한다. */
export function VisualizationRequestButtonContent({
  icon,
  label,
  isPending,
  pendingLabel,
}: VisualizationRequestButtonContentProps) {
  return (
    <span className="relative inline-grid min-w-0 place-items-center">
      <span
        className={`inline-flex min-w-0 items-center justify-center transition-opacity motion-reduce:transition-none ${
          isPending ? 'opacity-20' : 'opacity-100'
        }`}
        aria-hidden={isPending ? 'true' : undefined}
      >
        {icon}
        <span className="truncate">{label}</span>
      </span>
      {isPending && (
        <span
          className="absolute inset-0 z-10 flex items-center justify-center overflow-visible whitespace-nowrap font-semibold"
          role="status"
          aria-live="polite"
        >
          <Loader2
            className="absolute h-7 w-7 animate-spin text-current opacity-100 motion-reduce:animate-none"
            aria-hidden="true"
          />
          <span className="relative z-10">{pendingLabel}</span>
        </span>
      )}
    </span>
  );
}
