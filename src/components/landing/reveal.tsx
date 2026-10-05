import { motion } from 'motion/react'

/** portrait.so's section easing: a gentle ease, not a snappy expo. */
const EASE = [0.26, 0.08, 0.25, 1] as const

type RevealProps = {
  children: React.ReactNode
  /** Seconds before the reveal starts (for staggering). */
  delay?: number
  /** Seconds. */
  duration?: number
  /** Starting offset in px. */
  y?: number
  /** Starting scale. */
  scale?: number
  className?: string
}

/**
 * Fades + rises its children into view once, the first time any part of it
 * enters the viewport. Reduced motion is handled by the page's MotionConfig.
 */
export function Reveal({
  children,
  delay = 0,
  duration = 0.6,
  y = 20,
  scale = 1,
  className,
}: RevealProps) {
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y, scale }}
      whileInView={{ opacity: 1, y: 0, scale: 1 }}
      viewport={{ once: true }}
      transition={{ duration, delay, ease: EASE }}
    >
      {children}
    </motion.div>
  )
}
