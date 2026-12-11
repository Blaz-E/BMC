import { describe, expect, it } from "vitest";
import { noticeFor } from "../src/lib/notices";
import { groupByRound } from "../src/lib/stage-schedule";

describe("groupByRound", () => {
  it("mengurutkan ronde tanpa mengubah urutan laga di dalamnya", () => {
    const matches = [{ id: "c", round: 2 }, { id: "a", round: 1 }, { id: "b", round: 1 }];
    expect(groupByRound(matches).map(([r, list]) => [r, list.map((m) => m.id)])).toEqual([[1, ["a", "b"]], [2, ["c"]]]);
  });
});

describe("noticeFor", () => {
  const read = (query: string) => noticeFor(new URLSearchParams(query));
  it("hanya mengenali kode yang terdaftar, error didahulukan", () => {
    expect(read("ok=skor&err=seri")?.kind).toBe("err");
    expect(read("ok=skor")?.text).toBe("Skor tersimpan.");
    expect(read("ok=toString")).toBeNull();
    expect(read("ok=<script>")).toBeNull();
  });
});
