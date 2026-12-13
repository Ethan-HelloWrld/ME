-- Exists only on the dedicated RAM-backed MySQL container, never a production migration.
CREATE DATABASE professor_demo_guard;
CREATE TABLE professor_demo_guard.ownership (id INT PRIMARY KEY, marker VARCHAR(64) NOT NULL, seeded BOOLEAN NOT NULL DEFAULT FALSE);
INSERT INTO professor_demo_guard.ownership (id,marker) VALUES (1, 'deego-professor-isolated-v1');
