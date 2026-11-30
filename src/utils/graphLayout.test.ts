import { describe, expect, it } from "vitest";
import { computeCommitGraphLayout } from "./graphLayout";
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
