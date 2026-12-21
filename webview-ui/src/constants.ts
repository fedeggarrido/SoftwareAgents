import { es } from './i18n/es.js';
/** One stacking scale for the office, including portalled UI. */
export const UI_LAYERS = {
  office: 0,
  hud: 10,
  /** The dock and its menus stay over HUD content, whatever the DOM order. */
  dock: 11,
  panel: 20,
  agentCard: 21,
  notices: 30,
  connection: 31,
  modal: 40,
  modalContent: 41,
  /** A refused action is usually a dialog's: it must read over it. */
  alert: 42,
} as const;

import type { ColorValue } from './components/ui/types.js';

export const WORK_STATE = {
  CODING: 'CODING',
  REVIEWING: 'REVIEWING',
  TESTING: 'TESTING',
  PLANNING: 'PLANNING',
  WAITING_DEPENDENCY: 'WAITING_DEPENDENCY',
  WAITING_QUOTA: 'WAITING_QUOTA',
  BLOCKED: 'BLOCKED',
  WAITING_HUMAN: 'WAITING_HUMAN',
  FAILED: 'FAILED',
  AVAILABLE: 'AVAILABLE',
} as const;
export const WORK_TASK_DETAIL_PREFIX = 'tarea ';
export const WORK_PLANNING_TYPES: readonly string[] = ['architecture', 'design', 'spec', 'spike'];
export const WORK_PLANNING_ROLES: readonly string[] = [
  'market-analyst',
  'architect',
  'requirements-analyst',
  'planner',
];
export const WORK_REVIEW_TYPES: readonly string[] = ['review'];
export const WORK_TEST_TYPES: readonly string[] = ['qa'];
export const WORK_STATE_TEXT = {
  CODING: 'Programando',
  REVIEWING: 'Revisando',
  TESTING: 'Probando',
  PLANNING: 'Planificando',
  WAITING_DEPENDENCY: 'Espera dependencia',
  WAITING_QUOTA: 'Espera cuota',
  BLOCKED: 'Bloqueado',
  WAITING_HUMAN: 'Espera humana',
  FAILED: 'Fallido',
  AVAILABLE: 'Disponible',
} as const;
export const WORK_ICON_PATTERNS = {
  CODING: ['01010', '10001', '01010'],
  REVIEWING: ['01110', '01010', '00101'],
  TESTING: ['00001', '01010', '00100'],
  PLANNING: ['11111', '10101', '11111'],
  WAITING_DEPENDENCY: ['11011', '01110', '11011'],
  WAITING_QUOTA: ['11111', '01110', '11111'],
  BLOCKED: ['11111', '10001', '11111'],
  WAITING_HUMAN: ['01110', '00100', '10101'],
  FAILED: ['10001', '01010', '10001'],
  AVAILABLE: ['00100', '01110', '00100'],
} as const;
export const WORK_ICON_X = 3;
export const WORK_ICON_Y = 4;
export const WORK_ICON_SIZE = 26;

// ── Grid & Layout ────────────────────────────────────────────
export const TILE_SIZE = 16;
export const DEFAULT_COLS = 20;
export const DEFAULT_ROWS = 11;
export const MAX_COLS = 64;
export const MAX_ROWS = 64;

// ── Character Animation ─────────────────────────────────────
export const WALK_SPEED_PX_PER_SEC = 48;
export const WALK_FRAME_DURATION_SEC = 0.15;
export const TYPE_FRAME_DURATION_SEC = 0.3;
export const WANDER_PAUSE_MIN_SEC = 2.0;
export const WANDER_PAUSE_MAX_SEC = 20.0;

// ── Matrix Effect ────────────────────────────────────────────
export const MATRIX_EFFECT_DURATION_SEC = 0.3;
export const MATRIX_TRAIL_LENGTH = 6;
export const MATRIX_SPRITE_COLS = 16;
export const MATRIX_SPRITE_ROWS = 24;
export const MATRIX_FLICKER_FPS = 30;
export const MATRIX_FLICKER_VISIBILITY_THRESHOLD = 180;
export const MATRIX_COLUMN_STAGGER_RANGE = 0.3;
export const MATRIX_HEAD_COLOR = '#ccffcc';
export const matrixGreenBright = (a: number): string => `rgba(0, 255, 65, ${a})`;
export const matrixGreenMid = (a: number): string => `rgba(0, 170, 40, ${a})`;
export const matrixGreenDim = (a: number): string => `rgba(0, 85, 20, ${a})`;
export const MATRIX_TRAIL_OVERLAY_ALPHA = 0.6;
export const MATRIX_TRAIL_EMPTY_ALPHA = 0.5;
export const MATRIX_TRAIL_MID_THRESHOLD = 0.33;
export const MATRIX_TRAIL_DIM_THRESHOLD = 0.66;

// ── Rendering ────────────────────────────────────────────────
export const CHARACTER_SITTING_OFFSET_PX = 6;
export const CHARACTER_Z_SORT_OFFSET = 0.5;
export const OUTLINE_Z_SORT_OFFSET = 0.001;
export const SELECTED_OUTLINE_ALPHA = 1.0;
export const HOVERED_OUTLINE_ALPHA = 0.5;
/** Headless agents (adopted, no terminal to focus) render slightly translucent. */
/** Idle agents are drawn faded so active ones and those needing you stand out. */
export const IDLE_CHARACTER_ALPHA = 0.6;
export const HEADLESS_CHARACTER_ALPHA = 0.5;
export const GHOST_PREVIEW_SPRITE_ALPHA = 0.5;
export const GHOST_PREVIEW_TINT_ALPHA = 0.25;
export const SELECTION_DASH_PATTERN: [number, number] = [4, 3];
export const BUTTON_MIN_RADIUS = 6;
export const BUTTON_RADIUS_ZOOM_FACTOR = 3;
export const BUTTON_ICON_SIZE_FACTOR = 0.45;
export const BUTTON_LINE_WIDTH_MIN = 1.5;
export const BUTTON_LINE_WIDTH_ZOOM_FACTOR = 0.5;
export const BUBBLE_FADE_DURATION_SEC = 0.5;
export const BUBBLE_SITTING_OFFSET_PX = 10;
export const BUBBLE_VERTICAL_OFFSET_PX = 24;
export const FALLBACK_FLOOR_COLOR = '#808080';

