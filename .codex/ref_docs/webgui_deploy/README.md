# Phase-Field GUI — 웹 배포 버전 (다중 사용자, 화이트리스트 + 2FA)

`../webgui/`를 복사해서 로그인 뒤에 두고 공개 서버에 올릴 수 있도록 손본 버전입니다.
`../webgui/`는 전혀 건드리지 않았고 지금까지처럼 로컬 단일 사용자 툴(`./start.sh`)로
그대로 동작합니다 — 이 디렉터리는 별개의 독립된 배포본입니다.

화이트리스트에 등록된 사용자는 각자 자기만의 서버 측 세션(로드한 TDB, 원격 SSH
연결, 업로드 파일)을 가집니다 — `app.py`의 `SESSIONS` 딕셔너리 참고 — 그래서
여러 명이 동시에 로그인해서 서로 독립적으로 작업할 수 있습니다.

실행 방법은 두 가지입니다: **Docker** (추천 — 테스트용 맥이든 DGX Spark든
Docker가 도는 곳이면 어디서나 같은 스택으로 동작하고, TLS까지 Caddy가 자동으로
처리) 또는 **일반 venv** (Docker를 안 쓰고 싶다면, nginx+certbot을 직접 설정).
맨 아래 설명하는 "프로세스 1개" 제약은 두 방식 모두 동일하게 적용됩니다.

## 방법 A: Docker + Caddy (추천, 이식성 좋음)

이 스택은 앱 컨테이너(`app`)와 리버스 프록시 겸 TLS 처리 컨테이너(`caddy`) 두
개로 구성됩니다. Caddy는 도메인만 설정해주면 Let's Encrypt 인증서 발급/갱신을
전부 알아서 처리하므로, 별도의 certbot 단계가 없습니다.

**사전 준비**: Docker Engine + Compose plugin이 설치되어 있어야 하고,
지금 로그인한 계정이 `docker` 그룹에 속해 있어야 합니다 (`groups`로 확인;
없다면 `sudo usermod -aG docker $USER` 실행). 그룹에 없는 채로
`docker`/`docker compose`(따라서 `./setup.sh`도)를 실행하면 "permission
denied while trying to connect to the Docker daemon socket" 오류가 납니다.

**중요**: `usermod -aG docker`는 그룹 목록만 바꿀 뿐, *지금 이미 열려 있는
터미널/SSH 세션*에는 곧바로 적용되지 않습니다 — 그 세션은 로그인할 때 읽은
예전 그룹 목록을 그대로 들고 있기 때문입니다. `usermod`를 실행한 바로 그
터미널에서 이어서 `./setup.sh`를 돌리면 위 권한 오류가 그대로 재현됩니다.
아래 둘 중 하나로 새 세션을 만들어야 합니다:

```bash
newgrp docker        # 지금 터미널에서 그룹이 적용된 새 셸 시작 (같은 창에서 계속 작업)
# 또는: 터미널/SSH 세션을 완전히 닫았다가 다시 로그인
```

**빠른 시작**: 아래 1~3단계(사용자 파일 준비, 도메인 설정, 실행)를 대신
해주는 `./setup.sh`가 있습니다:

```bash
./setup.sh
```

실행하면 순서대로 물어봅니다 —
1. 도메인 (비워두면 LAN 평문 HTTP 테스트, 나중에 채워도 됨)
2. 컨테이너가 뜬 뒤, `users.json`이 비어 있으면 첫 관리자 계정의 사용자명
   (`--admin`으로 생성되어 이후 웹 `/admin` 패널에서 다른 사용자를 추가할 수
   있음; 비워두면 건너뛰고, 나중에 아래 "1. 화이트리스트 사용자와 비밀값
   준비"의 `manage_users.py` 명령을 직접 실행하면 됨 — 비밀번호와 TOTP
   비밀키를 다루는 단계라 스크립트/로그에 남기지 않고 직접 터미널에서
   입력하는 걸 권장)

`users.json`/`pfm-webgui.env`/`.env`가 이미 있으면 건드리지 않으므로 재실행해도
안전합니다. 각 단계에서 무엇을, 왜 하는지 알고 싶다면 아래 수동 설명을 계속
읽으세요.

