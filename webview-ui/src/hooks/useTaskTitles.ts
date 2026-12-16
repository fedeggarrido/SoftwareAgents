import { useEffect } from 'react';

import { TASK_TITLES_RETRY_MS } from '../constants.js';
import { useOfficeAccess } from '../office/accessStore.js';
import { setTaskTitles, useBoard } from '../office/boardStore.js';
import { newRequestId } from '../office/requestId.js';
import { transport } from '../transport/index.js';

/** The operator reads what each Task is about; any other viewer keeps the Task keys. */
export function useTaskTitles(): void {
  const board = useBoard();
  const privileged = useOfficeAccess()?.privileged === true;
  const projectId = board?.sources.workStore ? board.projectId : undefined;
  // A new Task brings a title, and so does a Mercado proposal or a feature document when its work
  // moves on. Those documents are not board items: only the last work of their role shows them.
  const work = JSON.stringify([board?.items.map((item) => [item.id, item.phase]), board?.lastWork]);
  useEffect(() => {
    if (!privileged || !projectId) {
      setTaskTitles(null);
      return;
    }
    const requestId = newRequestId();
    const request = () => transport.send({ type: 'requestTaskTitles', projectId, requestId });
    let retry: ReturnType<typeof setTimeout> | undefined;
    const off = transport.onMessage((message) => {
      if (message.type !== 'taskTitles' || message.requestId !== requestId) return;
      if (!message.errorCode) setTaskTitles(message);
      // The store may be busy for a moment; any other answer will not change by asking again.
      else if (message.errorCode === 'unavailable')
        retry = setTimeout(request, TASK_TITLES_RETRY_MS);
    });
    request();
    return () => {
      clearTimeout(retry);
      off();
    };
  }, [privileged, projectId, work]);
}
