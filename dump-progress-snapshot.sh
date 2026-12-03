#!/bin/bash
# Optional: bash ~/Desktop/ME/dump-progress-snapshot.sh
OUT=/tmp/deego-progress-snap
ROOT="$HOME/Desktop/ME"
rm -rf "$OUT"
mkdir -p "$OUT"
ls -la "$ROOT/DEE-Go" > "$OUT/services.txt" 2>&1
find "$ROOT/DEE-Go" -maxdepth 1 -type d -exec basename {} \; | sort > "$OUT/service-names.txt"
find "$ROOT/DEE-Go/user-service/src/main/java" -name '*.java' | sort > "$OUT/user-java.txt"
ls "$ROOT/DEE-Go/user-service/src/main/resources" > "$OUT/user-resources.txt" 2>&1
ls "$ROOT/DEE-Go/user-service/src/main/resources/db/migration" > "$OUT/user-flyway.txt" 2>&1
head -80 "$ROOT/DEE-Go/user-service/pom.xml" > "$OUT/user-pom-head.txt" 2>&1
mysql -u root -pdeego_dev --socket=/tmp/mysql.sock -N -e "USE user_db; SHOW TABLES;" > "$OUT/user-tables.txt" 2>&1 || true
date > "$OUT/generated-at.txt"
echo "Wrote $OUT"
