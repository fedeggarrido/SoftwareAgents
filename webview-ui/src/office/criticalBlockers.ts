import type { ExecutorState } from '../../../core/src/messages.js';

export interface CriticalBlocker {
  id: 'recovery_required' | 'invalid' | 'executors_disabled';
  title: string;
  detail: string;
}

/** Project state only; an empty catalog does not prove that every executor is off. */
export function criticalBlockers(state: ExecutorState | null): CriticalBlocker[] {
  if (!state) return [];
  switch (state.configurationStatus) {
    case 'recovery_required':
      return [
        {
          id: 'recovery_required',
          title: 'No se puede empezar trabajo nuevo',
          detail:
            'Quedó un cambio a medias. Ejecuta «pixel-agents executors recover» para cerrarlo.',
        },
      ];
    case 'invalid':
      return [
        {
          id: 'invalid',
          title: 'No se puede empezar trabajo nuevo',
          detail: 'La configuración del operador falta o no es válida.',
        },
      ];
    case 'ready':
    case 'pending':
      return state.executors.length > 0 && state.executors.every((executor) => !executor.enabled)
        ? [
            {
              id: 'executors_disabled',
              title: 'No se puede empezar trabajo nuevo',
              detail: 'Todos los ejecutores están desactivados.',
            },
          ]
        : [];
  }
}
