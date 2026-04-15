'use client';

// LoginPage.tsx
import React, { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { login, ApiError } from '@/lib/auth';
import Link from 'next/link';
import Turnstile from 'react-turnstile';

export function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      await login({ userId: email, password });
      window.location.reload();
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        if (err.code === 'UNAUTHORIZED') {
          setError('아이디 또는 비밀번호가 올바르지 않습니다.');
        } else if (err.code === 'FORBIDDEN') {
          setError('승인되지 않았거나 비활성화된 계정입니다.');
        } else {
          setError(err.message);
        }
      } else {
        setError('로그인 중 오류가 발생했습니다.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[680px] bg-[#eef0f5] px-3 py-6 md:px-6 md:py-8">
      <div className="mx-auto flex w-full max-w-[1080px] items-center justify-center">
        <Card className="w-full overflow-hidden rounded-[20px] border-0 bg-white shadow-[0_2px_8px_rgba(0,0,0,0.06),0_20px_60px_rgba(0,0,0,0.08)]">
          <CardContent className="p-0">
            <div className="grid lg:grid-cols-[1.08fr_1fr]">
              <div className="relative overflow-hidden bg-[#1c2340] px-8 py-10 text-white md:px-10 md:py-11">
                <div className="absolute inset-0 bg-[radial-gradient(ellipse_80%_60%_at_110%_-10%,rgba(99,130,255,0.18)_0%,transparent_60%),radial-gradient(ellipse_60%_50%_at_-10%_110%,rgba(60,90,200,0.12)_0%,transparent_60%)]" />

                <div className="relative z-10 flex h-full flex-col">
                  <div className="mb-12 flex items-center gap-3">
                    <div className="flex h-9 w-9 items-center justify-center rounded-[9px] border border-white/15 bg-white/10 text-[10px] font-semibold tracking-[0.02em] text-white">
                      CMSL
                    </div>
                    <div className="text-[11px] font-light leading-[1.5] text-white/45">
                      Computational Materials
                      <br />
                      Science Laboratory
                    </div>
                  </div>

                  <div className="inline-flex w-fit items-center gap-2 rounded-full border border-white/12 px-[11px] py-1 text-[10px] uppercase tracking-[0.1em] text-white/45">
                    <span className="h-[5px] w-[5px] rounded-full bg-[#6d9cff]" />
                    Internal Access
                  </div>

                  <h1 className="mt-5 text-[28px] font-semibold leading-[1.25] tracking-[-0.5px] text-white">
                    CMSL
                    <br />
                    Account Login
                  </h1>
                  <p className="mb-9 mt-3 text-[13px] font-light leading-[1.75] text-white/40">
                    승인된 내부 계정으로만
                    <br />
                    접속할 수 있습니다.
                  </p>

                  <div className="mt-auto space-y-0.5">
                    <div className="flex gap-3 border-t border-white/6 py-3.5">
                      <span className="min-w-[14px] pt-0.5 text-[10px] font-medium tracking-[0.05em] text-white/20">01</span>
                      <div>
                        <p className="mb-1 text-[11px] uppercase tracking-[0.06em] text-white/30">Access Policy</p>
                        <p className="text-[12.5px] font-light leading-[1.55] text-white/55">
                          신규 사용자는 관리자 승인 후
                          <br />
                          계정이 발급됩니다.
                        </p>
                      </div>
                    </div>
                    <div className="flex gap-3 border-t border-white/6 py-3.5">
                      <span className="min-w-[14px] pt-0.5 text-[10px] font-medium tracking-[0.05em] text-white/20">02</span>
                      <div>
                        <p className="mb-1 text-[11px] uppercase tracking-[0.06em] text-white/30">Sign-In Fields</p>
                        <p className="text-[12.5px] font-light leading-[1.55] text-white/55">
                          아이디와 비밀번호 입력 후
                          <br />
                          보안 확인을 완료해야 로그인할 수 있습니다.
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
                  <CardTitle className="text-2xl font-semibold tracking-[-0.3px] text-[#111827]">
                    로그인
                  </CardTitle>
                  <CardDescription className="mb-[30px] mt-1 text-[13px] font-light text-[#b0b7c3]">
                    승인된 CMSL 계정 정보로 로그인하세요.
                  </CardDescription>
                </CardHeader>

                <CardContent className="space-y-0 p-0">
                  <form onSubmit={handleLogin}>
                    <div className="mb-[13px]">
                      <Label htmlFor="email" className="mb-[7px] block text-[11px] font-normal uppercase tracking-[0.07em] text-[#9ca3af]">
                        아이디
                      </Label>
                      <Input
                        id="email"
                        type="text"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="아이디를 입력하세요"
                        required
                        className="h-auto rounded-[10px] border-[1.5px] border-[#e8eaf0] bg-[#f8f9fb] px-[14px] py-[11px] text-sm text-[#1f2937] shadow-none placeholder:text-[#ced3dc] focus-visible:border-[#4f6ef7] focus-visible:bg-white focus-visible:ring-[3px] focus-visible:ring-[rgba(79,110,247,0.1)]"
                      />
                    </div>

                    <div className="mb-[13px]">
                      <Label htmlFor="password" className="mb-[7px] block text-[11px] font-normal uppercase tracking-[0.07em] text-[#9ca3af]">
                        비밀번호
                      </Label>
                      <Input
                        id="password"
                        type="password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="비밀번호를 입력하세요"
                        required
                        className="h-auto rounded-[10px] border-[1.5px] border-[#e8eaf0] bg-[#f8f9fb] px-[14px] py-[11px] text-sm text-[#1f2937] shadow-none placeholder:text-[#ced3dc] focus-visible:border-[#4f6ef7] focus-visible:bg-white focus-visible:ring-[3px] focus-visible:ring-[rgba(79,110,247,0.1)]"
                      />
                    </div>

                    <div className="mb-4">
                      <Label className="mb-[7px] block text-[11px] font-normal uppercase tracking-[0.07em] text-[#9ca3af]">
                        보안 확인
                      </Label>
                      <div className="rounded-[10px] border-[1.5px] border-[#e8eaf0] bg-[#f8f9fb] px-[14px] py-[11px]">
                        <Turnstile
                          sitekey={process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY!}
                          onVerify={(token) => setCaptchaToken(token)}
                          onExpire={() => setCaptchaToken(null)}
                          onError={() => setCaptchaToken(null)}
                        />
                      </div>
                    </div>

                    <Button
                      type="submit"
                      disabled={loading || !captchaToken}
                      className="mt-[18px] h-auto w-full rounded-[10px] bg-[#1c2340] py-[13px] text-sm font-medium text-white hover:bg-[#2a3360]"
                    >
                      {loading ? '로그인 중...' : '아이디/비밀번호로 로그인'}
                    </Button>

                    {error && (
                      <p className="mt-3 rounded-[10px] border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-600">
                        {error}
                      </p>
                    )}
                  </form>

                  <div className="my-[22px] h-px bg-[#f3f4f6]" />

                  <div className="rounded-[10px] border-[1.5px] border-[#e8eaf0] bg-[#f8f9fb] px-4 py-[14px]">
                    <p className="mb-[5px] text-[11px] uppercase tracking-[0.07em] text-[#b0b7c3]">
                      계정이 없으신가요?
                    </p>
                    <p className="text-xs font-light leading-[1.6] text-[#c4c9d4]">
                      회원가입 대신 관리자 승인 후 계정이 생성됩니다.
                      <br />
                      계정 생성 요청 기능은 별도 구현 예정입니다.
                    </p>
                  </div>

                  <div className="mt-4 flex justify-end">
                    <Button variant="link" asChild className="h-auto px-0 text-sm text-slate-500">
                      <Link href="/forgot-password">비밀번호를 잊으셨나요?</Link>
                    </Button>
                  </div>
                </CardContent>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
