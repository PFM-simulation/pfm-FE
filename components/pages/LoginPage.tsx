'use client';

import React, { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  ApiError,
  clearTokens,
  confirmEmailVerification,
  createAccountRequest,
  getMyAccountRequestStatus,
  login,
  requestPasswordResetCode,
  requestEmailVerification,
  resetPassword,
  type AccountRequestResponse,
  type AccountRequestStatus,
} from '@/lib/auth';
import { CheckCircle2, KeyRound, Loader2, Search } from 'lucide-react';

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

const STATUS_LABELS: Record<AccountRequestStatus['status'], string> = {
  pending: '승인 대기',
  approved: '승인 완료',
  rejected: '반려',
};

const STATUS_DESCRIPTIONS: Record<AccountRequestStatus['status'], string> = {
  pending: '관리자가 신청 내용을 검토하고 있습니다.',
  approved: '계정이 승인되었습니다. 이제 로그인할 수 있습니다.',
  rejected: '신청이 반려되었습니다. 필요하면 관리자에게 문의해 주세요.',
};

function getLoginErrorMessage(error: unknown) {
  if (error instanceof ApiError) {
    if (error.code === 'UNAUTHORIZED') {
      return '아이디 또는 비밀번호가 올바르지 않습니다.';
    }
    if (error.code === 'FORBIDDEN') {
      return '승인되지 않았거나 비활성화된 계정입니다.';
    }
    return error.message;
  }

  return '로그인 중 오류가 발생했습니다.';
}

function getSignupErrorMessage(error: unknown) {
  if (error instanceof ApiError) {
    if (error.code === 'CONFLICT' || error.status === 409) {
      return '이미 같은 로그인 아이디의 계정이 있거나 처리 대기 중인 신청이 있습니다.';
    }
    if (error.code === 'VALIDATION_ERROR' || error.status === 422) {
      return '입력값을 확인해 주세요. 아이디는 4자 이상, 비밀번호는 8자 이상이어야 합니다.';
    }
    return error.message;
  }

  return '회원가입 신청 중 오류가 발생했습니다.';
}

function getStatusLookupErrorMessage(error: unknown) {
  if (error instanceof ApiError) {
    if (error.code === 'NOT_FOUND' || error.status === 404) {
      return '해당 로그인 아이디의 신청 내역이 없습니다.';
    }
    if (error.code === 'VALIDATION_ERROR' || error.status === 422) {
      return '조회할 로그인 아이디를 확인해 주세요.';
    }
    return error.message;
  }

  return '신청 상태를 조회하는 중 오류가 발생했습니다.';
}

function getEmailVerificationErrorMessage(error: unknown) {
  if (error instanceof ApiError) {
    if (error.code === 'VALIDATION_ERROR' || error.status === 400 || error.status === 422) {
      return '이메일 주소 또는 인증 코드를 확인해 주세요.';
    }
    if (error.code === 'EMAIL_VERIFICATION_CODE_INVALID') {
      return '인증 코드가 올바르지 않거나 만료되었습니다.';
    }
    if (error.code === 'EMAIL_ALREADY_USED') {
      return '이미 다른 계정에서 인증한 이메일입니다.';
    }
    if (error.code === 'EMAIL_ALREADY_VERIFIED' || error.status === 409) {
      return '이미 이메일 인증이 완료된 계정입니다. 다시 로그인해 주세요.';
    }
    if (
      error.code === 'EMAIL_SMTP_CONFIGURATION_INVALID' ||
      error.code === 'EMAIL_SMTP_AUTH_FAILED' ||
      error.code === 'EMAIL_SMTP_DELIVERY_FAILED'
    ) {
      return '인증 메일 발송 설정에 문제가 있습니다. 관리자에게 문의해 주세요.';
    }
    if (error.code === 'UNAUTHORIZED') {
      return '로그인 세션이 만료되었습니다. 다시 로그인해 주세요.';
    }
    if (error.code === 'FORBIDDEN') {
      return '현재 계정 상태로 이메일 인증을 진행할 수 없습니다.';
    }
    return error.message;
  }

  return '이메일 인증 처리 중 오류가 발생했습니다.';
}