// ── Rendering - Overlay Colors (canvas, not CSS) ─────────────
export const SEAT_OWN_COLOR = 'rgba(0, 127, 212, 0.35)';
export const SEAT_AVAILABLE_COLOR = 'rgba(0, 200, 80, 0.35)';
export const SEAT_BUSY_COLOR = 'rgba(220, 50, 50, 0.35)';
export const GRID_LINE_COLOR = 'rgba(255,255,255,0.12)';
export const VOID_TILE_OUTLINE_COLOR = 'rgba(255,255,255,0.08)';
export const VOID_TILE_DASH_PATTERN: [number, number] = [2, 2];
export const GHOST_BORDER_HOVER_FILL = 'rgba(60, 130, 220, 0.25)';
export const GHOST_BORDER_HOVER_STROKE = 'rgba(60, 130, 220, 0.5)';
export const GHOST_BORDER_STROKE = 'rgba(255, 255, 255, 0.06)';
export const GHOST_VALID_TINT = '#00ff00';
export const GHOST_INVALID_TINT = '#ff0000';
export const SELECTION_HIGHLIGHT_COLOR = '#007fd4';
export const DELETE_BUTTON_BG = 'rgba(200, 50, 50, 0.85)';
export const ROTATE_BUTTON_BG = 'rgba(50, 120, 200, 0.85)';
export const BUTTON_ICON_COLOR = '#fff';
export const CANVAS_FALLBACK_TILE_COLOR = '#444';
export const CANVAS_ERROR_TILE_COLOR = '#FF00FF';
export const WALL_COLOR = '#3A3A5C';

// ── Camera ───────────────────────────────────────────────────
export const CAMERA_FOLLOW_LERP = 0.1;
export const CAMERA_FOLLOW_SNAP_THRESHOLD = 0.5;

// ── Zoom ─────────────────────────────────────────────────────
export const ZOOM_MIN = 1;
export const ZOOM_MAX = 10;
export const ZOOM_DEFAULT_DPR_FACTOR = 2;
export const ZOOM_LEVEL_FADE_DELAY_MS = 1500;
export const ZOOM_LEVEL_HIDE_DELAY_MS = 2000;
export const ZOOM_LEVEL_FADE_DURATION_SEC = 0.3;
export const ZOOM_SCROLL_THRESHOLD = 50;
export const PAN_MARGIN_FRACTION = 0.25;

// ── Editor ───────────────────────────────────────────────────
export const UNDO_STACK_MAX_SIZE = 50;
export const LAYOUT_SAVE_DEBOUNCE_MS = 500;

// ── Layout Import/Export (browser-native, standalone) ────────
/** Suggested filename when exporting the office layout from the standalone browser. */
export const LAYOUT_EXPORT_FILENAME = 'pixel-agents-layout.json';
/** MIME type for the exported layout Blob. */
export const LAYOUT_EXPORT_MIME = 'application/json';
export const DEFAULT_FLOOR_COLOR: ColorValue = { h: 35, s: 30, b: 15, c: 0 };
export const DEFAULT_WALL_COLOR: ColorValue = { h: 240, s: 25, b: 0, c: 0 };
export const DEFAULT_NEUTRAL_COLOR: ColorValue = { h: 0, s: 0, b: 0, c: 0 };

// ── Carpets ──────────────────────────────────────────────────
/** Main (lowest-luminance) color applied to carpets when no per-tile override is set. */
export const CARPET_DEFAULT_COLOR: ColorValue = { h: 0, s: 71, b: -32, c: 0, colorize: true };
/** Accent (highest-luminance) color applied to carpets when no per-tile override is set. */
export const CARPET_DEFAULT_ACCENT_COLOR: ColorValue = {
  h: 34,
  s: 64,
  b: 21,
  c: 0,
  colorize: true,
};
/** Keyboard key that switches from CARPET_PAINT to CARPET_PICK while editing. */
export const KEY_CARPET_PICK = 'p';

// ── Areas (named, colored workspace-folder zones) ────────────
/** Color palette assigned to new Areas in rotation (cycles when more areas exist). */
export const AREA_DEFAULT_COLORS: readonly string[] = [
  '#ff6b6b',
  '#feca57',
  '#48dbfb',
  '#1dd1a1',
  '#5f27cd',
  '#ff9ff3',
  '#54a0ff',
  '#ffa502',
] as const;
/** Translucent overlay alpha for area tile fills. */
export const AREA_OVERLAY_ALPHA = 0.25;
/** Alpha multiplier applied to the actively-selected area's overlay. */
export const AREA_ACTIVE_ALPHA_MULTIPLIER = 1.6;
/** Base font size (pixel-pre-zoom) for area centroid labels. */
export const AREA_LABEL_FONT_SIZE_PX = 14;
/** Minimum on-screen label size to keep labels legible at low zoom. */
export const AREA_LABEL_MIN_FONT_SIZE_PX = 12;
/** Alpha of the area label text. */
export const AREA_LABEL_ALPHA = 1.0;
/** Fallback label color when an area has no color set (shouldn't happen in practice). */
export const AREA_LABEL_FALLBACK_COLOR = '#ffffff';
/** Drop-shadow color behind area labels for legibility on light backgrounds. */
export const AREA_LABEL_SHADOW_COLOR = '#000000';
/** Drop-shadow alpha behind area labels. */
export const AREA_LABEL_SHADOW_ALPHA = 0.6;

