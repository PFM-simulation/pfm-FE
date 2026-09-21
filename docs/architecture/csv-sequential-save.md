# CSV 순차 파일 저장

## CSV 간격 연동 (2026-09-21)

CSV-INTERVAL-v1 복구는 기존 순차 writer와 Blob fallback 양쪽에 적용한다. Picker 실행 전
`validateDownloadSelection`이 CSV의 interval·실제 양 경계를 검증한다. `streamDownloadSelection`과
`downloadSelection`은 source capability에 따라 비CSV의 interval을 제거한다. 파일 picker 제안명,
ZIP entry 이름, Blob 파일명 모두 간격 >1에서 `_interval_N` suffix를 사용한다.
Integrated writer는 동일 snapshot/from/to/timestepInterval의 단일 GET을 사용하고, 분석 writer는
선택 frame만 계산한다. 64 KiB 청크·ACK 역압·256 MiB 제한·취소와 원자적 close는 유지한다.
UI 수명과 활성화 설정은 [사이드바 다운로드](sidebar-download-plan.md)를 따른다.

작성일: 2026-09-21. 이 문서는 구현 계약이며 운영 배포 완료를 뜻하지 않는다.

## 동작과 경계

시각화 사이드바에서 CSV를 선택하면 `useSidebarDownload`가 기존 입력·범위를 검사한다. `showSaveFilePicker`가 있는 브라우저에서는 다운로드 클릭의 사용자 활성화가 유지되는 동안 저장 위치를 먼저 선택한다. 파일 선택 취소나 권한 거절 시 Blob 경로로 자동 재시도하지 않는다. API/Lab에 새 endpoint나 CSV export 작업을 추가하지 않는다.

- Integrated: 기존 인증 GET, 동일 snapshot·범위를 사용한다. MIME·snapshot·길이·빈 응답 검사와 header/idle 60초, 전체 1800초 제한을 유지한다. `copyDownloadBytes`가 수신 bytes를 최대 65,536바이트씩 파일 writer에 전달한다. BOM·인코딩·줄바꿈을 변환하지 않는다.
- 분석 CSV: 기존 timestep 데이터를 받아 프론트 Worker에서 계산한다. 기존 CSV 직렬화를 UTF-8로 인코딩해 최대 65,536바이트씩 전송한다. 마지막 청크와 다중 바이트 문자 경계에서는 더 작을 수 있다. 파일 쓰기가 완료된 뒤에만 ACK를 보내며 Worker는 다음 청크 생성을 기다린다.
- 복수 선택: 파일별 순차 처리 후 ZIP32 STORE(data descriptor, UTF-8 flag)로 기록한다. 같은 파일명은 기존 번호 폴더로 구분한다. ZIP writer는 본문 대신 중앙 디렉터리 metadata만 보관한다. Integrated와 분석 CSV의 기준 timestep은 계속 별개다.
- JSON·PNG·VTK 원본: 기존 파일별 Blob 생성 방식이다. CSV와 함께 선택하면 해당 파일 하나를 준비한 후 조각으로 ZIP에 복사한다. 단일 비CSV는 기존 Blob 다운로드를 유지한다.

전체 파일 또는 ZIP의 **256 MiB 출력 한도는 유지**한다. 새 API나 브라우저 메모리 무제한 사용을 허용하는 변경이 아니다. VTK 원본·모델·분석 결과 배열 및 기존 공유 캐시는 여전히 메모리를 사용한다. 이번 변경은 CSV 텍스트·전체 최종 ZIP을 추가로 누적하는 부분을 줄인다. Lab 조회 횟수/동시성 정책은 변경하지 않는다.

## 수명과 실패

모든 파일 처리·무결성 검사를 통과한 뒤에만 writable을 close한다. 디스크 실패·계산 실패·용량 초과·HTTP 오류는 abort하여 부분 파일을 완료 결과로 게시하지 않는다. 파일 시스템 API는 임시 쓰기를 close 시 반영하며, 새 파일 선택 시 빈 파일 항목이 남는지 등 UI 동작은 브라우저에 따라 다를 수 있다.

작업 취소·Job 변경·unmount·로그인 세션 변경은 기존 owner AbortController로 HTTP·Worker·파일 쓰기에 전파한다. 취소 후 늦게 생성된 writable도 abort한다. 파일 선택창의 OS UI 자체를 프로그램으로 닫는 보장은 없다. snapshot 만료/변경은 기존 목록 재획득·사용자 재확인 흐름이며 자동 전체 파일 fallback은 없다.

## 브라우저 지원

UA 이름이 아닌 `showSaveFilePicker` 기능 존재 여부로 선택한다. HTTPS와 직접 사용자 클릭이 필요하다. 미지원 환경에서는 기존 Blob 저장과 256 MiB 제한을 유지한다. 지원 여부와 저장 안내는 dialog에서 표시한다. 지원 API가 있지만 권한·정책으로 실패하면 오류를 표시하며 숨은 재다운로드를 하지 않는다.

Chrome/Edge 등의 지원 환경에서 순차 저장을 사용할 수 있다. Firefox/Safari 등 미지원 환경도 기존 다운로드는 계속 가능하다. 세부 버전은 [MDN showSaveFilePicker](https://developer.mozilla.org/en-US/docs/Web/API/Window/showSaveFilePicker)의 호환성 표를 따른다. 실제 저장 수명은 [createWritable](https://developer.mozilla.org/en-US/docs/Web/API/FileSystemFileHandle/createWritable)을 따른다.

## 검증

- `npm test -- tests/StreamingDownload.test.tsx`: UTF-8 경계, 64 KiB 상한, Blob 경로 우회, ZIP CRC·내용, 파일 실패/취소, HTTP 정확한 길이, picker 취소/늦은 writer, Worker ACK 역압. 독립 ZIP 검증에 Python 3 표준 `zipfile` 사용.
- `tests/browser/streaming-download.cjs`: localhost fixture, 실제 Chromium Worker 및 OPFS writable(저장 picker만 대체). Integrated·Scalar·Probe·Statistics의 기존 Blob 결과와 바이트 비교, 여러 CSV의 ZIP CRC·hash, 쓰기 실패·취소·1개 pending write를 검사한다. 32×32 fixture로 여러 64 KiB 청크를 발생시킨다. 운영 요청은 없다. OS 저장 대화상자의 수동 UX나 모든 지원 브라우저의 실기 검증을 대체하지 않는다.
- `tests/browser/sidebar-download.cjs`: picker 미지원 조건을 명시해 기존 반응형 Blob 경로를 검증한다.
- browser script는 Playwright Chromium·esbuild·Python 3가 필요하다. `NODE_PATH`로 로컬 검증 도구를 지정할 수 있다. `NEXT_EXPORT_WORKER`에 `.next/static/chunks/`의 export Worker 파일명을 넣으면 실제 Next production 번들을 검증한다.

기존 dev 기준의 `JobVisualizationPreview.test.tsx` 두 테스트는 `@/lib/api/jobs` mock에 `getJob`이 없어 실패한다. 동일 dev SHA에서 재현됐으며 이 다운로드 변경 범위에서 해당 mock을 수정하지 않는다.
