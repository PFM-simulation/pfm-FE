'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';

import {
  ApiError,
  clearAuthSession,
  confirmEmailVerification,
  requestEmailVerification,
} from '@/lib/auth';

type EmailVerificationOperationKind = 'request-code' | 'confirm-code';

interface EmailVerificationOperation {
  kind: EmailVerificationOperationKind;
  generation: number;
  loginId: string;
  email: string;
}

interface EmailVerificationIdentity {
  open: boolean;
  loginId: string;
  email: string;
}

interface EmailVerificationViewState {
  open: boolean;
  loginId: string;
  email: string;
  code: string;
  requestLoading: boolean;
  confirmLoading: boolean;
  error: string;
  success: string;
}

interface OpenEmailVerificationInput {
  loginId: string;
  email: string | null;
}

interface UseEmailVerificationFlowOptions {
  formatDateTime: (value: string | null | undefined) => string;
  onVerified: () => void;
  translate: (key: string) => string;
}

const INITIAL_VIEW_STATE: EmailVerificationViewState = {
  open: false,
  loginId: '',
  email: '',
  code: '',
  requestLoading: false,
  confirmLoading: false,
  error: '',
  success: '',
};

function focusField(fieldId: string) {
  requestAnimationFrame(() => document.getElementById(fieldId)?.focus());
}

function getEmailVerificationErrorMessage(error: unknown, translate: (key: string) => string) {
  if (error instanceof ApiError) {
    if (error.code === 'EMAIL_VERIFICATION_CODE_INVALID') {
      return translate('auth.error.verification.codeRejected');
    }
    if (error.code === 'EMAIL_ALREADY_USED') {
      return translate('auth.error.verification.emailUsed');
    }
    if (error.code === 'EMAIL_VERIFICATION_NOT_REQUIRED') {
      return translate('auth.error.verification.notRequired');
    }
    if (error.code === 'EMAIL_ALREADY_VERIFIED') {
      return translate('auth.error.verification.alreadyVerified');
    }
    if (
      error.code === 'EMAIL_SMTP_CONFIGURATION_INVALID'
      || error.code === 'EMAIL_SMTP_AUTH_FAILED'
      || error.code === 'EMAIL_SMTP_DELIVERY_FAILED'
    ) {
      return translate('auth.error.verification.deliveryFailed');
    }
    if (error.code === 'UNAUTHORIZED') {
      return translate('auth.error.verification.sessionExpired');
    }
    if (error.code === 'FORBIDDEN') {
      return translate('auth.error.verification.forbidden');
    }
    if (error.code === 'VALIDATION_ERROR' || error.status === 400 || error.status === 422) {
      return translate('auth.error.verification.invalid');
    }
    if (error.status === 409) {
      return translate('auth.error.verification.conflict');
    }
  }

  return translate('auth.error.verification.failed');
}

