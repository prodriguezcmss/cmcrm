import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import {
  customerDisplayName,
  requireStaffSession,
  resolveShopifyAdminConfig
} from "@/lib/crm";
import { fetchCompanies, shopifyGraphQL } from "@/lib/shopify";

export const dynamic = "force-dynamic";

function normalizeCustomers(edges = []) {
  return edges
    .map((edge) => edge?.node)
    .filter(Boolean)
    .map((customer) => ({
      id: customer.id,
      name: customerDisplayName(customer),
      firstName: customer.firstName || "",
      lastName: customer.lastName || "",
      email: customer.email || "",
      phone: customer.phone || "",
      updatedAt: customer.updatedAt,
      companies: (customer.companyContactProfiles?.edges || [])
        .map((companyEdge) => companyEdge?.node?.company)
        .filter(Boolean)
        .map((company) => ({ id: company.id, name: company.name || "" }))
    }));
}

function normalizeCompanies(edges = [], query = "") {
  const needle = String(query || "").trim().toLowerCase();

  return edges
    .map((edge) => edge?.node)
    .filter(Boolean)
    .map((company) => ({
      id: company.id,
      name: company.name || "",
      updatedAt: company.updatedAt
    }))
    .filter((company) => {
      if (!needle) return true;
      return company.name.toLowerCase().includes(needle);
    })
    .slice(0, 20);
}

export async function GET(request) {
  const auth = requireStaffSession(request);
  if (!auth.ok) return auth.response;

  const ip = getClientIp(request);
  const rateLimit = checkRateLimit({
    namespace: "crm-search",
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

  const queryValue = request.nextUrl.searchParams.get("q") || "";
  const q = String(queryValue).trim().slice(0, 120);
  if (q.length < 2) {
    return Response.json({ ok: true, customers: [], companies: [] });
  }

  const configResult = await resolveShopifyAdminConfig();
  if (!configResult.ok) {
    return Response.json({ ok: false, error: configResult.error }, { status: 400 });
  }

  const customerQuery = `
    query CustomerSearch($first: Int!, $query: String!) {
      customers(first: $first, query: $query) {
        edges {
          node {
            id
            firstName
            lastName
            email
            phone
            updatedAt
            companyContactProfiles(first: 3) {
              edges {
                node {
                  company {
                    id
                    name
                  }
                }
              }
            }
          }
        }
      }
    }
  `;

  const [customersResponse, companiesResponse] = await Promise.all([
    shopifyGraphQL(customerQuery, { first: 20, query: q }, configResult.config),
    fetchCompanies(100, configResult.config)
  ]);

  const customers = normalizeCustomers(customersResponse?.data?.customers?.edges || []);
  const companies = normalizeCompanies(companiesResponse?.data?.companies?.edges || [], q);

  return Response.json({
    ok: true,
    customers,
    companies,
    errors: {
      customers: customersResponse?.errors || null,
      companies: companiesResponse?.errors || null
    }
  });
}
