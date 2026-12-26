import { flushSync } from "react-dom";
import { useSyncExternalStore } from "react";
import { settings } from "../live/settings";

const root = document.documentElement;
const watch = (f: () => void) => { const o = new MutationObserver(f); o.observe(root, { attributeFilter: ["data-ground"] }); return () => o.disconnect(); };
export const useNight = () => useSyncExternalStore(watch, () => root.dataset.ground === "slate");

/** Day becomes night, or night day, in a circle that grows out of what was pressed. */
export function turn(from?: Element | null) {
  const change = () => flushSync(() => settings.setGround(root.dataset.ground === "slate" ? "paper" : "slate"));
  if (!document.startViewTransition || matchMedia("(prefers-reduced-motion: reduce)").matches) return change();
  const r = from?.getBoundingClientRect();
  const x = r ? r.x + r.width / 2 : innerWidth / 2, y = r ? r.y + r.height / 2 : 0;
  root.classList.add("turning");
  const t = document.startViewTransition(change);
  void t.ready.then(() => root.animate({ clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(${Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y))}px at ${x}px ${y}px)`] }, { duration: 620, easing: "cubic-bezier(0.5, 0, 0.2, 1)", pseudoElement: "::view-transition-new(root)" }), () => {});
  void t.finished.finally(() => root.classList.remove("turning"));
}
