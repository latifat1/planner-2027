import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

/**
 * Target of the confirmation e-mail link (PKCE flow): exchanges the `code`
 * for a session, then sends the user to the app.
 */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get("code");

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(`${origin}/accueil`);
  }

  return NextResponse.redirect(`${origin}/connexion?erreur=confirmation`);
}
