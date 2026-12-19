import { beforeEach, describe, expect, it, vi } from "vitest";

const invoke = vi.fn();
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { functions: { invoke: (...args: unknown[]) => invoke(...args) } },
}));

const P1 = "11111111-1111-4111-8111-111111111111";
const P2 = "22222222-2222-4222-8222-222222222222";

async function load() {
  vi.resetModules();
  return import("@/lib/image-signing");
}

describe("photo links through the backend function", () => {
  beforeEach(() => invoke.mockReset());

  it("asks once per project for a whole page of photos", async () => {
    const { signViaFunction } = await load();
    invoke.mockImplementation(async (_name?: string, options?: { body: { paths: string[] } }) => ({
      data: { urls: Object.fromEntries((options?.body.paths ?? []).map((p) => [p, `signed:${p}`])) },
      error: null,
    }));

    const urls = await Promise.all([
      signViaFunction(`${P1}/a.jpg`),
      signViaFunction(`${P1}/b.jpg`),
      signViaFunction(`${P1}/a.jpg`),
      signViaFunction(`${P2}/c.jpg`),
    ]);

    expect(urls).toEqual([`signed:${P1}/a.jpg`, `signed:${P1}/b.jpg`, `signed:${P1}/a.jpg`, `signed:${P2}/c.jpg`]);
    expect(invoke).toHaveBeenCalledTimes(2);
    expect(invoke).toHaveBeenCalledWith("sign-project-images", {
      body: { projectId: P1, paths: [`${P1}/a.jpg`, `${P1}/b.jpg`] },
    });
  });

  it("gives no link for a photo the backend did not approve", async () => {
    const { signViaFunction, shouldSkipDirectSigning } = await load();
    invoke.mockResolvedValue({ data: { urls: {} }, error: null });
    expect(await signViaFunction(`${P1}/secret.jpg`)).toBeUndefined();
    expect(shouldSkipDirectSigning(`${P1}/secret.jpg`)).toBe(false);
  });

  it("stops asking for the session when the function is not deployed", async () => {
    const { signViaFunction } = await load();
    invoke.mockResolvedValue({ data: null, error: { context: { status: 404 } } });
    expect(await signViaFunction(`${P1}/a.jpg`)).toBeUndefined();
    expect(await signViaFunction(`${P1}/b.jpg`)).toBeUndefined();
    expect(invoke).toHaveBeenCalledTimes(1);
  });

  it("goes straight to the function for a project it already served, until the account changes", async () => {
    const { signViaFunction, shouldSkipDirectSigning, resetImageSigningState } = await load();
    invoke.mockResolvedValue({ data: { urls: { [`${P1}/a.jpg`]: "signed" } }, error: null });
    await signViaFunction(`${P1}/a.jpg`);
    expect(shouldSkipDirectSigning(`${P1}/z.jpg`)).toBe(true);
    expect(shouldSkipDirectSigning(`${P2}/z.jpg`)).toBe(false);
    resetImageSigningState();
    expect(shouldSkipDirectSigning(`${P1}/z.jpg`)).toBe(false);
  });

  it("never calls the backend for a path outside a project folder", async () => {
    const { signViaFunction } = await load();
    expect(await signViaFunction("not-a-project/a.jpg")).toBeUndefined();
    expect(invoke).not.toHaveBeenCalled();
  });
});
