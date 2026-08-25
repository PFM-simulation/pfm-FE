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

function getEmailVerificationErrorMessage(error: unknown) {
  if (error instanceof ApiError) {
    if (error.code === 'EMAIL_VERIFICATION_CODE_INVALID') {
      return '인증 코드가 올바르지 않거나 만료되었습니다.';
    }
    if (error.code === 'EMAIL_ALREADY_USED') {
      return '이미 다른 계정에서 인증한 이메일입니다.';
    }
    if (error.code === 'EMAIL_VERIFICATION_NOT_REQUIRED') {
      return '이 계정은 이메일 인증이 필요하지 않습니다. 다시 로그인해 주세요.';
    }
    if (error.code === 'EMAIL_ALREADY_VERIFIED') {
      return '이미 이메일 인증이 완료된 계정입니다. 다시 로그인해 주세요.';
    }
    if (
      error.code === 'EMAIL_SMTP_CONFIGURATION_INVALID'
      || error.code === 'EMAIL_SMTP_AUTH_FAILED'
      || error.code === 'EMAIL_SMTP_DELIVERY_FAILED'
    ) {
      return '인증 메일 발송 설정에 문제가 있습니다. 관리자에게 문의해 주세요.';
    }
    if (error.code === 'UNAUTHORIZED') {
      return '로그인 세션이 만료되었습니다. 다시 로그인해 주세요.';
    }
    if (error.code === 'FORBIDDEN') {
      return '현재 계정 상태로 이메일 인증을 진행할 수 없습니다.';
    }
    if (error.code === 'VALIDATION_ERROR' || error.status === 400 || error.status === 422) {
      return '이메일 주소 또는 인증 코드를 확인해 주세요.';
    }
    if (error.status === 409) {
      return '현재 이메일 인증 요청을 처리할 수 없습니다. 다시 로그인해 주세요.';
    }
    return error.message;
  }

  return '이메일 인증 처리 중 오류가 발생했습니다.';
}

export function useEmailVerificationFlow({
  formatDateTime,
  onVerified,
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
      success: '이메일 인증을 완료해야 PFM 워크벤치에 접속할 수 있습니다.',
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
      setView(current => ({ ...current, error: '인증할 이메일 주소를 입력해 주세요.' }));
      focusField('verification-email');
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setView(current => ({ ...current, error: '올바른 이메일 주소를 입력해 주세요.' }));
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
        success: `인증 코드가 발송되었습니다. 만료 시각: ${formatDateTime(response.expiresAt)}`,
      }));
    } catch (error) {
      if (!isCurrentIdentity(operation)) return;
      setView(current => ({ ...current, error: getEmailVerificationErrorMessage(error) }));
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
      setView(current => ({ ...current, error: '인증할 이메일 주소를 입력해 주세요.' }));
      focusField('verification-email');
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setView(current => ({ ...current, error: '올바른 이메일 주소를 입력해 주세요.' }));
      focusField('verification-email');
      return;
    }

    if (!/^\d{6}$/.test(code)) {
      setView(current => ({ ...current, error: '인증 코드는 6자리 숫자로 입력해 주세요.' }));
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
          success: '이메일 인증이 완료되었습니다. 워크벤치로 이동합니다.',
        }));
        onVerified();
        return;
      }

      setView(current => ({
        ...current,
        error: '이메일 인증 완료 여부를 확인할 수 없습니다. 다시 시도해 주세요.',
      }));
      focusField('verification-code');
    } catch (error) {
      if (!isCurrentIdentity(operation)) return;
      setView(current => ({ ...current, error: getEmailVerificationErrorMessage(error) }));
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
