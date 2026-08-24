'use client';

import { useCallback, useMemo } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';

export const ADMIN_DEFAULT_PAGE = 1;
export const ADMIN_DEFAULT_PAGE_SIZE = 20;
export const ADMIN_MAX_PAGE_SIZE = 100;

export type AdminTab =
  | 'overview'
  | 'account-requests'
  | 'users'
  | 'simulations'
  | 'feedback-sheets'
  | 'cms-posts'
  | 'cms-content'
  | 'cms-assets';
export type RequestStatusFilter = 'all' | 'pending' | 'approved' | 'rejected';
export type SimulationStatusFilter =
  | 'all'
  | 'draft'
  | 'ready'
  | 'queued'
  | 'running'
  | 'completed'
  | 'failed';

export type AdminQueryUpdateValue = string | number | null | undefined;
export type AdminQueryUpdates = Record<string, AdminQueryUpdateValue>;

interface SearchParamReader {
  get(name: string): string | null;
  toString(): string;
}

export interface AdminUrlState {
  rawStatus: string | null;
  activeTab: AdminTab;
  requestStatus: RequestStatusFilter;
  simulationStatus: SimulationStatusFilter;
  ownerUserId: string;
  selectedSimulationId: string;
  selectedJobId: string;
  selectedResultId: string;
  selectedVisualizationId: string;
  requestPage: number;
  requestSize: number;
}

export const VALID_ADMIN_TABS = new Set<AdminTab>([
  'overview',
  'account-requests',
  'users',
  'simulations',
  'feedback-sheets',
  'cms-posts',
  'cms-content',
  'cms-assets',
]);

export const VALID_ACCOUNT_STATUSES = new Set<RequestStatusFilter>([
  'all',
  'pending',
  'approved',
  'rejected',
]);

export const VALID_SIMULATION_STATUSES = new Set<SimulationStatusFilter>([
  'all',
  'draft',
  'ready',
  'queued',
  'running',
  'completed',
  'failed',
]);

function parsePositiveIntegerParam(
  value: string | null,
  defaultValue: number,
  maxValue?: number,
) {
  if (!value) return defaultValue;

  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 1) return defaultValue;

  return typeof maxValue === 'number'
    ? Math.min(maxValue, parsed)
    : parsed;
}

export function parseAdminPageParam(value: string | null) {
  return parsePositiveIntegerParam(value, ADMIN_DEFAULT_PAGE);
}

export function parseAdminPageSizeParam(value: string | null) {
  return parsePositiveIntegerParam(
    value,
    ADMIN_DEFAULT_PAGE_SIZE,
    ADMIN_MAX_PAGE_SIZE,
  );
}

export function normalizeAdminTab(value: string | null): AdminTab {
  return value && VALID_ADMIN_TABS.has(value as AdminTab)
    ? (value as AdminTab)
    : 'overview';
}

export function normalizeAdminRequestStatus(value: string | null): RequestStatusFilter {
  return value && VALID_ACCOUNT_STATUSES.has(value as RequestStatusFilter)
    ? (value as RequestStatusFilter)
    : 'pending';
}

export function normalizeAdminSimulationStatus(value: string | null): SimulationStatusFilter {
  return value && VALID_SIMULATION_STATUSES.has(value as SimulationStatusFilter)
    ? (value as SimulationStatusFilter)
    : 'all';
}

export function readAdminUrlState(searchParams: SearchParamReader): AdminUrlState {
  const rawStatus = searchParams.get('status');

  return {
    rawStatus,
    activeTab: normalizeAdminTab(searchParams.get('tab')),
    requestStatus: normalizeAdminRequestStatus(rawStatus),
    simulationStatus: normalizeAdminSimulationStatus(rawStatus),
    ownerUserId: searchParams.get('ownerUserId') || '',
    selectedSimulationId: searchParams.get('simulationId') || '',
    selectedJobId: searchParams.get('jobId') || '',
    selectedResultId: searchParams.get('resultId') || '',
    selectedVisualizationId: searchParams.get('visualizationId') || '',
    requestPage: parseAdminPageParam(searchParams.get('page')),
    requestSize: parseAdminPageSizeParam(searchParams.get('size')),
  };
}

export function applyAdminQueryUpdates(
  searchParams: SearchParamReader | string,
  updates: AdminQueryUpdates,
) {
  const params = new URLSearchParams(
    typeof searchParams === 'string' ? searchParams : searchParams.toString(),
  );

  Object.entries(updates).forEach(([key, value]) => {
    if (value === null || value === undefined || value === '') {
      params.delete(key);
    } else {
      params.set(key, String(value));
    }
  });

  return params.toString();
}

export function getAdminInvalidStatusCorrection({
  activeTab,
  rawStatus,
}: Pick<AdminUrlState, 'activeTab' | 'rawStatus'>): AdminQueryUpdates | null {
  if (
    activeTab === 'simulations'
    && rawStatus
    && !VALID_SIMULATION_STATUSES.has(rawStatus as SimulationStatusFilter)
  ) {
    return { status: null, page: 1 };
  }

  if (
    activeTab === 'account-requests'
    && rawStatus
    && !VALID_ACCOUNT_STATUSES.has(rawStatus as RequestStatusFilter)
  ) {
    return { status: null, page: 1 };
  }

  return null;
}

export function getAdminSimulationSelectionReset(
  previousSimulationId: string,
  {
    selectedSimulationId,
    selectedJobId,
    selectedResultId,
    selectedVisualizationId,
  }: Pick<
    AdminUrlState,
    | 'selectedSimulationId'
    | 'selectedJobId'
    | 'selectedResultId'
    | 'selectedVisualizationId'
  >,
): AdminQueryUpdates | null {
  if (previousSimulationId === selectedSimulationId) return null;

  return selectedJobId || selectedResultId || selectedVisualizationId
    ? { jobId: null, resultId: null, visualizationId: null }
    : null;
}

export type AdminNotFoundEntity =
  | 'simulation'
  | 'job'
  | 'result'
  | 'visualization';

export function getAdminNotFoundQueryCleanup(entity: AdminNotFoundEntity): AdminQueryUpdates {
  switch (entity) {
    case 'simulation':
      return { simulationId: null };
    case 'job':
      return { jobId: null };
    case 'result':
      return { resultId: null, visualizationId: null };
    case 'visualization':
      return { visualizationId: null };
  }
}

export function useAdminUrlState() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const state = useMemo(() => readAdminUrlState(searchParams), [searchParams]);
  const replaceQuery = useCallback((updates: AdminQueryUpdates) => {
    const query = applyAdminQueryUpdates(searchParams, updates);
    router.replace(`?${query}`, { scroll: false });
  }, [router, searchParams]);

  return {
    ...state,
    replaceQuery,
  };
}
