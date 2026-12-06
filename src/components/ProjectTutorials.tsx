import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { CoachMark } from "@/components/CoachMark";
import { useTutorials } from "@/hooks/useTutorials";
import { pickTutorial, type TutorialContext, type TutorialKey } from "@/lib/tutorials";
import iconsGuide from "@/assets/timeline-icons/icons-guide.png";

/** Real controls each tutorial points at. */
const ANCHORS: Record<TutorialKey, string> = {
  icons: "[data-row-icon] button",
  move_date: '[data-coach="move-date"]',
  drag_untimed: '[data-row-card][data-untimed="true"]',
  overview: '[data-coach="overview"]',
};

const TEXT_KEYS: Record<TutorialKey, string> = {
  icons: "tutorialIcons",
  move_date: "tutorialMoveDate",
  drag_untimed: "tutorialDragUntimed",
  overview: "tutorialOverview",
};

interface ProjectTutorialsProps extends Omit<TutorialContext, "seen"> {
  /** Signed-in account; tutorials are recorded for this account only. */
  userId: string | null | undefined;
}

/** Shows at most one one-time tutorial bubble on the itinerary page. */
export function ProjectTutorials({ userId, ...ctx }: ProjectTutorialsProps) {
  const { t } = useTranslation();
  const { seen, markSeen } = useTutorials(userId);
  const wanted = seen ? pickTutorial({ ...ctx, seen }) : null;

  // Keep the bubble that is on screen until it is dismissed or its conditions end.
  const [active, setActive] = useState<TutorialKey | null>(null);
  useEffect(() => {
    setActive(wanted);
  }, [wanted]);

  if (!active || active !== wanted) return null;

  return (
    <CoachMark
      key={active}
      anchorSelector={ANCHORS[active]}
      text={t(TEXT_KEYS[active])}
      imageSrc={active === "icons" ? iconsGuide : undefined}
      onDismiss={() => markSeen(active)}
    />
  );
}
