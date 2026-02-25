import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import {
  cleanCustomerId,
  cleanText,
  requireStaffSession
} from "@/lib/crm";
import { getSupabaseServerClient } from "@/lib/supabase";

export const dynamic = "force-dynamic";

function normalizeDuration(value) {
  const minutes = Number(value);
  if (!Number.isFinite(minutes)) return 30;
  return Math.min(8 * 60, Math.max(5, Math.round(minutes)));
}

export async function POST(request, { params }) {
  const auth = requireStaffSession(request);
  if (!auth.ok) return auth.response;

  const ip = getClientIp(request);
  const rateLimit = checkRateLimit({
    namespace: "crm-add-appointment",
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
  const title = cleanText(body?.title, 140);
  const appointmentAt = String(body?.appointmentAt || "").trim();
  const notes = cleanText(body?.notes, 2000);
  const durationMinutes = normalizeDuration(body?.durationMinutes);

  if (!title) {
    return Response.json({ ok: false, error: "Appointment title is required" }, { status: 400 });
  }

  if (!appointmentAt || Number.isNaN(Date.parse(appointmentAt))) {
    return Response.json({ ok: false, error: "Valid appointment date/time is required" }, { status: 400 });
  }

  const supabase = getSupabaseServerClient();
  if (!supabase) {
    return Response.json({ ok: false, error: "Supabase is not configured" }, { status: 400 });
  }

  const payload = {
    customer_id: customerId,
    staff_id: auth.session.staffId,
    title,
    appointment_at: new Date(appointmentAt).toISOString(),
    duration_minutes: durationMinutes,
    status: "scheduled",
    notes: notes || null
  };

  const { data, error } = await supabase
    .from("crm_customer_appointments")
    .insert(payload)
    .select("id,customer_id,staff_id,title,appointment_at,duration_minutes,status,notes,created_at")
    .single();

  if (error) {
    return Response.json({ ok: false, error: "Failed to save appointment" }, { status: 500 });
  }

  return Response.json({ ok: true, appointment: data });
}
