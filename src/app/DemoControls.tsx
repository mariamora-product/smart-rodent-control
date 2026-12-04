import clsx from 'clsx';
import { useEffect, useRef, useState } from 'react';
import { actions, undoPoint } from '../state/ops';
import { navigate } from '../lib/router';
import { Button } from '../ui/primitives';
import { IconActivity, IconChevronLeft, IconChevronRight, IconDroplet, IconSignalOff } from '../ui/icons';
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
              className="group flex w-full gap-3 rounded-lg px-2 py-2 text-left hover:bg-[#eef2f7]"
              onClick={() => {
                const undo = undoPoint();
                const id = s.run();
                onClose();
                if (!id) return toast('No healthy station available for this event. Reset the data first.', { tone: 'error' });
                toast(`Test event: ${s.label} at ${id}`, { tone: 'info', action: { label: 'View', href: `#/overview?station=${id}` }, undo });
                navigate(`/overview?station=${id}`);
              }}
            >
              <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-md bg-[#dbe5f4] text-navy group-hover:bg-navy group-hover:text-white"><s.icon /></span>
              <span>
                <span className="block text-[13px] font-medium">{s.title}</span>
                <span className="block text-[12px] text-ink-2">{s.body}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
      <div className="mt-1 border-t border-line px-2 pb-1 pt-2.5">
        {confirmReset ? (
          <div className="flex flex-col gap-2">
            <span className="text-[12.5px] text-ink-2">Discard all changes and restore the initial data?</span>
            <div className="flex justify-end gap-2">
            <Button size="sm" variant="secondary" onClick={() => setConfirmReset(false)}>Cancel</Button>
            <Button size="sm" variant="danger" onClick={() => { const undo = undoPoint(); actions.resetDemo(); onClose(); toast('Data reset', { tone: 'info', undo }); navigate('/overview'); }}>Reset data</Button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            {/* Switch views: the start screen or the other app, as clear rows rather than loose text buttons. */}
            <div className="grid grid-cols-2 gap-2">
              <Button size="sm" variant="secondary" className="justify-center" onClick={() => { onClose(); navigate('/start'); }}><IconChevronLeft size={14} />Demo start</Button>
              <Button size="sm" variant="secondary" className="justify-center" onClick={() => { onClose(); navigate('/field'); }}>Field app<IconChevronRight size={14} /></Button>
            </div>
            <button type="button" onClick={() => setConfirmReset(true)} className="h-8 rounded-md text-[12.5px] font-medium text-critical hover:bg-critical-soft">Reset data</button>
          </div>
        )}
      </div>
    </div>
  );
}
