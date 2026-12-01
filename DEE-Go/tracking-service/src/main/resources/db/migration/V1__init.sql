CREATE TABLE tracking_event (
  id              BIGINT PRIMARY KEY AUTO_INCREMENT,
  tracking_no     VARCHAR(32)  NOT NULL,
  event_type      VARCHAR(32)  NOT NULL, -- BOOKED|ARRIVED|SORTED|PICKED_UP|OUT_FOR_DELIVERY|DELIVERED|FAILED|DELAYED|RESCHEDULED
  occurred_at     DATETIME(3)  NOT NULL,
  actor_type      VARCHAR(32)  NULL, -- CUSTOMER|COURIER|WAREHOUSE|SYSTEM|SIM
  actor_id        BIGINT       NULL,
  lat             DECIMAL(10,7) NULL,
  lng             DECIMAL(10,7) NULL,
  failure_reason  VARCHAR(64)  NULL,
  media_ref       VARCHAR(512) NULL,
  payload_json    JSON         NULL,
  created_at      DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY idx_tracking_time (tracking_no, occurred_at)
);