// ── VisualColorPicker (HSV wheel + brightness for carpets) ───
export const VISUAL_COLOR_PICKER_SV_SIZE_PX = 180;
export const VISUAL_COLOR_PICKER_HUE_WIDTH_PX = 20;
export const VISUAL_COLOR_PICKER_MARKER_RADIUS_PX = 6;
/**
 * The hue bar gradient is intrinsic to the color-picking interaction, not a
 * theme color — it must span the full hue circle. Centralized here so the
 * component body stays free of inline color literals. (The saturation/brightness
 * square is painted to a canvas from the carpet HSL model, not a CSS gradient.)
 */
export const VISUAL_COLOR_PICKER_HUE_GRADIENT =
  'linear-gradient(to bottom, ' +
  '#ff0000 0%, #ffff00 16.7%, #00ff00 33.3%, ' +
  '#00ffff 50%, #0000ff 66.7%, #ff00ff 83.3%, #ff0000 100%)';
export const VISUAL_COLOR_PICKER_MARKER_BORDER = '2px solid #fff';
export const VISUAL_COLOR_PICKER_MARKER_SHADOW = '0 0 0 1px rgba(0,0,0,0.6)';
/** Width of the collapsed swatch + hex trigger row (compact mode). */
export const VISUAL_COLOR_PICKER_COMPACT_WIDTH_PX = 160;
/** Swatch square size shown in the collapsed trigger. */
export const VISUAL_COLOR_PICKER_SWATCH_PX = 22;
/** Gap (px) between the collapsed trigger and the expanded popup panel. */
export const VISUAL_COLOR_PICKER_POPUP_GAP_PX = 6;

// ── Notification Sound (done: ascending chime) ─────────────
export const NOTIFICATION_NOTE_1_HZ = 659.25; // E5
export const NOTIFICATION_NOTE_2_HZ = 1318.51; // E6 (octave up)
export const NOTIFICATION_NOTE_1_START_SEC = 0;
export const NOTIFICATION_NOTE_2_START_SEC = 0.1;
export const NOTIFICATION_NOTE_DURATION_SEC = 0.18;
export const NOTIFICATION_VOLUME = 0.14;

// ── Permission Sound (attention: descending double tap) ────
export const PERMISSION_NOTE_1_HZ = 880; // A5
export const PERMISSION_NOTE_2_HZ = 659.25; // E5 (down a fourth)
export const PERMISSION_NOTE_1_START_SEC = 0;
export const PERMISSION_NOTE_2_START_SEC = 0.12;
export const PERMISSION_NOTE_DURATION_SEC = 0.15;
export const PERMISSION_VOLUME = 0.12;

// ── Furniture Animation ─────────────────────────────────────
export const FURNITURE_ANIM_INTERVAL_SEC = 0.2;

// ── Version Notice ──────────────────────────────────────────
export const WHATS_NEW_AUTO_CLOSE_MS = 20000;
export const WHATS_NEW_FADE_MS = 300;

// ── Game Logic ───────────────────────────────────────────────
export const MAX_DELTA_TIME_SEC = 0.1;
export const WAITING_BUBBLE_DURATION_SEC = 2.0;
export const DISMISS_BUBBLE_FAST_FADE_SEC = 0.3;
export const INACTIVE_SEAT_TIMER_MIN_SEC = 3.0;
export const INACTIVE_SEAT_TIMER_RANGE_SEC = 2.0;
/** Default/fallback palette count (bundled characters). Actual count comes from getLoadedCharacterCount(). */
export const PALETTE_COUNT = 6;
export const AUTO_ON_FACING_DEPTH = 3;
export const AUTO_ON_SIDE_DEPTH = 2;
export const CHARACTER_HIT_HALF_WIDTH = 8;
export const CHARACTER_HIT_HEIGHT = 24;
export const TOOL_OVERLAY_VERTICAL_OFFSET = 32;
/** Gap kept between an agent label and the office edge when the agent stands near it. */
export const TOOL_OVERLAY_EDGE_MARGIN_PX = 8;
/** Vertical gap between stacked labels of agents sitting side by side. */
export const TOOL_OVERLAY_STACK_GAP_PX = 4;
export const COMPANY_HUD_SELECTOR = '[data-testid="company-hud"]';

// ── Greeter + Intro bubble ──────────────────────────────────
/** Reserved character id for the Intro's greeter. Far outside both real agent
 *  ids (positive) and sub-agent ids (small negatives from -1 down). */
export const GREETER_ID = -1_000_000_000;
/** Standing team members take ids below this one, away from agents and sub-agents. */
export const TEAM_MEMBER_ID_BASE = -2_000_000_000;
/** Roles the runtime launches, in the order a feature meets them. */
/** Who signs the business proposals. */
export const MARKET_ROLE = 'market-analyst';
export const TEAM_ROLES: readonly string[] = [
  MARKET_ROLE,
  'requirements-analyst',
  'architect',
  'product-designer',
  'developer',
  'qa-author',
  'reviewer',
  'qa',
];
/** Portraits show the head and shoulders of a 16-pixel-wide character at a whole zoom. */
export const PORTRAIT_HEAD_ROWS = 20;
export const PORTRAIT_ZOOM = { normal: 2, large: 3 } as const;
/** Intro notices follow the shared scale and remain below modal dialogs. */
export const INTRO_BUBBLE_Z_INDEX = UI_LAYERS.notices;
/** The greeter stands this many tiles in from the office's bottom-left corner
 *  (target tile (margin, rows-1-margin); nearest walkable tile if blocked). */
