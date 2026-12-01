import type { CommitInfo } from "../types/git";

/**
 * Lane colours: lane 0 (the main line) is the foreground colour of the active
 * theme, then seven muted hues that read on both black and near-white.
 * Values are CSS colours, so render them via `style` (fill/stroke/border).
 */
export const GRAPH_PALETTE = [
  "var(--graph-lane-0)",
  "#7aa2f7",
  "#bb9af7",
  "#9ece6a",
  "#e0af68",
  "#f7768e",
  "#7dcfff",
  "#c0caf5",
];

export interface GraphEdge {
  fromRow: number;
  fromLane: number;
  toRow: number;
  toLane: number;
  color: string;
  isDashed?: boolean;
}

export interface GraphRow {
  rowIndex: number;
  isWip: boolean;
  commit?: CommitInfo;
  lane: number;
  color: string;
  activeLaneColors: (string | null)[];
  edgesFromHere: GraphEdge[];
}

export interface GraphLayoutResult {
  rows: GraphRow[];
  maxLanes: number;
}

interface LaneSlot {
  expectedSha: string;
  colorIndex: number;
}

/**
 * Computes a multi-lane commit graph layout with optional top // WIP node.
 */
export function computeCommitGraphLayout(
  commits: CommitInfo[],
  options: { hasWip?: boolean; headSha?: string | null } = {}
): GraphLayoutResult {
  const rows: GraphRow[] = [];
  const slots: (LaneSlot | null)[] = [];
  let nextColorIdx = 0;
  let maxLanes = 1;

  const allocColor = () => {
    const idx = nextColorIdx % GRAPH_PALETTE.length;
    nextColorIdx += 1;
    return idx;
  };

  const findEmptyLane = (): number => {
    const free = slots.findIndex((s) => s === null);
    if (free !== -1) return free;
    slots.push(null);
    return slots.length - 1;
  };

  const rowOffset = options.hasWip && commits.length > 0 ? 1 : 0;

  // Map commit SHA -> row index for parent edge resolution
  const shaToRow = new Map<string, number>();
  commits.forEach((c, idx) => {
    shaToRow.set(c.sha, idx + rowOffset);
  });

  if (options.hasWip && commits.length > 0) {
    const headRow = options.headSha ? shaToRow.get(options.headSha) ?? 1 : 1;
    const wipColor = GRAPH_PALETTE[0];
    rows.push({
      rowIndex: 0,
      isWip: true,
      lane: 0,
      color: wipColor,
      activeLaneColors: [wipColor],
      edgesFromHere: [
        {
          fromRow: 0,
          fromLane: 0,
          toRow: headRow,
          toLane: 0,
          color: wipColor,
          isDashed: true,
        },
      ],
    });
  }

  for (let i = 0; i < commits.length; i++) {
    const commit = commits[i];
    const rowIndex = i + rowOffset;

    // Find all lanes currently expecting this commit SHA
    const matchingLanes: number[] = [];
    for (let l = 0; l < slots.length; l++) {
      if (slots[l]?.expectedSha === commit.sha) {
        matchingLanes.push(l);
      }
    }

    let lane: number;
    let colorIndex: number;
    if (matchingLanes.length > 0) {
      lane = matchingLanes[0];
      colorIndex = slots[lane]!.colorIndex;
      // Clear merged-in duplicate lanes pointing to this same SHA
      for (let m = 1; m < matchingLanes.length; m++) {
        slots[matchingLanes[m]] = null;
      }
    } else {
      lane = findEmptyLane();
      colorIndex = allocColor();
    }

    const nodeColor = GRAPH_PALETTE[colorIndex % GRAPH_PALETTE.length];

    // Snapshot active lane colors passing through this row before mutating for parents
    const activeLaneColors = slots.map((s) =>
      s ? GRAPH_PALETTE[s.colorIndex % GRAPH_PALETTE.length] : null
    );
    if (lane >= activeLaneColors.length) {
      while (activeLaneColors.length <= lane) activeLaneColors.push(null);
    }
    activeLaneColors[lane] = nodeColor;

    // Assign parents to lanes & build edges
    const edgesFromHere: GraphEdge[] = [];

    if (commit.parents.length === 0) {
      slots[lane] = null;
    } else {
      const firstParent = commit.parents[0];
      // Does another lane already expect firstParent?
      const existingFirstLane = slots.findIndex(
        (s, idx) => idx !== lane && s?.expectedSha === firstParent
      );

      if (existingFirstLane !== -1) {
        // Converge into existing lane
        slots[lane] = null;
        const targetRow = shaToRow.get(firstParent);
        if (targetRow !== undefined) {
          edgesFromHere.push({
            fromRow: rowIndex,
            fromLane: lane,
            toRow: targetRow,
            toLane: existingFirstLane,
            color: nodeColor,
            isDashed: commit.isStash,
          });
        }
      } else {
        slots[lane] = { expectedSha: firstParent, colorIndex };
        const targetRow = shaToRow.get(firstParent);
        if (targetRow !== undefined) {
          edgesFromHere.push({
            fromRow: rowIndex,
            fromLane: lane,
            toRow: targetRow,
            toLane: lane,
            color: nodeColor,
            isDashed: commit.isStash,
          });
        }
      }

      // Additional merge parents
      for (let pIdx = 1; pIdx < commit.parents.length; pIdx++) {
        const parentSha = commit.parents[pIdx];
        let parentLane = slots.findIndex((s) => s?.expectedSha === parentSha);
        let parentColorIdx: number;

        if (parentLane !== -1) {
          parentColorIdx = slots[parentLane]!.colorIndex;
        } else {
          parentLane = findEmptyLane();
          parentColorIdx = allocColor();
          slots[parentLane] = { expectedSha: parentSha, colorIndex: parentColorIdx };
        }

        const edgeColor = GRAPH_PALETTE[parentColorIdx % GRAPH_PALETTE.length];
        const targetRow = shaToRow.get(parentSha);
        if (targetRow !== undefined) {
          edgesFromHere.push({
            fromRow: rowIndex,
            fromLane: lane,
            toRow: targetRow,
            toLane: parentLane,
            color: edgeColor,
          });
        }
      }
    }

    // Trim trailing null slots
    while (slots.length > 0 && slots[slots.length - 1] === null) {
      slots.pop();
    }

    maxLanes = Math.max(maxLanes, activeLaneColors.length, slots.length, lane + 1);

    rows.push({
      rowIndex,
      isWip: false,
      commit,
      lane,
      color: nodeColor,
      activeLaneColors,
      edgesFromHere,
    });
  }

  // Fix WIP edge target lane if HEAD commit sits in lane > 0
  if (options.hasWip && commits.length > 0 && rows.length > 1) {
    const targetSha = options.headSha;
    const headRowObj = targetSha
      ? rows.find((r) => !r.isWip && r.commit?.sha === targetSha)
      : rows[1];
    if (headRowObj) {
      rows[0].lane = headRowObj.lane;
      rows[0].color = headRowObj.color;
      rows[0].edgesFromHere = [
        {
          fromRow: 0,
          fromLane: headRowObj.lane,
          toRow: headRowObj.rowIndex,
          toLane: headRowObj.lane,
          color: headRowObj.color,
          isDashed: true,
        },
      ];
    }
  }

  return { rows, maxLanes };
}

