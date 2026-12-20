import { describe, expect, it, vi } from "vitest";
import { canCopyPublicTrip, tripShareMode } from "../lib/project-sharing";

const state = vi.hoisted(() => ({ role: "editor", visible: true, failed: false }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: { getUser: async () => ({ data: { user: { id: "member", email: "member@example.org" } } }) },
    from: (table: string) => ({
      select() { return this; },
      eq() { return this; },
      async maybeSingle() {
        return {
          data: table === "travel_projects" ? { is_public: state.visible } : { role: state.role },
          error: state.failed ? new Error("Offline") : null,
        };
      },
    }),
  },
}));

describe("Trip sharing", () => {
  it("reserves management for the confirmed owner", () => {
    expect(tripShareMode({ ownerId: "me" }, "me")).toBe("manage");
    expect(tripShareMode({ ownerId: "other" }, "me")).toBeNull();
    expect(tripShareMode({}, "me")).toBeNull();
  });

  it("only offers a copy action to public-trip editors", () => {
    const trip = { isJoined: true, joinedRole: "editor", isPublic: true } as const;
    expect(tripShareMode(trip, "member")).toBe("copy");
    expect(tripShareMode(trip, undefined)).toBeNull();
    expect(tripShareMode({ ...trip, isPublic: false }, "member")).toBeNull();
    expect(tripShareMode({ ...trip, joinedRole: "viewer" }, "member")).toBeNull();
  });

  it("checks live visibility, membership, query failures and account changes", async () => {
    const check = () => canCopyPublicTrip("trip", "member");
    expect(await check()).toBe(true);
    expect(await canCopyPublicTrip("trip", "different")).toBe(false);
    state.visible = false;
    expect(await check()).toBe(false);
    state.visible = true;
    state.role = "viewer";
    expect(await check()).toBe(false);
    state.role = "editor";
    state.failed = true;
    expect(await check()).toBe(false);
  });
});
