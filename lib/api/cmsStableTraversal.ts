import type { ApiErrorCode } from './errors';

const CMS_STABLE_TRAVERSAL_RESTART_LIMIT = 1;
const CMS_STABLE_TRAVERSAL_MAX_PAGES = 100;

interface CmsTraversalPage<TItem> {
  items: TItem[];
  page: number;
  size: number;
  total: number;
}

type CmsTraversalMismatchReason =
  | 'invalid-page-shape'
  | 'page-mismatch'
  | 'page-size-mismatch'
  | 'total-mismatch'
  | 'item-count-mismatch'
  | 'invalid-item-id'
  | 'duplicate-item-id'
  | 'traversal-limit-exceeded'
  | 'first-page-changed';

interface CmsTraversalMismatchDetails {
  reason: CmsTraversalMismatchReason;
  expectedPage?: number;
  actualPage?: unknown;
  expectedSize?: number;
  actualSize?: unknown;
  expectedTotal?: number;
  actualTotal?: unknown;
  expectedItemCount?: number;
  actualItemCount?: unknown;
  maxTraversedPages?: number;
}

interface CollectStableCmsTraversalOptions {
  resource: string;
  pageSize: number;
  signal?: AbortSignal;
  loadPage: (
    page: number,
    size: number,
    signal?: AbortSignal,
  ) => Promise<unknown>;
  getItemId: (item: unknown) => unknown;
}

class CmsTraversalMismatchError extends Error {
  readonly details: CmsTraversalMismatchDetails;

  constructor(details: CmsTraversalMismatchDetails) {
    super(`CMS pagination snapshot is inconsistent (${details.reason}).`);
    this.name = 'CmsTraversalMismatchError';
    this.details = details;
  }
}

/** Indicates that no internally consistent CMS pagination snapshot could be collected. */
export class CmsPaginationIncompleteError extends Error {
  readonly code = 'CMS_PAGINATION_INCOMPLETE' satisfies ApiErrorCode;
  readonly status = 502;
  readonly details: Record<string, unknown>;

