"use client";

import { motion, useScroll, useTransform, useSpring } from "framer-motion";

type Props = { className?: string; scrollLinked?: boolean; size?: number };

/** A six-blade camera aperture drawn in SVG. Rotates and "opens" as you scroll. */
export default function Aperture({ className, scrollLinked = true, size = 720 }: Props) {
  const { scrollY } = useScroll();
  const rotRaw = useTransform(scrollY, [0, 900], [0, 70]);
  const openRaw = useTransform(scrollY, [0, 700], [1, 1.35]);
  const rot = useSpring(rotRaw, { stiffness: 60, damping: 20 });
  const open = useSpring(openRaw, { stiffness: 60, damping: 20 });

  const blades = Array.from({ length: 6 });

  return (
    <motion.div
      className={className}
      style={scrollLinked ? { rotate: rot, scale: open } : undefined}
      animate={scrollLinked ? undefined : { rotate: 360 }}
      transition={scrollLinked ? undefined : { duration: 90, repeat: Infinity, ease: "linear" }}
      aria-hidden
    >
      <svg width={size} height={size} viewBox="-200 -200 400 400" fill="none">
        <defs>
          <linearGradient id="blade" x1="0" y1="-1" x2="0" y2="1">
            <stop offset="0" stopColor="#1b2030" />
            <stop offset="1" stopColor="#0a0c14" />
          </linearGradient>
          <radialGradient id="core" r="0.5">
            <stop offset="0" stopColor="#fff2d6" stopOpacity="1" />
            <stop offset="0.35" stopColor="#ffb454" stopOpacity="0.9" />
            <stop offset="1" stopColor="#ff7a1a" stopOpacity="0" />
          </radialGradient>
          <filter id="soft"><feGaussianBlur stdDeviation="6" /></filter>
        </defs>

        <circle r="190" stroke="rgba(255,180,84,0.18)" strokeWidth="0.6" />
        <circle r="170" stroke="rgba(255,255,255,0.06)" strokeWidth="0.6" strokeDasharray="2 6" />

        {blades.map((_, i) => (
          <g key={i} transform={`rotate(${i * 60})`}>
            <path
              d="M -10 -178 L 104 -92 L 40 -12 L -58 -92 Z"
              fill="url(#blade)"
              stroke="rgba(255,180,84,0.35)"
              strokeWidth="0.8"
            />
            <path d="M -10 -178 L 104 -92" stroke="rgba(255,217,160,0.55)" strokeWidth="0.6" />
          </g>
        ))}

        <circle r="46" fill="url(#core)" filter="url(#soft)" />
        <circle r="30" fill="url(#core)" opacity="0.9" />
      </svg>
    </motion.div>
  );
}
