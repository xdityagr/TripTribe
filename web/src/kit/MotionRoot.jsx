import React from "react";
import { LazyMotion, domMax, MotionConfig } from "motion/react";

// One place that turns motion on for the app. reducedMotion="user" makes
// transform and layout animations instant when the OS asks for less motion.
export function MotionRoot({ children }) {
  return (
    <LazyMotion features={domMax} strict>
      <MotionConfig reducedMotion="user">{children}</MotionConfig>
    </LazyMotion>
  );
}
