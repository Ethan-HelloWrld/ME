ALTER TABLE route
  ADD COLUMN organization_id BIGINT NULL,
  ADD COLUMN branch_id BIGINT NULL,
  ADD KEY idx_route_branch (branch_id);

ALTER TABLE proposed_route
  ADD COLUMN organization_id BIGINT NULL,
  ADD COLUMN branch_id BIGINT NULL;
