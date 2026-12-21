ALTER TABLE central.registration_codes
 ADD COLUMN IF NOT EXISTS target_company_id uuid REFERENCES central.companies(id) ON DELETE CASCADE;
