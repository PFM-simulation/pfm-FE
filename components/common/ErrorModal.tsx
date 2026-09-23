'use client';

import * as React from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

import { cn } from '@/lib/utils';

interface ErrorModalRegistry {
  dismissedKeys: ReadonlySet<string>;
  ownersByKey: ReadonlyMap<string, readonly string[]>;
  viewport: HTMLDivElement | null;
  dismiss: (errorKey: string) => void;
  register: (errorKey: string, ownerId: string) => () => void;
}

interface ErrorModalRegistryState {
  dismissedKeys: Set<string>;
  ownersByKey: Map<string, readonly string[]>;
}

type ErrorModalRegistryAction =
  | { type: 'register'; errorKey: string; ownerId: string }
  | { type: 'unregister'; errorKey: string; ownerId: string }
  | { type: 'dismiss'; errorKey: string };

function reduceErrorModalRegistry(
  state: ErrorModalRegistryState,
  action: ErrorModalRegistryAction,
): ErrorModalRegistryState {
  if (action.type === 'dismiss') {
    if (state.dismissedKeys.has(action.errorKey)) return state;
    return {
      ...state,
      dismissedKeys: new Set([...state.dismissedKeys, action.errorKey]),
    };
  }

  const currentOwners = state.ownersByKey.get(action.errorKey) ?? [];
  if (action.type === 'register') {
    if (currentOwners.includes(action.ownerId)) return state;
    const ownersByKey = new Map(state.ownersByKey);
    ownersByKey.set(action.errorKey, [...currentOwners, action.ownerId]);
    const dismissedKeys = new Set(state.dismissedKeys);
    if (currentOwners.length === 0) dismissedKeys.delete(action.errorKey);
    return { dismissedKeys, ownersByKey };
  }

  const remainingOwners = currentOwners.filter(id => id !== action.ownerId);
  if (remainingOwners.length === currentOwners.length) return state;
  const ownersByKey = new Map(state.ownersByKey);
  const dismissedKeys = new Set(state.dismissedKeys);
  if (remainingOwners.length === 0) {
    ownersByKey.delete(action.errorKey);
    dismissedKeys.delete(action.errorKey);
  } else {
    ownersByKey.set(action.errorKey, remainingOwners);
  }
  return { dismissedKeys, ownersByKey };
}

const ErrorModalRegistryContext = React.createContext<ErrorModalRegistry | null>(null);

interface ErrorModalProviderProps {
  children: React.ReactNode;
}

/**
 * Owns the application-level viewport for non-blocking error modals.
 * Errors stay outside page and dialog layout while duplicate reports collapse.
 */
export function ErrorModalProvider({ children }: ErrorModalProviderProps) {
  const [viewport, setViewport] = React.useState<HTMLDivElement | null>(null);
  const [registryState, dispatch] = React.useReducer(reduceErrorModalRegistry, {
    dismissedKeys: new Set<string>(),
    ownersByKey: new Map<string, readonly string[]>(),
  });

  const register = React.useCallback((errorKey: string, ownerId: string) => {
    dispatch({ type: 'register', errorKey, ownerId });
    return () => {
      dispatch({ type: 'unregister', errorKey, ownerId });
    };
  }, []);

  const dismiss = React.useCallback((errorKey: string) => {
    dispatch({ type: 'dismiss', errorKey });
  }, []);

  const registry = React.useMemo<ErrorModalRegistry>(() => ({
    dismissedKeys: registryState.dismissedKeys,
    ownersByKey: registryState.ownersByKey,
    viewport,
    dismiss,
    register,
  }), [dismiss, register, registryState, viewport]);

  return (
    <ErrorModalRegistryContext.Provider value={registry}>
      {children}
      <div
        ref={setViewport}
        className="pointer-events-none fixed inset-x-3 bottom-[calc(var(--ui-bottom-navigation-height,0px)+max(0.75rem,env(safe-area-inset-bottom)))] z-[110] flex max-h-[min(70dvh,40rem)] flex-col-reverse items-stretch gap-2 overflow-y-auto overscroll-contain sm:left-auto sm:right-[calc(0.75rem+env(safe-area-inset-right))] sm:w-[min(24rem,calc(100vw-1.5rem))]"
        data-error-modal-viewport=""
        aria-live="assertive"
        aria-relevant="additions text"
      />
    </ErrorModalRegistryContext.Provider>
  );
}

interface ErrorModalProps extends React.HTMLAttributes<HTMLDivElement> {
  errorKey?: string | null;
}

/**
 * Displays an error in the shared lower-right viewport without blocking the
 * current workflow. The same error key is rendered once when multiple feature
 * boundaries report it.
 */
export const ErrorModal = React.forwardRef<HTMLDivElement, ErrorModalProps>(
  ({ children, className, errorKey, onClick, ...props }, ref) => {
    const registry = React.useContext(ErrorModalRegistryContext);
    const register = registry?.register;
    const ownerId = React.useId();
    const resolvedErrorKey = errorKey ?? ownerId;
    const [fallbackDismissedKey, setFallbackDismissedKey] = React.useState<string | null>(null);

    React.useEffect(() => {
      if (!register) return undefined;
      return register(resolvedErrorKey, ownerId);
    }, [ownerId, register, resolvedErrorKey]);

    const isRegisteredOwner = registry
      ? registry.ownersByKey.get(resolvedErrorKey)?.[0] === ownerId
      : true;
    const isDismissed = registry
      ? registry.dismissedKeys.has(resolvedErrorKey)
      : fallbackDismissedKey === resolvedErrorKey;

    if (!isRegisteredOwner || isDismissed) return null;

    const modal = (
      <div
        ref={ref}
        role="alertdialog"
        aria-modal="false"
        aria-label="오류 알림"
        className={cn(
          'relative pointer-events-auto w-full min-w-0 max-h-[min(26rem,58dvh)] shrink-0 overflow-y-auto overscroll-contain rounded-lg border border-destructive/50 bg-background p-3 pr-12 text-foreground shadow-[0_18px_52px_rgba(15,35,58,0.22)] [scrollbar-gutter:stable] before:absolute before:inset-y-0 before:left-0 before:w-1 before:bg-destructive [&>svg~*]:pl-7 [&>svg+div]:translate-y-[-3px] [&>svg]:absolute [&>svg]:left-3 [&>svg]:top-3 [&>svg]:text-destructive',
          className,
        )}
        data-error-modal=""
        {...props}
        onClick={event => {
          event.stopPropagation();
          onClick?.(event);
        }}
      >
        {children}
        <button
          type="button"
          className="absolute right-1 top-1 z-10 flex h-11 w-11 items-center justify-center rounded-full bg-background text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
          aria-label="오류 알림 닫기 / Dismiss error notification"
          onClick={() => {
            if (registry) registry.dismiss(resolvedErrorKey);
            else setFallbackDismissedKey(resolvedErrorKey);
          }}
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    );

    if (!registry?.viewport) {
      return (
        <div className="pointer-events-none fixed inset-x-3 bottom-[calc(var(--ui-bottom-navigation-height,0px)+max(0.75rem,env(safe-area-inset-bottom)))] z-[110] sm:left-auto sm:right-3 sm:w-[min(24rem,calc(100vw-1.5rem))]">
          {modal}
        </div>
      );
    }

    return createPortal(modal, registry.viewport);
  },
);
ErrorModal.displayName = 'ErrorModal';
