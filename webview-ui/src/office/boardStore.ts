import type { BoardState, TaskTitles } from '../../../core/src/messages.js';
export type {
  AutopilotState,
  BoardEvent,
  BoardItem,
  BoardOwner,
  BoardState,
  BoardDecision as CompanyDecision,
  MeetingLine,
  MeetingState,
  ProviderQuota,
} from '../../../core/src/messages.js';
import { useSyncExternalStore } from 'react';

// ── Company backlog (server `boardState`) ────────────────────────────────────
// The server sends the whole board each time something visible changes, and
// once more to a client that connects late. Nothing here is derived: the
// panel renders exactly what the company's own files and databases said.

let received: BoardState | null = null;
let titles: Pick<TaskTitles, 'projectId' | 'titles'> | null = null;
let byKey: ReadonlyMap<string, string> = new Map();
let board: BoardState | null = null;
const listeners = new Set<() => void>();

/** Titles the operator asked for replace the keys of their own Project's Tasks. */
function publish(): void {
  byKey = new Map(
    titles && titles.projectId === received?.projectId
      ? titles.titles.map(({ key, title }) => [key, title])
      : [],
  );
  board =
    received && byKey.size > 0
      ? {
          ...received,
          items: received.items.map((item) => ({
            ...item,
            title: byKey.get(item.id) ?? item.title,
          })),
        }
      : received;
  for (const l of listeners) l();
}

export function setBoardState(next: BoardState | null): void {
  received = next;
  publish();
}

/** Features are not Tasks on the board, so whoever names one asks for its title here. */
export const featureTitle = (key: string): string => byKey.get(key) ?? key;

export function setTaskTitles(next: typeof titles): void {
  if (next === titles) return;
  titles = next;
  publish();
}

export function subscribeBoard(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useBoard(): BoardState | null {
  return useSyncExternalStore(subscribeBoard, () => board);
}

export function getBoardState(): BoardState | null {
  return board;
}

// ── Short notices from the company controls (autopilot, decisions) ──
let notice: { text: string; at: number } | null = null;
const noticeListeners = new Set<() => void>();

export function setCompanyNotice(text: string): void {
  notice = { text, at: Date.now() };
  for (const l of noticeListeners) l();
}

export function useCompanyNotice(): { text: string; at: number } | null {
  return useSyncExternalStore(
    (l) => {
      noticeListeners.add(l);
      return () => noticeListeners.delete(l);
    },
    () => notice,
  );
}
