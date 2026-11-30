# 시각화 우측 사이드바 범위 다운로드

## 데스크톱 Integrated CSV와 1D 프로파일 CSV 제공 범위 (2026-10-05)

Lab의 `integrated_data.csv` 다운로드 재개에 맞춰 데스크톱 우측 도구 영역의 Job 기반 다운로드
진입점은 **Integrated CSV 다운로드**를 노출한다. Result/VTK가 아직 준비되지 않았어도 선택된 Job이
있으면 이 버튼을 표시하며, 브라우저는 Lab 내부 URL을 직접 호출하지 않고 기존
`GET /api/v1/jobs/{jobId}/integrated-data/timesteps`와
`GET /api/v1/jobs/{jobId}/integrated-data/download` adapter를 사용한다.

1D 프로파일 결과 카드의 CSV 버튼은 데스크톱에서도 표시한다. 시작·종료 점을 지정해
샘플이 있을 때만 활성화되며 기존 `profile:csv` 다운로드 source와 범위 선택 창을 사용한다.
데스크톱에서 이 창의 파일 선택지는 `profile:csv` 하나로 제한한다. Integrated CSV는 별도
Job 버튼의 창에서 선택한다. 모바일은 기존 전체 파일 선택지를 유지한다.
범용 파일 선택 진입점, 다른 분석 카드의 CSV/JSON, 화면·그래프 PNG, 원본 VTK 내보내기는
데스크톱에서 계속 숨긴다. 모바일 다운로드 UI와 서버 원본 CSV의 snapshot/range, byte 보존,
취소 및 오류 계약은 유지한다.

데스크톱 회귀는 `node tests/browser/desktop-integrated-download.cjs`로 1366×768 화면에서 버튼
라벨, 단일 Integrated CSV 선택지, timestep 목록, 공개 Job API 요청과 원본 byte 저장을 확인한다.
`node tests/browser/sidebar-download.cjs`는 데스크톱과 모바일 화면 크기에서 1D 프로파일
CSV의 범위 다운로드도 확인한다.

## CSV timestep 간격 경계 (2026-09-29)

PC·모바일 모두 빌드 플래그 `NEXT_PUBLIC_CSV_TIMESTEP_INTERVAL_ENABLED=true`에서 capability가
있는 분석 CSV에만 간격 입력을 제공한다. 실제 label 차이가 시작값 기준 간격의 배수인 항목만
선택하며 목록 순번이나 물리시간으로 변환하지 않는다. Integrated CSV는 Lab 범위 계약에 간격
query가 없으므로 capability를 노출하지 않고 `snapshotId`, `fromTimestep`, `toTimestep`만 보낸다.
기본 간격 `1`도 wire query에 포함하지 않는다.
입력은 ASCII 숫자의 1..2147483647 정수이고 빈 값·소수·범위 밖 값은 다운로드를 비활성화한다.
같은 VTK 그룹의 CSV와 JSON/PNG/원본 ZIP은 범위를 공유하지만 간격은 CSV만 적용한다.
UI는 실제 unique timestep 개수를 CSV/기타 형식별로 표시한다.

창 재열기·owner 변경은 기본값 1로 초기화한다. 같은 창의 파일 선택·목록 재조회에는 입력을
유지하고 경계를 바꾸면 새 시작값으로 개수를 계산한다. 시작 시 설정을 고정하고 입력을 잠근다.
Snapshot 만료는 기존 재조회·사용자 재확인 흐름을 유지한다. 입력은 44px 높이·숫자 키보드와
기존 모바일 1열 배치를 사용한다. 그래프·viewer 재생·solver 출력 주기는 바꾸지 않는다.

복구 기준 dev `c0537446`의 분석 준비 검사와 순차 writer를 유지한다. 파일 picker 전에 전체 선택을
검증하고, 분석 CSV의 Blob·직접 writer·ZIP에만 동일한 간격과 `_interval_N` 파일명 suffix를 사용한다.
Integrated 파일명은 간격 suffix 없이 기존 이름을 유지한다. 분석 baseline은 첫 선택 frame부터 이어지고 제외 frame은
조회·Worker 계산하지 않는다. JSON/PNG/원본 VTK는 직접 source 호출에서도 간격을 제외한다.
이번 복구에서 브라우저·회귀 QA는 실행하지 않았다.

