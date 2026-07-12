'use client';

// LoginPage.tsx
import React, { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { clearTokens, login } from '@/lib/auth';
import Link from 'next/link';

export function LoginPage() {
  const [userId, setUserId] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      const response = await login({ userId: userId.trim(), password });

      if (response.user.role !== 'admin') {
        clearTokens();
        setError('관리자 권한이 없는 계정입니다.');
        return;
      }

      window.location.reload();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : '로그인 중 오류가 발생했습니다.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-sm mx-auto px-4 py-8">
      <Card>
        <CardHeader>
          <CardTitle>관리자 로그인</CardTitle>
          <CardDescription>관리자 계정으로 로그인하세요.</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleLogin} className="space-y-6">
            <div className="space-y-2">
              <Label htmlFor="user-id">로그인 아이디</Label>
              <Input id="user-id" value={userId} onChange={(e) => setUserId(e.target.value)} required />
            </div>
            <div className="space-y-2">
              <Label htmlFor="password">비밀번호</Label>
              <Input id="password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
            </div>

            {/* Turnstile 위젯: 비번 재설정 페이지와 동일한 sitekey 사용 */}
            {/* <Turnstile
              sitekey="0x4AAAAAAB3LouKPKufvRqXV"
              onVerify={(token) => setCaptchaToken(token)}
              onExpire={() => setCaptchaToken(null)}
              onError={() => setCaptchaToken(null)}
            /> */}

            <Button type="submit" className="w-full" disabled={loading}>
              {loading ? '로그인 중...' : '로그인'}
            </Button>
            {error && <p className="text-sm text-red-500 pt-2">{error}</p>}
          </form>

          <div className="text-center mt-4">
            <Button variant="link" asChild>
              <Link href="/forgot-password">비밀번호를 잊으셨나요?</Link>
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
