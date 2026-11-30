# 실험 저장 API 계약

기본 경로는 `/api/v1/experiment-saves`다. JSON은 camelCase다. 공통 오류 형식은 `{ "error": { "code": "...", "message": "...", "details": {} } }`이고 FastAPI 입력 검증은 기존 422 형식을 따른다. 본문 제한 미들웨어의 413은 `{ "errorCode": "EXPERIMENT_SAVE_BODY_TOO_LARGE", "message": "..." }`다.

## POST /api/v1/experiment-saves

본인 실행을 공동 게시판에 보관하도록 영속 접수한다. Bearer 인증 필수, query/path 인자 없음. 응답은 202와 아래 실험 상세 JSON이다. 같은 `saveId`와 같은 본문은 같은 항목을 반환한다.

| Body 필드 | 형식 | 필수 | 의미 |
|---|---|---|---|
| saveId | UUID | 예 | 클라이언트가 생성하고 재시도 시 유지하는 저장 ID |
| title | string, 1..200 | 예 | 앞뒤 공백을 제거한 제목 |
| selection | object | 예 | 아래 화면 출처와 설정 |
| screenshotPng | string, base64 | 예 | data URL 접두사 없는 PNG. 최대 1 MiB, 1600×1200 |
| presentation | JSON object | 아니오 | 기본 `{}`. 렌더 모드·배경·색상·범위·범례·프로브·프로파일·시계열 표시 설정 |

`selection` 전체 구조:

```json
{
  "sessionId": "UUID", "simulationId": "UUID", "jobId": "UUID",
  "frame": {
    "resultId": "UUID", "fieldName": "SI", "outputTimestep": 17,
    "arrayAssociation": "point", "component": 0,
    "expectedContentVersion": "원본 manifest 버전", "expectedPhysicalTime": null
  },
  "tools": [], "indexRegion": null, "camera": null
}
```

- sessionId/simulationId/jobId/frame은 필수다. 같은 소유자의 연결된 리소스여야 한다.
- frame은 `ResultComparisonFrameRequestDto` 계약이다. resultId/fieldName/outputTimestep과 expectedContentVersion/expectedPhysicalTime을 제공한다. physical time은 null을 명시할 수 있다. arrayAssociation은 `point|cell`, component는 `scalar|magnitude|0 이상의 정수`다. 기본값과 field 제약은 OpenAPI를 따른다.
- tools는 기본 `[]`, 최대 128개다. `WorkspaceAnalysisToolDto`의 id/type/field/enabled/visible/collapsed/sourceInstanceId/config 전체를 사용한다. 같은 type의 여러 인스턴스를 허용하며 ID 중복·참조 누락·순환은 거절한다.
- indexRegion은 기본 null 또는 iMin/iMax/jMin/jMax/kMin/kMax의 정수 6개다.
- camera는 기본 null 또는 `ViewerCameraDto`다. position/focalPoint/viewUp/parallelProjection/parallelScale/viewAngle, 선택 clippingRange/lock2dView/viewPlane을 보관한다. 기존 명명 뷰어 저장의 카메라 계약을 재사용한다.
- presentation은 계산 입력이나 서버 경로로 해석하지 않는 JSON 표시 설정이다. 전체 요청은 2 MiB 이하다. 알려지지 않은 최상위 요청/selection 필드는 거절한다.

## 실험 응답의 전체 구조

```json
{
  "saveId": "UUID", "title": "실험 제목", "authorName": "작성자",
  "status": "queued", "resultId": "UUID", "jobId": "UUID", "simulationId": "UUID",
  "createdAt": "ISO-8601", "updatedAt": "ISO-8601",
  "completedFrames": 0, "totalFrames": 0, "savedBytes": 0, "canRetry": false,
  "errorMessage": null,
  "source": {
    "manifest": {}, "time_unit": null, "length_unit": null, "field_unit": null,
    "semantic": "quantity",
    "execution": {
      "resultId": "UUID", "jobId": "UUID", "simulationId": "UUID",
      "title": "실행 제목", "submittedAt": "ISO-8601", "jobStatus": "completed",
      "inputSnapshot": {
        "source": "final_parameter_snapshot",
        "metadata": {}, "parameters": {}, "ambiguousInputNames": [], "records": []
      }
    }
  },
  "viewer": { "selection": {}, "presentation": {} },
  "files": []
}
```

`{}`는 위에서 참조한 DTO 또는 아래 동적 map의 위치를 나타낸다. 원본 manifest와 selection의 필드를 생략하는 서버 동작을 뜻하지 않는다.

