import { useEffect } from 'react';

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
    const off = transport.onMessage((message) => {
      if (message.type !== 'taskTitles' || message.requestId !== requestId) return;
      if (!message.errorCode) setTaskTitles(message);
    });
    transport.send({ type: 'requestTaskTitles', projectId, requestId });
    return off;
  }, [privileged, projectId, keys]);
}
