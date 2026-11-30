import { Dialog } from "@base-ui/react/dialog";
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import type { Icon } from "@phosphor-icons/react";
import { Kbd } from "./Kbd";
import styles from "./CommandPalette.module.css";

export interface PaletteItem {
  id: string;
  label: string;
  icon: Icon;
  /** The key that does the same, as caps: ["G", "J"]. */
  keys?: readonly string[];
  run?: () => void;
  /** Opens a second page of commands instead of running ("Theme…"). */
  page?: { title: string; items: readonly PaletteItem[] };
}

export interface PaletteGroup {
  id: string;
  items: readonly PaletteItem[];
}

export interface CommandPaletteProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Where you are, as the chip before the field ("Jobs", a company). */
  crumb: string;
  groups: readonly PaletteGroup[];
}

const matches = (item: PaletteItem, query: string) => item.label.toLowerCase().includes(query);

/** With words typed, a page's commands are found from the top too ("Theme: Dark"). */
function narrow(groups: readonly PaletteGroup[], query: string): PaletteGroup[] {
  if (!query) return [...groups];
  return groups.flatMap((group) => {
    const items = group.items.flatMap((item): PaletteItem[] => {
      if (matches(item, query)) return [item];
      const name = item.label.replace(/…$/, "");
      return (item.page?.items ?? []).filter((child) => matches(child, query) || `${name}: ${child.label}`.toLowerCase().includes(query))
        .map((child) => ({ ...child, id: `${item.id}/${child.id}`, label: `${name}: ${child.label}` }));
    });
    return items.length > 0 ? [{ ...group, items }] : [];
  });
}

/**
 * Matter's ⌘K palette (owner, 2026-11-30): a breadcrumb chip, then the field,
 * then rows of icon, name and key. Arrows move, Enter runs, Escape closes.
 * What it runs is the caller's; a command runs after the panel has left, so
 * focus it asks for isn't taken back.
 */
export function CommandPalette({ open, onOpenChange, crumb, groups }: CommandPaletteProps) {
  const after = useRef<(() => void) | null>(null);
  const ran = useRef(false);
  useEffect(() => { if (open) ran.current = false; }, [open]);
  const run = (task: () => void) => {
    ran.current = true;
    after.current = task;
    onOpenChange(false);
  };
  return <Dialog.Root open={open} onOpenChange={onOpenChange}
    onOpenChangeComplete={(next) => {
      if (next) return;
      const task = after.current;
      after.current = null;
      task?.();
    }}>
    <Dialog.Portal>
      <Dialog.Backdrop className={styles.backdrop} />
      <Dialog.Popup className={styles.popup} finalFocus={() => !ran.current}>
        <Dialog.Title className={styles.hidden}>Command palette</Dialog.Title>
        <Panel crumb={crumb} groups={groups} run={run} />
      </Dialog.Popup>
    </Dialog.Portal>
  </Dialog.Root>;
}

function Panel({ crumb, groups, run }: { crumb: string; groups: readonly PaletteGroup[]; run: (task: () => void) => void }) {
  const [query, setQuery] = useState("");
  const [stack, setStack] = useState<readonly NonNullable<PaletteItem["page"]>[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const listId = useId();
  const list = useRef<HTMLDivElement>(null);

  const page = stack.at(-1);
  const shown = useMemo(
    () => narrow(page ? [{ id: "page", items: page.items }] : groups, query.trim().toLowerCase()),
    [page, groups, query],
  );
  const flat = shown.flatMap((group) => group.items);
  const active = flat.find((item) => item.id === activeId) ?? flat[0];

  useEffect(() => {
    if (active) list.current?.querySelector(`[data-id="${CSS.escape(active.id)}"]`)?.scrollIntoView({ block: "nearest" });
  }, [active]);

  const choose = (item: PaletteItem) => {
    if (item.page) {
      setStack((previous) => [...previous, item.page!]);
      setQuery("");
      setActiveId(null);
    } else if (item.run) run(item.run);
  };
  const step = (by: 1 | -1) => {
    if (flat.length === 0) return;
    const at = active ? flat.indexOf(active) : 0;
    setActiveId(flat[(at + by + flat.length) % flat.length]!.id);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown") { event.preventDefault(); step(1); }
    else if (event.key === "ArrowUp") { event.preventDefault(); step(-1); }
    else if (event.key === "Enter") { event.preventDefault(); if (active) choose(active); }
    else if (event.key === "Backspace" && query === "" && stack.length > 0) {
      event.preventDefault();
      setStack((previous) => previous.slice(0, -1));
      setActiveId(null);
    }
  };

  return <>
    <div className={styles.top}>
      <span className={styles.crumb}>{page?.title ?? crumb}</span>
      <input className={styles.field} type="text" role="combobox" aria-expanded aria-controls={listId} autoFocus
        aria-autocomplete="list" aria-activedescendant={active ? `${listId}-${active.id}` : undefined}
        aria-label="Type a command or search" placeholder="Type a command or search…" autoComplete="off" spellCheck={false}
        value={query} onChange={(event) => { setQuery(event.target.value); setActiveId(null); }} onKeyDown={onKeyDown} />
    </div>
    <div ref={list} className={styles.list} id={listId} role="listbox" aria-label="Commands">
      {flat.length === 0 && <p className={styles.empty}>Nothing matches</p>}
      {shown.map((group) => <div key={group.id} className={styles.group} role="group">
        {group.items.map((item) => {
          const Glyph = item.icon;
          return <div key={item.id} id={`${listId}-${item.id}`} data-id={item.id} className={styles.row} role="option"
            aria-selected={item === active} data-active={item === active || undefined}
            onPointerMove={() => { if (item !== active) setActiveId(item.id); }} onClick={() => choose(item)}>
            <Glyph size={20} aria-hidden />
            <span className={styles.label}>{item.label}</span>
            {item.keys && <Kbd keys={item.keys} />}
          </div>;
        })}
      </div>)}
    </div>
  </>;
}
