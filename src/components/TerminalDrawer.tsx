import React, { useEffect, useRef, useState } from "react";
import { Plus, Terminal as TerminalIcon, X } from "lucide-react";
import { Terminal } from "@xterm/xterm";
import { FitAddon } from "@xterm/addon-fit";
import "@xterm/xterm/css/xterm.css";
import { api } from "../api/tauri";
import { useAppStore } from "../store/useAppStore";

/** Reads the xterm colours from the active theme tokens. */
function readXtermTheme() {
  const styles = getComputedStyle(document.documentElement);
  const read = (name: string, fallback: string) =>
    styles.getPropertyValue(name).trim() || fallback;
  return {
    background: read("--xterm-bg", "#000000"),
    foreground: read("--xterm-fg", "#ffffff"),
    cursor: read("--xterm-cursor", "#ffffff"),
    cursorAccent: read("--xterm-bg", "#000000"),
    selectionBackground: read("--xterm-selection", "rgba(255, 255, 255, 0.25)"),
  };
}

interface TermTab {
  localId: string;
  ptyId: string | null;
  title: string;
}

export const TerminalDrawer: React.FC<{ height: number }> = ({ height }) => {
  const { activeRepoPath, setTerminalOpen, config } = useAppStore();
  const [tabs, setTabs] = useState<TermTab[]>([]);
  const [activeLocalId, setActiveLocalId] = useState<string | null>(null);

  const viewportRef = useRef<HTMLDivElement>(null);
  const containersRef = useRef<Record<string, HTMLDivElement | null>>({});
  const instancesRef = useRef<
    Record<string, { term: Terminal; fit: FitAddon; ptyId: string | null }>
  >({});

  const createTab = async () => {
    const localId = `term-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
    const tabNum = tabs.length + 1;
    setTabs((prev) => [...prev, { localId, ptyId: null, title: `Shell ${tabNum}` }]);
    setActiveLocalId(localId);
  };

  // Spawn initial tab on mount
  useEffect(() => {
    if (tabs.length === 0) {
      createTab();
    }
  }, []);

  // Wire global PTY output & exit events
  useEffect(() => {
    let unlistenOut: (() => void) | null = null;
    let unlistenExit: (() => void) | null = null;

    api.onPtyOutput(({ id, data }) => {
      for (const inst of Object.values(instancesRef.current)) {
        if (inst.ptyId === id) {
          inst.term.write(data);
        }
      }
    }).then((u) => {
      unlistenOut = u;
    });

    api.onPtyExit(({ id }) => {
      for (const inst of Object.values(instancesRef.current)) {
        if (inst.ptyId === id) {
          inst.term.writeln("\r\n[Process exited]");
        }
      }
    }).then((u) => {
      unlistenExit = u;
    });

    return () => {
      unlistenOut?.();
      unlistenExit?.();
    };
  }, []);

  // Mount xterm instances for newly added tabs
  useEffect(() => {
    for (const tab of tabs) {
      const container = containersRef.current[tab.localId];
      if (!container || instancesRef.current[tab.localId]) continue;

      const term = new Terminal({
        fontSize: 12,
        fontFamily: '"JetBrains Mono", "Cascadia Code", Consolas, monospace',
        cursorBlink: true,
        cursorStyle: "block",
        theme: readXtermTheme(),
      });
      const fit = new FitAddon();
      term.loadAddon(fit);
      term.open(container);
      fit.fit();

      const entry = { term, fit, ptyId: null as string | null };
      instancesRef.current[tab.localId] = entry;

      const cols = term.cols || 80;
      const rows = term.rows || 24;
      api
        .ptySpawn(activeRepoPath || "", cols, rows)
        .then((ptyId) => {
          entry.ptyId = ptyId;
          setTabs((prev) =>
            prev.map((t) => (t.localId === tab.localId ? { ...t, ptyId } : t))
          );
          term.onData((data) => {
            api.ptyWrite(ptyId, data).catch(() => {});
          });
          term.onResize(({ cols: c, rows: r }) => {
            api.ptyResize(ptyId, c, r).catch(() => {});
          });
        })
        .catch((err) => {
          term.writeln(`Failed to start shell: ${String(err)}`);
        });
    }
  }, [tabs, activeRepoPath]);

  // Refit on height/width/theme/tab changes
  useEffect(() => {
    const nextTheme = readXtermTheme();
    for (const inst of Object.values(instancesRef.current)) {
      inst.term.options.theme = nextTheme;
    }

    if (!activeLocalId) return;
    const inst = instancesRef.current[activeLocalId];
    if (inst) {
      const raf = requestAnimationFrame(() => inst.fit.fit());
      return () => cancelAnimationFrame(raf);
    }
  }, [height, activeLocalId, config.theme]);

  // Refit active xterm instance smoothly on horizontal or vertical container resizes
  useEffect(() => {
    const vp = viewportRef.current;
    if (!vp || typeof ResizeObserver === "undefined") return;
    let rafId = 0;
    const ro = new ResizeObserver(() => {
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        if (!activeLocalId) return;
        const inst = instancesRef.current[activeLocalId];
        if (inst) inst.fit.fit();
      });
    });
    ro.observe(vp);
    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, [activeLocalId]);

  const closeTab = (localId: string) => {
    const inst = instancesRef.current[localId];
    if (inst) {
      if (inst.ptyId) api.ptyKill(inst.ptyId).catch(() => {});
      inst.term.dispose();
      delete instancesRef.current[localId];
    }
    const remaining = tabs.filter((t) => t.localId !== localId);
    setTabs(remaining);
    if (remaining.length === 0) {
      setTerminalOpen(false);
    } else if (activeLocalId === localId) {
      setActiveLocalId(remaining[0].localId);
    }
  };

  return (
    <div
      style={{
        height,
        backgroundColor: "var(--xterm-bg)",
        borderColor: "var(--line-strong)",
      }}
      className="w-full border-t flex flex-col shrink-0"
    >
      {/* Terminal Tab Header */}
      <div
        className="h-8 pl-2 pr-1 flex items-stretch justify-between gap-2 border-b shrink-0 min-w-0"
        style={{ backgroundColor: "var(--bg)", borderColor: "var(--line)" }}
      >
        <div className="flex items-stretch gap-3 flex-1 min-w-0 overflow-x-auto no-scrollbar">
          <span className="dn-label self-center shrink-0">Terminal</span>
          {tabs.map((tab) => {
            const active = tab.localId === activeLocalId;
            return (
              <div
                key={tab.localId}
                onClick={() => setActiveLocalId(tab.localId)}
                className={`dn-tab shrink-0 ${active ? "active" : ""}`}
              >
                <TerminalIcon size={12} />
                <span>{tab.title}</span>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    closeTab(tab.localId);
                  }}
                  className="dn-icon-btn w-4 h-4 opacity-60 hover:opacity-100"
                  title="Close terminal tab"
                >
                  <X size={11} />
                </button>
              </div>
            );
          })}
          <button
            onClick={createTab}
            className="dn-icon-btn w-6 h-6 self-center shrink-0"
            title="New Terminal Tab"
          >
            <Plus size={13} />
          </button>
        </div>

        <button
          onClick={() => setTerminalOpen(false)}
          className="dn-icon-btn w-6 h-6 self-center shrink-0"
          title="Hide Terminal"
        >
          <X size={14} />
        </button>
      </div>

      {/* Terminal Viewports */}
      <div ref={viewportRef} className="flex-1 min-h-0 relative overflow-hidden p-1.5">
        {tabs.map((tab) => (
          <div
            key={tab.localId}
            ref={(el) => {
              containersRef.current[tab.localId] = el;
            }}
            style={{ display: tab.localId === activeLocalId ? "block" : "none" }}
            className="w-full h-full"
          />
        ))}
      </div>
    </div>
  );
};
