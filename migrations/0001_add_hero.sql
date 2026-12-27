ALTER TABLE trials ADD COLUMN hero TEXT CHECK (hero IS NULL OR hero IN ('kitsune', 'oni', 'tengu', 'miko'));
