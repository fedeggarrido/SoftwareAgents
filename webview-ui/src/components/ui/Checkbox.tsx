import { useId } from 'react';

import { es } from '../../i18n/es.js';

interface CheckboxProps {
  checked: boolean;
  onChange: () => void;
  label: string;
  help?: string;
  /** Long explanation, one tap away. It still describes the control to a screen reader. */
  more?: { title: string; text: string };
}

/** A settings row with an on/off switch at its end. */
export function Checkbox({ checked, onChange, label, help, more }: CheckboxProps) {
  const id = useId();
  const described = [help && `${id}-help`, more && `${id}-more`].filter(Boolean).join(' ');
  return (
    <div className="setting-item">
      <button
        type="button"
        onClick={onChange}
        role="checkbox"
        aria-checked={checked}
        aria-label={label}
        aria-describedby={described || undefined}
        className="setting-row"
      >
        <span className="setting-text">
          {label}
          {help && (
            <span id={`${id}-help`} className="setting-help">
              {help}
            </span>
          )}
        </span>
        <span className="setting-state">{checked ? es.settings.on : es.settings.off}</span>
        <span className="setting-switch" aria-hidden="true" />
      </button>
      {more && (
        <details className="setting-more">
          <summary>{more.title}</summary>
          <p id={`${id}-more`}>{more.text}</p>
        </details>
      )}
    </div>
  );
}
