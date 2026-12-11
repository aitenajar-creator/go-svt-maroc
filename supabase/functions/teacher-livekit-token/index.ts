import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { RoomServiceClient } from "npm:livekit-server-sdk@2.13.3";

const COMMUNITY_MODE = true;
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: cors });
const enc = (v: Uint8Array) => btoa(String.fromCharCode(...v)).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
const utf8 = (v: string) => new TextEncoder().encode(v);
async function sha256(value: string) {
  return enc(new Uint8Array(await crypto.subtle.digest("SHA-256", utf8(value))));
}
function randomCode() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(10));
  return Array.from(bytes, b => alphabet[b % alphabet.length]).join("");
}
async function liveKitJwt(apiKey: string, apiSecret: string, identity: string, room: string, name: string) {
  const now = Math.floor(Date.now() / 1000);
  const header = enc(utf8(JSON.stringify({ alg: "HS256", typ: "JWT" })));
  const payload = enc(utf8(JSON.stringify({
    iss: apiKey, sub: identity, name, nbf: now - 5, iat: now, exp: now + 2 * 60 * 60,
    video: { roomJoin: true, room, canPublish: true, canSubscribe: true, canPublishData: true }
  })));
  const input = header + "." + payload;
  const key = await crypto.subtle.importKey("raw", utf8(apiSecret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const signature = new Uint8Array(await crypto.subtle.sign("HMAC", key, utf8(input)));
  return input + "." + enc(signature);
}

Deno.serve(async (req: Request) => {
async function notifyMeetingRecipients(admin: any, session: any, userIds: string[], notificationType: string) {
  if (!userIds.length) return;
  const rows = userIds.map(userId => ({ user_id: userId, notification_type: notificationType,
    title: notificationType === "meeting_started" ? "بدأ الاجتماع المباشر" : "دعوة إلى اجتماع مباشر",
    message: notificationType === "meeting_started" ? ("بدأ الآن الاجتماع: " + session.title) : ("تمت دعوتك إلى: " + session.title),
    entity_id: session.id, payload: { sessionId: session.id, status: session.status } }));
  const { error } = await admin.from("user_notifications").upsert(rows, { onConflict: "user_id,notification_type,entity_id", ignoreDuplicates: true });
  if (error) throw error;
}

  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return reply({ error: "Method not allowed" }, 405);
  const auth = req.headers.get("Authorization") || "";
  if (!auth.startsWith("Bearer ")) return reply({ error: "Authentication required" }, 401);
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const livekitUrl = Deno.env.get("LIVEKIT_URL");
  const livekitKey = Deno.env.get("LIVEKIT_API_KEY");
  const livekitSecret = Deno.env.get("LIVEKIT_API_SECRET");
  if (!supabaseUrl || !anonKey || !serviceKey || !livekitUrl || !livekitKey || !livekitSecret) {
    return reply({ error: "Meeting service is not configured." }, 503);
  }
  try {
    const token = auth.slice(7);
    const userClient = createClient(supabaseUrl, anonKey, { global: { headers: { Authorization: auth } }, auth: { persistSession: false, autoRefreshToken: false } });
    const { data: authData, error: authError } = await userClient.auth.getUser(token);
    const user = authData?.user;
    if (authError || !user) return reply({ error: "Invalid session." }, 401);
    const admin = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
    let participantName = "";
    if (COMMUNITY_MODE) {
      const { data: memberProfile, error: memberProfileError } = await admin.from("teacher_community_members")
        .select("display_name").eq("user_id", user.id).maybeSingle();
      if (memberProfileError) throw memberProfileError;
      participantName = String(memberProfile?.display_name || "");
    } else {
      const { data: profile, error: profileError } = await admin.from("profiles")
        .select("display_name").eq("id", user.id).maybeSingle();
      if (profileError) throw profileError;
      participantName = String(profile?.display_name || "");
    }
    participantName = participantName.trim().slice(0, 80)
      || String(user.user_metadata?.full_name || user.user_metadata?.name || user.email?.split("@")[0] || "مشارك").trim().slice(0, 80)
      || "مشارك";
    let approved = false;
    let isAdmin = false;
    if (COMMUNITY_MODE) {
      const [{ data: member, error: memberError }, { data: adminRow, error: adminError }] = await Promise.all([
        admin.from("teacher_community_members").select("status").eq("user_id", user.id).maybeSingle(),
        admin.from("teacher_community_admins").select("user_id").eq("user_id", user.id).maybeSingle()
      ]);
      if (memberError || adminError) throw memberError || adminError;
      approved = member?.status === "approved";
      isAdmin = !!adminRow;
      if (!approved && !isAdmin) return reply({ error: "An approved teacher-community account is required." }, 403);
    } else {
      const { data: profile, error: profileError } = await admin.from("profiles").select("role").eq("id", user.id).maybeSingle();
      if (profileError) throw profileError;
      isAdmin = profile?.role === "admin";
      approved = profile?.role === "teacher";
    }

    const body = await req.json();
    const action = String(body.action || "");
    if (action === "list-invite-candidates") {
      const sid = String(body.sessionId || "");
      if (!/^[0-9a-f-]{36}$/i.test(sid)) return reply({ error: "A valid session ID is required." }, 400);
      const { data: targetSession, error: targetError } = await admin.from("live_sessions").select("id,created_by,status").eq("id", sid).maybeSingle();
      if (targetError) throw targetError;
      if (!targetSession || (targetSession.created_by !== user.id && !isAdmin)) return reply({ error: "Only the meeting host can choose invitees." }, 403);
      if (targetSession.status !== "live") return reply({ error: "Invitations are closed for this meeting." }, 409);
      let query = admin.from("teacher_community_members").select("user_id,display_name,professional_title,school_name").eq("status", "approved").neq("user_id", user.id).order("display_name").limit(100);
      const search = String(body.search || "").trim().replace(/[,%_]/g, "").slice(0, 60);
      if (search) query = query.ilike("display_name", "%" + search + "%");
      const { data, error } = await query; if (error) throw error;
      return reply({ candidates: (data || []).map((x: any) => ({ userId: x.user_id, displayName: x.display_name, subtitle: [x.professional_title,x.school_name].filter(Boolean).join(" · ") })) });
    }

    if (action === "create") {
      if (!approved && !isAdmin) return reply({ error: "Only an authorized teacher or administrator can host a session." }, 403);
      const title = String(body.title || "").trim().slice(0, 140);
      if (title.length < 3) return reply({ error: "Session title must contain at least 3 characters." }, 400);
      const code = randomCode();
      const id = crypto.randomUUID();
      const roomName = (COMMUNITY_MODE ? "tc-" : "go-") + id.replace(/-/g, "");
      const row: Record<string, unknown> = {
        id, title, room_name: roomName, join_code_hash: await sha256(code),
        created_by: user.id, status: "live", starts_at: new Date().toISOString()
      };
      if (!COMMUNITY_MODE) row.area = body.area === "professional-exam" ? "professional-exam" : "student-space";
      const { error: insertError } = await admin.from("live_sessions").insert(row);
      if (insertError) throw insertError;
      const { error: participantError } = await admin.from("live_session_participants").insert({ session_id: id, user_id: user.id, participant_role: "host" });
      if (participantError) {
        await admin.from("live_sessions").delete().eq("id", id);
        throw participantError;
      }
      const jwt = await liveKitJwt(livekitKey, livekitSecret, user.id, roomName, participantName);
      return reply({ sessionId: id, roomName, joinCode: code, serverUrl: livekitUrl, token: jwt, role: "host" }, 201);
    }
    const sessionId = String(body.sessionId || "");
    if (!/^[0-9a-f-]{36}$/i.test(sessionId)) return reply({ error: "A valid session ID is required." }, 400);
    const sessionFields = COMMUNITY_MODE ? "id,room_name,created_by,status,join_code_hash,title,starts_at" : "id,room_name,created_by,status,join_code_hash,area";
    const { data: session, error: sessionError } = await admin.from("live_sessions").select(sessionFields).eq("id", sessionId).maybeSingle();
    if (sessionError) throw sessionError;
    if (!session) return reply({ error: "This session is not available." }, 404);
    if (action === "send-invites") {
      if (session.created_by !== user.id && !isAdmin) return reply({ error: "Only the meeting host can send invitations." }, 403);
      if (session.status !== "live") return reply({ error: "Invitations are closed for this meeting." }, 409);
      const targets = Array.isArray(body.targetUserIds) ? [...new Set(body.targetUserIds.map((x: unknown) => String(x)))] : [];
      if (!targets.length || targets.length > 100 || targets.some((x: string) => !/^[0-9a-f-]{36}$/i.test(x) || x === user.id)) return reply({ error: "Select between 1 and 100 valid accounts." }, 400);
      const { data: members, error: memberError } = await admin.from("teacher_community_members").select("user_id").eq("status", "approved").in("user_id", targets);
      if (memberError) throw memberError;
      if ((members || []).length !== targets.length) return reply({ error: "Every selected account must be an approved community member." }, 403);
      const { data: prior, error: priorError } = await admin.from("live_session_invitees").select("user_id").eq("session_id", sessionId).in("user_id", targets);
      if (priorError) throw priorError;
      const existing = new Set((prior || []).map((x: any) => x.user_id));
      const { error: inviteError } = await admin.from("live_session_invitees").upsert(targets.map((userId: string) => ({ session_id: sessionId, user_id: userId, invited_by: user.id })), { onConflict: "session_id,user_id", ignoreDuplicates: true });
      if (inviteError) throw inviteError;
      const fresh = targets.filter((id: string) => !existing.has(id));
      await notifyMeetingRecipients(admin, session, fresh, session.status === "live" ? "meeting_started" : "meeting_invitation");
      return reply({ invited: fresh.length, alreadyInvited: targets.length - fresh.length, status: session.status });
    }

    if (action === "leave") {
      const { error } = await admin.from("live_session_participants").update({ left_at: new Date().toISOString() }).eq("session_id", sessionId).eq("user_id", user.id);
      if (error) throw error;
      return reply({ status: "left" });
    }
    if (session.status !== "live") return reply({ error: "This session is not available." }, 404);
    if (action === "moderate") {
      if (session.created_by !== user.id && !isAdmin) return reply({ error: "Only the host or administrator can moderate participants." }, 403);
      const source = String(body.source || "");
      if (source !== "microphone" && source !== "camera") return reply({ error: "A valid media source is required." }, 400);
      const locked = body.locked === true;
      const requestedIdentity = String(body.targetIdentity || "");
      if (requestedIdentity !== "all" && (!/^[0-9a-f-]{36}$/i.test(requestedIdentity) || requestedIdentity === user.id)) {
        return reply({ error: "A valid participant must be selected." }, 400);
      }
      const roomServiceUrl = livekitUrl.replace(/^wss:/, "https:").replace(/^ws:/, "http:");
      const roomService = new RoomServiceClient(roomServiceUrl, livekitKey, livekitSecret);
      const participants = requestedIdentity === "all"
        ? await roomService.listParticipants(session.room_name)
        : [await roomService.getParticipant(session.room_name, requestedIdentity)];
      const sourceCode = source === "microphone" ? 2 : 1; // LiveKit TrackSource: MICROPHONE=2, CAMERA=1
      let changed = 0;
      for (const participant of participants) {
        if (!participant.identity || participant.identity === user.id) continue;
        const current = participant.permission;
        const allowed = current?.canPublishSources?.length ? [...current.canPublishSources] : [1, 2, 3, 4];
        const nextSources = locked
          ? allowed.filter(value => value !== sourceCode)
          : [...new Set([...allowed, sourceCode])];
        await roomService.updateParticipant(session.room_name, participant.identity, {
          permission: {
            canSubscribe: current?.canSubscribe ?? true,
            canPublish: current?.canPublish ?? true,
            canPublishData: current?.canPublishData ?? true,
            canPublishSources: nextSources
          }
        });
        // Locking must stop an already-published track; unlocking must restore it too.
        for (const track of (participant.tracks || [])) {
          if (track.source === sourceCode && Boolean(track.muted) !== locked) {
            await roomService.mutePublishedTrack(session.room_name, participant.identity, track.sid, locked);
          }
        }
        changed++;
      }
      return reply({ status: locked ? "media_locked" : "media_allowed", source, changed });
    }
    if (action === "remove-participant") {
      if (session.created_by !== user.id && !isAdmin) return reply({ error: "Only the host or administrator can remove a participant." }, 403);
      const targetIdentity = String(body.targetIdentity || "");
      if (!/^[0-9a-f-]{36}$/i.test(targetIdentity) || targetIdentity === user.id) return reply({ error: "A valid participant must be selected." }, 400);
      const roomServiceUrl = livekitUrl.replace(/^wss:/, "https:").replace(/^ws:/, "http:");
      const roomService = new RoomServiceClient(roomServiceUrl, livekitKey, livekitSecret);
      await roomService.removeParticipant(session.room_name, targetIdentity);
      const { error } = await admin.from("live_session_participants").update({ left_at: new Date().toISOString() }).eq("session_id", sessionId).eq("user_id", targetIdentity);
      if (error) throw error;
      return reply({ status: "participant_removed" });
    }
    if (action === "end") {
      if (session.created_by !== user.id && !isAdmin) return reply({ error: "Only the host or administrator can end this session." }, 403);
      const roomServiceUrl = livekitUrl.replace(/^wss:/, "https:").replace(/^ws:/, "http:");
      const roomService = new RoomServiceClient(roomServiceUrl, livekitKey, livekitSecret);
      await roomService.deleteRoom(session.room_name);
      const { error } = await admin.from("live_sessions").update({ status: "ended", ended_at: new Date().toISOString() }).eq("id", sessionId).eq("status", "live");
      if (error) throw error;
      await admin.from("live_session_participants").update({ left_at: new Date().toISOString() }).eq("session_id", sessionId).is("left_at", null);
      return reply({ status: "ended" });
    }
    if (action !== "join") return reply({ error: "Unknown action." }, 400);
    if (!COMMUNITY_MODE) {
      const requestedArea = body.area === "professional-exam" ? "professional-exam" : "student-space";
      if (session.area !== requestedArea) return reply({ error: "This invitation belongs to a different GO SVT space. Open the matching space to join." }, 403);
    }
    const suppliedCode = String(body.joinCode || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
    let authorized = session.created_by === user.id || (suppliedCode.length === 10 && await sha256(suppliedCode) === session.join_code_hash);
    if (!authorized) { const { data: invitee, error: inviteError } = await admin.from("live_session_invitees").select("user_id").eq("session_id", sessionId).eq("user_id", user.id).maybeSingle(); if (inviteError) throw inviteError; authorized = !!invitee; }
    if (!authorized) return reply({ error: "You are not invited to this meeting or the session code is invalid." }, 403);
    const { error: participantError } = await admin.from("live_session_participants").upsert({ session_id: sessionId, user_id: user.id, participant_role: session.created_by === user.id ? "host" : "participant", joined_at: new Date().toISOString(), left_at: null });
    if (participantError) throw participantError;
    const jwt = await liveKitJwt(livekitKey, livekitSecret, user.id, session.room_name, participantName);
    return reply({ sessionId, roomName: session.room_name, serverUrl: livekitUrl, token: jwt, role: session.created_by === user.id ? "host" : "participant" });
  } catch (error) {
    console.error("LiveKit token function error", error);
    return reply({ error: "Unable to process the meeting request." }, 500);
  }
});
