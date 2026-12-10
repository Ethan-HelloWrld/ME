CREATE TABLE branch (
  id               BIGINT PRIMARY KEY AUTO_INCREMENT,
  organization_id  BIGINT NOT NULL,
  name             VARCHAR(128) NOT NULL,
  main_branch      TINYINT(1) NOT NULL DEFAULT 0,
  created_at       DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY idx_branch_org (organization_id)
);

CREATE TABLE team (
  id          BIGINT PRIMARY KEY AUTO_INCREMENT,
  branch_id   BIGINT NOT NULL,
  name        VARCHAR(128) NOT NULL,
  created_at  DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE KEY uk_team_branch (branch_id)
);

CREATE TABLE team_member (
  id           BIGINT PRIMARY KEY AUTO_INCREMENT,
  team_id      BIGINT NOT NULL,
  user_id      BIGINT NOT NULL,
  member_role  VARCHAR(32) NOT NULL, -- OWNER|MANAGER|STAFF|COURIER
  UNIQUE KEY uk_team_user (team_id, user_id),
  KEY idx_team_member_user (user_id)
);
