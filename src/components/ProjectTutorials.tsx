import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { CoachMark } from "@/components/CoachMark";
import { useTutorials } from "@/hooks/useTutorials";
import { useTutorialTester } from "@/hooks/useTutorialTester";
import { pickTutorial, resolveTutorial, TUTORIAL_KEYS, type TutorialContext, type TutorialKey } from "@/lib/tutorials";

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

/** Tester-only panel labels (seen by designated test accounts only). */
const TEST_LABELS: Record<TutorialKey, { name: string; hint: string }> = {
  icons: { name: "小圖示", hint: "這一天需要至少一筆行程" },
  move_date: { name: "移動日期", hint: "選擇後請打開任一筆行程的編輯畫面" },
  drag_untimed: { name: "無時間拖曳", hint: "這一天需要一筆沒有設定時間的行程" },
  overview: { name: "總覽", hint: "指向上方的總覽按鈕" },
};

/** Shows at most one one-time tutorial bubble on the itinerary page. */
export function ProjectTutorials({ userId, iconsItemId, ...ctx }: ProjectTutorialsProps) {
  const { t } = useTranslation();
  const { seen, markSeen } = useTutorials(userId);
  const wanted = seen ? pickTutorial({ ...ctx, newItemOnScreen: !!iconsItemId, seen }) : null;

  // Test mode: designated accounts can replay a tutorial; nothing is recorded.
  const isTester = useTutorialTester(userId);
  const [preview, setPreview] = useState<TutorialKey | null>(null);
  const [panelOpen, setPanelOpen] = useState(false);
  const shown = resolveTutorial(wanted, preview, isTester);
  const shownKey = shown?.key ?? null;

  // Keep the bubble that is on screen until it is dismissed or its conditions end.
  const [active, setActive] = useState<TutorialKey | null>(null);
  useEffect(() => {
    setActive(shownKey);
  }, [shownKey]);

  const current = shown && active === shown.key ? shown : null;
  const anchor = current ? anchorFor(current.key, current.record ? iconsItemId : null) : "";
  const isIcons = current?.key === "icons";

  return (
    <>
      {current && (
        <CoachMark
          key={current.key + (current.record ? "" : ":preview")}
          anchorSelector={anchor}
          text={t(TEXT_KEYS[current.key])}
          // The icon tip opens the item's own icon menu and stays clear of it.
          companionSelector={isIcons ? ICON_MENU : undefined}
          onAnchorReady={
            isIcons
              ? () => {
                  if (!document.querySelector(ICON_MENU)) document.querySelector<HTMLElement>(anchor)?.click();
                }
              : undefined
          }
          onDismiss={() => (current.record ? markSeen(current.key) : setPreview(null))}
        />
      )}

      {isTester && (
        <div
          data-tutorial-test
          className="fixed left-2 z-[70] text-xs"
          style={{ bottom: "calc(env(safe-area-inset-bottom) + 12px)" }}
        >
          {panelOpen && (
            <div className="mb-2 w-56 rounded-xl border border-border bg-background p-2 shadow-lg">
              <p className="px-1 pb-1 font-bold text-foreground">教學測試（不會記錄）</p>
              {TUTORIAL_KEYS.map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => {
                    setPreview(k);
                    setPanelOpen(false);
                  }}
                  className="block w-full rounded-lg px-2 py-1.5 text-left hover:bg-muted"
                >
                  <span className="block font-bold text-foreground">{TEST_LABELS[k].name}</span>
                  <span className="block text-muted-foreground">{TEST_LABELS[k].hint}</span>
                </button>
              ))}
            </div>
          )}
          <button
            type="button"
            onClick={() => {
              if (preview) setPreview(null);
              else setPanelOpen((o) => !o);
            }}
            className="rounded-full border border-border bg-background/95 px-3 py-1.5 font-bold text-foreground shadow"
          >
            {preview ? `等待中：${TEST_LABELS[preview].name}（取消）` : "教學測試"}
          </button>
        </div>
      )}
    </>
  );
}
