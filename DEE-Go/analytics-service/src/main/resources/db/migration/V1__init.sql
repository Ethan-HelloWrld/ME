CREATE TABLE daily_delivery_stats (
  day         DATE PRIMARY KEY,
  delivered   INT NOT NULL DEFAULT 0,
  on_time     INT NOT NULL DEFAULT 0,
  late        INT NOT NULL DEFAULT 0,
  failed      INT NOT NULL DEFAULT 0
);

CREATE TABLE daily_fleet_stats (
  day               DATE PRIMARY KEY,
  active_couriers   INT NOT NULL DEFAULT 0,
  stops_completed   INT NOT NULL DEFAULT 0,
  incidents         INT NOT NULL DEFAULT 0
);

CREATE TABLE daily_warehouse_stats (
  day           DATE PRIMARY KEY,
  arrived       INT NOT NULL DEFAULT 0,
  sorted        INT NOT NULL DEFAULT 0,
  backlog_peak  INT NOT NULL DEFAULT 0
);