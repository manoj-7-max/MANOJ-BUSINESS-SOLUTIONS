# Manoj Business Solutions public website and GST billing
Static public website and server-side GST Sales/POS application for Vercel.
Production-only dedicated MBS MySQL database on Turbify.
Preview does not access the production database.

Production env keys are in .env.example. PIN-only access is user-selected and less secure than strong password plus MFA. Three failed attempts per account in a 24-hour window lock login globally; sessions last 30 minutes. Add a unique MBS_ADMIN_PASSWORD
of exactly four digits (choose an unpredictable PIN) to Vercel Production only, and the actual registered
MBS_SELLER_GSTIN and MBS_SELLER_ADDRESS. Never commit credentials.
Production build attempts TLS-verified setup of the four MBS-only tables.
It never deletes or overwrites existing data or invoice numbers. If remote
connection or setup fails, the public site still builds, but billing remains
unavailable. Check Vercel Build Logs for MBS MySQL schema: PASS or FAILED.
Use a least-privilege DB user scoped to this database. Do not disable TLS
identity verification or expose all remote hosts.

Billing includes GST-inclusive/exclusive pricing, B2B/B2C invoices, POS,
server-validated calculations, transactional invoice numbering, duplicate
request protection, and sales history/CSV/print-to-PDF. This is not GST
filing, IRN generation, inventory, or full accounting software. Check
GST classification and seller details before issuing. First expected number
for 2026–27 is MBS/26-27/001 if the database has no prior invoices.

Local tests: npm test; npm run build. Live MySQL connection, table creation,
login, and concurrent invoice issue must be verified before live billing.
The legacy db/schema.sql is not used or applied by this release.
