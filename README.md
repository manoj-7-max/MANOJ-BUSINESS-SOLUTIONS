# Manoj Business Solutions — new website and staff billing
Vercel-ready rebuild. Original brand and nine existing website images copied from the public business website on 26 December 2026. The current live website has not been changed.

## Public website
Run `npm run build`. Vercel deploys public/ as the output directory, preserving the existing public page routes. Preview via a local static server, or a new preview deployment. Do not replace the original production deployment until a preview and backup/rollback plan are verified. The existing privacy and terms content was retained in substance; the privacy policy has a proposed staff-billing addition that needs owner review.

## Staff billing
The /billing path includes password sign-in, B2B/B2C tax-invoice entry, POS quick sales, multiple line items, inclusive/exclusive calculation, CGST/SGST or IGST based on place of supply, print-to-PDF, and latest 500 invoice records/CSV export. The Vercel serverless endpoint computes GST independently and saves invoices atomically. No GST filings, IRN/e-invoice API, payments, inventory, reverse charge, cess, credit/debit notes, or full accounting features. GST rates and HSN/SAC must be verified before issue; this is not a certification of compliance.

### Shared Supabase setup
Use the authorized Royal Blocks Sales Desk project with isolated MBS-only tables and a private owner allowlist. Only the MBS owner account is enrolled; do not use an existing Royal Blocks account or service-role key for this site. Apply db/schema.sql once, verify existing RB tables/policies are unchanged. Create and verify the MBS Auth user via the Supabase dashboard, then enroll its exact UUID in mbs_private.owners using the commented SQL. Do not enable public signups or change existing project Auth settings without approval. Configure Vercel environment variables using .env.example, targeting the canonical HTTPS origin. Confirm actual registered seller GSTIN and billing address. The database was initialized for MBS/26-27/001 only after owner confirmation.
Before real invoices: verify authenticated and anonymous access, duplicate/concurrent issue, backup/restore, correct invoice print, and a preview deployment. No GST filing or IRN automation.

Tests: `npm test`. Local checks cover arithmetic and numbering; deployed Supabase/Vercel integration is not tested until configuration.

### Turbify MySQL connectivity (production only)

The Vercel Production build performs a TLS-verified, read-only connection
test using DB_HOST, DB_PORT, DB_NAME, DB_USER and DB_PASSWORD. Add these
server-only variables to Production only. Preview builds deliberately skip
the database test and never require production credentials. The test executes SELECT 1 and DATABASE(), then closes the
connection. Build logs contain only a pass/fail category, not credentials.
A failed production build intentionally blocks rollout. Do not allow all remote
hosts or disable certificate validation to make this pass.

This check is not a schema migration or a billing backend conversion.
The existing billing API remains Supabase-based and must not be used for
production until the dedicated MySQL migration and authenticated backend
are implemented and verified. No existing database data is modified.
