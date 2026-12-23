/** 用隔离的 Nginx 验证主站限流。只在容器回环上发请求，不连接真实站点。 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'

const template = readFileSync(new URL('../deploy/yui/main-api-realip.conf.in', import.meta.url), 'utf8')
const realIp = template.replace('__BFF_IPV4__', '127.0.0.1')
const nginx = `
worker_processes 1;
pid /tmp/nginx.pid;
error_log /tmp/error.log error;
events { worker_connections 128; }
http {
  client_body_temp_path /tmp/body;
  proxy_temp_path /tmp/proxy;
  fastcgi_temp_path /tmp/fastcgi;
  uwsgi_temp_path /tmp/uwsgi;
  scgi_temp_path /tmp/scgi;
  log_format check '$uri $remote_addr $status $limit_req_status $request_time';
  access_log off;
  limit_req_zone $binary_remote_addr zone=visitor:1m rate=10r/s;
  limit_req_status 429;
  # 模拟主站真实上游，单独监听以确保请求实际经过限流阶段。
  server {
    listen 127.0.0.1:18081;
    return 200 'ok';
  }
  # 模拟不可信来源，客户端给出的地址不得改变配额。
  server {
    listen 127.0.0.1:18082;
    proxy_bind 127.0.0.2;
    location / { proxy_pass http://127.0.0.1:18080; }
  }
  server {
    listen 127.0.0.1:18080;
    access_log /tmp/result check;
    location /baseline/ {
      limit_req zone=visitor burst=5;
      proxy_pass http://127.0.0.1:18081;
    }
    location /api/v3/ {
      ${realIp}
      limit_req zone=visitor burst=5;
      proxy_pass http://127.0.0.1:18081;
      # 只在本地模拟已有的只读入口，沿用相同的配额和最大突发量。
      location /api/v3/read/ {
        limit_req zone=visitor burst=5 delay=2;
        proxy_pass http://127.0.0.1:18081;
      }
    }
  }
}`

const run = spawnSync('docker', [
  'run', '--rm', '--network', 'none', '--read-only', '--user', 'nginx',
  '--tmpfs', '/tmp:rw,noexec,nosuid,mode=1777', '--entrypoint', '/bin/sh', '-i',
  process.env.NGINX_TEST_IMAGE || 'nginx:stable-alpine', '-es',
], {
  timeout: 60000, encoding: 'utf8', input: `
cd /tmp
cat > nginx.conf <<'CONF'
${nginx}
CONF
nginx -p /tmp -c /tmp/nginx.conf -t -e /tmp/error.log
nginx -p /tmp -c /tmp/nginx.conf -e /tmp/error.log
read_one() {
  wget -Y off -q -T 5 -O /dev/null --header "X-Forwarded-For: $1" "http://127.0.0.1:$2/$3" 2>/dev/null || :
}
for group in baseline api/v3/visitors; do
  for i in 1 2 3 4; do read_one "192.0.2.$i" 18080 "$group/$i" & done
  wait
done
for i in 1 2 3; do read_one 192.0.2.7 18080 "api/v3/same/$i" & done
wait
for i in 1 2 3; do read_one 192.0.2.8 18080 "api/v3/read/page/$i" & done
wait
read_one "192.0.2.99, 2001:db8::1" 18080 api/v3/ipv6
read_one 192.0.2.99 18082 api/v3/outside
read_one invalid 18080 api/v3/invalid
wget -Y off -q -T 5 -O /dev/null "http://127.0.0.1:18080/api/v3/ssr"
for i in 1 2 3 4 5 6 7 8; do read_one 192.0.2.9 18080 "api/v3/read/over/$i" & done
wait
cat /tmp/result
`,
})
if (run.error) throw run.error
assert.equal(run.status, 0, run.stderr)
const rows = run.stdout.trim().split('\n').map(line => {
  const [path, ip, status, result, seconds] = line.split(' ')
  return { path, ip, status: Number(status), result, ms: Math.round(1000 * Number(seconds)) }
})
function group(prefix, count) {
  const parts = rows.filter(row => row.path.startsWith(prefix))
  assert.equal(parts.length, count, JSON.stringify(rows))
  console.log(prefix, parts.map(r => r.result + '/' + r.ms + 'ms').join(' '))
  return parts
}
const before = group('/baseline/', 4)
assert.ok(before.every(r => r.ip === '127.0.0.1' && r.status === 200))
assert.equal(before.filter(r => r.result === 'DELAYED').length, 3)
const after = group('/api/v3/visitors/', 4)
assert.ok(after.every(r => r.status === 200 && r.result === 'PASSED' && r.ip === '192.0.2.' + r.path.at(-1)))
const same = group('/api/v3/same/', 3)
assert.ok(same.every(r => r.ip === '192.0.2.7' && r.status === 200))
assert.equal(same.filter(r => r.result === 'DELAYED').length, 2)
const page = group('/api/v3/read/page/', 3)
assert.ok(page.every(r => r.status === 200 && r.result === 'PASSED' && r.ip === '192.0.2.8'))
assert.equal(group('/api/v3/ipv6', 1)[0].ip, '2001:db8::1')
assert.equal(group('/api/v3/outside', 1)[0].ip, '127.0.0.2')
assert.equal(group('/api/v3/invalid', 1)[0].ip, '127.0.0.1')
assert.equal(group('/api/v3/ssr', 1)[0].ip, '127.0.0.1')
const excess = group('/api/v3/read/over/', 8)
assert.ok(excess.some(r => r.result === 'DELAYED'))
assert.ok(excess.some(r => r.status === 429 && r.result === 'REJECTED'))
console.log('PASS 访客独立计数、同页小批读取、非可信来源、无效地址、IPv6 和超限拒绝')
