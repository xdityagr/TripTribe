import React, { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, m, useDragControls } from "motion/react";
import { springs, shouldDismissSheet } from "./motion.js";

// Bottom sheet: springs up, drag the handle down to dismiss, Escape or backdrop closes.
export function Sheet({ open, onClose, title, children }) {
  return createPortal(
    <AnimatePresence>
      {open && (
        <SheetBody key="sheet" onClose={onClose} title={title}>
          {children}
        </SheetBody>
      )}
    </AnimatePresence>,
    document.body,
  );
}

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
const visible = (el) => el.getClientRects().length > 0;

function SheetBody({ onClose, title, children }) {
  const panel = useRef(null);
  const opener = useRef(document.activeElement);
  const drag = useDragControls();
  const close = useRef(onClose);
  close.current = onClose;

  useEffect(() => {
    const returnTo = opener.current;
    panel.current?.focus();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        close.current();
      } else if (e.key === "Tab" && panel.current) {
        const items = [...panel.current.querySelectorAll(FOCUSABLE)].filter(visible);
        if (!items.length) return;
        const first = items[0], last = items[items.length - 1];
        const outside = !panel.current.contains(document.activeElement);
        if (e.shiftKey && (outside || document.activeElement === first || document.activeElement === panel.current)) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && (outside || document.activeElement === last)) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = overflow;
      document.removeEventListener("keydown", onKey);
      returnTo?.focus?.();
    };
  }, []);

  return (
    <div className="tt tt-sheet">
      <m.div className="tt-sheet-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
        onClick={() => close.current()} />
      <m.div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        className="tt-sheet-panel"
        initial={{ y: "100%" }}
        animate={{ y: 0 }}
        exit={{ y: "100%" }}
        transition={springs.sheet}
        drag="y"
        dragControls={drag}
        dragListener={false}
        dragConstraints={{ top: 0, bottom: 0 }}
        dragElastic={{ top: 0.06, bottom: 1 }}
        onDragEnd={(e, info) => {
          if (shouldDismissSheet(info.offset.y, info.velocity.y, panel.current?.offsetHeight || 600)) close.current();
        }}
      >
        <div className="tt-sheet-grab" onPointerDown={(e) => drag.start(e)}>
          <span className="tt-sheet-handle" />
          {title && <h2 className="tt-sheet-title">{title}</h2>}
        </div>
        <div className="tt-sheet-body">{children}</div>
      </m.div>
    </div>
  );
}
