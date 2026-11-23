# Lab Meeting 별도 발표 창 (0.6.4)

## 범위
PC·모바일의 미리보기 가능한 랩미팅 문서 `새 창에서 보기`는 모달 대신 별도 브라우저 창을 요청한다.
브라우저 설정과 모바일 환경에 따라 탭으로 열릴 수 있다. 피드백 게시판의 PPT 미리보기는 별개다.

## 열기와 인증
`openLabMeetingPreviewWindow`는 사용자 클릭 안에서 동기적으로 같은 origin의 `about:blank` 창을 만든다.
초기 창은 브라우저가 복사한 탭 sessionStorage를 사용한다. 즉시 `opener = null`로 연결을 끊고
`/lab-meeting/preview/{encodeURIComponent(fileId)}`로 이동한다. 토큰을 URL·localStorage·로그·메시지에 넣지 않는다.
창 생성 또는 이동 실패 시 목록에 팝업 허용 안내를 표시한다. 목록 선택과 스크롤은 그대로 유지된다.

새 route는 `ProtectedPfmRoute`로 인증·이메일 인증을 확인한다. URL을 직접 열어 세션이 없는 경우
기존 로그인과 next 복귀를 사용한다. API 서버가 파일 접근을 다시 검증하며 임의의 upstream URL을 받지 않는다.
새 창의 세션은 최초 복사 후 독립적이며 다른 창의 sessionStorage 변경을 동기화하는 기능은 추가하지 않는다.
브라우저 동작 근거: [MDN sessionStorage](https://developer.mozilla.org/en-US/docs/Web/API/Window/sessionStorage).

## 책임과 표시
route는 파일 ID와 인증 경계만 조립한다. `useLabMeetingPreview`는 기존
`getLabMeetingFile` adapter로 원본 메타데이터를 확인한 뒤 `previewLabMeetingFile`로 PDF를 받는다.
MIME을 검사해 Blob URL을 만들며 제목은 메타데이터의 원본 파일명을 사용한다.
인증 사용자·파일 변경이나 unmount 때 URL을 폐기하며 이전 요청 응답은 무시한다.
파일 없음·권한 거절·잘못된 PDF 응답은 발표 화면 안에 오류로 표시한다.
파일 목록 hook은 미리보기 요청과 Blob을 소유하지 않는다. API에 previewAvailable을 추가하며 DB 컬럼은 추가하지 않는다.

새 페이지에는 공통 사이트 헤더·푸터·맨 위로 버튼을 표시하지 않는다.
기존 PDF.js 단일 페이지 렌더러, 방향키와 PageUp/PageDown/Home/End, 모바일 스와이프를 사용한다.
파일명·전체 화면·닫기 헤더는 조작 후 자동 숨김을 유지한다. 새 창에서 명시적으로 전체 화면을 선택하며
지원하지 않는 브라우저에서도 viewport 크기로 내용을 표시한다. Escape로 전체 화면을 나와도 발표 페이지는 유지된다.
닫기 버튼은 창을 닫으며 브라우저가 직접 연 탭의 닫기를 거절하면 `/lab-meeting`으로 이동한다.
새로고침 시 인증된 PDF를 다시 읽는다. 각 창의 렌더링과 페이지 번호는 독립적이다.

## 검증
`LabMeetingDeletion`은 새 창 생성·opener 분리·차단 안내와 기존 삭제 권한 UI를 검증한다.
`LabMeetingPreviewWindow`는 인증된 PDF 수명, 계정 변경, 늦은 응답, 오류, 자동 숨김과 전체 화면을 검증한다.
`LabMeetingSlidePreview`의 방향키·스와이프 검증과 폴더·업로드·이동 회귀 검증을 함께 수행한다.

2026-11-16 검증: 관련 7개 테스트 파일의 27개 테스트, TypeScript와 변경 코드 ESLint 통과.
`node tests/LabMeetingPreviewWindow.browser.mjs`는 실제 로컬 Next 서버에서 모의 인증 API와 2페이지 PDF를 사용한다.
Chromium 1440px·모바일 에뮬레이션 390px에서 새 창의 세션 복사와 opener 분리, PDF 렌더링,
방향키/스와이프 이동, 새로고침, 원래 폴더 유지, 부모 페이지 이동 후 독립 표시, 창 닫기를 통과했다.
미로그인 직접 진입의 로그인 next 복귀도 확인했다. 두 화면 screenshot을 검토했다.
실제 사용자 계정·서버 저장·운영 배포 또는 실물 모바일 브라우저 검증은 수행하지 않았다.

## 모든 형식 원본과 미리보기 가능 여부 (0.14.0)

목록은 API previewAvailable을 기준으로 버튼을 표시한다. 별도 창은 인증된 메타데이터 조회 후 PDF를 가져온다. 불가 상태·변환 실패·렌더링 실패에서는 원본 다운로드를 제공한다. 401·403·404를 미지원 상태로 숨기지 않는다. 계정 변경·창 종료 후 늦게 도착한 미리보기나 다운로드 응답은 사용하지 않는다. HWP/HWPX는 API가 변환한 PDF를 기존 PDF.js 뷰어에서 표시하며 브라우저에서 원본 문서를 실행하지 않는다.
