/** All UI timestamps are shown in Antwerp local time (24 h clock). */
export const LOCAL_TZ = 'Europe/Brussels';

const dt = new Intl.DateTimeFormat('en-GB', {
  timeZone: LOCAL_TZ, month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});
const d = new Intl.DateTimeFormat('en-GB', { timeZone: LOCAL_TZ, month: 'short', day: 'numeric', year: 'numeric' });
const t = new Intl.DateTimeFormat('en-GB', { timeZone: LOCAL_TZ, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const day = new Intl.DateTimeFormat('en-GB', { timeZone: LOCAL_TZ, weekday: 'short' });

export const fmtDateTime = (iso: string) => dt.format(new Date(iso));
export const fmtDate = (iso: string) => d.format(new Date(iso));
export const fmtTime = (iso: string) => t.format(new Date(iso));
export const fmtWeekday = (iso: string) => day.format(new Date(iso));

export function fmtRelative(iso: string, now = Date.now()): string {
  const diff = (new Date(iso).getTime() - now) / 1000;
  const abs = Math.abs(diff);
  const past = diff < 0;
  const wrap = (v: number, u: string) => (past ? `${v} ${u} ago` : `in ${v} ${u}`);
  if (abs < 60) return past ? 'just now' : 'in <1 min';
  if (abs < 3600) return wrap(Math.round(abs / 60), 'min');
  if (abs < 86400) return wrap(Math.round(abs / 3600), 'h');
  return wrap(Math.round(abs / 86400), 'd');
}

/** Value for <input type="datetime-local"> expressed in Antwerp time. */
export function toLocalInputValue(iso: string): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: LOCAL_TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(new Date(iso));
  const g = (k: string) => parts.find((p) => p.type === k)!.value;
  return `${g('year')}-${g('month')}-${g('day')}T${g('hour')}:${g('minute')}`;
}

/** Parse a datetime-local value as Antwerp wall-clock time → ISO (UTC). */
export function fromLocalInputValue(v: string): string {
  const asUtc = new Date(`${v}:00Z`).getTime();
  // Offset of Antwerp at that instant (handles DST).
  const localStr = new Intl.DateTimeFormat('en-US', {
    timeZone: LOCAL_TZ, year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', hourCycle: 'h23',
  }).format(asUtc);
  const localAsUtc = new Date(localStr + ' UTC').getTime();
  return new Date(asUtc + (asUtc - localAsUtc)).toISOString();
}