export const GREETER_TILE_MARGIN = 3;
/** World px above the greeter's anchor (feet) where the bubble's bottom sits.
 *  Kept well above the head target (INTRO_TAIL_TARGET_RISE_WORLD) so the
 *  tail squares have a visible run between bubble and head. */
export const INTRO_BUBBLE_ANCHOR_RISE_WORLD = 44;
/** World px right of the greeter's center where the bubble's left edge starts —
 *  just clear of the sprite so the tail points down-left at the head. */
export const INTRO_BUBBLE_OFFSET_X_WORLD = 10;
/** Bubble width cap (CSS px) and the margin kept from the container edges.
 *  Wide on purpose: the disclosure reads as three short paragraphs instead of
 *  a tall column (still clamped to the container on narrow panels). */
export const INTRO_BUBBLE_MAX_WIDTH_PX = 560;
export const INTRO_BUBBLE_EDGE_MARGIN_PX = 4;
/** Where the Intro's Claude Code step sends people who don't have it yet. */
export const CLAUDE_CODE_URL = 'https://claude.com/claude-code';
export const CLAUDE_CODE_INSTALL_COMMAND = 'npm install -g @anthropic-ai/claude-code';
/** Speech-tail squares: placed at fraction `t` along the segment from the
 *  bubble's nearest edge point to the greeter's head, shrinking toward the
 *  speaker. Recomputed every frame so the tail stays connected no matter where
 *  edge-clamping or panning puts the bubble relative to the character. */
export const INTRO_TAIL_STEPS = [
  { t: 0.25, size: 12 },
  { t: 0.55, size: 9 },
  { t: 0.82, size: 6 },
] as const;
/** World px above the greeter's anchor (feet) the tail points at — the head. */
export const INTRO_TAIL_TARGET_RISE_WORLD = 26;
/** Camera-offset caps while centering character + bubble. The ideal composition
 *  assumes the bubble fits beside/above the character; when it can't (narrow or
 *  short viewports clamp the bubble to the screen), uncapped offsets shove the
 *  greeter to the viewport edge. Horizontal offset is capped to this fraction
 *  of the viewport; vertical offset always keeps this many world px of the
 *  character visible above the bottom edge. */
export const INTRO_CAMERA_MAX_X_OFFSET_VIEWPORT_FRACTION = 0.25;
export const INTRO_CAMERA_MIN_CHAR_VISIBLE_WORLD = 48;
/** Extra downward camera shift (CSS px) so the character+bubble composition
 *  sits a bit above the vertical center instead of dead-centered. */
export const INTRO_CAMERA_DOWN_SHIFT_PX = 50;

// ── Context Fuel Gauge ──────────────────────────────────────
/** Window assumed before the runtime reports one (it always does for agents
 *  that have taken a turn; this only covers characters created ahead of it). */
export const DEFAULT_MAX_CONTEXT_TOKENS = 200_000;
export const CONTEXT_WARN_THRESHOLD = 0.6;
export const CONTEXT_DANGER_THRESHOLD = 0.8;
export const CONTEXT_CRITICAL_THRESHOLD = 0.95;
export const CONTEXT_GAUGE_WIDTH_PX = 40;
export const CONTEXT_GAUGE_HEIGHT_PX = 4;
export const CONTEXT_GAUGE_COLOR_OK = '#44cc44';
export const CONTEXT_GAUGE_COLOR_WARN = '#ffcc00';
export const CONTEXT_GAUGE_COLOR_DANGER = '#ff8800';
export const CONTEXT_GAUGE_COLOR_CRITICAL = '#ff2222';
export const CONTEXT_GAUGE_BG = '#222';

// ── Agent Teams ─────────────────────────────────────────────
export const TEAM_LEAD_COLOR = '#ffd700';
export const TEAM_ROLE_COLOR = '#66aaff';

// ── Provider labels (which CLI drives the character) ────────
export const CLAUDE_LABEL_COLOR = '#e8a06a';
export const CODEX_LABEL_COLOR = '#7fd6a0';

// ── Company roles: one color per department (Manager, Analista...) ──
export const DEPARTMENT_COLORS: Record<string, string> = {
  Dirección: '#73dfbc',
  Ingeniería: '#84baff',
  Diseño: '#dbb4ff',
  Calidad: '#f1ca80',
  Análisis: '#91d7e2',
  Sesiones: '#b7c3d9',
};

