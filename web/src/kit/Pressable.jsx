import React, { forwardRef } from "react";
import { m } from "motion/react";
import { springs } from "./motion.js";

// Anything tappable: a quick spring down to .97 while pressed.
export const Pressable = forwardRef(function Pressable(
  { as = "button", disabled, type, children, ...rest },
  ref,
) {
  const Tag = m[as];
  const buttonProps = as === "button" ? { type: type || "button", disabled } : {};
  return (
    <Tag
      ref={ref}
      whileTap={disabled ? undefined : { scale: 0.97 }}
      transition={springs.press}
      {...buttonProps}
      {...rest}
    >
      {children}
    </Tag>
  );
});
