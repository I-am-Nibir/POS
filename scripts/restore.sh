#!/usr/bin/env bash
# ব্যবহার: DATABASE_URL=postgres://... ./scripts/restore.sh ফাইল.dump
# সতর্কতা: টার্গেট ডেটাবেসের সব বর্তমান ডেটা মুছে ব্যাকআপের ডেটা বসায়।
# নতুন/খালি ডেটাবেসে চালানোই নিরাপদ (যেমন Neon-এ নতুন DB)।
set -euo pipefail
: "${DATABASE_URL:?DATABASE_URL দিন}"
FILE="${1:?ব্যাকআপ ফাইল দিন}"
read -r -p "এই ডেটাবেসের সব ডেটা মুছে যাবে। চালিয়ে যেতে YES লিখুন: " ok
[ "$ok" = "YES" ] || { echo "বাতিল"; exit 1; }
pg_restore --clean --if-exists --no-owner --no-privileges --dbname="$DATABASE_URL" "$FILE"
echo "রিস্টোর শেষ। সার্ভার চালু করুন; দরকারি migration নিজে চলবে।"
