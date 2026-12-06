import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { TUTORIAL_KEYS, type TutorialKey } from "@/lib/tutorials";

const cacheKey = (userId: string) => `tutorialSeen:${userId}`;

function readLocal(userId: string): string[] {
  try {
    const raw = localStorage.getItem(cacheKey(userId));
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((k) => typeof k === "string") : [];
  } catch {
    return [];
  }
}

function writeLocal(userId: string, keys: Iterable<string>) {
  try {
    localStorage.setItem(cacheKey(userId), JSON.stringify([...keys]));
  } catch {
    /* storage unavailable — the account record is still written */
  }
}

async function saveRemote(userId: string, keys: string[]) {
  if (keys.length === 0) return;
  await supabase
    .from("user_tutorial_seen")
    .upsert(
      keys.map((tutorial_key) => ({ user_id: userId, tutorial_key })),
      { onConflict: "user_id,tutorial_key", ignoreDuplicates: true },
    );
}

/**
 * Per-account "already seen" state of the one-time tutorials.
 * `seen` stays null until the account's records are known, so a tutorial is
 * never shown again on a new phone before the records arrive.
 */
export function useTutorials(userId: string | null | undefined) {
  const [seen, setSeen] = useState<Set<string> | null>(null);
  const userIdRef = useRef(userId);
  userIdRef.current = userId;

  useEffect(() => {
    setSeen(null);
    if (!userId) return;
    let cancelled = false;
    const local = readLocal(userId);
    // Everything already seen on this device: no need to wait for the network.
    if (TUTORIAL_KEYS.every((k) => local.includes(k))) setSeen(new Set(local));

    void (async () => {
      const { data, error } = await supabase
        .from("user_tutorial_seen")
        .select("tutorial_key")
        .eq("user_id", userId);
      if (cancelled || error || !data) return;
      const remote = data.map((r) => r.tutorial_key);
      const merged = new Set([...remote, ...local]);
      writeLocal(userId, merged);
      setSeen((prev) => new Set([...(prev ?? []), ...merged]));
      // Records saved on this device while offline are pushed to the account.
      void saveRemote(userId, local.filter((k) => !remote.includes(k)));
    })();

    return () => {
      cancelled = true;
    };
  }, [userId]);

  const markSeen = useCallback((key: TutorialKey) => {
    const uid = userIdRef.current;
    if (!uid) return;
    setSeen((prev) => new Set([...(prev ?? []), key]));
    writeLocal(uid, new Set([...readLocal(uid), key]));
    void saveRemote(uid, [key]);
  }, []);

  return { seen, markSeen };
}