/**
 * SVG path for a graph edge: straight lines only, no curves. Same-lane edges
 * are a single vertical segment. Lane changes leave the child node on a 45°
 * diagonal and then run vertically down the target lane. If the lane distance
 * is wider than one row, the diagonal flattens so it still lands within the
 * next row and never crosses another row's node.
 */
export function graphEdgePath(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  rowHeight: number
): string {
  if (x1 === x2 || y2 <= y1) return `M ${x1} ${y1} L ${x2} ${y2}`;
  const dx = Math.abs(x2 - x1);
  const dy = Math.min(y2 - y1, Math.max(dx, 1), rowHeight);
  const bendY = y1 + dy;
  if (bendY >= y2) return `M ${x1} ${y1} L ${x2} ${y2}`;
  return `M ${x1} ${y1} L ${x2} ${bendY} L ${x2} ${y2}`;
}

export function formatRelativeTime(unixSeconds: number): string {
  if (!unixSeconds) return "";
  const now = Math.floor(Date.now() / 1000);
  const diff = Math.max(0, now - unixSeconds);
  if (diff < 60) return "just now";
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  if (diff < 2592000) return `${Math.floor(diff / 86400)}d ago`;
  if (diff < 31536000) return `${Math.floor(diff / 2592000)}mo ago`;
  return `${Math.floor(diff / 31536000)}y ago`;
}
