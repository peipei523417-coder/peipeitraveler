# Project photo access: fix plan (drafts only, nothing here is applied)

## What is wrong today (verified 2026-12-19)

- The `project-images` bucket is already **private**. Stored values are in
  public-URL form, but that URL does not work on a private bucket; every screen
  turns it into a 1-hour signed link (`useSignedImageUrl`).
- The read rule on `storage.objects` also matches `project_is_public(...)` for
  every caller, signed-out included. Listing and downloading are one permission,
  so a signed-out caller can list the bucket root and get the folder (= project
  id) of every public trip that has photos, then read those trips.
- The rule also has a leftover `user_id IS NULL` branch (0 such projects), and
  misses collaborators with the viewer role on a private trip.

Upload, replace and delete rules are bound to owner / editor and are unchanged.

## Target

| Caller | Before | After |
|---|---|---|
| Owner | read | read (storage rule) |
| Collaborator, editor | read | read (storage rule) |
| Collaborator, viewer | only if trip public | read (storage rule) |
| Guest with a public trip's link | read + list | view referenced photos only (function), no listing |
| Anyone without the link | can list public trips' folders | nothing |
| Removed collaborator / trip made private | — | no new links; issued links die within 1 hour |

A public trip's share link is `/share/<project id>` by existing design, so for
public trips the project id remains the capability. Changing that would change
the share mechanism, which is out of scope.

## Files

- `01_restrict_project_image_reads.sql` — the migration (draft).
- `02_rollback.sql` — restores today's rule exactly.
- `sign-project-images.index.ts` — backend function for guests (draft).
- App side (already in the codebase, inert until the function exists):
  `src/lib/image-signing.ts`, fallback in `getSignedImageUrl`, cache reset on
  account change in `useSignedImageUrl`.

## Order (each step is reversible on its own)

1. Deploy `sign-project-images`. Additive: nothing calls it while the direct
   request still succeeds.
2. Publish the web app and ship the app builds that contain the fallback.
3. Raise the forced-update minimums to those builds (owner's decision).
4. Apply `01_restrict_project_image_reads.sql`.
5. Re-run the security scan; confirm signed-out root listing returns 0 entries.

Rollback: run `02_rollback.sql` (step 4), delete the function (step 1). No file
or row is moved, rewritten or deleted by any step.

## Who is affected if step 4 runs before everyone has updated

App versions without the fallback lose photos only when a signed-in or
signed-out person views a **public trip they have not joined** inside that old
app. Owners and joined collaborators are unaffected on every version. The web
share page is always current after Publish.

## Signed links

1 hour, never stored, cached in memory per account and refreshed 1 minute
before expiry. After access is revoked an already issued link keeps working for
at most 1 hour.
