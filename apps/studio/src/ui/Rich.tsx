import { Fragment } from "react";
import { renderMath } from "../board/measure";

/** Text with formulas between $ signs. */
export const Rich = ({ children }: { children: string }) => (
  <>
    {children.split(/(\$[^$]+\$)/).map((part, i) =>
      /^\$[^$]+\$$/.test(part) ? <span key={i} dangerouslySetInnerHTML={{ __html: renderMath(part.slice(1, -1)) }} /> : <Fragment key={i}>{part}</Fragment>)}
  </>
);
