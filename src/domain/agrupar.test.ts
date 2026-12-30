import { expect, test } from "bun:test";
import { agrupar } from "./agrupar";

test("agrupa por clave y respeta el orden", () => {
  expect([...agrupar([{ k: "a", n: 1 }, { k: "b", n: 2 }, { k: "a", n: 3 }], (x) => x.k)]).toEqual([["a", [{ k: "a", n: 1 }, { k: "a", n: 3 }]], ["b", [{ k: "b", n: 2 }]]]);
  expect(agrupar([], () => "x").size).toBe(0);
});