// ── Company backlog panel ──
export const PHASE_ORDER = [
  'RUNNING',
  'LEASED',
  'ACTIVE',
  'REVIEW',
  'QA',
  'AWAITING_REVIEW',
  'QUEUED',
  'READY',
  'WAITING_HUMAN',
  'WAITING_QUOTA',
  'BLOCKED',
  'FAILED_RETRYABLE',
  'FAILED_FINAL',
  'DRAFT',
  'ANALYSIS',
  'VERIFIED',
  'DONE',
  'CANCELLED',
];
export const PHASE_COLORS: Record<string, string> = {
  RUNNING: '#3794ff',
  LEASED: '#3794ff',
  REVIEW: '#f1ca80',
  QA: '#f1ca80',
  QUEUED: '#89d185',
  WAITING_HUMAN: '#ff8d14',
  WAITING_QUOTA: '#ff8d14',
  FAILED_RETRYABLE: '#ff8d14',
  FAILED_FINAL: '#d14249',
  DRAFT: '#b7c3d9',
  CANCELLED: '#b7c3d9',
  ACTIVE: '#3794ff',
  AWAITING_REVIEW: '#f1ca80',
  READY: '#89d185',
  BLOCKED: '#ff8d14',
  ANALYSIS: '#b7c3d9',
  VERIFIED: '#73dfbc',
  DONE: '#73dfbc',
  '?': '#b7c3d9',
};
export const QUOTA_COLORS = {
  allowed: '#89d185',
  warning: '#ff8d14',
  rejected: '#d14249',
  unknown: '#b7c3d9',
};
/** Executor availability panel (SA-091): unknown never reads as available. */
export const EXECUTOR_STATUS_COLORS = {
  available: '#89d185',
  warning: '#ff8d14',
  blocked: '#d14249',
  unknown: '#b7c3d9',
  off: '#6c6c8a',
};
/** A toggle with no answer by then is dropped and the snapshot re-requested. */
export const EXECUTOR_TOGGLE_TIMEOUT_MS = 10_000;
// ── Pets ────────────────────────────────────────────────────────
/** Walking speed in world pixels per second (matches character walk speed visually but slower). */
export const PET_WALK_SPEED_PX_PER_SEC = 32;
/** Time per WALK animation cycle step (4 cycle steps × 0.15s = 0.6s per loop). */
export const PET_WALK_FRAME_DURATION_SEC = 0.15;
/** Time per IDLE animation cycle step (4 cycle steps × 0.3s = 1.2s per loop). */
export const PET_IDLE_FRAME_DURATION_SEC = 0.3;
/** Walk cycle: 4-step lookup into the 3-frame walkDown/walkUp/walkRight arrays. */
export const PET_WALK_SEQUENCE = [0, 1, 0, 2] as const;
/** Idle cycle: 4-step lookup into the 3-frame idleDown/idleUp arrays. */
export const PET_IDLE_SEQUENCE = [0, 1, 2, 1] as const;
/** Minimum seconds the pet stays in IDLE before making a new decision. */
export const PET_WANDER_PAUSE_MIN_SEC = 3.0;
/** Maximum seconds the pet stays in IDLE before making a new decision. */
export const PET_WANDER_PAUSE_MAX_SEC = 15.0;
/** Seconds between FOLLOW path re-computations. */
export const PET_FOLLOW_RECALC_INTERVAL_SEC = 1.0;
/** Probability that a pet enters FOLLOW (instead of WALK) when wanderTimer expires. */
export const PET_FOLLOW_CHANCE = 0.3;
/** Maximum Manhattan distance (tiles) at which a character can become a follow target. */
export const PET_FOLLOW_RADIUS_TILES = 3;
/** Minimum seconds a FOLLOW episode lasts before timing out. */
export const PET_FOLLOW_DURATION_MIN_SEC = 5.0;
/** Maximum seconds a FOLLOW episode lasts before timing out. */
export const PET_FOLLOW_DURATION_MAX_SEC = 15.0;
/** Hit-box half-width (world px) for pet click detection. */
export const PET_HIT_HALF_WIDTH = 8;
/** Hit-box height (world px) measured upward from the bottom-center anchor. */
export const PET_HIT_HEIGHT = 16;
/** Zoom factor used to draw pet thumbnails in the EditorToolbar Pets tab. */
export const PET_THUMB_ZOOM = 2;
/** Scale margin so the pet thumbnail fills the ItemSelect cell without touching the edges. */
export const PET_THUMB_SCALE_MARGIN = 0.85;
/** Fallback background fill for sprite-less thumbnail (used while pet sprites are loading). */
export const EMPTY_SPRITE_THUMBNAIL_BG = '#333';
/** Maximum string length for a PlacedPet.id (defends against pathologically-long layout entries). */
export const MAX_PET_ID_LENGTH = 128;
/** Features panel progress is expressed as a percentage for its pixel bar. */
export const FEATURE_PROGRESS_PERCENT_MAX = 100;
export const PR_DISPLAY_REFRESH_MS = 5000;
// A lost draft response must be reconciled from the list, never replayed automatically.
export const IDEA_REQUEST_TIMEOUT_MS = 15_000;
export const IDEA_TEXTAREA_ROWS = 6;
/** Mirror of server IDEA_DOCUMENT_MAX_BYTES for selection feedback before upload. */
export const IDEA_DOCUMENT_MAX_BYTES = 5 * 1024 * 1024;
export const FEATURE_PLAN_TIMEOUT_MS = 15_000;