function getPasswordResetErrorMessage(error: unknown) {
  if (error instanceof ApiError) {
    if (error.code === 'PASSWORD_RESET_CODE_INVALID') {
      return '계정 정보 또는 인증 코드가 일치하지 않거나 만료되었습니다.';
    }
    if (error.code === 'VALIDATION_ERROR' || error.status === 400 || error.status === 422) {
      return '로그인 아이디, 이메일, 인증 코드, 새 비밀번호를 확인해 주세요.';
    }
    if (
      error.code === 'EMAIL_SMTP_CONFIGURATION_INVALID' ||
      error.code === 'EMAIL_SMTP_AUTH_FAILED' ||
      error.code === 'EMAIL_SMTP_DELIVERY_FAILED'
    ) {
      return '비밀번호 재설정 메일 발송 설정에 문제가 있습니다. 관리자에게 문의해 주세요.';
    }
    return error.message;
  }

  return '비밀번호 재설정 처리 중 오류가 발생했습니다.';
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

function formatDateTime(value: string | null | undefined) {
  if (!value) return '-';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;

  return new Intl.DateTimeFormat('ko-KR', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}

function StatusBadge({ status }: { status: AccountRequestStatus['status'] }) {
  if (status === 'approved') {
    return <Badge className="bg-emerald-600 hover:bg-emerald-600">{STATUS_LABELS[status]}</Badge>;
  }

  if (status === 'rejected') {
    return <Badge variant="destructive">{STATUS_LABELS[status]}</Badge>;
  }

  return <Badge variant="secondary">{STATUS_LABELS[status]}</Badge>;
}

export function LoginPage() {
  const [userId, setUserId] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [signupOpen, setSignupOpen] = useState(false);
  const [signupForm, setSignupForm] = useState<SignupFormState>(INITIAL_SIGNUP_FORM);
  const [signupLoading, setSignupLoading] = useState(false);
  const [signupError, setSignupError] = useState('');
  const [signupSuccess, setSignupSuccess] = useState('');

  const [statusLookupUserId, setStatusLookupUserId] = useState('');
  const [statusLoading, setStatusLoading] = useState(false);
  const [statusError, setStatusError] = useState('');
  const [statusResult, setStatusResult] = useState<RequestStatusView | null>(null);

  const [emailVerificationOpen, setEmailVerificationOpen] = useState(false);
  const [emailVerificationLoginId, setEmailVerificationLoginId] = useState('');
  const [emailVerificationEmail, setEmailVerificationEmail] = useState('');
  const [emailVerificationCode, setEmailVerificationCode] = useState('');
  const [emailVerificationRequestLoading, setEmailVerificationRequestLoading] = useState(false);
  const [emailVerificationConfirmLoading, setEmailVerificationConfirmLoading] = useState(false);
  const [emailVerificationError, setEmailVerificationError] = useState('');
  const [emailVerificationSuccess, setEmailVerificationSuccess] = useState('');

  const [passwordResetOpen, setPasswordResetOpen] = useState(false);
  const [passwordResetForm, setPasswordResetForm] = useState<PasswordResetFormState>(
    INITIAL_PASSWORD_RESET_FORM,
  );
  const [passwordResetCodeRequested, setPasswordResetCodeRequested] = useState(false);
  const [passwordResetCodeLoading, setPasswordResetCodeLoading] = useState(false);
  const [passwordResetLoading, setPasswordResetLoading] = useState(false);
  const [passwordResetError, setPasswordResetError] = useState('');
  const [passwordResetSuccess, setPasswordResetSuccess] = useState('');

  const updateSignupForm = (field: keyof SignupFormState, value: string) => {
    setSignupForm((current) => ({ ...current, [field]: value }));
  };

  const updatePasswordResetForm = (field: keyof PasswordResetFormState, value: string) => {
    setPasswordResetForm((current) => ({ ...current, [field]: value }));
  };

  const resetEmailVerificationState = () => {
    setEmailVerificationOpen(false);
    setEmailVerificationLoginId('');
    setEmailVerificationEmail('');
    setEmailVerificationCode('');
    setEmailVerificationRequestLoading(false);
    setEmailVerificationConfirmLoading(false);
    setEmailVerificationError('');
    setEmailVerificationSuccess('');
  };

  const handleEmailVerificationOpenChange = (open: boolean) => {
    if (open) {
      setEmailVerificationOpen(true);
      return;
    }

    clearTokens();
    resetEmailVerificationState();
  };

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
    setLoading(true);
    setError('');

    try {
      const response = await login({ userId, password });
      if (!response.user.emailVerified) {
        setEmailVerificationLoginId(response.user.loginId);
        setEmailVerificationEmail(response.user.email ?? '');
        setEmailVerificationCode('');
        setEmailVerificationError('');
        setEmailVerificationSuccess('이메일 인증을 완료해야 PFM 워크벤치에 접속할 수 있습니다.');
        setEmailVerificationOpen(true);
        return;
      }

      window.location.href = '/simulation2';
    } catch (err: unknown) {
      setError(getLoginErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const handleSignupSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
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
      setSignupSuccess('회원가입 신청이 접수되었습니다. 관리자 승인 후 로그인할 수 있습니다.');
      setStatusResult(toStatusView(response));
      setStatusLookupUserId(response.userId);
      setSignupForm((current) => ({ ...current, password: '' }));
    } catch (err: unknown) {
      setSignupError(getSignupErrorMessage(err));
    } finally {
      setSignupLoading(false);
    }
  };

  const handleStatusLookup = async (event: React.FormEvent) => {
    event.preventDefault();
    const lookupUserId = statusLookupUserId.trim() || signupForm.userId.trim();

    if (!lookupUserId) {
      setStatusError('조회할 로그인 아이디를 입력해 주세요.');
      setStatusResult(null);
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
      setStatusError(getStatusLookupErrorMessage(err));
    } finally {
      setStatusLoading(false);
    }
  };

  const handleEmailVerificationRequest = async (event: React.FormEvent) => {
    event.preventDefault();
    const email = emailVerificationEmail.trim();

    if (!email) {
      setEmailVerificationError('인증할 이메일 주소를 입력해 주세요.');
      return;
    }

    setEmailVerificationRequestLoading(true);
    setEmailVerificationError('');

    try {
      const response = await requestEmailVerification({ email });
      setEmailVerificationEmail(response.email);
      setEmailVerificationSuccess(
        `인증 코드가 발송되었습니다. 만료 시각: ${formatDateTime(response.expiresAt)}`,
      );
    } catch (err: unknown) {
      setEmailVerificationError(getEmailVerificationErrorMessage(err));
    } finally {
      setEmailVerificationRequestLoading(false);
    }
  };

  const handleEmailVerificationConfirm = async (event: React.FormEvent) => {
    event.preventDefault();
    const email = emailVerificationEmail.trim();
    const code = emailVerificationCode.trim();

    if (!email) {
      setEmailVerificationError('인증할 이메일 주소를 입력해 주세요.');
      return;
    }

    if (!/^\d{6}$/.test(code)) {
      setEmailVerificationError('인증 코드는 6자리 숫자로 입력해 주세요.');
      return;
    }

    setEmailVerificationConfirmLoading(true);
    setEmailVerificationError('');

    try {
      const response = await confirmEmailVerification({ email, code });
      if (response.emailVerified) {
        setEmailVerificationSuccess('이메일 인증이 완료되었습니다. 워크벤치로 이동합니다.');
        window.location.href = '/simulation2';
        return;
      }

      setEmailVerificationError('이메일 인증 완료 여부를 확인할 수 없습니다. 다시 시도해 주세요.');
    } catch (err: unknown) {
      setEmailVerificationError(getEmailVerificationErrorMessage(err));
    } finally {
      setEmailVerificationConfirmLoading(false);
    }
  };

  const handlePasswordResetCodeRequest = async (event: React.FormEvent) => {
    event.preventDefault();
    const resetUserId = passwordResetForm.userId.trim();
    const email = passwordResetForm.email.trim();

    if (!resetUserId || !email) {
      setPasswordResetError('로그인 아이디와 인증된 이메일 주소를 입력해 주세요.');
      return;
    }

    setPasswordResetCodeLoading(true);
    setPasswordResetError('');
    setPasswordResetSuccess('');

    try {
      const response = await requestPasswordResetCode({ userId: resetUserId, email });
      setPasswordResetCodeRequested(true);
      setPasswordResetForm((current) => ({
        ...current,
        userId: resetUserId,
        email,
        code: '',
        newPassword: '',
        confirmPassword: '',
      }));
      setPasswordResetSuccess(response.message);
    } catch (err: unknown) {
      setPasswordResetError(getPasswordResetErrorMessage(err));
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
      setPasswordResetError('로그인 아이디와 인증된 이메일 주소를 입력해 주세요.');
      return;
    }

    if (!/^\d{6}$/.test(code)) {
      setPasswordResetError('인증 코드는 6자리 숫자로 입력해 주세요.');
      return;
    }

    if (
      passwordResetForm.newPassword.length < 8 ||
      passwordResetForm.newPassword.length > 100
    ) {
      setPasswordResetError('새 비밀번호는 8자 이상 100자 이하로 입력해 주세요.');
      return;
    }

    if (passwordResetForm.newPassword !== passwordResetForm.confirmPassword) {
      setPasswordResetError('새 비밀번호와 비밀번호 확인이 일치하지 않습니다.');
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
        setPasswordResetSuccess(response.message);
        setPasswordResetCodeRequested(false);
        setPasswordResetForm((current) => ({
          ...current,
          code: '',
          newPassword: '',
          confirmPassword: '',
        }));
        return;
      }

      setPasswordResetError('비밀번호 재설정 완료 여부를 확인할 수 없습니다. 다시 시도해 주세요.');
    } catch (err: unknown) {
      setPasswordResetError(getPasswordResetErrorMessage(err));
    } finally {
      setPasswordResetLoading(false);
    }
  };

  return (
    <div className="min-h-[680px] bg-[#eef0f5] px-3 py-6 md:px-6 md:py-8">
      <div className="mx-auto flex w-full max-w-[1080px] items-center justify-center">
        <Card className="w-full overflow-hidden rounded-[8px] border-0 bg-white shadow-[0_2px_8px_rgba(0,0,0,0.06),0_20px_60px_rgba(0,0,0,0.08)]">
          <CardContent className="p-0">
            <div className="grid lg:grid-cols-[1.08fr_1fr]">
              <div className="relative overflow-hidden bg-[#1c2340] px-8 py-10 text-white md:px-10 md:py-11">
                <div className="relative z-10 flex h-full flex-col">
                  <div className="mb-12 flex items-center gap-3">
                    <div className="flex h-9 w-9 items-center justify-center rounded-[8px] border border-white/15 bg-white/10 text-[10px] font-semibold tracking-[0.02em] text-white">
                      CMSL
                    </div>
                    <div className="text-[11px] font-light leading-[1.5] text-white/55">
                      Computational Materials
                      <br />
                      Science Laboratory
                    </div>
                  </div>

                  <div className="inline-flex w-fit items-center gap-2 rounded-full border border-white/12 px-[11px] py-1 text-[10px] uppercase tracking-[0.1em] text-white/55">
                    <span className="h-[5px] w-[5px] rounded-full bg-[#6d9cff]" />
                    Internal Access
                  </div>

                  <h1 className="mt-5 text-[28px] font-semibold leading-[1.25] text-white">
                    CMSL
                    <br />
                    Account Login
                  </h1>
                  <p className="mb-9 mt-3 text-[13px] font-light leading-[1.75] text-white/60">
                    승인된 계정으로만 PFM 시뮬레이션 워크벤치에 접속할 수 있습니다.
                  </p>

                  <div className="mt-auto space-y-0.5">
                    <div className="flex gap-3 border-t border-white/10 py-3.5">
                      <span className="min-w-[14px] pt-0.5 text-[10px] font-medium tracking-[0.05em] text-white/30">01</span>
                      <div>
                        <p className="mb-1 text-[11px] uppercase tracking-[0.06em] text-white/40">Access Policy</p>
                        <p className="text-[12.5px] font-light leading-[1.55] text-white/65">
                          신규 사용자는 회원가입 신청 후 관리자 승인을 받아야 합니다.
                        </p>
                      </div>
                    </div>
                    <div className="flex gap-3 border-t border-white/10 py-3.5">
                      <span className="min-w-[14px] pt-0.5 text-[10px] font-medium tracking-[0.05em] text-white/30">02</span>
                      <div>
                        <p className="mb-1 text-[11px] uppercase tracking-[0.06em] text-white/40">Account Status</p>
                        <p className="text-[12.5px] font-light leading-[1.55] text-white/65">
                          신청 상태는 로그인 화면의 회원가입 요청 모달에서 확인할 수 있습니다.
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="bg-white px-8 py-10 md:px-10 md:py-11">
                <CardHeader className="space-y-0 border-0 p-0">
                  <div className="mb-5 inline-flex w-fit items-center gap-1.5 rounded-full border border-[#bbf0d4] bg-[#f0faf5] px-2.5 py-1 text-[10px] uppercase tracking-[0.08em] text-[#1a9c5b]">
                    <span className="h-[6px] w-[6px] rounded-full bg-[#1a9c5b]" />
                    Approved Users Only
                  </div>
                  <CardTitle className="text-2xl font-semibold text-[#111827]">
                    로그인
                  </CardTitle>
                  <CardDescription className="mb-[30px] mt-1 text-[13px] font-light text-[#6b7280]">
                    승인된 CMSL 계정 정보로 로그인하세요.
                  </CardDescription>
                </CardHeader>

                <CardContent className="space-y-0 p-0">
                  <form onSubmit={handleLogin}>
                    <div className="mb-[13px]">
                      <Label htmlFor="userId" className="mb-[7px] block text-[11px] font-normal uppercase tracking-[0.07em] text-[#6b7280]">
                        아이디
                      </Label>
                      <Input
                        id="userId"
                        type="text"
                        value={userId}
                        onChange={(event) => setUserId(event.target.value)}
                        placeholder="아이디를 입력하세요"
                        required
                        className="h-auto rounded-[8px] border-[1.5px] border-[#e8eaf0] bg-[#f8f9fb] px-[14px] py-[11px] text-sm text-[#1f2937] shadow-none placeholder:text-[#aeb6c3] focus-visible:border-[#4f6ef7] focus-visible:bg-white focus-visible:ring-[3px] focus-visible:ring-[rgba(79,110,247,0.1)]"
                      />
                    </div>

                    <div className="mb-[13px]">
                      <Label htmlFor="password" className="mb-[7px] block text-[11px] font-normal uppercase tracking-[0.07em] text-[#6b7280]">
                        비밀번호
                      </Label>
                      <Input
                        id="password"
                        type="password"
                        value={password}
                        onChange={(event) => setPassword(event.target.value)}
                        placeholder="비밀번호를 입력하세요"
                        required
                        className="h-auto rounded-[8px] border-[1.5px] border-[#e8eaf0] bg-[#f8f9fb] px-[14px] py-[11px] text-sm text-[#1f2937] shadow-none placeholder:text-[#aeb6c3] focus-visible:border-[#4f6ef7] focus-visible:bg-white focus-visible:ring-[3px] focus-visible:ring-[rgba(79,110,247,0.1)]"
                      />
                    </div>

                    <Button
                      type="submit"
                      disabled={loading}
                      className="mt-[18px] h-auto w-full rounded-[8px] bg-[#1c2340] py-[13px] text-sm font-medium text-white hover:bg-[#2a3360]"
                    >
                      {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                      {loading ? '로그인 중...' : '로그인'}
                    </Button>

                    {error && (
                      <p className="mt-3 rounded-[8px] border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-600">
                        {error}
                      </p>
                    )}
                  </form>

                  <div className="my-[22px] h-px bg-[#f3f4f6]" />

                  <div className="rounded-[8px] border-[1.5px] border-[#e8eaf0] bg-[#f8f9fb] px-4 py-[14px]">
                    <p className="mb-[5px] text-[11px] uppercase tracking-[0.07em] text-[#6b7280]">
                      계정이 없으신가요?
                    </p>
                    <p className="text-xs font-light leading-[1.6] text-[#6b7280]">
                      회원가입 신청은 관리자 승인 후 계정으로 전환됩니다.
                    </p>
                    <Dialog open={signupOpen} onOpenChange={setSignupOpen}>
                      <DialogTrigger asChild>
                        <Button
                          type="button"
                          variant="outline"
                          className="mt-3 h-auto w-full rounded-[8px] border-[#cfd5df] bg-white py-2.5 text-sm"
                        >
                          회원가입 요청
                        </Button>
                      </DialogTrigger>
                      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-[640px]">
                        <DialogHeader>
                          <DialogTitle>회원가입 요청</DialogTitle>
                          <DialogDescription>
                            신청이 접수되면 관리자가 Admin Requests 화면에서 승인 또는 반려합니다.
                          </DialogDescription>
                        </DialogHeader>

                        <form className="space-y-4" onSubmit={handleSignupSubmit}>
                          <div className="grid gap-4 sm:grid-cols-2">
                            <div className="space-y-2">
                              <Label htmlFor="signup-name">이름</Label>
                              <Input
                                id="signup-name"
                                value={signupForm.name}
                                onChange={(event) => updateSignupForm('name', event.target.value)}
                                minLength={2}
                                maxLength={100}
                                required
                              />
                            </div>
                            <div className="space-y-2">
                              <Label htmlFor="signup-user-id">로그인 아이디</Label>
                              <Input
                                id="signup-user-id"
                                value={signupForm.userId}
                                onChange={(event) => updateSignupForm('userId', event.target.value)}
                                minLength={4}
                                maxLength={50}
                                required
                              />
                            </div>
                          </div>

                          <div className="grid gap-4 sm:grid-cols-2">
                            <div className="space-y-2">
                              <Label htmlFor="signup-password">비밀번호</Label>
                              <Input
                                id="signup-password"
                                type="password"
                                value={signupForm.password}
                                onChange={(event) => updateSignupForm('password', event.target.value)}
                                minLength={8}
                                maxLength={100}
                                required
                              />
                            </div>
                            <div className="space-y-2">
                              <Label htmlFor="signup-organization">소속 기관</Label>
                              <Input
                                id="signup-organization"
                                value={signupForm.organization}
                                onChange={(event) => updateSignupForm('organization', event.target.value)}
                                maxLength={150}
                                placeholder="선택 입력"
                              />
                            </div>
                          </div>

                          <div className="space-y-2">
                            <Label htmlFor="signup-purpose">사용 목적</Label>
                            <Textarea
                              id="signup-purpose"
                              value={signupForm.purpose}
                              onChange={(event) => updateSignupForm('purpose', event.target.value)}
                              minLength={2}
                              required
                              className="min-h-[92px]"
                            />
                          </div>

                          {signupSuccess && (
                            <div className="rounded-[8px] border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
                              <div className="flex items-start gap-2">
                                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                                <span>{signupSuccess}</span>
                              </div>
                            </div>
                          )}

                          {signupError && (
                            <p className="rounded-[8px] border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-600">
                              {signupError}
                            </p>
                          )}

                          <Button type="submit" className="w-full" disabled={signupLoading}>
                            {signupLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                            {signupLoading ? '신청 제출 중...' : '신청 제출'}
                          </Button>
                        </form>

                        <div className="h-px bg-border" />

                        <form className="space-y-3" onSubmit={handleStatusLookup}>
                          <div>
                            <h3 className="text-sm font-medium text-foreground">신청 상태 조회</h3>
                            <p className="mt-1 text-xs text-muted-foreground">
                              로그인 아이디로 가장 최근 신청 상태를 확인합니다.
                            </p>
                          </div>
                          <div className="flex flex-col gap-2 sm:flex-row">
                            <div className="flex-1">
                              <Label htmlFor="status-user-id" className="sr-only">
                                조회할 로그인 아이디
                              </Label>
                              <Input
                                id="status-user-id"
                                value={statusLookupUserId}
                                onChange={(event) => setStatusLookupUserId(event.target.value)}
                                placeholder="로그인 아이디"
                              />
                            </div>
                            <Button type="submit" variant="outline" disabled={statusLoading}>
                              {statusLoading ? (
                                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                              ) : (
                                <Search className="mr-2 h-4 w-4" />
                              )}
                              상태 조회
                            </Button>
                          </div>

                          {statusResult && (
                            <div className="rounded-[8px] border bg-muted/30 p-3 text-sm">
                              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                                <div>
                                  <p className="font-medium">{statusResult.userId}</p>
                                  <p className="mt-1 text-xs text-muted-foreground">
                                    {STATUS_DESCRIPTIONS[statusResult.status]}
                                  </p>
                                </div>
                                <StatusBadge status={statusResult.status} />
                              </div>
                              <dl className="mt-3 grid gap-2 text-xs text-muted-foreground sm:grid-cols-2">
                                <div>
                                  <dt className="font-medium text-foreground">신청일</dt>
                                  <dd>{formatDateTime(statusResult.requestedAt)}</dd>
                                </div>
                                <div>
                                  <dt className="font-medium text-foreground">검토일</dt>
                                  <dd>{formatDateTime(statusResult.reviewedAt)}</dd>
                                </div>
                              </dl>
                            </div>
                          )}

                          {statusError && (
                            <p className="rounded-[8px] border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-600">
                              {statusError}
                            </p>
                          )}
                        </form>
                      </DialogContent>
                    </Dialog>

                    <div className="mt-3 border-t border-[#e8eaf0] pt-3">
                      <p className="text-xs font-light leading-[1.6] text-[#6b7280]">
                        인증된 이메일로 비밀번호 재설정 코드를 받을 수 있습니다.
                      </p>
                      <Dialog open={passwordResetOpen} onOpenChange={handlePasswordResetOpenChange}>
                        <DialogTrigger asChild>
                          <Button
                            type="button"
                            variant="outline"
                            className="mt-3 h-auto w-full rounded-[8px] border-[#cfd5df] bg-white py-2.5 text-sm"
                          >
                            <KeyRound className="mr-2 h-4 w-4" />
                            내 비밀번호 찾기
                          </Button>
                        </DialogTrigger>
                        <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-[560px]">
                          <DialogHeader>
                            <DialogTitle>내 비밀번호 찾기</DialogTitle>
                            <DialogDescription>
                              로그인 아이디와 인증 완료된 이메일 주소를 입력하면 재설정 코드를 받을 수 있습니다.
                            </DialogDescription>
                          </DialogHeader>

                          <form className="space-y-4" onSubmit={handlePasswordResetCodeRequest}>
                            <div className="grid gap-4 sm:grid-cols-2">
                              <div className="space-y-2">
                                <Label htmlFor="password-reset-user-id">로그인 아이디</Label>
                                <Input
                                  id="password-reset-user-id"
                                  value={passwordResetForm.userId}
                                  onChange={(event) => updatePasswordResetForm('userId', event.target.value)}
                                  minLength={4}
                                  maxLength={50}
                                  required
                                />
                              </div>
                              <div className="space-y-2">
                                <Label htmlFor="password-reset-email">인증된 이메일</Label>
                                <Input
                                  id="password-reset-email"
                                  type="email"
                                  value={passwordResetForm.email}
                                  onChange={(event) => updatePasswordResetForm('email', event.target.value)}
                                  required
                                />
                              </div>
                            </div>

                            <Button
                              type="submit"
                              variant="outline"
                              className="w-full"
                              disabled={passwordResetCodeLoading || passwordResetLoading}
                            >
                              {passwordResetCodeLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                              {passwordResetCodeLoading ? '인증 코드 요청 중...' : '이메일 인증 코드 요청'}
                            </Button>
                          </form>

                          {passwordResetCodeRequested && (
                            <form className="space-y-4" onSubmit={handlePasswordResetSubmit}>
                              <div className="space-y-2">
                                <Label htmlFor="password-reset-code">인증 코드</Label>
                                <Input
                                  id="password-reset-code"
                                  inputMode="numeric"
                                  pattern="[0-9]{6}"
                                  maxLength={6}
                                  value={passwordResetForm.code}
                                  onChange={(event) => updatePasswordResetForm('code', event.target.value.replace(/\D/g, ''))}
                                  placeholder="6자리 숫자"
                                  required
                                />
                              </div>

                              <div className="grid gap-4 sm:grid-cols-2">
                                <div className="space-y-2">
                                  <Label htmlFor="password-reset-new-password">새 비밀번호</Label>
                                  <Input
                                    id="password-reset-new-password"
                                    type="password"
                                    value={passwordResetForm.newPassword}
                                    onChange={(event) => updatePasswordResetForm('newPassword', event.target.value)}
                                    minLength={8}
                                    maxLength={100}
                                    required
                                  />
                                </div>
                                <div className="space-y-2">
                                  <Label htmlFor="password-reset-confirm-password">비밀번호 확인</Label>
                                  <Input
                                    id="password-reset-confirm-password"
                                    type="password"
                                    value={passwordResetForm.confirmPassword}
                                    onChange={(event) => updatePasswordResetForm('confirmPassword', event.target.value)}
                                    minLength={8}
                                    maxLength={100}
                                    required
                                  />
                                </div>
                              </div>

                              <Button
                                type="submit"
                                className="w-full"
                                disabled={passwordResetCodeLoading || passwordResetLoading}
                              >
                                {passwordResetLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                                {passwordResetLoading ? '비밀번호 변경 중...' : '확인'}
                              </Button>
                            </form>
                          )}

                          {passwordResetSuccess && (
                            <div className="rounded-[8px] border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
                              <div className="flex items-start gap-2">
                                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                                <span>{passwordResetSuccess}</span>
                              </div>
                            </div>
                          )}

                          {passwordResetError && (
                            <p className="rounded-[8px] border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-600">
                              {passwordResetError}
                            </p>
                          )}
                        </DialogContent>
                      </Dialog>
                    </div>
                  </div>

                  <div className="mt-4 rounded-[8px] bg-slate-50 px-3 py-2 text-xs font-light leading-[1.6] text-slate-500">
                    계정 또는 비밀번호 변경은 관리자에게 문의해 주세요.
                  </div>
                </CardContent>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      <Dialog open={emailVerificationOpen} onOpenChange={handleEmailVerificationOpenChange}>
        <DialogContent className="sm:max-w-[520px]">
          <DialogHeader>
            <DialogTitle>이메일 인증이 필요합니다</DialogTitle>
            <DialogDescription>
              {emailVerificationLoginId
                ? `${emailVerificationLoginId} 계정은 이메일 인증 후 PFM 워크벤치에 접속할 수 있습니다.`
                : '이메일 인증 후 PFM 워크벤치에 접속할 수 있습니다.'}
            </DialogDescription>
          </DialogHeader>

          <form className="space-y-3" onSubmit={handleEmailVerificationRequest}>
            <div className="space-y-2">
              <Label htmlFor="verification-email">이메일</Label>
              <Input
                id="verification-email"
                type="email"
                value={emailVerificationEmail}
                onChange={(event) => setEmailVerificationEmail(event.target.value)}
                placeholder="researcher@example.com"
                required
              />
            </div>
            <Button
              type="submit"
              variant="outline"
              className="w-full"
              disabled={emailVerificationRequestLoading || emailVerificationConfirmLoading}
            >
              {emailVerificationRequestLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {emailVerificationRequestLoading ? '인증 코드 발송 중...' : '인증 코드 발송'}
            </Button>
          </form>

          <form className="space-y-3" onSubmit={handleEmailVerificationConfirm}>
            <div className="space-y-2">
              <Label htmlFor="verification-code">인증 코드</Label>
              <Input
                id="verification-code"
                inputMode="numeric"
                pattern="[0-9]{6}"
                maxLength={6}
                value={emailVerificationCode}
                onChange={(event) => setEmailVerificationCode(event.target.value.replace(/\D/g, ''))}
                placeholder="6자리 숫자"
                required
              />
            </div>

            {emailVerificationSuccess && (
              <div className="rounded-[8px] border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
                <div className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{emailVerificationSuccess}</span>
                </div>
              </div>
            )}

            {emailVerificationError && (
              <p className="rounded-[8px] border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-600">
                {emailVerificationError}
              </p>
            )}

            <div className="flex flex-col gap-2 sm:flex-row">
              <Button
                type="button"
                variant="outline"
                className="sm:flex-1"
                disabled={emailVerificationRequestLoading || emailVerificationConfirmLoading}
                onClick={() => {
                  clearTokens();
                  resetEmailVerificationState();
                }}
              >
                다시 로그인
              </Button>
              <Button
                type="submit"
                className="sm:flex-1"
                disabled={emailVerificationRequestLoading || emailVerificationConfirmLoading}
              >
                {emailVerificationConfirmLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {emailVerificationConfirmLoading ? '인증 확인 중...' : '인증 완료 후 로그인'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
