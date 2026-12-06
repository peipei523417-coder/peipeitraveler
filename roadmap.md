# Native version consistency

- [x] Remove Codemagic version overrides; keep Xcode as iOS source.
- [x] Add pre-build source checks and post-build IPA/AAB comparison gates.
- [x] Derive Android output names from the verified signed AAB version.
- [x] Preserve iOS automatic App Store Connect/TestFlight upload after snapshot and explicit 6.1.81 / 123 IPA verification; never submit to App Store review.
- [x] Keep Android signed AAB download and manual Google Play upload unchanged.
- [x] Test Codemagic publishing configuration and verify mismatched IPAs never enter the publishing directory (six fixture/configuration tests passed).
- [x] Run six verifier tests and validate workflow YAML/shell syntax.
- [ ] Verify real IPA/AAB and store-upload versions — blocked: no artifacts or authenticated CI access in this sandbox; user must run existing CI and provide artifacts. No native builds, store upload, deployment or publishing performed.
# Feature tutorials & PDF link (6.1.82 / 124, 1.3.38 / 165)

- [x] Per-account tutorial records table (`user_tutorial_seen`).
- [x] Four one-time tutorial bubbles (icons after first saved item — confirmed by user; move date; drag untimed; overview).
- [x] Lobby reminder: "匯出 PDF" link to the existing export entry.
- [x] Version bump iOS 6.1.82 (124) / Android 1.3.38 (165), incl. Codemagic upload gate.
- [x] Verified in browser at 320px with a test account; vitest + version/publishing tests pass.
- [ ] Real-device iOS/Android check and native builds — blocked: needs the user to run Codemagic / GitHub Actions.

# Tutorial polish (Dec 6)

- [x] Pale blue bubbles, new move-date wording, icon tip opens the real eight-icon menu right after an item is added (verified at 320/360/390/430px with a temporary test account).
- [x] Admin-only tutorial test mode (tester list in backend; verified ordinary account has no entry, tester replays record nothing).
- [ ] Two-account shared-project independence check and real-device check — need a second account / native builds.

# Next version (after 6.1.82 / 124, 1.3.38 / 165)

- [ ] In-project share entry (share-2 icon right of 總覽, reuse the lobby's existing share dialog and permissions; spec: user upload "請在目前 PeiTravel 專案內新增分享入口") — deferred by the user to the next version; bump both platforms by one when built.
