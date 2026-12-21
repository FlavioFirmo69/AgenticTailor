BEGIN;
CREATE TABLE central.registration_codes (
 code_hash text PRIMARY KEY CHECK(code_hash ~ '^[0-9a-f]{64}$'),
 expires_at timestamptz NOT NULL DEFAULT (now()+interval '30 minutes'),
 installation_id uuid UNIQUE REFERENCES central.installations(id),
 used_at timestamptz,
 CHECK((installation_id IS NULL)=(used_at IS NULL))
);
REVOKE ALL ON central.registration_codes FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE ON central.registration_codes TO at_central;
COMMIT;
