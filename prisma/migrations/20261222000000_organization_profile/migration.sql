-- Organization profile captured by the setup wizard. Nullable so presets saved before this
-- migration stay valid; the web wizard asks for the organization name.
ALTER TABLE "InstitutionPreset" ADD COLUMN "organizationName" TEXT;
ALTER TABLE "InstitutionPreset" ADD COLUMN "subtype" TEXT;
ALTER TABLE "InstitutionPreset" ADD COLUMN "city" TEXT;
ALTER TABLE "InstitutionPreset" ADD COLUMN "contactEmail" TEXT;
ALTER TABLE "InstitutionPreset" ADD COLUMN "contactPhone" TEXT;
