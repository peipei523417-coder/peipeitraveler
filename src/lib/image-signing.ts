/**
 * Second way to get a viewing link for a project photo, used only when the
 * direct request is refused (a guest of a public trip once photo access is
 * limited to members). The backend function decides who may view; this file
 * only batches the requests so a page of photos costs one call per project.
 */
import { supabase } from "@/integrations/supabase/client";

const FUNCTION_NAME = "sign-project-images";
const BATCH_WINDOW_MS = 25;
const MAX_PATHS_PER_CALL = 100;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Waiter = (url: string | undefined) => void;

const pending = new Map<string, Map<string, Waiter[]>>();
let timer: ReturnType<typeof setTimeout> | null = null;
/** The function is not deployed yet: stop asking for the rest of this session. */
let functionMissing = false;
/** Projects whose photos this session can only get through the function. */
const functionOnlyProjects = new Set<string>();

export function projectIdOfPath(bucketPath: string): string | null {
  const id = bucketPath.split("/")[0];
  return UUID.test(id) ? id : null;
}

/** True when the direct request is known to be refused for this project. */
export function shouldSkipDirectSigning(bucketPath: string): boolean {
  const id = projectIdOfPath(bucketPath);
  return !!id && functionOnlyProjects.has(id);
}

/** Forget everything tied to the previous account (sign-out, account switch). */
export function resetImageSigningState(): void {
  functionOnlyProjects.clear();
  functionMissing = false;
}

export function signViaFunction(bucketPath: string): Promise<string | undefined> {
  const projectId = projectIdOfPath(bucketPath);
  if (!projectId || functionMissing) return Promise.resolve(undefined);

  return new Promise((resolve) => {
    let byPath = pending.get(projectId);
    if (!byPath) {
      byPath = new Map();
      pending.set(projectId, byPath);
    }
    const waiters = byPath.get(bucketPath) ?? [];
    waiters.push(resolve);
    byPath.set(bucketPath, waiters);
    if (!timer) timer = setTimeout(flush, BATCH_WINDOW_MS);
  });
}

async function flush(): Promise<void> {
  timer = null;
  const batches = Array.from(pending.entries());
  pending.clear();

  await Promise.all(
    batches.map(async ([projectId, byPath]) => {
      const paths = Array.from(byPath.keys());
      const urls: Record<string, string> = {};

      for (let i = 0; i < paths.length && !functionMissing; i += MAX_PATHS_PER_CALL) {
        try {
          const { data, error } = await supabase.functions.invoke(FUNCTION_NAME, {
            body: { projectId, paths: paths.slice(i, i + MAX_PATHS_PER_CALL) },
          });
          if (error) {
            const status = (error as { context?: { status?: number } }).context?.status;
            if (status === 404) functionMissing = true;
          } else if (data?.urls && typeof data.urls === "object") {
            Object.assign(urls, data.urls);
          }
        } catch {
          // Network failure: these photos stay unsigned and are retried on the next render.
        }
      }

      if (Object.keys(urls).length > 0) functionOnlyProjects.add(projectId);
      byPath.forEach((waiters, path) => waiters.forEach((resolve) => resolve(urls[path])));
    }),
  );
}
