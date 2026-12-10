import React from "react";
import { Pressable } from "./Pressable";
import { TTIcon } from "./icons";

export function Button({ variant = "primary", icon, children, className = "", ...rest }) {
  return (
    <Pressable className={`tt-btn tt-btn-${variant} ${className}`.trim()} {...rest}>
      {icon && <TTIcon name={icon} size={19} />}
      <span>{children}</span>
    </Pressable>
  );
}

// Icon-only button. `label` is required: it is the accessible name.
export function IconButton({ icon, label, variant = "plain", size = 20, className = "", ...rest }) {
  return (
    <Pressable
      className={`tt-ibtn tt-ibtn-${variant} ${className}`.trim()}
      aria-label={label}
      title={label}
      {...rest}
    >
      <TTIcon name={icon} size={size} />
    </Pressable>
  );
}
