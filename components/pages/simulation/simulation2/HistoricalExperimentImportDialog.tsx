'use client';

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ComponentProps,
} from 'react';
import {
  BriefcaseBusiness,
  FileText,
  Loader2,
  RotateCw,
  Search,
} from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  getHistoricalJobInputFile,
  getHistoricalJobInputPayload,
  listHistoricalJobInputs,
  type HistoricalJobInputFile,
  type HistoricalJobInputPayload,
  type HistoricalJobInputSummary,
} from '@/lib/api/jobs';
import { normalizeApiError } from '@/lib/api/errors';
import { cn } from '@/lib/utils';

const PAGE_SIZE = 100;

interface HistoricalExperimentImportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onImport: (payload: HistoricalJobInputPayload) => void | Promise<void>;
  onCloseAutoFocus?: ComponentProps<typeof DialogContent>['onCloseAutoFocus'];
}

export function HistoricalExperimentImportDialog({
  open,
  onOpenChange,
  onImport,
  onCloseAutoFocus,
}: HistoricalExperimentImportDialogProps) {
  const { language } = useOptionalLanguage();
  const isKorean = language === 'ko';
  const listRegionRef = useRef<HTMLDivElement>(null);
  const [jobs, setJobs] = useState<HistoricalJobInputSummary[]>([]);
  const [selectedJobId, setSelectedJobId] = useState<string | null>(null);
  const [inputFile, setInputFile] = useState<HistoricalJobInputFile | null>(null);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [isListLoading, setIsListLoading] = useState(false);
  const [isPreviewLoading, setIsPreviewLoading] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [listError, setListError] = useState<string | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [titleFilter, setTitleFilter] = useState('');

  // title 은 항상 명시적으로 전달한다. state 를 클로저로 잡으면 effect 의존성이 흔들린다.
  const loadJobs = useCallback(async (nextPage: number, append: boolean, title: string) => {
    setIsListLoading(true);
    setListError(null);
    try {
      const trimmedTitle = title.trim();
      const response = await listHistoricalJobInputs({
        page: nextPage,
        pageSize: PAGE_SIZE,
        // 공백만 입력한 경우 백엔드가 필터를 적용하지 않으므로 아예 보내지 않는다.
        ...(trimmedTitle ? { title: trimmedTitle } : {}),
      });
      setJobs(current => append
        ? [...current, ...response.items]
        : response.items);
      setPage(response.page);
      setTotal(response.total);
    } catch (error) {
      setListError(normalizeApiError(error).userMessage);
    } finally {
      setIsListLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    setJobs([]);
    setSelectedJobId(null);
    setInputFile(null);
    setTotal(0);
    setPage(1);
    setListError(null);
    setPreviewError(null);
    setImportError(null);
    setTitleFilter('');
    void loadJobs(1, false, '');
  }, [loadJobs, open]);

  useEffect(() => {
    if (!selectedJobId) {
      setInputFile(null);
      setPreviewError(null);
      return;
    }

    let cancelled = false;
    setIsPreviewLoading(true);
    setInputFile(null);
    setPreviewError(null);
    setImportError(null);

    void getHistoricalJobInputFile(selectedJobId)
      .then((response) => {
        if (!cancelled) setInputFile(response);
      })
      .catch((error) => {
        if (!cancelled) setPreviewError(normalizeApiError(error).userMessage);
      })
      .finally(() => {
        if (!cancelled) setIsPreviewLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [selectedJobId]);

  const canImport = !!selectedJobId && !isImporting;

  const handleImport = async () => {
    if (!selectedJobId || !canImport) return;
    setIsImporting(true);
    setImportError(null);
    try {
      const payload = await getHistoricalJobInputPayload(selectedJobId);
      await onImport(payload);
    } catch (error) {
      setImportError(normalizeApiError(error).userMessage);
    } finally {
      setIsImporting(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!isImporting) onOpenChange(nextOpen);
      }}
    >
      <DialogContent
        className="grid h-[min(88dvh,760px)] w-[calc(100%_-_1rem)] max-w-5xl grid-rows-[auto_minmax(0,1fr)_auto] gap-0 overflow-hidden rounded-[var(--pfm-radius-panel,12px)] border-[var(--pfm-border,#d9e2ec)] bg-[var(--pfm-surface,#fff)] p-0 text-[var(--pfm-text,#132238)] sm:w-[calc(100%_-_2rem)] [&>button]:right-2 [&>button]:top-2 [&>button]:flex [&>button]:h-11 [&>button]:w-11 [&>button]:items-center [&>button]:justify-center"
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          listRegionRef.current?.focus();
        }}
        onCloseAutoFocus={onCloseAutoFocus}
      >
        <DialogHeader className="border-b border-[var(--pfm-border,#d9e2ec)] px-5 pb-4 pt-5 text-left">
          <DialogTitle>{isKorean ? '과거 실험 데이터 불러오기' : 'Load past experiment'}</DialogTitle>
          <DialogDescription>
            {isKorean
              ? '왼쪽 Job 목록에서 실행을 선택하고, Lab이 보관한 실제 입력 파일을 확인하세요.'
              : 'Choose a run from the job list and review the actual input file stored by Lab.'}
          </DialogDescription>
        </DialogHeader>

        <div className="grid min-h-0 grid-rows-[minmax(12rem,0.8fr)_minmax(15rem,1.2fr)] md:grid-cols-[minmax(15rem,0.8fr)_minmax(0,1.4fr)] md:grid-rows-1">
          <section
            ref={listRegionRef}
            tabIndex={-1}
            aria-label={isKorean ? '과거 Job 목록' : 'Past job list'}
            className="flex min-h-0 flex-col border-b border-[var(--pfm-border,#d9e2ec)] bg-[var(--pfm-surface-subtle,#f7f9fc)] outline-none md:border-b-0 md:border-r"
          >
            <div className="flex items-center justify-between gap-3 border-b border-[var(--pfm-border,#d9e2ec)] px-4 py-3">
              <div>
                <h3 className="text-sm font-semibold">{isKorean ? 'Job 목록' : 'Job list'}</h3>
                <p className="mt-0.5 text-xs text-[var(--pfm-text-muted,#5d6b7c)]">
                  {total > 0
                    ? (isKorean ? `${total}개 Job` : `${total} jobs`)
                    : (isKorean ? '입력 조회 가능한 Job' : 'Jobs with reusable input')}
                </p>
              </div>
              <BriefcaseBusiness className="h-4 w-4 text-[var(--pfm-primary,#07539a)]" aria-hidden="true" />
            </div>

            <form
              className="flex items-center gap-1.5 border-b border-[var(--pfm-border,#d9e2ec)] px-4 py-2.5"
              onSubmit={(event) => {
                event.preventDefault();
                setSelectedJobId(null);
                void loadJobs(1, false, titleFilter);
              }}
            >
              <label htmlFor="historical-job-title-filter" className="sr-only">
                {isKorean ? 'Job 제목 검색' : 'Search job titles'}
              </label>
              <Input
                id="historical-job-title-filter"
                value={titleFilter}
                maxLength={200}
                disabled={isListLoading}
                placeholder={isKorean ? '제목으로 검색' : 'Search by title'}
                className="h-9 border-[var(--pfm-border,#d9e2ec)] bg-white text-xs"
                onChange={(event) => setTitleFilter(event.target.value)}
              />
              <Button
                type="submit"
                variant="outline"
                size="sm"
                className="h-9 shrink-0 [@media(pointer:coarse)]:h-11"
                disabled={isListLoading}
                title={isKorean ? 'Job 제목 검색' : 'Search job titles'}
              >
                <Search className="h-4 w-4" aria-hidden="true" />
              </Button>
            </form>

            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-2">
              {listError && (
                <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-900">
                  <p>{listError}</p>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="mt-3 min-h-11"
                    onClick={() => void loadJobs(1, false, titleFilter)}
                  >
                    <RotateCw className="mr-2 h-4 w-4" aria-hidden="true" />
                    {isKorean ? '다시 시도' : 'Try again'}
                  </Button>
                </div>
              )}

              {!listError && jobs.length === 0 && !isListLoading && (
                <div className="px-3 py-8 text-center text-sm leading-6 text-[var(--pfm-text-muted,#5d6b7c)]">
                  {isKorean ? '입력을 불러올 수 있는 Job이 없습니다.' : 'No jobs with reusable input are available.'}
                </div>
              )}

              <div className="space-y-1.5">
                {jobs.map(job => (
                  <button
                    key={job.jobId}
                    type="button"
                    aria-pressed={selectedJobId === job.jobId}
                    onClick={() => setSelectedJobId(job.jobId)}
                    className={cn(
                      'flex min-h-14 w-full flex-col justify-center rounded-[var(--pfm-radius-control,8px)] border px-3 py-2 text-left outline-none transition-colors focus-visible:ring-2 focus-visible:ring-[var(--pfm-primary,#07539a)] focus-visible:ring-offset-2 motion-reduce:transition-none',
                      selectedJobId === job.jobId
                        ? 'border-[var(--pfm-primary,#07539a)] bg-[var(--pfm-primary-soft,#e8f1fb)]'
                        : 'border-[var(--pfm-border,#d9e2ec)] bg-[var(--pfm-surface,#fff)] hover:border-[var(--pfm-primary,#07539a)]',
                    )}
                  >
                    <span className="line-clamp-2 text-sm font-semibold">{job.title}</span>
                    <span className="mt-1 truncate font-mono text-[0.6875rem] text-[var(--pfm-text-muted,#5d6b7c)]">
                      {job.jobId}
                    </span>
                  </button>
                ))}
              </div>

              {jobs.length < total && (
                <Button
                  type="button"
                  variant="outline"
                  className="mt-2 min-h-11 w-full"
                  disabled={isListLoading}
                  onClick={() => void loadJobs(page + 1, true, titleFilter)}
                >
                  {isListLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin motion-reduce:animate-none" />}
                  {isKorean ? '더 불러오기' : 'Load more'}
                </Button>
              )}

              {isListLoading && jobs.length === 0 && (
                <div className="flex items-center justify-center gap-2 py-8 text-sm text-[var(--pfm-text-muted,#5d6b7c)]">
                  <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
                  {isKorean ? 'Job 목록을 불러오는 중' : 'Loading jobs'}
                </div>
              )}
            </div>
          </section>

          <section aria-label={isKorean ? '선택한 Job의 입력 파일 미리보기' : 'Selected job input file preview'} className="flex min-h-0 min-w-0 flex-col">
            <div className="border-b border-[var(--pfm-border,#d9e2ec)] px-4 py-3">
              <h3 className="text-sm font-semibold">{isKorean ? '입력 파일 미리보기' : 'Input file preview'}</h3>
              <p className="mt-0.5 truncate text-xs text-[var(--pfm-text-muted,#5d6b7c)]">
                {inputFile
                  ? `${inputFile.title} · ${inputFile.filename}`
                  : (isKorean ? 'Job을 선택하세요.' : 'Choose a job.')}
              </p>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4">
              {isPreviewLoading && (
                <div className="flex h-full min-h-40 items-center justify-center gap-2 text-sm text-[var(--pfm-text-muted,#5d6b7c)]">
                  <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
                  {isKorean ? '입력 파일을 불러오는 중' : 'Loading input file'}
                </div>
              )}

              {previewError && (
                <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-900">
                  {previewError}
                </div>
              )}

              {!selectedJobId && !isPreviewLoading && (
                <div className="flex h-full min-h-40 items-center justify-center rounded-lg border border-dashed border-[var(--pfm-border,#d9e2ec)] text-center text-sm leading-6 text-[var(--pfm-text-muted,#5d6b7c)]">
                  {isKorean
                    ? <>왼쪽 Job 목록에서 실행을 선택하면<br />실제 solver 입력 원문을 확인할 수 있습니다.</>
                    : <>Choose a run from the job list<br />to review its solver input file.</>}
                </div>
              )}

              {inputFile && (
                <div className="flex h-full min-h-0 flex-col">
                  <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-lg border border-[var(--pfm-border,#d9e2ec)] bg-[var(--pfm-text,#132238)]">
                    <div className="flex items-center gap-2 border-b border-white/10 px-3 py-2 text-xs font-medium text-white/80">
                      <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                      {inputFile.filename}
                    </div>
                    <pre
                      tabIndex={0}
                      aria-label={isKorean ? 'Job 입력 파일 내용' : 'Job input file content'}
                      className="min-h-0 flex-1 overflow-auto whitespace-pre p-4 font-mono text-xs leading-5 text-white outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white"
                    >
                      {inputFile.content}
                    </pre>
                  </div>
                </div>
              )}
            </div>
          </section>
        </div>

        <DialogFooter className="gap-2 border-t border-[var(--pfm-border,#d9e2ec)] bg-[var(--pfm-surface-subtle,#f7f9fc)] px-5 py-4 sm:justify-end">
          {importError && <p role="alert" className="mr-auto self-center text-sm text-red-700">{importError}</p>}
          <Button
            type="button"
            variant="outline"
            className="min-h-11 border-[var(--pfm-border,#d9e2ec)]"
            disabled={isImporting}
            onClick={() => onOpenChange(false)}
          >
            {isKorean ? '취소' : 'Cancel'}
          </Button>
          <Button
            type="button"
            className="min-h-11 bg-[var(--pfm-primary,#07539a)] px-5 font-semibold text-white hover:brightness-95"
            disabled={!canImport}
            onClick={() => void handleImport()}
          >
            {isImporting && <Loader2 className="mr-2 h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />}
            {isKorean ? '불러오기' : 'Load'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
