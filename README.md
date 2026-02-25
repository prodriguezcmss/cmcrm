# CM CRM

Shopify-based CRM for sales reps.

## Features

- Staff-authenticated CRM at `/staff/crm`
- Search Shopify customers and companies
- View customer profile and recent orders
- Add internal notes
- Schedule appointments
- Create Draft Order quotes and track lifecycle (`quote -> invoiced -> shipped`)

## Run locally

1. Install dependencies: `npm install`
2. Copy env file: `cp .env.example .env`
3. Fill required env vars
4. Start: `npm run dev`
5. Open: `http://localhost:3000`

## Required env vars

- `SHOPIFY_SHOP`
- `SHOPIFY_ACCESS_TOKEN` or OAuth install flow
- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY`
- `STAFF_AUTH_SECRET`
- `STAFF_LOGIN_PIN`

## Setup

- CRM DB and scope setup guide: `docs/crm-setup.md`
