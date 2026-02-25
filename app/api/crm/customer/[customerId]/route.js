import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import {
  cleanCustomerId,
  customerDisplayName,
  hydrateQuoteLifecycle,
  requireStaffSession,
  resolveShopifyAdminConfig
} from "@/lib/crm";
import { shopifyGraphQL } from "@/lib/shopify";

export const dynamic = "force-dynamic";

function normalizeOrders(edges = []) {
  return edges
    .map((edge) => edge?.node)
    .filter(Boolean)
    .map((order) => ({
      id: order.id,
      name: order.name,
      createdAt: order.createdAt,
      totalAmount: order.currentTotalPriceSet?.shopMoney?.amount || null,
      currencyCode: order.currentTotalPriceSet?.shopMoney?.currencyCode || null,
      financialStatus: order.displayFinancialStatus || null,
      fulfillmentStatus: order.displayFulfillmentStatus || null
    }));
}

export async function GET(request, { params }) {
  const auth = requireStaffSession(request);
  if (!auth.ok) return auth.response;

  const ip = getClientIp(request);
  const rateLimit = checkRateLimit({
    namespace: "crm-customer-detail",
    key: ip,
    maxRequests: 90,
    windowMs: 60 * 1000
  });

  if (!rateLimit.allowed) {
    return Response.json(
      { ok: false, error: "Too many requests. Please wait and try again." },
      {
        status: 429,
        headers: { "Retry-After": String(rateLimit.retryAfterSeconds) }
      }
    );
  }

  const customerId = cleanCustomerId(params?.customerId);
  if (!customerId) {
    return Response.json({ ok: false, error: "Invalid customer id" }, { status: 400 });
  }

  const configResult = await resolveShopifyAdminConfig();
  if (!configResult.ok) {
    return Response.json({ ok: false, error: configResult.error }, { status: 400 });
  }

  const customerQuery = `
    query CustomerDetail($id: ID!) {
      customer(id: $id) {
        id
        firstName
        lastName
        email
        phone
        createdAt
        updatedAt
        note
        tags
        companyContactProfiles(first: 5) {
          edges {
            node {
              company {
                id
                name
              }
            }
          }
        }
        orders(first: 10, reverse: true, sortKey: PROCESSED_AT) {
          edges {
            node {
              id
              name
              createdAt
              displayFinancialStatus
              displayFulfillmentStatus
              currentTotalPriceSet {
                shopMoney {
                  amount
                  currencyCode
                }
              }
            }
          }
        }
      }
    }
  `;

  const customerResponse = await shopifyGraphQL(
    customerQuery,
    { id: customerId },
    configResult.config
  );

  const customer = customerResponse?.data?.customer || null;
  if (!customer) {
    return Response.json({ ok: false, error: "Customer not found" }, { status: 404 });
  }

  const supabase = configResult.supabase;
  let notes = [];
  let appointments = [];
  let quotes = [];

  if (supabase) {
    const [notesResult, appointmentsResult, quotesResult] = await Promise.all([
      supabase
        .from("crm_customer_notes")
        .select("id,customer_id,staff_id,note,created_at")
        .eq("customer_id", customerId)
        .order("created_at", { ascending: false })
        .limit(100),
      supabase
        .from("crm_customer_appointments")
        .select("id,customer_id,staff_id,title,appointment_at,duration_minutes,status,notes,created_at")
        .eq("customer_id", customerId)
        .order("appointment_at", { ascending: true })
        .limit(100),
      supabase
        .from("crm_quotes")
        .select(
          "id,customer_id,company_id,staff_id,draft_order_id,draft_order_name,status,invoice_url,total_amount,currency_code,order_id,created_at,updated_at"
        )
        .eq("customer_id", customerId)
        .order("created_at", { ascending: false })
        .limit(100)
    ]);

    notes = Array.isArray(notesResult.data) ? notesResult.data : [];
    appointments = Array.isArray(appointmentsResult.data) ? appointmentsResult.data : [];
    quotes = Array.isArray(quotesResult.data) ? quotesResult.data : [];
  }

  const quotesWithLifecycle = await hydrateQuoteLifecycle(quotes, configResult.config);

  return Response.json({
    ok: true,
    customer: {
      id: customer.id,
      name: customerDisplayName(customer),
      firstName: customer.firstName || "",
      lastName: customer.lastName || "",
      email: customer.email || "",
      phone: customer.phone || "",
      note: customer.note || "",
      tags: Array.isArray(customer.tags) ? customer.tags : [],
      companies: (customer.companyContactProfiles?.edges || [])
        .map((edge) => edge?.node?.company)
        .filter(Boolean)
        .map((company) => ({ id: company.id, name: company.name || "" })),
      orders: normalizeOrders(customer.orders?.edges || []),
      createdAt: customer.createdAt,
      updatedAt: customer.updatedAt
    },
    crm: {
      notes,
      appointments,
      quotes: quotesWithLifecycle
    },
    errors: {
      customer: customerResponse?.errors || null
    }
  });
}
