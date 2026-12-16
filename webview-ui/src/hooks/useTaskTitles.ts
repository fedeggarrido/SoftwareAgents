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
  // A new Task is the only thing that brings a new title.
  const keys = board?.items.map((item) => item.id).join(' ');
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
  }, [privileged, projectId, keys]);
}
