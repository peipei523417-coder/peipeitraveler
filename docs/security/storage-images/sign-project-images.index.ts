// DRAFT — NOT DEPLOYED. To deploy, copy this file to
// supabase/functions/sign-project-images/index.ts and add to supabase/config.toml:
//
//   [functions.sign-project-images]
//   verify_jwt = false
//
// (signed-out guests of a public trip call it; the checks below are the auth.)
//
// Returns short-lived viewing links for photos of ONE project. It never lists
// a folder: a path is signed only when the trip itself references it (cover or
// an itinerary item), and only for a caller allowed to see that trip:
//   - the owner or any collaborator, proven by their sign-in token, or
//   - anyone, when the owner has made the trip public (same audience that can
//     already read the trip through the public share page).

import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@3";

const BUCKET = "project-images";
const EXPIRES_IN_SECONDS = 3600;

const Body = z.object({
  projectId: z.string().uuid(),
  paths: z.array(z.string().min(1).max(300)).min(1).max(100),
});

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

/** Storage path inside the bucket from a stored value (public-URL form or bare path). */
function toBucketPath(stored: string | null): string | null {
  if (!stored) return null;
  const marker = `/${BUCKET}/`;
  const at = stored.indexOf(marker);
  const path = at >= 0 ? stored.slice(at + marker.length) : stored;
  return path.split("?")[0] || null;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json(405, { error: "Method not allowed" });

  let parsed;
  try {
    parsed = Body.safeParse(await req.json());
  } catch {
    return json(400, { error: "Invalid JSON" });
  }
  if (!parsed.success) return json(400, { error: parsed.error.flatten().fieldErrors });
  const { projectId, paths } = parsed.data;

  const admin = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    { auth: { persistSession: false } },
  );

  const { data: project, error: projectError } = await admin
    .from("travel_projects")
    .select("id, user_id, is_public, cover_image_url")
    .eq("id", projectId)
    .maybeSingle();
  if (projectError) return json(500, { error: "Lookup failed" });
  // Same answer for "missing" and "not allowed": do not reveal which trips exist.
  if (!project) return json(200, { urls: {} });

  let allowed = project.is_public === true;

  if (!allowed) {
    // Private trip: the caller must prove who they are. Never trust an id from the body.
    const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
    const { data: userData } = token ? await admin.auth.getUser(token) : { data: { user: null } };
    const user = userData?.user;
    if (user) {
      if (project.user_id === user.id) {
        allowed = true;
      } else if (user.email) {
        const { data: member } = await admin
          .from("project_collaborators")
          .select("id")
          .eq("project_id", projectId)
          .eq("email", user.email)
          .limit(1)
          .maybeSingle();
        allowed = !!member;
      }
    }
  }
  if (!allowed) return json(200, { urls: {} });

  // One query for every photo the trip references (no per-photo lookups).
  const { data: items, error: itemsError } = await admin
    .from("itinerary_items")
    .select("image_url")
    .eq("project_id", projectId)
    .not("image_url", "is", null)
    .limit(5000);
  if (itemsError) return json(500, { error: "Lookup failed" });

  const referenced = new Set<string>();
  const cover = toBucketPath(project.cover_image_url);
  if (cover) referenced.add(cover);
  for (const row of items ?? []) {
    const p = toBucketPath(row.image_url);
    if (p) referenced.add(p);
  }

  const wanted = [...new Set(paths)].filter(
    (p) => p.startsWith(`${projectId}/`) && referenced.has(p),
  );
  if (wanted.length === 0) return json(200, { urls: {} });

  const { data: signed, error: signError } = await admin.storage
    .from(BUCKET)
    .createSignedUrls(wanted, EXPIRES_IN_SECONDS);
  if (signError) return json(500, { error: "Signing failed" });

  const urls: Record<string, string> = {};
  for (const entry of signed ?? []) {
    if (entry.path && entry.signedUrl && !entry.error) urls[entry.path] = entry.signedUrl;
  }
  // Nothing about paths, links or callers is logged.
  return json(200, { urls });
});
