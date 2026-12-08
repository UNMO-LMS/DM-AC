-- Seed Machines
INSERT IGNORE INTO machines (name, code, machine_type, status, is_active, created_at, updated_at) VALUES 
('XD38 Sliding Head', 'XD38', 'Sliding Head', 'active', 1, NOW(), NOW()),
('XP26 Sliding Head', 'XP26', 'Sliding Head', 'active', 1, NOW(), NOW()),
('AZ-400A EDM Machine', 'AZ400A', 'EDM', 'active', 1, NOW(), NOW()),
('GA-43SAL EDM Machine', 'GA43SAL', 'EDM', 'active', 1, NOW(), NOW()),
('ONA AD35 EDM Machine', 'ONAAD35', 'EDM', 'active', 1, NOW(), NOW());
