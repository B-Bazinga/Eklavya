import { Fragment, type ReactNode } from "react";
import { renderMath } from "../board/measure";
import { Rich } from "./Rich";

/** Text with **bold**, `code` and formulas. */
const Line = ({ children }: { children: string }) => <>{children.split(/(\*\*[^*]+\*\*|`[^`]+`)/).map((p, i) =>
  p.startsWith("**") && p.length > 4 ? <strong key={i} className="font-semibold"><Rich>{p.slice(2, -2)}</Rich></strong>
    : p.startsWith("`") && p.length > 2 ? <code key={i} className="rounded-md bg-line/60 px-1.5 py-0.5 font-mono text-[0.88em]">{p.slice(1, -1)}</code>
    : <Rich key={i}>{p}</Rich>)}</>;
const cells = (row: string) => row.trim().replace(/^\||\|$/g, "").split(/(?<!\\)\|/).map((c) => c.trim());

/** The Markdown that the detailed notes are written in. Everything becomes React text, so nothing in it can run. */
export function Markdown({ children }: { children: string }) {
  const lines = children.split(/\r?\n/);
  const out: ReactNode[] = [];
  for (let i = 0; i < lines.length;) {
    const l = lines[i]!;
    const key = i;
    const run = (test: (l: string) => boolean) => { const from = i; while (i < lines.length && test(lines[i]!)) i++; return lines.slice(from, i); };
    if (!l.trim()) { i++; continue; }
    if (/^\s*```/.test(l)) {
      i++;
      const code = run((x) => !/^\s*```/.test(x));
      i++;
      out.push(<pre key={key} className="my-4 overflow-x-auto rounded-2xl border-[1.5px] border-line p-5 font-mono text-[15px] leading-[1.6]">{code.join("\n")}</pre>);
    } else if (/^\s*\$\$/.test(l)) {
      let tex = l.trim().slice(2);
      i++;
      while (!/\$\$\s*$/.test(tex) && i < lines.length) tex += `\n${lines[i++]}`;
      out.push(<div key={key} className="my-4 overflow-x-auto py-1 text-[1.12em]" dangerouslySetInnerHTML={{ __html: renderMath(tex.replace(/\$\$\s*$/, "").trim()) }} />);
    } else if (/^#{1,6}\s/.test(l)) {
      i++;
      out.push(<h4 key={key} className="mt-7 mb-1 text-[1.13em] leading-[1.3] font-semibold"><Line>{l.replace(/^#+\s+/, "")}</Line></h4>);
    } else if (/^\s*\|/.test(l)) {
      const [head, ...rows] = run((x) => /^\s*\|/.test(x)).filter((r) => !/^[\s|:-]+$/.test(r)).map(cells);
      out.push(<div key={key} className="my-4 overflow-x-auto"><table className="w-full text-left text-[0.94em]"><thead><tr>{head?.map((c, k) => <th key={k} className="border-b-2 border-peacock py-2 pr-5 font-semibold"><Line>{c}</Line></th>)}</tr></thead>
        <tbody>{rows.map((r, n) => <tr key={n}>{r.map((c, k) => <td key={k} className="border-b-[1.5px] border-line py-2 pr-5 align-top"><Line>{c}</Line></td>)}</tr>)}</tbody></table></div>);
    } else if (/^\s*([-*•]|\d+[.)])\s/.test(l)) {
      const items = run((x) => /^\s*([-*•]|\d+[.)])\s/.test(x) || /^\s{2,}\S/.test(x));
      out.push(<ul key={key} className="my-3 grid gap-1.5">{items.map((x, n) => {
        const [, room = "", sign = "", text = ""] = /^(\s*)([-*•]|\d+[.)])?\s*(.*)$/.exec(x)!;
        return <li key={n} className="flex gap-3" style={{ paddingLeft: `${Math.min(3, room.length >> 1) * 1.3}em` }}><span aria-hidden className="shrink-0 text-peacock tabular-nums">{/\d/.test(sign) ? sign : sign ? "–" : ""}</span><span className="min-w-0"><Line>{text}</Line></span></li>;
      })}</ul>);
    } else if (/^\s*([-*_]\s*){3,}$/.test(l)) i++;
    else {
      const text = run((x) => !!x.trim() && !/^\s*(```|\$\$|#{1,6}\s|\||[-*•]\s|\d+[.)]\s)/.test(x));
      // A line that only looks like the beginning of something else is still text.
      if (!text.length) text.push(lines[i++]!);
      out.push(<p key={key} className="my-3">{text.map((t, n) => <Fragment key={n}>{n > 0 && " "}<Line>{t.replace(/^\s*>\s?/, "")}</Line></Fragment>)}</p>);
    }
  }
  return <>{out}</>;
}
