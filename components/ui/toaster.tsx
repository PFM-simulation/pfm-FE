import { useToast } from "@/hooks/use-toast"
import { useEffect } from 'react';
import { useOptionalUIPreferences } from '@/components/simulation/workbench/useWorkbenchSettings';
import {
  Toast,
  ToastClose,
  ToastDescription,
  ToastProvider,
  ToastTitle,
  ToastViewport,
} from "@/components/ui/toast"

export function Toaster() {
  const { toasts, dismiss } = useToast()
  const preferences = useOptionalUIPreferences();
  useEffect(() => {
    toasts.filter(item => item.open && !(item.variant === 'destructive' ? preferences.showErrorToasts : preferences.showInfoToasts))
      .forEach(item => dismiss(item.id));
  }, [dismiss, preferences.showErrorToasts, preferences.showInfoToasts, toasts]);

  return (
    <ToastProvider duration={preferences.toastDuration}>
      {toasts.filter(item => item.variant === 'destructive' ? preferences.showErrorToasts : preferences.showInfoToasts).map(function ({ id, title, description, action, ...props }) {
        return (
          <Toast key={id} {...props} duration={preferences.toastDuration}>
            <div className="grid gap-1">
              {title && <ToastTitle>{title}</ToastTitle>}
              {description && (
                <ToastDescription>{description}</ToastDescription>
              )}
            </div>
            {action}
            <ToastClose />
          </Toast>
        )
      })}
      <ToastViewport className="ui-toast-viewport" data-position={preferences.toastPosition} />
    </ToastProvider>
  )
}
