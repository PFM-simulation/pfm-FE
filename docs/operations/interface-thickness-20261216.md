# 계면 두께 분석 FE 검증 (2026-12-16)

사용자가 PC와 모바일 모두 적용한다고 확인한 범위로 공통 Result Explorer에 계면 두께 분석을 연결했다. 분석 시작, 진행률, 기준/평균/최소/최대, 평균 절대편차, 미측정 사유, 그래프와 JSON·CSV·PNG 다운로드를 제공한다. 원본 수치를 재계산하지 않으며 미측정 null은 0으로 표시하지 않는다. 업로드 결과는 제외한다.

상태·명시적 POST·polling 종료·실패·Blob 정리·인증 API adapter·기존 결과 표시 검사 11개, 전체 TypeScript, 변경 파일 ESLint가 통과했다. Chromium에서 320/375/1440px의 가로 넘침 없음, 자동 POST 없음, 사용자 요청 1회, 완료 시 polling 종료와 네 파일의 원본 바이트 일치를 확인했다. Browser fixture는 실제 Lab worker가 60×50 가상 격자에서 생성한 결과와 파일을 사용했다. 운영 API는 호출하지 않았다.

재현: `tests/browser/interface-thickness.cjs <Lab 완료 run directory>`를 Node 24로 실행한다. 기존 `PFM_PLAYWRIGHT_MODULE`, `PFM_ESBUILD_MODULE`, `PFM_CHROMIUM_PATH` 설정을 사용할 수 있다. 단위 검사는 `vitest run tests/InterfaceThicknessPanel.test.tsx tests/InterfaceThicknessApi.test.tsx tests/ResultExplorerRunningNodes.test.tsx tests/ImportedResultPresentation.test.tsx`다.

CP01~CP08은 수치·단위 보존, 사용자 클릭에 의한 실행, 실패 안내, 자동 ID 연결, PC·모바일 답변 재사용, 한국어 표시, 과학적 한계, adapter/hook/UI 책임 분리로 검토했다. 원칙 예외는 없다. 검토표는 `policies/assessments/interface-thickness-release-20261216.json`이다.

초기 구현은 로컬에서 검증했으며 운영 배포는 수행하지 않았다. [계약](../api/interface-thickness.md).


## 승인된 dev 반영 준비

사용자가 FE·API는 dev, Lab은 main으로 커밋·반영하도록 승인했다. 최신 origin/dev에서 별도 작업 브랜치를 만들고 계면 두께 기능만 병합했다. 기존 작업 폴더의 다른 미커밋 변경은 보존하며 현재 원격의 새 기능을 되돌리지 않는다. FE 버전은 1.14.1 → 1.15.0이다. 최신 dev에서도 기존 결과 표시를 포함한 11개 테스트, 전체 TypeScript, 변경 파일 ESLint, 브랜치 흐름 9개와 대상 검사가 통과했다. Chromium 320/375/1440px에서 가로 넘침 없음, POST 1회, 완료 후 polling 종료 및 원본 바이트 다운로드 4개를 다시 확인했다.

PR의 공통 원칙·브랜치·기능 CI를 확인한 뒤 dev로 병합한다. FE/API main 승격과 Lab 서비스 재시작은 이 요청 범위에 포함하지 않는다. 브랜치 반영과 실제 서비스 배포·기능 검증은 별개다. API dev push는 기존 Dev CD workflow를 호출하며 실제 결과는 GitHub 실행 상태로 확인한다.

## 2026-12-17 분석 바로가기 이동 (FE 1.15.2)

`origin/dev`의 `aa3ba94d`에서 시작했다. PC에서는 실행 탭의 시각화 캔버스 우측 렌치 메뉴 마지막 버튼을 누른다. 모바일에서는 같은 위치의 두께 아이콘을 탭한다. 결과 요약에서 기존 진입점을 제거했다. 창을 열면 최신 상태만 조회하며 실행과 재실행에는 별도 클릭이 필요하다.

- Vitest 7개 파일 35개 통과. 기존 결과 요약에서의 제거, 업로드·imported 제외, 결과 전환, PC 접힘, 모바일 직접 진입, 분석 상태와 파일 정리, 재생 화면, 툴팁 설정을 확인했다.
- Chromium 로컬 fixture에서 1440px 호버 문구와 아이콘 정렬, 320px·375px의 44px 터치 영역 및 탭을 확인했다. 세 화면에서 창과 문서의 가로 넘침이 없었고 명시적 실행 요청 1회, 상태 갱신, 파일 4개 바이트 일치, Escape 닫기를 확인했다.
- 이번 브라우저 검사는 패키지 sample_output과 테스트용 상태 응답을 사용했다. 운영 서버나 실제 Lab 계산은 호출하지 않았다.
- 전체 TypeScript와 변경 TSX 파일 ESLint, 브랜치 흐름 테스트 9개와 dev 대상 검사가 통과했다.

### 2026-12-17 운영 분석 시작 404 확인

인증 정보 없이 비어 있는 테스트용 UUID로 기존 결과 GET 및 계면 두께 GET·POST 응답을 비교했다. 운영 사이트 중계 경로와 운영 API의 기존 결과 GET은 401이었으나 계면 두께 GET·POST는 모두 404와 `{"detail":"Not Found"}`를 반환했다. 확인 시점의 운영 API `/ver.txt`는 9.1.11이었다. 개발 API는 9.2.0이며 동일한 세 요청이 401을 반환했다. API main `bf33125e`의 버전은 9.2.0이다. 이 관측만으로 실제 배포 이미지와 인증 후의 Lab 계산 성공 여부를 확인할 수 없다. 배포·설정 변경과 실제 계산 요청은 수행하지 않았다.

FE가 모든 상태 조회 404를 분석 이력 부재로 처리하던 문제를 수정했다. [404 판별 기준](../api/interface-thickness.md)에 따라 시작 차단 및 재조회 동작을 검사했다. 관련 Vitest 7개 파일 38개와 TypeScript·변경 TS/TSX ESLint가 통과했다. Chromium 320·375·1440px에서 미등록 경로 응답 → 비활성화 → 수동 상태 조회 → 정상적인 최초 분석 가능 응답 → 명시적 POST 1회와 다운로드 4개를 로컬 서버로 검증했다.

### 2026-12-17 프론트엔드 승격 준비

개발 API 9.2.2에서 인증된 일반 결과 조회는 200, 분석 상태 조회는 게이트웨이가 본문을 교체한 502였다. 상태 조회 또는 접수 시 502가 발생하면 실행을 막고 재조회를 안내한다. 사용자 클릭 없이 실행을 재요청하지 않는다. Lab의 공개 API 명세에는 계면 두께 경로가 없어 서버 계산 검증은 별도로 남아 있다.

계면 두께·분석 도구·재생·화면 설정과 기존 dev의 채팅 이미지 변경을 포함해 Vitest 8개 파일 97건, 브랜치 흐름 9건, TypeScript와 변경 TS/TSX ESLint가 통과했다. Chromium의 320·375·1440px에서 로컬 모의 응답으로 404와 502 모두 실행 차단을 확인했다. 정상 상태 복구 뒤 각 화면에서 명시적 실행 한 번과 파일 네 개를 검증했다. 배포 후 실제 화면 확인 결과와 Vercel 배포 ID는 PR에 기록한다.
