#!/usr/bin/env bash
# ينزّل صور صفحات المصحف اللي مش مرفوعة في الريبو (حجمها ~148 ميجا).
# الاستخدام: من جذر المشروع:  bash tools/fetch-mushaf-pages.sh
set -euo pipefail
BASE="${BASE:-https://khatma.islamic1.workers.dev}"
LIST="$(dirname "$0")/mushaf-pages.txt"
while read -r p; do
  [ -z "$p" ] && continue
  mkdir -p "$(dirname "$p")"
  if [ ! -s "$p" ]; then
    curl -fsS "$BASE/$p" -o "$p"
    echo "ok $p"
  fi
done < "$LIST"
echo "تم تنزيل $(wc -l < "$LIST") صفحة."
