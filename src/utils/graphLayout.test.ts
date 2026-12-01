import { describe, expect, it } from "vitest";
import { computeCommitGraphLayout, graphEdgePath, GRAPH_PALETTE } from "./graphLayout";
import type { CommitInfo } from "../types/git";

function makeCommit(sha: string, parents: string[], subject = "msg"): CommitInfo {
  return {
    sha,
    shortSha: sha.slice(0, 7),
    parents,
    authorName: "Alice",
    authorEmail: "alice@example.com",
    authorTimestamp: 1700000000,
    committerName: "Alice",
    committerEmail: "alice@example.com",
    committerTimestamp: 1700000000,
    subject,
    body: "",
    refs: [],
    gpgStatus: "N",
    gpgSigner: "",
    isStash: false,
  };
}

describe("computeCommitGraphLayout", () => {
  it("lays out linear history on lane 0 with single color", () => {
    const commits = [
      makeCommit("c3", ["c2"]),
      makeCommit("c2", ["c1"]),
      makeCommit("c1", []),
    ];
    const res = computeCommitGraphLayout(commits);
    expect(res.rows).toHaveLength(3);
    expect(res.rows.map((r) => r.lane)).toEqual([0, 0, 0]);
    expect(res.maxLanes).toBe(1);
    expect(res.rows[0].edgesFromHere[0].toRow).toBe(1);
  });

  it("assigns a second lane for a merge parent and converges back", () => {
    // c4 (merge c3, c2) -> c3 -> c1; c2 -> c1
    const commits = [
      makeCommit("c4", ["c3", "c2"], "Merge feat"),
      makeCommit("c3", ["c1"], "Main work"),
      makeCommit("c2", ["c1"], "Feat work"),
      makeCommit("c1", [], "Root"),
    ];
    const res = computeCommitGraphLayout(commits);
    expect(res.maxLanes).toBeGreaterThanOrEqual(2);
    expect(res.rows[0].lane).toBe(0);
    expect(res.rows[0].edgesFromHere).toHaveLength(2);
    expect(res.rows[0].edgesFromHere[1].toLane).toBe(1);
    expect(res.rows[2].lane).toBe(1);
    expect(res.rows[3].lane).toBe(0);
  });

  it("prepends a dashed WIP node linked to HEAD commit", () => {
    const commits = [makeCommit("c2", ["c1"]), makeCommit("c1", [])];
    const res = computeCommitGraphLayout(commits, { hasWip: true, headSha: "c2" });
    expect(res.rows).toHaveLength(3);
    expect(res.rows[0].isWip).toBe(true);
    expect(res.rows[0].edgesFromHere[0].isDashed).toBe(true);
    expect(res.rows[0].edgesFromHere[0].toRow).toBe(1);
  });
});

describe("graphEdgePath", () => {
  it("draws same-lane edges as one vertical segment", () => {
    expect(graphEdgePath(14, 14, 14, 70, 28)).toBe("M 14 14 L 14 70");
  });

  it("leaves the node on a 45 degree diagonal, then runs vertically", () => {
    expect(graphEdgePath(14, 14, 30, 98, 28)).toBe("M 14 14 L 30 30 L 30 98");
    expect(graphEdgePath(30, 14, 14, 98, 28)).toBe("M 30 14 L 14 30 L 14 98");
  });

  it("keeps wide lane jumps within one row", () => {
    expect(graphEdgePath(14, 14, 78, 98, 28)).toBe("M 14 14 L 78 42 L 78 98");
  });

  it("never emits curve commands", () => {
    expect(graphEdgePath(14, 14, 46, 42, 28)).not.toMatch(/[CQSA]/);
  });
});

describe("GRAPH_PALETTE", () => {
  it("uses the theme foreground for lane 0 and eight lanes in total", () => {
    expect(GRAPH_PALETTE).toHaveLength(8);
    expect(GRAPH_PALETTE[0]).toBe("var(--graph-lane-0)");
  });
});
