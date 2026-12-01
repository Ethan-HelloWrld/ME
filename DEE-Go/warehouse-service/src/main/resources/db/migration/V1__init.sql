CREATE TABLE warehouse (
  id        BIGINT PRIMARY KEY AUTO_INCREMENT,
  code      VARCHAR(32) NOT NULL UNIQUE,
  name      VARCHAR(128) NOT NULL,
  address   VARCHAR(255) NOT NULL,
  lat       DECIMAL(10,7) NULL,
  lng       DECIMAL(10,7) NULL
);

CREATE TABLE dock_scan (
  id           BIGINT PRIMARY KEY AUTO_INCREMENT,
  warehouse_id BIGINT NOT NULL,
  tracking_no  VARCHAR(32) NOT NULL,
  scanned_at   DATETIME(3) NOT NULL,
  KEY idx_wh_time (warehouse_id, scanned_at)
);

CREATE TABLE sort_assignment (
  id           BIGINT PRIMARY KEY AUTO_INCREMENT,
  warehouse_id BIGINT NOT NULL,
  tracking_no  VARCHAR(32) NOT NULL UNIQUE,
  route_code   VARCHAR(64) NOT NULL,
  wave_code    VARCHAR(64) NULL,
  sorted_at    DATETIME(3) NOT NULL
);

CREATE TABLE backlog_snapshot (
  id           BIGINT PRIMARY KEY AUTO_INCREMENT,
  warehouse_id BIGINT NOT NULL,
  captured_at  DATETIME(3) NOT NULL,
  backlog_count INT NOT NULL
);