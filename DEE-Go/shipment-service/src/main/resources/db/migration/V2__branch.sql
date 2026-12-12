ALTER TABLE shipment
  ADD COLUMN branch_id BIGINT NULL,
  ADD KEY idx_shipment_branch (branch_id);
