import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

// Button of the reminder e-mail: /r/<token>. Public (the user may not be signed
// in on this device): marks opened_at once, then redirects to the right page
// (the proxy sends to /connexion?next=… first if needed).

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Only app paths returned by mark_delivery_opened(), never an external URL. */
const SAFE_PATH = /^\/(rappels|vision|semaine)(\?semaine=\d{4}-W\d{2})?$/;

export async function GET(request: NextRequest, { params }: RouteContext<"/r/[token]">) {
  const { token } = await params;
  let path = "/rappels";
  if (UUID.test(token)) {
    const supabase = await createClient();
    const { data } = await supabase.rpc("mark_delivery_opened", { p_token: token });
    if (typeof data === "string" && SAFE_PATH.test(data)) path = data;
  }
  return NextResponse.redirect(new URL(path, request.url), 303);
}
