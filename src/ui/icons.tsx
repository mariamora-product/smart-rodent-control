import type { SVGProps } from 'react';

/** Small in-house stroke icon set (24px grid, 1.75 stroke) — no icon dependency. */
type P = SVGProps<SVGSVGElement> & { size?: number };

function make(paths: React.ReactNode, name: string) {
  const Icon = ({ size = 16, ...rest }: P) => (
    <svg
      width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75}
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false" {...rest}
    >
      {paths}
    </svg>
  );
  Icon.displayName = name;
  return Icon;
}

export const IconMap = make(<><path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2Z" /><path d="M9 4v14M15 6v14" /></>, 'Map');
export const IconStation = make(<><rect x="4" y="9" width="16" height="10" rx="2" /><path d="M12 9V4M9 5.5c1.6-1.4 4.4-1.4 6 0" /><path d="M8 14h3" /></>, 'Station');
export const IconClipboard = make(<><rect x="5" y="4" width="14" height="17" rx="2" /><path d="M9 4h6v3H9zM9 12h6M9 16h4" /></>, 'Clipboard');
export const IconChart = make(<><path d="M4 20h16" /><path d="M7 16v-5M12 16V7M17 16v-8" /></>, 'Chart');
export const IconInfo = make(<><circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 8h.01" /></>, 'Info');
export const IconSearch = make(<><circle cx="11" cy="11" r="6.5" /><path d="m20 20-4.2-4.2" /></>, 'Search');
export const IconX = make(<path d="M6 6l12 12M18 6 6 18" />, 'X');
export const IconChevronRight = make(<path d="m9 6 6 6-6 6" />, 'ChevronRight');
export const IconChevronLeft = make(<path d="m15 18-6-6 6-6" />, 'ChevronLeft');
export const IconImage = make(<><rect x="4" y="4" width="16" height="16" rx="2.5" /><circle cx="9.5" cy="9.5" r="1.5" /><path d="m20 15-4.5-4.5L6 20" /></>, 'Image');
export const IconCamera = make(<><path d="M4 8h3l2-3h6l2 3h3v11H4z" /><circle cx="12" cy="13" r="3.5" /></>, 'Camera');
export const IconChevronDown = make(<path d="m6 9 6 6 6-6" />, 'ChevronDown');
export const IconSmartphone = make(<><rect x="6.5" y="2.5" width="11" height="19" rx="2.5" /><path d="M10.5 18h3" /></>, 'Smartphone');
export const IconArrowRight = make(<path d="M5 12h14M13 6l6 6-6 6" />, 'ArrowRight');
export const IconArrowLeft = make(<path d="M19 12H5m6-6-6 6 6 6" />, 'ArrowLeft');
export const IconPlus = make(<path d="M12 5v14M5 12h14" />, 'Plus');
export const IconCheck = make(<path d="m5 12.5 4.5 4.5L19 7.5" />, 'Check');
export const IconAlert = make(<><path d="M10.3 4.2 2.6 17.5A2 2 0 0 0 4.3 20.5h15.4a2 2 0 0 0 1.7-3L13.7 4.2a2 2 0 0 0-3.4 0Z" /><path d="M12 9.5v4M12 17h.01" /></>, 'Alert');
export const IconBattery = make(<><rect x="3" y="7.5" width="16" height="9" rx="2" /><path d="M21 11v2" /></>, 'Battery');
export const IconDroplet = make(<path d="M12 3.5s6 6.4 6 10.5a6 6 0 0 1-12 0c0-4.1 6-10.5 6-10.5Z" />, 'Droplet');
export const IconActivity = make(<path d="M3 12h4l3-7 4 14 3-7h4" />, 'Activity');
export const IconSignalOff = make(<><path d="M5 12.5a10 10 0 0 1 3-2M2 9a15 15 0 0 1 4.5-3M12 19h.01M8.5 16a5 5 0 0 1 7 0M16 10.5a10 10 0 0 1 3 2" /><path d="m3 3 18 18" /></>, 'SignalOff');
export const IconPin = make(<><path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21Z" /><circle cx="12" cy="9.5" r="2.5" /></>, 'Pin');
export const IconClock = make(<><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>, 'Clock');
export const IconUser = make(<><circle cx="12" cy="8" r="4" /><path d="M4.5 20a7.5 7.5 0 0 1 15 0" /></>, 'User');
export const IconHeadset = make(<><path d="M4 14v-2a8 8 0 0 1 16 0v2" /><path d="M4 14h2.5a1.5 1.5 0 0 1 1.5 1.5v2A1.5 1.5 0 0 1 6.5 19H6a2 2 0 0 1-2-2v-3ZM20 14h-2.5a1.5 1.5 0 0 0-1.5 1.5v2a1.5 1.5 0 0 0 1.5 1.5h.5a2 2 0 0 0 2-2v-3Z" /><path d="M20 17v.5a3.5 3.5 0 0 1-3.5 3.5H13" /></>, 'Headset');
export const IconPlay = make(<path d="M7 5v14l11-7L7 5Z" />, 'Play');
export const IconReset = make(<><path d="M4 4v6h6" /><path d="M20 12a8 8 0 0 1-14.9 4M4.6 10A8 8 0 0 1 20 12" /></>, 'Reset');
export const IconFlask = make(<><path d="M9 3h6M10 3v6L4.5 18.5A1.7 1.7 0 0 0 6 21h12a1.7 1.7 0 0 0 1.5-2.5L14 9V3" /><path d="M7.5 15h9" /></>, 'Flask');
export const IconShare = make(<><path d="M12 3v12M7.5 7.5 12 3l4.5 4.5" /><path d="M8 11H6a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1h-2" /></>, 'Share');
export const IconExternal = make(<><path d="M14 4h6v6M20 4l-9 9" /><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" /></>, 'External');
export const IconPhone = make(<><rect x="7" y="2.5" width="10" height="19" rx="2" /><path d="M11 18h2" /></>, 'Phone');
export const IconFilter = make(<path d="M4 5h16l-6 7.5V19l-4 1.5v-8L4 5Z" />, 'Filter');
export const IconSort = make(<path d="m8 9 4-4 4 4M8 15l4 4 4-4" />, 'Sort');
export const IconWrench = make(<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76Z" />, 'Wrench');
export const IconLayers = make(<><path d="m12 3 9 5-9 5-9-5 9-5Z" /><path d="m3 13 9 5 9-5" /></>, 'Layers');
export const IconOctagon = make(<><path d="M8.3 3h7.4L21 8.3v7.4L15.7 21H8.3L3 15.7V8.3L8.3 3Z" /><path d="M12 8v4.5M12 16h.01" /></>, 'Octagon');
export const IconCircleCheck = make(<><circle cx="12" cy="12" r="9" /><path d="m8.5 12.3 2.4 2.4 4.6-4.9" /></>, 'CircleCheck');
export const IconSparkle = make(<><path d="M12 3.5 13.8 9a2 2 0 0 0 1.2 1.2l5.5 1.8-5.5 1.8a2 2 0 0 0-1.2 1.2L12 20.5 10.2 15A2 2 0 0 0 9 13.8L3.5 12 9 10.2A2 2 0 0 0 10.2 9L12 3.5Z" /></>, 'Sparkle');
export const IconDatabase = make(<><ellipse cx="12" cy="6" rx="7" ry="3" /><path d="M5 6v12c0 1.7 3.1 3 7 3s7-1.3 7-3V6M5 12c0 1.7 3.1 3 7 3s7-1.3 7-3" /></>, 'Database');
// Lucide "radio-tower" and "calculator" (ISC licence), redrawn on our grid.
export const IconRadioTower = make(<><path d="M4.9 16.1C1 12.2 1 5.8 4.9 1.9" /><path d="M7.8 4.7a6.14 6.14 0 0 0-.8 7.5" /><circle cx="12" cy="9" r="2" /><path d="M16.2 4.8c2 2 2.26 5.11.8 7.47" /><path d="M19.1 1.9a9.96 9.96 0 0 1 0 14.1" /><path d="M9.5 18h5" /><path d="m8 22 4-11 4 11" /></>, 'RadioTower');
export const IconCalculator = make(<><rect x="4" y="2" width="16" height="20" rx="2" /><path d="M8 6h8M16 14v4M16 10h.01M12 10h.01M8 10h.01M12 14h.01M8 14h.01M12 18h.01M8 18h.01" /></>, 'Calculator');
export const IconArrowUp = make(<path d="M12 19V5m-6 6 6-6 6 6" />, 'ArrowUp');
export const IconArrowDown = make(<path d="M12 5v14m-6-6 6 6 6-6" />, 'ArrowDown');

/* Solid variants for the selected tab (as iOS tab bars do), drawn as real filled shapes with cut-outs
   rather than outlines with a tinted fill. Only where a solid form reads better than the outline. */
function solid(paths: React.ReactNode, name: string) {
  const Icon = ({ size = 16, ...rest }: P) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" stroke="none" aria-hidden="true" focusable="false" {...rest}>{paths}</svg>
  );
  Icon.displayName = name;
  return Icon;
}
export const IconClipboardSolid = solid(<>
  <path fillRule="evenodd" d="M7 4.5h10A2.5 2.5 0 0 1 19.5 7v12a2.5 2.5 0 0 1-2.5 2.5H7A2.5 2.5 0 0 1 4.5 19V7A2.5 2.5 0 0 1 7 4.5Zm2.9 6.6a.9.9 0 0 0 0 1.8h4.2a.9.9 0 0 0 0-1.8Zm0 4a.9.9 0 0 0 0 1.8h2.2a.9.9 0 0 0 0-1.8Z" />
  <rect x="8.5" y="2.4" width="7" height="3.6" rx="1.3" />
</>, 'ClipboardSolid');
export const IconMapSolid = solid(<g stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round">
  <path d="M2.8 6.3 8.6 4.3v13.9l-5.8 2Z" /><path d="M10 4.4l4 1.4v13.9l-4-1.4Z" /><path d="M15.4 5.8l5.8-2v13.9l-5.8 2Z" />
</g>, 'MapSolid');
export const IconUserSolid = solid(<><circle cx="12" cy="8" r="4.3" /><path d="M4.3 20.1a7.7 7.7 0 0 1 15.4 0 .9.9 0 0 1-.9.9H5.2a.9.9 0 0 1-.9-.9Z" /></>, 'UserSolid');
export const IconStationSolid = solid(<>
  <path fillRule="evenodd" d="M6 8.3h12a2.5 2.5 0 0 1 2.5 2.5v6.7A2.5 2.5 0 0 1 18 20H6a2.5 2.5 0 0 1-2.5-2.5v-6.7A2.5 2.5 0 0 1 6 8.3Zm2 5a.9.9 0 0 0 0 1.8h3a.9.9 0 0 0 0-1.8Z" />
  <path d="M12 9V4M9 5.5c1.6-1.4 4.4-1.4 6 0" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
</>, 'StationSolid');
