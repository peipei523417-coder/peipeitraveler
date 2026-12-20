# Agent rules

- Native release versions come only from the App Xcode target and Android app Gradle settings; CI verifies packaged IPA/AAB versions against pre-build snapshots. Codemagic exposes only verified IPAs for automatic App Store Connect/TestFlight upload (never App Store submission); Android provides verified signed AABs for manual Google Play upload, preserving platform-specific release flows.

- Itinerary ordering lives only in `src/lib/itinerary-order.ts`; every loader/view (ProjectDetail, SharePage, join-project, TripOverview, PDF) must use it — keeps all screens in the same order.
- A day is Hybrid only when its number is in `travel_projects.hybrid_days`; never infer the mode from `sort_order` values — legacy data has arbitrary non-zero ranks.
- In Hybrid days the DB trigger `itinerary_hybrid_rank` is the authority for timed/inserted/moved item ranks; the client only mirrors it optimistically — keeps share-page edits (edge functions) consistent.
- Legacy → Hybrid initialization and rank re-spacing go through the single RPC `apply_hybrid_day_order` — ranks and marker must change in one transaction.
- When `itinerary_items.original_amount` is set it is the source of truth; `price` (TWD integer) is derived from it by the DB trigger `itinerary_sync_price_from_original` — protects foreign amounts from older app versions that only write `price`.
- All money totals go through `src/lib/currency.ts` (`sumPerPerson` / `itemAmounts`), summing exact values and rounding once — keeps list, share page, cards and PDF identical.
- Password-guest drag on SharePage goes only through the `reorder-day` action of `verify-edit-password` (plan logic in its `reorder.ts`, mirroring itinerary-order); the RPC `apply_hybrid_day_order` is unusable there because `can_modify_project` needs auth.uid().
- One-time tutorials: selection rules live only in `src/lib/tutorials.ts`, seen-state is per account in `user_tutorial_seen` (missing row = unseen, never stored on projects) — keeps shared members independent and old accounts eligible without backfill.
- Images the native app must show offline are bundled from `src/assets` (not CDN asset pointers) — the Capacitor container cannot resolve `/__l5e/` URLs.
- A tutorial that needs a control's own menu open asks `CoachMark` for it (`companionSelector` + `onAnchorReady`) and reuses the real menu; never copy the menu into the bubble — keeps the tutorial and the feature visually identical.
- No tutorial test/preview mode ships in the app (removed before release); tutorials show only through `pickTutorial` and always record — production has no way to replay or skip conditions.
- Reuse ShareDialog for trip sharing. Only owners manage settings. On the detail page, joined editors of public trips can copy the existing link after a fresh permission check. Keep lobby sharing owner-only.

- Photo viewing links come only from `getSignedImageUrl`; when the direct request is refused it falls back to the `sign-project-images` function via `src/lib/image-signing.ts` (plan and drafts in `docs/security/storage-images/`) — the server decides who may view, and guests can never list a folder.
- Trip length and the deletion countdown are calendar-day maths in `src/lib/trip-rules.ts`, whose cleanup constants mirror `cleanup-expired-projects` and its schedule — keeps "today/tomorrow" equal to the real deletion.