// Viewer-local office window geometry, in CSS pixels.
export const PANEL_WINDOW_STORAGE_KEY = 'pixel-agents.panel-window.v2';
export const PANEL_MOBILE_BREAKPOINT_PX = 480;
export const DOCK_MOBILE_BREAKPOINT_PX = 768;
export const DOCK_ICON_SIZE_PX = 16;
export const DOCK_SHEET_Z_INDEX = UI_LAYERS.panel;
export const PANEL_WINDOW_DEFAULT_WIDTH_PX = 864;
export const PANEL_WINDOW_DEFAULT_HEIGHT_PX = 640;
export const PANEL_WINDOW_MIN_WIDTH_PX = 320;
export const PANEL_WINDOW_MIN_HEIGHT_PX = 240;
export const PANEL_WINDOW_MARGIN_PX = 8;
export const PANEL_WINDOW_DEFAULT_LEFT_PX = 64;
export const PANEL_WINDOW_DEFAULT_TOP_PX = 104;
export const PANEL_WINDOW_TITLE_HEIGHT_PX = 48;
export const PANEL_WINDOW_MOVE_STEP_PX = 16;
export const PANEL_WINDOW_RESIZE_STEP_PX = 16;
export const PANEL_WINDOW_Z_INDEX = UI_LAYERS.panel;
export const MODAL_Z_INDEX = UI_LAYERS.modal;
export const OFFICE_HELP_Z_INDEX = UI_LAYERS.notices;
export const PANEL_TABS = [
  { id: 'inbox', label: es.inbox.title, icon: 'inbox' },
  { id: 'summary', label: 'Proyecto', icon: 'summary' },
  { id: 'backlog', label: es.common.backlog, icon: 'backlog' },
  { id: 'decisions', label: 'Decisiones', icon: 'decisions' },
  { id: 'audit', label: 'Auditoría', icon: 'audit' },
  { id: 'features', label: 'Funcionalidades', icon: 'features' },
  { id: 'meeting', label: 'Reuniones', icon: 'agent' },
] as const;

export const PROJECT_SUMMARY_REQUEST_TIMEOUT_MS = 15_000;
export const PROJECT_SUMMARY_REFRESH_MS = 5_000;
export const PROJECT_SUMMARY_EVENT_DELAY_MS = 150;

export const AGENT_HISTORY_LIMIT = 10;
export const AGENT_CARD_WIDTH_PX = 380;
export const AGENT_CARD_MAX_HEIGHT_PX = 520;
export const AGENT_CARD_GAP_PX = 16;
export const AGENT_CARD_Z_INDEX = UI_LAYERS.agentCard;
export const RELATIVE_SECOND_MS = 1000;
export const RELATIVE_MINUTE_MS = 60_000;
export const RELATIVE_HOUR_MS = 3_600_000;
export const RELATIVE_DAY_MS = 86_400_000;
export const PROJECT_EMPTY_TEXT =
  'Esta oficina no tiene un proyecto preparado vinculado. Abre la oficina desde la carpeta de un proyecto preparado.';
export const AUDIT_EXPLANATION =
  'Registro de acciones de personas y agentes en este proyecto: ejecuciones, aprobaciones, decisiones y resultados de las reglas de seguridad. No se puede editar.';
export const AUDIT_EMPTY_TEXT = 'Aún no hay nada registrado.';
export const OFFICE_OFFLINE_TEXT = 'La oficina está cerrada en tu ordenador.';
export const OFFICE_OFFLINE_HELP = es.office.offlineHelp;
export const OFFICE_START_COMMAND = 'npx pixel-agents';
export const OFFICE_INVALID_ACCESS_TEXT = 'El acceso de esta pestaña ha caducado o se ha revocado.';
export const OFFICE_ORIGIN_TEXT = es.office.originRejected;
export const OFFICE_HANDSHAKE_TEXT =
  'Conectando con la oficina: el programa pixel-agents que se ejecuta en tu ordenador. Esperando a que confirme el modo de acceso.';
export const OFFICE_RETRY_BASE_MS = 1000;
export const OFFICE_RETRY_MAX_MS = 30_000;
export const OFFICE_CLOSE_UNAUTHORIZED = 4001;
export const OFFICE_CLOSE_FORBIDDEN_ORIGIN = 4003;
export const AUDIT_ACTION_TEXT: Readonly<Record<string, string>> = {
  launch_execution: 'solicitó una ejecución',
  worker_run: 'ejecutó trabajo',
  worker_publication: 'publicó el resultado del trabajo',
  answer_decision: 'respondió a una decisión',
  prepare_project: 'preparó el proyecto',
  save_feature_idea: 'guardó una idea',
  feature_run: 'inició el desarrollo de una funcionalidad',
  feature_rebase: 'actualizó la rama de una funcionalidad',
  'server.token.rotate': 'renovó el acceso a la oficina',
  usage_backfill: 'actualizó los datos de uso',
  approve_featurespec: 'revisó la aprobación de una especificación',
  design_review: 'revisó el diseño',
  research_run: 'realizó una investigación',
  agent_containment: 'comprobó los límites de acceso de un agente',
  touch_protected_path: 'solicitó cambiar un archivo protegido',
};
export const AUDIT_ACTOR_TEXT: Readonly<Record<string, string>> = {
  human: 'La persona operadora',
  agent: 'El agente',
  system: 'El sistema',
  unknown: 'Un actor sin identificar',
};
export const AUDIT_OUTCOME_TEXT: Readonly<Record<string, string>> = {
  success: 'completado',
  ok: 'completado',
  succeeded: 'completado',
  completed: 'completado',
  denied: 'denegado',
  blocked: 'bloqueado',
  failed: 'fallido',
  error: 'fallido',
  pending: 'pendiente',
  approved: 'aprobado',
  rejected: 'rechazado',
  saved: 'guardado',
  authorized: 'autorizado',
  reconciled: 'reconciliado',
  model_selected: 'modelo seleccionado',
  persisted: 'registrado',
  availability_blocked: 'bloqueado por disponibilidad',
  started: 'iniciado',
  launched: 'iniciado',
  skipped: 'omitido',
  cancelled: 'cancelado',
  timeout: 'tiempo de espera agotado',
};

