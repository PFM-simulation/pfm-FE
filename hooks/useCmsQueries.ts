'use client';

import { useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';

import {
  buildCmsQueryKeys,
  collectAllCmsRecords,
  getCmsPageContent,
  getOptionalCmsPageContent,
  getCmsRecordData,
  listCmsPages,
  listCmsRecords,
  type CmsData,
  type CmsPageDto,
  type CmsRecord,
  type CmsRecordList,
  type CmsResourceName,
  type ListCmsResourceParams,
} from '@/lib/api/cms';
import { getCompleteCollectionQueryOptions } from '@/lib/queryPolicies';

const mutableCmsQueryOptions = {
  staleTime: 0,
  refetchOnWindowFocus: true,
} as const;

export function useAllCmsRecordsQuery<TData extends object = CmsData>(
  resourceName: CmsResourceName,
  params: Omit<ListCmsResourceParams, 'page' | 'size'> = {},
  enabled = true,
) {
  const queryClient = useQueryClient();
  const queryKey = buildCmsQueryKeys.allRecords(resourceName, params);
  return useQuery<CmsRecord<TData>[]>({
    queryKey,
    queryFn: ({ signal }) => collectAllCmsRecords<TData>(resourceName, params, signal),
    enabled,
    ...getCompleteCollectionQueryOptions(queryClient.getQueryState(queryKey)?.error),
  });
}

export function useCmsRecordsQuery<TData extends object = CmsData>(
  resourceName: CmsResourceName,
  params: ListCmsResourceParams = {},
  enabled = true,
) {
  return useQuery<CmsRecordList<TData>>({
    queryKey: buildCmsQueryKeys.records(resourceName, params),
    queryFn: ({ signal }) => listCmsRecords<TData>(resourceName, params, signal),
    enabled,
    ...mutableCmsQueryOptions,
  });
}

export function useCmsRecordQuery<TData extends object = CmsData>(
  resourceName: CmsResourceName,
  contentId: number | string | null | undefined,
  enabled = true,
) {
  const normalizedId = contentId ?? '';
  return useQuery<CmsRecord<TData>>({
    queryKey: buildCmsQueryKeys.record(resourceName, normalizedId),
    queryFn: ({ signal }) => getCmsRecordData<TData>(resourceName, normalizedId, signal),
    enabled: enabled && normalizedId !== '',
    ...mutableCmsQueryOptions,
  });
}

export function useCmsPageContentQuery<TContent extends object = CmsData>(
  pageKey: string,
  enabled = true,
) {
  return useQuery<TContent | null>({
    queryKey: buildCmsQueryKeys.page(pageKey),
    queryFn: ({ signal }) => getCmsPageContent<TContent>(pageKey, signal),
    enabled: enabled && !!pageKey,
    ...mutableCmsQueryOptions,
  });
}

export function useOptionalCmsPageContentQuery<TContent extends object = CmsData>(
  pageKey: string,
  enabled = true,
) {
  return useQuery<TContent | null>({
    queryKey: buildCmsQueryKeys.page(pageKey),
    queryFn: ({ signal }) => getOptionalCmsPageContent<TContent>(pageKey, signal),
    enabled: enabled && !!pageKey,
    ...mutableCmsQueryOptions,
  });
}

export function useCmsPagesQuery<TContent extends object = CmsData>(enabled = true) {
  return useQuery<Array<CmsPageDto<TContent>>>({
    queryKey: buildCmsQueryKeys.pages(),
    queryFn: ({ signal }) => listCmsPages<TContent>(signal),
    enabled,
    ...mutableCmsQueryOptions,
  });
}

export async function invalidateCmsRecordFamily(
  queryClient: QueryClient,
  resourceName: CmsResourceName,
) {
  await queryClient.invalidateQueries({ queryKey: buildCmsQueryKeys.recordsRoot(resourceName) });
}

export async function invalidateCmsPageFamily(
  queryClient: QueryClient,
  pageKey: string,
  nextContent?: object | null,
) {
  if (nextContent !== undefined) {
    queryClient.setQueryData(buildCmsQueryKeys.page(pageKey), nextContent);
  }
  await queryClient.invalidateQueries({ queryKey: buildCmsQueryKeys.pagesRoot() });
}
