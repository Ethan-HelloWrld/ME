CREATE TABLE courier (
  id         BIGINT PRIMARY KEY AUTO_INCREMENT,
  user_id    BIGINT NOT NULL UNIQUE,
  employee_no VARCHAR(32) NULL,
  phone      VARCHAR(32) NULL,
  active     TINYINT(1) NOT NULL DEFAULT 1
);

CREATE TABLE vehicle (
  id           BIGINT PRIMARY KEY AUTO_INCREMENT,
  plate_no     VARCHAR(32) NOT NULL UNIQUE,
  capacity     INT NOT NULL DEFAULT 20,
  status       VARCHAR(32) NOT NULL DEFAULT 'AVAILABLE' -- AVAILABLE|IN_USE|BROKEN
);

CREATE TABLE shift (
  id          BIGINT PRIMARY KEY AUTO_INCREMENT,
  courier_id  BIGINT NOT NULL,
  vehicle_id  BIGINT NOT NULL,
  started_at  DATETIME(3) NOT NULL,
  ended_at    DATETIME(3) NULL,
  status      VARCHAR(32) NOT NULL DEFAULT 'ACTIVE'
);

CREATE TABLE delay_incident (
  id          BIGINT PRIMARY KEY AUTO_INCREMENT,
  shift_id    BIGINT NOT NULL,
  vehicle_id  BIGINT NOT NULL,
  reason      VARCHAR(32) NOT NULL, -- BREAKDOWN|TRAFFIC|OTHER
  detail      VARCHAR(512) NULL,
  started_at  DATETIME(3) NOT NULL,
  cleared_at  DATETIME(3) NULL,
  KEY idx_open (vehicle_id, cleared_at)
);
-- Live GPS: Redis fleet:courier:{id}:location  (not a MySQL table)