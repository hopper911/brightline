#!/usr/bin/env bash
# Print one Keychain secret to stdout. Never use this in logs or committed output.
# Usage: scripts/keychain-secret.sh brightline/production/owner/DIRECT_URL
set -euo pipefail
service="${1:-}"
if [[ -z "$service" ]]; then
  echo "Usage: $0 <keychain-service>" >&2
  exit 2
fi
raw="$(security find-generic-password -a "hopper911" -s "$service" -w)"
python3 -c 'import sys
s=sys.stdin.read().strip()
try:
    sys.stdout.write(bytes.fromhex(s).decode())
except Exception:
    sys.stdout.write(s)
' <<<"$raw"
