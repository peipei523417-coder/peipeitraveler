import type { TravelProject } from "@/types/travel";

type ShareProject = Pick<TravelProject, "isJoined" | "joinedRole" | "isPublic" | "ownerId">;

export function tripShareMode(project: ShareProject, userId?: string) {
  if (!userId) return null;
  if (project.isJoined) {
    return project.joinedRole === "editor" && project.isPublic === true ? "copy" : null;
  }
  // Missing collaborator data is not proof of ownership.
  return project.ownerId === userId ? "manage" : null;
}

// Recheck on demand: the owner can revoke membership or unpublish a trip
// while a collaborator still has an old copy in the project cache.
export async function canCopyPublicTrip(id: string, expectedUserId: string) {
  const { supabase } = await import("@/integrations/supabase/client");
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user?.email || user.id !== expectedUserId) return false;

  const [trip, member] = await Promise.all([
    supabase.from("travel_projects").select("is_public").eq("id", id).maybeSingle(),
    supabase.from("project_collaborators").select("role")
      .eq("project_id", id).eq("email", user.email).maybeSingle(),
  ]);
  return !trip.error && !member.error && trip.data?.is_public === true
    && member.data?.role === "editor";
}