export const AUDIT_DETAIL_FIELDS = [
  ['detail', 'Detalle'],
  ['tier', 'Nivel de modelo'],
  ['executor', 'Ejecutor'],
  ['model', 'Modelo'],
  ['code', 'Código'],
] as const;
/** Compact previews link to the complete readable sections below. */
export const FEATURE_PLAN_PREVIEW_ITEMS = 3;
export const FEATURE_PLAN_REVISION_CHARS = 8;
export const OFFICE_BOOTSTRAP_REQUEST_TIMEOUT_MS = 10_000;

export const TEXT_SIZE_STORAGE_KEY = 'pixel-agents.text-size.v1';
/** Label the server gives a Session without a company role (agentRoles.ts OWNER_SESSION). */
export const OWNER_SESSION_ROLE = 'Dueño';
export const BACKLOG_RECENT_TASKS = 6;
export const EXTERNAL_SESSION_LABEL = 'Abierta por ti';
export const EXTERNAL_SESSION_TOOLTIP =
  'La oficina la observa, pero no la asignó; no hay motivo de selección de modelo registrado';
export const CHARACTER_ACTIVITY_TEXT = {
  working: 'Trabajando',
  waiting: 'En espera',
  needs_you: 'Necesita tu aprobación',
  meeting: 'En reunión',
} as const;
export const TOOL_STATUS_TRANSLATIONS: Readonly<Record<string, string>> = {
  'Searching files': 'Buscando archivos',
  'Searching code': 'Buscando en el código',
  'Fetching web content': 'Consultando una página web',
  'Searching the web': 'Buscando en la web',
  'Running subtask': 'Ejecutando subtarea',
  'Editing notebook': 'Editando cuaderno',
  'Waiting for input': 'Esperando tu respuesta',
  'Needs approval': 'Necesita tu aprobación',
  Idle: 'En espera',
  'Waiting for your answer': 'Esperando tu respuesta',
  'Creating team': 'Creando equipo',
  'Sending message': 'Enviando mensaje',
  Using: 'Usando herramienta',
  Planning: 'Planificando',
  Thinking: 'Pensando',
  Reading: 'Leyendo',
  Editing: 'Editando',
  Writing: 'Escribiendo',
  Running: 'Ejecutando',
  Searching: 'Buscando',
  Globbing: 'Buscando archivos',
  Fetching: 'Consultando',
  'Subtask:': 'Subtarea:',
  'Task:': 'Tarea:',
};

