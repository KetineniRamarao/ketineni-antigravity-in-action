/**
 * Shared contracts for "Ketineni Antigravity in Action" (V2).
 * Owned by @architect — all world, career district, activity, game, data, and UI modules code against these types.
 */

export type BuildingId =
  | 'hq-tower'
  | 'code-forge'
  | 'skill-lab'
  | 'observatory'
  | 'trophy-arena'
  | 'signal-relay';

export type PortfolioSection =
  | 'about'
  | 'jobs'
  | 'projects'
  | 'skills'
  | 'innovation'
  | 'achievements'
  | 'contact';

export type WorldZoneId =
  | 'plaza'
  | 'jobs'
  | 'bowling'
  | 'soccer'
  | 'tower'
  | 'chimes';

export type ActivityZoneId =
  | 'bowling'
  | 'soccer'
  | 'tower'
  | 'geysers'
  | 'rings'
  | 'chimes';

export type AppMode = 'title' | 'exploring' | 'minigame' | 'portfolio';

export type TimeOfDay = 'day' | 'dusk' | 'night';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

/**
 * Canonical non-overlapping world layout coordinates shared across
 * WorldScene, CareerDistrict, Activities, and UIOverlay Radar Mini-Map.
 */
export const WORLD_ZONE_LAYOUT = {
  mainIslandRadius: 48.5,
  plaza: { x: 0, y: 0, z: 0 },
  careerPromenade: {
    bridgeStartZ: -46,
    bridgeEndZ: -58,
    bridgeHalfWidth: 4.5,
    deckCenter: { x: 0, y: 0, z: -72 },
    deckHalfWidth: 38,
    deckHalfDepth: 14,
    arrival: { x: 0, y: 0, z: -56 },
  },
  bowling: {
    center: { x: -26, y: 0, z: 0 },
    tee: { x: -19.5, y: 0, z: 0 },
    pinsOrigin: { x: -33, y: 0, z: 0 },
    arrival: { x: -17.5, y: 0, z: 0 },
  },
  soccer: {
    center: { x: 26, y: 0, z: 0 },
    halfWidth: 6.5,
    halfLength: 7.2,
    arrival: { x: 18, y: 0, z: 0 },
  },
  tower: {
    center: { x: 14.5, y: 0, z: -24.5 },
    arrival: { x: 10.5, y: 0, z: -20.5 },
  },
  chimes: {
    center: { x: 13.5, y: 0, z: 14.5 },
    arrival: { x: 9.5, y: 0, z: 12 },
  },
  geysers: [
    { x: -14.5, y: 0, z: -24.5 },
    { x: 14.5, y: 0, z: 24.5 },
    { x: -14.5, y: 0, z: 24.5 },
  ],
} as const;

export interface BuildingDef {
  id: BuildingId;
  name: string;
  subtitle: string;
  icon: string;
  miniGameTitle: string;
  miniGameTagline: string;
  badgeTitle: string;
  themeColor: string;
  accentColor: string;
  position: Vec3;
  radius: number;
  portfolioSection: PortfolioSection;
}

export interface ExperienceItem {
  role: string;
  org: string;
  period: string;
  summary: string;
  highlights: string[];
  isPlaceholder?: boolean;
}

export interface ProjectItem {
  title: string;
  tagline: string;
  tech: string[];
  summary: string;
  impact: string;
  url?: string;
  isPlaceholder?: boolean;
}

export interface SkillItem {
  name: string;
  category: string;
  level: number; // 1 to 100
  icon?: string;
}

export interface InnovationItem {
  title: string;
  area: string;
  summary: string;
  status: string;
  isPlaceholder?: boolean;
}

export interface AchievementItem {
  title: string;
  metric: string;
  detail: string;
  isPlaceholder?: boolean;
}

export interface ProfileLinks {
  linkedin: string;
  github?: string;
  email?: string;
  website?: string;
  [key: string]: string | undefined;
}

export interface ProfileData {
  name: string;
  handle: string;
  headline: string;
  location: string;
  bio: string;
  avatarTagline: string;
  links: ProfileLinks;
  experience: ExperienceItem[];
  projects: ProjectItem[];
  skills: SkillItem[];
  innovations: InnovationItem[];
  achievements: AchievementItem[];
  contactNote: string;
}

export interface BuildingProgress {
  cleared: boolean;
  highScore: number;
  attempts: number;
  badgeTitle?: string;
  lastPlayedAt?: number;
}

export interface AppState {
  mode: AppMode;
  muted: boolean;
  timeOfDay: TimeOfDay;
  activeBuildingId: BuildingId | null;
  activeJobIndex: number | null;
  nearbyBuildingId: BuildingId | null;
  progress: Record<BuildingId, BuildingProgress>;
  jobCleared: Record<number, boolean>;
  masterClearedShown: boolean;
}

export interface RecordResultOutcome {
  firstClear: boolean;
  newHighScore: boolean;
  allCleared: boolean;
}

export interface AppStateAPI {
  getState(): AppState;
  setMode(mode: AppMode): void;
  setMuted(muted: boolean): void;
  toggleMuted(): boolean;
  setTimeOfDay(time: TimeOfDay): void;
  cycleTimeOfDay(): TimeOfDay;
  setActiveBuilding(id: BuildingId | null): void;
  setActiveJob(jobIndex: number | null): void;
  setNearbyBuilding(id: BuildingId | null): void;
  recordGameResult(result: MiniGameResult): RecordResultOutcome;
  recordJobClear(jobIndex: number): boolean;
  markMasterClearedShown(): void;
  resetProgress(): void;
  subscribe(listener: (state: AppState) => void): () => void;
}