2026-09-12: 수정된 backend `specification.md`의 Git diff를 반영하여 통합 CSV API 연동과 사이드바 데이터 파일의 범위 다운로드를 구현했다. 이전 전체 CSV 수신 후 클라이언트 필터링 계획은 서버 범위 API로 대체했다. [API 계약](../api/integrated-data.md)과 [최초 제안서](../api/integrated-data-range-download-proposal.md)를 함께 참고한다.

## 사용자 흐름

1. 우측 분석 영역의 **데이터 다운로드**를 누른다. 기존 분석 카드 CSV/JSON, Scalar·Probe·Line·ROI·Histogram·Phase·Mass CSV와 Export PNG 버튼도 같은 창에 해당 파일을 미리 선택한다.
2. 파일 드롭다운의 체크박스로 하나 이상의 파일을 선택한다. 선택할 때 메뉴는 유지되며 `선택 완료` 또는 Escape로 닫는다. `전체 선택`은 현재 제공되는 모든 파일을 선택하고, 모두 선택된 경우 `전체 해제`로 전환한다. 다중 Probe 등은 카드 ID와 field로 구별한다. 선택이 없으면 다운로드를 비활성화한다.
3. 각 timestep 기준의 시작·종료 드롭다운에서 실제 목록의 값을 선택한다. 같은 VTK Result/field의 파일은 하나의 범위를 공유한다. Integrated CSV와 VTK를 함께 선택하면 solver step과 VTK output label 범위를 따로 표시한다. 기본 범위는 첫 항목~마지막 항목이며 양 끝을 포함한다. 동일 경계도 허용한다.
4. 선택 파일을 순차적으로 준비한다. 한 파일은 기존 형식으로, 여러 파일은 `visualization_data.zip` 하나로 저장한다. ZIP 내부 `01/`, `02/` 등 선택 순서 폴더에 원래 파일명을 보존하므로 이름이 같은 파일도 덮어쓰지 않는다. 이미 ZIP인 PNG/VTK 파일은 해당 ZIP 그대로 포함한다. 진행 상황과 취소를 제공하며, 모든 파일의 수신·계산이 끝난 경우에만 저장한다.

CSV 목록은 solver step `NNNN`, VTK 파일·분석 목록은 실제 output label이다. `[100,200,500]`의 세 번째 항목은 500이며 2/3으로 요청하지 않는다. 파일 선택을 변경해도 같은 기준의 선택 범위와 유효한 목록을 재사용한다. 새 목록에 양 경계가 없으면 첫 항목~마지막 항목으로 초기화한다. 한 창 안의 유효한 integrated snapshot을 재사용해 Job당 snapshot 예산의 불필요한 소비를 줄인다.

## 구현한 파일

| 대상 | 형식 | 여러 timestep 처리 |
| --- | --- | --- |
| Integrated data | CSV | 목록 API의 같은 snapshotId와 fromTimestep/toTimestep으로 서버 범위 필터 |
| Scalar / point data | CSV, JSON | 좌표·격자 인덱스·scalar 배열, custom 다중 계열 포함 |
| Probe | CSV, JSON | 카드의 물리 좌표 고정, 최근접 tuple을 각 timestep에서 다시 계산 |
| Profile / Line | CSV, JSON | 물리적 선분 양끝·해상도·sampling pattern 고정, tuple ID 재사용 없음 |
| Histogram / ROI / 다중 계열 | CSV, JSON | 해당 설정과 계열별 bin·ROI 통계 재계산 |
| Statistics / Integrate | CSV, JSON | 통계·합·평균·적분·유효 개수와 계산 제한 유지 |
| Slice / Threshold / Contour | CSV, JSON | 요약과 실제 points/vertices/lines/polygons/scalars 배열 보존 |
| Calculator / Gradient | CSV, JSON | 설정과 파생 field 배열·geometry 보존. 종속 분석은 producer부터 계산 |
| Connectivity | CSV, JSON | 영역별 개수와 선택 geometry의 point/region scalar 대응 |
| Time Plot | CSV, JSON | 방문 기록에 의존하지 않고 모든 선택 timestep의 metric 재계산 |
| 기존 Phase / Mass | CSV, JSON | 계열별 분율·질량 통계. 기준은 선택 범위의 첫 step이며 무효 기준을 다음 step으로 대체하지 않음 |
| 컬러맵 / 범위 / 표시 정보 | JSON | 고정한 표시 설정과 timestep별 실제 field 범위·통계 |
| 선택 field 이미지 | PNG / ZIP | 같은 카메라·컬러맵·표시 mode의 별도 renderer. 단일 step은 PNG, 여러 step은 PNG ZIP |
| 해당 field의 원본 VTK | ZIP | timestep별 PVTR 및 모든 VTR piece. `iP1/iPH1 + rP2` 계면 표시에서는 두 원본 field를 각각 `timestep_N/field/`에 저장. Source 상대 경로와 piece 대응·byte 길이 검증 |

