'use client';

import Link from 'next/link';
import { Loader2, LockKeyhole, ShieldX } from 'lucide-react';
import type { ReactNode } from 'react';

import { Button } from '@/components/ui/button';
import { useCmsAdminUser } from '@/hooks/useCmsAdminUser';

interface CmsAdminRouteGuardProps {
  children: ReactNode;
  returnTo: string;
  safeHref: string;
}

export function CmsAdminRouteGuard({ children, returnTo, safeHref }: CmsAdminRouteGuardProps) {
  const { adminUser, loading, accessState, retry } = useCmsAdminUser();

  if (loading || accessState === 'loading') {
    return (
      <section
        aria-busy="true"
        aria-labelledby="cms-admin-auth-check-title"
        className="container flex min-h-[50vh] items-center justify-center px-4 py-16"
      >
        <div className="flex items-center gap-3 rounded-xl border bg-card px-5 py-4 text-sm text-muted-foreground shadow-sm" role="status">
          <Loader2 className="h-5 w-5 animate-spin text-primary motion-reduce:animate-none" />
          <h1 id="cms-admin-auth-check-title" className="font-medium text-foreground">
            편집 권한을 확인하는 중입니다.
          </h1>
        </div>
      </section>
    );
  }

  if (accessState === 'forbidden') {
    return (
      <section
        aria-labelledby="cms-admin-forbidden-title"
        className="container flex min-h-[60vh] items-center justify-center px-4 py-16"
      >
        <div className="w-full max-w-lg rounded-2xl border bg-card p-6 text-center shadow-sm sm:p-8">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-red-100 text-red-700">
            <ShieldX aria-hidden="true" className="h-6 w-6" />
          </span>
          <p className="mt-4 text-sm font-semibold uppercase tracking-[0.12em] text-red-700">
            403 · Forbidden
          </p>
          <h1 id="cms-admin-forbidden-title" className="mt-2 text-2xl font-semibold text-foreground">
            CMS 관리자 권한이 없습니다
          </h1>
          <p className="mt-2 text-sm leading-6 text-muted-foreground" role="alert">
            로그인은 확인되었지만 이 계정에는 게시물 편집 권한이 없습니다. 권한이 필요하면 CMS 관리자에게 문의하세요.
          </p>
          <Button asChild className="mt-6 min-h-11" variant="outline">
            <Link href={safeHref}>게시판으로 돌아가기</Link>
          </Button>
        </div>
      </section>
    );
  }

  if (accessState === 'inactive' || accessState === 'unverified') {
    const isInactive = accessState === 'inactive';
    return (
      <section
        aria-labelledby="cms-admin-account-restricted-title"
        className="container flex min-h-[60vh] items-center justify-center px-4 py-16"
      >
        <div className="w-full max-w-lg rounded-2xl border bg-card p-6 text-center shadow-sm sm:p-8">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-amber-100 text-amber-800">
            <ShieldX aria-hidden="true" className="h-6 w-6" />
          </span>
          <h1 id="cms-admin-account-restricted-title" className="mt-4 text-2xl font-semibold text-foreground">
            {isInactive ? '활성 관리자 계정이 필요합니다' : '이메일 인증이 필요합니다'}
          </h1>
          <p className="mt-2 text-sm leading-6 text-muted-foreground" role="alert">
            {isInactive
              ? '관리자 권한은 있지만 계정이 활성 상태가 아니므로 편집 화면을 열 수 없습니다.'
              : '관리자 권한은 확인되었지만 이메일 인증이 완료되지 않아 편집 화면을 열 수 없습니다.'}
          </p>
          <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-center">
            <Button asChild className="min-h-11" variant="outline">
              <Link href={safeHref}>게시판으로 돌아가기</Link>
            </Button>
            <Button className="min-h-11" onClick={retry}>
              권한 다시 확인
            </Button>
          </div>
        </div>
      </section>
    );
  }

  if (accessState === 'error') {
    return (
      <section
        aria-labelledby="cms-admin-auth-error-title"
        className="container flex min-h-[60vh] items-center justify-center px-4 py-16"
      >
        <div className="w-full max-w-lg rounded-2xl border bg-card p-6 text-center shadow-sm sm:p-8">
          <h1 id="cms-admin-auth-error-title" className="text-2xl font-semibold text-foreground">
            편집 권한을 확인하지 못했습니다
          </h1>
          <p className="mt-2 text-sm leading-6 text-muted-foreground" role="alert">
            연결 상태를 확인한 뒤 다시 시도해 주세요. 확인되지 않은 상태에서는 편집 화면을 열지 않습니다.
          </p>
          <Button className="mt-6 min-h-11" variant="outline" onClick={retry}>
            다시 시도
          </Button>
        </div>
      </section>
    );
  }

  if (accessState === 'anonymous' || !adminUser) {
    const loginHref = `/pfm_chat/login?next=${encodeURIComponent(returnTo)}`;

    return (
      <section
        aria-labelledby="cms-admin-denied-title"
        className="container flex min-h-[60vh] items-center justify-center px-4 py-16"
      >
        <div className="w-full max-w-lg rounded-2xl border bg-card p-6 text-center shadow-sm sm:p-8">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-amber-100 text-amber-800">
            <LockKeyhole aria-hidden="true" className="h-6 w-6" />
          </span>
          <h1 id="cms-admin-denied-title" className="mt-4 text-2xl font-semibold text-foreground">
            관리자 로그인이 필요합니다
          </h1>
          <p className="mt-2 text-sm leading-6 text-muted-foreground" role="alert">
            이 화면은 CMS 관리자만 열 수 있습니다. 관리자 계정으로 로그인하거나 게시판으로 돌아가세요.
          </p>
          <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-center">
            <Button asChild className="min-h-11" variant="outline">
              <Link href={safeHref}>게시판으로 돌아가기</Link>
            </Button>
            <Button asChild className="min-h-11">
              <Link href={loginHref}>관리자 로그인</Link>
            </Button>
          </div>
        </div>
      </section>
    );
  }

  return children;
}
