/**
 * One-time feature tutorials. Pure selection logic lives here so every screen
 * applies the same rules; the "seen" state itself is stored per account.
 */
export const TUTORIAL_KEYS = ["icons", "move_date", "drag_untimed", "overview"] as const;
export type TutorialKey = (typeof TUTORIAL_KEYS)[number];

interface TutorialItem {
  startTime?: string | null;
}

export interface TutorialContext {
  /** Tutorials this account has already seen. */
  seen: ReadonlySet<string>;
  /** Read-only member of a shared project. */
  isViewer: boolean;
  /** The edit form is open and its "move date" button is on screen. */
  moveDateVisible: boolean;
  /** Any dialog, sheet, export or drag is in progress on the itinerary page. */
  busy: boolean;
  /** An item this user just added is on the timeline of the day on screen. */
  newItemOnScreen: boolean;
  /** Items of the day currently on screen. */
  currentDayItems: readonly TutorialItem[];
  /** All days of the project. */
  days: readonly { items?: readonly unknown[] | null }[];
}

/** Returns the single tutorial to show right now, or null. */
export function pickTutorial(ctx: TutorialContext): TutorialKey | null {
  const unseen = (k: TutorialKey) => !ctx.seen.has(k);

  if (ctx.moveDateVisible) {
    return !ctx.isViewer && unseen("move_date") ? "move_date" : null;
  }
  if (ctx.busy) return null;

  if (!ctx.isViewer) {
    if (unseen("icons") && ctx.newItemOnScreen) return "icons";
    const untimed = ctx.currentDayItems.filter((i) => !i.startTime).length;
    if (unseen("drag_untimed") && untimed >= 2) return "drag_untimed";
  }

  const daysWithItems = ctx.days.filter((d) => (d.items?.length ?? 0) > 0).length;
  if (unseen("overview") && daysWithItems >= 3) return "overview";

  return null;
}

/**
 * What the tutorial layer shows right now. A tester's preview replays a
 * tutorial with the very same bubble but is never recorded as seen.
 */
export function resolveTutorial(
  wanted: TutorialKey | null,
  preview: TutorialKey | null,
  isTester: boolean,
): { key: TutorialKey; record: boolean } | null {
  if (isTester && preview) return { key: preview, record: false };
  return wanted ? { key: wanted, record: true } : null;
}