PC에서 `iP1` 또는 `iPH1`의 rP2 계면 표시를 켜면 **RP2 계면 원본 VTK 다운로드** 버튼이 나타나며, 해당 ZIP을 미리 선택해 다운로드 창을 연다. 모바일은 기존 **데이터 다운로드**에서 같은 원본 ZIP을 선택한다. 양쪽 모두 실제 VTK output label의 시작·종료 범위를 선택하며, 같은 값을 지정하면 한 timestep만 저장한다. PC의 기존 Line/Profile CSV와 Integrated CSV 진입점은 유지한다.

PC에서 필드를 `rP2`로 직접 선택하면 **rP2 값 CSV 다운로드**가 `scalar:csv`를 미리 선택한다. PC·모바일에서 이 CSV만 선택하면 시작·종료 범위 대신 하나의 timestep 선택란을 표시하고 선택한 한 개만 저장한다. 다른 파일과 함께 선택하면 공용 범위에서 시작 timestep만 이 CSV에 적용하고 나머지 파일의 범위는 유지한다. CSV에는 뷰어 샘플의 수치값·좌표와 `sampled`·`pointCount`·`sourcePointCount`가 들어간다. Job 단위 Integrated CSV는 이 필드 값 다운로드와 다르다. 모바일은 기존 데이터 다운로드 메뉴의 Scalar CSV를 사용한다.

`rP2` 단일 필드의 Scalar CSV는 PC·모바일에서 포인트당 한 행인 `timestep,physicalTime,physicalTimeUnit,sampled,pointCount,sourcePointCount,dataMode,pointIndex,x,y,z,i,j,k,rP2` 형식으로 저장한다. 좌표·격자 인덱스·수치값과 샘플/원본 개수를 유지한다. 3개 timestep의 중복된 긴 형식 행이 256 MiB 브라우저 출력 상한을 넘었던 문제는 이 형식으로 완화했으며, 파일 크기 때문에 사용자 요청에 따라 이제 한 번에 하나의 timestep만 허용한다. 다른 field와 JSON의 기존 범위 및 출력 형식과 256 MiB 상한은 유지한다.

선택 field PNG는 실제 viewer나 overlay를 이동하지 않는다. 분석 overlay의 값/형상은 각 분석 파일에 포함된다. 툴바의 즉시 화면 캡처와 그래프의 즉시 PNG 캡처는 현재 보이는 내용을 저장하는 기존 단축 기능으로 유지한다.

## 파일 의미와 정확도

- Integrated CSV는 숫자 변환 없이 원본 bytes를 저장한다. 중복·감소 solver step의 모든 record, BOM·precision·quoting·newline을 서버가 보존한다.
- 로컬 JSON은 `resultId`, `jobId`, `kind`, `instanceId`, `field`, 선택 `timesteps`, `settings`, `frames[]`를 가진다. 각 frame은 실제 timestep, physicalTime metadata, sampled/pointCount/sourcePointCount/dataMode와 분석 결과를 포함한다.
- 로컬 CSV는 가변 길이 표·형상을 빠짐없이 담기 위해 `timestep,physicalTime,physicalTimeUnit,sampled,pointCount,sourcePointCount,dataMode,series,path,value`의 긴 형식을 사용한다. 단일 `rP2` Scalar CSV는 위 포인트별 열 형식을 사용한다. 긴 형식은 `rows.0.x`, `geometry.points.0`처럼 배열 인덱스·속성 경로가 값을 식별하며 설정은 첫 frame의 configuration에 기록한다. 문자열의 spreadsheet formula prefix를 중화한다. 서버 원본 CSV에는 이 변환을 적용하지 않는다.
- Probe 상분율의 원본 배열/상 매핑은 이 API 변경으로 확정되지 않았다. 확인되지 않은 상분율을 integrated CSV의 공간 평균에서 추정하지 않는다. 현재 production Probe source가 없으면 빈 phase 목록이며, 상분율 조회 미확정 상태는 기존 동작을 유지한다.
- 로컬 분석은 현재 viewer와 동일한 geometry point budget을 사용한다. 샘플 데이터의 적분·정확도 제한과 무효값/null을 유지한다. 결과 파일을 원본 solver의 정확한 전체장 계산으로 주장하지 않는다.
- Mass 파일의 relativeErrorPercent는 기존 질량 검사의 수치다. 상분율의 백분율 표현을 추가하지 않는다. 질량 상태는 기존 `ok`, `warning`, `unavailable`을 사용한다.

