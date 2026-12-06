import { describe, it, expect } from "vitest";
import { pickTutorial, resolveTutorial, type TutorialContext } from "@/lib/tutorials";
import { translations } from "@/i18n/translations";

const base: TutorialContext = {
  seen: new Set(),
  isViewer: false,
  moveDateVisible: false,
  busy: false,
  newItemOnScreen: false,
  currentDayItems: [],
  days: [],
};
const timed = { startTime: "09:00" };
const untimed = { startTime: "" };
const dayWith = { items: [timed] };

describe("one-time tutorials", () => {
  it("icon tip appears only right after the user adds an itinerary item", () => {
    expect(pickTutorial(base)).toBeNull();
    expect(pickTutorial({ ...base, currentDayItems: [timed] })).toBeNull();
    expect(pickTutorial({ ...base, currentDayItems: [timed], newItemOnScreen: true })).toBe("icons");
    expect(pickTutorial({ ...base, seen: new Set(["icons"]), currentDayItems: [timed], newItemOnScreen: true })).toBeNull();
  });
  it("move-date tip appears when the edit form shows the move-date button", () => {
    expect(pickTutorial({ ...base, moveDateVisible: true })).toBe("move_date");
  });
  it("drag tip needs at least two untimed items on the same day", () => {
    const seen = new Set(["icons"]);
    expect(pickTutorial({ ...base, seen, currentDayItems: [untimed, timed] })).toBeNull();
    expect(pickTutorial({ ...base, seen, currentDayItems: [untimed, untimed] })).toBe("drag_untimed");
  });
  it("overview tip needs items on at least three different days", () => {
    const seen = new Set(["icons", "drag_untimed"]);
    expect(pickTutorial({ ...base, seen, days: [dayWith, dayWith, { items: [] }] })).toBeNull();
    expect(pickTutorial({ ...base, seen, days: [dayWith, dayWith, dayWith] })).toBe("overview");
  });
  it("a tutorial already seen is never shown again", () => {
    const all = new Set(["icons", "move_date", "drag_untimed", "overview"]);
    const ctx = { ...base, seen: all, currentDayItems: [untimed, untimed], days: [dayWith, dayWith, dayWith] };
    expect(pickTutorial(ctx)).toBeNull();
    expect(pickTutorial({ ...ctx, moveDateVisible: true })).toBeNull();
  });
  it("read-only members only get the overview tip", () => {
    const ctx = { ...base, isViewer: true, currentDayItems: [untimed, untimed], days: [dayWith, dayWith, dayWith] };
    expect(pickTutorial(ctx)).toBe("overview");
    expect(pickTutorial({ ...ctx, moveDateVisible: true })).toBeNull();
  });
  it("nothing pops up while a dialog, export or other action is in progress", () => {
    expect(pickTutorial({ ...base, busy: true, currentDayItems: [untimed, untimed], days: [dayWith, dayWith, dayWith] })).toBeNull();
  });
  it("zh-TW tutorial copy is exactly the approved wording", () => {
    const tr = translations["zh-TW"].translation as Record<string, string>;
    expect(tr.tutorialIcons).toBe("行程一目了然！\n標記美食、住宿、可愛圖示");
    // One line break is allowed for small phones; the words are the approved ones.
    expect(tr.tutorialMoveDate.replace("\n", "")).toBe("想要這筆行程改日期，可以按這邊整個移動喔");
    expect(tr.tutorialDragUntimed).toBe("沒有設定時間的行程，可以長按拖曳，自由調整排列");
    expect(tr.tutorialOverview).toBe("「總覽」能一次查看全部安排，不用逐日切換喔！");
  });
  it("the lobby reminder keeps its wording and its PDF link text in every language", () => {
    const zh = translations["zh-TW"].translation as Record<string, string>;
    expect(zh.retentionReminderLine1 + zh.retentionReminderLine2).toBe(
      "小提醒：行程結束 7 天後會自動清除可以匯出 PDF 永久珍藏 ♡",
    );
    expect(zh.retentionReminderLinkText).toBe("匯出 PDF");
    for (const [lang, v] of Object.entries(translations)) {
      const tr = (v as { translation: Record<string, string> }).translation;
      expect(tr.retentionReminderLine2, lang).toContain(tr.retentionReminderLinkText);
    }
  });
  it("test mode replays a tutorial for testers only and never records it", () => {
    expect(resolveTutorial(null, "icons", true)).toEqual({ key: "icons", record: false });
    expect(resolveTutorial("overview", "icons", true)).toEqual({ key: "icons", record: false });
    // Not a tester: a preview request is ignored, the normal one-time flow applies.
    expect(resolveTutorial(null, "icons", false)).toBeNull();
    expect(resolveTutorial("overview", "icons", false)).toEqual({ key: "overview", record: true });
    expect(resolveTutorial("overview", null, true)).toEqual({ key: "overview", record: true });
  });
});
