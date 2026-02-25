# Sales CRM setup (Shopify + Supabase)

This app now includes a staff-facing CRM at `/staff/crm` with:

- Shopify customer/company lookup
- Customer notes
- Appointment scheduling
- Draft order quote creation (Shopify Draft Orders)
- Quote lifecycle tracking (`quote -> invoiced -> shipped`)

## 1) Shopify Admin API scopes

Ensure your app install has these scopes:

- `read_customers`
- `read_companies`
- `write_draft_orders`
- `read_draft_orders`
- `read_orders`

If your store is B2B-heavy, keep `read_companies` enabled for company lookup.

## 2) Supabase tables

Run this SQL in Supabase:

```sql
create table if not exists crm_customer_notes (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  customer_id text not null,
  staff_id text not null,
  note text not null
);

create index if not exists crm_customer_notes_customer_idx
  on crm_customer_notes (customer_id, created_at desc);

create table if not exists crm_customer_appointments (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  customer_id text not null,
  staff_id text not null,
  title text not null,
  appointment_at timestamptz not null,
  duration_minutes integer not null default 30,
  status text not null default 'scheduled',
  notes text
);

create index if not exists crm_customer_appointments_customer_idx
  on crm_customer_appointments (customer_id, appointment_at asc);

create table if not exists crm_quotes (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  customer_id text not null,
  company_id text,
  staff_id text not null,
  draft_order_id text not null unique,
  draft_order_name text,
  status text not null default 'quote',
  invoice_url text,
  total_amount numeric,
  currency_code text,
  order_id text
);

create index if not exists crm_quotes_customer_idx
  on crm_quotes (customer_id, created_at desc);

create or replace function set_updated_at()
returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

drop trigger if exists crm_quotes_set_updated_at on crm_quotes;
create trigger crm_quotes_set_updated_at
before update on crm_quotes
for each row execute procedure set_updated_at();
```

## 3) Required env vars

- `SHOPIFY_SHOP`
- `SHOPIFY_ACCESS_TOKEN` (or OAuth install flow + `shop_tokens` table already used by this app)
- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY`
- `STAFF_AUTH_SECRET`
- `STAFF_LOGIN_PIN`

## 4) Access flow

1. Visit `/staff/crm`
2. Sign in with staff ID + PIN
3. Search customer
4. Add note / appointment / quote
5. Quote status auto-derives from Shopify Draft Order + linked Order state
