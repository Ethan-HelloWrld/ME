#!/bin/bash
# Create the nacos database and load its tables once.
# The schema file is the one shipped in nacos/nacos-server:v2.4.3.
set -eu

mysql --protocol=TCP -h mysql -u root --default-character-set=utf8mb4 \
  -e "CREATE DATABASE IF NOT EXISTS nacos CHARACTER SET utf8 COLLATE utf8_bin;"

have="$(mysql --protocol=TCP -h mysql -u root -N \
  -e "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema='nacos'")"
expected="$(grep -c '^CREATE TABLE ' /schema.sql)"

if [ "$have" = "$expected" ]; then
  exit 0
fi
if [ "$have" != "0" ]; then
  echo "nacos database has $have tables, expected 0 or $expected" >&2
  exit 1
fi

mysql --protocol=TCP -h mysql -u root --default-character-set=utf8mb4 nacos < /schema.sql
