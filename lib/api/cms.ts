import { ApiError, apiRequest, publicApiRequest } from '../apiClient';
import { collectStableCmsTraversal } from './cmsStableTraversal';
import { encodePathSegment, withQuery } from './http';

export type CmsResourceName =
  | 'notices'
  | 'gallery'
  | 'publications'
  | 'projects'
  | 'members'
  | 'alumni'
  | 'popups';

export type CmsData = Record<string, unknown>;

export interface CmsPageDto<TContent extends object = CmsData> {
  pageKey: string;
  content: TContent;
  updatedAt: string | null;
}

export interface CmsContentDto<TData extends object = CmsData> {
  resource: CmsResourceName;
  id: number;
  data: TData;
  createdAt: string | null;
  updatedAt?: string | null;
}

export interface CmsListDto<TData extends object = CmsData> {
  items: CmsContentDto<TData>[];
  page: number;
  size: number;
  total: number;
}

export interface CmsPageListDto<TContent extends object = CmsData> {
  items: Array<CmsPageDto<TContent>>;
  page?: number;
  size?: number;
  total?: number;
}

export interface CmsAssetDto {
  assetId: number;
  assetUuid: string;
  sourceRelativePath: string;
  fileName: string;
  contentType: string;
  sizeBytes: number;
  checksumSha256: string;
  contentPath: string;
  createdAt: string;
  updatedAt: string;
}

export interface CmsAssetListDto {
  items: CmsAssetDto[];
  page: number;
  size: number;
  total: number;
}

export interface ImportCmsAssetRequestDto {
  sourceRelativePath: string;
  contentType?: string;
}

export interface ListCmsAssetParams {
  page?: number;
  size?: number;
  search?: string;
  path?: string;
  contentTypePrefix?: string;
}

export interface UploadCmsAssetOptions {
  sourceRelativePath?: string;
  contentType?: string;
}

export interface UpdateCmsAssetRequestDto {
  fileName?: string;
  sourceRelativePath?: string;
}

export type CmsRecord<TData extends object = CmsData> = TData & {
  id: number;
  resource: CmsResourceName;
  created_at: string;
  updated_at?: string | null;
};

export interface CmsRecordList<TData extends object = CmsData> {
  items: CmsRecord<TData>[];
  page: number;
  size: number;
  total: number;
}

export interface ListCmsResourceParams {
  page?: number;
  size?: number;
  active?: boolean;
}

export const buildCmsQueryKeys = {
  root: ['pfm', 'v2', 'cms'] as const,
  pagesRoot: () => ['pfm', 'v2', 'cms', 'pages'] as const,
  pages: () => ['pfm', 'v2', 'cms', 'pages', 'list'] as const,
  page: (pageKey: string) => ['pfm', 'v2', 'cms', 'pages', pageKey] as const,
  recordsRoot: (resourceName: CmsResourceName) =>
    ['pfm', 'v2', 'cms', 'records', resourceName] as const,
  records: (resourceName: CmsResourceName, params: ListCmsResourceParams = {}) =>
    ['pfm', 'v2', 'cms', 'records', resourceName, 'list', 'page', params] as const,
  allRecords: (
    resourceName: CmsResourceName,
    params: Omit<ListCmsResourceParams, 'page' | 'size'> = {},
  ) => ['pfm', 'v2', 'cms', 'records', resourceName, 'list', 'all', params] as const,
  record: (resourceName: CmsResourceName, contentId: number | string) =>
    ['pfm', 'v2', 'cms', 'records', resourceName, 'detail', String(contentId)] as const,
  assetsRoot: () => ['pfm', 'v2', 'cms', 'assets'] as const,
  assetsListRoot: () => ['pfm', 'v2', 'cms', 'assets', 'list'] as const,
  allAssets: (params: Omit<ListCmsAssetParams, 'page' | 'size'> = {}) =>
    ['pfm', 'v2', 'cms', 'assets', 'list', 'all', params] as const,
  asset: (assetId: number | string) =>
    ['pfm', 'v2', 'cms', 'assets', 'detail', String(assetId)] as const,
};

const DEFAULT_COLLECT_PAGE_SIZE = 100;
const DEFAULT_ASSET_COLLECT_PAGE_SIZE = 200;
const LEGACY_CMS_MEDIA_FIELD_NAMES = new Set(['image_url', 'thumbnail_url', 'attachments']);

function toCmsRecord<TData extends object>(item: CmsContentDto<TData>): CmsRecord<TData> {
  return {
    ...item.data,
    id: item.id,
    resource: item.resource,
    created_at: item.createdAt ?? '',
    updated_at: item.updatedAt,
  };
}

function normalizeCmsPageList<TContent extends object>(
  response: Array<CmsPageDto<TContent>> | CmsPageListDto<TContent>,
): Array<CmsPageDto<TContent>> {
  const items = Array.isArray(response) ? response : response.items;
  return items;
}

