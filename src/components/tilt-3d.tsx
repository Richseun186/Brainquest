"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { motion, useMotionValue, useReducedMotion, useSpring, useTransform } from "framer-motion";
import { cn } from "@/lib/utils";

/**
 * A pointer-reactive 3D tilt. Wraps its children in a perspective stage and
 * rotates them slightly toward the cursor, giving cards a tactile, physical
 * feel. It is disabled on touch devices and for users who prefer reduced
 * motion, so it never interferes with tapping or scrolling.
 */
export function Tilt3D({
  children,
  className,
  max = 8,
  scale = 1.015,
}: {
  children: ReactNode;
  className?: string;
  max?: number;
  scale?: number;
}) {
  const reduceMotion = useReducedMotion();
  const ref = useRef<HTMLDivElement>(null);
  const [canHover, setCanHover] = useState(false);

  const px = useMotionValue(0.5);
  const py = useMotionValue(0.5);
  const spring = { stiffness: 220, damping: 22, mass: 0.6 };
  const rotateX = useSpring(useTransform(py, [0, 1], [max, -max]), spring);
  const rotateY = useSpring(useTransform(px, [0, 1], [-max, max]), spring);

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    setCanHover(window.matchMedia("(hover: hover) and (pointer: fine)").matches);
  }, []);

  const enabled = canHover && !reduceMotion;

  function handlePointer(e: React.PointerEvent<HTMLDivElement>) {
    if (!enabled || !ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    px.set((e.clientX - rect.left) / rect.width);
    py.set((e.clientY - rect.top) / rect.height);
  }

  function reset() {
    px.set(0.5);
    py.set(0.5);
  }

  return (
    <div
      ref={ref}
      className={cn("relative [transform-style:preserve-3d] [perspective:900px]", className)}
      onPointerMove={handlePointer}
      onPointerLeave={reset}
    >
      <motion.div
        style={enabled ? { rotateX, rotateY, transformStyle: "preserve-3d" } : undefined}
        whileHover={enabled ? { scale } : undefined}
        transition={{ type: "spring", stiffness: 260, damping: 24 }}
        className="h-full w-full"
      >
        {children}
      </motion.div>
    </div>
  );
}