- status: `queued|saving|completed|failed`. 시뮬레이션 성공 여부가 아닌 NAS 저장 상태다.
- createdAt/updatedAt: 시간대가 있는 저장 접수/상태 갱신 시각.
- completedFrames/totalFrames: 전체 일반 output manifest의 처리 개수. derived/CSV/NAS 재검증이 끝날 때까지 saving이다.
- savedBytes: 전송한 일반 출력·derived·CSV 원본 바이트 수. ZIP 크기는 files의 size다.
- canRetry: 현재 인증 계정이 실패한 저장의 소유자인 경우 true.
- errorMessage: 실패 안내 또는 null. NAS 경로나 인증 정보를 포함하지 않는다.
- source: 접수 시 서버가 확인한 출처. manifest는 `ResultFieldTimestepContentResponseDto`의 전체 snake_case 구조다. time_unit/length_unit/field_unit은 원본 단위 또는 null, semantic은 원본 필드 의미다.
- execution.jobStatus: `completed|failed|cancelled|paused|imported`. 업로드 원본은 `sourceType: "uploaded"`도 포함한다.
- inputSnapshot.source: `final_parameter_snapshot|parameter_snapshot|unavailable`. metadata는 alloyType/inputTemplate/inputTemplateVersion/tdbFile/parameterDictionaryVersion의 저장 문자열/null map이다. parameters는 입력 이름→정확한 문자열/null map이다. ambiguousInputNames는 중복·형식 불명인 이름 목록이다. 실행 snapshot이 있으면 records에 원본 파라미터 행 전체를 순서·중복을 포함해 보관하며, 없으면 records가 없다.
- viewer.selection: 접수된 전체 화면 DTO. viewer.presentation: 접수된 JSON 표시 설정.
- files: 완료 시 `{name, size, sha256}` 항목 4개. name은 experiment.zip/experiment.json/viewer.json/screenshot.png다. 내부 NAS/시도 경로를 공개하지 않는다. 완료 전에는 `[]`다.
- 목록 항목은 source/viewer/files가 null이다. PNG base64는 응답에 포함하지 않는다.

## GET /api/v1/experiment-saves

Bearer 인증 필수. Body/path 없음. Query `page`는 정수 1 이상, 기본 1이다. `size`는 1..100, 기본 20이다. 200 응답은 `{ "items": [실험 목록 항목], "page": 1, "size": 20, "total": 1 }`이다. 생성 시각 내림차순, 동일 시각은 UUID 내림차순이다.

## GET /api/v1/experiment-saves/{save_id}

Bearer 인증 필수. Path save_id는 UUID다. Body/query 없음. 200 응답은 실험 상세 JSON이다. 원본 개인 실행 접근 권한 없이 공동 게시된 snapshot을 확인한다.

## POST /api/v1/experiment-saves/{save_id}/retry

Bearer 인증 필수. Path save_id는 UUID다. Body/query 없음. 실패 항목의 소유자만 호출한다. 기존 원본 버전과 입력을 다시 검증하고 202 실험 상세를 반환한다. 변경된 원본을 같은 보관 항목에 덮어쓰지 않는다.

## GET /api/v1/experiment-saves/{save_id}/screenshot

Bearer 인증 필수. Path save_id는 UUID다. Body/query 없음. 완료 항목의 검증된 PNG를 200 `image/png`로 반환한다. Cache-Control은 no-store다.

## POST /api/v1/experiment-saves/{save_id}/download-ticket

Bearer 인증 필수. Path save_id는 UUID다. Body/query 없음. 완료 항목만 가능하다. 200 응답은 `{ "token": "43자 단기 난수", "expiresIn": 120 }`이다. 계정 토큰을 재사용하지 않는다.

## POST /api/v1/experiment-saves/{save_id}/download

Path save_id는 UUID다. Query 없음. `application/x-www-form-urlencoded` Body `token`(필수 43자)에 위 권한을 전송한다. 해당 ZIP에 결합되고 아직 만료되지 않은 토큰만 허용한다. 200 `application/zip`, Content-Length, attachment 파일명, no-store, no-referrer를 반환한다. 서버에서 순차 스트리밍하므로 다운로드 시작 후 토큰이 만료되어도 연결을 끊지 않는다.

## 오류와 상태 코드

| 상태 | 코드 | 발생 조건/안내 |
|---|---|---|
| 401/403 | 기존 인증 오류 | 비로그인·비활성·인증 미완료 |
| 403 | EXPERIMENT_SAVE_FORBIDDEN | 타인의 실행 게시 또는 타인의 실패 저장 재시도 |
| 404 | EXPERIMENT_SAVE_NOT_FOUND | 저장 UUID 없음 |
| 404 | EXPERIMENT_FILE_NOT_FOUND | 등록되지 않은 파일 |
| 409 | EXPERIMENT_SAVE_CONFLICT | 동일 UUID의 다른 소유자/요청 |
| 409 | EXPERIMENT_EXECUTION_ACTIVE | 진행 중 실행. 일시 정지/종료 후 저장 안내 |
| 409 | EXPERIMENT_ANALYSIS_BUSY | 추가 분석 진행 중 |
| 409 | EXPERIMENT_SOURCE_CHANGED | 입력·카탈로그·버전·시간·청크 범위 변경 |
| 409 | EXPERIMENT_SAVE_NOT_FAILED | 실패 상태가 아닌 재시도 |
| 409 | EXPERIMENT_SAVE_NOT_READY | 완료 전 파일/토큰 요청 |
| 403 | EXPERIMENT_DOWNLOAD_EXPIRED | 만료·불일치 다운로드 토큰 |
| 413 | EXPERIMENT_SAVE_BODY_TOO_LARGE | 실제 수신 본문 2 MiB 초과 |
| 422 | EXPERIMENT_SCREENSHOT_INVALID | PNG 구조·CRC·크기·해상도 오류 |
| 429 | EXPERIMENT_SAVE_LIMIT | 계정의 진행 중 저장 2개 초과 |
| 503 | EXPERIMENT_SAVE_BUSY | 접수 직렬화 잠금 대기 실패 |

기존 원본 권한/리소스/상위 서버 오류는 원래 서비스의 안전한 오류 계약을 따른다. 접수 후 비동기 실패는 상세의 status=failed와 errorMessage로 알린다. 이미지/ZIP 전송 중 NAS 읽기 오류는 성공 자료로 대체하지 않고 전송을 실패시킨다.
