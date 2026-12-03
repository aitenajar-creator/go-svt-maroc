import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: cors });
const cleanFileName = (name: string) =>
  name.normalize("NFKC").replace(/[^\p{L}\p{N}._-]+/gu, "-").slice(-180) || "resource";

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return reply({ error: "Method not allowed" }, 405);

  const url = Deno.env.get("SUPABASE_URL")!;
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const adminClient = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  try {
    const body = await req.json();
    const action = String(body.action || "");

    // Public read path: only metadata already present in the approved-public
    // table can receive a short-lived signed URL. The storage bucket stays private.
    if (action === "public-url") {
      const publicResourceId = String(body.public_resource_id || "");
      if (!publicResourceId) return reply({ error: "Public resource id is required." }, 400);
      const { data: item, error } = await adminClient.from("teacher_public_resources")
        .select("public_object_path,file_name").eq("id", publicResourceId).maybeSingle();
      if (error) throw error;
      if (!item) return reply({ error: "Published resource not found." }, 404);
      const download = body.preview === true ? false : item.file_name;
      const { data, error: signError } = await adminClient.storage.from("teacher-public-library")
        .createSignedUrl(item.public_object_path, 300, { download });
      if (signError) throw signError;
      return reply({ signedUrl: data.signedUrl, expiresIn: 300 });
    }

    const authHeader = req.headers.get("Authorization") || "";
    if (!authHeader.startsWith("Bearer ")) return reply({ error: "Authentication required" }, 401);
    const userClient = createClient(url, anonKey, {
      global: { headers: { Authorization: authHeader } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: authData, error: authError } = await userClient.auth.getUser();
    if (authError || !authData.user) return reply({ error: "Invalid session" }, 401);
    const actor = authData.user;
    const requestId = String(body.request_id || "");
    if (action === "submit") {
      const resourceId = String(body.resource_id || "");
      if (body.consent !== true || !resourceId) return reply({ error: "Explicit publication consent is required." }, 400);
      const { data: resource, error } = await adminClient.from("teacher_community_resources")
        .select("id,owner_id,status,title,description,category,school_level,school_stream,language,school_year,chapter,theme")
        .eq("id", resourceId).maybeSingle();
      if (error) throw error;
      if (!resource || resource.owner_id !== actor.id) return reply({ error: "Resource not found or not owned by this account." }, 404);
      if (resource.status !== "published") return reply({ error: "Only published community resources can be submitted." }, 400);
      const { data: existing } = await adminClient.from("teacher_publication_requests")
        .select("id,status").eq("resource_id", resourceId).maybeSingle();
      if (existing?.status === "approved") return reply({ error: "This resource is already public." }, 409);
      const row = {
        resource_id: resourceId, owner_id: actor.id, consent_version: "2026-12-03",
        consent_at: new Date().toISOString(), status: "pending", review_note: "",
        reviewed_at: null, reviewer_id: null, public_object_path: null,
      };
      const { data, error: saveError } = await adminClient.from("teacher_publication_requests")
        .upsert(row, { onConflict: "resource_id" }).select("id,status").single();
      if (saveError) throw saveError;
      return reply({ request: data });
    }

    const { data: publication, error: requestError } = await adminClient
      .from("teacher_publication_requests").select("*").eq("id", requestId).maybeSingle();
    if (requestError) throw requestError;
    if (!publication) return reply({ error: "Publication request not found." }, 404);

    if (action === "withdraw") {
      if (publication.owner_id !== actor.id) return reply({ error: "Only the resource owner can withdraw consent." }, 403);
      if (publication.status === "approved" && publication.public_object_path) {
        const { error: removeError } = await adminClient.storage.from("teacher-public-library")
          .remove([publication.public_object_path]);
        if (removeError) throw removeError;
        const { error: deleteError } = await adminClient.from("teacher_public_resources")
          .delete().eq("source_resource_id", publication.resource_id);
        if (deleteError) throw deleteError;
      }
      const { error } = await adminClient.from("teacher_publication_requests")
        .update({ status: "withdrawn", public_object_path: null, updated_at: new Date().toISOString() })
        .eq("id", requestId);
      if (error) throw error;
      return reply({ status: "withdrawn" });
    }

    const { data: adminCheck, error: adminError } = await userClient.rpc("gosvt_teacher_community_is_admin");
    if (adminError) throw adminError;
    if (adminCheck !== true) return reply({ error: "Administrator permission required." }, 403);

    if (action === "reject") {
      if (publication.status !== "pending") return reply({ error: "Only pending requests can be rejected." }, 409);
      const { error } = await adminClient.from("teacher_publication_requests").update({
        status: "rejected", review_note: String(body.note || "").slice(0, 1000),
        reviewed_at: new Date().toISOString(), reviewer_id: actor.id,
        public_object_path: null, updated_at: new Date().toISOString(),
      }).eq("id", requestId);
      if (error) throw error;
      return reply({ status: "rejected" });
    }
    if (action !== "approve") return reply({ error: "Unknown action." }, 400);
    if (publication.status !== "pending") return reply({ error: "Only pending requests can be approved." }, 409);

    const { data: resource, error: resourceError } = await adminClient.from("teacher_community_resources")
      .select("*").eq("id", publication.resource_id).maybeSingle();
    if (resourceError) throw resourceError;
    if (!resource || resource.owner_id !== publication.owner_id || resource.status !== "published") {
      return reply({ error: "The source resource is no longer eligible for publication." }, 409);
    }
    const publicPath = `approved/${resource.id}/${crypto.randomUUID()}-${cleanFileName(resource.file_name)}`;
    const { error: copyError } = await adminClient.storage.from("teacher-community")
      .copy(resource.storage_path, publicPath, { destinationBucket: "teacher-public-library" });
    if (copyError) throw copyError;

    const publicRow = {
      source_resource_id: resource.id, title: resource.title, description: resource.description,
      category: resource.category, school_level: resource.school_level, school_stream: resource.school_stream,
      language: resource.language, school_year: resource.school_year, chapter: resource.chapter,
      theme: resource.theme, file_name: resource.file_name, mime_type: resource.mime_type,
      size_bytes: resource.size_bytes, public_object_path: publicPath,
    };
    const { error: publicSaveError } = await adminClient.from("teacher_public_resources")
      .upsert(publicRow, { onConflict: "source_resource_id" });
    if (publicSaveError) {
      await adminClient.storage.from("teacher-public-library").remove([publicPath]);
      throw publicSaveError;
    }
    const { data: updateData, error: updateError } = await adminClient.from("teacher_publication_requests").update({
      status: "approved", review_note: "", reviewed_at: new Date().toISOString(),
      reviewer_id: actor.id, public_object_path: publicPath, updated_at: new Date().toISOString(),
    }).eq("id", requestId).eq("status", "pending").select("id").maybeSingle();
    if (updateError || !updateData) {
      await adminClient.from("teacher_public_resources").delete().eq("source_resource_id", resource.id);
      await adminClient.storage.from("teacher-public-library").remove([publicPath]);
      if (updateError) throw updateError;
      return reply({ error: "The request changed while it was being reviewed. Please refresh." }, 409);
    }
    return reply({ status: "approved" });
  } catch (error) {
    console.error("teacher-publication error", error);
    return reply({ error: error instanceof Error ? error.message : "Unexpected server error." }, 500);
  }
});
