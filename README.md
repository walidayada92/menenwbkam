# Menenwbkam Egypt

The Egypt seller app serves the grocery catalog and delivery orders in Arabic and English. Prices stay private.

Use Node 24 and npm ci at the repository root. Configure the origins and secrets in .env.example, run npm run db:generate and npm run db:migrate against the intended database, then npm run dev.

Build the API and web workspaces from the same commit. Verify /health/ready, seller login, /ar and /en/delivery-orders. Keep historical migrations intact.
