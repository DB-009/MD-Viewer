import { useEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import "./ContextMenu.css";

export type ContextMenuItem = {
  id: string;
  label: string;
  danger?: boolean;
  disabled?: boolean;
  separator?: boolean;
  children?: ContextMenuItem[];
};

type ContextMenuProps = {
  open: boolean;
  x: number;
  y: number;
  items: ContextMenuItem[];
  onClose: () => void;
  onSelect: (id: string) => void;
};

export function ContextMenu({
  open,
  x,
  y,
  items,
  onClose,
  onSelect,
}: ContextMenuProps) {
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) {
      return;
    }
    const onPointer = (event: PointerEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) {
        onClose();
      }
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };
    const timer = window.setTimeout(() => {
      window.addEventListener("pointerdown", onPointer);
    }, 0);
    window.addEventListener("keydown", onKey);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("pointerdown", onPointer);
      window.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  useEffect(() => {
    if (!open || !menuRef.current) {
      return;
    }
    const el = menuRef.current;
    const rect = el.getBoundingClientRect();
    let left = x;
    let top = y;
    if (left + rect.width > window.innerWidth - 8) {
      left = Math.max(8, window.innerWidth - rect.width - 8);
    }
    if (top + rect.height > window.innerHeight - 8) {
      top = Math.max(8, window.innerHeight - rect.height - 8);
    }
    el.style.left = `${left}px`;
    el.style.top = `${top}px`;
  }, [open, x, y, items]);

  if (!open) {
    return null;
  }

  return createPortal(
    <div
      ref={menuRef}
      className="context-menu"
      role="menu"
      style={{ left: x, top: y }}
    >
      {items.map((item) => {
        if (item.separator) {
          return <div key={item.id} className="context-menu-sep" role="separator" />;
        }
        if (item.children && item.children.length > 0) {
          return (
            <div key={item.id} className="context-menu-submenu">
              <div className="context-menu-item has-sub" role="menuitem">
                <span>{item.label}</span>
                <span className="context-menu-caret">›</span>
              </div>
              <div className="context-menu-flyout" role="menu">
                {item.children.map((child) => (
                  <MenuButton
                    key={child.id}
                    item={child}
                    onSelect={(id) => {
                      onSelect(id);
                      onClose();
                    }}
                  />
                ))}
              </div>
            </div>
          );
        }
        return (
          <MenuButton
            key={item.id}
            item={item}
            onSelect={(id) => {
              onSelect(id);
              onClose();
            }}
          />
        );
      })}
    </div>,
    document.body,
  );
}

function MenuButton({
  item,
  onSelect,
}: {
  item: ContextMenuItem;
  onSelect: (id: string) => void;
}): ReactNode {
  return (
    <button
      type="button"
      role="menuitem"
      className={
        item.danger
          ? "context-menu-item danger"
          : item.disabled
            ? "context-menu-item disabled"
            : "context-menu-item"
      }
      disabled={item.disabled}
      onClick={() => onSelect(item.id)}
    >
      {item.label}
    </button>
  );
}
