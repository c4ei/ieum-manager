#!/usr/bin/env bash
# IEUM 노드 한 줄 설치 (Ubuntu·Debian·Raspberry Pi OS 64비트)
#   curl -fsSL https://iem.aah.name/install.sh | sudo bash
# 하는 일: 최신 릴리스 실행 파일을 받아 sha256을 확인하고 /opt/ieum-node에 두고,
#          전용 사용자 ieum으로 도는 systemd 서비스 ieum-node를 등록·시작합니다.
# 하지 않는 일: 지갑 키를 만들거나 받지 않습니다. 보상 주소 연결은 https://iem.aah.name/node 에서 합니다.
# 다시 실행하면 실행 파일만 최신으로 바꾸고 데이터(원장·노드 키)는 그대로 둡니다.
# 지우기: sudo systemctl disable --now ieum-node && sudo rm -rf /opt/ieum-node /etc/systemd/system/ieum-node.service
set -euo pipefail

REPO="c4ei/ieum-chain"
DIR="${IEUM_NODE_DIR:-/opt/ieum-node}"
SERVICE="ieum-node"
RUN_USER="ieum"
SITE="https://iem.aah.name"

say(){ printf '\033[1;32m==\033[0m %s\n' "$*"; }
die(){ printf '\033[1;31m오류:\033[0m %s\n' "$*" >&2; exit 1; }

[ "$(id -u)" -eq 0 ] || die "관리자 권한이 필요해요: curl -fsSL $SITE/install.sh | sudo bash"
[ "$(uname -s)" = "Linux" ] || die "Linux 전용 설치기예요. Windows는 IEUM Wallet(Normal)의 내 노드를 쓰세요."
command -v systemctl >/dev/null || die "systemd가 필요해요."
for tool in curl sha256sum; do command -v "$tool" >/dev/null || die "$tool 이 필요해요: sudo apt install -y $tool"; done

# 이음 메인 검증자 서버(/opt/ieum-node1~4)에는 설치하지 않습니다.
for n in 1 2 3 4; do [ -e "/opt/ieum-node$n" ] && die "이 컴퓨터는 이음 메인 노드 서버예요(/opt/ieum-node$n). 여기에는 설치하지 않습니다."; done

case "$(uname -m)" in
  x86_64|amd64) ASSET="ieum-chain-linux-x86_64" ;;
  aarch64|arm64) ASSET="ieum-chain-linux-aarch64" ;;
  *) die "지원하지 않는 CPU예요: $(uname -m) (x86_64 또는 64비트 ARM만)" ;;
esac

BASE="https://github.com/$REPO/releases/latest/download"
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
say "실행 파일 받기: $ASSET"
curl -fsSL --retry 3 -o "$TMP/ieum-chain" "$BASE/$ASSET" || die "내려받기 실패. ARM용 파일은 체인 1.0.40.0부터 있어요."
curl -fsSL --retry 3 -o "$TMP/ieum-chain.sha256" "$BASE/$ASSET.sha256" || die "체크섬 파일을 받지 못했어요."
want="$(awk '{print $1}' "$TMP/ieum-chain.sha256")"; got="$(sha256sum "$TMP/ieum-chain" | awk '{print $1}')"
[ -n "$want" ] && [ "$want" = "$got" ] || die "sha256이 맞지 않아요(받은 파일 $got). 설치를 멈춥니다."
chmod 755 "$TMP/ieum-chain"
version="$("$TMP/ieum-chain" --version 2>/dev/null | head -1 || true)"
say "확인 완료: ${version:-ieum-chain}"

id "$RUN_USER" >/dev/null 2>&1 || useradd --system --home-dir "$DIR" --shell /usr/sbin/nologin "$RUN_USER"
mkdir -p "$DIR/data"
was_active=0; systemctl is-active --quiet "$SERVICE" && { was_active=1; systemctl stop "$SERVICE"; }
install -m 755 "$TMP/ieum-chain" "$DIR/ieum-chain"
chown -R "$RUN_USER:$RUN_USER" "$DIR"

cat > "/etc/systemd/system/$SERVICE.service" <<UNIT
[Unit]
Description=IEUM Chain 노드 ($SITE/node)
Wants=network-online.target
After=network-online.target

[Service]
Type=simple
User=$RUN_USER
Group=$RUN_USER
WorkingDirectory=$DIR
ExecStart=$DIR/ieum-chain
Restart=always
RestartSec=5
TimeoutStopSec=30
KillSignal=SIGINT
LimitNOFILE=65536
NoNewPrivileges=true
PrivateTmp=true
ProtectSystem=full
ReadWritePaths=$DIR

[Install]
WantedBy=multi-user.target
UNIT
systemctl daemon-reload
systemctl enable --now "$SERVICE" >/dev/null
[ "$was_active" = 1 ] && say "업데이트 후 다시 시작했어요." || say "서비스를 시작했어요: $SERVICE"

# 노드 PeerId(보상 주소 연결에 필요). 키는 노드가 처음 실행될 때 data/client.node.key에 만들어집니다.
peer=""
for _ in $(seq 20); do
  [ -s "$DIR/data/client.node.key" ] && peer="$(cd "$DIR" && runuser -u "$RUN_USER" -- ./ieum-chain node peer-id --key data/client.node.key 2>/dev/null | tail -1)" && break
  sleep 1
done

echo
say "설치 끝"
echo "   상태 보기   : systemctl status $SERVICE   ·   로그: journalctl -u $SERVICE -f"
echo "   내 노드 높이: curl -s -X POST 127.0.0.1:8989 -H 'content-type: application/json' -d '{\"jsonrpc\":\"2.0\",\"id\":1,\"method\":\"eth_blockNumber\",\"params\":[]}'"
if [ -n "$peer" ]; then
  echo "   PeerId      : $peer"
  echo "   보상 주소 연결: $SITE/node?peer=$peer"
else
  echo "   PeerId는 잠시 뒤: cd $DIR && sudo runuser -u $RUN_USER -- ./ieum-chain node peer-id --key data/client.node.key"
fi
echo "   공개 노드가 되려면 공유기·방화벽에서 UDP 7001을 이 컴퓨터로 열어 주세요(공개 노드만 적립을 받아요)."
