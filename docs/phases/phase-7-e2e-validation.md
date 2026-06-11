# Phase 7 — E2E 검증 (Playwright MCP)

## 목적

Phase 1-5 (또는 Phase 6 포함) 의 변경사항을 [CLAUDE.md §"웹 변경사항 테스트 워크플로우"](../../CLAUDE.md) 에 따라 Playwright MCP 으로 실제 브라우저 환경에서 검증한다.

## 트리거 조건 충족 여부

H1 작업은 다음 조건을 모두 만족하므로 Playwright 검증 **필수**:

- ✅ UI 컴포넌트 추가 (`SessionListCard`, 선택적으로 두 리스트 페이지)
- ✅ API 연동 (`/chat-sessions`, `/simulations` 그룹 신규 호출)
- ✅ 페이지 라우팅 변경 (`?session=...` 쿼리, 선택적으로 `/sessions`, `/simulations` 라우트)

## 사전 준비

1. Phase 1-5 (또는 1-6) 모든 변경 commit + push 완료
2. **검증 대상 URL 결정**:
   - **중간 Phase (1~5/6) 검증**: 로컬 `npm run dev` (`http://localhost:3000/simulation2`) 만 사용. 각 Phase 완료 시점마다 push 하지 않음
   - **최종 Phase 7 검증**: dev 브랜치 머지 후 자동 배포되는 `https://cmsl-git-pfmfe-cmsls-projects.vercel.app` 사용 (또는 `dev` 브랜치에 직접 push 했다면 해당 URL)
   - PR 베이스라면 GitHub PR 의 Vercel 봇이 댓글로 부착하는 preview URL 확인
3. 테스트 계정: `test/testtest`
4. (선택) 사전에 최소 2개 이상의 채팅 세션이 계정에 존재해야 리스트 검증 가능. 라이브 검증서 4개 세션 확인된 상태이므로 추가 생성 불필요.

> **왜 중간 Phase 는 로컬만**: 각 Phase 별로 push → Vercel 배포 → 검증 사이클은 시간 낭비. 또한 Phase 2/3 끝 시점은 빈 핸들러라 push 자체가 사용자에게 노출되면 안 됨. 시리즈 PR 머지 한 번으로 묶고 Phase 7 만 preview/배포 검증.

## 테스트 시나리오

각 시나리오는 Playwright MCP 도구로 실행한다. 도구 매핑:

| 작업 | MCP 도구 |
|---|---|
| 페이지 이동 | `browser_navigate(url)` |
| 렌더링 확인 | `browser_snapshot()` |
| 콘솔 에러 | `browser_console_messages()` |
| 네트워크 요청 | `browser_network_requests()` |
| 클릭/입력 | `browser_click()`, `browser_fill_form()` |
| 시각적 캡처 | `browser_take_screenshot()` |

### 시나리오 1: 로그인 후 사이드바 세션 리스트 표시

1. `browser_navigate('https://cmsl-git-pfmfe-cmsls-projects.vercel.app/pfm_chat/login')`
2. `browser_fill_form([{ field: 'userId', value: 'test' }, { field: 'password', value: 'testtest' }])`
3. 로그인 버튼 클릭
4. `browser_navigate(.../simulation2)` (자동 리디렉트 후 도달)
5. `browser_snapshot()` — 사이드바에 "내 세션" 카드 표시 확인
6. `browser_network_requests()` — `GET /api/v1/chat-sessions` 200 응답 확인
7. `browser_console_messages()` — 에러 없음 확인

**합격 기준**: 사이드바 최상단에 "내 세션" 카드 + 최소 1개 항목 표시.

### 시나리오 2: 세션 클릭 → 메시지 복원

1. 시나리오 1 의 상태에서 사이드바 세션 항목 클릭
2. `browser_snapshot()` — URL 이 `?session=...` 로 바뀜 + 메인에 과거 메시지 렌더 확인
3. `browser_network_requests()` 호출 순서 확인:
   - `GET /api/v1/chat-sessions/{id}`
   - `GET /api/v1/chat-sessions/{id}/messages`
   - (linkedSimulationId 있으면) `GET /api/v1/simulations/{id}`
