#!/usr/bin/env bash
# 在新机上以网站服务账号运行。只读候选目录，不修改 current 或重启服务。
set -euo pipefail

fail() { echo "发布预检失败：$*" >&2; exit 1; }

[[ $(id -un) == fishpi-web ]] || fail "请使用 fishpi-web 账号，不能用部署账号或 root 代测"
[[ $# == 2 && $2 =~ ^[0-9a-f]{16}$ ]] || fail "需要候选版本目录和本次构建的 16 位发布 ID"
release_id=$2
node=/home/yui/runtime/bin/node
[[ -x $node ]] || fail "无法执行 $node"
cd -P -- "$1" || fail "无法进入 $1，请检查各级父目录的执行权限"
[[ $PWD =~ ^/home/yui/releases/[^/]+$ && ! . -ef /home/yui/current ]] || fail "请指定尚未上线的候选目录"

for file in package.json package-lock.json server.js dist/server/entry-server.js \
  dist/client/index.html dist/client/sw.js dist/client/__fp/version.json; do
  [[ -f $file && -r $file ]] || fail "fishpi-web 无法读取 $PWD/$file"
done
[[ -d node_modules && -x node_modules ]] || fail "无法进入 node_modules，请核对链接目标及父目录权限"
bad=$(find -L server dist/client dist/server \
  \( -type d \( ! -readable -o ! -executable \) -o -type f ! -readable -o -type l \) -print -quit)
[[ -z $bad ]] || fail "文件不可读、目录不可进入或链接失效：$bad"

# 让系统分配回环端口，从本次子进程的启动日志获取端口，避免误测线上进程。
tmp=$(mktemp -d)
pid=
cleanup() {
  if [[ -n $pid ]]; then
    kill "$pid" 2>/dev/null || true
    wait "$pid" 2>/dev/null || true
  fi
  rm -rf -- "$tmp"
}
trap cleanup EXIT
export NODE_ENV=production PORT=0 VITE_SITE_ORIGIN=https://new.fishpi.cn
export VITE_API_TARGET=https://fishpi.cn VITE_BROWSER_API_ORIGIN=https://fishpi.cn VITE_FEEDBACK_ENABLED=true
"$node" server.js </dev/null >"$tmp/start.log" &
pid=$!
for _ in {1..100}; do
  kill -0 "$pid" 2>/dev/null || fail "候选服务启动失败"
  port=$(sed -nE 's|^FishPi SSR http://127\.0\.0\.1:([0-9]+) .*|\1|p' "$tmp/start.log")
  [[ -z $port ]] || break
  sleep 0.1
done
[[ -n $port ]] || fail "候选服务启动超时"
probe() { curl --noproxy '*' -fsS --max-time 12 -H 'Host: new.fishpi.cn' "http://127.0.0.1:$port$1"; }
probe /__fp/version.json >"$tmp/version.json"
[[ $("$node" -p 'require(process.argv[1]).id' "$tmp/version.json") == "$release_id" ]] || fail "版本清单与本次构建不一致"
probe /sw.js | grep -F "const releaseId = '$release_id'" >/dev/null || fail "Worker 版本不一致或无法读取"
probe / | grep -F "name=\"fp-release\" content=\"$release_id\"" >/dev/null || fail "首页版本不一致或 SSR 失败"
echo "发布预检通过：fishpi-web 可读取并启动 $PWD，首页、Worker 和清单均为 $release_id"
