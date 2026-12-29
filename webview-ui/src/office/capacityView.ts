import type {
  BoardState,
  CapacityConfidence,
  CapacitySource,
  ProviderQuota,
} from '../../../core/src/messages.js';
import { QUOTA_COLORS } from '../constants.js';
import { getProviderLabel } from './toolUtils.js';

const CAPACITY_SOURCE: Record<CapacitySource, string> = {
  claude_stream_json: 'Capacidad observada en Claude',
  codex_session_log: 'Capacidad observada en Codex',
  estimated: 'Capacidad estimada',
};
const CAPACITY_CONFIDENCE: Record<CapacityConfidence, string> = {
  exact: 'datos exactos',
  high: 'datos fiables',
  low: 'datos poco fiables',
  unknown: 'sin datos fiables todavía',
};

/** Count tracked office sessions, including idle ones; subtask characters are not sessions. */
export function visibleProviderCounts(agents: readonly number[]) {
  const counts = { claude: 0, codex: 0 };
  for (const id of new Set(agents)) {
    const label = getProviderLabel(id);
    if (label === 'Claude') counts.claude++;
    else if (label.startsWith('Codex')) counts.codex++;
  }
  return counts;
}

function clock(epochS: number | null | undefined): string {
  if (!epochS) return '—';
  return new Date(epochS * 1000).toLocaleTimeString('es-ES', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

function buildResetDetail(epochS: number | null | undefined, now: Date): string {
  if (!epochS) return '';
  const d = new Date(epochS * 1000);
  const sameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();
  const time = clock(epochS);
  if (sameDay) return ` · se renueva a las ${time}`;
  const date = d.toLocaleDateString('es-ES', { day: 'numeric', month: 'numeric' });
  return ` · se renueva el ${date} a las ${time}`;
}

/** Keep the status readable without implying an exact value when none was reported. */
function describeQuota(
  q: ProviderQuota,
  now = new Date(),
): { status: string; detail: string; color: string } {
  const weekly = q.weekly?.usedPercent;
  const usage = q.usedPercent === null ? 'Menos del 90 % usado' : `${q.usedPercent} % usado`;
  const weeklyDetail = weekly === null || weekly === undefined ? '' : ` · ${weekly} % esta semana`;
  const resetAt =
    weekly !== null && weekly !== undefined && weekly >= 100 ? q.weekly?.resetsAt : q.resetsAt;
  const resetDetail = buildResetDetail(resetAt, now);
  switch (q.status) {
    case 'rejected':
      return {
        status: 'Agotada',
        detail: `${weekly !== null && weekly !== undefined && weekly >= 100 ? 'Límite semanal alcanzado' : 'Cuota agotada'}${resetDetail}`,
        color: QUOTA_COLORS.rejected,
      };
    case 'warning':
      return {
        status: 'Limitada',
        detail: `${q.usedPercent === null ? 'Al menos 90 % usado' : `${q.usedPercent} % usado`}${weeklyDetail}${resetDetail}`,
        color: QUOTA_COLORS.warning,
      };
    case 'allowed':
      return {
        status: 'Sana',
        detail: `${usage}${weeklyDetail}`,
        color: QUOTA_COLORS.allowed,
      };
    case 'reset':
      return {
        status: 'Desconocida',
        detail: 'La cuota se renovó; falta una nueva lectura',
        color: QUOTA_COLORS.unknown,
      };
    default:
      return {
        status: 'Desconocida',
        detail: 'Aún no hay una lectura de cuota',
        color: QUOTA_COLORS.unknown,
      };
  }
}

/** Presentation only: no React, transport or browser dependencies. */
export function capacityView(q: ProviderQuota, running: number, now = new Date()) {
  const quota = describeQuota(q, now);
  const measured = q.status === 'allowed' || q.status === 'warning';
  return {
    ...quota,
    /** One line that reads alone, next to the executor's name. */
    summary: measured ? `Cuota: ${quota.detail}` : quota.detail,
    provenance:
      running +
      (running === 1 ? ' agente en marcha · ' : ' agentes en marcha · ') +
      CAPACITY_SOURCE[q.capacity?.source ?? 'estimated'] +
      ' · ' +
      CAPACITY_CONFIDENCE[q.capacity?.confidence ?? 'unknown'],
    windows:
      q.capacity?.windows.map((w) => {
        const label =
          w.kind === 'five_hour' ? '5 horas' : w.kind === 'weekly' ? 'Semanal' : 'Otra ventana';
        const usage =
          w.usedRatio === null ? 'uso desconocido' : Math.round(w.usedRatio * 100) + ' % usado';
        const reset =
          w.resetsAt === null
            ? '—'
            : new Date(w.resetsAt * 1000).toLocaleString('es-ES', {
                day: '2-digit',
                month: '2-digit',
                hour: '2-digit',
                minute: '2-digit',
              });
        return label + ': ' + usage + ' · Se renueva: ' + reset;
      }) ?? [],
  };
}

/** Where the reading comes from and each window: the part shown folded. */
export const capacityDetails = (quota: ReturnType<typeof capacityView>): string[] => [
  quota.provenance,
  ...quota.windows,
];

/** Select the minimal HUD when the board source is unavailable. */
export function capacityHudView(board: BoardState) {
  return { minimal: !board.sources.board };
}
