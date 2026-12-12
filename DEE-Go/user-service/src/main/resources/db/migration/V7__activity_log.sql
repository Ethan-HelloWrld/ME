CREATE TABLE activity_log (
    id BIGINT NOT NULL AUTO_INCREMENT,
    occurred_at DATETIME(3) NOT NULL,
    organization_id BIGINT NULL,
    branch_id BIGINT NULL,
    actor_user_id BIGINT NULL,
    team_role VARCHAR(16) NULL,
    action VARCHAR(64) NOT NULL,
    target_type VARCHAR(32) NOT NULL,
    target_id VARCHAR(64) NULL,
    detail VARCHAR(255) NULL,
    PRIMARY KEY (id),
    KEY idx_activity_org_time (organization_id, occurred_at),
    KEY idx_activity_branch_time (branch_id, occurred_at)
);
