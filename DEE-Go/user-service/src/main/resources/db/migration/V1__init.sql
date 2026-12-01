CREATE TABLE organization (
  id            BIGINT PRIMARY KEY AUTO_INCREMENT,
  name          VARCHAR(128) NOT NULL,
  plan          VARCHAR(32)  NOT NULL DEFAULT 'SMALL', -- SMALL|GROWING|LARGER
  created_at    DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
);

CREATE TABLE app_user (
  id            BIGINT PRIMARY KEY AUTO_INCREMENT,
  email         VARCHAR(191) NOT NULL UNIQUE,
  password_hash VARCHAR(100) NOT NULL,
  full_name     VARCHAR(128) NOT NULL,
  role          VARCHAR(32)  NOT NULL, -- CUSTOMER|COURIER|MANAGER
  enabled       TINYINT(1)   NOT NULL DEFAULT 1,
  created_at    DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
);

CREATE TABLE organization_member (
  id               BIGINT PRIMARY KEY AUTO_INCREMENT,
  organization_id  BIGINT NOT NULL,
  user_id          BIGINT NOT NULL,
  member_role      VARCHAR(32) NOT NULL DEFAULT 'MEMBER', -- OWNER|MEMBER
  UNIQUE KEY uk_org_user (organization_id, user_id)
);

CREATE TABLE api_client (
  id               BIGINT PRIMARY KEY AUTO_INCREMENT,
  organization_id  BIGINT NOT NULL,
  client_id        VARCHAR(64)  NOT NULL UNIQUE,
  client_secret_hash VARCHAR(100) NOT NULL,
  scopes           VARCHAR(512) NOT NULL,
  enabled          TINYINT(1) NOT NULL DEFAULT 1,
  created_at       DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
);

CREATE TABLE refresh_token (
  id          BIGINT PRIMARY KEY AUTO_INCREMENT,
  user_id     BIGINT NOT NULL,
  token_hash  VARCHAR(64) NOT NULL UNIQUE,
  expires_at  DATETIME(3) NOT NULL,
  revoked     TINYINT(1) NOT NULL DEFAULT 0
);