import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import {
  cleanCustomerId,
  cleanText,
  requireStaffSession
} from "@/lib/crm";
import { getSupabaseServerClient } from "@/lib/supabase";

export const dynamic = "force-dynamic";

export async function POST(request, { params }) {
  const auth = requireStaffSession(request);
  if (!auth.ok) return auth.response;

  const ip = getClientIp(request);
  const rateLimit = checkRateLimit({
    namespace: "crm-add-note",
    key: ip,
    maxRequests: 60,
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
  const note = cleanText(body?.note, 3000);

  if (!note) {
    return Response.json({ ok: false, error: "Note is required" }, { status: 400 });
  }

  const supabase = getSupabaseServerClient();
  if (!supabase) {
    return Response.json({ ok: false, error: "Supabase is not configured" }, { status: 400 });
  }

  const payload = {
    customer_id: customerId,
    staff_id: auth.session.staffId,
    note
  };

  const { data, error } = await supabase
    .from("crm_customer_notes")
    .insert(payload)
    .select("id,customer_id,staff_id,note,created_at")
    .single();

  if (error) {
    return Response.json({ ok: false, error: "Failed to save note" }, { status: 500 });
  }

  return Response.json({ ok: true, note: data });
}
