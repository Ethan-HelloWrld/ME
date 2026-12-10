ALTER TABLE delay_plan
  ADD COLUMN source VARCHAR(16) NOT NULL DEFAULT 'SUGGESTED',
  ADD COLUMN suggestions_json JSON NULL,
  ADD COLUMN selected_suggestion INT NULL,
  ADD COLUMN restored_at DATETIME(3) NULL;

CREATE TABLE incident_close (
  incident_id BIGINT PRIMARY KEY,
  closed_at   DATETIME(3) NOT NULL
);
