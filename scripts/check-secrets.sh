#!/usr/bin/env bash
# Blocks a commit if any staged change looks like a real secret.
# Runs automatically as a git pre-commit hook (see .githooks/pre-commit).
# Run by hand on everything tracked:  bash scripts/check-secrets.sh --all
set -euo pipefail

if [[ "${1:-}" == "--all" ]]; then
  CONTENT=$(git grep -I -n -e '' -- . ':!package-lock.json' || true)
  FILES=$(git ls-files)
else
  CONTENT=$(git diff --cached -U0 --no-color -- . ':!package-lock.json' | grep '^+' | grep -v '^+++' || true)
  FILES=$(git diff --cached --name-only --diff-filter=ACM)
fi

fail=0

# 1) Env files with real values must never be committed (only .env.example).
while IFS= read -r f; do
  [[ -z "$f" ]] && continue
  base=$(basename "$f")
  if [[ "$base" == .env* && "$base" != ".env.example" ]]; then
    echo "BLOCKED: $f is an env file. Only .env.example may be committed."
    fail=1
  fi
  if [[ "$base" == *.pem || "$base" == *keypair*.json || "$base" == id.json ]]; then
    echo "BLOCKED: $f looks like a key file."
    fail=1
  fi
done <<< "$FILES"

# 2) Patterns that look like secrets.
PATTERNS=(
  'CG-[A-Za-z0-9]{20,}'                                  # CoinGecko API key
  '(API_KEY|SECRET_KEY|SECRET|PRIVATE_KEY|TOKEN)[A-Z_]*\s*[=:]\s*["'"'"']?[A-Za-z0-9_+/=\[\],-]{20,}'  # KEY=longvalue
  '\[([0-9]{1,3}\s*,\s*){63}[0-9]{1,3}\]'                # 64-byte Solana secret key array
  '-----BEGIN [A-Z ]*PRIVATE KEY-----'
  'gh[pousr]_[A-Za-z0-9]{30,}'                           # GitHub tokens
  'sk-[A-Za-z0-9_-]{30,}'                                # generic sk- keys
)
for p in "${PATTERNS[@]}"; do
  hits=$(printf '%s\n' "$CONTENT" | grep -E -e "$p" | grep -v 'check-secrets.sh' || true)
  if [[ -n "$hits" ]]; then
    echo "BLOCKED: possible secret matching /$p/:"
    printf '%s\n' "$hits" | cut -c1-120 | sed 's/^/   /'
    fail=1
  fi
done

if [[ $fail -ne 0 ]]; then
  echo ""
  echo "Commit blocked by scripts/check-secrets.sh. Move secrets to .env.local (git-ignored)."
  exit 1
fi
echo "Secret scan: clean."
