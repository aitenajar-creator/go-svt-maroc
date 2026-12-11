import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { RoomServiceClient } from "npm:livekit-server-sdk@2.13.3";

const COMMUNITY_MODE = false;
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
  const when = session.starts_at ? new Date(session.starts_at).toLocaleString("ar-MA") : "";
  const rows = userIds.map(userId => ({ user_id: userId, notification_type: notificationType,
    title: notificationType === "meeting_started" ? "بدأ الاجتماع المباشر" : "دعوة إلى اجتماع مباشر",
    message: notificationType === "meeting_started" ? ("بدأ الآن الاجتماع: " + session.title) : ("تمت دعوتك إلى: " + session.title + (when ? " · " + when : "")),
    entity_id: session.id, payload: { sessionId: session.id, status: session.status, area: session.area || null } }));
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
      const { data: targetSession, error: targetError } = await admin.from("live_sessions").select("id,created_by,status,session_kind,area,school_id,class_id,teacher_assignment_id,tutoring_course_id,study_level,study_track").eq("id", sid).maybeSingle();
      if (targetError) throw targetError;
      if (!targetSession || (targetSession.created_by !== user.id && !isAdmin)) return reply({ error: "Only the meeting host can choose invitees." }, 403);
      if (!["scheduled", "live"].includes(targetSession.status)) return reply({ error: "Invitations are closed for this meeting." }, 409);
      let candidates: any[] = [];
      if (targetSession.session_kind === "class_lesson" && targetSession.school_id && targetSession.class_id) {
        const { data: activeAssignment, error: assignmentError } = await admin.from("school_teacher_assignments").select("id").eq("id", targetSession.teacher_assignment_id).eq("teacher_id", targetSession.created_by).eq("school_id", targetSession.school_id).eq("class_id", targetSession.class_id).eq("status", "active").maybeSingle();
        if (assignmentError) throw assignmentError;
        const { data: teacherMembership, error: membershipError } = await admin.from("school_memberships").select("id").eq("school_id", targetSession.school_id).eq("user_id", targetSession.created_by).eq("role", "teacher").eq("status", "active").maybeSingle();
        if (membershipError) throw membershipError;
        if (!activeAssignment || !teacherMembership) return reply({ error: "The class teacher assignment or membership is no longer active." }, 403);
        const { data: roster, error } = await admin.from("school_class_members").select("student_id").eq("school_id", targetSession.school_id).eq("class_id", targetSession.class_id).eq("status", "active").limit(500);
        if (error) throw error;
        const ids = [...new Set((roster || []).map((x: any) => x.student_id).filter((x: string) => x !== user.id))];
        if (ids.length) { const p = await admin.from("profiles").select("id,display_name").in("id", ids).order("display_name").limit(500); if (p.error) throw p.error; candidates = (p.data || []).map((x: any) => ({ userId: x.id, displayName: x.display_name })); }
      } else if (targetSession.session_kind === "private_tutoring" && targetSession.tutoring_course_id) {
        const { data: enrolled, error } = await admin.from("tutoring_enrollments").select("student_id").eq("course_id", targetSession.tutoring_course_id).eq("status", "active").limit(500);
        if (error) throw error;
        const ids = [...new Set((enrolled || []).map((x: any) => x.student_id).filter((x: string) => x !== user.id))];
        if (ids.length) { let p = admin.from("profiles").select("id,display_name").in("id", ids).order("display_name").limit(500); const search = String(body.search || "").trim().replace(/[,%_]/g, "").slice(0, 60); if (search) p = p.ilike("display_name", "%" + search + "%"); const result = await p; if (result.error) throw result.error; candidates = (result.data || []).map((x: any) => ({ userId: x.id, displayName: x.display_name })); }
      } else {
        const role = targetSession.area === "professional-exam" ? "teacher" : "student";
        let query = admin.from("profiles").select("id,display_name").eq("role", role).neq("id", user.id).order("display_name").limit(100);
        const search = String(body.search || "").trim().replace(/[,%_]/g, "").slice(0, 60);
        if (search) query = query.ilike("display_name", "%" + search + "%");
        const p = await query; if (p.error) throw p.error;
        candidates = (p.data || []).map((x: any) => ({ userId: x.id, displayName: x.display_name }));
        if (role === "student" && targetSession.study_level && targetSession.study_track && candidates.length) {
          const { data: academic, error: academicError } = await admin.from("student_academic_profiles").select("student_id").eq("study_level", targetSession.study_level).eq("study_track", targetSession.study_track).in("student_id", candidates.map((x: any) => x.userId));
          if (academicError) throw academicError;
          const allowed = new Set((academic || []).map((x: any) => x.student_id));
          candidates = candidates.filter((x: any) => allowed.has(x.userId));
        }
      }
      return reply({ candidates });
    }




    if (action === "list-my-tutoring-sessions") {
      if (COMMUNITY_MODE || isAdmin || approved) return reply({ error: "This action is available to student accounts only." }, 403);
      const { data: studentProfile, error: studentProfileError } = await admin.from("profiles").select("role").eq("id", user.id).maybeSingle();
      if (studentProfileError) throw studentProfileError;
      if (studentProfile?.role !== "student") return reply({ error: "A student account is required." }, 403);
      const { data: enrollments, error: enrollmentError } = await admin.from("tutoring_enrollments")
        .select("course_id,status,activated_at").eq("student_id", user.id)
        .in("status", ["active","completed"]).order("activated_at", { ascending: false }).limit(100);
      if (enrollmentError) throw enrollmentError;
      const courseIds = [...new Set((enrollments || []).map((x: any) => x.course_id))];
      if (!courseIds.length) return reply({ courses: [], sessions: [] });
      const { data: courses, error: courseError } = await admin.from("tutoring_courses")
        .select("id,title,teacher_label,study_level,study_track,subject_id,status")
        .in("id", courseIds).limit(100);
      if (courseError) throw courseError;
      const { data: sessions, error: sessionError } = await admin.from("live_sessions")
        .select("id,tutoring_course_id,title,description,starts_at,status,duration_minutes,session_kind")
        .in("tutoring_course_id", courseIds).eq("session_kind", "private_tutoring")
        .in("status", ["scheduled","live","ended","cancelled"])
        .order("starts_at", { ascending: true }).limit(300);
      if (sessionError) throw sessionError;
      const sessionIds = (sessions || []).map((x: any) => x.id);
      let attendance: any[] = [];
      if (sessionIds.length) {
        const { data, error } = await admin.from("tutoring_session_attendance")
          .select("session_id,attendance_status").eq("student_id", user.id).in("session_id", sessionIds);
        if (error) throw error;
        attendance = data || [];
      }
      const attendanceMap = new Map(attendance.map((x: any) => [x.session_id, x.attendance_status]));
      let reviews: any[] = [];
      if (sessionIds.length) {
        const { data, error } = await admin.from("tutoring_session_reviews")
          .select("session_id,rating,comment").eq("student_id", user.id).in("session_id", sessionIds);
        if (error) throw error;
        reviews = data || [];
      }
      const reviewMap = new Map(reviews.map((x: any) => [x.session_id, x]));
      return reply({
        courses: courses || [],
        sessions: (sessions || []).map((x: any) => ({ ...x, attendance: attendanceMap.get(x.id) || null, review: reviewMap.get(x.id) || null }))
      });
    }

    if (action === "schedule-course-session") {
      if (!approved && !isAdmin) return reply({ error: "An approved tutoring teacher is required." }, 403);
      const courseId = String(body.courseId || "");
      if (!/^[0-9a-f-]{36}$/i.test(courseId)) return reply({ error: "Choose a valid tutoring course." }, 400);
      const { data: course, error: courseError } = await admin.from("tutoring_courses")
        .select("id,teacher_id,title,description,study_level,study_track,session_duration_minutes,session_count,status")
        .eq("id", courseId).maybeSingle();
      if (courseError) throw courseError;
      if (!course) return reply({ error: "Tutoring course not found." }, 404);
      if (!isAdmin && course.teacher_id !== user.id) return reply({ error: "You can schedule sessions only for courses assigned to you." }, 403);
      if (course.status !== "published") return reply({ error: "Only published tutoring courses can be scheduled." }, 409);
      const { count: scheduledCount, error: scheduledCountError } = await admin.from("live_sessions")
        .select("id", { count: "exact", head: true }).eq("tutoring_course_id", course.id)
        .in("status", ["scheduled", "live", "ended"]);
      if (scheduledCountError) throw scheduledCountError;
      if ((scheduledCount || 0) >= Number(course.session_count || 1)) {
        return reply({ error: "The scheduled session limit for this tutoring offer has been reached." }, 409);
      }
      const startsAt = new Date(String(body.startsAt || ""));
      const duration = Number(body.durationMinutes || course.session_duration_minutes || 60);
      if (!Number.isFinite(startsAt.getTime()) || startsAt.getTime() < Date.now() + 5 * 60 * 1000 || startsAt.getTime() > Date.now() + 365 * 86400000) {
        return reply({ error: "Choose a start time at least five minutes from now and within one year." }, 400);
      }
      if (!Number.isInteger(duration) || duration < 15 || duration > 240) return reply({ error: "Duration must be between 15 and 240 minutes." }, 400);
      const { data: enrollments, error: enrollmentError } = await admin.from("tutoring_enrollments")
        .select("student_id").eq("course_id", course.id).eq("status", "active").limit(501);
      if (enrollmentError) throw enrollmentError;
      const studentIds = [...new Set((enrollments || []).map((x: any) => x.student_id))];
      if (!studentIds.length) return reply({ error: "No paid and active students are enrolled in this course yet." }, 409);
      if (studentIds.length > 500) return reply({ error: "This course exceeds the maximum number of invited participants." }, 409);
      const id = crypto.randomUUID();
      const code = randomCode();
      const roomName = "go-" + id.replace(/-/g, "");
      const title = String(body.title || course.title).trim().slice(0, 140);
      const description = String(body.description || course.description || "").trim().slice(0, 2000);
      const { error: insertError } = await admin.from("live_sessions").insert({
        id, title, description, room_name: roomName, join_code_hash: await sha256(code),
        created_by: user.id, area: "student-space", status: "scheduled", starts_at: startsAt.toISOString(),
        session_kind: "private_tutoring", audience: "private", study_level: course.study_level,
        study_track: course.study_track, duration_minutes: duration, is_published: true,
        tutoring_course_id: course.id
      });
      if (insertError) throw insertError;
      const { error: inviteError } = await admin.from("live_session_invitees").insert(
        studentIds.map((userId: string) => ({ session_id: id, user_id: userId, invited_by: user.id }))
      );
      if (inviteError) {
        await admin.from("live_sessions").delete().eq("id", id);
        throw inviteError;
      }
      await notifyMeetingRecipients(admin, { id, title, starts_at: startsAt.toISOString(), status: "scheduled", area: "student-space" }, studentIds, "meeting_invitation");
      return reply({ status: "scheduled", sessionId: id, joinCode: code, title, startsAt: startsAt.toISOString(), invitedStudents: studentIds.length }, 201);
    }

    if (action === "list-course-sessions") {
      if (!approved && !isAdmin) return reply({ error: "An approved tutoring teacher is required." }, 403);
      const courseId = String(body.courseId || "");
      if (!/^[0-9a-f-]{36}$/i.test(courseId)) return reply({ error: "Choose a valid tutoring course." }, 400);
      const { data: course, error: courseError } = await admin.from("tutoring_courses")
        .select("id,teacher_id").eq("id", courseId).maybeSingle();
      if (courseError) throw courseError;
      if (!course || (!isAdmin && course.teacher_id !== user.id)) return reply({ error: "You cannot view sessions for this course." }, 403);
      const { data: sessions, error } = await admin.from("live_sessions")
        .select("id,title,starts_at,status,duration_minutes,created_at")
        .eq("tutoring_course_id", courseId).order("starts_at", { ascending: true }).limit(100);
      if (error) throw error;
      return reply({ sessions: sessions || [] });
    }

    if (action === "schedule") {
      if (!isAdmin) return reply({ error: "Only the site manager can schedule sessions." }, 403);
      const title = String(body.title || "").trim().slice(0, 140);
      const description = String(body.description || "").trim().slice(0, 2000);
      const sessionKind = String(body.sessionKind || "");
      const audience = sessionKind === "revision" ? "public" : sessionKind === "private_tutoring" ? "private" : "";
      const area = body.area === "professional-exam" ? "professional-exam" : "student-space";
      const studyLevel = String(body.studyLevel || "");
      const studyTrack = String(body.studyTrack || "");
      const duration = Number(body.durationMinutes || 60);
      const startsAt = new Date(String(body.startsAt || ""));
      const validTracks: Record<string, string[]> = {
        TC: ["TCS", "TCL"], "1BAC": ["1BACSE", "1BACSM", "1BACL"],
        "2BAC": ["2BACSVT", "2BACSP", "2BACSM"]
      };
      if (title.length < 3) return reply({ error: "Session title must contain at least 3 characters." }, 400);
      if (!audience) return reply({ error: "Choose a revision session or private tutoring session." }, 400);
      if (!validTracks[studyLevel]?.includes(studyTrack)) return reply({ error: "The selected study level and track do not match." }, 400);
      if (!Number.isInteger(duration) || duration < 15 || duration > 240) return reply({ error: "Duration must be between 15 and 240 minutes." }, 400);
      if (!Number.isFinite(startsAt.getTime()) || startsAt.getTime() < Date.now() + 5 * 60 * 1000 || startsAt.getTime() > Date.now() + 365 * 86400000) {
        return reply({ error: "Choose a start time at least five minutes from now and within one year." }, 400);
      }
      const targetUserIds = Array.isArray(body.targetUserIds) ? [...new Set(body.targetUserIds.map((x: unknown) => String(x)))] : [];
      if (audience === "private" && (!targetUserIds.length || targetUserIds.length > 100 || targetUserIds.some((x: string) => !/^[0-9a-f-]{36}$/i.test(x)))) {
        return reply({ error: "Select between 1 and 100 valid student accounts for private tutoring." }, 400);
      }
      if (audience === "private") {
        const { data: targets, error: targetError } = await admin.from("profiles").select("id").eq("role", "student").in("id", targetUserIds);
        if (targetError) throw targetError;
        if ((targets || []).length !== targetUserIds.length) return reply({ error: "One or more selected accounts are not active student profiles." }, 400);
        const { data: academicTargets, error: academicTargetError } = await admin.from("student_academic_profiles")
          .select("student_id,study_level,study_track").in("student_id", targetUserIds);
        if (academicTargetError) throw academicTargetError;
        if ((academicTargets || []).length !== targetUserIds.length ||
            academicTargets.some((x: any) => x.study_level !== studyLevel || x.study_track !== studyTrack)) {
          return reply({ error: "Every invited student must match the selected study level and track." }, 400);
        }
      }
      const code = randomCode();
      const id = crypto.randomUUID();
      const roomName = "go-" + id.replace(/-/g, "");
      const { error: insertError } = await admin.from("live_sessions").insert({
        id, title, description, room_name: roomName, join_code_hash: await sha256(code),
        created_by: user.id, area, status: "scheduled", starts_at: startsAt.toISOString(),
        session_kind: sessionKind, audience, study_level: studyLevel, study_track: studyTrack,
        duration_minutes: duration, is_published: true
      });
      if (insertError) throw insertError;
      if (targetUserIds.length) {
        const { error: inviteError } = await admin.from("live_session_invitees").insert(
          targetUserIds.map((userId: string) => ({ session_id: id, user_id: userId, invited_by: user.id }))
        );
        if (inviteError) {
          await admin.from("live_sessions").delete().eq("id", id);
          throw inviteError;
        }
      }
      if (targetUserIds.length) await notifyMeetingRecipients(admin, { id, title, starts_at: startsAt.toISOString(), status: "scheduled", area }, targetUserIds, "meeting_invitation");
      return reply({ status: "scheduled", sessionId: id, joinCode: code, title, startsAt: startsAt.toISOString(), sessionKind, audience }, 201);
    }

    if (action === "list-managed") {
      if (!isAdmin) return reply({ error: "Only the site manager can view the session manager." }, 403);
      const { data: sessions, error: listError } = await admin.from("live_sessions")
        .select("id,title,description,area,status,starts_at,session_kind,audience,study_level,study_track,duration_minutes,is_published,created_at")
        .neq("session_kind", "instant").order("starts_at", { ascending: true }).limit(150);
      if (listError) throw listError;
      const ids = (sessions || []).map((x: any) => x.id);
      let invitees: any[] = [];
      if (ids.length) {
        const { data, error } = await admin.from("live_session_invitees").select("session_id,user_id").in("session_id", ids);
        if (error) throw error;
        invitees = data || [];
      }
      return reply({ sessions: sessions || [], invitees });
    }

    if (action === "list-upcoming") {
      const { data: profile, error: profileError } = await admin.from("student_academic_profiles")
        .select("study_level,study_track").eq("student_id", user.id).maybeSingle();
      if (profileError) throw profileError;
      const requestedArea = body.area === "professional-exam" ? "professional-exam" : "student-space";
      const now = new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString();
      const { data: publicSessions, error: publicError } = await admin.from("live_sessions")
        .select("id,title,description,area,status,starts_at,session_kind,study_level,study_track,duration_minutes")
        .eq("is_published", true).eq("audience", "public").eq("area", requestedArea).in("status", ["scheduled", "live"])
        .gte("starts_at", now).order("starts_at", { ascending: true }).limit(40);
      if (publicError) throw publicError;
      let privateSessions: any[] = [];
      const { data: invited, error: invitedError } = await admin.from("live_session_invitees")
        .select("session_id").eq("user_id", user.id);
      if (invitedError) throw invitedError;
      const privateIds = (invited || []).map((x: any) => x.session_id);
      if (privateIds.length) {
        const { data, error } = await admin.from("live_sessions")
          .select("id,title,description,area,status,starts_at,session_kind,study_level,study_track,duration_minutes,school_id,class_id")
          .in("id", privateIds).eq("area", requestedArea).in("status", ["scheduled", "live"]).gte("starts_at", now);
        if (error) throw error;
        privateSessions = data || [];
        const classSessionIds = privateSessions.filter((x: any) => x.session_kind === "class_lesson").map((x: any) => x.class_id);
        if (classSessionIds.length) {
          const { data: activeClassMemberships, error: rosterError } = await admin.from("school_class_members")
            .select("school_id,class_id").eq("student_id", user.id).eq("status", "active").in("class_id", [...new Set(classSessionIds)]);
          if (rosterError) throw rosterError;
          const activeKeys = new Set((activeClassMemberships || []).map((x: any) => x.school_id + ":" + x.class_id));
          privateSessions = privateSessions.filter((x: any) =>
            x.session_kind !== "class_lesson" || activeKeys.has(x.school_id + ":" + x.class_id)
          );
        }
      }
      const matchingPublic = requestedArea === "professional-exam"
        ? ((isAdmin || approved) ? (publicSessions || []) : [])
        : (publicSessions || []).filter((x: any) =>
            profile && x.study_level === profile.study_level && x.study_track === profile.study_track
          );
      const combined = [...matchingPublic, ...privateSessions]
        .sort((a: any, b: any) => Date.parse(a.starts_at) - Date.parse(b.starts_at));
      return reply({ sessions: combined });
    }
    if (action === "schedule-school-class") {
      if (COMMUNITY_MODE || !approved || isAdmin) return reply({ error: "An active school teacher account is required." }, 403);
      const assignmentId = String(body.teacherAssignmentId || "");
      if (!/^[0-9a-f-]{36}$/i.test(assignmentId)) return reply({ error: "Choose a valid class and subject assignment." }, 400);
      const { data: assignment, error: assignmentError } = await admin.from("school_teacher_assignments")
        .select("id,school_id,class_id,teacher_id,status").eq("id", assignmentId).eq("teacher_id", user.id).eq("status", "active").maybeSingle();
      if (assignmentError) throw assignmentError;
      if (!assignment) return reply({ error: "This class is not actively assigned to your account." }, 403);
      const { data: membership, error: membershipError } = await admin.from("school_memberships")
        .select("id").eq("school_id", assignment.school_id).eq("user_id", user.id).eq("role", "teacher").eq("status", "active").maybeSingle();
      if (membershipError) throw membershipError;
      if (!membership) return reply({ error: "Your school teacher membership is not active." }, 403);
      const { data: classRow, error: classError } = await admin.from("school_classes")
        .select("id,name,study_level,study_track,status").eq("id", assignment.class_id).eq("school_id", assignment.school_id).maybeSingle();
      if (classError) throw classError;
      if (!classRow || classRow.status !== "active") return reply({ error: "The assigned class is not active." }, 409);
      const startsAt = new Date(String(body.startsAt || ""));
      const duration = Number(body.durationMinutes || 60);
      const title = String(body.title || "").trim().slice(0, 140);
      const description = String(body.description || "").trim().slice(0, 2000);
      if (title.length < 3) return reply({ error: "The meeting title must contain at least 3 characters." }, 400);
      if (!Number.isInteger(duration) || duration < 15 || duration > 240) return reply({ error: "Duration must be between 15 and 240 minutes." }, 400);
      if (!Number.isFinite(startsAt.getTime()) || startsAt.getTime() < Date.now() + 5 * 60 * 1000 || startsAt.getTime() > Date.now() + 365 * 86400000) {
        return reply({ error: "Choose a start time at least five minutes from now and within one year." }, 400);
      }
      const { data: roster, error: rosterError } = await admin.from("school_class_members")
        .select("student_id").eq("school_id", assignment.school_id).eq("class_id", assignment.class_id).eq("status", "active").limit(501);
      if (rosterError) throw rosterError;
      const rosterIds = [...new Set((roster || []).map((x: any) => x.student_id))];
      const { data: activeMemberships, error: studentMembershipError } = await admin.from("school_memberships").select("user_id").eq("school_id", assignment.school_id).eq("role", "student").eq("status", "active").in("user_id", rosterIds);
      if (studentMembershipError) throw studentMembershipError;
      const activeIds = new Set((activeMemberships || []).map((x: any) => x.user_id));
      const studentIds = rosterIds.filter((studentId: string) => activeIds.has(studentId));
      if (!studentIds.length) return reply({ error: "There are no active students with current school membership in this class." }, 409);
      if (studentIds.length > 500) return reply({ error: "This class exceeds the maximum of 500 meeting participants." }, 409);
      const id = crypto.randomUUID();
      const code = randomCode();
      const roomName = "go-" + id.replace(/-/g, "");
      const studyTrack = classRow.study_track || null;
      const { error: insertError } = await admin.from("live_sessions").insert({
        id, title, description, room_name: roomName, join_code_hash: await sha256(code),
        created_by: user.id, area: "student-space", status: "scheduled", starts_at: startsAt.toISOString(),
        session_kind: "class_lesson", audience: "private", study_level: studyTrack ? classRow.study_level : null,
        study_track: studyTrack, duration_minutes: duration, is_published: true,
        school_id: assignment.school_id, class_id: assignment.class_id, teacher_assignment_id: assignment.id
      });
      if (insertError) throw insertError;
      const { error: inviteError } = await admin.from("live_session_invitees").insert(
        studentIds.map((studentId: string) => ({ session_id: id, user_id: studentId, invited_by: user.id }))
      );
      if (inviteError) {
        await admin.from("live_sessions").delete().eq("id", id);
        throw inviteError;
      }
      await notifyMeetingRecipients(admin, { id, title, starts_at: startsAt.toISOString(), status: "scheduled", area: "student-space" }, studentIds, "meeting_invitation");
      return reply({ status: "scheduled", sessionId: id, joinCode: code, title, startsAt: startsAt.toISOString(), durationMinutes: duration, invitedStudents: studentIds.length, className: classRow.name }, 201);
    }

    if (action === "list-school-class-sessions") {
      if (COMMUNITY_MODE || !approved || isAdmin) return reply({ error: "An active school teacher account is required." }, 403);
      const assignmentId = String(body.teacherAssignmentId || "");
      if (!/^[0-9a-f-]{36}$/i.test(assignmentId)) return reply({ error: "Choose a valid class assignment." }, 400);
      const { data: assignment, error: assignmentError } = await admin.from("school_teacher_assignments")
        .select("id").eq("id", assignmentId).eq("teacher_id", user.id).eq("status", "active").maybeSingle();
      if (assignmentError) throw assignmentError;
      if (!assignment) return reply({ error: "This class is not actively assigned to your account." }, 403);
      const { data: sessions, error } = await admin.from("live_sessions")
        .select("id,title,description,starts_at,status,duration_minutes,created_at,teacher_assignment_id")
        .eq("teacher_assignment_id", assignmentId).eq("session_kind", "class_lesson")
        .order("starts_at", { ascending: true }).limit(100);
      if (error) throw error;
      return reply({ sessions: sessions || [] });
    }

    if (action === "create") {
      // School teachers are authorized by their active class assignment and school membership;
      // their global profiles.role may legitimately differ from "teacher".
      if (!approved && !isAdmin && !body.teacherAssignmentId) return reply({ error: "Only an authorized teacher or administrator can host a session." }, 403);
      const title = String(body.title || "").trim().slice(0, 140);
      if (title.length < 3) return reply({ error: "Session title must contain at least 3 characters." }, 400);
      let classContext: any = null;
      let classStudentIds: string[] = [];
      if (!COMMUNITY_MODE && body.teacherAssignmentId) {
        if (isAdmin) return reply({ error: "Only the assigned school teacher can create this class meeting." }, 403);
        const assignmentId = String(body.teacherAssignmentId);
        if (!/^[0-9a-f-]{36}$/i.test(assignmentId)) return reply({ error: "Choose a valid class assignment." }, 400);
        const { data: assignment, error: assignmentError } = await admin.from("school_teacher_assignments").select("id,school_id,class_id,teacher_id,status").eq("id", assignmentId).eq("teacher_id", user.id).eq("status", "active").maybeSingle();
        if (assignmentError) throw assignmentError;
        if (!assignment) return reply({ error: "This class is not actively assigned to your account." }, 403);
        const { data: membership, error: membershipError } = await admin.from("school_memberships").select("id").eq("school_id", assignment.school_id).eq("user_id", user.id).eq("role", "teacher").eq("status", "active").maybeSingle();
        if (membershipError) throw membershipError;
        if (!membership) return reply({ error: "Your school teacher membership is not active." }, 403);
        const { data: classRow, error: classError } = await admin.from("school_classes").select("id,name,study_level,study_track,status").eq("id", assignment.class_id).eq("school_id", assignment.school_id).maybeSingle();
        if (classError) throw classError;
        if (!classRow || classRow.status !== "active") return reply({ error: "The assigned class is not active." }, 409);
        const { data: roster, error: rosterError } = await admin.from("school_class_members").select("student_id").eq("school_id", assignment.school_id).eq("class_id", assignment.class_id).eq("status", "active").limit(501);
        if (rosterError) throw rosterError;
        const rosterIds = [...new Set((roster || []).map((x: any) => x.student_id))];
        const { data: activeMemberships, error: studentMembershipError } = await admin.from("school_memberships").select("user_id").eq("school_id", assignment.school_id).eq("role", "student").eq("status", "active").in("user_id", rosterIds);
        if (studentMembershipError) throw studentMembershipError;
        const activeIds = new Set((activeMemberships || []).map((x: any) => x.user_id));
        classStudentIds = rosterIds.filter((studentId: string) => activeIds.has(studentId));
        if (!classStudentIds.length) return reply({ error: "There are no active students with current school membership in this class." }, 409);
        if (classStudentIds.length > 500) return reply({ error: "This class exceeds the maximum of 500 meeting participants." }, 409);
        classContext = { assignment, classRow };
      }
      const code = randomCode();
      const id = crypto.randomUUID();
      const roomName = (COMMUNITY_MODE ? "tc-" : "go-") + id.replace(/-/g, "");
      const row: Record<string, unknown> = {
        id, title, room_name: roomName, join_code_hash: await sha256(code),
        created_by: user.id, status: "live", starts_at: new Date().toISOString()
      };
      if (!COMMUNITY_MODE) row.area = body.area === "professional-exam" ? "professional-exam" : "student-space";
      if (classContext) Object.assign(row, {
        area: "student-space", session_kind: "class_lesson", audience: "private",
        school_id: classContext.assignment.school_id, class_id: classContext.assignment.class_id,
        teacher_assignment_id: classContext.assignment.id, study_level: classContext.classRow.study_track ? classContext.classRow.study_level : null,
        study_track: classContext.classRow.study_track || null, is_published: true
      });
      const { error: insertError } = await admin.from("live_sessions").insert(row);
      if (insertError) throw insertError;
      const { error: participantError } = await admin.from("live_session_participants").insert({ session_id: id, user_id: user.id, participant_role: "host" });
      if (participantError) {
        await admin.from("live_sessions").delete().eq("id", id);
        throw participantError;
      }
      if (classStudentIds.length) {
        const { error: inviteError } = await admin.from("live_session_invitees").insert(classStudentIds.map((studentId: string) => ({ session_id: id, user_id: studentId, invited_by: user.id })));
        if (inviteError) { await admin.from("live_sessions").delete().eq("id", id); throw inviteError; }
        await notifyMeetingRecipients(admin, { id, title, starts_at: new Date().toISOString(), status: "live", area: "student-space" }, classStudentIds, "meeting_started");
      }
      const jwt = await liveKitJwt(livekitKey, livekitSecret, user.id, roomName, participantName);
      return reply({ sessionId: id, roomName, joinCode: code, title, serverUrl: livekitUrl, token: jwt, role: "host" }, 201);
    }
    const sessionId = String(body.sessionId || "");
    if (!/^[0-9a-f-]{36}$/i.test(sessionId)) return reply({ error: "A valid session ID is required." }, 400);
    const sessionFields = COMMUNITY_MODE ? "id,room_name,created_by,status,join_code_hash,starts_at,title" : "id,room_name,created_by,status,join_code_hash,area,starts_at,session_kind,audience,study_level,study_track,teacher_assignment_id,school_id,class_id,tutoring_course_id,title";
    const { data: session, error: sessionError } = await admin.from("live_sessions").select(sessionFields).eq("id", sessionId).maybeSingle();
    if (sessionError) throw sessionError;
    if (!session) return reply({ error: "This session is not available." }, 404);
    if (action === "send-invites") {
      if (session.created_by !== user.id && !isAdmin) return reply({ error: "Only the meeting host can send invitations." }, 403);
      if (!["scheduled", "live"].includes(session.status)) return reply({ error: "Invitations are closed for this meeting." }, 409);
      const targets = Array.isArray(body.targetUserIds) ? [...new Set(body.targetUserIds.map((x: unknown) => String(x)))] : [];
      if (!targets.length || targets.length > 100 || targets.some((x: string) => !/^[0-9a-f-]{36}$/i.test(x) || x === user.id)) return reply({ error: "Select between 1 and 100 valid accounts." }, 400);
      if (session.session_kind === "class_lesson") {
        const { data: activeAssignment, error: assignmentError } = await admin.from("school_teacher_assignments").select("id").eq("id", session.teacher_assignment_id).eq("teacher_id", session.created_by).eq("school_id", session.school_id).eq("class_id", session.class_id).eq("status", "active").maybeSingle();
        if (assignmentError) throw assignmentError;
        const { data: teacherMembership, error: membershipError } = await admin.from("school_memberships").select("id").eq("school_id", session.school_id).eq("user_id", session.created_by).eq("role", "teacher").eq("status", "active").maybeSingle();
        if (membershipError) throw membershipError;
        if (!activeAssignment || !teacherMembership) return reply({ error: "The class teacher assignment or membership is no longer active." }, 403);
        const { data: roster, error } = await admin.from("school_class_members").select("student_id").eq("school_id", session.school_id).eq("class_id", session.class_id).eq("status", "active").in("student_id", targets);
        if (error) throw error;
        if ((roster || []).length !== targets.length) return reply({ error: "Every selected account must still belong to this active class." }, 403);
        const { data: memberships, error: me } = await admin.from("school_memberships").select("user_id").eq("school_id", session.school_id).eq("role", "student").eq("status", "active").in("user_id", targets);
        if (me) throw me;
        if ((memberships || []).length !== targets.length) return reply({ error: "Every selected account must have an active school membership." }, 403);
      } else if (session.session_kind === "private_tutoring" && session.tutoring_course_id) {
        const { data: enrolled, error } = await admin.from("tutoring_enrollments").select("student_id").eq("course_id", session.tutoring_course_id).eq("status", "active").in("student_id", targets);
        if (error) throw error;
        if ((enrolled || []).length !== targets.length) return reply({ error: "Only students with active enrollment in this tutoring course can be invited." }, 403);
      } else {
        const expectedRole = session.area === "professional-exam" ? "teacher" : "student";
        const { data: profiles, error } = await admin.from("profiles").select("id").eq("role", expectedRole).in("id", targets);
        if (error) throw error;
        if ((profiles || []).length !== targets.length) return reply({ error: "One or more selected accounts are not eligible for this meeting." }, 403);
        if (expectedRole === "student" && session.study_level && session.study_track) {
          const { data: academic, error: academicError } = await admin.from("student_academic_profiles").select("student_id").eq("study_level", session.study_level).eq("study_track", session.study_track).in("student_id", targets);
          if (academicError) throw academicError;
          if ((academic || []).length !== targets.length) return reply({ error: "Every selected student must match this meeting's study level and track." }, 403);
        }
      }
      const { data: prior, error: priorError } = await admin.from("live_session_invitees").select("user_id").eq("session_id", sessionId).in("user_id", targets);
      if (priorError) throw priorError;
      const existing = new Set((prior || []).map((x: any) => x.user_id));
      const { error: inviteError } = await admin.from("live_session_invitees").upsert(targets.map((userId: string) => ({ session_id: sessionId, user_id: userId, invited_by: user.id })), { onConflict: "session_id,user_id", ignoreDuplicates: true });
      if (inviteError) throw inviteError;
      const fresh = targets.filter((id: string) => !existing.has(id));
      await notifyMeetingRecipients(admin, session, fresh, session.status === "live" ? "meeting_started" : "meeting_invitation");
      return reply({ invited: fresh.length, alreadyInvited: targets.length - fresh.length, status: session.status });
    }

    if (action === "cancel-school-class-session") {
      if (COMMUNITY_MODE || !approved || isAdmin || session.created_by !== user.id || session.session_kind !== "class_lesson") {
        return reply({ error: "You cannot cancel this class session." }, 403);
      }
      const { data: assignment, error: assignmentError } = await admin.from("school_teacher_assignments")
        .select("id").eq("id", session.teacher_assignment_id).eq("teacher_id", user.id).eq("status", "active").maybeSingle();
      if (assignmentError) throw assignmentError;
      if (!assignment) return reply({ error: "The class assignment is no longer active." }, 403);
      if (session.status !== "scheduled") return reply({ error: "Only scheduled class sessions can be cancelled." }, 409);
      const { error } = await admin.from("live_sessions").update({ status: "cancelled" }).eq("id", sessionId).eq("status", "scheduled");
      if (error) throw error;
      return reply({ status: "cancelled" });
    }
    if (action === "cancel") {
      if (!isAdmin) return reply({ error: "Only the site manager can cancel a scheduled session." }, 403);
      if (session.status !== "scheduled") return reply({ error: "Only scheduled sessions can be cancelled." }, 409);
      const { error } = await admin.from("live_sessions").update({ status: "cancelled" }).eq("id", sessionId).eq("status", "scheduled");
      if (error) throw error;
      return reply({ status: "cancelled" });
    }
    if (action === "leave") {
      const { error } = await admin.from("live_session_participants").update({ left_at: new Date().toISOString() }).eq("session_id", sessionId).eq("user_id", user.id);
      if (error) throw error;
      return reply({ status: "left" });
    }
    if (action !== "join" && session.status !== "live") return reply({ error: "This session is not available." }, 404);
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
    if (session.status === "scheduled") {
      if (Date.parse(session.starts_at) > Date.now() + 15 * 60 * 1000) {
        return reply({ error: "This session is scheduled. You can join 15 minutes before it starts." }, 425);
      }
    } else if (session.status !== "live") {
      return reply({ error: "This session is not available." }, 404);
    }
    const suppliedCode = String(body.joinCode || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
    let authorizedToJoin = session.created_by === user.id;
    if (session.session_kind === "class_lesson") {
      const { data: assignment, error: assignmentError } = await admin.from("school_teacher_assignments")
        .select("id").eq("id", session.teacher_assignment_id).eq("school_id", session.school_id)
        .eq("class_id", session.class_id).eq("teacher_id", session.created_by).eq("status", "active").maybeSingle();
      if (assignmentError) throw assignmentError;
      if (!assignment) return reply({ error: "This class meeting is no longer available because its teacher assignment is inactive." }, 403);
      if (session.created_by === user.id) {
        const { data: teacherMembership, error: teacherMembershipError } = await admin.from("school_memberships")
          .select("id").eq("school_id", session.school_id).eq("user_id", user.id).eq("role", "teacher").eq("status", "active").maybeSingle();
        if (teacherMembershipError) throw teacherMembershipError;
        authorizedToJoin = !!teacherMembership;
      } else {
        const [
          { data: invitee, error: inviteError },
          { data: rosterMember, error: rosterError },
          { data: studentMembership, error: studentMembershipError }
        ] = await Promise.all([
          admin.from("live_session_invitees").select("user_id")
            .eq("session_id", sessionId).eq("user_id", user.id).maybeSingle(),
          admin.from("school_class_members").select("student_id")
            .eq("school_id", session.school_id).eq("class_id", session.class_id)
            .eq("student_id", user.id).eq("status", "active").maybeSingle(),
          admin.from("school_memberships").select("id")
            .eq("school_id", session.school_id).eq("user_id", user.id)
            .eq("role", "student").eq("status", "active").maybeSingle()
        ]);
        if (inviteError || rosterError || studentMembershipError) {
          throw inviteError || rosterError || studentMembershipError;
        }
        // A valid invitation is never sufficient by itself: the student must still
        // be an active member of this exact school AND this exact class.
        authorizedToJoin = !!invitee && !!rosterMember && !!studentMembership;
      }
    } else if (!authorizedToJoin && session.session_kind === "private_tutoring" && session.audience === "private") {
      const { data: invitee, error: inviteError } = await admin.from("live_session_invitees")
        .select("user_id").eq("session_id", sessionId).eq("user_id", user.id).maybeSingle();
      if (inviteError) throw inviteError;
      const { data: enrollment, error: enrollmentError } = await admin.from("tutoring_enrollments").select("student_id")
        .eq("course_id", session.tutoring_course_id).eq("student_id", user.id).eq("status", "active").maybeSingle();
      if (enrollmentError) throw enrollmentError;
      authorizedToJoin = !!invitee && !!enrollment;
    }
    if (!authorizedToJoin && session.session_kind !== "class_lesson" && session.session_kind !== "private_tutoring") {
      const { data: directInvite, error: directInviteError } = await admin.from("live_session_invitees").select("user_id").eq("session_id", sessionId).eq("user_id", user.id).maybeSingle();
      if (directInviteError) throw directInviteError;
      authorizedToJoin = !!directInvite;
    }
    if (!authorizedToJoin && session.session_kind !== "private_tutoring" && session.session_kind !== "class_lesson" && suppliedCode.length === 10) {
      authorizedToJoin = await sha256(suppliedCode) === session.join_code_hash;
    }
    if (!authorizedToJoin && session.audience === "public" && session.session_kind === "revision") {
      if (session.area === "professional-exam") {
        authorizedToJoin = isAdmin || approved;
      } else {
        const { data: academic, error: academicError } = await admin.from("student_academic_profiles")
          .select("study_level,study_track").eq("student_id", user.id).maybeSingle();
        if (academicError) throw academicError;
        authorizedToJoin = !!academic && academic.study_level === session.study_level && academic.study_track === session.study_track;
      }
    }
    if (!authorizedToJoin) return reply({ error: "You are not invited to this private session or do not match its study group." }, 403);
    if (session.status === "scheduled") {
      if (session.created_by !== user.id) return reply({ error: "The host must start this scheduled meeting first." }, 403);
      const { data: started, error: startError } = await admin.from("live_sessions").update({ status: "live" }).eq("id", sessionId).eq("status", "scheduled").select("id").maybeSingle();
      if (startError) throw startError;
      if (started) { const { data: invitees, error: inviteesError } = await admin.from("live_session_invitees").select("user_id").eq("session_id", sessionId); if (inviteesError) throw inviteesError; await notifyMeetingRecipients(admin, session, (invitees || []).map((x: any) => x.user_id), "meeting_started"); }
    }
    const { error: participantError } = await admin.from("live_session_participants").upsert({ session_id: sessionId, user_id: user.id, participant_role: session.created_by === user.id ? "host" : "participant", joined_at: new Date().toISOString(), left_at: null });
    if (participantError) throw participantError;
    const jwt = await liveKitJwt(livekitKey, livekitSecret, user.id, session.room_name, participantName);
    return reply({ sessionId, roomName: session.room_name, serverUrl: livekitUrl, token: jwt, role: session.created_by === user.id ? "host" : "participant" });
  } catch (error) {
    console.error("LiveKit token function error", error);
    return reply({ error: "Unable to process the meeting request." }, 500);
  }
});
