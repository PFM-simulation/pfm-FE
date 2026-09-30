# 시각화 gzip 전송

2026-09-30. Desktop/Mobile 공통. 외부 계약은 사용자 관리 `.codex/ref_docs/specification.md`의 일반 결과 및 Dohyen 청크 API를 따른다.

## 설정과 저장

공통 환경설정과 뷰어 설정에서 `gzip 다운로드 (기본)` 또는 `원본 다운로드 (느림)`을 선택한다.
원본 선택 중에는 `gzip을 해제하면 로딩이 매우 오래 걸릴 수 있으며 데이터 사용량이 크게 늘어납니다.` 경고를 계속 표시한다.
`VtkOptimizationSettingsFields`는 표현과 사용자 입력만 담당하고 `useWorkbenchSettings`가 저장과 runtime 전송 설정을 갱신한다.

`pfm-workbench-settings-v1`의 payload version은 9다. `vtkTransferGzip`은 필수 boolean, 기본 `true`, null 불가다.
Version 1~8의 기존 UI·단축키·렌더러·캐시 용량 설정은 보존한다. 이전 `vtkCacheCompressionMode`는 브라우저 저장 압축 설정이므로
서버 전송 선택으로 해석하지 않고 새 gzip 기본값을 사용하며 다음 저장에서 제거한다. Version 9의 유효한 false는 복원한다.
누락·잘못된 타입·미지원 version·JSON 손상은 gzip으로 복구한다. 저장 실패 시 현재 탭의 메모리 설정은 유지한다.
다른 탭의 key 변경·삭제 및 localStorage 전체 삭제는 storage event로 동기화한다.

## 요청과 압축 책임

- `lib/api/visualizationTransferSettings.ts`는 provider 초기화 전에도 저장된 version 9 값을 읽고, 초기화 후에는 설정 owner가 전달한 runtime 값을 사용한다.
- `results.ts`와 `resultDerivedOutputs.ts`는 content 작업 시작 시 설정을 고정한다. 모든 청크 및 snapshot 재시도에 같은 `gzip=true|false`와 `content_version`을 전달한다. 서버 생략 기본값은 false지만 FE 기본값은 명시적 true다.
- 변경은 다음 content 다운로드부터 적용한다. 진행 중인 다운로드와 기존 memory/IndexedDB 캐시를 폐기하거나 재다운로드하지 않는다.
- Next API proxy는 두 청크 경로의 GET/HEAD에 한해 `lib/server/visualizationChunkTransport.ts`의 Node HTTP(S) adapter를 사용한다. 서버 gzip body, `Content-Encoding`, 전송 `Content-Length`, snapshot/range/auth 응답 헤더를 보존한다. 압축을 다시 수행하지 않으며 `Cache-Control: private, no-store, no-transform`을 지정한다.
- 추가 백엔드 명세의 Cloudflare 압축 협상 규칙에 맞춰 raw adapter는 `gzip=true`에 `Accept-Encoding: gzip`, `gzip=false` 또는 query 생략에 `Accept-Encoding: identity`를 보낸다. 브라우저의 누락·identity·복수 인코딩 헤더를 그대로 전달하지 않고 query 선택으로 고정한다. `no-transform`만으로 identity 요청의 중간 압축 해제를 방지할 수 없기 때문이다. Lab 요청 헤더는 백엔드가 소유하고 FE는 PFM API까지의 요청 헤더를 소유한다.
- 브라우저 Fetch가 gzip을 한 번 해제한다. `visualizationContentChunks.ts`는 해제된 byte 길이를 `Content-Range` 및 manifest의 논리 offset/size와 검증한다. 압축된 Content-Length와 논리 길이를 비교하거나 이중 해제하지 않는다.
- 원본 모드도 같은 경로와 검증을 사용한다. 프록시는 redirect를 자동 추적하지 않으며 요청 취소를 upstream socket까지 전달한다. 기존 content 전체 180초 제한·공유 재시도 예산·409 snapshot 재조회 정책을 유지한다.
- HTTP 오류는 원래 status/body로 전달한다. gzip 실패 시 원본으로 자동 전환하지 않는다.

## 캐시 호환

새 IndexedDB entry는 Fetch가 해제한 XML을 `identity` structured clone으로 저장한다. 브라우저 `CompressionStream` 쓰기를 제거했다.
기존 `gzip-json` entry는 `DecompressionStream`으로 읽을 수 있으며 지원되지 않거나 손상되면 cache miss로 처리한다.
DB/store version은 바꾸지 않는다. byte LRU·용량 상한·인증/Result별 clear 정책은 유지하며 기존 압축 entry는 저장된 압축 byte,
새 identity entry는 논리 byte를 기준으로 용량을 계산한다. 따라서 같은 설정 용량에서 저장 가능한 새 entry 수가 줄어들 수 있다.

## 검증

`VisualizationGzip`은 로컬 HTTP 서버의 실제 gzip/원본 응답으로 일반·Dohyen adapter와 Fetch 자동 해제를 검증한다.
`VisualizationChunkProxy`는 원본 gzip byte 보존, 응답 헤더, 인증/query 전달, 오류 및 취소를 확인한다. 추가 회귀 검증은 일반·Dohyen 경로에서 브라우저 Accept-Encoding 누락/identity/복수 인코딩/br, 원본 기본값, HEAD를 포함하며 압축 협상이 맞지 않으면 중간 서버가 gzip을 해제하는 상황을 재현한다.
`VisualizationTransferSettings`, `UIPreferences`, `VtkOptimizationSettingsPanel`은 기본값·이관·복원·저장 실패·경고를 확인한다.
`tests/browser/visualization-transfer.cjs`는 PC·모바일 환경설정에서 선택과 경고, 새로고침 복원 및 실제 gzip 다운로드를 검증한다.
앞선 UI 검증은 로컬 Chrome의 320×844, 390×844, 1366×844 viewport에서 통과했다.
추가 Accept-Encoding 변경 후에는 전체 Vitest 67개 파일/520개 테스트, TypeScript 및 변경 파일 ESLint 검사가 통과했다.
운영 PFM 서버를 호출하는 검증은 아니다.
