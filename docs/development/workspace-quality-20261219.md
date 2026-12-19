# 작업 저장·실험 게시판·품질 평가 수정 (2026-12-19)

사용자 요청에 따라 PC·모바일 작업 저장과 불러오기, 세션/실험 선택 후 품질 평가, 평형·Scheil 자동 참조를 연결한다. 최신 origin/dev의 별도 worktree에서 작업하며 기존 작업 폴더의 변경은 보존한다. FE 1.16.1 → 1.17.0이다. API Server·Lab source 및 운영 프로세스는 변경하지 않는다.

## 확인한 원인과 변경

- 이전 작업 저장은 마지막 개인 viewer 슬롯만 갱신해 게시판 글과 이름 있는 저장 목록이 생기지 않았다. 이제 기존 viewer PUT(CAS) → 이름 있는 snapshot POST → 실험 게시판 form/row 등록을 순서대로 수행한다. `저장한 작업` 게시판의 제목·내용·웹사이트 주소에 검증된 복원 링크와 결과 출처를 기록한다. 게시판 등록까지 확인한 경우에만 전체 성공을 표시한다. 이후 단계 실패·통신 결과 불확실은 개인 저장과 구분하고 자동 재시도하지 않는다.
- 과거 실험에서 편집용 simulation ID가 없으면 저장 builder가 null을 반환하고 아무 안내 없이 끝났다. 현재 세션과 일치하는 저장된 실험 연결을 fallback으로 사용하고, 준비되지 않은 저장에는 명시적 안내를 준다. 서버의 기존 권한·원본 검증은 계속 적용한다.
- 저장한 작업 열기는 PC·모바일 모두 이름 있는 목록을 보여 주며 항목 선택 때 원본을 다시 검증한다. 이전 마지막 저장도 별도 버튼으로 연다. 게시글의 `/simulation2?session=…&workspaceSnapshot=…` 링크는 동일한 검증·복원 경계를 사용한다. 계정 변경·늦은 응답을 차단하고 정확한 frame/hash/time/ROI/도구/카메라 복원 검사는 유지한다. 이름 있는 저장은 기존 서버 계약의 최대 20개 제한을 유지한다. 게시판 글이 다른 사용자의 원본 결과나 개인 snapshot 접근 권한을 부여하지 않는다.
- Run 탭과 실험 게시판의 품질 평가 탭에서 세션·실행 결과 선택창을 연다. 현재 세션·선택 결과를 우선하고 다른 본인 세션도 선택할 수 있다. 빈 세션·결과 없음·조회 실패와 재조회 동작을 표시한다. 뷰어 렌더와 독립적으로 평가 이력을 읽고 명시적인 새 평가 저장으로만 계산한다.
- 실제 coarse-pointer Chromium에서 환경설정 컨텍스트 밖 Button의 `::after` 터치 영역이 viewport를 기준으로 배치되어 다른 버튼을 덮는 것을 재현했다. Button을 항상 relative로 만들어 의사 요소의 기준을 각 버튼으로 고정한다. 이 변경은 새 dialog뿐 아니라 게시판에서 컨텍스트 없이 표시하는 버튼에도 적용된다.
- A2/A4 자동 참조는 실행 AA 입력과 실행에 선택된 TDB의 현재 원문을 사용한다. 기존 PyCalphad 런타임에 Scheil을 함께 실행한다. 수렴한 Scheil 예상 상과 모호하지 않은 생성 순서만 목표로 사용하며 미수렴·동시 출현을 성공/엄격한 순서로 바꾸지 않는다. [전체 계약](../api/quality-thermodynamics.md).

## 과학 계산과 검증 경계

로컬 격리 환경의 실제 PyCalphad 0.11.2/Scheil 0.2.0으로 bundled Al2022 TDB와 Al–7 wt%Si를 계산했다. 평형 scan에서는 LIQUID:L, DIAMOND_A4, FCC_A1을 계산했다. Scheil 라이브러리의 종료 기준은 미수렴이므로 A2/A4 자동 목표를 빈 값으로 보류한다. 마지막 구성된 고상분율을 수렴 판정으로 오인하지 않는다. 초기 온도는 유효 scan 상한 2898.15 K, 초기 step 5 K(적응형), 액상 정지 기준 0.0001이다. 원문 SHA-256과 CLI의 온전한 JSON 전송도 확인한다. 이는 연구 계산 smoke test이며 운영 PFM의 수치적·물리적 성공 검증이 아니다.

