import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

/**
 * True only for accounts on the backend's tester list (`user_roles`).
 * Always asked from the backend for the signed-in account — never taken from
 * the URL, device storage or a global switch — and false until confirmed.
 */
export function useTutorialTester(userId: string | null | undefined): boolean {
  const [isTester, setIsTester] = useState(false);

  useEffect(() => {
    setIsTester(false);
    if (!userId) return;
    let cancelled = false;
    void (async () => {
      const { data, error } = await supabase
        .from("user_roles")
        .select("role")
        .eq("user_id", userId)
        .eq("role", "tutorial_tester")
        .maybeSingle();
      if (!cancelled) setIsTester(!error && !!data);
    })();
    return () => {
      cancelled = true;
    };
  }, [userId]);

  return isTester;
}
