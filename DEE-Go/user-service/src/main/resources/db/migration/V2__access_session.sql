CREATE TABLE access_session (
  jti         VARCHAR(36) PRIMARY KEY,
  user_id     BIGINT NOT NULL,
  expires_at  DATETIME(3) NOT NULL,
  revoked     TINYINT(1) NOT NULL DEFAULT 0
);