export function useEmailVerificationFlow({
  formatDateTime,
  onVerified,
  translate,
}: UseEmailVerificationFlowOptions) {
  const [view, setView] = useState<EmailVerificationViewState>(INITIAL_VIEW_STATE);
  const generationRef = useRef(0);
  const operationRef = useRef<EmailVerificationOperation | null>(null);
  const identityRef = useRef<EmailVerificationIdentity>({
    open: false,
    loginId: '',
    email: '',
  });

  const invalidateOperations = () => {
    generationRef.current += 1;
    operationRef.current = null;
  };

  const beginOperation = (
    kind: EmailVerificationOperationKind,
    email: string,
  ): EmailVerificationOperation | null => {
    if (operationRef.current) return null;

    const operation: EmailVerificationOperation = {
      kind,
      generation: generationRef.current,
      loginId: identityRef.current.loginId,
      email,
    };
    operationRef.current = operation;
    return operation;
  };

  const ownsOperation = (operation: EmailVerificationOperation) => (
    operationRef.current === operation
    && generationRef.current === operation.generation
    && identityRef.current.open
    && identityRef.current.loginId === operation.loginId
  );

  const isCurrentIdentity = (operation: EmailVerificationOperation) => (
    ownsOperation(operation)
    && identityRef.current.email === operation.email
  );

  const openForUser = ({ loginId, email }: OpenEmailVerificationInput) => {
    const normalizedEmail = email?.trim() ?? '';
    invalidateOperations();
    identityRef.current = { open: true, loginId, email: normalizedEmail };
    setView({
      ...INITIAL_VIEW_STATE,
      open: true,
      loginId,
      email: email ?? '',
      success: translate('auth.verification.required'),
    });
  };

  const close = () => {
    invalidateOperations();
    identityRef.current = { open: false, loginId: '', email: '' };
    clearAuthSession();
    setView(INITIAL_VIEW_STATE);
  };

  const onOpenChange = (open: boolean) => {
    if (!open) {
      close();
      return;
    }

    identityRef.current = { ...identityRef.current, open: true };
    setView(current => ({ ...current, open: true }));
  };

  const setEmail = (email: string) => {
    identityRef.current = { ...identityRef.current, email: email.trim() };
    setView(current => ({ ...current, email, error: '' }));
  };

  const setCode = (code: string) => {
    setView(current => ({ ...current, code: code.replace(/\D/g, ''), error: '' }));
  };

  const requestCode = async (event: FormEvent) => {
    event.preventDefault();
    const email = view.email.trim();

    if (!email) {
      setView(current => ({ ...current, error: translate('auth.error.verification.emailRequired') }));
      focusField('verification-email');
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setView(current => ({ ...current, error: translate('auth.error.verification.emailInvalid') }));
      focusField('verification-email');
      return;
    }

    const operation = beginOperation('request-code', email);
    if (!operation) return;

    setView(current => ({ ...current, requestLoading: true, error: '' }));

    try {
      const response = await requestEmailVerification({ email });
      if (!isCurrentIdentity(operation)) return;
      identityRef.current = { ...identityRef.current, email: response.email.trim() };
      setView(current => ({
        ...current,
        email: response.email,
        success: `${translate('auth.verification.codeSent')} ${formatDateTime(response.expiresAt)}`,
      }));
    } catch (error) {
      if (!isCurrentIdentity(operation)) return;
      setView(current => ({ ...current, error: getEmailVerificationErrorMessage(error, translate) }));
      focusField('verification-email');
    } finally {
      const ownsCurrentOperation = ownsOperation(operation);
      if (operationRef.current === operation) operationRef.current = null;
      if (ownsCurrentOperation) {
        setView(current => ({ ...current, requestLoading: false }));
      }
    }
  };

  const confirmCode = async (event: FormEvent) => {
    event.preventDefault();
    const email = view.email.trim();
    const code = view.code.trim();

    if (!email) {
      setView(current => ({ ...current, error: translate('auth.error.verification.emailRequired') }));
      focusField('verification-email');
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setView(current => ({ ...current, error: translate('auth.error.verification.emailInvalid') }));
      focusField('verification-email');
      return;
    }

    if (!/^\d{6}$/.test(code)) {
      setView(current => ({ ...current, error: translate('auth.error.verification.codeInvalid') }));
      focusField('verification-code');
      return;
    }

    const operation = beginOperation('confirm-code', email);
    if (!operation) return;

    setView(current => ({ ...current, confirmLoading: true, error: '' }));

    try {
      const response = await confirmEmailVerification({ email, code });
      if (!isCurrentIdentity(operation)) return;
      if (response.emailVerified) {
        setView(current => ({
          ...current,
          success: translate('auth.verification.complete'),
        }));
        onVerified();
        return;
      }

      setView(current => ({
        ...current,
        error: translate('auth.error.verification.unconfirmed'),
      }));
      focusField('verification-code');
    } catch (error) {
      if (!isCurrentIdentity(operation)) return;
      setView(current => ({ ...current, error: getEmailVerificationErrorMessage(error, translate) }));
      focusField('verification-code');
    } finally {
      const ownsCurrentOperation = ownsOperation(operation);
      if (operationRef.current === operation) operationRef.current = null;
      if (ownsCurrentOperation) {
        setView(current => ({ ...current, confirmLoading: false }));
      }
    }
  };

  useEffect(() => () => {
    generationRef.current += 1;
    operationRef.current = null;
  }, []);

  return {
    ...view,
    close,
    confirmCode,
    onOpenChange,
    openForUser,
    requestCode,
    setCode,
    setEmail,
  };
}