## 모듈과 수명

- `lib/api/integratedData.ts`: PFM 공개 DTO/query/응답 검증. `downloadTransport.ts`: 인증, 응답 끝까지 취소/timeout, 크기·완전성 검증.
- `downloads/integratedDataSource.ts`: immutable 목록 pagination, cursor 복구, 실제 범위 검증과 서버 다운로드 조합.
- `downloads/useSidebarDownload.ts`: 복수 파일 선택, 전체 선택/해제, 기준별 범위, 비동기 전이, 늦은 응답 폐기와 저장. `DownloadSource.rangeKey`가 같은 파일만 목록/범위를 공유하며 생략하면 파일별로 분리한다. UI는 endpoint·토큰·CSV 계산을 다루지 않는다.
- `downloads/downloadSelection.ts`: 선택 파일의 순차 준비와 일괄 ZIP 생성. 실패한 source를 보존해 해당 snapshot만 갱신하며, 중간 실패/취소 때 부분 ZIP을 게시하지 않는다.
- `downloads/vtkDataSources.ts`: 공유 cache의 demand 요청을 한 timestep씩 실행한다. 현재 화면 I/O가 preempt하면 해당 timestep을 재대기하며 사용자 취소와 구별한다.
- `downloads/vtkExport.worker.ts`, `vtkExportCompute.ts`, `vtkExportSerialize.ts`: 화면 Worker와 별개로 계산·직렬화한다. 각 frame의 Blob만 보존하고 모델/geometry 전체를 timestep 수만큼 쌓지 않는다. CSV는 64 KiB 문자열 단위로 Blob을 만든다.
- `downloads/vtkPngCapture.ts`: 별도 WebGL renderer의 camera/field PNG, 30초 생성 대기·취소·자원 정리.
- `downloads/vtkOriginalSource.ts`, `zipStore.ts`: 원본 VTK 복원·상대 경로·누락 검증과 압축 없는 ZIP. 완전하지 않은 archive를 정상 저장하지 않는다.
- `lib/server/proxyResponseStream.ts`: downstream 소비·취소·오류까지 upstream stream 수명 연결.

세션 교체/로그아웃, Job/field/선택 pane 변경, 창 닫기, unmount와 명시적 취소는 해당 작업을 중단한다. 화면 timestep, playback, 분석 카드 방문 이력과 설정은 다운로드 계산 때문에 바뀌지 않는다. Integrated 다운로드는 Job만 필요하며 Result나 renderedModel이 없으면 시각화 context panel의 Job 전용 진입점을 사용한다.

Snapshot expired/changed는 해당 목록을 폐기하고 재조회한 뒤 사용자의 다운로드 재확인을 기다린다. 다른 파일 선택/범위는 유지하며 이전에 준비했던 부분 결과는 저장하지 않는다. Cursor 오류는 같은 snapshot의 첫 페이지에서 한 번 재시작한다. 서버 오류·전송 오류를 전체 파일 다운로드로 대체하지 않는다. 생성/수신 파일의 브라우저 출력 상한은 256 MiB이며 일괄 ZIP에도 합산 상한을 적용한다. 이 값은 전체 browser process의 hard memory limit을 의미하지 않는다.

## 반응형과 검증

