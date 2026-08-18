# Deployment

## 개요

서버 보안 정책상 GitHub Actions를 사용할 수 없는 운영 환경에서는 `deploy-poller.sh`를 사용해 `origin/main` 변경을 주기적으로 감지한다.
새 커밋이 감지되면 기존 `deploy.sh`를 실행해 저장소를 대상 브랜치로 강제 동기화하고 Docker Compose 스택을 재빌드한다.

## 파일 책임

- `deploy-poller.sh`: 원격 브랜치 SHA 변경 감지, 중복 실행 방지 lock, 마지막 배포 SHA 기록, `deploy.sh` 호출을 담당한다.
- `deploy.sh`: 실제 배포 작업을 담당한다. `git fetch`, `git reset --hard origin/${TARGET_BRANCH}`, `git clean -fd`, `docker compose down`, `docker compose --env-file .env.docker up -d --build`, 컨테이너 상태 확인을 수행한다.
- `.env.docker`: 운영 컨테이너 환경 변수 파일이다.
- `docs/architecture/configuration.md`: 애플리케이션 런타임 설정의 코드 기본값과 Docker Compose 전달 여부를 정리한다.
- `.git/pfm-deploy/{branch}.last-deployed.sha`: 마지막으로 성공 배포된 SHA 상태 파일이다.
- `.git/pfm-deploy/{branch}.poller.lock`: 같은 저장소에서 풀링 배포 프로세스가 중복 실행되지 않도록 사용하는 lock 파일이다.

## 기본 환경 변수

| 변수 | 기본값 | 설명 |
| --- | --- | --- |
| `REPO_DIR` | `/home/service/Desktop/pfm-api-server/pfm-api-server` | 배포 대상 저장소 절대 경로 |
| `TARGET_BRANCH` | `main` | 감시하고 배포할 원격 브랜치 |
| `POLL_INTERVAL_SECONDS` | `60` | 원격 브랜치 확인 주기 |
| `DEPLOY_SCRIPT` | `${REPO_DIR}/deploy.sh` | 변경 감지 시 실행할 배포 스크립트 |
| `POLL_STATE_DIR` | `${git_dir}/pfm-deploy` | 상태 파일과 lock 파일 디렉토리 |
| `LAST_DEPLOYED_SHA_FILE` | `${POLL_STATE_DIR}/${TARGET_BRANCH}.last-deployed.sha` | 성공 배포 SHA 기록 파일 |
| `POLL_LOCK_FILE` | `${POLL_STATE_DIR}/${TARGET_BRANCH}.poller.lock` | 중복 실행 방지 lock 파일 |
| `LOG_NO_CHANGE` | `false` | 변경 없음 로그 출력 여부 |
| `ENV_FILE` | `${REPO_DIR}/.env.docker` | `deploy.sh`가 사용할 Docker Compose env 파일 |

## 동작 흐름

1. `deploy-poller.sh`가 `git`, `flock`, 저장소 경로, 배포 스크립트 경로, polling interval 값을 검증한다.
2. 저장소의 `.git/pfm-deploy` 아래에 상태 디렉토리를 만들고 lock 파일을 잡는다.
3. `git fetch --quiet origin ${TARGET_BRANCH}`로 원격 브랜치 정보를 갱신한다.
4. 원격 SHA와 마지막 성공 배포 SHA를 비교한다.
5. SHA가 같으면 다음 polling 주기까지 대기한다.
6. SHA가 다르면 `REPO_DIR`, `TARGET_BRANCH`를 전달해 `deploy.sh`를 실행한다.
7. `deploy.sh`가 성공하면 현재 `HEAD` SHA를 마지막 성공 배포 SHA 파일에 기록한다.
8. `deploy.sh`가 실패하면 SHA 파일을 갱신하지 않고 다음 polling 주기에 같은 원격 SHA를 다시 배포한다.

## tmux 실행 방법

운영 서버에서 다음 순서로 실행한다.

```bash
cd /home/service/Desktop/pfm-api-server/pfm-api-server
chmod +x deploy.sh deploy-poller.sh
cp .env.docker.example .env.docker
```

`.env.docker` 값을 운영 환경에 맞게 수정한 뒤 tmux 세션을 시작한다.

```bash
tmux new -s pfm-api-deploy-poller
```

tmux 세션 안에서 풀러를 실행한다.

```bash
REPO_DIR=/home/service/Desktop/pfm-api-server/pfm-api-server \
TARGET_BRANCH=main \
POLL_INTERVAL_SECONDS=60 \
./deploy-poller.sh
```

세션을 계속 실행한 채 빠져나올 때는 `Ctrl+b`를 누른 뒤 `d`를 누른다.

## tmux 운영 명령

실행 중인 세션 목록을 확인한다.

```bash
tmux ls
```

풀러 로그를 다시 확인한다.

```bash
tmux attach -t pfm-api-deploy-poller
```

풀러를 중지한다.

```bash
tmux kill-session -t pfm-api-deploy-poller
```

한 번만 수동 배포하려면 풀러 대신 기존 배포 스크립트를 직접 실행한다.

```bash
REPO_DIR=/home/service/Desktop/pfm-api-server/pfm-api-server \
TARGET_BRANCH=main \
./deploy.sh
```

## 운영 주의사항

- `deploy.sh`는 `git reset --hard`와 `git clean -fd`를 수행하므로 운영 서버 저장소에 직접 수정한 미커밋 파일을 두면 삭제된다.
- `.env.docker`는 `git clean -fd` 대상이 되지 않도록 저장소에서 추적하지 않는 운영 전용 파일로 유지한다.
- `docker compose --env-file .env.docker up -d` 는 `.env.docker` 전체를 컨테이너에 자동 주입하지 않는다. API 컨테이너에는 `docker-compose.yml`의 `api.environment`에 명시된 항목만 전달된다. 현재 미전달 변수와 `DEV=false`에서 필수인 JWT secret 제약은 [Runtime Configuration](./configuration.md#현재-docker-compose-전달-경계)을 확인한다.
- 같은 브랜치에 대한 `deploy-poller.sh` 중복 실행은 `flock`으로 차단된다.
- 배포 실패 시 마지막 성공 SHA가 갱신되지 않으므로 다음 polling 주기에 자동 재시도된다.
- polling 프로세스 로그는 tmux 화면에 남으며, 장기 보관이 필요하면 서버의 별도 로그 수집 또는 shell redirection 정책을 사용한다.
