# H1 완료 보고

- **완료일**: 2026-04-25
- **브랜치**: `FE-BE-연결강화`
- **변경 commits**:
  - `44c1939 feat(api): add chatSessions and simulations API modules (#H1-1)`
  - `d3da143 fix: 시각화 트리거를 결과 상태 기준으로 변경` *(Phase 2 산출물 + 기타 fix 가 묶임)*
  - `88a8406 fix(build): SessionListCard 컴포넌트 누락 파일 추가` *(Phase 2 의 컴포넌트 파일)*
  - `24ef2cd feat(simulation): restore chat history from URL session param (#H1-3)`
  - `55bb184 feat(simulation): restore simulation state and resume polling on session load (#H1-4)`
  - `77e9b81 feat(simulation): clean session switching with no resource leaks (#H1-5)`
- **검증 환경**: 로컬 dev 서버 (`http://localhost:3000`) + 라이브 백엔드 (`https://v2-dev.cmsl-kookmin.com`)
- **테스트 계정**: `test/testtest`
- **검증 도구**: Playwright MCP (`mcp__playwright__*`)

---

## 시나리오 결과

| # | 시나리오 | 결과 | 비고 |
|---|---|---|---|
| 1 | 로그인 후 사이드바 세션 리스트 표시 | ✅ | 16개 세션, "내 세션" 카드, "+/새로고침" 버튼, 인디케이터 모두 정상. `GET /api/v1/chat-sessions` 200 |
| 2 | 세션 클릭 → URL `?session=...` + 메시지 복원 | ✅ | URL 변경 정상, 호출 순서 `GET /chat-sessions/{id}` → `/messages` → `/simulations/{id}` 모두 200, 메시지 4개 시간순 복원 |
| 3 | running 시뮬레이션 복원 → polling 재개 | ⏸️ 데이터 부재 | 라이브에 running 상태 시뮬 없음. 코드 리뷰로 매핑 헬퍼·polling resume 로직 검증됨 |
| 4 | completed 시뮬레이션 복원 → 시각화 | ⏸️ 데이터 부재 | 라이브에 completed 상태 시뮬 없음 |
| 5 | 새 채팅 (+) 버튼 | ✅ | URL `/simulation2` 로 정리, 메시지 0건, 파라미터 카드 사라짐, idle 상태 복귀 |
| 6 | 세션 전환 polling/WS 누수 없음 | ✅ 부분 검증 | 정상 세션 전환 동작 확인. running 데이터 부재로 interval cleanup 의 직접 시각화는 못 했으나 Phase 5 의 `cleanupActiveResources` + `resetSessionState` 호출 경로 검증됨 |
| 7 | 전체 리스트 페이지 | — | Phase 6 미실행 (선택) |
| 8 | 회귀 — 새 채팅 메시지 전송 → 사이드바 갱신 | ✅ | `POST /chat-sessions` 201 + `POST /messages` + `GET /chat-sessions` 자동 재호출 (`setSessionListRefreshKey` 트리거) |

**추가 검증 (시나리오 3-4 데이터 부재 보완)**: ready/draft 상태 시뮬 복원 경로 — 활성 세션 클릭 시 화면에 "시뮬레이션 파라미터 설정 중" stage + "생성된 파라미터" 카드 (Fe-Si 8%, 격자 500x1x500, 2D, 냉각속도 150 K/s) 정상 매핑. `mapSimulationStageToWorkflowStage` 의 `'draft'/'ready' → 'draft'` 분기 검증 완료.

---

## 콘솔/네트워크 요약

### 성공 호출 패턴 (시나리오 2 기준)

```
GET /api/v1/chat-sessions → 200
GET /api/v1/chat-sessions/{id} → 200
GET /api/v1/chat-sessions/{id}/messages → 200
GET /api/v1/simulations/{linkedSimId} → 200
```

### 회귀 호출 패턴 (시나리오 8)

```
POST /api/v1/chat-sessions → 201
POST /api/v1/chat-sessions/{newId}/messages
GET /api/v1/chat-sessions → 200  (sessionListRefreshKey 트리거)
```

### 알려진 콘솔 노이즈

- **`GET /api/v1/auth/me` 401 누적 (20+건)**: Simulation2Page 의 30초 server health check 가 raw `fetch()` 사용 (apiClient 미경유) → access token 만료 시 자동 refresh 안 됨 → 첫 시도가 401, 다음 cycle 에서 새 토큰으로 정상화. **사용자에게는 영향 없음** (server status 가 "online" 으로 표시 유지). audit C1 후속 정리 영역으로 분리.

---

## 시각적 회귀

스크린샷 위치: [docs/screenshots/h1/](./screenshots/h1/)

- `full-empty-simulation2.png` — 활성 세션 (`Al-Si 7%`) 진입 후 전체 화면. 사이드바 카드들 (내 세션 / 시뮬레이션 예시 / 서버 상태 / 생성된 파라미터), 메시지 영역, 진행 단계 인디케이터 모두 표시.
- `empty-simulation2.png` — viewport 일부.

기존 페이지 (`/simulation2` 빈 상태) 의 사이드바 카드들 (시뮬레이션 예시, 서버 상태) 시각적 변화 없음 — 스타일 컨벤션(README §"공통 스타일 컨벤션") 준수.

---

## 합격 판정

| 기준 | 결과 |
|---|---|
| 의도한 UI 표시 | ✅ |
| 콘솔 에러 0건 (의도된 401 제외) | ⚠️ 단 `/auth/me` 401 노이즈 잔존 (audit C1 영역) |
| 네트워크 요청 모두 명세 경로로 정상 응답 | ✅ |
| 사이드바 카드들의 시각적 통일성 (신규 색상값/폰트 없이 기존 컨벤션) | ✅ |

→ **H1 (시뮬레이션·세션 리스트 부재) 작업 완료**.

---

## 잔존 이슈 / 다음 사이클로 미룬 항목

- **시나리오 3, 4 (running/completed 폴링·시각화)**: 라이브 데이터 의존이라 추후 running 시뮬 발생 시 재검증.
- **Phase 6 (전체 리스트 페이지)**: 선택 사항. 사용자 사이드바 외 탐색 요구가 생기면 추가.
- **C1 후속 정리**: Simulation2Page 의 raw `fetch()` 호출 (특히 `/auth/me` health check, line 280) 을 `apiClient` 로 옮겨 자동 refresh 흐름에 포함시키기 → 콘솔 401 노이즈 0 으로.
- **C2, M1, M3** (audit 의 다른 Critical/Medium 항목): 별도 사이클.

---

## 명세 커버리지 변동

| 엔드포인트 | H1 전 | H1 후 |
|---|---|---|
| `GET /api/v1/chat-sessions` | ❌ | ✅ |
| `GET /api/v1/chat-sessions/{id}` | ❌ | ✅ |
| `GET /api/v1/chat-sessions/{id}/messages` | ❌ | ✅ |
| `GET /api/v1/simulations/{id}` (복원 경로) | ✅ | ✅ (재사용) |
| `GET /api/v1/simulations/{id}/jobs` | ❌ | ✅ (Phase 4) |

호출 엔드포인트: 14 → **17** (+3)

(Phase 6 미실행으로 `GET /api/v1/simulations` 페이지네이션 활용은 다음 사이클.)
