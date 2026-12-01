CREATE TABLE notification_outbox (
  id           BIGINT PRIMARY KEY AUTO_INCREMENT,
  channel      VARCHAR(16) NOT NULL, -- SMS|EMAIL|WS|WEBHOOK
  target       VARCHAR(255) NOT NULL,
  template_key VARCHAR(64) NULL,
  payload_json JSON NOT NULL,
  status       VARCHAR(16) NOT NULL DEFAULT 'PENDING',
  created_at   DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  sent_at      DATETIME(3) NULL
);

CREATE TABLE webhook_endpoint (
  id               BIGINT PRIMARY KEY AUTO_INCREMENT,
  organization_id  BIGINT NOT NULL,
  url              VARCHAR(512) NOT NULL,
  secret           VARCHAR(128) NOT NULL,
  event_types      VARCHAR(255) NOT NULL,
  enabled          TINYINT(1) NOT NULL DEFAULT 1
);

CREATE TABLE webhook_delivery (
  id            BIGINT PRIMARY KEY AUTO_INCREMENT,
  endpoint_id   BIGINT NOT NULL,
  event_type    VARCHAR(64) NOT NULL,
  payload_json  JSON NOT NULL,
  http_status   INT NULL,
  attempt       INT NOT NULL DEFAULT 0,
  next_retry_at DATETIME(3) NULL,
  status        VARCHAR(16) NOT NULL DEFAULT 'PENDING',
  created_at    DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
);