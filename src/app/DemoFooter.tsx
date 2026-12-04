import { useState } from 'react';
import { IconChevronRight } from '../ui/icons';
import { Button } from '../ui/primitives';

/** Foot of the demo panels (console and field): plain text rows for navigation (with a chevron) and Reset data in red. */
export function DemoFooter({ links, onReset }: { links: { label: string; onClick: () => void }[]; onReset: () => void }) {
  const [confirm, setConfirm] = useState(false);
  return (
    <div className="mt-1 border-t border-line pt-1">
      <ul className="flex flex-col">
        {links.map((l) => (
          <li key={l.label}>
            <button type="button" onClick={l.onClick} className="flex min-h-11 w-full items-center justify-between rounded-lg px-2 text-left text-[13.5px] font-medium hover:bg-[#eef2f7] active:bg-[#eef2f7]">
              {l.label}<IconChevronRight size={16} className="shrink-0 text-ink-4" />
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
            <button type="button" onClick={() => setConfirm(true)} className="flex min-h-11 w-full items-center rounded-lg px-2 text-left text-[13.5px] font-medium text-critical hover:bg-critical-soft/60 active:bg-critical-soft/60">Reset data</button>
          )}
        </li>
      </ul>
    </div>
  );
}