  constructor(
    resource: string,
    attempts: number,
    mismatch: CmsTraversalMismatchDetails,
  ) {
    super('CMS 데이터를 완전히 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.');
    this.name = 'CmsPaginationIncompleteError';
    this.details = {
      resource,
      attempts,
      failureCategory: 'pagination-consistency',
      retryable: false,
      ...mismatch,
    };
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isNonNegativeInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

function isPositiveInteger(value: unknown): value is number {
  return isNonNegativeInteger(value) && value > 0;
}

function getTraversalItemKey(value: unknown): string | null {
  if (typeof value === 'number' && Number.isSafeInteger(value) && value > 0) {
    return `number:${value}`;
  }
  return null;
}

function parseCmsTraversalPage<TItem>(
  candidate: unknown,
  expectedPage: number,
  expectedSize: number,
  expectedTotal: number | null,
): CmsTraversalPage<TItem> {
  if (
    !isRecord(candidate)
    || !Array.isArray(candidate.items)
    || !isPositiveInteger(candidate.page)
    || !isPositiveInteger(candidate.size)
    || !isNonNegativeInteger(candidate.total)
  ) {
    throw new CmsTraversalMismatchError({ reason: 'invalid-page-shape' });
  }
  if (candidate.page !== expectedPage) {
    throw new CmsTraversalMismatchError({
      reason: 'page-mismatch',
      expectedPage,
      actualPage: candidate.page,
    });
  }
  if (candidate.size !== expectedSize) {
    throw new CmsTraversalMismatchError({
      reason: 'page-size-mismatch',
      expectedSize,
      actualSize: candidate.size,
    });
  }
  if (expectedTotal !== null && candidate.total !== expectedTotal) {
    throw new CmsTraversalMismatchError({
      reason: 'total-mismatch',
      expectedTotal,
      actualTotal: candidate.total,
    });
  }

  const firstItemOffset = (expectedPage - 1) * expectedSize;
  const expectedItemCount = Math.max(
    0,
    Math.min(expectedSize, candidate.total - firstItemOffset),
  );
  if (candidate.items.length !== expectedItemCount) {
    throw new CmsTraversalMismatchError({
      reason: 'item-count-mismatch',
      expectedItemCount,
      actualItemCount: candidate.items.length,
      expectedTotal: candidate.total,
    });
  }

  return {
    items: candidate.items as TItem[],
    page: candidate.page,
    size: candidate.size,
    total: candidate.total,
  };
}

function collectTraversalItemKeys<TItem>(
  items: TItem[],
  getItemId: (item: unknown) => unknown,
  seenKeys: Set<string>,
): string[] {
  return items.map((item) => {
    const itemKey = getTraversalItemKey(getItemId(item));
    if (!itemKey) {
      throw new CmsTraversalMismatchError({ reason: 'invalid-item-id' });
    }
    if (seenKeys.has(itemKey)) {
      throw new CmsTraversalMismatchError({ reason: 'duplicate-item-id' });
    }
    seenKeys.add(itemKey);
    return itemKey;
  });
}

async function runStableCmsTraversalPass<TItem>({
  pageSize,
  signal,
  loadPage,
  getItemId,
}: Omit<CollectStableCmsTraversalOptions, 'resource'>): Promise<TItem[]> {
  const firstPage = parseCmsTraversalPage<TItem>(
    await loadPage(1, pageSize, signal),
    1,
    pageSize,
    null,
  );
  const expectedTotal = firstPage.total;
  const totalPages = Math.ceil(expectedTotal / pageSize);
  if (totalPages > CMS_STABLE_TRAVERSAL_MAX_PAGES) {
    throw new CmsTraversalMismatchError({
      reason: 'traversal-limit-exceeded',
      expectedTotal,
      maxTraversedPages: CMS_STABLE_TRAVERSAL_MAX_PAGES,
    });
  }
  const collected = [...firstPage.items];
  const seenKeys = new Set<string>();
  const firstPageKeys = collectTraversalItemKeys(firstPage.items, getItemId, seenKeys);

  for (let page = 2; page <= totalPages; page += 1) {
    const response = parseCmsTraversalPage<TItem>(
      await loadPage(page, pageSize, signal),
      page,
      pageSize,
      expectedTotal,
    );
    collectTraversalItemKeys(response.items, getItemId, seenKeys);
    collected.push(...response.items);
  }

  if (collected.length !== expectedTotal || seenKeys.size !== expectedTotal) {
    throw new CmsTraversalMismatchError({
      reason: 'item-count-mismatch',
      expectedItemCount: expectedTotal,
      actualItemCount: collected.length,
      expectedTotal,
    });
  }

  const confirmationPage = parseCmsTraversalPage<TItem>(
    await loadPage(1, pageSize, signal),
    1,
    pageSize,
    expectedTotal,
  );
  const confirmationKeys = collectTraversalItemKeys(
    confirmationPage.items,
    getItemId,
    new Set<string>(),
  );
  if (
    confirmationKeys.length !== firstPageKeys.length
    || confirmationKeys.some((itemKey, index) => itemKey !== firstPageKeys[index])
  ) {
    throw new CmsTraversalMismatchError({ reason: 'first-page-changed' });
  }

  return collected;
}

/**
 * Collects a CMS offset-paginated resource only when all pages and a final
 * first-page confirmation belong to one consistent snapshot.
 */
export async function collectStableCmsTraversal<TItem>({
  resource,
  pageSize,
  signal,
  loadPage,
  getItemId,
}: CollectStableCmsTraversalOptions): Promise<TItem[]> {
  let lastMismatch: CmsTraversalMismatchError | null = null;

  for (let attempt = 0; attempt <= CMS_STABLE_TRAVERSAL_RESTART_LIMIT; attempt += 1) {
    try {
      return await runStableCmsTraversalPass({
        pageSize,
        signal,
        loadPage,
        getItemId,
      });
    } catch (error) {
      if (!(error instanceof CmsTraversalMismatchError)) throw error;
      lastMismatch = error;
    }
  }

  throw new CmsPaginationIncompleteError(
    resource,
    CMS_STABLE_TRAVERSAL_RESTART_LIMIT + 1,
    lastMismatch?.details ?? { reason: 'invalid-page-shape' },
  );
}
