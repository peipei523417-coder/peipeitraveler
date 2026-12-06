import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";

interface CoachMarkProps {
  /** CSS selector of the real control the arrow must point at. */
  anchorSelector: string;
  text: string;
  imageSrc?: string;
  imageAlt?: string;
  /** Called once when the user taps anywhere (close, skip or continue). */
  onDismiss: () => void;
}

interface Layout {
  top: number;
  left: number;
  arrowLeft: number;
  below: boolean;
}

const GAP = 10; // distance between the control and the bubble
const EDGE = 8; // minimum distance from the screen edges
const APPEAR_DELAY_MS = 600;

function readSafeArea() {
  const probe = document.createElement("div");
  probe.style.cssText =
    "position:fixed;visibility:hidden;pointer-events:none;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)";
  document.body.appendChild(probe);
  const cs = getComputedStyle(probe);
  const area = {
    top: parseFloat(cs.paddingTop) || 0,
    right: parseFloat(cs.paddingRight) || 0,
    bottom: parseFloat(cs.paddingBottom) || 0,
    left: parseFloat(cs.paddingLeft) || 0,
  };
  probe.remove();
  return area;
}

function isTyping() {
  const el = document.activeElement as HTMLElement | null;
  return !!el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable);
}

/**
 * A small tip bubble anchored to a real control. It follows the control while
 * the page scrolls or resizes, flips above/below and stays inside the screen
 * (including notch / system-bar safe areas). It never covers its control.
 */
export function CoachMark({ anchorSelector, text, imageSrc, imageAlt = "", onDismiss }: CoachMarkProps) {
  const bubbleRef = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  const [layout, setLayout] = useState<Layout | null>(null);
  const shownRef = useRef(false);
  const dismissRef = useRef(onDismiss);
  dismissRef.current = onDismiss;

  useEffect(() => {
    const timer = setTimeout(() => setReady(true), APPEAR_DELAY_MS);
    return () => clearTimeout(timer);
  }, []);

  useLayoutEffect(() => {
    if (!ready) return;
    const safe = readSafeArea();
    let frame = 0;
    let last = "";

    const update = () => {
      frame = requestAnimationFrame(update);
      const bubble = bubbleRef.current;
      const anchor = document.querySelector<HTMLElement>(anchorSelector);
      let next: Layout | null = null;

      if (bubble && anchor) {
        const r = anchor.getBoundingClientRect();
        const vw = window.innerWidth;
        const vh = window.innerHeight;
        const cx = r.left + r.width / 2;
        const cy = r.top + r.height / 2;
        const hit = cx >= 0 && cx <= vw && cy >= 0 && cy <= vh ? document.elementFromPoint(cx, cy) : null;
        // The control must really be on screen and not covered by a header,
        // dialog or menu; and we never pop up while the user is typing.
        const anchorVisible =
          r.width > 0 && !!hit && (anchor.contains(hit) || hit.contains(anchor));
        if (anchorVisible && (shownRef.current || !isTyping())) {
          const w = bubble.offsetWidth;
          const h = bubble.offsetHeight;
          const minTop = EDGE + safe.top;
          const maxBottom = vh - EDGE - safe.bottom;
          const fitsBelow = r.bottom + GAP + h <= maxBottom;
          const fitsAbove = r.top - GAP - h >= minTop;
          const below = fitsBelow || (!fitsAbove && maxBottom - r.bottom >= r.top - minTop);
          const top = below ? r.bottom + GAP : r.top - GAP - h;
          const minLeft = EDGE + safe.left;
          const maxLeft = Math.max(minLeft, vw - EDGE - safe.right - w);
          const left = Math.min(Math.max(cx - w / 2, minLeft), maxLeft);
          const arrowLeft = Math.min(Math.max(cx - left, 16), w - 16);
          next = { top, left, arrowLeft, below };
        }
      }

      const key = next ? `${next.top}|${next.left}|${next.arrowLeft}|${next.below}` : "";
      if (key !== last) {
        last = key;
        if (next) shownRef.current = true;
        setLayout(next);
      }
    };

    frame = requestAnimationFrame(update);
    return () => cancelAnimationFrame(frame);
  }, [ready, anchorSelector]);

  // Any tap — on the bubble, its close mark or anywhere else — counts as seen.
  const visible = !!layout;
  useEffect(() => {
    if (!visible) return;
    const handler = () => dismissRef.current();
    document.addEventListener("pointerdown", handler, true);
    return () => document.removeEventListener("pointerdown", handler, true);
  }, [visible]);

  if (!ready) return null;

  return createPortal(
    <div
      ref={bubbleRef}
      data-coach-mark
      role="status"
      className="fixed z-[80] w-max max-w-[min(18rem,calc(100vw-16px))] rounded-2xl border border-primary/30 bg-card text-card-foreground shadow-lg"
      style={{
        top: layout?.top ?? 0,
        left: layout?.left ?? 0,
        visibility: layout ? "visible" : "hidden",
        pointerEvents: layout ? "auto" : "none",
      }}
    >
      <span
        aria-hidden
        className={
          "absolute h-3 w-3 -translate-x-1/2 rotate-45 border-primary/30 bg-card " +
          (layout?.below === false ? "-bottom-[7px] border-b border-r" : "-top-[7px] border-l border-t")
        }
        style={{ left: layout?.arrowLeft ?? 0 }}
      />
      <div className="relative flex items-start gap-2 py-3 pl-4 pr-2">
        <div className="min-w-0 flex-1">
          <p className="whitespace-pre-line break-words text-sm font-bold leading-relaxed">{text}</p>
          {imageSrc && (
            <img
              src={imageSrc}
              alt={imageAlt}
              width={191}
              height={99}
              className="mt-2 block h-auto w-[191px] max-w-full"
            />
          )}
        </div>
        <span aria-hidden className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-muted-foreground">
          <X className="h-4 w-4" />
        </span>
      </div>
    </div>,
    document.body,
  );
}
