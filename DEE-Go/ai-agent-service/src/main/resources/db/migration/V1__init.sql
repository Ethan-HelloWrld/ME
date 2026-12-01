CREATE TABLE delay_plan (
  id                   BIGINT PRIMARY KEY AUTO_INCREMENT,
  incident_id          BIGINT NOT NULL,
  ranked_parcels_json  JSON NOT NULL,
  assignments_json     JSON NULL,
  proposed_route_id    BIGINT NULL,
  draft_messages_json  JSON NULL,
  status               VARCHAR(32) NOT NULL DEFAULT 'PENDING', -- PENDING|APPROVED|REJECTED
  created_at           DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  decided_at           DATETIME(3) NULL,
  decided_by_user_id   BIGINT NULL
);

CREATE TABLE chat_session (
  id         BIGINT PRIMARY KEY AUTO_INCREMENT,
  user_id    BIGINT NOT NULL,
  org_id     BIGINT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
);

CREATE TABLE chat_message (
  id              BIGINT PRIMARY KEY AUTO_INCREMENT,
  session_id      BIGINT NOT NULL,
  role            VARCHAR(16) NOT NULL, -- USER|ASSISTANT|SYSTEM|TOOL
  content         MEDIUMTEXT NOT NULL,
  tool_trace_json JSON NULL,
  created_at      DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY idx_session (session_id, created_at)
);