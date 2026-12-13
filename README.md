# Terracotta Restaurant Reservations

Angular 22 and Bootstrap 5 are used for the responsive reservation interface, including Bootstrap CSS and JavaScript components.

Optional integrations are configured through environment variables:

- Stripe checkout and webhook payment status
- SMTP email confirmations
- Twilio SMS confirmations
- Downloadable `.ics` calendar reservations
- Docker and local production deployment

A MEAN restaurant app with guest accounts, reservations, table management, a configurable food menu, and pickup ordering.

## Requirements

- Node.js 22.12 or newer
- MongoDB running locally, or a MongoDB connection string

## Run locally

1. Install the root, server, and client dependencies:

   ```sh
   npm.cmd run install:all
   ```

2. No environment setup is needed for local development. On first start, the API creates a persistent JWT secret and a random admin login in `%LOCALAPPDATA%\TerracottaReservations\server.env` (outside the project folder). MongoDB defaults to `mongodb://127.0.0.1:27017/terracotta`.
3. Start the API and Angular development server:

   ```sh
   npm.cmd run dev
   ```

4. Open `http://localhost:4200`. Sign in with the generated admin email/password in the local config file, or create a guest account.

The API listens on port 5000 by default. On first start, it also creates a sample set of dining-room tables. For a custom or production deployment, configure `JWT_SECRET`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, and optionally `MONGODB_URI` in `server/.env` or the process environment.

### Connect Docker to MongoDB Atlas

1. In MongoDB Atlas, create a database user and allow your current public IP under **Network Access**. Do not use `0.0.0.0/0` for a permanent setup.
2. In your cluster, choose **Connect → Drivers** and copy the Node.js connection string.
3. Open the root `.env` file (copy `.env.example` if needed) and set `MONGODB_URI` to the copied string. Replace `<password>` with the database user's password; URL-encode special characters in the password. Add `/terracotta` before the query string if the URI does not already specify a database.
4. Restart the Docker app with `docker compose up -d --build app`. The API health check at `http://localhost:5000/api/health` should return `"database":"connected"`.

The root `.env` is ignored by Git and must stay private. Docker Compose keeps using its bundled local MongoDB unless `MONGODB_URI` is changed.

## Test

With MongoDB running, use `npm.cmd test` to build the Angular client, run the Angular component tests, and run the API integration tests. The API tests use a uniquely named temporary database and remove it when they finish. To use a non-default MongoDB server for tests, set `MONGODB_TEST_URI` to its connection URI; the test runner still selects and cleans up its own database.

## Included

- Angular standalone components, reactive forms, router guards, and an HTTP interceptor
- Responsive admin overview, reservation status and table assignment, plus table add/edit/status/remove controls
- Reservation search and filters, full reservation editing, completed-booking status, and automatic smallest-fit table assignment
- Previous, current, upcoming and all reservation-history views
- Booking and cancellation confirmation messages
- Bootstrap 5 responsive utilities and a custom responsive desktop/mobile layout
- Live table availability based on today's assigned reservations and a searchable admin customer directory with recent booking details
- Admin menu editor with HTTPS food-photo URLs and availability controls, guest menu search/category filters, and a pickup-order cart
- Starter menu images load from Unsplash; admins can replace them with their own HTTPS image URLs
- Guest order history and cancellation for pending orders; admin order queue and preparation statuses
- Guest registration, sign-in, reservation booking, and personal cancellation controls
- Express API with MongoDB/Mongoose models and JWT-protected routes
- Admin-only reservation status, deletion, menu-management, and table-management endpoints
- Admin-only searchable, editable customer directory and validated reservation editing endpoints backed by MongoDB reservation history
- Server-priced order totals and immutable item/price snapshots; pickup payment is collected at the restaurant

## Project structure

```text
client/
  src/app/
    pages/       Login, admin/customer dashboard, menu, and orders
    services/    Authentication, API access, guards, and interceptor
    shared/      Reservation/table forms, lists, floor layout, sidebar
    models.ts    Shared frontend data types
  public/        Static assets
server/
  src/
    middleware/  JWT authentication and role checks
    models/      User, reservation, table, menu item, and order schemas
    routes/      Authentication, reservations, tables, menu, and orders API
    index.js     Express app, MongoDB connection, seed data, SPA hosting
  test/          Isolated API integration tests
  .env.example   Environment variable template
```

## Application URLs

- `http://localhost:4200` — Angular development frontend
- `http://localhost:5000` — API and, after building the client, the frontend
- `http://localhost:5000/api/health` — API health check
- `/menu` and `/orders` — guest menu and pickup-order history (sign-in required)
- `/admin/menu` and `/admin/orders` — menu editor and restaurant order queue
- `/admin/customers` — searchable guest directory and customer contact management

Guest accounts are created from the login page. The development admin account is generated on first API startup; its email and password are stored locally in `%LOCALAPPDATA%\TerracottaReservations\server.env`. Keep that file private. The database is seeded with six sample dining-room tables when it is empty.

The database also receives a starter menu when no menu items exist. Admins can update prices and mark dishes sold out; order prices are always recalculated by the API and saved with the ordered item names. Orders are pickup-only and payable at the restaurant; connecting a real payment provider requires merchant credentials and is intentionally not simulated.