export const STATUS_ICONS = {
  play: 'M5 3h2v2h2v2h2v2H9v2H7v2H5z',
  pause: 'M4 3h3v10H4zM9 3h3v10H9z',
  check: 'M2 8h2v2h2V8h2V6h2V4h2V2h2v4h-2v2h-2v2H8v2H6v2H4v-2H2z',
  attention: 'M7 2h2v7H7zM7 11h2v3H7z',
  stop: 'M4 2h8v2h2v8h-2v2H4v-2H2V4h2zm1 3v6h6V5z',
  clock: 'M4 2h8v2h2v8h-2v2H4v-2H2V4h2zm1 2v8h6V4zM7 5h2v3h2v2H7z',
  minus: 'M3 7h10v2H3z',
} as const;
export interface StatusDefinition {
  label: string;
  icon: keyof typeof STATUS_ICONS;
  tone: 'active' | 'attention' | 'success' | 'error' | 'muted';
}
/** Protocol and domain states share the same Spanish presentation. */
export const STATUS_MAP: Readonly<Record<string, StatusDefinition>> = {
  workflow_active: { label: 'Activo', icon: 'play', tone: 'active' },
  workflow_human: { label: 'Esperando al humano', icon: 'attention', tone: 'attention' },
  workflow_blocked: { label: 'Bloqueado', icon: 'stop', tone: 'error' },
  workflow_done: { label: 'Hecho', icon: 'check', tone: 'success' },
  workflow_empty: { label: 'Sin trabajo', icon: 'minus', tone: 'muted' },
  summary_done: { label: 'Hecha', icon: 'check', tone: 'success' },
  stack_accepted: { label: 'Aceptado', icon: 'check', tone: 'success' },
  summary_in_progress: { label: 'En curso', icon: 'play', tone: 'active' },
  summary_pending: { label: 'Pendiente', icon: 'clock', tone: 'muted' },
  answer_interested: { label: 'Te interesa', icon: 'check', tone: 'success' },
  answer_revise: { label: 'Pediste cambios', icon: 'pause', tone: 'attention' },
  answer_discard: { label: 'La descartaste', icon: 'stop', tone: 'muted' },
  verdict_proceed: { label: 'Recomienda seguir adelante', icon: 'check', tone: 'success' },
  verdict_proceed_with_changes: {
    label: 'Recomienda seguir con cambios',
    icon: 'attention',
    tone: 'attention',
  },
  verdict_test_first: {
    label: 'Recomienda probar antes de invertir',
    icon: 'attention',
    tone: 'attention',
  },
  verdict_park: { label: 'Recomienda no seguir por ahora', icon: 'pause', tone: 'muted' },
  team_free: { label: 'Libre', icon: 'pause', tone: 'muted' },
  candidate_selected: { label: 'Elegida', icon: 'check', tone: 'success' },
  candidate_discarded: { label: 'Descartada', icon: 'minus', tone: 'muted' },
  source_fetched: { label: 'Página leída', icon: 'check', tone: 'success' },
  source_seen_in_search: {
    label: 'Solo vista en el buscador',
    icon: 'attention',
    tone: 'attention',
  },
  source_not_retrieved: { label: 'Sin comprobar', icon: 'stop', tone: 'error' },
  source_internal: { label: 'Documento del proyecto', icon: 'check', tone: 'muted' },
  DRAFT: { label: 'Borrador', icon: 'minus', tone: 'muted' },
  QUEUED: { label: 'En cola', icon: 'clock', tone: 'muted' },
  LEASED: { label: 'Reservada', icon: 'clock', tone: 'active' },
  RUNNING: { label: 'En curso', icon: 'play', tone: 'active' },
  ACTIVE: { label: 'En curso', icon: 'play', tone: 'active' },
  READY: { label: 'Lista para empezar', icon: 'play', tone: 'success' },
  REVIEW: { label: 'En revisión', icon: 'clock', tone: 'attention' },
  AWAITING_REVIEW: { label: 'Esperando revisión', icon: 'clock', tone: 'attention' },
  QA: { label: 'En pruebas', icon: 'play', tone: 'active' },
  WAITING_HUMAN: { label: 'Esperando tu decisión', icon: 'attention', tone: 'attention' },
  WAITING_QUOTA: { label: 'Esperando cuota', icon: 'pause', tone: 'attention' },
  WAITING_DEPENDENCY: { label: 'Esperando otra tarea', icon: 'pause', tone: 'attention' },
  BLOCKED: { label: 'Bloqueada', icon: 'stop', tone: 'attention' },
  FAILED_RETRYABLE: { label: 'Reintento pendiente', icon: 'clock', tone: 'attention' },
  FAILED_FINAL: { label: 'Fallida', icon: 'stop', tone: 'error' },
  FAILED: { label: 'Fallida', icon: 'stop', tone: 'error' },
  CANCELLED: { label: 'Cancelada', icon: 'stop', tone: 'muted' },
  ANALYSIS: { label: 'En análisis', icon: 'play', tone: 'active' },
  VERIFIED: { label: 'Verificada', icon: 'check', tone: 'success' },
  DONE: { label: 'Hecha', icon: 'check', tone: 'success' },
  AVAILABLE: { label: 'En espera', icon: 'pause', tone: 'muted' },
  CODING: { label: 'Programando', icon: 'play', tone: 'active' },
  PLANNING: { label: 'Planificando', icon: 'play', tone: 'active' },
  REVIEWING: { label: 'Revisando', icon: 'play', tone: 'active' },
  TESTING: { label: 'Probando', icon: 'play', tone: 'active' },
  working: { label: 'Trabajando', icon: 'play', tone: 'active' },
  waiting: { label: 'En espera', icon: 'pause', tone: 'muted' },
  needs_you: { label: 'Necesita tu aprobación', icon: 'attention', tone: 'attention' },
  in_review: { label: 'Requisitos en revisión', icon: 'clock', tone: 'attention' },
  in_design: { label: 'En diseño', icon: 'play', tone: 'active' },
  stale: { label: es.connection.stale, icon: 'clock', tone: 'attention' },
  feature_tasks_complete: { label: es.features.tasksComplete, icon: 'clock', tone: 'attention' },
  in_development: { label: 'En desarrollo', icon: 'play', tone: 'active' },
  ready_to_merge: { label: 'Lista para integrar', icon: 'check', tone: 'attention' },
  merged: { label: 'Integrada', icon: 'check', tone: 'success' },
  finished: { label: 'Finalizada', icon: 'check', tone: 'success' },
  approved: { label: 'Plan aprobado', icon: 'check', tone: 'success' },
  changed: { label: 'Plan con cambios', icon: 'attention', tone: 'attention' },
  unbound: { label: 'Plan pendiente de aprobación', icon: 'clock', tone: 'attention' },
  pending: { label: 'Plan pendiente de aprobación', icon: 'clock', tone: 'attention' },
  meeting: { label: 'En reunión', icon: 'clock', tone: 'active' },
  meeting_decided: { label: 'Decisión tomada', icon: 'check', tone: 'success' },
  meeting_escalated: { label: 'Necesita tu decisión', icon: 'attention', tone: 'attention' },
  unknown: { label: 'Sin estado registrado', icon: 'minus', tone: 'muted' },
};

export const FEATURE_STEP_LABELS: Readonly<Record<string, string>> = {
  spike: 'Investigación',
  spec: 'Requisitos',
  architecture: 'Arquitectura',
  design: 'Diseño',
  plan: 'Planificación',
  develop: 'Desarrollo',
  development: 'Desarrollo',
  qa: 'Pruebas',
  review: 'Revisión',
  spec_approval: 'Aprobación de requisitos',
  requirements_questions: 'Preguntas sobre requisitos',
  design_questions: 'Preguntas sobre diseño',
  waiting_human: 'Esperando tu respuesta',
  quota: 'Esperando cuota',
  qa_not_tested: 'Pruebas pendientes',
  zone_overlap: 'Cambios en conflicto',
  human_decision: 'Decisión pendiente',
  plan_approval: 'Aprobación del plan',
  merge: 'Integración',
};
export const MODEL_TIER_LABELS = es.modelTiers;

export const NEW_PROJECT_REQUEST_TIMEOUT_MS = 15_000;
export const GITHUB_HOSTING_REQUEST_TIMEOUT_MS = 180_000;
/** Longer than a system double-click interval. */
export const DECISION_REVIEW_ARM_MS = 600;
/** A started Task without any change for this long is shown as stalled. */
export const STALLED_WORK_MS = 7 * 24 * 60 * 60 * 1000;
/** Wait before asking again for Task titles when the WorkStore was busy. */
export const TASK_TITLES_RETRY_MS = 10_000;
/** The accessible agent list mirrors the canvas; once a second is enough for reading. */
export const AGENT_LIST_REFRESH_MS = 1_000;
/** Browser tab title; the inbox count is prefixed when something waits for the owner. */
export const INBOX_TITLE_BASE = 'SoftwareAgents';
