#!/bin/bash
# Run in your Terminal:
#   bash ~/Desktop/ME/dump-register-debug.sh
set -euo pipefail
OUT=/tmp/deego-register-debug
ROOT="$HOME/Desktop/ME/DEE-Go/user-service"
rm -rf "$OUT"
mkdir -p "$OUT"

cp -R "$ROOT/src/main/java" "$OUT/java"
cp -R "$ROOT/src/main/resources" "$OUT/resources"
cp "$ROOT/pom.xml" "$OUT/pom.xml"

mysql -u root -pdeego_dev --socket=/tmp/mysql.sock -e "
SHOW DATABASES LIKE 'user_db';
USE user_db;
SHOW TABLES;
SHOW CREATE TABLE app_user\G
SHOW CREATE TABLE organization\G
SELECT * FROM flyway_schema_history;
" > "$OUT/mysql.txt" 2>&1 || mysql -u root -p --socket=/tmp/mysql.sock -e "
SHOW DATABASES LIKE 'user_db';
USE user_db;
SHOW TABLES;
SHOW CREATE TABLE app_user\G
SELECT * FROM flyway_schema_history;
" > "$OUT/mysql.txt" 2>&1

echo "Dumped to $OUT"
echo "Also paste the Caused by: lines from the spring-boot:run terminal after register."
