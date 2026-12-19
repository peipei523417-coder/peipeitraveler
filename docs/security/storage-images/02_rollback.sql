-- DRAFT — rollback for 01_restrict_project_image_reads.sql.
-- Restores the read rule exactly as it was on 2026-12-19 (before the change).
-- No file, trip or account data is touched by either script.

begin;

drop policy if exists "Project members can view project images" on storage.objects;

create policy "Project images are viewable by authorized users"
on storage.objects
for select
to public
using (
  bucket_id = 'project-images'
  and (
    public.user_owns_project((storage.foldername(name))[1])
    or public.project_is_public((storage.foldername(name))[1])
    or public.user_is_editor((storage.foldername(name))[1])
    or (storage.foldername(name))[1] in (
      select travel_projects.id::text from public.travel_projects where travel_projects.user_id is null
    )
  )
);

-- The helper can stay; drop it only if you want a full revert:
-- drop function if exists public.can_read_project_images(text);

commit;