### 0. (arm64 호스트만) 최초 1회 QEMU 설정

DGX Spark나 Apple Silicon처럼 호스트 자체가 arm64인 경우, `docker-compose.yml`이
`platform: linux/amd64`로 고정되어 있어서 (conda-forge에 linux-aarch64용
pycalphad 빌드가 없기 때문) amd64 이미지를 QEMU로 에뮬레이션해서 빌드/실행합니다.
리눅스에서는 이 에뮬레이션이 기본으로 켜져 있지 않으므로, 처음 한 번만 아래
명령으로 binfmt 핸들러를 등록해야 합니다 (재부팅해도 유지됩니다; Docker Desktop
을 쓰는 macOS는 이미 내장되어 있어 이 단계가 필요 없습니다):

```bash
docker run --privileged --rm tonistiigi/binfmt --install all
```

### 1. 화이트리스트 사용자와 비밀값 준비

컨테이너가 bind-mount 할 수 있으려면 `users.json`과 시크릿 키가 실제 파일/값으로
먼저 존재해야 합니다:

```bash
touch users.json && echo '{}' > users.json
mkdir -p _uploads
cp deploy/pfm-webgui.env.example pfm-webgui.env
python3 -c "import secrets; print(secrets.token_hex(32))"   # 출력값을 pfm-webgui.env에 붙여넣기
```

이제 각 사용자를 직접 추가합니다 (자체 가입 기능 없음). `manage_users.py`를
*컨테이너 안에서* 일회성으로 실행하면, 실제 구동 중인 앱과 완전히 동일한
Python/pyotp/werkzeug를 사용하고 bind-mount된 `users.json`에 바로 씁니다:

```bash
HOST_UID=$(id -u) HOST_GID=$(id -g) docker compose run --rm app python manage_users.py add alice --admin
```

(맨 처음 추가하는 사용자에는 `--admin`을 붙이세요 — 그래야 이후 웹 `/admin`
패널에서 나머지 사용자를 추가/제거할 수 있는 계정이 최소 하나 생깁니다.
그 다음부터 추가하는 일반 사용자는 `--admin` 없이 추가하면 됩니다.)

(`HOST_UID`/`HOST_GID`를 넘기는 이유: 컨테이너 기본 사용자와 호스트에서 만든
`users.json`의 소유자가 달라서 권한 오류가 나는 걸 막기 위함 —
`docker-compose.yml`에 이미 설정되어 있습니다.)

