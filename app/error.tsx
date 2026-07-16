'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { AlertTriangle, Home, RotateCcw } from 'lucide-react';

import { Button } from '@/components/ui/button';

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('[CMSL] route rendering failed', error);
  }, [error]);

  return (
    <section
      aria-labelledby="global-error-title"
      className="container flex min-h-[60vh] items-center justify-center px-4 py-16 sm:px-8"
    >
      <div className="w-full max-w-xl rounded-2xl border border-red-200 bg-card p-6 text-center shadow-sm sm:p-8">
        <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-red-100 text-red-700">
          <AlertTriangle aria-hidden="true" className="h-6 w-6" />
        </span>
        <h1 id="global-error-title" className="mt-4 text-2xl font-semibold text-foreground">
          화면을 불러오지 못했습니다
        </h1>
        <p className="mt-2 text-sm leading-6 text-muted-foreground" role="alert">
          일시적인 네트워크 또는 서버 문제일 수 있습니다. 다시 시도해도 계속되면 홈으로 이동해 주세요.
        </p>
        {error.digest && (
          <p className="mt-3 font-mono text-xs text-muted-foreground">오류 식별자: {error.digest}</p>
        )}
        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-center">
          <Button asChild className="min-h-11" variant="outline">
            <Link href="/">
              <Home aria-hidden="true" className="mr-2 h-4 w-4" />
              홈으로 이동
            </Link>
          </Button>
          <Button className="min-h-11" onClick={reset} type="button">
            <RotateCcw aria-hidden="true" className="mr-2 h-4 w-4" />
            다시 시도
          </Button>
        </div>
      </div>
    </section>
  );
}
