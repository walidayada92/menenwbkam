# Menenwbkam Egypt

The Egypt buyer app serves the grocery catalog and delivery orders in Arabic and English. Prices stay private.

Use Node 24 and npm ci at the repository root. Configure the origins and secrets in .env.example, run npm run db:generate and npm run db:migrate against the intended database, then npm run dev.

Build the API and web workspaces from the same commit. Verify /health/ready, buyer login, /ar and /en/delivery-orders. Keep historical migrations intact.

## Delivery operations

Apply the dispatch migration before releasing the API. Deploy the matching web client. Existing orders remain in buyer history without inferred assignments. Only new checkouts enter the driver queue. Drivers accept available orders on a first-come basis. Admin → Delivery accounts shows totals, active and completed requests and supports password resets. Resetting signs out existing sessions on the next authenticated request.

On HTTPS, open the order on the driver's phone, accept it and select Share my location. Allow location access and keep the page visible. Opening another app, locking the screen or hiding the page stops updates. Resume sharing manually. Only one order per page can share at a time. Stop or completion clears the last point. Interrupted sessions can leave the last point stored but the API suppresses it after 90 seconds. No route history is recorded.

Buyers open Delivery orders to see the latest driver pin and approximate ETA. For pinned destinations, the estimate uses straight-line distance × 1.3 at 25 km/h rounded up to whole minutes, without traffic or stop data. Refresh interval is 20 seconds.
