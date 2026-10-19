import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type MouseEvent,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import "./IconPopup.css";

type IconPopupProps = {
  id: string;
  label: string;
  title: string;
  icon: ReactNode;
  open: boolean;
  active?: boolean;
  onOpen: () => void;
  onClose: () => void;
  onContextMenu?: (event: MouseEvent<HTMLButtonElement>) => void;
  children: ReactNode;
};

export function IconPopup({
  id,
  label,
  title,
  icon,
  open,
  active = false,
  onOpen,
  onClose,
  onContextMenu,
  children,
}: IconPopupProps) {
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const panelId = useId();
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);

  useLayoutEffect(() => {
    if (!open || !buttonRef.current) {
      setPos(null);
      return;
    }
    const update = () => {
      const rect = buttonRef.current?.getBoundingClientRect();
      if (!rect) {
        return;
      }
      const panelWidth = 260;
      const gap = 10;
      const maxTop = Math.max(8, window.innerHeight - 120);
      setPos({
        top: Math.min(rect.top, maxTop),
        left: Math.min(rect.right + gap, window.innerWidth - panelWidth - 8),
      });
    };
    update();
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);
    return () => {
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open) {
      return;
    }
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (buttonRef.current?.contains(target)) {
        return;
      }
      if (panelRef.current?.contains(target)) {
        return;
      }
      onClose();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };
    // Defer so the opening click does not immediately close.
    const timer = window.setTimeout(() => {
      window.addEventListener("pointerdown", onPointerDown);
    }, 0);
    window.addEventListener("keydown", onKey);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  return (
    <div className="icon-popup" data-popup-id={id}>
      <button
        ref={buttonRef}
        type="button"
        className={active || open ? "icon-rail-btn active" : "icon-rail-btn"}
        aria-label={label}
        aria-expanded={open}
        aria-controls={panelId}
        data-tooltip={open ? undefined : label}
        onClick={() => {
          if (!open) {
            onOpen();
          }
        }}
        onContextMenu={onContextMenu}
      >
        {icon}
      </button>
      {open && pos
        ? createPortal(
            <div
              ref={panelRef}
              id={panelId}
              className="icon-popup-panel"
              role="dialog"
              aria-label={title}
              style={{ top: pos.top, left: pos.left }}
            >
              <div className="icon-popup-title">{title}</div>
              <div className="icon-popup-body">{children}</div>
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}
