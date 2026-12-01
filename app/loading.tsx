export default function GlobalLoading() {
  return (
    <section
      aria-busy="true"
      aria-label="페이지 로딩 중"
      className="container min-h-[60vh] px-4 py-16 sm:px-8"
      role="status"
    >
      <div className="mx-auto w-full max-w-4xl rounded-2xl border bg-card p-5 shadow-sm sm:p-8">
        <div aria-hidden="true" className="grid gap-4 sm:grid-cols-2">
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
