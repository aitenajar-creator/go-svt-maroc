import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import webpush from "npm:web-push@3.6.7";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-gosvt-push-secret",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: cors });

type PushSubscriptionRow = {
  id: string;
  user_id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
};

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return reply({ error: "Method not allowed" }, 405);

  const expectedSecret = Deno.env.get("GOSVT_PUSH_WEBHOOK_SECRET") || "";
  const suppliedSecret = req.headers.get("x-gosvt-push-secret") || "";
  if (!expectedSecret || suppliedSecret.length !== expectedSecret.length ||
      !crypto.subtle.timingSafeEqual) {
    // Constant-time comparison is implemented below without exposing the expected value.
    if (!expectedSecret || suppliedSecret !== expectedSecret) return reply({ error: "Unauthorized" }, 401);
  } else {
    const a = new TextEncoder().encode(expectedSecret);
    const b = new TextEncoder().encode(suppliedSecret);
    let diff = a.length ^ b.length;
    for (let i = 0; i < Math.min(a.length, b.length); i++) diff |= a[i] ^ b[i];
    if (diff !== 0) return reply({ error: "Unauthorized" }, 401);
  }

  const publicKey = Deno.env.get("VAPID_PUBLIC_KEY") || "";
  const privateKey = Deno.env.get("VAPID_PRIVATE_KEY") || "";
  const subject = Deno.env.get("VAPID_SUBJECT") || "mailto:admin@gosvtmaroc.com";
  const url = Deno.env.get("SUPABASE_URL") || "";
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
  if (!publicKey || !privateKey || !url || !serviceKey) return reply({ error: "Push delivery is not configured." }, 503);

  try {
    const body = await req.json();
    const record = body?.record || {};
    const userId = String(record.user_id || "");
    const title = String(record.title || "تنبيه من GO SVT Maroc").slice(0, 120);
    const message = String(record.message || "").slice(0, 240);
    const rawUrl = String(record.action_url || "/mobile-app.html");
    let targetUrl = "/mobile-app.html";
    try {
      const parsed = new URL(rawUrl, "https://gosvtmaroc.com");
      if (parsed.origin === "https://gosvtmaroc.com") targetUrl = parsed.pathname + parsed.search + parsed.hash;
    } catch { /* Keep the safe in-app destination. */ }
    if (!/^[0-9a-f-]{36}$/i.test(userId)) return reply({ error: "Invalid notification recipient." }, 400);

    const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data: subscriptions, error } = await admin.from("push_subscriptions")
      .select("id,user_id,endpoint,p256dh,auth").eq("user_id", userId);
    if (error) throw error;
    if (!subscriptions?.length) return reply({ sent: 0, expired: 0 });

    webpush.setVapidDetails(subject, publicKey, privateKey);
    const payload = JSON.stringify({
      title,
      body: message,
      url: targetUrl,
      tag: String(record.id || record.notification_type || "gosvt-notification").slice(0, 100),
    });
    let sent = 0;
    let expired = 0;
    for (const row of subscriptions as PushSubscriptionRow[]) {
      try {
        await webpush.sendNotification({
          endpoint: row.endpoint,
          keys: { p256dh: row.p256dh, auth: row.auth },
        }, payload);
        sent++;
      } catch (error) {
        const statusCode = Number((error as { statusCode?: number })?.statusCode || 0);
        if (statusCode === 404 || statusCode === 410) {
          await admin.from("push_subscriptions").delete().eq("id", row.id);
          expired++;
        } else {
          console.error("Web Push delivery failed", { statusCode });
        }
      }
    }
    return reply({ sent, expired });
  } catch (error) {
    console.error("send-push-notification error", error);
    return reply({ error: "Unable to deliver push notification." }, 500);
  }
});
