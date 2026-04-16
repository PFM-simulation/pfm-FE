'use client';

import { useEffect, useState } from 'react';
import Turnstile from 'react-turnstile';
import { supabase } from '@/lib/supabaseClient';
import { Session } from '@supabase/supabase-js';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { AdminPage } from '@/components/pages/AdminPage';
import { AdminPage2 } from '@/components/pages/AdminPage2';

type AdminSection = 'posts' | 'content';

function AdminLoginForm() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [captchaKey, setCaptchaKey] = useState(0);

  const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;

  const resetCaptcha = () => {
    setCaptchaToken(null);
    setCaptchaKey((k) => k + 1);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!captchaToken) {
      setError('캡챠 확인을 완료해주세요.');
      return;
    }
    setLoading(true);
    setError('');
    const { error: signInError } = await supabase.auth.signInWithPassword({
      email,
      password,
      options: { captchaToken },
    });
    if (signInError) {
      setError(signInError.message);
      setLoading(false);
      resetCaptcha();
    }
  };

  return (
    <div className="max-w-md mx-auto px-4 py-16">
      <Card>
        <CardHeader>
          <CardTitle>관리자 로그인</CardTitle>
          <CardDescription>Supabase 관리자 계정으로 로그인하세요.</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <Label htmlFor="admin-id">아이디</Label>
              <Input
                id="admin-id"
                type="text"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                autoComplete="username"
              />
            </div>
            <div>
              <Label htmlFor="admin-password">비밀번호</Label>
              <Input
                id="admin-password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                autoComplete="current-password"
              />
            </div>
            {siteKey ? (
              <div className="flex justify-center">
                <Turnstile
                  key={captchaKey}
                  sitekey={siteKey}
                  onVerify={(token) => setCaptchaToken(token)}
                  onExpire={() => setCaptchaToken(null)}
                  onError={() => setCaptchaToken(null)}
                />
              </div>
            ) : (
              <p className="text-sm text-amber-600 bg-amber-50 border border-amber-200 rounded-md px-3 py-2">
                NEXT_PUBLIC_TURNSTILE_SITE_KEY가 설정되지 않았습니다.
              </p>
            )}
            <Button type="submit" disabled={loading || !captchaToken} className="w-full">
              {loading ? '로그인 중...' : '로그인'}
            </Button>
            {error && (
              <p className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-md px-3 py-2">
                {error}
              </p>
            )}
          </form>
        </CardContent>
      </Card>
    </div>
  );
}

export default function Admin2() {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [section, setSection] = useState<AdminSection>('posts');

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      setLoading(false);
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session);
    });

    return () => subscription.unsubscribe();
  }, []);

  const handleLogout = async () => {
    await supabase.auth.signOut();
  };

  if (loading) {
    return <div className="h-[80vh] w-full flex items-center justify-center">Loading...</div>;
  }

  if (!session) {
    return <AdminLoginForm />;
  }

  return (
    <div className="max-w-4xl mx-auto px-4 py-8 space-y-4">
      <Card>
        <CardHeader>
          <div className="flex justify-between items-start">
            <div>
              <CardTitle>관리자 페이지</CardTitle>
              <CardDescription>
                게시물과 콘텐츠를 통합 관리합니다. ({session.user.email})
              </CardDescription>
            </div>
            <Button variant="outline" onClick={handleLogout}>로그아웃</Button>
          </div>
        </CardHeader>
        <CardContent>
          <ToggleGroup
            type="single"
            value={section}
            onValueChange={(v) => v && setSection(v as AdminSection)}
          >
            <ToggleGroupItem value="posts">게시물 관리</ToggleGroupItem>
            <ToggleGroupItem value="content">콘텐츠 관리</ToggleGroupItem>
          </ToggleGroup>
        </CardContent>
      </Card>

      {section === 'posts' ? <AdminPage /> : <AdminPage2 />}
    </div>
  );
}
