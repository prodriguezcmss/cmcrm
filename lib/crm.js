import { getShopifyConfig, shopifyGraphQL } from "@/lib/shopify";
import { getSupabaseServerClient } from "@/lib/supabase";
import { getStaffSessionFromRequest } from "@/lib/staff-auth";

export function requireStaffSession(request) {
  const session = getStaffSessionFromRequest(request);
  if (!session) {
    return {
      ok: false,
      response: Response.json({ ok: false, error: "Unauthorized" }, { status: 401 })
    };
  }

  return { ok: true, session };
}

export async function resolveShopifyAdminConfig() {
  let shop = String(process.env.SHOPIFY_SHOP || "").trim().toLowerCase();
  let token = String(process.env.SHOPIFY_ACCESS_TOKEN || "").trim();
  const supabase = getSupabaseServerClient();

  if ((!shop || !token) && supabase) {
    let query = supabase
      .from("shop_tokens")
      .select("shop,access_token,installed_at")
      .order("installed_at", { ascending: false })
      .limit(1);

    if (shop) {
      query = query.eq("shop", shop);
    }

    const { data } = await query;
    const row = Array.isArray(data) ? data[0] : null;

    if (row) {
      if (!shop) shop = String(row.shop || "").trim().toLowerCase();
      if (!token) token = String(row.access_token || "").trim();
    }
  }

  const config = getShopifyConfig({ shop: shop || null, token: token || null });
  if (!config) {
    return { ok: false, error: "Missing Shopify credentials" };
  }

  return { ok: true, config, supabase };
}

export function cleanText(value, maxLength = 2000) {
  return String(value || "").trim().replace(/\s+/g, " ").slice(0, maxLength);
}

export function cleanCustomerId(value) {
  let decoded = "";
  try {
    decoded = decodeURIComponent(String(value || "").trim());
  } catch {
    return "";
  }

  if (!decoded.startsWith("gid://shopify/Customer/")) {
    return "";
  }
  return decoded;
}

export function customerDisplayName(customer) {
  const first = String(customer?.firstName || "").trim();
  const last = String(customer?.lastName || "").trim();
  const full = `${first} ${last}`.trim();
  return full || String(customer?.email || customer?.phone || "Customer");
}

function normalizeLifecycleFromDraftNode(node) {
  const order = node?.order;
  if (!order) return "quote";

  const fulfillment = String(order.displayFulfillmentStatus || "").toUpperCase();
  if (fulfillment.includes("FULFILLED")) {
    return "shipped";
  }

  return "invoiced";
}

export async function hydrateQuoteLifecycle(quoteRows = [], config) {
  if (!Array.isArray(quoteRows) || quoteRows.length === 0) return [];

  const ids = quoteRows
    .map((quote) => String(quote.draft_order_id || "").trim())
    .filter(Boolean);

  if (!ids.length) {
    return quoteRows.map((quote) => ({
      ...quote,
      lifecycleStage: quote.status || "quote"
    }));
  }

  const query = `
    query DraftNodes($ids: [ID!]!) {
      nodes(ids: $ids) {
        ... on DraftOrder {
          id
          name
          status
          invoiceUrl
          totalPriceSet {
            shopMoney {
              amount
              currencyCode
            }
          }
          order {
            id
            name
            displayFinancialStatus
            displayFulfillmentStatus
          }
        }
      }
    }
  `;

  const { data } = await shopifyGraphQL(query, { ids }, config);
  const nodes = Array.isArray(data?.nodes) ? data.nodes : [];
  const nodeById = new Map(nodes.filter(Boolean).map((node) => [node.id, node]));

  return quoteRows.map((quote) => {
    const node = nodeById.get(quote.draft_order_id) || null;
    const lifecycleStage = node ? normalizeLifecycleFromDraftNode(node) : quote.status || "quote";

    return {
      ...quote,
      lifecycleStage,
      shopify: node
        ? {
            draftOrderName: node.name,
            draftOrderStatus: node.status,
            invoiceUrl: node.invoiceUrl,
            totalAmount: node.totalPriceSet?.shopMoney?.amount || null,
            currencyCode: node.totalPriceSet?.shopMoney?.currencyCode || null,
            orderId: node.order?.id || null,
            orderName: node.order?.name || null,
            financialStatus: node.order?.displayFinancialStatus || null,
            fulfillmentStatus: node.order?.displayFulfillmentStatus || null
          }
        : null
    };
  });
}
