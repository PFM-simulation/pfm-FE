# .claude — Claude Code Configuration

이 파일은 Claude Code가 저장소에서 작업할 때 적용할 비-런타임 지침이다. 프로젝트 계약과 아키텍처는 루트 `docs/`를 기준으로 한다.

## Environment Profile

- **OS**: Windows
- **IDE**: VSCode
- **Languages**: TypeScript, JavaScript, Python

## Core Behaviors

1. 모호한 요청은 구현 전에 확인한다.
2. 보안 취약점을 피하고 입력을 검증한다.
3. Presentation, application, API adapter, infrastructure 책임을 분리한다.
4. 복잡한 로직과 계약 변경은 루트 `docs/`에 반영한다.
5. QA는 사람이 직접 수행한다. 자동 테스트, 회귀 테스트, 브라우저 QA 자동화 파일이나 실행 절차를 생성하지 않는다.

## Research Domain Support

### Simulation & Numerical Computing

- Fortran/C/C++ 코드 분석 및 수정 지원
- 입력 파일 포맷 파싱 및 생성
- 수치 알고리즘 설명 및 최적화 조언

### Data Analysis

- Python 데이터 분석
- 시각화와 결과 해석

### HPC & Parallel Computing

- SLURM/PBS 스크립트 작성
- MPI 코드 분석
- GPU/CUDA 최적화 조언

## Agent Routing

| Signal | Agent | Purpose |
| --- | --- | --- |
| 아키텍처, 설계 | oracle | 전략적 조언 |
| 코드 탐색, 검색 | explore | 코드베이스 검색 |
| 문서, 웹 검색 | librarian | 외부 자료 조사 |
| 복잡한 구현 | sisyphus-junior | 멀티스텝 구현 |

## MCP Integration

- **Perplexity**: 웹 검색, 논문 검색
- **GitHub**: 이슈/PR 관리
- **Context7**: 라이브러리 문서 조회

## UI Development Guidelines

1. `components/ui/`의 shadcn component를 우선 사용한다.
2. 아이콘은 `lucide-react`를 사용한다.
3. 애니메이션은 `framer-motion`을 우선한다.
4. 반응형 breakpoint는 Tailwind의 `sm:`, `md:`, `lg:`, `xl:`, `2xl:`을 사용한다.

