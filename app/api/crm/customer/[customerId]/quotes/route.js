import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import {
  cleanCustomerId,
  cleanText,
  requireStaffSession,
  resolveShopifyAdminConfig
} from "@/lib/crm";
import { shopifyGraphQL } from "@/lib/shopify";

export const dynamic = "force-dynamic";

function normalizeLineItems(items = []) {
  if (!Array.isArray(items)) return [];

  return items
    .map((item) => {
      const title = cleanText(item?.title, 120);
      const quantity = Math.max(1, Math.min(999, Number(item?.quantity) || 1));
      const unitPrice = Number(item?.unitPrice);

      if (!title || !Number.isFinite(unitPrice) || unitPrice < 0) {
        return null;
      }

      return {
        title,
        quantity,
        originalUnitPrice: Number(unitPrice.toFixed(2))
      };
    })
    .filter(Boolean)
    .slice(0, 30);
}

export async function POST(request, { params }) {
  const auth = requireStaffSession(request);
  if (!auth.ok) return auth.response;

  const ip = getClientIp(request);
  const rateLimit = checkRateLimit({
    namespace: "crm-create-quote",
    key: ip,
    maxRequests: 40,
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

  const body = await request.json().catch(() => ({}));
  const note = cleanText(body?.note, 1000);
  const companyId = String(body?.companyId || "").trim() || null;
  const lineItems = normalizeLineItems(body?.lineItems || []);

  if (!lineItems.length) {
    return Response.json({ ok: false, error: "At least one valid quote line item is required" }, { status: 400 });
  }

  const configResult = await resolveShopifyAdminConfig();
  if (!configResult.ok) {
    return Response.json({ ok: false, error: configResult.error }, { status: 400 });
  }

  const mutation = `
    mutation CreateDraftOrder($input: DraftOrderInput!) {
      draftOrderCreate(input: $input) {
        draftOrder {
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
        userErrors {
          field
          message
        }
      }
    }
  `;

  const input = {
    customerId,
    lineItems,
    note: note || undefined
  };

  const draftOrderResult = await shopifyGraphQL(
    mutation,
    { input },
    configResult.config
  );

  const userErrors = draftOrderResult?.data?.draftOrderCreate?.userErrors || [];
  const createdDraftOrder = draftOrderResult?.data?.draftOrderCreate?.draftOrder || null;

  if (userErrors.length || !createdDraftOrder) {
    const message = userErrors[0]?.message || "Failed to create draft order";
    return Response.json(
      {
        ok: false,
        error: message,
        errors: userErrors
      },
      { status: 400 }
    );
  }

  const supabase = configResult.supabase;
  let quote = null;

  if (supabase) {
    const payload = {
      customer_id: customerId,
      company_id: companyId,
      staff_id: auth.session.staffId,
      draft_order_id: createdDraftOrder.id,
      draft_order_name: createdDraftOrder.name,
      status: createdDraftOrder.order ? "invoiced" : "quote",
      invoice_url: createdDraftOrder.invoiceUrl || null,
      total_amount: createdDraftOrder.totalPriceSet?.shopMoney?.amount || null,
      currency_code: createdDraftOrder.totalPriceSet?.shopMoney?.currencyCode || null,
      order_id: createdDraftOrder.order?.id || null
    };

    const { data, error } = await supabase
      .from("crm_quotes")
      .insert(payload)
      .select(
        "id,customer_id,company_id,staff_id,draft_order_id,draft_order_name,status,invoice_url,total_amount,currency_code,order_id,created_at,updated_at"
      )
      .single();

    if (error) {
      return Response.json({ ok: false, error: "Draft order created but CRM save failed" }, { status: 500 });
    }

    quote = data || null;
  }

  return Response.json({
    ok: true,
    quote,
    draftOrder: {
      id: createdDraftOrder.id,
      name: createdDraftOrder.name,
      status: createdDraftOrder.status,
      invoiceUrl: createdDraftOrder.invoiceUrl,
      totalAmount: createdDraftOrder.totalPriceSet?.shopMoney?.amount || null,
      currencyCode: createdDraftOrder.totalPriceSet?.shopMoney?.currencyCode || null,
      orderId: createdDraftOrder.order?.id || null,
      financialStatus: createdDraftOrder.order?.displayFinancialStatus || null,
      fulfillmentStatus: createdDraftOrder.order?.displayFulfillmentStatus || null
    }
  });
}
