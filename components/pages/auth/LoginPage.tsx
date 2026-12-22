'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { CmsImage } from '@/components/cms/CmsImage';
import Link from 'next/link';
import Script from 'next/script';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useLanguage } from '@/components/providers/LanguageProvider';
import {
  ApiError,
  createAccountRequest,
  getMyAccountRequestStatus,
  login,
  requestPasswordResetCode,
  resetPassword,
  type AccountRequestResponse,
  type AccountRequestStatus,
} from '@/lib/auth';
import { CheckCircle2, ChevronLeft, Loader2, Search } from 'lucide-react';
import {
  navigateToPostLoginDestination,
  resolvePostLoginDestination,
} from '@/lib/authRedirect';
import { useEmailVerificationFlow } from './useEmailVerificationFlow';

type SignupFormState = {
  name: string;
  userId: string;
  password: string;
  organization: string;
  purpose: string;
};

type PasswordResetFormState = {
  userId: string;
  email: string;
  code: string;
  newPassword: string;
  confirmPassword: string;
};

type RequestStatusView = Pick<
  AccountRequestStatus,
  'requestId' | 'userId' | 'status' | 'requestedAt' | 'reviewedAt'
>;

type Translate = (key: string) => string;

type RecaptchaApi = {
  render: (container: HTMLElement, options: {
    sitekey: string;
    callback: (token: string) => void;
    'expired-callback': () => void;
    'error-callback': () => void;
  }) => number;
  reset: (widgetId: number) => void;
};

const recaptchaSiteKey = process.env.NEXT_PUBLIC_RECAPTCHA_SITE_KEY;

const INITIAL_SIGNUP_FORM: SignupFormState = {
  name: '',
  userId: '',
  password: '',
  organization: '',
  purpose: '',
};

const INITIAL_PASSWORD_RESET_FORM: PasswordResetFormState = {
  userId: '',
  email: '',
  code: '',
  newPassword: '',
  confirmPassword: '',
};

const STATUS_LABEL_KEYS: Record<AccountRequestStatus['status'], string> = {
  pending: 'auth.status.pending',
  approved: 'auth.status.approved',
  rejected: 'auth.status.rejected',
};

const STATUS_DESCRIPTION_KEYS: Record<AccountRequestStatus['status'], string> = {
  pending: 'auth.status.pendingDescription',
  approved: 'auth.status.approvedDescription',
  rejected: 'auth.status.rejectedDescription',
};

function getLoginErrorMessage(error: unknown, translate: Translate) {
  if (error instanceof ApiError) {
    if (error.code === 'RECAPTCHA_REQUIRED' || error.code === 'RECAPTCHA_FAILED') {
      return translate('auth.error.login.recaptchaRequired');
    }
    if (error.code === 'RECAPTCHA_UNAVAILABLE' || error.code === 'RECAPTCHA_CONFIGURATION_ERROR') {
      return translate('auth.error.login.recaptchaUnavailable');
    }
    if (error.code === 'UNAUTHORIZED') {
      return translate('auth.error.login.invalidCredentials');
    }
    if (error.code === 'FORBIDDEN') {
      return translate('auth.error.login.accountUnavailable');
    }
  }

  return translate('auth.error.login.failed');
}

function getSignupErrorMessage(error: unknown, translate: Translate) {
  if (error instanceof ApiError) {
    if (error.code === 'CONFLICT' || error.status === 409) {
      return translate('auth.error.signup.conflict');
    }
    if (error.code === 'VALIDATION_ERROR' || error.status === 422) {
      return translate('auth.error.signup.invalid');
    }
  }

  return translate('auth.error.signup.failed');
}

function getStatusLookupErrorMessage(error: unknown, translate: Translate) {
  if (error instanceof ApiError) {
    if (error.code === 'NOT_FOUND' || error.status === 404) {
      return translate('auth.error.status.notFound');
    }
    if (error.code === 'VALIDATION_ERROR' || error.status === 422) {
      return translate('auth.error.status.invalid');
    }
  }

  return translate('auth.error.status.failed');
}

function getPasswordResetErrorMessage(error: unknown, translate: Translate) {
  if (error instanceof ApiError) {
    if (error.code === 'PASSWORD_RESET_CODE_INVALID') {
      return translate('auth.error.passwordReset.codeRejected');
    }
    if (error.code === 'VALIDATION_ERROR' || error.status === 400 || error.status === 422) {
      return translate('auth.error.passwordReset.invalid');
    }
    if (
      error.code === 'EMAIL_SMTP_CONFIGURATION_INVALID' ||
      error.code === 'EMAIL_SMTP_AUTH_FAILED' ||
      error.code === 'EMAIL_SMTP_DELIVERY_FAILED'
    ) {
      return translate('auth.error.passwordReset.deliveryFailed');
    }
  }

  return translate('auth.error.passwordReset.failed');
}

function toStatusView(response: AccountRequestResponse): RequestStatusView {
  return {
    requestId: response.requestId,
    userId: response.userId,
    status: response.status,
    requestedAt: response.requestedAt,
    reviewedAt: null,
  };
}

