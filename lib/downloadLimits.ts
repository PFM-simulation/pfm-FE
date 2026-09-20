/** Shared by browser transports and export Workers; keep this module free of auth/DOM imports. */
export const DOWNLOAD_MAX_BYTES = 256 * 1024 * 1024;

export function downloadSizeMessage(maxBytes = DOWNLOAD_MAX_BYTES): string {
  return maxBytes === DOWNLOAD_MAX_BYTES
    ? '브라우저 저장 한도를 초과했습니다. 더 작은 범위를 선택해 주세요.'
    : '데이터 크기 한도를 초과했습니다. 더 작은 timestep 범위를 선택해 주세요.';
}
