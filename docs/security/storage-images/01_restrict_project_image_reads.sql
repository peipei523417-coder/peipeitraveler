-- DRAFT — NOT APPLIED. Review, then apply only after steps 1–3 of README.md.
--
-- Today the read rule on project photos also matches "the project is public",
-- for every caller including signed-out ones. Because listing and downloading
-- are the same permission in file storage, anyone can list the photo folder
-- of every public trip without holding its share link.
--
-- After this change the storage rule covers signed-in project members only
-- (owner and every collaborator, viewer or editor). Guests of a public trip
-- get their viewing links from the `sign-project-images` function instead,
-- which signs only photos the trip itself references and cannot list anything.
--
-- Upload, replace and delete rules are not touched.

begin;

create or replace function public.can_read_project_images(p_folder text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select case
    when p_folder ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' then
      exists (
        select 1
        from public.travel_projects p
        where p.id = p_folder::uuid
          and auth.uid() is not null
          and (
            p.user_id = auth.uid()
            or exists (
              select 1
              from public.project_collaborators pc
              where pc.project_id = p.id
                and pc.email = public.get_auth_user_email()
            )
          )
      )
    else false
  end
$$;

revoke execute on function public.can_read_project_images(text) from public, anon;
grant execute on function public.can_read_project_images(text) to authenticated, service_role;

drop policy if exists "Project images are viewable by authorized users" on storage.objects;

create policy "Project members can view project images"
on storage.objects
for select
to authenticated
using (
  bucket_id = 'project-images'
  and (select auth.uid()) is not null
  and public.can_read_project_images((storage.foldername(name))[1])
);

commit;
