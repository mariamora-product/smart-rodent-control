import clsx from 'clsx';
import { useState, type ComponentType } from 'react';
import { IconChevronRight, IconReset } from '../ui/icons';
import { Button } from '../ui/primitives';

type Icon = ComponentType<{ size?: number }>;

/**
 * Foot of the demo panels (console and field): navigation and Reset data as list rows, in the same shape as the test
 * events above them (icon tile, title, one line, chevron), instead of a pair of outlined buttons.
 */
export function DemoFooter({ links, onReset }: { links: { label: string; body: string; icon: Icon; onClick: () => void }[]; onReset: () => void }) {
  const [confirm, setConfirm] = useState(false);
  return (
    <div className="mt-1 border-t border-line pt-1">
      <ul className="flex flex-col">
        {links.map((l) => (
          <li key={l.label}>
            <button type="button" onClick={l.onClick} className="flex min-h-12 w-full items-center gap-3 rounded-lg px-2 py-2 text-left hover:bg-[#eef2f7] active:bg-[#eef2f7]">
              <span className="flex size-7 shrink-0 items-center justify-center rounded-md bg-sunken text-ink-2"><l.icon size={15} /></span>
              <span className="min-w-0 flex-1">
                <span className="block text-[13.5px] font-medium">{l.label}</span>
                <span className="block text-[12px] text-ink-3">{l.body}</span>
              </span>
              <IconChevronRight size={16} className="shrink-0 text-ink-4" />
            </button>
          </li>
        ))}
        <li>
          {confirm ? (
            <div className="flex flex-col gap-2 rounded-lg bg-critical-soft/60 px-2 py-2.5">
              <span className="text-[12.5px] text-ink-2">Discard all changes and restore the initial data?</span>
              <div className="flex justify-end gap-2">
                <Button size="sm" variant="secondary" onClick={() => setConfirm(false)}>Cancel</Button>
                <Button size="sm" variant="danger" onClick={onReset}>Reset data</Button>
              </div>
            </div>
          ) : (
            <button type="button" onClick={() => setConfirm(true)} className={clsx('flex min-h-12 w-full items-center gap-3 rounded-lg px-2 py-2 text-left hover:bg-critical-soft/60 active:bg-critical-soft/60')}>
              <span className="flex size-7 shrink-0 items-center justify-center rounded-md bg-critical-soft text-critical"><IconReset size={15} /></span>
              <span className="min-w-0 flex-1">
                <span className="block text-[13.5px] font-medium text-critical">Reset data</span>
                <span className="block text-[12px] text-ink-3">Back to the initial demo data.</span>
              </span>
            </button>
          )}
        </li>
      </ul>
    </div>
  );
}
