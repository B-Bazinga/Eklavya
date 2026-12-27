import { expect, it } from "vitest";
import { mend } from "../src";

it("quotes what would break, and names every thing once", () => {
  const c = mend(`flowchart TD
A[Sunlight (energy)] -->|hits| B{Is it green?}:::leaf
B -- yes --> C((Sugar C6H12O6))
B -.->|no| end[Nothing "happens"]
C ==> D & E
style A fill:#f00`)!;
  expect(c.parts.map((p) => p.text)).toEqual(["Sunlight (energy)", "Is it green?", "Sugar C6H12O6", 'Nothing "happens"', "D", "E"]);
  expect(c.source).toContain('A["Sunlight (energy)"]');
  expect(c.source).toContain('B{"Is it green?"}:::leaf');
  expect(c.source).toContain('B -->|"yes"| C');
  expect(c.source).toContain('B -.->|"no"| end_');
  expect(c.source).toContain("C ==> E");
  expect(c.source).not.toContain("style");
  expect(c.links).toHaveLength(5);
});
it("reads groups, chains, missing headers and other alphabets", () => {
  const c = mend("subgraph Light reactions\n सूर्य [सूरज] --> पत्ता[पत्ती] --> O2[\"O₂ (gas)\"]\n")!;
  expect(c.source).toMatch(/^flowchart TD/);
  expect(c.source).toContain('subgraph group1["Light reactions"]');
  expect(c.source.trim().endsWith("end")).toBe(true);
  expect(c.links).toEqual([{ from: "सूर्य", to: "पत्ता" }, { from: "पत्ता", to: "O2" }]);
});
it("leaves other kinds alone and refuses nothing", () => {
  expect(mend("sequenceDiagram\nA->>B: hi")!.kind).toBe("sequenceDiagram");
  expect(mend("```mermaid\n```")).toBeNull();
  expect(mend("mindmap\n  root((Leaf))\n    Light")!.source).toContain("    Light");
});
