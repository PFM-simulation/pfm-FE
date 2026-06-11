# Labserver Trame/ParaView Frontend Integration Kit

이 디렉터리는 Labserver Trame/ParaView 업그레이드를 프론트엔드 앱에 적용하기 위한 drop-in 참고 구현이다. 현재 이 서버 workspace에는 실제 Vercel 프론트엔드 소스가 없으므로, 프론트 저장소에 옮길 수 있는 TypeScript client, React 배선 예제, QA 체크리스트를 제공한다.

## 적용 대상

- Gateway 공개 URL만 사용한다.
- Trame Service 내부 포트, 세션별 trame app 포트, `/api/v1/trame-sessions/{session_id}`는 프론트에서 직접 호출하지 않는다.
- 기존 PNG viewer는 fallback으로 유지하고, interactive trame viewer는 고급 모드로 붙인다.
- 브라우저 코드에서 Lab Server API key를 읽거나 `X-API-Key`를 주입하지 않는다.
- 현재 프론트는 Lab Server Gateway를 직접 호출한다. localhost 또는 Vercel preview origin이 Gateway CORS allow-list에 없으면 부모 페이지 fetch 기반 고급 패널은 차단될 수 있다.

## 포함 파일

| 파일 | 용도 |
| --- | --- |
| `labserver-trame-client.ts` | Gateway-only API client, DTO 타입, 에러 분류, export polling helper. |
| `ReactIntegrationExample.tsx` | viewer mode, representation/time controls, export jobs, composite image 배선 예제. |
| `qa-checklist.md` | 프론트 QA와 운영 WebSocket 확인 체크리스트. |

## 프론트 앱 적용 순서

1. `labserver-trame-client.ts`를 프론트 앱의 API layer로 이동한다.
2. Gateway base URL은 기존 `NEXT_PUBLIC_LAB_SERVER_URL` 또는 동등한 public env 값으로 주입한다.
3. simulation detail 화면에서 `trame_session_id`가 있으면 viewer를 열고, 없으면 `createVisualizationSession()`을 호출한다.
4. viewer 탭을 `PNG`와 `Interactive`로 나눈다.
5. interactive mode는 `resolveViewerMode()`를 사용한다. 503/502/504면 PNG viewer URL로 fallback한다.
6. 고급 제어 패널은 `getViewState()` 값을 source of truth로 삼고, 변경 후 다시 view-state를 동기화한다.
7. export center/modal은 `createExportJob()` 후 `pollExportJob()`으로 상태를 갱신한다.
8. composite UI에서는 `volume` representation을 선택지에서 제외한다.

## 보안 및 CORS 정책

- `NEXT_PUBLIC_LAB_SERVER_URL`은 공개 Gateway URL 전용이다. secret, API key, bearer token 값을 이 변수나 다른 `NEXT_PUBLIC_*` 변수에 넣지 않는다.
- `LabserverTrameClient`는 `defaultHeaders`를 지원하지만, 프론트 앱 배선에서는 API key를 전달하지 않는다.
- 같은 origin 프록시는 운영 코드에 두지 않는다. 검증용으로 임시 프록시를 만들었다면 테스트 후 route, env, client 배선을 제거한다.
- Gateway CORS allow-list에 포함되지 않은 origin에서는 `getViewState`, control, export, composite 같은 부모 페이지 fetch가 실패할 수 있다.
- iframe viewer URL은 공개 Gateway URL을 직접 사용한다. iframe 내부 요청은 Gateway와 same-origin으로 처리되므로 부모 페이지 CORS와 분리된다.

## 필수 UX 정책

- `400`: 사용자가 수정할 입력 오류로 표시한다.
- `404`: 세션 또는 export job 만료/삭제로 표시한다.
- `422`: 프론트 요청 schema 오류로 로깅한다. 사용자가 고칠 수 있는 오류로 노출하지 않는다.
- `503`: 기능 비활성 또는 runtime 미가용으로 표시하고 해당 기능을 disabled/fallback 처리한다.
- `502`/`504`: Gateway/trame proxy 일시 오류로 retry 안내한다.

## Viewer 경로

```ts
const client = new LabserverTrameClient({
  gatewayBaseUrl: process.env.NEXT_PUBLIC_LAB_SERVER_URL,
  viewerBaseUrl: process.env.NEXT_PUBLIC_LAB_SERVER_URL,
});

const pngUrl = client.pngViewerUrl(sessionId);
const interactiveUrl = client.interactiveViewerUrl(sessionId);
const resolved = await client.resolveViewerMode(sessionId);
```

- `pngUrl`: `/api/v1/trame/viewer/{session_id}`
- `interactiveUrl`: `/api/v1/trame/viewer/{session_id}?mode=trame`
- iframe 내부에서 `/trame-app/{session_id}/...` HTTP/WS proxy를 사용한다.
- `viewerBaseUrl`을 생략하면 `gatewayBaseUrl`과 동일한 값을 사용한다. 두 base URL을 분리하는 경우에도 fetch base와 iframe viewer base의 책임을 명확히 구분한다.

## Export 경로

```ts
const job = await client.createExportJob(sessionId, {
  type: "animation",
  format: "ogv",
  play_mode: "sequence",
  frame_count: 48,
});

const finished = await client.pollExportJob(job.job_id);
const downloadUrl = client.exportDownloadUrl(finished.job_id);
```

지원 type:

- `screenshot`
- `animation`
- `data`
- `scene`
- `state`
- `extractor`

ParaView type(`data`, `scene`, `state`, `extractor`)은 운영 env flag에 따라 503/400이 반환될 수 있다.

## 서버 계약 출처

- `docs/repository_all/api/specification.md`
- `docs/trame_service/api/specification.md`
- `docs/gateway/api/specification.md`
- `docs/trame_service/deployment/stage3-paraview-runtime.md`
