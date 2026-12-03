import type { ReactNode } from 'react';
import { Link } from '../../lib/router';
import { AnimatedRat } from '../../ui/AnimatedRat';
import { IconArrowRight, IconHeadset, IconWrench } from '../../ui/icons';

/**
 * Demo entry: pick whose side of the product to see. SRC has two apps that work on the same data,
 * the supervisor's console and the field operator's phone app; this makes both easy to find.
 */
export function DemoStart() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center bg-navy px-5 py-12 text-white">
      <span className="flex size-20 items-center justify-center rounded-[22px] bg-mint"><AnimatedRat tone="navy" loop className="w-[76%]" /></span>
      <p className="mt-4 text-[13px] font-medium uppercase tracking-[0.12em] text-mint">Smart Rodent Control</p>
      <h1 className="mt-5 text-balance text-center text-[28px] font-semibold tracking-[-0.02em] sm:text-[34px]">What would you like to see?</h1>
      <p className="mt-2 max-w-[520px] text-center text-[15px] text-white/65">
        Step in as the supervisor who coordinates Antwerp’s bait-station network, or as the operator doing the work in the field.
      </p>
      <div className="mt-10 grid w-full max-w-[840px] gap-4 sm:grid-cols-2">
        <Choice to="/overview" icon={<IconHeadset size={22} />} tag="Best on a computer"
          title="Alex, supervisor" body="He triages alerts and dispatches work orders from the console." cta="Open the console" />
        <Choice to="/field" icon={<IconWrench size={22} />} tag="Best on a phone"
          title="Lotte, field operator" body="She services stations around the city and sends checklists and photos from her phone." cta="Open the field app" />
      </div>
      <p className="mt-8 max-w-[520px] text-center text-[12.5px] text-white/65">
        Both work on the same simulated data: dispatch a work order in the console and it appears in Lotte’s task list.
      </p>
    </main>
  );
}

function Choice({ to, icon, tag, title, body, cta }: { to: string; icon: ReactNode; tag: string; title: string; body: string; cta: string }) {
  return (
    <Link to={to} className="group flex flex-col rounded-2xl bg-surface p-6 text-ink shadow-[var(--shadow-pop)] outline-none transition-[transform,box-shadow] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-1 hover:shadow-[0_14px_32px_rgba(0,0,0,0.28)] motion-reduce:transition-none motion-reduce:hover:translate-y-0 focus-visible:ring-4 focus-visible:ring-mint/60 sm:p-7">
      <div className="flex items-start justify-between gap-3">
        <span className="flex size-12 items-center justify-center rounded-xl bg-navy text-white">{icon}</span>
        <span className="rounded-md bg-[#dbe5f4] px-2 py-1 text-[12px] font-medium text-navy">{tag}</span>
      </div>
      <h2 className="mt-6 text-[20px] font-semibold tracking-[-0.01em]">{title}</h2>
      <p className="mt-1.5 flex-1 text-[14.5px] text-ink-3">{body}</p>
      <span className="mt-6 inline-flex items-center gap-1.5 text-[15px] font-semibold text-navy">
        {cta}<IconArrowRight size={16} className="transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-1" />
      </span>
    </Link>
  );
}
