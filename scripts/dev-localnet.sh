#!/usr/bin/env bash
# Run the app against a local solana-test-validator (values from .env.localnet) on port 3001.
set -euo pipefail
cd "$(dirname "$0")/.."
set -a; source .env.localnet; set +a
export OWED_DATA_DIR=.data/localnet
exec npx next dev -p 3001
