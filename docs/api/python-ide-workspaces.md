# PFM IDE 프로젝트·파일 연동

`/pfm-ide`는 로그인한 사용자의 프로젝트와 텍스트 파일을 API의 `/api/v1/ide/workspaces`에 저장한다. 상세 요청·응답·오류 계약은 API 서버 저장소의 `docs/api/python-ide-workspaces.md`에 기록한다.

PC와 모바일은 같은 `pythonIdeApi` client를 사용한다. 프로젝트 생성 시 빈 `main.py`가 생긴다. 파일 선택·편집·저장·추가·삭제가 가능하고, 저장에는 `expectedRevision`을 보내 동시 변경 시 409를 표시한다. UI는 저장 전 이동·새로고침 시 초안 폐기 여부를 묻는다. 기존 CodeMirror의 Python 구문 강조를 사용한다.

API는 파일당 512 KiB, 프로젝트당 64개 파일·총 8 MiB를 제한한다. 사용자 소스는 브라우저 로컬 저장소나 SSH 설정에 보관하지 않는다. Run/Stop과 콘솔은 랩 실행 계약이 준비될 때까지 비활성화한다. 이 화면은 Python 코드를 API나 브라우저에서 실행하지 않는다.