function omitLegacyCmsMediaFields<TData extends object>(data: TData): TData {
  const sanitizedEntries = Object.entries(data).filter(([fieldName]) => (
    !LEGACY_CMS_MEDIA_FIELD_NAMES.has(fieldName)
  ));

  if (sanitizedEntries.length === Object.keys(data).length) return data;

  return Object.fromEntries(sanitizedEntries) as TData;
}

export async function listCmsResources<TData extends object = CmsData>(
  resourceName: CmsResourceName,
  params: ListCmsResourceParams = {},
  signal?: AbortSignal,
): Promise<CmsListDto<TData>> {
  const response = await publicApiRequest<CmsListDto<TData>>(
    withQuery(`/api/v1/cms/${encodePathSegment(resourceName)}`, {
      page: params.page,
      size: params.size,
      active: params.active,
    }),
    { signal },
  );

  return response;
}

export async function listCmsRecords<TData extends object = CmsData>(
  resourceName: CmsResourceName,
  params: ListCmsResourceParams = {},
  signal?: AbortSignal,
): Promise<CmsRecordList<TData>> {
  const response = await listCmsResources<TData>(resourceName, params, signal);

  return {
    ...response,
    items: response.items.map(toCmsRecord),
  };
}

export async function collectAllCmsRecords<TData extends object = CmsData>(
  resourceName: CmsResourceName,
  params: Omit<ListCmsResourceParams, 'page' | 'size'> = {},
  signal?: AbortSignal,
): Promise<CmsRecord<TData>[]> {
  const firstPage = await listCmsRecords<TData>(resourceName, {
    ...params,
    page: 1,
    size: DEFAULT_COLLECT_PAGE_SIZE,
  }, signal);
  const collected = [...firstPage.items];
  const pageSize =
    Number.isFinite(firstPage.size) && firstPage.size > 0
      ? firstPage.size
      : DEFAULT_COLLECT_PAGE_SIZE;
  const totalItems =
    Number.isFinite(firstPage.total) && firstPage.total > 0
      ? firstPage.total
      : collected.length;
  const totalPages = Math.ceil(totalItems / pageSize);

  for (let page = 2; page <= totalPages; page += 1) {
    const response = await listCmsRecords<TData>(resourceName, {
      ...params,
      page,
      size: pageSize,
    }, signal);
    collected.push(...response.items);
  }

  return collected;
}

export async function getCmsRecord<TData extends object = CmsData>(
  resourceName: CmsResourceName,
  contentId: number | string,
  signal?: AbortSignal,
): Promise<CmsContentDto<TData>> {
  const response = await publicApiRequest<CmsContentDto<TData>>(
    `/api/v1/cms/${encodePathSegment(resourceName)}/${encodePathSegment(String(contentId))}`,
    { signal },
  );

  return response;
}

export async function getCmsRecordData<TData extends object = CmsData>(
  resourceName: CmsResourceName,
  contentId: number | string,
  signal?: AbortSignal,
): Promise<CmsRecord<TData>> {
  const response = await getCmsRecord<TData>(resourceName, contentId, signal);

  return toCmsRecord(response);
}

export function listCmsPages<TContent extends object = CmsData>(signal?: AbortSignal): Promise<
  Array<CmsPageDto<TContent>>
> {
  return publicApiRequest<Array<CmsPageDto<TContent>> | CmsPageListDto<TContent>>(
    '/api/v1/cms/pages',
    { signal },
  ).then(normalizeCmsPageList);
}

export async function getCmsPage<TContent extends object = CmsData>(
  pageKey: string,
  signal?: AbortSignal,
): Promise<CmsPageDto<TContent>> {
  const response = await publicApiRequest<CmsPageDto<TContent>>(
    `/api/v1/cms/pages/${encodePathSegment(pageKey)}`,
    { signal },
  );

  return response;
}

export async function getCmsPageContent<TContent extends object = CmsData>(
  pageKey: string,
  signal?: AbortSignal,
): Promise<TContent | null> {
  const response = await getCmsPage<TContent>(pageKey, signal);

  return response.content ?? null;
}

export function isCmsPageNotFoundError(error: unknown): boolean {
  return error instanceof ApiError && error.status === 404;
}

/**
 * Reads an optional CMS page while preserving authentication, network, and
 * server failures as query errors.
 */
export async function getOptionalCmsPageContent<TContent extends object = CmsData>(
  pageKey: string,
  signal?: AbortSignal,
): Promise<TContent | null> {
  try {
    return await getCmsPageContent<TContent>(pageKey, signal);
  } catch (error: unknown) {
    if (isCmsPageNotFoundError(error)) return null;
    throw error;
  }
}

export function updateCmsPageContent<TContent extends object = CmsData>(
  pageKey: string,
  content: TContent | null,
): Promise<CmsPageDto<TContent>> {
  return apiRequest<CmsPageDto<TContent>>(
    `/api/v1/admin/cms/pages/${encodePathSegment(pageKey)}`,
    {
      method: 'PATCH',
      body: JSON.stringify({ content: content ?? {} }),
    },
  );
}

