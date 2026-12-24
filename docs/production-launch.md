# Egypt production checks

Deploy the Nest API and Next storefront from the same Egypt branch revision. Build from the repository root with Node 24 and npm ci. Configure API_URL and NEXT_PUBLIC_SITE_URL as HTTPS origins, share API_PROXY_SECRET server-side and keep JWT_SECRET and DATABASE_URL on the API only.

1. Run the API tests, build both workspaces, and run npm run test:smoke.
2. Verify /health/live returns egypt-delivery and /health/ready can reach the database.
3. Check Arabic and English navigation, sign-in, department filters, barcode search, and delivery history. Confirm product and delivery responses omit prices. Use simulated order responses during UI checks.
4. Preserve database history. Removing a retailer connector does not require dropping tables.
