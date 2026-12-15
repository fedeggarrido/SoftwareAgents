import { useEffect, useLayoutEffect, useRef, useState } from 'react';

import { CharacterDetailPanel } from '../../components/CharacterDetailPanel.js';
import { ContextGauge } from '../../components/ContextGauge.js';
import {
  CHARACTER_ACTIVITY_TEXT,
  CHARACTER_SITTING_OFFSET_PX,
  COMPANY_HUD_SELECTOR,
  DOCK_ICON_SIZE_PX,
  STATUS_ICONS,
  TOOL_OVERLAY_EDGE_MARGIN_PX,
  TOOL_OVERLAY_STACK_GAP_PX,
  TOOL_OVERLAY_VERTICAL_OFFSET,
} from '../../constants.js';
import type { SubagentCharacter } from '../../hooks/useExtensionMessages.js';
import { roleLabel } from '../../i18n/roles.js';
import type { AgentHistory } from '../agentHistory.js';
import { agentTask } from '../agentHistory.js';
import { useBoard } from '../boardStore.js';
import {
  characterActivity,
  characterActivityLabel,
  characterDisplayName,
  characterNeed,
} from '../characterActivity.js';
import { edgeShift, stackOffsets } from '../edgeShift.js';
import type { OfficeState } from '../engine/officeState.js';
import { useExecutorStore } from '../executorStore.js';
import { overlayProjection } from '../projection.js';
import { statusPresentation } from '../statusPresentation.js';
import { assignmentReason, getAgentRole, getProviderLabel, modelTierLabel } from '../toolUtils.js';
import type { ToolActivity } from '../types.js';
import { CharacterState } from '../types.js';

interface ToolOverlayProps {
  officeState: OfficeState;
  agents: number[];
  agentTools: Record<number, ToolActivity[]>;
  subagentTools: Record<number, Record<string, ToolActivity[]>>;
  subagentCharacters: SubagentCharacter[];
  containerRef: React.RefObject<HTMLElement | null>;
  zoom: number;
  panRef: React.RefObject<{ x: number; y: number }>;
  onCloseAgent: (id: number) => void;
  alwaysShowOverlay: boolean;
  agentHistory: AgentHistory;
  onOpenBacklog: (taskKey?: string) => void;
}

