# Lab Meeting 공유 게시판

FE 0.15.0은 Lab Meeting 제목과 일반 폴더 탐색기 사이에 가로 전체 너비 공유 게시판 카드를 제공한다. 사용자는 PC·모바일 모두 같은 카드로 들어가 NAS Proposals에 연결된 파일을 열람하고 기존 인증된 업로드·다운로드·별도 PDF 미리보기를 사용한다.

API 6.1.0의 isSharedBoard로 folderId를 식별하며 표시 이름이나 운영 UUID를 하드코딩하지 않는다. 같은 이름의 다른 폴더는 일반 폴더로 유지한다. Proposals 원본·파일 ID·메타데이터를 이동하거나 복사하지 않으며 운영/개발 NAS를 분리한다. 공유 게시판은 일반 폴더 타일·사이드바에 중복 표시하지 않고 제목·breadcrumb·이동 대상의 이름을 현지화한다. 게시판 자체는 삭제 버튼을 숨기고 내부 파일/하위 폴더의 관리자 삭제는 유지한다. API가 이전 버전이거나 목록 로딩에 실패하면 진입을 비활성화하고 상태를 표시한다.

검증은 기존 Lab Meeting 회귀와 새 카드 순서·선택 folderId·업로드·미리보기·삭제 버튼·이름 추측 금지 시나리오, 전체 TypeScript·영향 lint 및 1440px/390px 브라우저 렌더링으로 수행한다. 브라우저 fixture는 합성 자료와 GET 가로채기만 사용하며 실제 운영 계정이나 API 쓰기를 사용하지 않는다. dev 실제 API 연결과 NAS PDF 확인 후 사용자 기능 검증을 받고 main으로 승격한다. 모든 커밋·GitHub 계정은 youngwooke다.

검증 결과: Lab Meeting 9개 테스트 파일 57개 통과, 전체 TypeScript 및 영향 파일 ESLint 통과. 최신 Playwright Chromium에서 1440px와 390px 터치 에뮬레이션의 전체 너비·제목/폴더 사이 배치·정확한 folderId 조회·실제 PDF canvas 렌더링·삭제 버튼 보호·일반 폴더 복귀·가로 넘침 없음을 확인했다. `tests/LabMeetingSharedBoard.browser.mjs`는 PFM_BROWSER_DRIVER와 PFM_BROWSER_EXECUTABLE로 로컬 브라우저 드라이버를 지정할 수 있다.
