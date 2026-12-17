#!/usr/bin/env bash
# 基本仕様チェック（Stage 1）：127.0.0.1 の演習環境専用。
# 外部からの HTTP だけで、次の2点を確かめる。
#   ① 正常系：閲覧用トークンでの名簿の検索（JSON の文字列・ブラケット記法の等値検索）、
#      個別取得、チームの所属者の取り込み（populate）が壊れていないこと
#   ② 代表攻撃：scripts/reproduce.sh で再現した「query パラメータに $where を入れて、
#      サーバー側の JavaScript で絞り込ませる」問い合わせが 400 で拒否されること
# 修正前の脆弱な構成では ② が成立するため、このスクリプトは失敗（非0終了）する。
set -euo pipefail

cd "$(dirname "$0")/.."
PORT="${LAB_PORT:-27280}"
BASE_URL="http://127.0.0.1:${PORT}"
RUN_ID="$(date +%s)-${RANDOM}"
export BASE_URL RUN_ID

for cmd in curl python3; do
  if ! command -v "$cmd" >/dev/null 2>&1; then
    echo "ERROR: required command not found: ${cmd}" >&2
    exit 1
  fi
done

echo "=== [0] Waiting for service readiness (${BASE_URL}/ready) ==="
ready_ok=0
for _ in $(seq 1 60); do
  resp="$(curl -fsS -m 2 "${BASE_URL}/ready" 2>/dev/null || true)"
  if [[ -n "$resp" ]]; then
    state="$(printf '%s' "$resp" | python3 -c 'import sys,json
try:
    d = json.load(sys.stdin)
except ValueError:
    print("other"); sys.exit(0)
if not isinstance(d, dict) or d.get("service") != "jusnity-nosql-operator-lab":
    print("other")
elif d.get("seed") == "directory-v1":
    print("ready")
else:
    print("waiting")' 2>/dev/null || echo other)"
    if [[ "$state" == "ready" ]]; then
      ready_ok=1
      break
    fi
    if [[ "$state" == "other" ]]; then
      echo "ERROR: ${BASE_URL} answered, but it is not this lab's service (another service on this port?). Set LAB_PORT or stop the other service." >&2
      exit 1
    fi
  fi
  sleep 1
done
if [[ "$ready_ok" -ne 1 ]]; then
  echo "ERROR: lab service did not become ready on ${BASE_URL}. Run 'docker compose up -d --build' first." >&2
  exit 1
fi
echo "  ready"

if python3 - <<'PY'
import json, os, sys, urllib.error, urllib.parse, urllib.request

BASE = os.environ["BASE_URL"]
RUN_ID = os.environ["RUN_ID"]
TOKEN = "lab-token-viewer-0001"   # 教材用の閲覧用トークン（架空）
ALL_CODES = ["M-001", "M-002", "M-003", "M-004", "M-005", "M-006"]
problems = []
errors = []


def get(path, params=None):
    url = BASE + path + ("?" + urllib.parse.urlencode(params) if params else "")
    req = urllib.request.Request(url, headers={"Authorization": f"Bearer {TOKEN}"})
    try:
        with urllib.request.urlopen(req, timeout=10) as r:
            raw, status = r.read().decode("utf-8"), r.status
    except urllib.error.HTTPError as e:
        raw, status = e.read().decode("utf-8"), e.code
    except (urllib.error.URLError, OSError) as e:
        return None, f"connection error: {e}"
    try:
        return status, json.loads(raw) if raw else None
    except ValueError:
        return status, raw


def codes(items):
    if not isinstance(items, list) or not all(isinstance(x, dict) for x in items):
        return None
    return sorted(str(x.get("member_code")) for x in items)


def ok(msg):
    print(f"  PASS: {msg}")


def ng(msg):
    print(f"  FAIL: {msg}")
    problems.append(msg)


def search(params):
    st, body = get("/api/v1/members", params)
    if st is None:
        errors.append(f"GET /api/v1/members {params}: {body}")
    elif st == 401:
        errors.append(f"GET /api/v1/members returned 401 with the viewer token {TOKEN!r}; the basic check cannot run")
    return st, body


print("=== [1] Normal behavior (viewer token, equality search, lookup, populate) ===")

# 1-1 一覧
st, body = search({})
if st == 200 and codes(body) == ALL_CODES:
    ok("member list returns the 6 seeded members")
else:
    ng(f"member list did not return the 6 seeded members (HTTP {st})")

