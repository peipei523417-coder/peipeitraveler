import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { CoachMark } from "@/components/CoachMark";
import { useTutorials } from "@/hooks/useTutorials";
import { pickTutorial, type TutorialContext, type TutorialKey } from "@/lib/tutorials";

/** The app's real eight-icon menu (rendered by TimelineIconPicker). */
const ICON_MENU = "#timeline-icon-picker-menu";

const TEXT_KEYS: Record<TutorialKey, string> = {
  icons: "tutorialIcons",
  move_date: "tutorialMoveDate",
  drag_untimed: "tutorialDragUntimed",
  overview: "tutorialOverview",
};

interface ProjectTutorialsProps extends Omit<TutorialContext, "seen" | "newItemOnScreen"> {
  /** Signed-in account; tutorials are recorded for this account only. */
  userId: string | null | undefined;
  /** Item the user just added and that is on screen, if any. */
  iconsItemId: string | null;
}

/** Real control each tutorial points at. */
function anchorFor(key: TutorialKey, iconsItemId: string | null): string {
  switch (key) {
    case "icons":
      return iconsItemId ? `[data-row-icon="${CSS.escape(iconsItemId)}"] button` : "[data-row-icon] button";
    case "move_date":
      return '[data-coach="move-date"]';
    case "drag_untimed":
      return '[data-row-card][data-untimed="true"]';
    case "overview":
      return '[data-coach="overview"]';
  }
}

/** Shows at most one one-time tutorial bubble on the itinerary page. */
export function ProjectTutorials({ userId, iconsItemId, ...ctx }: ProjectTutorialsProps) {
  const { t } = useTranslation();
  const { seen, markSeen } = useTutorials(userId);
  const wanted = seen ? pickTutorial({ ...ctx, newItemOnScreen: !!iconsItemId, seen }) : null;

  const shownKey = wanted;

  // Keep the bubble that is on screen until it is dismissed or its conditions end.
  const [active, setActive] = useState<TutorialKey | null>(null);
  useEffect(() => {
    setActive(shownKey);
  }, [shownKey]);

  const current = wanted && active === wanted ? wanted : null;
  const anchor = current ? anchorFor(current, iconsItemId) : "";
  const isIcons = current === "icons";

  return (
    <>
      {current && (
        <CoachMark
          key={current}
          anchorSelector={anchor}
          text={t(TEXT_KEYS[current])}
          // The icon tip opens the item's own icon menu and stays clear of it.
          companionSelector={isIcons ? ICON_MENU : undefined}
          onAnchorReady={
            isIcons
              ? () => {
                  if (!document.querySelector(ICON_MENU)) document.querySelector<HTMLElement>(anchor)?.click();
                }
              : undefined
          }
          onDismiss={() => markSeen(current)}
        />
      )}

    </>
  );
}
