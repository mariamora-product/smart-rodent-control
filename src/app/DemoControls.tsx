import clsx from 'clsx';
import { useEffect, useRef, useState } from 'react';
import { actions } from '../state/ops';
import { navigate } from '../lib/router';
import { Button } from '../ui/primitives';
import { IconActivity, IconDroplet, IconReset, IconSignalOff } from '../ui/icons';
import { toast } from '../ui/toast';

const SCENARIOS = [
  {
    id: 'activity', label: 'High activity', icon: IconActivity, title: 'High activity in the Historic Centre',
    body: 'A station near the Grote Markt reports a rising activity index (~3× its baseline).',
    run: () => actions.demoHighActivity(),
  },
  {
    id: 'bait', label: 'Bait low', icon: IconDroplet, title: 'Station bait low',
    body: 'A Borgerhout station’s bait level drops to 7 %.',
    run: () => actions.demoBaitLow(),
  },
  {
    id: 'offline', label: 'Station offline', icon: IconSignalOff, title: 'Station goes offline',
    body: 'A Deurne station stops checking in (no check-in for 7 h).',
    run: () => actions.demoOffline(),
  },
] as const;

export function DemoControls({ onClose, className }: { onClose: () => void; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  useEffect(() => {
    ref.current?.querySelector<HTMLButtonElement>('button')?.focus();
    const onDown = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node) && !(e.target as HTMLElement).closest('[aria-haspopup="dialog"]')) onClose();
    };
    document.addEventListener('pointerdown', onDown);
    return () => document.removeEventListener('pointerdown', onDown);
  }, [onClose]);

  return (
    <div ref={ref} role="dialog" aria-label="Test events"
      className={clsx('z-40 w-[340px] rounded-xl border border-dashed border-brand/50 bg-surface p-2 text-ink shadow-[var(--shadow-pop)]', className ?? 'absolute right-0 top-11')}>
      <div className="px-2 pb-2 pt-1.5">
        <p className="text-[13px] font-semibold">Test events</p>
        <p className="text-[12px] text-ink-3">Send a test event from a station to check the alert → work order flow.</p>
      </div>
      <ul className="flex flex-col">
        {SCENARIOS.map((s) => (
          <li key={s.id}>
            <button
              className="flex w-full gap-3 rounded-lg px-2 py-2 text-left hover:bg-sunken"
              onClick={() => {
                const id = s.run();
                onClose();
                if (!id) return toast('No healthy station available for this event. Reset the data first.', { tone: 'error' });
                toast(`Test event: ${s.label} at ${id}`, { tone: 'info', action: { label: 'View', href: `#/overview?station=${id}` } });
                navigate(`/overview?station=${id}`);
              }}
            >
              <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-md bg-teal-soft text-brand"><s.icon /></span>
              <span>
                <span className="block text-[13px] font-medium">{s.title}</span>
                <span className="block text-[12px] text-ink-3">{s.body}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
      <div className="mt-1 border-t border-line px-2 pb-1 pt-2.5">
        {confirmReset ? (
          <div className="flex items-center gap-2">
            <span className="flex-1 text-[12px] text-ink-2">Discard all changes and restore the initial data?</span>
            <Button size="sm" variant="ghost" onClick={() => setConfirmReset(false)}>Keep</Button>
            <Button size="sm" variant="danger" onClick={() => { actions.resetDemo(); onClose(); toast('Data reset', { tone: 'info' }); navigate('/overview'); }}>Reset</Button>
          </div>
        ) : (
          <Button size="sm" variant="ghost" icon={<IconReset />} onClick={() => setConfirmReset(true)}>Reset data</Button>
        )}
      </div>
    </div>
  );
}
