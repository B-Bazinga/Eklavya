import { expect, test } from "vitest";
import { isNewer, points } from "../../../apps/studio/src/live/version";

test("only a higher version number is an update", () => {
  expect(isNewer("v0.11.2", "0.11.1")).toBe(true);
  expect(isNewer("v0.12.0", "0.11.9")).toBe(true);
  expect(isNewer("v0.10.10", "0.10.9")).toBe(true);
  for (const old of ["v0.11.1", "v0.9.9", "v0.11", "beta"]) expect(isNewer(old, "0.11.1")).toBe(false);
});

test("the notes of a release become a few short points", () => {
  expect(points("Hello\n\n- **A podcast is finished** even when it sticks.\n- Small `logos` are [gone](https://x.y).\n- " + "long ".repeat(40) + "\n- **Third:** more\n- Fourth\n\nDownload **Eklavya-Setup.exe** below.")).toEqual(["A podcast is finished", "Small logos are gone", "Third"]);
  expect(points("")).toEqual([]);
});
