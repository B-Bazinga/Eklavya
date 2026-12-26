import { useEffect, useState } from "react";
import { doodle, doodlesReady } from "../board/doodles";

/** One of the small ink drawings, in the colour of the text around it. */
export function Doodle({ name, className = "" }: { name: string; className?: string }) {
  const [, setReady] = useState(false);
  useEffect(() => { let gone = false; void doodlesReady().then(() => { if (!gone) setReady(true); }); return () => { gone = true; }; }, []);
  const d = doodle(name);
  return <svg aria-hidden viewBox={d ? `${(d[0] - 300) / 2} ${(d[1] - 300) / 2} 300 300` : "0 0 300 300"} className={`block ${className}`} fill="currentColor">{d && <path fillRule="evenodd" d={d[2]} />}</svg>;
}