export interface SoundAPI {
  unlock(): void;
  isMuted(): boolean;
  setMuted(muted: boolean): void;
  playClick(): void;
  playHover(): void;
  playJump(): void;
  playStep(): void;
  playScore(): void;
  playHit(): void;
  playError(): void;
  playBeam(): void;
  playVictory(): void;
  playEnterBuilding(): void;
  // V2 in-world casual activity SFX
  playPinCrash(): void;
  playStrike(): void;
  playGoal(): void;
  playKick(): void;
  playChime(noteIndex: number): void;
  playLaunch(): void;
  playStackPlace(combo: number): void;
  dispose(): void;
}

export interface MiniGameResult {
  buildingId: BuildingId;
  score: number;
  maxScore: number;
  won: boolean;
  badgeTitle?: string;
  summary?: string;
}

export interface MiniGameContext {
  container: HTMLElement;
  building: BuildingDef;
  profile: ProfileData;
  sound: SoundAPI;
  state: AppStateAPI;
  onComplete: (result: MiniGameResult) => void;
  onExit: () => void;
}

export interface MiniGameInstance {
  start(): void;
  destroy(): void;
}

export type MiniGameFactory = (ctx: MiniGameContext) => MiniGameInstance;

export interface MiniGameModule {
  default?: MiniGameFactory;
  createGame?: MiniGameFactory;
}

export interface NearbyJobPrompt {
  jobIndex: number; // 0..13 index into non-education jobs
  role: string;
  org: string;
  period: string;
  summary: string;
  highlights: string[];
}

export interface NearbyActivityPrompt {
  zone: ActivityZoneId;
  title: string;
  hint: string;
  actionLabel: string;
  canTriggerWithF: boolean;
  scoreText?: string;
}

export interface WorldActivityEvent {
  zone: ActivityZoneId;
  kind:
    | 'strike'
    | 'spare'
    | 'pin'
    | 'goal'
    | 'kick'
    | 'stack'
    | 'ring'
    | 'geyser'
    | 'chime'
    | 'info';
  title: string;
  message: string;
  score?: number;
  variant?: 'info' | 'success' | 'gold';
}

export interface CollisionObstacle {
  x: number;
  z: number;
  radius: number;
}

export interface PlayerSnapshot {
  position: Vec3;
  yaw: number;
  speed: number;
  isGrounded: boolean;
  nearbyBuildingId: BuildingId | null;
  nearbyDistance: number | null;
  nearbyJob: NearbyJobPrompt | null;
  nearbyActivity: NearbyActivityPrompt | null;
}

export interface VirtualInputState {
  moveX: number; // -1 (left) to 1 (right)
  moveZ: number; // -1 (forward) to 1 (backward)
  jump?: boolean;
  dash?: boolean;
}

export interface WorldCallbacks {
  onPlayerUpdate?: (snapshot: PlayerSnapshot) => void;
  onEnterBuilding?: (buildingId: BuildingId) => void;
  onSelectBuilding?: (buildingId: BuildingId) => void;
  onSelectJob?: (jobIndex: number) => void;
  onActivityEvent?: (event: WorldActivityEvent) => void;
}

export interface WorldAPI {
  mount(container: HTMLElement): void;
  setPaused(paused: boolean): void;
  setTimeOfDay(time: TimeOfDay): void;
  resetCamera(): void;
  teleportTo(target: BuildingId | WorldZoneId): void;
  teleportToJob(jobIndex: number): void;
  triggerActivityAction(): void;
  setBuildingCleared(buildingId: BuildingId, cleared: boolean): void;
  triggerCelebration(buildingId: BuildingId): void;
  setVirtualInput(input: VirtualInputState): void;
  getPlayerSnapshot(): PlayerSnapshot;
  dispose(): void;
}

export interface UIOverlayCallbacks {
  onEnterWorld: () => void;
  onOpenBuilding: (buildingId: BuildingId) => void;
  onPlayJobGame?: (jobIndex: number) => void;
  onExitMiniGame: () => void;
  onFastTravel: (target: BuildingId | WorldZoneId) => void;
  onFastTravelJob: (jobIndex: number) => void;
  onTriggerActivity: () => void;
  onToggleMute: () => void;
  onCycleTimeOfDay: () => void;
  onResetCamera: () => void;
  onVirtualInput: (input: VirtualInputState) => void;
  onOpenPortfolio: (section?: PortfolioSection, focusJobIndex?: number) => void;
  onClosePortfolio: () => void;
}

export interface UIOverlayAPI {
  mount(root: HTMLElement): void;
  updateState(state: AppState): void;
  updatePlayer(snapshot: PlayerSnapshot): void;
  getGameContainer(): HTMLElement;
  openMiniGameModal(building: BuildingDef, highScore: number): void;
  closeMiniGameModal(): void;
  openPortfolio(section?: PortfolioSection, focusJobIndex?: number): void;
  closePortfolio(): void;
  showToast(title: string, message: string, variant?: 'info' | 'success' | 'gold'): void;
  showMasterCelebration(): void;
  dispose(): void;
}
