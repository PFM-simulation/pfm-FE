import { LabserverTrameClient } from './labserverTrameClient';

// Lab Server Gateway 공개 URL. orchestration 서버(NEXT_PUBLIC_PFM_API_URL)와는 별개의 호스트다.
// 미설정이면 고급 trame 기능(컨트롤/export/composite/interactive viewer)은 비활성 처리한다.
const gatewayBaseUrl = (process.env.NEXT_PUBLIC_LAB_SERVER_URL ?? '').trim();

// Gateway는 X-API-Key / Bearer GATEWAY_API_KEY 정책을 쓴다. 전용 키가 있으면 우선,
// 없으면 기존 정적 토큰으로 폴백한다. 둘 다 없으면 헤더를 주입하지 않는다(dev 무인증 경로).
const apiKey =
  (process.env.NEXT_PUBLIC_LAB_SERVER_API_KEY ?? process.env.NEXT_PUBLIC_PFM_AUTH_TOKEN ?? '').trim();

/** Lab Server Gateway base URL이 설정되어 있는지. UI가 고급 패널을 gate할 때 사용. */
export function isLabserverConfigured(): boolean {
  return gatewayBaseUrl.length > 0;
}

function buildDefaultHeaders(): HeadersInit | undefined {
  return apiKey ? { 'X-API-Key': apiKey } : undefined;
}

let client: LabserverTrameClient | null = null;

/** 프로세스 단위 LabserverTrameClient 싱글톤. */
export function getLabserverClient(): LabserverTrameClient {
  if (!client) {
    client = new LabserverTrameClient({
      gatewayBaseUrl,
      defaultHeaders: buildDefaultHeaders(),
    });
  }
  return client;
}

/**
 * 오케스트레이션 서버가 준 viewerUrl에서 Lab Server trame session_id(`viz_xxxx`)를 추출한다.
 *
 * 오케스트레이션은 trame session_id를 별도 필드로 노출하지 않으므로, viewerUrl의
 * `/viewer/{session_id}` 세그먼트를 파싱하는 폴백 경로다. 지원 형태:
 *  - `https://gateway/api/v1/trame/viewer/viz_a1b2c3d4?mode=trame`
 *  - `/api/v1/trame/viewer/viz_a1b2c3d4`
 *  - `/trame/viewer/v001` (orchestration 자체 viewer 경로)
 *
 * 추출 실패 시 null을 반환하며, 이때 호출부는 고급 패널을 비활성 처리한다.
 */
export function extractTrameSessionId(viewerUrl: string | null | undefined): string | null {
  if (!viewerUrl) return null;

  // query / hash 제거
  const pathPart = viewerUrl.split(/[?#]/, 1)[0];

  const marker = '/viewer/';
  const markerIndex = pathPart.indexOf(marker);
  if (markerIndex === -1) return null;

  const afterMarker = pathPart.slice(markerIndex + marker.length);
  const segment = afterMarker.split('/', 1)[0].trim();
  if (!segment) return null;

  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}
