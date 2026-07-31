import { useEffect, useRef } from "react";
import "./ResizeHandle.css";

type ResizeHandleProps = {
  side: "left" | "right";
  onResize: (deltaX: number) => void;
  onResizeEnd?: () => void;
};

export function ResizeHandle({ side, onResize, onResizeEnd }: ResizeHandleProps) {
  const dragging = useRef(false);
  const lastX = useRef(0);

  useEffect(() => {
    const onMove = (event: PointerEvent) => {
      if (!dragging.current) {
        return;
      }
      const delta = event.clientX - lastX.current;
      lastX.current = event.clientX;
      onResize(delta);
    };
    const onUp = () => {
      if (!dragging.current) {
        return;
      }
      dragging.current = false;
      document.body.classList.remove("is-resizing");
      onResizeEnd?.();
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
  }, [onResize, onResizeEnd]);

  return (
    <div
      className={`resize-handle resize-handle-${side}`}
      role="separator"
      aria-orientation="vertical"
      aria-label={side === "left" ? "Resize left sidebar" : "Resize right sidebar"}
      onPointerDown={(event) => {
        event.preventDefault();
        dragging.current = true;
        lastX.current = event.clientX;
        document.body.classList.add("is-resizing");
        event.currentTarget.setPointerCapture(event.pointerId);
      }}
    />
  );
}
