CREATE TABLE simulation_run (
  id             BIGINT PRIMARY KEY AUTO_INCREMENT,
  script_version VARCHAR(32) NOT NULL,
  status         VARCHAR(32) NOT NULL, -- RUNNING|COMPLETED|FAILED
  started_at     DATETIME(3) NOT NULL,
  finished_at    DATETIME(3) NULL
);

CREATE TABLE simulation_step_log (
  id         BIGINT PRIMARY KEY AUTO_INCREMENT,
  run_id     BIGINT NOT NULL,
  beat       VARCHAR(64) NOT NULL,
  at_time    DATETIME(3) NOT NULL,
  detail_json JSON NULL,
  KEY idx_run (run_id, at_time)
);