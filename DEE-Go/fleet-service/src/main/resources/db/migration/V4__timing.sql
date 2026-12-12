ALTER TABLE delay_incident
  ADD COLUMN duration_minutes INT NULL;

CREATE TABLE location_point (
  id           BIGINT PRIMARY KEY AUTO_INCREMENT,
  courier_id   BIGINT NOT NULL,
  shift_id     BIGINT NOT NULL,
  lng          DECIMAL(10,7) NOT NULL,
  lat          DECIMAL(10,7) NOT NULL,
  recorded_at  DATETIME(3) NOT NULL,
  KEY idx_shift_time (shift_id, recorded_at)
);
