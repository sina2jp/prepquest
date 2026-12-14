#!/bin/sh
# Rebuilds nothing: this only re-checks and repairs the things that keep the public quests inside their own saved data.
# Run it after any public rebuild, or on the prepquest working copy before a push.
#   sh tools/finish_public.sh /path/to/prepquest-working-copy
set -e
REPO="${1:?usage: finish_public.sh <prepquest working copy>}"
python3 "$(dirname "$0")/pq_public_guard.py" \
  "$REPO/math-arena" "$REPO/language-quest" "$REPO/code-quest" \
  "$REPO/grammar-quest" "$REPO/music-quest" "$REPO/security-quest"