export function ToolOverlay({
  officeState,
  agents,
  agentTools,
  subagentTools,
  subagentCharacters,
  containerRef,
  zoom,
  panRef,
  onCloseAgent,
  alwaysShowOverlay,
  agentHistory,
  onOpenBacklog,
}: ToolOverlayProps) {
  const board = useBoard();
  // A Project whose server announces executor state manages its launches (SA-091).
  const executorState = useExecutorStore().state;
  const managedProject = executorState !== null;
  const [, setTick] = useState(0);
  useEffect(() => {
    let rafId = 0;
    const tick = () => {
      setTick((n) => n + 1);
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, []);
  // Runs after each label's edge shift: agents sitting side by side get stacked
  // labels, and none hides under the company HUD.
  useLayoutEffect(() => {
    const labels = [
      ...(containerRef.current?.querySelectorAll<HTMLElement>('.character-hover-label') ?? []),
    ];
    const shifts = labels.map((label) => parseFloat(label.style.translate) || 0);
    labels.forEach((label, i) => (label.style.translate = shifts[i] ? `${shifts[i]}px 0` : ''));
    const offsets = stackOffsets(
      labels.map((label) => label.getBoundingClientRect()),
      TOOL_OVERLAY_STACK_GAP_PX,
      document.querySelector(COMPANY_HUD_SELECTOR)?.getBoundingClientRect(),
    );
    labels.forEach((label, i) => {
      if (offsets[i]) label.style.translate = `${shifts[i]}px ${offsets[i]}px`;
    });
  });

  const selectedId = officeState.selectedAgentId;

  const el = containerRef.current;
  if (!el) return null;
  const project = overlayProjection(
    officeState.getLayout(),
    el.getBoundingClientRect(),
    zoom,
    panRef.current,
    window.devicePixelRatio || 1,
  );

  const hoveredId = officeState.hoveredAgentId;

  // All character IDs
  const allIds = [...agents, ...subagentCharacters.map((s) => s.id)];

  return (
    <>
      {selectedId !== null &&
        officeState.characters.has(selectedId) &&
        (() => {
          const ch = officeState.characters.get(selectedId)!;
          const role = getAgentRole(selectedId);
          const sub = subagentCharacters.find((row) => row.id === selectedId);
          const tools = sub
            ? subagentTools[sub.parentAgentId]?.[sub.parentToolId]
            : agentTools[selectedId];
          const task = agentTask(
            selectedId,
            role,
            officeState.agentProjects.get(selectedId),
            board,
          );
          return (
            <CharacterDetailPanel
              key={selectedId}
              agentId={selectedId}
              name={characterDisplayName(ch, role?.label, getProviderLabel(selectedId), sub?.label)}
              role={role?.label}
              statusState={characterActivity(ch)}
              status={characterActivityLabel(ch, tools)}
              need={characterNeed(ch)}
              assignment={assignmentReason(role, managedProject)}
              tier={modelTierLabel(role)}
              context={
                ch.contextTokens > 0
                  ? { used: ch.contextTokens, limit: ch.maxContextTokens }
                  : undefined
              }
              workspaceName={ch.folderName}
              teamName={ch.teamName}
              detail={role?.characterDetail}
              detailAt={agentHistory.detailAt(selectedId)}
              executorState={executorState}
              executor={getProviderLabel(selectedId)}
              model={role?.model}
              task={{ ...task, state: officeState.workStates.get(selectedId) }}
              history={agentHistory.events(selectedId)}
              anchor={{ x: project.toScreenX(ch.x), y: project.toScreenY(ch.y) }}
              onClose={() => {
                officeState.selectedAgentId = null;
                officeState.cameraFollowId = null;
              }}
              onCloseAgent={!ch.isSubagent ? () => onCloseAgent(selectedId) : undefined}
              onOpenBacklog={() => {
                officeState.selectedAgentId = null;
                officeState.cameraFollowId = null;
                onOpenBacklog(task.key);
              }}
            />
          );
        })()}
      {officeState.team.entries().map(([role, ch]) => (
        <div
          key={role}
          className="agent-label team-label absolute -translate-x-1/2 -translate-y-full layer-hud"
          style={{
            left: project.toScreenX(ch.x),
            top: project.toScreenY(ch.y - TOOL_OVERLAY_VERTICAL_OFFSET),
            pointerEvents: 'none',
          }}
          data-testid="team-label"
          data-collapsed
        >
          <EdgeSafeLabel container={containerRef}>
            <span className="agent-name">{roleLabel(role)}</span>
          </EdgeSafeLabel>
        </div>
      ))}
      {allIds.map((id) => {
        const ch = officeState.characters.get(id);
        if (!ch) return null;
        const isSelected = selectedId === id;
        const isHovered = hoveredId === id;
        // Every Session shows a small state icon; sub-agents only when pointed at.
        if (ch.isSubagent && !isSelected && !isHovered) return null;
        const sittingOffset = ch.state === CharacterState.TYPE ? CHARACTER_SITTING_OFFSET_PX : 0;
        const screenX = project.toScreenX(ch.x);
        const screenY = project.toScreenY(ch.y + sittingOffset - TOOL_OVERLAY_VERTICAL_OFFSET);
        // The card owns selected details. Keep a marker for projection/automation only.
        const hideLabel = isSelected;
        const state = characterActivity(ch);
        const status = statusPresentation(state);
        const role = getAgentRole(id);
        const sub = subagentCharacters.find((row) => row.id === id);
        const tools = sub ? subagentTools[sub.parentAgentId]?.[sub.parentToolId] : agentTools[id];
        // The hover label says who and what they do; waiting minutes and how the Session was
        // opened live in the agent card.
        const activity =
          state === 'waiting' && !ch.waitingAwaitingInput
            ? CHARACTER_ACTIVITY_TEXT.waiting
            : characterActivityLabel(ch, tools);
        const name = characterDisplayName(ch, role?.label, getProviderLabel(id), sub?.label);
        // Labels open on hover so they never hide the agent; at rest only the state icon
        // (or the «!» of a pending need) shows. Collapsed text stays readable by assistive tech.
        const collapsed = !alwaysShowOverlay && !isHovered;
        return (
          <div
            key={id}
            className="agent-label absolute -translate-x-1/2 -translate-y-full layer-hud"
            style={{ left: screenX, top: screenY, pointerEvents: 'none' }}
            data-testid="agent-overlay"
            data-agent-id={id}
            data-activity={state}
            data-collapsed={collapsed || undefined}
          >
            {!hideLabel && (
              <>
                <EdgeSafeLabel container={containerRef}>
                  {state === 'needs_you' ? (
                    <span className="agent-needs-mark" aria-hidden="true">
                      !
                    </span>
                  ) : (
                    <span className="agent-state-icon" data-tone={status.tone} aria-hidden="true">
                      <svg
                        width={DOCK_ICON_SIZE_PX}
                        height={DOCK_ICON_SIZE_PX}
                        viewBox="0 0 16 16"
                        fill="currentColor"
                        shapeRendering="crispEdges"
                      >
                        <path d={STATUS_ICONS[status.icon]} />
                      </svg>
                    </span>
                  )}
                  <span className="agent-name" data-testid="agent-pill">
                    {name}
                  </span>
                  <span> · </span>
                  <span data-testid="agent-activity">{activity}</span>
                </EdgeSafeLabel>
                {!collapsed && !ch.isSubagent && ch.contextTokens > 0 && (
                  <ContextGauge used={ch.contextTokens} limit={ch.maxContextTokens} />
                )}
              </>
            )}
          </div>
        );
      })}
    </>
  );
}

/** Shifts a hover label sideways so an agent near the office edge keeps its whole name visible. */
function EdgeSafeLabel({
  container,
  children,
}: {
  container: React.RefObject<HTMLElement | null>;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  // Runs after every render: the overlay re-renders as agents move, and the shift must follow.
  useLayoutEffect(() => {
    const label = ref.current;
    const bounds = container.current?.getBoundingClientRect();
    if (!label || !bounds) return;
    label.style.translate = '';
    const rect = label.getBoundingClientRect();
    const shift = edgeShift(
      rect.left,
      rect.right,
      bounds.left + TOOL_OVERLAY_EDGE_MARGIN_PX,
      bounds.right - TOOL_OVERLAY_EDGE_MARGIN_PX,
    );
    if (shift) label.style.translate = `${shift}px 0`;
  });
  return (
    <div ref={ref} className="pixel-panel character-hover-label">
      {children}
    </div>
  );
}
