import { createContext, useContext } from 'react';
import type { JobStatus, JobSummary } from '@/lib/api/sharedTypes';

export const IntegratedJobsContext = createContext<readonly JobSummary[]>([]);

/** 작업 전체 상태가 실패여도 실행 도중 생성된 CSV는 계속 조회할 수 있다. */
export function useIntegratedDataNotice(jobId?: string | null, fallback?: JobStatus | null): string | null {
  const job = useContext(IntegratedJobsContext).find(item => item.jobId === jobId);
  const status = job?.status ?? fallback;
  if (status === 'pending' || status === 'submitted') return '실행 대기 중입니다. 실행 후 CSV를 확인해 주세요.';
  if (status === 'failed' && job?.startedAt === null) {
    return '실행 전에 작업이 실패해 생성된 CSV가 없습니다.';
  }
  return null;
}
