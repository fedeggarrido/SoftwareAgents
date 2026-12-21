/** SA-184: the designer's plan for a screen, handed to the Developer before any code exists. */
export interface DesignBrief {
  /** What the person comes to this screen to do, in one sentence. */
  purpose: string;
  primaryAction: string;
  screens: {
    id: string;
    title: string;
    /** Top to bottom: which catalogue piece holds what. */
    regions: { name: string; piece: string; content: string }[];
    copy: { where: string; text: string }[];
    states: { state: string; shows: string }[];
  }[];
  /** Layouts considered and dropped, so the choice is visible. */
  rejected: { option: string; reason: string }[];
  /** Self-contained HTML mock-up; every window is an element with role="dialog". */
  mockup: string;
}
