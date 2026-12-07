import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const cors = {
  "Access-Control-Allow-Origin": "https://gosvtmaroc.com",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: cors });

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return reply({ error: "Method not allowed" }, 405);

  const authorization = req.headers.get("Authorization") || "";
  if (!authorization.startsWith("Bearer ")) return reply({ error: "Authentication required." }, 401);

  const url = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !anonKey || !serviceKey) return reply({ error: "Teacher invitation service is not configured." }, 503);

  try {
    const token = authorization.slice(7);
    const userClient = createClient(url, anonKey, {
      global: { headers: { Authorization: authorization } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: authData, error: authError } = await userClient.auth.getUser(token);
    const user = authData?.user;
    if (authError || !user) return reply({ error: "Invalid session." }, 401);

    const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data: actor, error: actorError } = await admin.from("profiles").select("role").eq("id", user.id).maybeSingle();
    if (actorError) throw actorError;
    if (actor?.role !== "admin") return reply({ error: "Only the site administrator can invite tutoring teachers." }, 403);

    const body = await req.json();
    const email = String(body.email || "").trim().toLowerCase();
    const displayName = String(body.displayName || "").trim().replace(/\s+/g, " ").slice(0, 120);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
      return reply({ error: "Enter a valid teacher email address." }, 400);
    }
    if (displayName.length < 2) return reply({ error: "Teacher name must contain at least two characters." }, 400);

    const { data: users, error: usersError } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
    if (usersError) throw usersError;
    const existing = (users?.users || []).find((candidate) => candidate.email?.toLowerCase() === email);
    if (existing) {
      const { data: profile, error: profileError } = await admin.from("profiles").select("role").eq("id", existing.id).maybeSingle();
      if (profileError) throw profileError;
      if (profile?.role === "teacher") return reply({ status: "already_teacher", message: "This account is already an approved teacher." });
      return reply({ error: "This email already belongs to an existing account. Use a separate email for a teacher account; student accounts are not converted automatically." }, 409);
    }

    const { data: invite, error: inviteError } = await admin.auth.admin.inviteUserByEmail(email, {
      data: { display_name: displayName, tutoring_teacher_invite: true },
      redirectTo: "https://gosvtmaroc.com/",
    });
    if (inviteError || !invite.user) throw inviteError || new Error("Teacher invitation did not return a user.");

    const { data: profile, error: readProfileError } = await admin.from("profiles").select("id").eq("id", invite.user.id).maybeSingle();
    if (readProfileError) throw readProfileError;
    const profileWrite = profile
      ? await admin.from("profiles").update({ display_name: displayName, role: "teacher" }).eq("id", invite.user.id)
      : await admin.from("profiles").insert({ id: invite.user.id, display_name: displayName, role: "teacher" });
    if (profileWrite.error) {
      return reply({ error: "The invitation email was sent, but the teacher profile could not be activated. Contact the site administrator before retrying.", invitationSent: true }, 500);
    }

    return reply({ status: "invited", teacherId: invite.user.id, email, displayName }, 201);
  } catch (error) {
    console.error("[admin-invite-tutoring-teacher]", error);
    return reply({ error: error instanceof Error ? error.message : "Teacher invitation failed." }, 500);
  }
});