Scheil 0.1.6은 현재 PyCalphad의 제거된 callables API와 호환되지 않았다. 0.3.0의 models/Workspace 경계는 기존 온도 제한 모델을 전달하는 경계와 달랐다. 고정한 0.2.0은 실제 model 주입 계약으로 검증했다. 라이브러리가 verbose=false에도 출력하는 debug 행은 child 계산 안에서 버려 JSON transport를 보존한다. 라이브러리와 solver source는 수정하지 않는다.

저장·게시·복원·auth epoch·CAS·이력·수동/자동 목표·동시 출현·미수렴·원문 지문을 unit/contract 검사로 검증한다. Chromium은 실제 컴포넌트/API adapter와 격리 HTTP fixture를 사용하며 참조 응답은 위 실제 계산의 JSON이다. 운영 서버에 작업·게시글·평가 생성이나 계산 제출을 보내지 않는다. fixture의 판정 보고서는 UI 동작 검증용이며 과학적 측정값으로 취급하지 않는다.

전체 FE 테스트·TypeScript·변경 파일 lint·원칙 검토·버전 및 브랜치 검사 결과를 아래에 기록한다. 구현 완료 당시에는 커밋·푸시·병합·배포·서비스 재시작을 수행하지 않았다. 이후 사용자가 FE/API의 dev → main 순차 병합과 Lab 변경 시 main 승격·재시작을 명시적으로 승인했다. 이번 변경은 FE에만 있으므로 FE dev 배포 확인 후 실제 dev 브랜치를 main으로 승격한다. API dev/main은 기존 9.3.0으로 파일이 동일하며 이번 API/Lab 변경은 없다.


## 최종 검증

- FE 전체 회귀 실행: 165개 파일, 1,453개 검사 중 1,438개 통과. 나머지 15개는 격리 환경의 localhost listen/child process 권한 제한으로 실패했다. 실행 권한을 조정한 재검사에서 VisualizationChunkProxy·VisualizationGzip 15개와 StreamingDownload 11개가 모두 통과했다. 단일 실행의 전체 성공으로 기록하지 않는다.
- 이후 추가한 게시글 링크 복원 회귀를 포함한 최종 집중 검사: WorkspaceSaveFlow·QualityThermodynamics·WorkspaceRestoration·ViewerSnapshots 4개 파일, 53개 통과. `vitest run … --reporter=dot`로 확인했다.
- `tsc --noEmit --incremental false` 및 변경된 TypeScript source/test 22개 파일 ESLint 통과.
- `PYTHONPATH=phase-calculator /tmp/pfm-workspace-quality-science/bin/python -m pytest -q tests/test_quality_reference.py tests/test_common_principles_history_import.py tests/test_common_principles_governance.py`: 40개 통과. 이 중 과학 입력·응고 경로 요약 검사는 10개다. branch-flow 회귀 9개와 dev 대상 브랜치 검사, 1.17.0 버전 검사도 통과했다.
- 실제 PyCalphad/Scheil CLI: Python 3.13.11 격리 환경에서 11.204초, 온전한 JSON, 입력·TDB 지문 일치. [실행 환경과 판정](reviews/workspace-quality-20261219/scientific-cli.json), [원본 참조 응답](reviews/workspace-quality-20261219/thermodynamic-reference.json).
- Chromium 320·390·1440px에서 작업 저장 → 게시판 링크 생성 → 목록에서 정확한 결과 복원 → 다른 세션 선택 → 새 품질 평가 흐름 통과. 평가창을 열기만 할 때는 계산하지 않고 저장 클릭당 참조 계산·평가 POST 각각 한 번을 확인했다. 수평 넘침·브라우저 JS 오류 없음. [검증 결과](reviews/workspace-quality-20261219/results.json), [320px](reviews/workspace-quality-20261219/320.png), [390px](reviews/workspace-quality-20261219/390.png), [1440px](reviews/workspace-quality-20261219/1440.png).
- 검증용 node_modules 링크와 과학 계산 의존성은 저장소 변경으로 포함하지 않는다. 기존 작업 폴더를 보존하고 별도 FE worktree의 변경만 준비했다. API worktree는 변경 없음. 운영 반영·배포 후 검증 및 production build는 아직 수행하지 않았다.
