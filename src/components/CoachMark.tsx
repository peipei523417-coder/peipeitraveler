import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";

interface CoachMarkProps {
  /** CSS selector of the real control the arrow must point at. */
  anchorSelector: string;
  text: string;
  /**
   * A menu that belongs to the control and must stay fully usable (never
   * covered). The bubble waits for it and is placed clear of both.
   */
  companionSelector?: string;
  /** Called once when the control is on screen but its companion is not open yet. */
  onAnchorReady?: () => void;
  /** Called once when the user taps anywhere (close, skip or continue). */
  onDismiss: () => void;
}

interface Layout {
  top: number;
  left: number;
  arrowLeft: number;
  below: boolean;
  /** Length of the pointer line when the bubble sits away from its control (0 = touching). */
  stem: number;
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
export function CoachMark({ anchorSelector, text, companionSelector, onAnchorReady, onDismiss }: CoachMarkProps) {
  const bubbleRef = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  const [layout, setLayout] = useState<Layout | null>(null);
  const shownRef = useRef(false);
  const dismissRef = useRef(onDismiss);
  dismissRef.current = onDismiss;
  const anchorReadyRef = useRef(onAnchorReady);
  anchorReadyRef.current = onAnchorReady;
  const anchorReadyFiredRef = useRef(false);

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
        const companion = companionSelector ? document.querySelector<HTMLElement>(companionSelector) : null;
        if (anchorVisible && companionSelector && !companion && !anchorReadyFiredRef.current && !isTyping()) {
          // Ask the owner to open the control's menu; the bubble follows it.
          anchorReadyFiredRef.current = true;
          anchorReadyRef.current?.();
        }
        if (anchorVisible && (!companionSelector || companion) && (shownRef.current || !isTyping())) {
          const w = bubble.offsetWidth;
          const h = bubble.offsetHeight;
          const minTop = EDGE + safe.top;
          const maxBottom = vh - EDGE - safe.bottom;
          // Area the bubble must not cover: the control plus its open menu.
          const m = companion?.getBoundingClientRect();
          const keepTop = m ? Math.min(r.top, m.top) : r.top;
          const keepBottom = m ? Math.max(r.bottom, m.bottom) : r.bottom;
          const fitsBelow = keepBottom + GAP + h <= maxBottom;
          const fitsAbove = keepTop - GAP - h >= minTop;
          const below = fitsBelow || (!fitsAbove && maxBottom - keepBottom >= keepTop - minTop);
          const top = below ? keepBottom + GAP : keepTop - GAP - h;
          const reach = below ? top - r.bottom : r.top - (top + h);
          const stem = reach > GAP + 2 ? Math.round(reach - 4) : 0;
          const minLeft = EDGE + safe.left;
          const maxLeft = Math.max(minLeft, vw - EDGE - safe.right - w);
          const left = Math.min(Math.max(cx - w / 2, minLeft), maxLeft);
          const arrowLeft = Math.min(Math.max(cx - left, 16), w - 16) - bubble.clientLeft;
          next = { top, left, arrowLeft, below, stem };
        }
      }

      const key = next ? `${next.top}|${next.left}|${next.arrowLeft}|${next.below}|${next.stem}` : "";
      if (key !== last) {
        last = key;
        if (next) shownRef.current = true;
        setLayout(next);
      }
    };

    frame = requestAnimationFrame(update);
    return () => cancelAnimationFrame(frame);
  }, [ready, anchorSelector, companionSelector]);

  // Any tap — on the bubble, its close mark or anywhere else — counts as seen.
  const visible = !!layout;
  useEffect(() => {
    if (!visible) return;
    // A tap on the bubble itself closes it on release, so the tap never falls
    // through to the control underneath; a tap elsewhere closes it at once.
    const onBubble = (e: Event) => !!bubbleRef.current && bubbleRef.current.contains(e.target as Node);
    const down = (e: Event) => {
      if (!onBubble(e)) dismissRef.current();
    };
    const click = (e: Event) => {
      if (onBubble(e)) dismissRef.current();
    };
    document.addEventListener("pointerdown", down, true);
    document.addEventListener("click", click, true);
    return () => {
      document.removeEventListener("pointerdown", down, true);
      document.removeEventListener("click", click, true);
    };
  }, [visible]);

  if (!ready) return null;

  const below = layout?.below !== false;
  const stem = layout?.stem ?? 0;

  return createPortal(
    <div
      ref={bubbleRef}
      data-coach-mark
      role="status"
      className="fixed z-[80] w-max max-w-[min(18rem,calc(100vw-16px))] rounded-2xl border border-[hsl(var(--coach-border))] bg-[hsl(var(--coach))] text-[hsl(var(--coach-foreground))] shadow-[0_8px_24px_-6px_hsl(207_70%_45%/0.28)]"
      style={{
        top: layout?.top ?? 0,
        left: layout?.left ?? 0,
        visibility: layout ? "visible" : "hidden",
        pointerEvents: layout ? "auto" : "none",
      }}
    >
      {stem > 0 ? (
        // Bubble sits clear of an open menu: a thin pointer reaches the control.
        <span
          aria-hidden
          data-coach-arrow
          className={"pointer-events-none absolute flex -translate-x-1/2 items-center " + (below ? "bottom-full flex-col" : "top-full flex-col-reverse")}
          style={{ left: layout?.arrowLeft ?? 0, height: stem }}
        >
          <span
            className={
              "h-0 w-0 border-x-[6px] border-x-transparent " +
              (below ? "border-b-[8px] border-b-[hsl(var(--primary))]" : "border-t-[8px] border-t-[hsl(var(--primary))]")
            }
          />
          <span className="w-0.5 flex-1 rounded-full bg-[hsl(var(--primary))]" />
        </span>
      ) : (
        <span
          aria-hidden
          data-coach-arrow
          className={
            "absolute h-3 w-3 -translate-x-1/2 rotate-45 border-[hsl(var(--coach-border))] bg-[hsl(var(--coach))] " +
            (below ? "-top-[7px] border-l border-t" : "-bottom-[7px] border-b border-r")
          }
          style={{ left: layout?.arrowLeft ?? 0 }}
        />
      )}
      <div className="relative flex items-start gap-2 py-3 pl-4 pr-2">
        <p className="min-w-0 flex-1 whitespace-pre-line break-words text-sm font-bold leading-relaxed">{text}</p>
        <span aria-hidden className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[hsl(var(--coach-foreground)/0.55)]">
          <X className="h-4 w-4" />
        </span>
      </div>
    </div>,
    document.body,
  );
}
