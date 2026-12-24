/*
 * The hero's moving background: a wide wash of brand tints that slides back
 * and forth (.hero-gradient in styles.css), with a lighter centre so the
 * headline stays crisp. Holds still under reduced motion.
 */
export function HeroBackdrop() {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
      <div className="hero-gradient absolute inset-0" />
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_55%_45%_at_50%_42%,rgba(255,255,255,0.45),transparent_70%)]" />
    </div>
  )
}