4. `browser_take_screenshot()` 으로 시각 비교

**합격 기준**: 메시지가 시간순으로 표시되고, 활성 세션이 사이드바에서 강조됨.

### 시나리오 3: running 시뮬레이션 복원 → polling 재개

전제: 라이브 환경에서 `running` 또는 `queued` 상태의 시뮬레이션이 한 개 이상 있어야 한다. 라이브 검증 시점에는 2개 (`b48438e8...`, `a20a0e48...`) 가 있었음.

1. `running` 세션 클릭
2. 5-10초 대기 (polling 주기 3초)
3. `browser_network_requests()` — `GET /api/v1/jobs/{id}` 가 반복 호출되는지 확인
4. `browser_snapshot()` — Progress 바, currentStep 표시 갱신 확인

**합격 기준**: polling 이 자동 재개되고 진행률 UI 가 갱신됨.

### 시나리오 4: completed 시뮬레이션 복원 → 명시적 시각화

전제: `completed` 상태 시뮬레이션 존재. 없으면 시나리오 스킵.

1. `completed` 세션 클릭
2. `browser_network_requests()` — `GET /api/v1/simulations/{id}/results` 호출 확인
3. `browser_snapshot()` — `시각화 열기` 버튼 활성화 확인
4. 사용자가 `시각화 열기` 클릭
5. `browser_network_requests()` — `GET /api/v1/results/{id}` 후 `POST /api/v1/results/{id}/visualizations` 호출 확인

**합격 기준**: 복원만으로는 새 visualization 이 생성되지 않고, 명시 클릭 후 시각화 iframe 이 로드됨.

### 시나리오 5: 새 채팅 버튼

1. 임의 세션 활성 상태에서 사이드바 "+" 버튼 클릭
2. URL 이 `/simulation2` (쿼리 없음) 으로 변경 확인
3. `browser_snapshot()` — 메시지 영역이 비어 있고 워크플로우 카드들이 초기 상태
4. 입력창에 텍스트 입력 + 전송 → 새 세션 생성 + 사이드바에 즉시 반영

**합격 기준**: cleanup 정상 + 새 세션이 사이드바에 추가됨.

> **race condition 주의 (사이드바 갱신)**: `POST /chat-sessions` 200 응답 후 `setSessionListRefreshKey(k=>k+1)` → SessionListCard 가 즉시 `GET /chat-sessions` 재호출. 드물게 서버 read replica 지연으로 새 항목이 빠진 응답이 올 수 있다.
>
> 검증 절차:
>
> - 한 번 fail 하면 새로고침(F5) 또는 사이드바 헤더의 새로고침 버튼 클릭 후 재확인
> - 그래도 missing 이면 단순 race 가 아니라 POST/GET 응답 순서 또는 권한 이슈 의심 → `browser_network_requests()` 로 두 호출의 응답 본문 직접 확인
> - 명세상 같은 SQLAlchemy session 안 commit + read 라 정상 환경에서는 발생 안 해야 함. 발생 시 백엔드 이슈로 분리해 보고

### 시나리오 6: 세션 전환 시 polling/WS 누수 없음

1. 세션 A (running) 진입 → polling 시작 확인
2. 세션 B 클릭 → 세션 A polling 중단 확인 (`browser_network_requests()` 에 더 이상 jobs/{A의 id} 호출 없음)
3. 세션 B (completed → 시각화 활성) → WS 연결 확인
4. 세션 C 클릭 → WS close 확인 (DevTools Network → WS 탭)

**합격 기준**: 자원 누수 없이 깔끔하게 전환.

### 시나리오 7: (Phase 6 포함 시) 전체 리스트 페이지

