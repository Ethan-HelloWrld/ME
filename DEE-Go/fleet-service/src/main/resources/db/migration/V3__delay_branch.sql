ALTER TABLE delay_incident
  ADD COLUMN organization_id BIGINT NULL,
  ADD COLUMN branch_id BIGINT NULL,
  ADD KEY idx_delay_branch (branch_id);
