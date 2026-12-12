ALTER TABLE courier
  ADD COLUMN organization_id BIGINT NULL,
  ADD COLUMN branch_id BIGINT NULL,
  ADD KEY idx_courier_branch (branch_id);