복수 선택 회귀 검증에는 전체 선택/해제, 서로 다른 기준의 범위 유지, 같은 기준의 목록 재사용, 여러 파일을 포함한 ZIP의 내용, 중간 실패/취소 시 저장 방지, snapshot 갱신 후 재확인을 포함한다. 브라우저에서는 5개 화면 크기의 체크 메뉴·키보드·스크롤과 Desktop/Mobile의 전체 8개 fixture 파일 일괄 다운로드를 확인한다.

Desktop은 기준별 시작·종료를 2열, 640px 미만은 1열로 배치한다. Dialog는 viewport 폭/높이를 넘지 않으며 본문만 스크롤하고 하단 action은 safe-area를 반영한다. 파일 메뉴도 사용 가능한 viewport 높이 안에서 스크롤하며 긴 파일명은 줄바꿈한다. 모든 선택/실행 control은 44px 터치 높이를 가진다. 파일 선택에는 Radix checkbox menu의 방향키/Space/Escape를, 범위에는 native select를 사용한다. 메뉴의 Escape는 메뉴만 닫고 Dialog로 focus를 돌린다. 전체 화면 viewer에서는 메뉴 portal도 해당 fullscreen root 안에 배치한다.

검증은 `IntegratedDataDownload.test.tsx`, `DownloadProxy.test.tsx`, `SidebarDownload.test.tsx`와 기존 분석 회귀 테스트에서 수행한다. 실제 API 응답을 대체한 로컬 browser fixture에서도 production adapter·UI·cache·Worker를 실행하며 1366×768, 360×640, 390×844, 430×932, 844×390에서 범위 선택, byte 보존, 미방문 Probe 계산과 화면 timestep 유지 여부를 검증했다. Desktop/Mobile에서 PNG ZIP의 두 frame 파일명·PNG signature·이미지 크기도 확인했다. 운영 계정으로 실제 서버 다운로드를 실행한 검증은 포함하지 않는다.

## CSV Worker 초기화 실패 수정 (2026-09-20)

운영 브라우저에서 Integrated CSV는 저장됐지만 Scalar/Probe CSV와 이를 포함한 묶음은 `window is not defined`로 계산 단계에 멈췄다. Export Worker의 용량 제한 import가 HTTP transport와 인증 초기화를 끌어들였고, 초기화 오류가 모델 조회 중 발생하면 뒤늦게 등록된 계산 오류 handler가 놓쳤다.

용량 상수·메시지를 DOM/인증 의존성이 없는 `lib/downloadLimits.ts`로 분리했다. HTTP `ApiError` 구조와 256 MiB 예산은 유지한다. Worker 수명 관리는 생성 직후부터 시작하며, 초기화 오류를 기억하고 계산/메시지 오류·취소·복제 실패를 호출자에게 전달한다. Desktop/Mobile 공통 적용이며 성공 파일 형식, snapshot/범위 및 ZIP의 전체 성공 후 저장 정책은 유지한다. 별도의 Lab 503 문제를 해결하는 변경은 아니다.

검증: 관련 Vitest 46개 통과, lint 및 Next production build 통과. 실제 Next Worker 번들로 1366×768, 360×640, 390×844, 430×932, 844×390의 로컬 fixture 브라우저 검증을 수행했다. Integrated 원본 bytes, Scalar/Probe CSV·JSON, 범위, 8개 파일 ZIP의 CSV 내용과 UI 오류 부재를 확인한다. 브라우저 시험은 외부 API 대신 로컬 fixture만 사용한다. 전체 Vitest는 435개 통과·2개 실패이며, 실패는 수정 전 dev `601d5af7`에서도 재현되는 `JobVisualizationPreview.test.tsx`의 input 접근성 label 조회 2건이다.

재현 명령은 `npm test`, `npm run lint`, `npm run build`다. Browser fixture는 `node tests/browser/sidebar-download.cjs`; production Worker 검증은 빌드된 `.next/static/chunks/`에서 export Worker 파일명을 찾아 `NEXT_EXPORT_WORKER=<파일명> node tests/browser/sidebar-download.cjs`로 실행한다. 브라우저 도구는 esbuild·Playwright 및 Chromium이 필요하다. 빌드 시 EmailJS의 공개 설정이 필요하며 이번 로컬 빌드에는 테스트 전용 값을 사용했다. 운영 배포 검증 결과로 해석하지 않는다.
