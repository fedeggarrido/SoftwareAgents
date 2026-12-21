/**
 * SA-183: composition faults the owner has had to point out by hand, measured in the page.
 * A script string because the server has no DOM types; it runs in the designer's captures
 * and in the browser design guards, so both judge a screen the same way.
 *
 * - `ragged-actions`: repeated rows of one container whose single filled button starts or
 *   ends at different points.
 * - `wrapped-buttons`: three or more sibling buttons of different widths spread over lines.
 * - `text-block`: one visible block of running text too long to read inside a window.
 */
const EDGE_TOLERANCE_PX = 2;
const MAX_TEXT_BLOCK_CHARS = 220;

export const LAYOUT_CHECK_SCRIPT = `(() => {
  const out = new Set();
  const visible = (el) => {
    const box = el.getBoundingClientRect();
    const closed = el.closest('details:not([open])');
    return box.width > 1 && box.height > 1 && getComputedStyle(el).visibility !== 'hidden' &&
      (!closed || !!el.closest('summary'));
  };
  // A title that is a link has no edges to line up; a filled button does.
  const boxed = (el) => !/^(transparent|rgba\\(.*, 0\\))$/.test(getComputedStyle(el).backgroundColor);
  const inline = (el) => /^inline/.test(getComputedStyle(el).display);
  const spread = (values) => Math.max(...values) - Math.min(...values);
  const name = (el) => el.tagName.toLowerCase() + (el.classList[0] ? '.' + el.classList[0] : '');
  /** Boxes that share vertical space sit on one line, whatever their heights. */
  const lines = (boxes) => {
    const sorted = [...boxes].sort((a, b) => a.top - b.top);
    let count = 1, bottom = sorted[0].bottom;
    for (const box of sorted.slice(1)) {
      if (box.top >= bottom - ${EDGE_TOLERANCE_PX}) count++;
      bottom = Math.max(bottom, box.bottom);
    }
    return count;
  };
  for (const scope of document.querySelectorAll('[data-testid="panel-window"],[role="dialog"]')) {
    if (!visible(scope)) continue;
    for (const el of [scope, ...scope.querySelectorAll('*')]) {
      if (!visible(el)) continue;
      const children = [...el.children].filter(visible);
      const byKind = new Map();
      for (const child of children) {
        if (child.tagName === 'BUTTON') continue;
        // A row offers one thing to do; a group of settings with its own controls is no row.
        const controls = [...child.querySelectorAll('button,a[href],input,select,textarea')].filter(visible);
        if (controls.length !== 1 || controls[0].tagName !== 'BUTTON' || !boxed(controls[0])) continue;
        const buttons = controls;
        // Rows of one kind share their tag and base class; modifiers come after it.
        const kind = name(child);
        byKind.set(kind, [...(byKind.get(kind) ?? []), buttons[0]]);
      }
      for (const rows of byKind.values()) {
        if (rows.length < 2) continue;
        const edges = rows.map((b) => b.getBoundingClientRect());
        if (lines(edges) > 1 && (spread(edges.map((b) => b.left)) > ${EDGE_TOLERANCE_PX} ||
            spread(edges.map((b) => b.right)) > ${EDGE_TOLERANCE_PX}))
          out.add('ragged-actions|' + name(el) + '|' + rows.length);
      }
      const buttons = children.filter((child) => child.tagName === 'BUTTON');
      if (buttons.length > 2) {
        const edges = buttons.map((b) => b.getBoundingClientRect());
        if (lines(edges) > 1 && spread(edges.map((b) => b.width)) > ${EDGE_TOLERANCE_PX})
          out.add('wrapped-buttons|' + name(el) + '|' + buttons.length);
      }
      // Running text: a block whose children are all inline, read as one piece.
      if (el instanceof HTMLElement && !inline(el) && children.every(inline)) {
        const text = el.innerText.trim().replace(/\\s+/g, ' ');
        if (text.length > ${MAX_TEXT_BLOCK_CHARS})
          out.add('text-block|' + name(el) + '|' + text.slice(0, 40));
      }
    }
  }
  return [...out];
})()`;
