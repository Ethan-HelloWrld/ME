ALTER TABLE app_user
  ADD COLUMN email_verified TINYINT(1) NOT NULL DEFAULT 0;

CREATE TABLE account_invite (
  id                 BIGINT PRIMARY KEY AUTO_INCREMENT,
  organization_id    BIGINT NOT NULL,
  branch_id          BIGINT NOT NULL,
  team_id            BIGINT NOT NULL,
  email              VARCHAR(191) NOT NULL,
  full_name          VARCHAR(128) NOT NULL,
  member_role        VARCHAR(32) NOT NULL, -- MANAGER|STAFF|COURIER
  token_hash         VARCHAR(64) NOT NULL,
  status             VARCHAR(16) NOT NULL, -- PENDING|CLAIMED|REVOKED
  expires_at         DATETIME(3) NOT NULL,
  claimed_at         DATETIME(3) NULL,
  invited_by_user_id BIGINT NOT NULL,
  created_at         DATETIME(3) NOT NULL,
  KEY idx_invite_token (token_hash),
  KEY idx_invite_email (email, status)
);