export function createCmsRecord<TData extends object = CmsData>(
  resourceName: CmsResourceName,
  data: TData,
): Promise<CmsContentDto<TData>> {
  const requestData = omitLegacyCmsMediaFields(data);

  return apiRequest<CmsContentDto<TData>>(
    `/api/v1/admin/cms/${encodePathSegment(resourceName)}`,
    {
      method: 'POST',
      body: JSON.stringify({ data: requestData }),
    },
  );
}

export function updateCmsRecord<TData extends object = CmsData>(
  resourceName: CmsResourceName,
  contentId: number | string,
  data: Partial<TData>,
): Promise<CmsContentDto<TData>> {
  const requestData = omitLegacyCmsMediaFields(data);

  return apiRequest<CmsContentDto<TData>>(
    `/api/v1/admin/cms/${encodePathSegment(resourceName)}/${encodePathSegment(String(contentId))}`,
    {
      method: 'PATCH',
      body: JSON.stringify({ data: requestData }),
    },
  );
}

export function deleteCmsRecord(
  resourceName: CmsResourceName,
  contentId: number | string,
): Promise<{ resource: CmsResourceName; id: number; deleted: boolean }> {
  return apiRequest<{ resource: CmsResourceName; id: number; deleted: boolean }>(
    `/api/v1/admin/cms/${encodePathSegment(resourceName)}/${encodePathSegment(String(contentId))}`,
    {
      method: 'DELETE',
    },
  );
}

export function listCmsAssets(
  params: ListCmsAssetParams = {},
  signal?: AbortSignal,
): Promise<CmsAssetListDto> {
  return apiRequest<CmsAssetListDto>(
    withQuery('/api/v1/admin/cms/assets', {
      page: params.page,
      size: params.size,
      search: params.search,
      path: params.path,
      contentTypePrefix: params.contentTypePrefix,
    }),
    { signal },
  );
}

export async function collectAllCmsAssets(
  params: Omit<ListCmsAssetParams, 'page' | 'size'> = {},
  signal?: AbortSignal,
): Promise<CmsAssetDto[]> {
  const firstPage = await listCmsAssets({
    ...params,
    page: 1,
    size: DEFAULT_ASSET_COLLECT_PAGE_SIZE,
  }, signal);
  const collected = [...firstPage.items];
  const pageSize =
    Number.isFinite(firstPage.size) && firstPage.size > 0
      ? firstPage.size
      : DEFAULT_ASSET_COLLECT_PAGE_SIZE;
  const totalItems =
    Number.isFinite(firstPage.total) && firstPage.total > 0
      ? firstPage.total
      : collected.length;
  const totalPages = Math.ceil(totalItems / pageSize);

  for (let page = 2; page <= totalPages; page += 1) {
    const response = await listCmsAssets({
      ...params,
      page,
      size: pageSize,
    }, signal);
    collected.push(...response.items);
  }

  return collected;
}

export function uploadCmsAsset(
  file: File,
  options: UploadCmsAssetOptions = {},
): Promise<CmsAssetDto> {
  const formData = new FormData();
  formData.append('file', file);
  if (options.sourceRelativePath) {
    formData.append('sourceRelativePath', options.sourceRelativePath);
  }
  if (options.contentType) {
    formData.append('contentType', options.contentType);
  }

  return apiRequest<CmsAssetDto>(
    '/api/v1/admin/cms/assets/uploads',
    {
      method: 'POST',
      body: formData,
    },
  );
}

export function deleteCmsAsset(
  assetId: number | string,
): Promise<{ assetId: number; deleted: boolean }> {
  return apiRequest<{ assetId: number; deleted: boolean }>(
    `/api/v1/admin/cms/assets/${encodePathSegment(String(assetId))}`,
    {
      method: 'DELETE',
    },
  );
}

export function updateCmsAsset(
  assetId: number | string,
  requestDto: UpdateCmsAssetRequestDto,
): Promise<CmsAssetDto> {
  return apiRequest<CmsAssetDto>(
    `/api/v1/admin/cms/assets/${encodePathSegment(String(assetId))}`,
    {
      method: 'PATCH',
      body: JSON.stringify(requestDto),
    },
  );
}

export function importCmsAsset(
  requestDto: ImportCmsAssetRequestDto,
): Promise<CmsAssetDto> {
  return apiRequest<CmsAssetDto>(
    '/api/v1/admin/cms/assets',
    {
      method: 'POST',
      body: JSON.stringify(requestDto),
    },
  );
}

export function importCmsAssetsBatch(
  items: ImportCmsAssetRequestDto[],
): Promise<{ items: CmsAssetDto[] }> {
  return apiRequest<{ items: CmsAssetDto[] }>(
    '/api/v1/admin/cms/assets/batch',
    {
      method: 'POST',
      body: JSON.stringify({ items }),
    },
  );
}
