import { DOCK_ICON_SIZE_PX } from '../constants.js';

const paths = {
  summary: 'M1 2h14v12H1zm2 2v8h10V4zM4 5h8v2H4zm0 4h3v2H4zm5 0h3v2H9z',
  idea: 'M7 2h2v5h5v2H9v5H7V9H2V7h5z',
  backlog: 'M2 2h12v12H2zm2 2v8h8V4zM5 5h2v2H5zm3 0h3v2H8zM5 9h2v2H5zm3 0h3v2H8z',
  inbox: 'M1 3h14v10H1zm2 2v6h10V5zM3 5h3l2 3 2-3h3v1h-2l-3 4-3-4H3z',
  decisions: 'M2 2h12v10H9l-3 3v-3H2zm2 2v6h3v2l2-2h3V4zM7 5h2v2H7zm0 3h2v1H7z',
  features: 'M2 2h2v12H2zm2 0h10v7H4zm2 2v3h6V4z',
  audit: 'M3 1h8v2h2v12H3zm2 2v10h6V5H9V3zm1 3h3v2H6zm0 3h4v2H6z',
  edit: 'M10 1h2v2h2v2h-2V3h-2zM8 3h2v2H8zM6 5h2v2H6zM4 7h2v2H4zM2 9h2v3h3v2H2zm4 0h2v2H6zm2-2h2v2H8zm2-2h2v2h-2z',
  settings: 'M6 1h4v2h2v3h3v4h-3v2h-2v3H6v-3H4v-2H1V6h3V4h2zm0 5v4h4V6z',
  help: 'M5 1h6v2h2v4h-2v2H9v2H7V8h2V6h2V3H5v2H3V3h2zm2 11h2v2H7z',
  close: 'M3 2h2v2h2v2h2V4h2V2h2v2h-2v2H9v4h2v2h2v2h-2v-2H9v-2H7v2H5v2H3v-2h2v-2h2V6H5V4H3z',
  forward: 'M5 3h2v2h2v2h2v2H9v2H7v2H5v-2h2V9h2V7H7V5H5z',
  back: 'M7 3h2v2H7v2h7v2H7v2h2v2H7v-2H5V9H3V7h2V5h2z',
  more: 'M2 7h2v2H2zm5 0h2v2H7zm5 0h2v2h-2z',
  agent: 'M5 2h6v6H5zm2 2v2h2V4zM3 10h10v4h-2v-2H5v2H3z',
  attention: 'M7 1h2v9H7zm0 11h2v2H7z',
  recenter: 'M1 1h5v2H3v3H1zm9 0h5v5h-2V3h-3zM1 10h2v3h3v2H1zm12 0h2v5h-5v-2h3zM6 6h4v4H6z',
} as const;

export type DockIconName = keyof typeof paths;

export function DockIcon({ name }: { name: DockIconName }) {
  return (
    <svg
      width={DOCK_ICON_SIZE_PX}
      height={DOCK_ICON_SIZE_PX}
      viewBox={`0 0 ${DOCK_ICON_SIZE_PX} ${DOCK_ICON_SIZE_PX}`}
      fill="currentColor"
      fillRule="evenodd"
      shapeRendering="crispEdges"
      aria-hidden="true"
      focusable="false"
    >
      <path d={paths[name]} />
    </svg>
  );
}
