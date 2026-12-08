"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { CaretDown, Check } from "@phosphor-icons/react/dist/ssr";

export type BoardMenuOption = { id: string; short: string; label: string; detail?: string };

/**
 * A compact board picker ("IGCSE ▾") for pages where most students only ever use one board: a menu button with
 * radio items. Arrow keys, Home/End, Enter/Space, Escape and Tab work as in a native menu.
 */
export function BoardMenu({ options, active, onSelect }: { options: readonly BoardMenuOption[]; active: number; onSelect: (index: number) => void }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const items = useRef<Array<HTMLButtonElement | null>>([]);
  const menuId = useId();
  const current = options[active] ?? options[0];

  useEffect(() => {
    if (!open) return;
    items.current[active]?.focus();
    const onPointerDown = (event: PointerEvent) => { if (!root.current?.contains(event.target as Node)) setOpen(false); };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
    // Focus the checked item only when the menu opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const close = (refocus = true) => { setOpen(false); if (refocus) button.current?.focus(); };
  const pick = (index: number) => { onSelect(index); close(); };
  const onButtonKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") { event.preventDefault(); setOpen(true); }
  };
  const onItemKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const last = options.length - 1;
    const next = event.key === "ArrowDown" ? (index + 1) % options.length
      : event.key === "ArrowUp" ? (index - 1 + options.length) % options.length
      : event.key === "Home" ? 0 : event.key === "End" ? last : null;
    if (next !== null) { event.preventDefault(); items.current[next]?.focus(); return; }
    if (event.key === "Escape") { event.preventDefault(); close(); }
    else if (event.key === "Tab") close(false);
  };

  if (!current) return null;
  return (
    <div ref={root} className="board-menu" data-open={open ? "" : undefined}>
      <button ref={button} type="button" className="board-menu-button" aria-haspopup="menu" aria-expanded={open} aria-controls={menuId}
        aria-label={`Board: ${current.label}`} onClick={() => setOpen((value) => !value)} onKeyDown={onButtonKeyDown}>
        {current.short}<CaretDown weight="bold" aria-hidden="true" />
      </button>
      <div id={menuId} className="board-menu-list" role="menu" aria-label="Choose a board" hidden={!open}>
        {options.map((option, index) => (
          <button key={option.id} ref={(node) => { items.current[index] = node; }} type="button" role="menuitemradio" aria-checked={index === active}
            tabIndex={-1} onClick={() => pick(index)} onKeyDown={(event) => onItemKeyDown(event, index)}>
            <span><strong>{option.label}</strong>{option.detail ? <small>{option.detail}</small> : null}</span>
            {index === active ? <Check weight="bold" aria-hidden="true" /> : null}
          </button>
        ))}
      </div>
    </div>
  );
}
