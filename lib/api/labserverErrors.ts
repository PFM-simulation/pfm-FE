import { LabserverApiError, type GatewayErrorKind } from './labserverTrameClient';

export interface LabserverErrorPresentation {
  kind: GatewayErrorKind;
  status: number | null;
  /** 짧은 제목 (Alert title 등) */
  title: string;
  /** 사용자에게 보여줄 한국어 메시지 */
  message: string;
  /** 502/504 등 일시 오류라 재시도 안내가 적절한가 */
  retriable: boolean;
  /** schema_bug(422)처럼 사용자에게 노출하지 않고 콘솔 로깅만 해야 하는가 */
  logOnly: boolean;
}

function kindOf(error: unknown): { kind: GatewayErrorKind; status: number | null; detailMessage: string | null } {
  if (error instanceof LabserverApiError) {
    return { kind: error.kind, status: error.status, detailMessage: error.message };
  }
  if (error instanceof Error) {
    return { kind: 'network', status: null, detailMessage: error.message };
  }
  return { kind: 'network', status: null, detailMessage: null };
}

/**
 * Lab Server Gateway 오류를 사용자 UX 정책(docs/labserver-trame-paraview/README.md)에 맞춰 분류한다.
 *  - 400 user_input: 사용자가 고칠 수 있는 입력 오류로 표시
 *  - 404 missing: 세션/작업 만료 또는 삭제
 *  - 422 schema_bug: 프론트 계약 버그 → 로깅만, 일반 입력 오류로 노출 금지
 *  - 503 feature_unavailable: 기능 비활성/runtime 미가용 → disabled/fallback
 *  - 502/504 proxy: Gateway/trame proxy 일시 오류 → retry 안내
 *  - server/network: 일반 서버/네트워크 오류
 */
export function describeLabserverError(error: unknown): LabserverErrorPresentation {
  const { kind, status, detailMessage } = kindOf(error);

  switch (kind) {
    case 'user_input':
      return {
        kind,
        status,
        title: '입력 오류',
        message: detailMessage || '요청 값을 확인해 주세요.',
        retriable: false,
        logOnly: false,
      };
    case 'missing':
      return {
        kind,
        status,
        title: '대상을 찾을 수 없음',
        message: '세션 또는 작업이 만료되었거나 삭제되었습니다. 다시 생성해 주세요.',
        retriable: false,
        logOnly: false,
      };
    case 'schema_bug':
      return {
        kind,
        status,
        title: '요청 형식 오류',
        message: '요청 형식이 올바르지 않습니다. (개발자 확인 필요)',
        retriable: false,
        logOnly: true,
      };
    case 'feature_unavailable':
      return {
        kind,
        status,
        title: '기능 비활성',
        message: '이 기능은 현재 서버에서 비활성화되어 있거나 사용할 수 없습니다.',
        retriable: false,
        logOnly: false,
      };
    case 'proxy':
      return {
        kind,
        status,
        title: '일시적 연결 오류',
        message: 'Gateway 연결이 일시적으로 불안정합니다. 잠시 후 다시 시도해 주세요.',
        retriable: true,
        logOnly: false,
      };
    case 'network':
      return {
        kind,
        status,
        title: '네트워크 오류',
        message: '네트워크 요청에 실패했습니다. 연결 상태를 확인해 주세요.',
        retriable: true,
        logOnly: false,
      };
    case 'server':
    default:
      return {
        kind: 'server',
        status,
        title: '서버 오류',
        message: detailMessage || '서버에서 오류가 발생했습니다.',
        retriable: true,
        logOnly: false,
      };
  }
}