1. `browser_navigate(/simulation2/sessions)` → 전체 세션 표시
2. 카드 클릭 → `/simulation2?session=...` 으로 이동 + 메시지 복원
3. `browser_navigate(/simulation2/simulations?status=running)` → 필터 적용된 리스트
4. 페이지네이션 버튼 클릭 → URL `page` 갱신
5. 사이드바 SessionListCard 의 "더 보기" 링크 → `/sessions` 이동

**합격 기준**: 두 페이지 모두 정상 렌더 + 라우팅 동작.

### 시나리오 8: 회귀 — 기존 채팅 흐름 보존

1. 새 채팅 시작 (기존 흐름)
2. 메시지 입력 → AI 응답 → 시뮬 자동 생성 → 잡 제출 → polling → 시각화
3. 사이드바에 새 세션 추가 확인
4. 새로고침 → 자동으로 빈 상태 (URL 에 `?session=` 없음)
5. 사이드바에서 방금 만든 세션 클릭 → 복원

**합격 기준**: H1 변경이 기존 워크플로우를 깨지 않음.

## 콘솔/네트워크 종합 점검

각 시나리오 종료 후:

```
browser_console_messages() → ERROR 레벨 0건
browser_network_requests() → 4xx/5xx 응답 0건 (의도된 401/403 제외)
```

## 시각적 회귀

`browser_take_screenshot()` 로 다음 화면 캡처:

1. 빈 상태 `/simulation2` (사이드바 + 빈 채팅)
2. 세션 활성 상태 (사이드바 강조 + 메시지)
3. running 시뮬레이션 진행 중
4. 시각화 활성 상태
5. (Phase 6) `/simulation2/sessions`, `/simulation2/simulations`

스크린샷을 [docs/screenshots/h1/](../screenshots/h1/) 에 저장 (폴더 신규).

기존 페이지 (`/simulation2` 빈 상태) 의 사이드바 카드 추가 외 변경이 없는지 시각 비교 → 통일성 회귀 검증.

## 합격 판정

모든 시나리오에서:
- ✅ 의도한 UI 가 표시됨
- ✅ 콘솔 에러 0건
- ✅ 네트워크 요청 모두 명세 경로로 정상 응답
- ✅ 사이드바 카드들의 시각적 통일성 유지 (신규 색상값/폰트 없이 기존 컨벤션만 사용)

위 4건 충족 시 H1 작업 완료.

## 보고

검증 결과를 다음 형식으로 [docs/api-audit-2026-04-25.md](../api-audit-2026-04-25.md) 에 후속 노트로 추가하거나, 별도 `docs/h1-completion-2026-MM-DD.md` 로 작성:

```markdown
# H1 완료 보고

- 완료일: YYYY-MM-DD
- 변경 commit: <commit list>
- Vercel preview URL: ...

## 시나리오 결과
| # | 시나리오 | 결과 | 비고 |
|---|---|---|---|
| 1 | 사이드바 표시 | ✅ | |
...

## 시각적 회귀
- 스크린샷: docs/screenshots/h1/

## 잔존 이슈 / 다음 사이클로 미룬 항목
- C1, C2 (auth refresh + logout) — 사용자 결정
- M1 (시각화 명시 종료) — 별도 사이클
- M3 (잡 WS) — polling 유지 결정

## 명세 커버리지 변동
- 호출 엔드포인트: 14 → 18 (+4: GET /chat-sessions, GET /chat-sessions/{id}, GET /chat-sessions/{id}/messages, GET /simulations)
- (Phase 6 포함 시 동일, 페이지네이션 활용 추가)
```

## 완료 조건

- [ ] 시나리오 1-6 (Phase 5 까지) 또는 1-8 (Phase 6 포함) 전부 통과
- [ ] 콘솔/네트워크 에러 0건
- [ ] 스크린샷 저장
- [ ] 완료 보고 작성
- [ ] H1 PR (또는 시리즈 PR) 머지 가능 상태
