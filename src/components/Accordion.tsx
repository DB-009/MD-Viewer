import type { ReactNode } from "react";
import { ChevronIcon } from "./icons";
import "./Accordion.css";

type AccordionProps = {
  id: string;
  title: string;
  count: number;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
  disabled?: boolean;
};

export function Accordion({
  id,
  title,
  count,
  open,
  onToggle,
  children,
  disabled = false,
}: AccordionProps) {
  const empty = count === 0 || disabled;
  return (
    <div className={empty ? "accordion disabled" : "accordion"}>
      <button
        type="button"
        id={`${id}-trigger`}
        className="accordion-trigger"
        aria-expanded={open && !empty}
        aria-controls={`${id}-panel`}
        disabled={empty}
        onClick={onToggle}
      >
        <ChevronIcon className={open && !empty ? "accordion-chevron open" : "accordion-chevron"} />
        <span className="accordion-title">{title}</span>
        <span className="accordion-count">{count}</span>
      </button>
      {open && !empty ? (
        <div
          id={`${id}-panel`}
          role="region"
          aria-labelledby={`${id}-trigger`}
          className="accordion-panel"
        >
          {children}
        </div>
      ) : null}
    </div>
  );
}