이 명령은 비밀번호를 물어보고, TOTP 시크릿을 생성하고, `otpauth://` URI,
ASCII QR 코드, 수동 입력용 시크릿 문자열을 출력합니다. 터미널 폰트에 따라
ASCII QR이 정사각형으로 안 나와서 스캔이 안 될 수 있는데, 그럴 때는:
- 그냥 출력된 시크릿 문자열을 인증 앱에 수동으로 입력하거나 ("설정 키 직접
  입력" 메뉴), 
- `_uploads/totp-qr-<username>.png`로 정사각형 PNG도 같이 저장되니 (bind
  mount라 호스트의 `webgui_deploy/_uploads/`에서 바로 열림) 그걸 스캔하면
  됩니다. **스캔 후에는 바로 지우세요** — TOTP 시크릿이 그대로 인코딩되어
  있어서 파일로 남겨두면 안 됩니다.

`users.json`은 gitignore 되어 있습니다 — 비밀번호 해시와 TOTP 시크릿이
들어있으니 절대 커밋하지 마세요. `manage_users.py remove <username>` /
`list`도 같은 방식으로 동작합니다.

### 2. 도메인 설정 (선택 — LAN 테스트라면 건너뛰어도 됨)

`docker-compose.yml`의 `caddy` 서비스는 `DOMAIN` 환경변수를 읽습니다. 아직
도메인이 없다면 그냥 두면 됩니다 (기본값 `:80`, TLS 없는 평문 HTTP). 나중에
실제 도메인이 생기면, 이 디렉터리에 `.env` 파일(compose가 자동으로 읽는
파일이고 `pfm-webgui.env`와는 별개입니다)을 만들어서 한 줄만 넣으면 됩니다:

```bash
echo "DOMAIN=your-real-domain.com" > .env
```

**`DOMAIN`을 설정 안 하고 평문 HTTP로 갈 경우, `pfm-webgui.env`에
`PFM_WEBGUI_INSECURE_COOKIES=1`의 주석을 반드시 해제하세요** (`./setup.sh`는
이걸 자동으로 해줍니다). 안 하면 세션 쿠키에 `Secure` 플래그가 그대로 남아
있어서, 브라우저가 `http://`에서는 그 쿠키를 저장하지 않습니다 — 로그인
자체는 성공(비밀번호+TOTP 통과)해도 세션이 안 남아서 로그인 화면으로 계속
되돌아가는 것처럼 보입니다. 반대로 실제 `DOMAIN`(TLS)을 쓸 때는 이 값이
꺼져 있어야 합니다.

### 3. 실행

```bash
HOST_UID=$(id -u) HOST_GID=$(id -g) docker compose up -d --build
```

애플 실리콘(테스트용 맥)과 DGX Spark(arm64) 양쪽 모두 수정 없이 동작합니다 —
`docker build`가 실행되는 머신의 아키텍처를 그대로 타겟팅하므로 크로스
컴파일이 필요 없습니다. 다만 conda-forge에 linux-aarch64용 pycalphad 빌드가
없어서, arm64 호스트에서는 `docker-compose.yml`의 `platform: linux/amd64`
설정 때문에 QEMU로 amd64를 에뮬레이션해서 빌드/실행합니다 (아래 "arm64
호스트에서 처음 한 번 QEMU 설정" 참고).

- **`DOMAIN`을 설정 안 한 경우 (같은 네트워크 테스트)**: `http://<호스트 IP>`로
  접속하면 됩니다 (포트 번호 없이 80번). Caddy가 TLS 없이 그대로 통과시킵니다.
- **`DOMAIN`을 설정한 경우 (실제 공개 배포)**: 도메인의 DNS가 이 서버의 공인
  IP를 가리키고 80/443이 인터넷에서 접근 가능해야 합니다 (공유기 포트포워딩
  등은 직접 설정해야 함 — 이 부분은 자동화할 수 없습니다). 그 상태에서
  `https://your-real-domain.com`으로 접속하면 Caddy가 첫 요청 시 인증서를
  받아오고, 이후 자동으로 갱신합니다.

인증서는 `caddy_data` 도커 볼륨에 저장되어 컨테이너를 재생성해도 유지됩니다
(이게 없으면 재시작할 때마다 Let's Encrypt에 새로 인증서를 요청하게 되어
발급 한도(rate limit)에 걸릴 수 있습니다).

## 방법 B: 일반 venv (Docker 없이)

```bash
cd /opt/pfm-webgui   # 또는 이 디렉터리를 배포할 위치
python3 -m venv venv
venv/bin/pip install -r requirements.txt

venv/bin/python manage_users.py add alice   # 위와 동일한 계정 발급, 컨테이너만 안 쓸 뿐

cp deploy/pfm-webgui.env.example pfm-webgui.env
python3 -c "import secrets; print(secrets.token_hex(32))"   # pfm-webgui.env에 붙여넣기
chmod 600 pfm-webgui.env
```

**로컬 스모크 테스트** (프로덕션용 아님 — 단일 프로세스, TLS 없음):
```bash
export PFM_WEBGUI_SECRET_KEY=... PFM_WEBGUI_INSECURE_COOKIES=1
python3 app.py   # http://127.0.0.1:5056
```

**프로덕션**, systemd + gunicorn 사용 (`deploy/*.service` 유닛은
리눅스/systemd 전용입니다 -- DGX Spark나 다른 리눅스 머신에는 문제없지만
macOS엔 systemd가 없습니다; 맥에서는 대신 Docker를 쓰거나, LAN 테스트용으로
gunicorn을 직접 실행하세요:
`gunicorn --workers 1 --worker-class gthread --threads 8 --bind 0.0.0.0:5056 wsgi:app`):

```bash
sudo useradd -r -s /usr/sbin/nologin pfm-webgui
sudo chown -R pfm-webgui:pfm-webgui /opt/pfm-webgui
sudo cp deploy/pfm-webgui.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now pfm-webgui
```

이 방법(B)에서 TLS가 필요하면 nginx + certbot을 호스트에 직접 설치해야 합니다
(Docker 방법의 Caddy와 달리 자동화되어 있지 않습니다):

```bash
# Debian/Ubuntu (예: DGX Spark):
sudo apt update && sudo apt install -y nginx certbot python3-certbot-nginx

# macOS:
brew install nginx certbot
```

```bash
sudo cp deploy/nginx.conf.example /etc/nginx/sites-available/pfm-webgui
sudo ln -s /etc/nginx/sites-available/pfm-webgui /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx   # macOS: brew services restart nginx
sudo certbot --nginx -d <your-domain>          # TLS 블록을 자동으로 채워주고 갱신도 자동 설정됨

sudo ufw allow 80,443/tcp   # (또는 사용 중인 방화벽에 맞는 명령) -- 이 두 포트 외엔 열 필요 없음
```

## gunicorn을 반드시 워커 프로세스 1개로만 띄워야 하는 이유

(`--workers 1 --worker-class gthread --threads 8`, systemd 유닛과 Dockerfile의
`CMD`에 이미 설정되어 있음): 사용자별 상태(로드된 TDB, 열려 있는 SSH 연결)가
그 프로세스 하나의 메모리 안에 존재합니다. 워커 *프로세스*를 여러 개 띄우거나,
컨테이너 레플리카를 여러 개 띄우거나, 로드밸런서 뒤에 두 대의 머신을 두고
돌리면 — 각각이 서로 다른 사본의 상태를 갖게 되고, 사용자의 요청이 이들
사이를 오가면서 세션을 무작위로 잃어버리게 됩니다. 여기서 실제로 여러
사용자를 동시에 처리하게 해주는 건 프로세스도, 레플리카도, 추가 머신도
아니라 스레드입니다. 만약 머신 한 대로 부족해진다면, `SESSIONS`를 Redis 같은
공유 저장소로 옮기고 살아있는 SSH 연결을 프로세스/호스트 간에 공유하는 방법이
필요한데 — 이건 진짜 재설계이고, 소수의 화이트리스트 사용자 규모에는 맞지
않는 과한 작업입니다. (Caddy 자체는 여러 요청을 동시에 처리할 수 있지만,
뒤에 있는 `app` 컨테이너/프로세스가 하나여야 한다는 제약은 그대로입니다.)

## 보안 관련 참고사항

- 로그인 폼은 속도 제한이 걸려 있지만(분당 IP당 5회 시도) 그래도 전체
  인터넷에서 접근 가능한 비밀번호+TOTP 조합이라는 점은 변하지 않습니다 —
  강력한 비밀번호를 쓰세요.
- `remote_session.py`(`../webgui/`와 공유, 수정 안 함)는 SSH 점프 호스트나
  타겟 HPC 머신에 연결할 때 확인되지 않은 SSH 호스트 키를 자동으로 신뢰합니다
  (`paramiko.AutoAddPolicy`). 이건 기존부터 있던 동작을 그대로 유지한 것이며,
  SSH 구간이 특별히 우려된다면 나중에 known_hosts 고정 같은 방식으로 강화하는
  걸 고려해볼 만합니다.
- 세션 쿠키는 기본적으로 `Secure`/`HttpOnly`/`SameSite=Lax`입니다 — `Secure`
  옵션 비활성화(`PFM_WEBGUI_INSECURE_COOKIES=1`, `pfm-webgui.env`에 설정)는
  `DOMAIN`을 설정하지 않은 평문 http:// 테스트에서만 쓰고, 실제 도메인 +
  Caddy의 자동 HTTPS를 쓸 때는 켜두면 안 됩니다.
