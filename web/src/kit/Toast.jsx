import React, { useEffect } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, m } from "motion/react";
import { springs } from "./motion.js";
import { TTIcon } from "./icons";

// Short notice above the navbar. Optional action, e.g. Undo.
export function Toast({ message, action, onClose, duration = 6500 }) {
  useEffect(() => {
    if (!message) return;
    const id = setTimeout(onClose, duration);
    return () => clearTimeout(id);
  }, [message]);
  return createPortal(
    <AnimatePresence>
      {message && (
        <m.div
          key={message}
          className="tt tt-toast"
          role="status"
          initial={{ y: 28, opacity: 0, scale: 0.96 }}
          animate={{ y: 0, opacity: 1, scale: 1 }}
          exit={{ y: 18, opacity: 0, scale: 0.98 }}
          transition={springs.sheet}
        >
          <span className="tt-toast-msg">{message}</span>
          {action && (
            <button type="button" className="tt-toast-act" onClick={() => { action.onPress(); onClose(); }}>
              {action.label}
            </button>
          )}
          <button type="button" className="tt-toast-x" aria-label="Dismiss" onClick={onClose}>
            <TTIcon name="x" size={16} />
          </button>
        </m.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
