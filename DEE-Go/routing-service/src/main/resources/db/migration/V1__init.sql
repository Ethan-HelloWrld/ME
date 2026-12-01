CREATE TABLE route (
  id            BIGINT PRIMARY KEY AUTO_INCREMENT,
  courier_id    BIGINT NOT NULL,
  service_date  DATE NOT NULL,
  status        VARCHAR(32) NOT NULL, -- PLANNED|ACTIVE|COMPLETED|SUPERSEDED
  polyline      MEDIUMTEXT NULL,
  created_at    DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY idx_courier_day (courier_id, service_date)
);

CREATE TABLE route_stop (
  id              BIGINT PRIMARY KEY AUTO_INCREMENT,
  route_id        BIGINT NOT NULL,
  sequence_no     INT NOT NULL,
  tracking_no     VARCHAR(32) NOT NULL,
  planned_eta     DATETIME(3) NULL,
  actual_arrival  DATETIME(3) NULL,
  stop_status     VARCHAR(32) NOT NULL DEFAULT 'PENDING', -- PENDING|DONE|SKIPPED|REASSIGNED
  UNIQUE KEY uk_route_seq (route_id, sequence_no),
  KEY idx_tracking (tracking_no)
);

CREATE TABLE proposed_route (
  id              BIGINT PRIMARY KEY AUTO_INCREMENT,
  delay_plan_id   BIGINT NOT NULL,
  courier_id      BIGINT NOT NULL,
  polyline        MEDIUMTEXT NULL,
  stops_json      JSON NOT NULL,
  status          VARCHAR(32) NOT NULL DEFAULT 'PENDING', -- PENDING|APPROVED|REJECTED
  created_at      DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
);