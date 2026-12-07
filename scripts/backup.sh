#!/usr/bin/env bash
# ব্যবহার: DATABASE_URL=postgres://... ./scripts/backup.sh [ফোল্ডার]
# পুরো ডেটাবেস (সব দোকান + platform) একটা compressed ফাইলে রাখে।
set -euo pipefail
: "${DATABASE_URL:?DATABASE_URL দিন}"
DIR="${1:-./backups}"; mkdir -p "$DIR"
FILE="$DIR/dokan-$(date +%Y%m%d-%H%M%S).dump"
pg_dump --format=custom --no-owner --no-privileges --file="$FILE" "$DATABASE_URL"
pg_restore --list "$FILE" >/dev/null   # ফাইল পড়া যাচ্ছে কিনা যাচাই
echo "ব্যাকআপ তৈরি: $FILE ($(du -h "$FILE" | cut -f1))"
