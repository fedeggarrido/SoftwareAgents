import type { BoardEvent, BoardItem } from '../../../core/src/messages.js';

export interface RecentWork {
  item: BoardItem;
  at: number;
}

/** One row per task, newest first: the owner follows tasks, not each internal transition. */
export function recentWork(
  events: readonly BoardEvent[],
  items: readonly BoardItem[],
  limit: number,
): RecentWork[] {
  const latest = new Map<string, number>();
  for (const event of events)
    latest.set(event.task, Math.max(event.at, latest.get(event.task) ?? 0));
  return items
    .flatMap((item) => {
      const at = latest.get(item.id);
      return at === undefined ? [] : [{ item, at }];
    })
    .sort((a, b) => b.at - a.at)
    .slice(0, limit);
}