function formatDateTime(value: string | null | undefined, language: 'en' | 'ko') {
  if (!value) return '-';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;

  return new Intl.DateTimeFormat(language === 'ko' ? 'ko-KR' : 'en-US', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}

function focusField(fieldId: string) {
  requestAnimationFrame(() => document.getElementById(fieldId)?.focus());
}

function StatusBadge({
  status,
  translate,
}: {
  status: AccountRequestStatus['status'];
  translate: Translate;
}) {
  if (status === 'approved') {
    return <Badge className="bg-emerald-600 hover:bg-emerald-600">{translate(STATUS_LABEL_KEYS[status])}</Badge>;
  }

  if (status === 'rejected') {
    return <Badge variant="destructive">{translate(STATUS_LABEL_KEYS[status])}</Badge>;
  }

  return <Badge variant="secondary">{translate(STATUS_LABEL_KEYS[status])}</Badge>;
}

export function LoginPage() {
  const { language, t } = useLanguage();
  const [userId, setUserId] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const loginOperationRef = useRef<symbol | null>(null);
  const recaptchaContainerRef = useRef<HTMLDivElement>(null);
  const recaptchaWidgetIdRef = useRef<number | null>(null);
  const recaptchaTokenRef = useRef('');
  const [recaptchaReady, setRecaptchaReady] = useState(false);
  const [recaptchaError, setRecaptchaError] = useState(false);

  const renderRecaptcha = useCallback(() => {
    const api = (window as Window & { grecaptcha?: RecaptchaApi }).grecaptcha;
    if (!api?.render || !recaptchaContainerRef.current || !recaptchaSiteKey || recaptchaWidgetIdRef.current !== null) return;
    try {
      recaptchaWidgetIdRef.current = api.render(recaptchaContainerRef.current, {
        sitekey: recaptchaSiteKey,
        callback: (token) => {
          recaptchaTokenRef.current = token;
          setRecaptchaError(false);
          setError('');
        },
        'expired-callback': () => { recaptchaTokenRef.current = ''; },
        'error-callback': () => {
          recaptchaTokenRef.current = '';
          setRecaptchaError(true);
        },
      });
      setRecaptchaReady(true);
    } catch (error) {
      console.error('reCAPTCHA widget render failed', error);
      setRecaptchaError(true);
    }
  }, []);

  useEffect(() => {
    const recaptchaWindow = window as Window & { __pfmRecaptchaOnload?: () => void; grecaptcha?: RecaptchaApi };
    recaptchaWindow.__pfmRecaptchaOnload = renderRecaptcha;
    if (recaptchaWindow.grecaptcha?.render) renderRecaptcha();
    return () => {
      if (recaptchaWindow.__pfmRecaptchaOnload === renderRecaptcha) {
        delete recaptchaWindow.__pfmRecaptchaOnload;
      }
    };
  }, [renderRecaptcha]);

  const resetRecaptcha = () => {
    recaptchaTokenRef.current = '';
    const api = (window as Window & { grecaptcha?: RecaptchaApi }).grecaptcha;
    if (api && recaptchaWidgetIdRef.current !== null) api.reset(recaptchaWidgetIdRef.current);
  };

  const [signupOpen, setSignupOpen] = useState(false);
  const [signupForm, setSignupForm] = useState<SignupFormState>(INITIAL_SIGNUP_FORM);
  const [signupLoading, setSignupLoading] = useState(false);
  const [signupError, setSignupError] = useState('');
  const [signupSuccess, setSignupSuccess] = useState('');

  const [statusLookupUserId, setStatusLookupUserId] = useState('');
  const [statusLoading, setStatusLoading] = useState(false);
  const [statusError, setStatusError] = useState('');
  const [statusResult, setStatusResult] = useState<RequestStatusView | null>(null);

  const [passwordResetOpen, setPasswordResetOpen] = useState(false);
  const [passwordResetForm, setPasswordResetForm] = useState<PasswordResetFormState>(
    INITIAL_PASSWORD_RESET_FORM,
  );
  const [passwordResetCodeRequested, setPasswordResetCodeRequested] = useState(false);
  const [passwordResetCodeLoading, setPasswordResetCodeLoading] = useState(false);
  const [passwordResetLoading, setPasswordResetLoading] = useState(false);
  const [passwordResetError, setPasswordResetError] = useState('');
  const [passwordResetSuccess, setPasswordResetSuccess] = useState('');

  const redirectAfterAuthentication = () => {
    const nextValue = new URLSearchParams(window.location.search).get('next');
    const destination = resolvePostLoginDestination(nextValue, window.location.origin);
    navigateToPostLoginDestination(destination);
  };

  const {
    open: emailVerificationOpen,
    loginId: emailVerificationLoginId,
    email: emailVerificationEmail,
    code: emailVerificationCode,
    requestLoading: emailVerificationRequestLoading,
    confirmLoading: emailVerificationConfirmLoading,
    error: emailVerificationError,
    success: emailVerificationSuccess,
    close: closeEmailVerification,
    confirmCode: handleEmailVerificationConfirm,
    onOpenChange: handleEmailVerificationOpenChange,
    openForUser: openEmailVerificationForUser,
    requestCode: handleEmailVerificationRequest,
    setCode: setEmailVerificationCode,
    setEmail: setEmailVerificationEmail,
  } = useEmailVerificationFlow({
    formatDateTime: (value) => formatDateTime(value, language),
    onVerified: redirectAfterAuthentication,
    translate: t,
  });

  const updateSignupForm = (field: keyof SignupFormState, value: string) => {
    setSignupError('');
    setSignupForm((current) => ({ ...current, [field]: value }));
  };

  const updatePasswordResetForm = (field: keyof PasswordResetFormState, value: string) => {
    setPasswordResetError('');
    setPasswordResetForm((current) => ({ ...current, [field]: value }));
  };

  useEffect(() => () => {
    loginOperationRef.current = null;
  }, []);

  const resetPasswordResetState = () => {
    setPasswordResetOpen(false);
    setPasswordResetForm(INITIAL_PASSWORD_RESET_FORM);
    setPasswordResetCodeRequested(false);
    setPasswordResetCodeLoading(false);
    setPasswordResetLoading(false);
    setPasswordResetError('');
    setPasswordResetSuccess('');
  };

  const handlePasswordResetOpenChange = (open: boolean) => {
    if (open) {
      setPasswordResetForm((current) => ({
        ...current,
        userId: current.userId || userId.trim(),
      }));
      setPasswordResetOpen(true);
      return;
    }

    resetPasswordResetState();
  };

  const handleLogin = async (event: React.FormEvent) => {
    event.preventDefault();

    if (!userId.trim()) {
      setError(t('auth.error.login.userIdRequired'));
      focusField('userId');
      return;
    }

    if (!password) {
      setError(t('auth.error.login.passwordRequired'));
      focusField('password');
      return;
    }

    if (!recaptchaReady || !recaptchaTokenRef.current) {
      setError(recaptchaSiteKey ? t('auth.error.login.recaptchaRequired') : t('auth.error.login.recaptchaUnavailable'));
      return;
    }

    if (loginOperationRef.current !== null) return;
    const loginOperation = Symbol(`login:${userId.trim()}`);
    loginOperationRef.current = loginOperation;

    setLoading(true);
    setError('');

    try {
      const response = await login({ userId, password, recaptchaToken: recaptchaTokenRef.current });
      if (!response.user.emailVerified) {
        openEmailVerificationForUser({
          loginId: response.user.loginId,
          email: response.user.email,
        });
        return;
      }

      redirectAfterAuthentication();
    } catch (err: unknown) {
      setError(getLoginErrorMessage(err, t));
      focusField('userId');
    } finally {
      resetRecaptcha();
      if (loginOperationRef.current === loginOperation) {
        loginOperationRef.current = null;
        setLoading(false);
      }
    }
  };

  const handleSignupSubmit = async (event: React.FormEvent) => {
    event.preventDefault();

    if (signupForm.name.trim().length < 2) {
      setSignupError(t('auth.error.signup.nameLength'));
      focusField('signup-name');
      return;
    }
    if (signupForm.userId.trim().length < 4) {
      setSignupError(t('auth.error.signup.loginIdLength'));
      focusField('signup-user-id');
      return;
    }
    if (signupForm.password.length < 8 || signupForm.password.length > 100) {
      setSignupError(t('auth.error.signup.passwordLength'));
      focusField('signup-password');
      return;
    }
    if (signupForm.purpose.trim().length < 2) {
      setSignupError(t('auth.error.signup.purposeLength'));
      focusField('signup-purpose');
      return;
    }

    setSignupLoading(true);
    setSignupError('');
    setSignupSuccess('');

    const organization = signupForm.organization.trim();
    const payload = {
      name: signupForm.name.trim(),
      userId: signupForm.userId.trim(),
      password: signupForm.password,
      purpose: signupForm.purpose.trim(),
      ...(organization ? { organization } : {}),
    };

    try {
      const response = await createAccountRequest(payload);
      setSignupSuccess(t('auth.signup.success'));
      setStatusResult(toStatusView(response));
      setStatusLookupUserId(response.userId);
      setSignupForm((current) => ({ ...current, password: '' }));
    } catch (err: unknown) {
      setSignupError(getSignupErrorMessage(err, t));
      focusField(err instanceof ApiError && (err.code === 'CONFLICT' || err.status === 409)
        ? 'signup-user-id'
        : 'signup-name');
    } finally {
      setSignupLoading(false);
    }
  };

  const handleStatusLookup = async (event: React.FormEvent) => {
    event.preventDefault();
    const lookupUserId = statusLookupUserId.trim() || signupForm.userId.trim();

    if (!lookupUserId) {
      setStatusError(t('auth.error.status.required'));
      setStatusResult(null);
      focusField('status-user-id');
      return;
    }

    setStatusLoading(true);
    setStatusError('');

    try {
      const response = await getMyAccountRequestStatus(lookupUserId);
      setStatusResult(response);
      setStatusLookupUserId(response.userId);
    } catch (err: unknown) {
      setStatusResult(null);
      setStatusError(getStatusLookupErrorMessage(err, t));
      focusField('status-user-id');
    } finally {
      setStatusLoading(false);
    }
  };

  const handlePasswordResetCodeRequest = async (event: React.FormEvent) => {
    event.preventDefault();
    const resetUserId = passwordResetForm.userId.trim();
    const email = passwordResetForm.email.trim();

    if (!resetUserId || !email) {
      setPasswordResetError(t('auth.error.passwordReset.identityRequired'));
      focusField(!resetUserId ? 'password-reset-user-id' : 'password-reset-email');
      return;
    }

    if (resetUserId.length < 4) {
      setPasswordResetError(t('auth.error.passwordReset.loginIdLength'));
      focusField('password-reset-user-id');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setPasswordResetError(t('auth.error.passwordReset.emailInvalid'));
      focusField('password-reset-email');
      return;
    }

    setPasswordResetCodeLoading(true);
    setPasswordResetError('');
    setPasswordResetSuccess('');

    try {
      await requestPasswordResetCode({ userId: resetUserId, email });
      setPasswordResetCodeRequested(true);
      setPasswordResetForm((current) => ({
        ...current,
        userId: resetUserId,
        email,
        code: '',
        newPassword: '',
        confirmPassword: '',
      }));
      setPasswordResetSuccess(t('auth.passwordReset.codeSent'));
    } catch (err: unknown) {
      setPasswordResetError(getPasswordResetErrorMessage(err, t));
      focusField('password-reset-user-id');
    } finally {
      setPasswordResetCodeLoading(false);
    }
  };

  const handlePasswordResetSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    const resetUserId = passwordResetForm.userId.trim();
    const email = passwordResetForm.email.trim();
    const code = passwordResetForm.code.trim();

    if (!resetUserId || !email) {
      setPasswordResetError(t('auth.error.passwordReset.identityRequired'));
      focusField(!resetUserId ? 'password-reset-user-id' : 'password-reset-email');
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setPasswordResetError(t('auth.error.passwordReset.emailInvalid'));
      focusField('password-reset-email');
      return;
    }

    if (!/^\d{6}$/.test(code)) {
      setPasswordResetError(t('auth.error.passwordReset.codeInvalid'));
      focusField('password-reset-code');
      return;
    }

    if (
      passwordResetForm.newPassword.length < 8 ||
      passwordResetForm.newPassword.length > 100
    ) {
      setPasswordResetError(t('auth.error.passwordReset.passwordLength'));
      focusField('password-reset-new-password');
      return;
    }

    if (passwordResetForm.newPassword !== passwordResetForm.confirmPassword) {
      setPasswordResetError(t('auth.error.passwordReset.passwordMismatch'));
      focusField('password-reset-confirm-password');
      return;
    }

    setPasswordResetLoading(true);
    setPasswordResetError('');

    try {
      const response = await resetPassword({
        userId: resetUserId,
        email,
        code,
        newPassword: passwordResetForm.newPassword,
      });

      if (response.passwordReset) {
        setPasswordResetSuccess(t('auth.passwordReset.success'));
        setPasswordResetCodeRequested(false);
        setPasswordResetForm((current) => ({
          ...current,
          code: '',
          newPassword: '',
          confirmPassword: '',
        }));
        return;
      }

      setPasswordResetError(t('auth.error.passwordReset.unconfirmed'));
      focusField('password-reset-code');
    } catch (err: unknown) {
      setPasswordResetError(getPasswordResetErrorMessage(err, t));
      focusField('password-reset-code');
    } finally {
      setPasswordResetLoading(false);
    }
  };

  return (
    <div className="relative min-h-dvh overflow-x-hidden bg-white text-[#252a31]">
      <Link
        href="/"
        replace
        aria-label={t('auth.login.backHome')}
        title={t('auth.login.backHome')}
        className="absolute left-4 top-4 z-10 flex h-11 w-11 items-center justify-center rounded-[4px] text-[#252a31] transition-colors hover:bg-[#f3f4f6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4257b8] focus-visible:ring-offset-2 sm:left-6 sm:top-6"
      >
        <ChevronLeft aria-hidden="true" className="h-7 w-7" />
      </Link>

      <section
        aria-labelledby="login-page-title"
        className="relative mx-auto flex min-h-dvh w-full max-w-[900px] flex-col items-center justify-start px-5 pb-10 pt-12 sm:px-12 sm:pb-12 sm:pt-16 lg:px-[118px] lg:pt-20"
      >
        <h1 id="login-page-title" className="sr-only">{t('auth.login.pageTitle')}</h1>

        <div className="flex h-[144px] w-[285px] items-center justify-center sm:h-[168px] sm:w-[330px]">
          <CmsImage
            src="/images/logo1-removebg.png"
            alt="CMSL"
            width={330}
            height={186}
            sizes="(min-width: 640px) 330px, 285px"
            priority
            className="h-full w-auto object-contain"
          />
        </div>

        <div className="-mt-3 text-center leading-tight text-[#252a31] sm:-mt-4">
          <p className="text-[28px] font-semibold tracking-tight text-foreground/80 sm:text-[30px]">
            {t('header.line1')}
          </p>
          <p className="text-[28px] font-semibold tracking-tight text-foreground/80 sm:text-[30px]">
            {t('header.line2')}
          </p>
        </div>

        <div className="mt-5 w-full max-w-[500px] sm:mt-6">
                  <form onSubmit={handleLogin} noValidate>
                    <div className="mb-5 sm:mb-[22px]">
                      <Label htmlFor="userId" className="mb-2.5 block text-[16px] font-normal text-[#252a31] sm:mb-3 sm:text-[18px]">
                        {t('auth.login.userId')}
                      </Label>
                      <Input
                        id="userId"
                        name="userId"
                        type="text"
                        autoComplete="username"
                        value={userId}
                        onChange={(event) => {
                          setUserId(event.target.value);
                          setError('');
                        }}
                        placeholder={t('auth.login.userIdPlaceholder')}
                        aria-invalid={Boolean(error)}
                        aria-describedby={error ? 'login-error' : undefined}
                        required
                        className="h-[52px] rounded-[8px] border-[1.5px] border-[#e8eaf0] bg-white px-4 text-[15px] text-[#1f2937] shadow-none placeholder:text-[#aeb6c3] focus-visible:border-[#4257b8] focus-visible:ring-[3px] focus-visible:ring-[#4257b8]/10 sm:h-14 sm:px-5 sm:text-base"
                      />
                    </div>

                    <div>
                      <Label htmlFor="password" className="mb-2.5 block text-[16px] font-normal text-[#252a31] sm:mb-3 sm:text-[18px]">
                        {t('auth.login.password')}
                      </Label>
                      <Input
                        id="password"
                        name="password"
                        type="password"
                        autoComplete="current-password"
                        value={password}
                        onChange={(event) => {
                          setPassword(event.target.value);
                          setError('');
                        }}
                        placeholder={t('auth.login.passwordPlaceholder')}
                        aria-invalid={Boolean(error)}
                        aria-describedby={error ? 'login-error' : undefined}
                        required
                        className="h-[52px] rounded-[8px] border-[1.5px] border-[#e8eaf0] bg-white px-4 text-[15px] text-[#1f2937] shadow-none placeholder:text-[#aeb6c3] focus-visible:border-[#4257b8] focus-visible:ring-[3px] focus-visible:ring-[#4257b8]/10 sm:h-14 sm:px-5 sm:text-base"
                      />
                    </div>

                    {recaptchaSiteKey && (
                      <Script
                        src="https://www.google.com/recaptcha/api.js?onload=__pfmRecaptchaOnload&render=explicit"
                        strategy="afterInteractive"
                        onReady={renderRecaptcha}
                        onError={() => setRecaptchaError(true)}
                      />
                    )}
                    <div className="mt-5 min-h-[78px]" aria-label={t('auth.login.recaptcha')}>
                      <div ref={recaptchaContainerRef} />
                      {(!recaptchaSiteKey || recaptchaError) && (
                        <p role="alert" className="text-sm text-red-600">{t('auth.error.login.recaptchaUnavailable')}</p>
                      )}
                    </div>
                    <div className="mt-2.5 flex items-center justify-between gap-4 text-[14px] text-[#171717] sm:text-[16px]">
                      <button
                        type="button"
                        onClick={() => setSignupOpen(true)}
                        className="rounded-sm underline-offset-4 transition-colors hover:text-[#4257b8] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4257b8] focus-visible:ring-offset-2"
                      >
                        {t('auth.login.signup')}
                      </button>
                      <button
                        type="button"
                        onClick={() => handlePasswordResetOpenChange(true)}
                        className="rounded-sm underline-offset-4 transition-colors hover:text-[#4257b8] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4257b8] focus-visible:ring-offset-2"
                      >
                        {t('auth.login.forgotPassword')}
                      </button>
                    </div>

                    <Button
                      type="submit"
                      disabled={loading}
                      className="mt-6 flex h-[52px] w-full rounded-[4px] bg-[#1c2340] text-base font-semibold text-white shadow-none hover:bg-[#2a3360] sm:h-14 sm:text-[18px] md:h-14"
                    >
                      {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                      {loading ? t('auth.login.loading') : t('auth.login.submit')}
                    </Button>

                    {error && (
                      <p id="login-error" role="alert" className="mt-3 rounded-[8px] border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-600">
                        {error}
                      </p>
                    )}

                    <footer className="mt-6 text-center text-xs leading-relaxed text-muted-foreground sm:text-sm">
                      <p>{t('footer.address')}</p>
                      <p className="mt-1">{t('footer.rights')}</p>
                    </footer>
                  </form>

                  <>
                    <Dialog open={signupOpen} onOpenChange={setSignupOpen}>
                      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-[640px]">
                        <DialogHeader>
                          <DialogTitle>{t('auth.signup.title')}</DialogTitle>
                          <DialogDescription>
                            {t('auth.signup.description')}
                          </DialogDescription>
                        </DialogHeader>

                        <form className="space-y-4" onSubmit={handleSignupSubmit} noValidate>
                          <div className="grid gap-4 sm:grid-cols-2">
                            <div className="space-y-2">
                              <Label htmlFor="signup-name">{t('auth.signup.name')}</Label>
                              <Input
                                id="signup-name"
                                name="name"
                                autoComplete="name"
                                value={signupForm.name}
                                onChange={(event) => updateSignupForm('name', event.target.value)}
                                aria-invalid={Boolean(signupError)}
                                aria-describedby={signupError ? 'signup-error' : undefined}
                                className="min-h-11"
                                minLength={2}
                                maxLength={100}
                                required
                              />
                            </div>
                            <div className="space-y-2">
                              <Label htmlFor="signup-user-id">{t('auth.signup.loginId')}</Label>
                              <Input
                                id="signup-user-id"
                                name="userId"
                                autoComplete="username"
                                value={signupForm.userId}
                                onChange={(event) => updateSignupForm('userId', event.target.value)}
                                aria-invalid={Boolean(signupError)}
                                aria-describedby={signupError ? 'signup-error' : undefined}
                                className="min-h-11"
                                minLength={4}
                                maxLength={50}
                                required
                              />
                            </div>
                          </div>

                          <div className="grid gap-4 sm:grid-cols-2">
                            <div className="space-y-2">
                              <Label htmlFor="signup-password">{t('auth.signup.password')}</Label>
                              <Input
                                id="signup-password"
                                name="password"
                                type="password"
                                autoComplete="new-password"
                                value={signupForm.password}
                                onChange={(event) => updateSignupForm('password', event.target.value)}
                                aria-invalid={Boolean(signupError)}
                                aria-describedby={signupError ? 'signup-error' : undefined}
                                className="min-h-11"
                                minLength={8}
                                maxLength={100}
                                required
                              />
                            </div>
                            <div className="space-y-2">
                              <Label htmlFor="signup-organization">{t('auth.signup.organization')}</Label>
                              <Input
                                id="signup-organization"
                                name="organization"
                                autoComplete="organization"
                                value={signupForm.organization}
                                onChange={(event) => updateSignupForm('organization', event.target.value)}
                                className="min-h-11"
                                maxLength={150}
                                placeholder={t('auth.signup.optional')}
                              />
                            </div>
                          </div>

                          <div className="space-y-2">
                            <Label htmlFor="signup-purpose">{t('auth.signup.purpose')}</Label>
                            <Textarea
                              id="signup-purpose"
                              name="purpose"
                              autoComplete="off"
                              value={signupForm.purpose}
                              onChange={(event) => updateSignupForm('purpose', event.target.value)}
                              aria-invalid={Boolean(signupError)}
                              aria-describedby={signupError ? 'signup-error' : undefined}
                              minLength={2}
                              required
                              className="min-h-[92px]"
                            />
                          </div>

                          {signupSuccess && (
                            <div role="status" aria-live="polite" className="rounded-[8px] border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
                              <div className="flex items-start gap-2">
                                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                                <span>{signupSuccess}</span>
                              </div>
                            </div>
                          )}

                          {signupError && (
                            <p id="signup-error" role="alert" className="rounded-[8px] border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-600">
                              {signupError}
                            </p>
                          )}

                          <Button type="submit" className="min-h-11 w-full" disabled={signupLoading}>
                            {signupLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                            {signupLoading ? t('auth.signup.loading') : t('auth.signup.submit')}
                          </Button>
                        </form>

                        <div className="h-px bg-border" />

                        <form className="space-y-3" onSubmit={handleStatusLookup} noValidate>
                          <div>
                            <h3 className="text-sm font-medium text-foreground">{t('auth.status.title')}</h3>
                            <p className="mt-1 text-xs text-muted-foreground">
                              {t('auth.status.description')}
                            </p>
                          </div>
                          <div className="flex flex-col gap-2 sm:flex-row">
                            <div className="flex-1">
                              <Label htmlFor="status-user-id" className="mb-2 block text-sm">
                                {t('auth.status.lookupLoginId')}
                              </Label>
                              <Input
                                id="status-user-id"
                                name="userId"
                                autoComplete="username"
                                value={statusLookupUserId}
                                onChange={(event) => {
                                  setStatusLookupUserId(event.target.value);
                                  setStatusError('');
                                }}
                                placeholder={t('auth.status.loginIdPlaceholder')}
                                aria-invalid={Boolean(statusError)}
                                aria-describedby={statusError ? 'status-error' : undefined}
                                className="min-h-11"
                              />
                            </div>
                            <Button type="submit" variant="outline" className="min-h-11 sm:self-end" disabled={statusLoading}>
                              {statusLoading ? (
                                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                              ) : (
                                <Search className="mr-2 h-4 w-4" />
                              )}
                              {t('auth.status.lookup')}
                            </Button>
                          </div>

                          {statusResult && (
                            <div className="rounded-[8px] border bg-muted/30 p-3 text-sm">
                              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                                <div>
                                  <p className="font-medium">{statusResult.userId}</p>
                                  <p className="mt-1 text-xs text-muted-foreground">
                                    {t(STATUS_DESCRIPTION_KEYS[statusResult.status])}
                                  </p>
                                </div>
                                <StatusBadge status={statusResult.status} translate={t} />
                              </div>
                              <dl className="mt-3 grid gap-2 text-xs text-muted-foreground sm:grid-cols-2">
                                <div>
                                  <dt className="font-medium text-foreground">{t('auth.status.requestedAt')}</dt>
                                  <dd>{formatDateTime(statusResult.requestedAt, language)}</dd>
                                </div>
                                <div>
                                  <dt className="font-medium text-foreground">{t('auth.status.reviewedAt')}</dt>
                                  <dd>{formatDateTime(statusResult.reviewedAt, language)}</dd>
                                </div>
                              </dl>
                            </div>
                          )}

                          {statusError && (
                            <p id="status-error" role="alert" className="rounded-[8px] border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-600">
                              {statusError}
                            </p>
                          )}
                        </form>
                      </DialogContent>
                    </Dialog>

                    <Dialog open={passwordResetOpen} onOpenChange={handlePasswordResetOpenChange}>
                        <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-[560px]">
                          <DialogHeader>
                            <DialogTitle>{t('auth.passwordReset.title')}</DialogTitle>
                            <DialogDescription>
                              {t('auth.passwordReset.description')}
                            </DialogDescription>
                          </DialogHeader>

                          <form className="space-y-4" onSubmit={handlePasswordResetCodeRequest} noValidate>
                            <div className="grid gap-4 sm:grid-cols-2">
                              <div className="space-y-2">
                                <Label htmlFor="password-reset-user-id">{t('auth.signup.loginId')}</Label>
                                <Input
                                  id="password-reset-user-id"
                                  name="userId"
                                  autoComplete="username"
                                  value={passwordResetForm.userId}
                                  onChange={(event) => updatePasswordResetForm('userId', event.target.value)}
                                  aria-invalid={Boolean(passwordResetError)}
                                  aria-describedby={passwordResetError ? 'password-reset-error' : undefined}
                                  className="min-h-11"
                                  minLength={4}
                                  maxLength={50}
                                  required
                                />
                              </div>
                              <div className="space-y-2">
                                <Label htmlFor="password-reset-email">{t('auth.passwordReset.verifiedEmail')}</Label>
                                <Input
                                  id="password-reset-email"
                                  name="email"
                                  type="email"
                                  inputMode="email"
                                  autoComplete="email"
                                  value={passwordResetForm.email}
                                  onChange={(event) => updatePasswordResetForm('email', event.target.value)}
                                  aria-invalid={Boolean(passwordResetError)}
                                  aria-describedby={passwordResetError ? 'password-reset-error' : undefined}
                                  className="min-h-11"
                                  required
                                />
                              </div>
                            </div>

                            <Button
                              type="submit"
                              variant="outline"
                              className="min-h-11 w-full"
                              disabled={passwordResetCodeLoading || passwordResetLoading}
                            >
                              {passwordResetCodeLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                              {passwordResetCodeLoading
                                ? t('auth.passwordReset.requestingCode')
                                : t('auth.passwordReset.requestCode')}
                            </Button>
                          </form>

                          {passwordResetCodeRequested && (
                            <form className="space-y-4" onSubmit={handlePasswordResetSubmit} noValidate>
                              <div className="space-y-2">
                                <Label htmlFor="password-reset-code">{t('auth.passwordReset.verificationCode')}</Label>
                                <Input
                                  id="password-reset-code"
                                  name="code"
                                  inputMode="numeric"
                                  autoComplete="one-time-code"
                                  pattern="[0-9]{6}"
                                  maxLength={6}
                                  value={passwordResetForm.code}
                                  onChange={(event) => updatePasswordResetForm('code', event.target.value.replace(/\D/g, ''))}
                                  placeholder={t('auth.passwordReset.sixDigitPlaceholder')}
                                  aria-invalid={Boolean(passwordResetError)}
                                  aria-describedby={passwordResetError ? 'password-reset-error' : undefined}
                                  className="min-h-11"
                                  required
                                />
                              </div>

                              <div className="grid gap-4 sm:grid-cols-2">
                                <div className="space-y-2">
                                  <Label htmlFor="password-reset-new-password">{t('auth.passwordReset.newPassword')}</Label>
                                  <Input
                                    id="password-reset-new-password"
                                    name="newPassword"
                                    type="password"
                                    autoComplete="new-password"
                                    value={passwordResetForm.newPassword}
                                    onChange={(event) => updatePasswordResetForm('newPassword', event.target.value)}
                                    aria-invalid={Boolean(passwordResetError)}
                                    aria-describedby={passwordResetError ? 'password-reset-error' : undefined}
                                    className="min-h-11"
                                    minLength={8}
                                    maxLength={100}
                                    required
                                  />
                                </div>
                                <div className="space-y-2">
                                  <Label htmlFor="password-reset-confirm-password">{t('auth.passwordReset.confirmPassword')}</Label>
                                  <Input
                                    id="password-reset-confirm-password"
                                    name="confirmPassword"
                                    type="password"
                                    autoComplete="new-password"
                                    value={passwordResetForm.confirmPassword}
                                    onChange={(event) => updatePasswordResetForm('confirmPassword', event.target.value)}
                                    aria-invalid={Boolean(passwordResetError)}
                                    aria-describedby={passwordResetError ? 'password-reset-error' : undefined}
                                    className="min-h-11"
                                    minLength={8}
                                    maxLength={100}
                                    required
                                  />
                                </div>
                              </div>

                              <Button
                                type="submit"
                                className="min-h-11 w-full"
                                disabled={passwordResetCodeLoading || passwordResetLoading}
                              >
                                {passwordResetLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                                {passwordResetLoading
                                  ? t('auth.passwordReset.changing')
                                  : t('auth.passwordReset.confirm')}
                              </Button>
                            </form>
                          )}

                          {passwordResetSuccess && (
                            <div role="status" aria-live="polite" className="rounded-[8px] border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
                              <div className="flex items-start gap-2">
                                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                                <span>{passwordResetSuccess}</span>
                              </div>
                            </div>
                          )}

                          {passwordResetError && (
                            <p id="password-reset-error" role="alert" className="rounded-[8px] border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-600">
                              {passwordResetError}
                            </p>
                          )}
                        </DialogContent>
                    </Dialog>
                  </>
        </div>
      </section>

      <Dialog open={emailVerificationOpen} onOpenChange={handleEmailVerificationOpenChange}>
        <DialogContent className="sm:max-w-[520px]">
          <DialogHeader>
            <DialogTitle>{t('auth.verification.title')}</DialogTitle>
            <DialogDescription>
              {emailVerificationLoginId
                ? `${emailVerificationLoginId} ${t('auth.verification.accountDescriptionSuffix')}`
                : t('auth.verification.description')}
            </DialogDescription>
          </DialogHeader>

          <form className="space-y-3" onSubmit={handleEmailVerificationRequest} noValidate>
            <div className="space-y-2">
              <Label htmlFor="verification-email">{t('auth.verification.email')}</Label>
              <Input
                id="verification-email"
                name="email"
                type="email"
                inputMode="email"
                autoComplete="email"
                value={emailVerificationEmail}
                onChange={(event) => setEmailVerificationEmail(event.target.value)}
                placeholder="researcher@example.com"
                aria-invalid={Boolean(emailVerificationError)}
                aria-describedby={emailVerificationError ? 'email-verification-error' : undefined}
                className="min-h-11"
                required
              />
            </div>
            <Button
              type="submit"
              variant="outline"
              className="min-h-11 w-full"
              disabled={emailVerificationRequestLoading || emailVerificationConfirmLoading}
            >
              {emailVerificationRequestLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {emailVerificationRequestLoading
                ? t('auth.verification.sendingCode')
                : t('auth.verification.sendCode')}
            </Button>
          </form>

          <form className="space-y-3" onSubmit={handleEmailVerificationConfirm} noValidate>
            <div className="space-y-2">
              <Label htmlFor="verification-code">{t('auth.verification.code')}</Label>
              <Input
                id="verification-code"
                name="code"
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="[0-9]{6}"
                maxLength={6}
                value={emailVerificationCode}
                onChange={(event) => setEmailVerificationCode(event.target.value)}
                placeholder={t('auth.passwordReset.sixDigitPlaceholder')}
                aria-invalid={Boolean(emailVerificationError)}
                aria-describedby={emailVerificationError ? 'email-verification-error' : undefined}
                className="min-h-11"
                required
              />
            </div>

            {emailVerificationSuccess && (
              <div role="status" aria-live="polite" className="rounded-[8px] border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
                <div className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{emailVerificationSuccess}</span>
                </div>
              </div>
            )}

            {emailVerificationError && (
              <p id="email-verification-error" role="alert" className="rounded-[8px] border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-600">
                {emailVerificationError}
              </p>
            )}

            <div className="flex flex-col gap-2 sm:flex-row">
              <Button
                type="button"
                variant="outline"
                className="min-h-11 sm:flex-1"
                disabled={emailVerificationRequestLoading || emailVerificationConfirmLoading}
                onClick={closeEmailVerification}
              >
                {t('auth.verification.backToLogin')}
              </Button>
              <Button
                type="submit"
                className="min-h-11 sm:flex-1"
                disabled={emailVerificationRequestLoading || emailVerificationConfirmLoading}
              >
                {emailVerificationConfirmLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {emailVerificationConfirmLoading
                  ? t('auth.verification.confirming')
                  : t('auth.verification.confirmAndLogin')}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
