import clsx from 'clsx';

/**
 * Logo symbol with only the signal animating: the rat body stays still and sharp,
 * the two arcs pulse in sequence like a connection. Layers are cut from the
 * full-resolution brand animation, so edges stay crisp at any size.
 * `loop` keeps pulsing (sign-in); otherwise it pulses a few times and rests fully lit.
 * Reduced-motion users get the static symbol.
 */
export function AnimatedRat({ tone, loop, className }: { tone: 'mint' | 'navy'; loop?: boolean; className?: string }) {
  const arc = clsx('src-arc absolute inset-0 size-full', loop ? 'src-arc-loop' : 'src-arc-once');
  return (
    <span className={clsx('relative block aspect-[604/278] translate-x-[3%]', className)} aria-hidden="true">
      <img src={`./brand/rat-body-${tone}.png`} alt="" className="absolute inset-0 size-full" />
      <img src={`./brand/rat-arc-inner-${tone}.png`} alt="" className={arc} />
      <img src={`./brand/rat-arc-outer-${tone}.png`} alt="" className={clsx(arc, 'src-arc-delay')} />
    </span>
  );
}
