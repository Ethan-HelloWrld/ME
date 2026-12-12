ALTER TABLE warehouse
  ADD COLUMN organization_id BIGINT NULL,
  ADD COLUMN branch_id BIGINT NULL,
  ADD KEY idx_warehouse_branch (branch_id);
