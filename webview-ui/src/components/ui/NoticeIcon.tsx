import type { StatusDefinition } from '../../constants.js';
import { DOCK_ICON_SIZE_PX, STATUS_ICONS } from '../../constants.js';

/** The icon tile that opens a row or a notice. Decorative: the text beside it says the same. */
export function NoticeIcon({ icon, tone }: Pick<StatusDefinition, 'icon' | 'tone'>) {
  return (
    <span className="notice-icon" data-tone={tone} aria-hidden="true">
      <svg
        width={DOCK_ICON_SIZE_PX}
        height={DOCK_ICON_SIZE_PX}
        viewBox="0 0 16 16"
        fill="currentColor"
        shapeRendering="crispEdges"
      >
        <path d={STATUS_ICONS[icon]} />
      </svg>
    </span>
  );
}