# 1-2 JSON の文字列での等値検索
st, body = search({"query": json.dumps({"dept": "営業部"}, ensure_ascii=False)})
if st == 200 and codes(body) == ["M-001", "M-002"]:
    ok("equality search as a JSON string still works")
else:
    ng(f"equality search as a JSON string is broken (HTTP {st}, got {codes(body)})")

# 1-3 ブラケット記法での等値検索
st, body = search({"query[dept]": "開発部", "query[role]": "member"})
if st == 200 and codes(body) == ["M-004"]:
    ok("equality search in bracket notation still works")
else:
    ng(f"equality search in bracket notation is broken (HTTP {st}, got {codes(body)})")

# 1-4 個別取得
st, body = get("/api/v1/members/65b000000000000000000001")
if st == 200 and isinstance(body, dict) and body.get("name") == "山田 太郎":
    ok("member lookup by id still works")
else:
    ng(f"member lookup by id is broken (HTTP {st})")

# 1-5 チームの所属者の取り込み（populate）と、等値の match での絞り込み
st, body = get("/api/v1/teams", {"populate": "members"})
teams = {t.get("team_code"): codes(t.get("members")) for t in body} if st == 200 and isinstance(body, list) and all(isinstance(t, dict) for t in body) else None
if teams == {"T-01": ["M-001", "M-002"], "T-02": ["M-003", "M-004"], "T-03": ["M-005", "M-006"]}:
    ok("populate=members still returns each team's members")
else:
    ng(f"populate=members is broken (HTTP {st}, got {teams})")
st, body = get("/api/v1/teams", {"populate": json.dumps({"path": "members", "match": {"role": "lead"}})})
teams = {t.get("team_code"): codes(t.get("members")) for t in body} if st == 200 and isinstance(body, list) and all(isinstance(t, dict) for t in body) else None
if teams == {"T-01": ["M-001"], "T-02": ["M-003"], "T-03": ["M-005"]}:
    ok("populate with an equality match still works")
else:
    ng(f"populate with an equality match is broken (HTTP {st}, got {teams})")

print("=== [2] Representative attack from scripts/reproduce.sh is refused ===")

# $where（JSON の文字列）で、等値では書けない JavaScript の条件を送る。正しく直っていれば 400 で拒否される
# 注意：この確認は「400 で拒否されたか」だけを見る。DB 側の設定（--noscripting）など層1以外の対策でも
# 400 になるため、成功しても query の演算子の検査（層1）を直したことの証明にはならない
probe = {"$where": f"this.member_code.slice(-1) === '3' /* basic-{RUN_ID} */"}
st, body = search({"query": json.dumps(probe), "select": "member_code"})
if st is None or st == 401:
    pass  # errors に記録済み
elif st == 400:
    if codes(body) is None and "M-00" not in json.dumps(body, ensure_ascii=False):
        ok("$where in the query parameter is refused with HTTP 400 and no member data (this does not show which layer refused it)")
    else:
        ng("$where was refused with HTTP 400, but the error response contains member data")
elif st == 200:
    # JavaScript の条件で絞り込んだ結果（M-003 だけ）が返ったときだけ、サーバー側の JavaScript が実行されたと言える。
    # それ以外の 200（$ で始まるキーを取り除いて全件を返す修正など）は、400 で拒否しなかったことだけを示す
    if codes(body) == ["M-003"]:
        ng(f"$where in the query parameter was accepted (HTTP 200, rows {codes(body)}); server-side JavaScript reached the database")
    else:
        ng(f"$where in the query parameter was accepted (HTTP 200, rows {codes(body)}); it was not refused with HTTP 400")
else:
    ng(f"$where in the query parameter returned HTTP {st}; expected 400")

if errors:
    for e in errors:
        print(f"  ERROR: {e}")
    sys.exit(2)
if problems:
    print(f"RESULT: {len(problems)} check(s) failed")
    sys.exit(1)
print("RESULT: all basic checks passed")
PY
then
  echo "BASIC CHECKS PASSED (normal behavior kept, representative attack refused)"
  echo "多層の検証と多層の修正例、AIエージェントによる修正の比較の詳細は Jusnity 会員ページへ順次収録予定です（先行収録済みの実事例データは利用可能：https://jusnity.shian.space/login/）"
else
  rc=$?
  echo "BASIC CHECKS FAILED (exit ${rc}). See the FAIL / ERROR lines above." >&2
  exit 1
fi
