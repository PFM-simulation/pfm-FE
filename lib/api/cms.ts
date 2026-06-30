import { apiRequest, publicApiRequest } from '../apiClient';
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

export interface ImportCmsAssetRequestDto {
  sourceRelativePath: string;
  contentType?: string;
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

const DEFAULT_COLLECT_PAGE_SIZE = 100;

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

export async function listCmsResources<TData extends object = CmsData>(
  resourceName: CmsResourceName,
  params: ListCmsResourceParams = {},
): Promise<CmsListDto<TData>> {
  const response = await publicApiRequest<CmsListDto<TData>>(
    withQuery(`/api/v1/cms/${encodePathSegment(resourceName)}`, {
      page: params.page,
      size: params.size,
      active: params.active,
    }),
  );

  return response;
}

export async function listCmsRecords<TData extends object = CmsData>(
  resourceName: CmsResourceName,
  params: ListCmsResourceParams = {},
): Promise<CmsRecordList<TData>> {
  const response = await listCmsResources<TData>(resourceName, params);

  return {
    ...response,
    items: response.items.map(toCmsRecord),
  };
}

export async function collectAllCmsRecords<TData extends object = CmsData>(
  resourceName: CmsResourceName,
  params: Omit<ListCmsResourceParams, 'page' | 'size'> = {},
): Promise<CmsRecord<TData>[]> {
  const firstPage = await listCmsRecords<TData>(resourceName, {
    ...params,
    page: 1,
    size: DEFAULT_COLLECT_PAGE_SIZE,
  });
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
    });
    collected.push(...response.items);
  }

  return collected;
}

export async function getCmsRecord<TData extends object = CmsData>(
  resourceName: CmsResourceName,
  contentId: number | string,
): Promise<CmsContentDto<TData>> {
  const response = await publicApiRequest<CmsContentDto<TData>>(
    `/api/v1/cms/${encodePathSegment(resourceName)}/${encodePathSegment(String(contentId))}`,
  );

  return response;
}

export async function getCmsRecordData<TData extends object = CmsData>(
  resourceName: CmsResourceName,
  contentId: number | string,
): Promise<CmsRecord<TData>> {
  const response = await getCmsRecord<TData>(resourceName, contentId);

  return toCmsRecord(response);
}

export function listCmsPages<TContent extends object = CmsData>(): Promise<
  Array<CmsPageDto<TContent>>
> {
  return publicApiRequest<Array<CmsPageDto<TContent>> | CmsPageListDto<TContent>>(
    '/api/v1/cms/pages',
  ).then(normalizeCmsPageList);
}

export async function getCmsPage<TContent extends object = CmsData>(
  pageKey: string,
): Promise<CmsPageDto<TContent>> {
  const response = await publicApiRequest<CmsPageDto<TContent>>(
    `/api/v1/cms/pages/${encodePathSegment(pageKey)}`,
  );

  return response;
}

export async function getCmsPageContent<TContent extends object = CmsData>(
  pageKey: string,
): Promise<TContent | null> {
  const response = await getCmsPage<TContent>(pageKey);

  return response.content ?? null;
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
  return apiRequest<CmsContentDto<TData>>(
    `/api/v1/admin/cms/${encodePathSegment(resourceName)}`,
    {
      method: 'POST',
      body: JSON.stringify({ data }),
    },
  );
}

export function updateCmsRecord<TData extends object = CmsData>(
  resourceName: CmsResourceName,
  contentId: number | string,
  data: Partial<TData>,
): Promise<CmsContentDto<TData>> {
  return apiRequest<CmsContentDto<TData>>(
    `/api/v1/admin/cms/${encodePathSegment(resourceName)}/${encodePathSegment(String(contentId))}`,
    {
      method: 'PATCH',
      body: JSON.stringify({ data }),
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
