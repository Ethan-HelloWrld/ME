#!/bin/bash
# Run THIS in your own Terminal (Cursor's agent cannot read Desktop):
#   bash ~/Desktop/ME/dump-user-service.sh
set -euo pipefail
OUT=/tmp/deego-user-service-dump
ROOT="$HOME/Desktop/ME/DEE-Go/user-service"
rm -rf "$OUT"
mkdir -p "$OUT"
cp -R "$ROOT/src/main/java" "$OUT/java"
cp -R "$ROOT/src/main/resources" "$OUT/resources"
cp "$ROOT/pom.xml" "$OUT/pom.xml"
# Grab recent errors from nohup/log if present
if [ -f "$ROOT/spring.log" ]; then cp "$ROOT/spring.log" "$OUT/spring.log"; fi
echo "OK: dumped to $OUT"
find "$OUT" -type f | wc -l
