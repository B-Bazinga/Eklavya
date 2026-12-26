import type { Move } from "@eklavya/engine";
import { useEffect, useRef, type RefObject } from "react";
import type { Classroom } from "../live/classroom";
import type { PenStroke } from "../live/store";

/** The board: moved with one finger or the mouse, drawn on with the pen. */
export function Surface({ svg, room, pen, onChoose }: { svg: RefObject<SVGSVGElement | null>; room: Classroom; pen: PenStroke["pen"] | null; /** A picture was chosen, or none. */ onChoose: (id: string | null) => void }) {
  const fingers = useRef(new Map<number, [number, number]>());
  const drawing = useRef<number | null>(null);
  /** The picture in the hand: how it lay, and where it was taken. */
  const held = useRef<{ id: string; corner: boolean; from: [number, number]; was: Move; now: Move } | null>(null);
  useEffect(() => {
    const el = svg.current!;
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      if (room.state.phase === "start") return;
      if (e.ctrlKey || e.metaKey) room.view?.zoom(Math.exp(-e.deltaY * 0.01), at(e));
      else room.view?.pan(-e.deltaX - (e.shiftKey ? e.deltaY : 0), e.shiftKey ? 0 : -e.deltaY);
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, [svg, room]);

  const at = (e: { clientX: number; clientY: number }): [number, number] => {
    const r = svg.current!.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  };
  const finish = (keep: boolean) => {
    drawing.current = null;
    const stroke = room.view?.endStroke();
    if (!stroke) return;
    if (keep) room.drew(stroke);
    else room.view?.undoStroke();
  };
  return (
    <svg ref={svg} className={`board ${pen ? "cursor-crosshair" : "cursor-grab active:cursor-grabbing"}`} role="group" aria-label="Board"
      onPointerDown={(e) => {
        if (room.state.phase === "start") return;
        e.currentTarget.setPointerCapture(e.pointerId);
        fingers.current.set(e.pointerId, at(e));
        // A real pen always draws. The middle button always moves.
        if ((pen || e.pointerType === "pen") && e.button === 0 && fingers.current.size === 1) {
          drawing.current = e.pointerId;
          room.view?.startStroke(room.view.toBoard(e.clientX, e.clientY), pen ?? "ink");
        } else if (drawing.current !== null) finish(false);
        else if (e.button === 0 && fingers.current.size === 1 && !room.state.replaying) {
          const p = room.view!.toBoard(e.clientX, e.clientY);
          const hit = room.view!.beneath(p);
          if (hit) held.current = { ...hit, from: p, was: room.view!.moveOf(hit.id), now: room.view!.moveOf(hit.id) };
          room.view!.choose(hit?.id ?? null);
          onChoose(hit?.id ?? null);
        }
        if (fingers.current.size > 1) held.current = null;
      }}
      onPointerUp={(e) => { fingers.current.delete(e.pointerId); const h = held.current; held.current = null; if (h && h.now !== h.was) room.movePicture(h.id, h.now, true); if (drawing.current === e.pointerId) finish(true); }}
      onPointerCancel={(e) => { fingers.current.delete(e.pointerId); if (drawing.current === e.pointerId) finish(false); }}
      onPointerMove={(e) => {
        const before = fingers.current.get(e.pointerId);
        if (!before) return;
        if (drawing.current === e.pointerId) {
          for (const p of e.nativeEvent.getCoalescedEvents?.() ?? [e.nativeEvent]) room.view?.moveStroke(room.view.toBoard(p.clientX, p.clientY));
          return;
        }
        const h = held.current;
        if (h) {
          const p = room.view!.toBoard(e.clientX, e.clientY);
          const o = room.view!.originOf(h.id);
          if (!o) return;
          if (h.corner) h.now = { ...h.was, k: Math.min(4, Math.max(0.25, (p[0] - o.x - h.was.dx) / o.w)) };
          // A click is not a movement.
          else if (h.now !== h.was || Math.hypot(p[0] - h.from[0], p[1] - h.from[1]) * room.view!.view.k > 4) h.now = { ...h.was, dx: h.was.dx + p[0] - h.from[0], dy: h.was.dy + p[1] - h.from[1] };
          if (h.now !== h.was) room.movePicture(h.id, h.now, false);
          return;
        }
        const other = [...fingers.current].find(([id]) => id !== e.pointerId)?.[1];
        const now = at(e);
        if (other) {
          const d = (p: [number, number]) => Math.hypot(p[0] - other[0], p[1] - other[1]) || 1;
          room.view?.zoom(d(now) / d(before), [(now[0] + other[0]) / 2, (now[1] + other[1]) / 2]);
          room.view?.pan((now[0] - before[0]) / 2, (now[1] - before[1]) / 2);
        } else room.view?.pan(now[0] - before[0], now[1] - before[1]);
        fingers.current.set(e.pointerId, now);
      }} />
  );
}
