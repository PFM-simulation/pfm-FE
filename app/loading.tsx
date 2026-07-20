import { FlaskConical } from 'lucide-react';

export default function GlobalLoading() {
  return (
    <section
      aria-busy="true"
      aria-labelledby="global-loading-title"
      className="container min-h-[60vh] px-4 py-16 sm:px-8"
      role="status"
    >
      <div className="mx-auto w-full max-w-4xl rounded-2xl border bg-card p-5 shadow-sm sm:p-8">
        <div className="flex items-center gap-3 border-b pb-5">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <FlaskConical aria-hidden="true" className="h-5 w-5" />
          </span>
          <div>
            <h1 id="global-loading-title" className="font-semibold text-foreground">
              화면을 준비하고 있습니다
            </h1>
            <p className="mt-0.5 text-sm text-muted-foreground">콘텐츠와 연구 데이터를 안전하게 불러오는 중입니다.</p>
          </div>
        </div>
        <div aria-hidden="true" className="mt-6 grid gap-4 sm:grid-cols-2">
          {[0, 1, 2, 3].map((item) => (
            <div key={item} className="rounded-xl border p-4">
              <div className="h-3 w-24 animate-pulse rounded bg-muted motion-reduce:animate-none" />
              <div className="mt-4 h-5 w-3/4 animate-pulse rounded bg-muted motion-reduce:animate-none" />
              <div className="mt-3 h-3 w-full animate-pulse rounded bg-muted motion-reduce:animate-none" />
              <div className="mt-2 h-3 w-5/6 animate-pulse rounded bg-muted motion-reduce:animate-none" />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
