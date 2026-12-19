import { describe, expect, it, beforeAll } from "vitest";
import { act } from "react";
import { createRoot } from "react-dom/client";
import i18n from "@/i18n";
import { ExpiryWarningDialog } from "@/components/ExpiryWarningDialog";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const show = (daysRemaining: number) => {
  const host = document.createElement("div");
  document.body.appendChild(host);
  const root = createRoot(host);
  act(() => {
    root.render(<ExpiryWarningDialog open onOpenChange={() => {}} daysRemaining={daysRemaining} />);
  });
  const dialog = document.querySelector('[role="alertdialog"]');
  const title = dialog?.querySelector("h2")?.textContent ?? "";
  const body = dialog?.textContent ?? "";
  act(() => root.unmount());
  host.remove();
  return { title, body };
};

describe("automatic deletion reminder wording", () => {
  beforeAll(async () => {
    await i18n.changeLanguage("zh-TW");
  });

  it("shows the real number of days for 2 to 7 days left", () => {
    for (const days of [7, 3, 2]) {
      const { title, body } = show(days);
      expect(title).toBe(`行程將於 ${days} 天後自動刪除`);
      expect(body).toContain("旅程結束 7 天後，系統將自動刪除行程。");
      expect(body).toContain("如需保留，請提前匯出 PDF。");
    }
  });

  it("says tomorrow when 1 day is left", () => {
    const { title, body } = show(1);
    expect(title).toBe("行程將於明天自動刪除");
    expect(body).toContain("如需保留行程，請記得提前匯出 PDF。");
  });

  it("says today on the deletion day", () => {
    const { title, body } = show(0);
    expect(title).toBe("行程將於今天自動刪除");
    expect(body).toContain("如需保留行程，請立即匯出 PDF。");
  });

  it("never shows a wrong countdown for a negative, fractional or missing value", () => {
    for (const bad of [-1, 2.5, NaN, 99, undefined as unknown as number]) {
      const { title } = show(bad);
      expect(title).toBe("行程即將自動刪除");
      expect(title).not.toMatch(/NaN|undefined|null|-/);
    }
  });
});
