import type { ReactNode } from 'react';
import { useId } from 'react';

import { DockIcon } from '../DockIcon.js';

interface MenuItemProps {
  onClick: () => void;
  children: ReactNode;
  help?: string;
}

/** A settings row that opens something: the whole row is the target and the chevron says so. */
export function MenuItem({ onClick, children, help }: MenuItemProps) {
  const id = useId();
  return (
    <button
      type="button"
      onClick={onClick}
      aria-labelledby={`${id}-label`}
      aria-describedby={help ? `${id}-help` : undefined}
      className="setting-row"
    >
      <span className="setting-text">
        <span id={`${id}-label`}>{children}</span>
        {help && (
          <span id={`${id}-help`} className="setting-help">
            {help}
          </span>
        )}
      </span>
      <DockIcon name="forward" />
    </button>
  );
}
