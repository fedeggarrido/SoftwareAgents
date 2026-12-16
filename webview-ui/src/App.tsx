import { createElement, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';

import type { WorkflowStageId } from '../../core/src/messages.js';
import { toMajorMinor } from './changelogData.js';
import { AgentList } from './components/AgentList.js';
import { AuditPanel } from './components/AuditPanel.js';
import { BacklogPanel } from './components/BacklogPanel.js';
import { BottomToolbar } from './components/BottomToolbar.js';
import { ChangelogModal } from './components/ChangelogModal.js';
import { CompanyHud, type CompanyHudHandle } from './components/CompanyHud.js';
import { ConnectionIndicator } from './components/ConnectionIndicator.js';
import { DebugView } from './components/DebugView.js';
import { DecisionsPanel } from './components/DecisionsPanel.js';
import { EditActionBar } from './components/EditActionBar.js';
import { FeaturesPanel } from './components/FeaturesPanel.js';
import { InboxPanel } from './components/InboxPanel.js';
import { IntroBubble } from './components/IntroBubble.js';
import { MeetingPanel } from './components/MeetingPanel.js';
import { MigrationNotice } from './components/MigrationNotice.js';
import { NewIdeaDialog } from './components/NewIdeaDialog.js';
import { NewProjectDialog } from './components/NewProjectDialog.js';
import { OfficeEmptyState } from './components/OfficeEmptyState.js';
import { OfficeNotices } from './components/OfficeNotices.js';
import { PanelWindow } from './components/PanelWindow.js';
import { ProjectGuide } from './components/ProjectGuide.js';
import { ProjectSummaryPanel } from './components/ProjectSummaryPanel.js';
import { SettingsModal } from './components/SettingsModal.js';
import { Tooltip } from './components/Tooltip.js';
import { Modal } from './components/ui/Modal.js';
import { VersionIndicator } from './components/VersionIndicator.js';
import { ZoomControls } from './components/ZoomControls.js';
import { INBOX_TITLE_BASE } from './constants.js';
import { canShowTour } from './hooks/tourVisibility.js';
import { useOpenLayerCount } from './hooks/useDismissibleLayer.js';
import { useEditorActions } from './hooks/useEditorActions.js';
import { useEditorKeyboard } from './hooks/useEditorKeyboard.js';
import { useExtensionMessages } from './hooks/useExtensionMessages.js';
import { useIntroTour } from './hooks/useIntroTour.js';
import { layoutSync, useLayoutSync } from './hooks/useLayoutSync.js';
import { useOwnerInbox } from './hooks/useOwnerInbox.js';
import { usePanelWindow } from './hooks/usePanelWindow.js';
import { useProjectGuide } from './hooks/useProjectGuide.js';
import { useTaskTitles } from './hooks/useTaskTitles.js';
import { useTeamRoster } from './hooks/useTeamRoster.js';
import { es } from './i18n/es.js';
import { OfficeCanvas } from './office/components/OfficeCanvas.js';
import { ToolOverlay } from './office/components/ToolOverlay.js';
import { EditorState } from './office/editor/editorState.js';
import { EditorToolbar } from './office/editor/EditorToolbar.js';
import { OfficeState } from './office/engine/officeState.js';
import { exportLayoutToFile } from './office/layout/exportLayout.js';
import { isRotatable } from './office/layout/furnitureCatalog.js';
import { migrateLayoutColors } from './office/layout/layoutSerializer.js';
import type { InboxAction } from './office/ownerInbox.js';
import { inboxTitle } from './office/ownerInbox.js';
import { OfficeRecoveryContext } from './office/recoveryActions.js';
import { getPetCount } from './office/sprites/petSpriteData.js';
import { EditTool, type OfficeLayout } from './office/types.js';
import { isBrowserRuntime, isE2E } from './runtime.js';
import { installTestHooks } from './testHooks.js';
import { transport } from './transport/index.js';

// Game state lives outside React — updated imperatively by message handlers
const officeStateRef = { current: null as OfficeState | null };
const editorState = new EditorState();

// Test-only observability hooks (message/sound logs, addAgent wrapper, selectAgent).
// Installed only under the e2e harness so they never patch prototypes or grow
// unbounded logs in a real user's session.
if (isE2E) installTestHooks(officeStateRef);

function getOfficeState(): OfficeState {
  if (!officeStateRef.current) {
    officeStateRef.current = new OfficeState();
  }
  return officeStateRef.current;
}

function App() {
  const [isNewProjectOpen, setIsNewProjectOpen] = useState(false);
  const [isNewIdeaOpen, setIsNewIdeaOpen] = useState(false);
  const handleNewIdea = () => setIsNewIdeaOpen(true);
  // Browser runtime (dev or static dist): dispatch mock messages after the
  // useExtensionMessages listener has been registered.
  useEffect(() => {
    // browserMock is for Vite dev mode only (UI prototyping without a server).
    // In standalone server mode, the server sends all state over WebSocket.
    // In VS Code mode, the extension sends all state via postMessage.
    if (isBrowserRuntime && import.meta.env.DEV) {
      void import('./browserMock.js').then(({ dispatchMockMessages }) => dispatchMockMessages());
    }
  }, []);

  const editor = useEditorActions(getOfficeState, editorState);

  const isEditDirty = useCallback(
    () => editor.isEditMode && editor.isDirty,
    [editor.isEditMode, editor.isDirty],
  );

  const {
    agentHistory,
    agents,
    selectedAgent,
    agentTools,
    agentStatuses,
    subagentTools,
    subagentCharacters,
    layoutReady,
    layoutWasReset,
    loadedAssets,
    workspaceFolders,
    agentFolderNames,
    externalAssetDirectories,
    lastSeenVersion,
    extensionVersion,
    watchAllSessions,
    setWatchAllSessions,
    alwaysShowLabels,
    ghostHeadlessAgents,
    setGhostHeadlessAgents,
    hooksEnabled,
    hooksInstalled,
    hooksInfoShown,
    hooksStatusSeq,
    consentRequest,
    dismissConsentRequest,
    areaMappings,
    setAreaMappings,
    showAreas,
    setShowAreas,
  } = useExtensionMessages(getOfficeState, editor.setLastSavedLayout, isEditDirty);
  useLayoutSync(getOfficeState, {
    isDirty: isEditDirty,
    setLastSavedLayout: editor.setLastSavedLayout,
    markClean: editor.markClean,
    cancelPendingSave: editor.cancelPendingSave,
  });

  // Show migration notice once layout reset is detected
  const [migrationNoticeDismissed, setMigrationNoticeDismissed] = useState(false);
  const showMigrationNotice = layoutWasReset && !migrationNoticeDismissed;

  const [isChangelogOpen, setIsChangelogOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const panel = usePanelWindow(layoutReady);
  const [isHudOpen, setIsHudOpen] = useState(false);
  const [isDockMenuOpen, setIsDockMenuOpen] = useState(false);
  const [focusedTask, setFocusedTask] = useState<string | null>(null);
  const inbox = useOwnerInbox(getOfficeState());
  const focusAgent = (id: number) => {
    const os = getOfficeState();
    os.selectedAgentId = id;
    os.cameraFollowId = id;
  };
  const hud = useRef<CompanyHudHandle>(null);
  const actOnInbox = (action: InboxAction) => {
    switch (action.kind) {
      case 'decision':
        return panel.select('decisions');
      case 'meeting':
        return panel.select('meeting');
      case 'task':
        setFocusedTask(action.taskKey);
        return panel.select('backlog');
      case 'agent':
        focusAgent(action.agentId);
        if (panel.mobile) panel.close();
        return;
      case 'executors':
        // Closing gives the focus back to the dock in a microtask: move it right after that one.
        if (panel.mobile) flushSync(panel.close);
        queueMicrotask(() => hud.current?.openExecutors());
        return;
    }
  };
  useEffect(() => {
    document.title = inboxTitle(INBOX_TITLE_BASE, inbox.length);
  }, [inbox.length]);
  const [workflowStage, setWorkflowStage] = useState<WorkflowStageId | null>(null);
  const [isHooksInfoOpen, setIsHooksInfoOpen] = useState(false);
  const [hooksTooltipDismissed, setHooksTooltipDismissed] = useState(false);
  const [isDebugMode, setIsDebugMode] = useState(false);
  const [alwaysShowOverlay, setAlwaysShowOverlay] = useState(false);

  const currentMajorMinor = toMajorMinor(extensionVersion);

  const handleWhatsNewDismiss = useCallback(() => {
    transport.send({ type: 'setLastSeenVersion', version: currentMajorMinor });
  }, [currentMajorMinor]);

  const handleOpenChangelog = useCallback(() => {
    setIsChangelogOpen(true);
    transport.send({ type: 'setLastSeenVersion', version: currentMajorMinor });
  }, [currentMajorMinor]);

  // Sync alwaysShowOverlay from persisted settings
  useEffect(() => {
    setAlwaysShowOverlay(alwaysShowLabels);
  }, [alwaysShowLabels]);

  const handleToggleDebugMode = useCallback(() => setIsDebugMode((prev) => !prev), []);
  const handleToggleAlwaysShowOverlay = useCallback(() => {
    setAlwaysShowOverlay((prev) => {
      const newVal = !prev;
      transport.send({ type: 'setAlwaysShowLabels', enabled: newVal });
      return newVal;
    });
  }, []);

  // Toggle "Display headless as ghosts". setGhostHeadlessAgents also updates the
  // renderer's module copy, so the office redraws on the next frame.
  const handleToggleGhostHeadlessAgents = useCallback(() => {
    const next = !ghostHeadlessAgents;
    setGhostHeadlessAgents(next);
    transport.send({ type: 'setGhostHeadlessAgents', enabled: next });
  }, [ghostHeadlessAgents, setGhostHeadlessAgents]);

  const handleSelectAgent = useCallback((id: number) => {
    transport.send({ type: 'focusAgent', id });
  }, []);

  // The Intro's wire-facing state machine — which asks survive being mooted,
  // when a hooksStatus is this tour's install verdict — lives in useIntroTour
  // (pure reducer in introTourState.ts); the App only wires it to the bubble.
  const {
    intro,
    installFailed,
    installPending,
    onChoice: handleConsentChoice,
    onClose: handleIntroClose,
  } = useIntroTour({ consentRequest, hooksInstalled, hooksStatusSeq, dismissConsentRequest });

  const guide = useProjectGuide(extensionVersion, lastSeenVersion, hooksInfoShown);
  const openLayerCount = useOpenLayerCount();
  const introAllowed = canShowTour({
    layers: openLayerCount > 0,
    menu: isDockMenuOpen,
    hud: isHudOpen,
    settings: isSettingsOpen,
    idea: isNewIdeaOpen,
    project: isNewProjectOpen,
    panel: panel.isOpen,
    changelog: isChangelogOpen,
    hooks: isHooksInfoOpen,
    migration: showMigrationNotice,
    editor: editor.isEditMode,
    debug: isDebugMode,
  });

  // The Settings surface renders one provider today; its checkbox binds to
  // the Claude row of the per-provider install-state map.
  const claudeHooksInstalled = hooksInstalled['claude'] === true;

  // Mutate folder→Area mappings locally + send to server. Updates OfficeState in
  // the same tick so a follow-up agentCreated picks up the new mapping.
  const handleAreaMappingChange = useCallback(
    (folderName: string, areaLabel: string, action: 'add' | 'remove') => {
      const current = areaMappings[folderName] ?? [];
      let nextLabels: string[];
      if (action === 'add') {
        if (current.includes(areaLabel)) return;
        nextLabels = [...current, areaLabel];
      } else {
        nextLabels = current.filter((l) => l !== areaLabel);
      }
      const next = { ...areaMappings };
      if (nextLabels.length === 0) {
        delete next[folderName];
      } else {
        next[folderName] = nextLabels;
      }
      setAreaMappings(next);
      getOfficeState().setAreaMappings(next);
      transport.send({ type: 'saveAreaMappings', mappings: next });
    },
    [areaMappings, setAreaMappings],
  );

  // Toggle global Show Areas — persisted via setShowAreas message; runs server-
  // side through configPersistence.
  const onToggleShowAreas = useCallback(() => {
    const next = !showAreas;
    setShowAreas(next);
    transport.send({ type: 'setShowAreas', enabled: next });
  }, [showAreas, setShowAreas]);

  // When AREA_PAINT is active in the editor, force the overlay on even if the
  // user has toggled Show Areas off globally — they need to see what they're
  // editing. The selected area's overlay is alpha-bumped via activeAreaLabel.
  const isEditingAreas = editor.isEditMode && editorState.activeTool === EditTool.AREA_PAINT;
  const meetingAttendee = getOfficeState()
    .getCharacters()
    .find((character) => character.isInMeeting);
  const effectiveShowAreas = isEditingAreas || showAreas;
  const activeAreaLabel = isEditingAreas ? editor.selectedAreaLabel : null;

  // e2e: register the component-scoped editor-action drivers + the effective
  // show-areas gate on the test-hooks namespace (module-load installTestHooks
  // can't reach these React callbacks). Bypasses only canvas pixel→tile
  // geometry — the handlers still own undo/dirty/rebuild. Guarded on isE2E.
  useEffect(() => {
    if (!isE2E || typeof window === 'undefined') return;
    const hooks = (window.__pixelAgentsTestHooks ??= {});
    hooks.editorTileAction = (col, row) => editor.handleEditorTileAction(col, row);
    hooks.editorEraseAction = (col, row) => editor.handleEditorEraseAction(col, row);
    hooks.getShowAreas = () => effectiveShowAreas;
  }, [editor.handleEditorTileAction, editor.handleEditorEraseAction, effectiveShowAreas]);

  const containerRef = useRef<HTMLElement>(null);

  const [editorTickForKeyboard, setEditorTickForKeyboard] = useState(0);
  useEditorKeyboard(
    editor.isEditMode,
    editorState,
    editor.handleDeleteSelected,
    editor.handleRotateSelected,
    editor.handleToggleState,
    editor.handleUndo,
    editor.handleRedo,
    useCallback(() => setEditorTickForKeyboard((n) => n + 1), []),
    editor.handleToggleEditMode,
  );

  const handleCloseAgent = useCallback((id: number) => {
    transport.send({ type: 'closeAgent', id });
  }, []);

  useTeamRoster(getOfficeState());
  useTaskTitles();
  const [teamRequests, setTeamRequests] = useState(0);
  const openTeam = () => {
    setTeamRequests((count) => count + 1);
    setWorkflowStage(null);
    setFocusedTask(null);
    panel.select('backlog');
  };

  const handleClick = useCallback((agentId: number) => {
    // If clicked agent is a sub-agent, focus the parent's terminal instead
    const os = getOfficeState();
    const meta = os.subagentMeta.get(agentId);
    const focusId = meta ? meta.parentAgentId : agentId;
    transport.send({ type: 'focusAgent', id: focusId });
  }, []);

  const officeState = getOfficeState();

  // Merged set of folders the Areas dropdown can map: real workspace folders plus
  // every distinct folder an agent has run in this session (deduped by name; name
  // is the areaMappings key / seat-bias identity, path is only the React list key).
  const areaFolders = useMemo(() => {
    const byName = new Map<string, { name: string; path: string }>();
    for (const f of workspaceFolders) byName.set(f.name, f);
    for (const name of agentFolderNames) {
      if (!byName.has(name)) byName.set(name, { name, path: name });
    }
    return [...byName.values()];
  }, [workspaceFolders, agentFolderNames]);

  // Areas authoring is available when the layout already defines areas, or when
  // there is at least one mappable folder. Decouples the Areas UI from VS Code
  // multi-root workspaces (fixes single-root VS Code AND standalone, where
  // workspaceFolders is always empty).
  const areasAvailable = (officeState.getLayout().areas?.length ?? 0) > 0 || areaFolders.length > 0;

  const handleExportLayout = useCallback(() => {
    exportLayoutToFile(getOfficeState().getLayout());
  }, []);

  const handleImportLayout = useCallback(
    (file: File) => {
      // Browser-native import (standalone): read + validate + apply directly,
      // bypassing the layoutLoaded message whose dirty guard would skip it.
      if (isEditDirty() && !window.confirm(es.office.replaceDesign)) {
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const imported = JSON.parse(String(reader.result)) as Record<string, unknown>;
          // Match the VS Code guard, plus the furniture-array check VS Code omits
          // (migrate + rebuild iterate furniture and would throw on a non-array).
          if (
            imported.version !== 1 ||
            !Array.isArray(imported.tiles) ||
            !Array.isArray(imported.furniture)
          ) {
            window.alert(es.office.invalidDesign);
            return;
          }
          const migrated = migrateLayoutColors(imported as unknown as OfficeLayout);
          getOfficeState().rebuildFromLayout(migrated);
          editor.setLastSavedLayout(migrated);
          layoutSync.save(migrated);
          editor.markClean();
        } catch {
          window.alert(es.office.unreadableDesign);
        }
      };
      reader.readAsText(file);
    },
    [isEditDirty, editor],
  );

  // Force dependency on editorTickForKeyboard to propagate keyboard-triggered re-renders
  void editorTickForKeyboard;

  // Show "Press R to rotate" hint when a rotatable item is selected or being placed
  const showRotateHint =
    editor.isEditMode &&
    (() => {
      if (editorState.selectedFurnitureUid) {
        const item = officeState
          .getLayout()
          .furniture.find((f) => f.uid === editorState.selectedFurnitureUid);
        if (item && isRotatable(item.type)) return true;
      }
      if (
        editorState.activeTool === EditTool.FURNITURE_PLACE &&
        isRotatable(editorState.selectedFurnitureType)
      ) {
        return true;
      }
      return false;
    })();

  if (!layoutReady) {
    return (
      <div className="office-shell w-full h-full">
        <ConnectionIndicator />
        <p className="m-auto">Cargando oficina…</p>
      </div>
    );
  }

  return createElement(
    OfficeRecoveryContext,
    {
      value: {
        openSettings: () => setIsSettingsOpen(true),
        prepareProject: () => setIsNewIdeaOpen(true),
      },
    },
    <div className="office-shell w-full h-full">
      <ConnectionIndicator />
      <main ref={containerRef} className="office-viewport relative overflow-hidden">
        <h1 className="sr-only">{es.agentList.heading}</h1>
        <AgentList officeState={officeState} agentTools={agentTools} />
        <OfficeCanvas
          officeState={officeState}
          onClick={handleClick}
          onTeamClick={openTeam}
          isEditMode={editor.isEditMode}
          editorState={editorState}
          onEditorTileAction={editor.handleEditorTileAction}
          onEditorEraseAction={editor.handleEditorEraseAction}
          onEditorSelectionChange={editor.handleEditorSelectionChange}
          onDeleteSelected={editor.handleDeleteSelected}
          onRotateSelected={editor.handleRotateSelected}
          onDragMove={editor.handleDragMove}
          editorTick={editor.editorTick}
          zoom={editor.zoom}
          onZoomChange={editor.handleZoomChange}
          panRef={editor.panRef}
          showAreas={effectiveShowAreas}
          activeAreaLabel={activeAreaLabel}
        />

        {!isDebugMode ? (
          <>
            <ZoomControls zoom={editor.zoom} onZoomChange={editor.handleZoomChange} />

            {/* Vignette overlay */}
            <div
              className="absolute inset-0 pointer-events-none"
              style={{ background: 'var(--vignette)' }}
            />

            {showRotateHint && (
              <div
                className="absolute left-1/2 -translate-x-1/2 layer-hud bg-accent-bright text-white text-sm py-3 px-8 rounded-none border-2 border-accent shadow-pixel pointer-events-none whitespace-nowrap"
                style={{ top: 8 }}
              >
                Girar (R)
              </div>
            )}

            {editor.isEditMode &&
              (() => {
                const selUid = editorState.selectedFurnitureUid;
                const selColor = selUid
                  ? (officeState.getLayout().furniture.find((f) => f.uid === selUid)?.color ?? null)
                  : null;
                return (
                  <EditorToolbar
                    activeTool={editorState.activeTool}
                    selectedTileType={editorState.selectedTileType}
                    selectedFurnitureType={editorState.selectedFurnitureType}
                    selectedFurnitureUid={selUid}
                    selectedFurnitureColor={selColor}
                    floorColor={editorState.floorColor}
                    wallColor={editorState.wallColor}
                    selectedWallSet={editorState.selectedWallSet}
                    onToolChange={editor.handleToolChange}
                    onTileTypeChange={editor.handleTileTypeChange}
                    onFloorColorChange={editor.handleFloorColorChange}
                    onWallColorChange={editor.handleWallColorChange}
                    onWallSetChange={editor.handleWallSetChange}
                    onSelectedFurnitureColorChange={editor.handleSelectedFurnitureColorChange}
                    pickedFurnitureColor={editorState.pickedFurnitureColor}
                    onPickedFurnitureColorChange={editor.handlePickedFurnitureColorChange}
                    onFurnitureTypeChange={editor.handleFurnitureTypeChange}
                    loadedAssets={loadedAssets}
                    activePetTypes={officeState.getActivePetTypes()}
                    petCount={getPetCount()}
                    onPetToggle={editor.handlePetToggle}
                    carpetVariant={editor.carpetVariant}
                    carpetColor={editor.carpetColor}
                    carpetAccentColor={editor.carpetAccentColor}
                    onCarpetVariantChange={editor.handleCarpetVariantChange}
                    onCarpetColorChange={editor.handleCarpetColorChange}
                    onCarpetAccentColorChange={editor.handleCarpetAccentColorChange}
                    areas={officeState.getLayout().areas ?? []}
                    selectedAreaLabel={editor.selectedAreaLabel}
                    workspaceFolders={areaFolders}
                    areasAvailable={areasAvailable}
                    areaMappings={areaMappings}
                    onSelectArea={editor.handleSelectArea}
                    onAddArea={editor.handleAddArea}
                    onRemoveArea={editor.handleRemoveArea}
                    onRenameArea={editor.handleRenameArea}
                    onAreaColorChange={editor.handleAreaColorChange}
                    onAreaMappingChange={handleAreaMappingChange}
                  />
                );
              })()}

            <ToolOverlay
              officeState={officeState}
              agents={agents}
              agentTools={agentTools}
              subagentTools={subagentTools}
              subagentCharacters={subagentCharacters}
              containerRef={containerRef}
              zoom={editor.zoom}
              panRef={editor.panRef}
              onCloseAgent={handleCloseAgent}
              alwaysShowOverlay={alwaysShowOverlay}
              agentHistory={agentHistory}
              onOpenBacklog={(taskKey) => {
                setWorkflowStage(null);
                setFocusedTask(taskKey ?? null);
                panel.select('backlog');
              }}
            />
          </>
        ) : (
          <DebugView
            agents={agents}
            selectedAgent={selectedAgent}
            agentTools={agentTools}
            agentStatuses={agentStatuses}
            subagentTools={subagentTools}
            officeState={officeState}
            onSelectAgent={handleSelectAgent}
          />
        )}

        {/* Hooks first-run tooltip. Gated on hooksInstalled (the hooksStatus
          message), NOT the hooksEnabled preference: hooksEnabled defaults true
          while first-run consent is still pending, and announcing "Instant
          Detection Active" before anything is installed would be a lie. */}

        {/* Hooks info modal */}
        <Modal
          isOpen={isHooksInfoOpen}
          onClose={() => setIsHooksInfoOpen(false)}
          title="Detección instantánea activada"
        >
          <div className="text-base text-text px-10" style={{ lineHeight: 1.4 }}>
            <p className="mb-8">Tu oficina muestra la actividad en cuanto ocurre:</p>
            <ul className="mb-8 pl-18 list-disc m-0">
              <li className="text-sm mb-2">Las solicitudes de aprobación aparecen al instante</li>
              <li className="text-sm mb-2">La oficina detecta cuándo termina cada turno</li>
              <li className="text-sm mb-2">Los avisos sonoros se reproducen en el momento</li>
            </ul>
            <p className="mb-12 text-text-muted">
              Claude Code envía avisos a la oficina cuando hay actividad en tus sesiones.
            </p>
            <div className="text-center">
              <button
                onClick={() => setIsHooksInfoOpen(false)}
                className="py-4 px-20 text-lg bg-accent text-white border-2 border-accent rounded-none cursor-pointer shadow-pixel"
              >
                Entendido
              </button>
            </div>
            <p className="mt-8 text-xs text-text-muted text-center">
              Para desactivarlo, abre Ajustes {'>'} Detección instantánea
            </p>
          </div>
        </Modal>

        <div className="office-panels">
          <div className="office-panel-hud">
            <CompanyHud
              ref={hud}
              onOpenChange={setIsHudOpen}
              agents={agents}
              officeState={officeState}
              onOpenDecisions={() => panel.select('decisions')}
              onOpenMeeting={() => panel.select('meeting')}
              meetingUnread={panel.meetingUnread}
            />
            <OfficeNotices>
              {hooksEnabled &&
                claudeHooksInstalled &&
                !hooksInfoShown &&
                !guide.open &&
                !hooksTooltipDismissed && (
                  <Tooltip
                    title="Detección instantánea activa"
                    position="stack"
                    onDismiss={() => {
                      setHooksTooltipDismissed(true);
                      transport.send({ type: 'setHooksInfoShown' });
                    }}
                  >
                    <span className="text-sm text-text leading-none">
                      La actividad de tus agentes se actualiza al instante.{' '}
                      <button
                        type="button"
                        className="text-accent-bright cursor-pointer underline"
                        onClick={() => {
                          setIsHooksInfoOpen(true);
                          setHooksTooltipDismissed(true);
                          transport.send({ type: 'setHooksInfoShown' });
                        }}
                      >
                        Ver más
                      </button>
                    </span>
                  </Tooltip>
                )}
            </OfficeNotices>
          </div>
          <OfficeEmptyState
            agents={agents}
            onNewIdea={handleNewIdea}
            hidden={editor.isEditMode || isDebugMode || guide.open}
          />
        </div>
        <BottomToolbar
          onMenuOpenChange={setIsDockMenuOpen}
          isEditMode={editor.isEditMode}
          editActions={
            editor.isEditMode ? <EditActionBar editor={editor} editorState={editorState} /> : null
          }
          onOpenClaude={editor.handleOpenClaude}
          onToggleEditMode={editor.handleToggleEditMode}
          isSettingsOpen={isSettingsOpen}
          onToggleSettings={() => setIsSettingsOpen((v) => !v)}
          onOpenHelp={() => {
            panel.close();
            setIsSettingsOpen(false);
            guide.reopen();
          }}
          activePanel={panel.isOpen ? panel.tab : null}
          inboxCount={inbox.length}
          onTogglePanel={panel.toggle}
          onNewIdea={handleNewIdea}
          workspaceFolders={workspaceFolders}
        />

        <PanelWindow
          isOpen={panel.isOpen}
          tab={panel.tab}
          rect={panel.rect}
          mobile={panel.mobile}
          onRectChange={panel.setRect}
          onReset={panel.reset}
          onClose={panel.close}
        >
          <AuditPanel hosted isOpen={panel.isOpen && panel.tab === 'audit'} onClose={panel.close} />
          <ProjectSummaryPanel
            hosted
            isOpen={panel.isOpen && panel.tab === 'summary'}
            onClose={panel.close}
            onNavigate={(tab) => {
              setWorkflowStage(null);
              setFocusedTask(null);
              panel.select(tab);
            }}
            onWorkflowStage={(stage) => {
              setWorkflowStage(stage);
              setFocusedTask(null);
              panel.select('backlog');
            }}
          />
          <FeaturesPanel
            hosted
            isOpen={panel.isOpen && panel.tab === 'features'}
            onClose={panel.close}
            checkoutName={workspaceFolders.length === 1 ? workspaceFolders[0].name : undefined}
          />

          <BacklogPanel
            hosted
            teamRequests={teamRequests}
            agentTools={agentTools}
            isOpen={panel.isOpen && panel.tab === 'backlog'}
            onClose={panel.close}
            officeState={officeState}
            focusedTask={focusedTask}
            workflowStage={workflowStage}
            onClearWorkflowStage={() => setWorkflowStage(null)}
            onFocusAgent={focusAgent}
          />
          {panel.isOpen && panel.tab === 'inbox' && (
            <InboxPanel
              entries={inbox}
              onAct={actOnInbox}
              onOpenDecisions={() => panel.select('decisions')}
            />
          )}
          <DecisionsPanel
            hosted
            isOpen={panel.isOpen && panel.tab === 'decisions'}
            onClose={panel.close}
          />
          {panel.isOpen && panel.tab === 'meeting' && (
            <MeetingPanel
              onOpenDecisions={() => panel.select('decisions')}
              onShowRoom={
                meetingAttendee
                  ? () => {
                      getOfficeState().cameraFollowId = meetingAttendee.id;
                      if (panel.mobile) panel.close();
                    }
                  : undefined
              }
            />
          )}
        </PanelWindow>
        {isNewIdeaOpen && (
          <NewIdeaDialog
            checkoutName={workspaceFolders.length === 1 ? workspaceFolders[0].name : undefined}
            onClose={() => {
              setIsNewIdeaOpen(false);
              panel.select('features');
            }}
          />
        )}

        <VersionIndicator
          currentVersion={extensionVersion}
          lastSeenVersion={lastSeenVersion}
          onDismiss={handleWhatsNewDismiss}
          onOpenChangelog={handleOpenChangelog}
        />

        <ChangelogModal isOpen={isChangelogOpen} onClose={() => setIsChangelogOpen(false)} />

        {isNewProjectOpen && <NewProjectDialog onClose={() => setIsNewProjectOpen(false)} />}
        <SettingsModal
          onNewProject={() => {
            setIsSettingsOpen(false);
            setIsNewProjectOpen(true);
          }}
          isOpen={isSettingsOpen}
          onClose={() => setIsSettingsOpen(false)}
          isDebugMode={isDebugMode}
          onToggleDebugMode={handleToggleDebugMode}
          alwaysShowOverlay={alwaysShowOverlay}
          onToggleAlwaysShowOverlay={handleToggleAlwaysShowOverlay}
          ghostHeadlessAgents={ghostHeadlessAgents}
          onToggleGhostHeadlessAgents={handleToggleGhostHeadlessAgents}
          externalAssetDirectories={externalAssetDirectories}
          watchAllSessions={watchAllSessions}
          onToggleWatchAllSessions={() => {
            const newVal = !watchAllSessions;
            setWatchAllSessions(newVal);
            transport.send({ type: 'setWatchAllSessions', enabled: newVal });
          }}
          hooksInstalled={claudeHooksInstalled}
          onToggleHooksEnabled={() => {
            // Toggle the DISPLAYED state (actual install), not the preference: when the two disagree — preference on,
            // nothing installed while consent is pending — toggling the preference would turn hooks OFF for a user
            // asking for ON. No optimistic local update either; both backends answer with the truthful hooksStatus this
            // checkbox renders, so it lands correct instead of flickering when an install fails. The providerId is
            // ECHOED from that row (never originated here), so nothing sends until the row has arrived.
            const [rowProviderId] =
              Object.entries(hooksInstalled).find(([id]) => id === 'claude') ?? [];
            if (rowProviderId !== undefined) {
              transport.send({
                type: 'setHooksEnabled',
                providerId: rowProviderId,
                enabled: !claudeHooksInstalled,
              });
            }
          }}
          showAreas={showAreas}
          onToggleShowAreas={onToggleShowAreas}
          showAreasAvailable={areasAvailable}
          onExportLayout={handleExportLayout}
          onImportLayout={handleImportLayout}
          onOpenNews={() => {
            setIsSettingsOpen(false);
            handleOpenChangelog();
          }}
        />

        {showMigrationNotice && (
          <MigrationNotice onDismiss={() => setMigrationNoticeDismissed(true)} />
        )}

        {intro && !guide.open && (
          <IntroBubble
            officeState={officeState}
            headline={intro.headline}
            disclosure={intro.disclosure}
            containerRef={containerRef}
            zoom={editor.zoom}
            panRef={editor.panRef}
            installFailed={installFailed}
            installPending={installPending}
            onChoice={handleConsentChoice}
            onClose={handleIntroClose}
            paused={!introAllowed}
          />
        )}
        {guide.open && (
          <ProjectGuide visible={introAllowed} onClose={guide.onClose} onNewIdea={handleNewIdea} />
        )}
      </main>
    </div>,
  );
}

export default App;
