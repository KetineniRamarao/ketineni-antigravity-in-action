import type {
  AppMode,
  AppState,
  AppStateAPI,
  BuildingId,
  BuildingProgress,
  MiniGameResult,
  RecordResultOutcome,
  TimeOfDay,
} from '../types/world';

export const ALL_BUILDING_IDS: readonly BuildingId[] = [
  'hq-tower',
  'code-forge',
  'skill-lab',
  'observatory',
  'trophy-arena',
  'signal-relay',
] as const;

export const TOTAL_JOB_COUNT = 14;

const STORAGE_KEY = 'ketineni-antigravity-state-v1';
const MAX_SCORE_LIMIT = 1_000_000;
const MAX_ATTEMPTS_LIMIT = 100_000;
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

interface PersistedData {
  muted?: boolean;
  timeOfDay?: TimeOfDay;
  daylightDefaultApplied?: boolean;
  progress?: Partial<Record<BuildingId, Partial<BuildingProgress>>>;
  jobCleared?: Record<number, boolean>;
  masterClearedShown?: boolean;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return false;
  }
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

function clampInt(value: unknown, min: number, max: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, Math.round(value)));
}

function createEmptyProgress(): Record<BuildingId, BuildingProgress> {
  return {
    'hq-tower': { cleared: false, highScore: 0, attempts: 0 },
    'code-forge': { cleared: false, highScore: 0, attempts: 0 },
    'skill-lab': { cleared: false, highScore: 0, attempts: 0 },
    observatory: { cleared: false, highScore: 0, attempts: 0 },
    'trophy-arena': { cleared: false, highScore: 0, attempts: 0 },
    'signal-relay': { cleared: false, highScore: 0, attempts: 0 },
  };
}

function createEmptyJobCleared(): Record<number, boolean> {
  const map: Record<number, boolean> = {};
  for (let i = 0; i < TOTAL_JOB_COUNT; i++) {
    map[i] = false;
  }
  return map;
}

function loadPersisted(): PersistedData {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw || raw.length > 64_000) return {};

    const parsed: unknown = JSON.parse(raw, (key, val) =>
      FORBIDDEN_KEYS.has(key) ? undefined : val,
    );
    if (!isPlainObject(parsed)) return {};

    const result: PersistedData = {};
    if (typeof parsed.muted === 'boolean') result.muted = parsed.muted;
    if (parsed.timeOfDay === 'day' || parsed.timeOfDay === 'dusk' || parsed.timeOfDay === 'night') {
      result.timeOfDay = parsed.timeOfDay;
    }
    if (
      Object.prototype.hasOwnProperty.call(parsed, 'daylightDefaultApplied') &&
      typeof parsed.daylightDefaultApplied === 'boolean'
    ) {
      result.daylightDefaultApplied = parsed.daylightDefaultApplied;
    }
    if (typeof parsed.masterClearedShown === 'boolean') {
      result.masterClearedShown = parsed.masterClearedShown;
    }

    if (isPlainObject(parsed.progress)) {
      const safeProgress: Partial<Record<BuildingId, Partial<BuildingProgress>>> = {};
      for (const id of ALL_BUILDING_IDS) {
        const entry = Object.prototype.hasOwnProperty.call(parsed.progress, id)
          ? parsed.progress[id]
          : undefined;
        if (isPlainObject(entry)) {
          safeProgress[id] = {
            cleared: Boolean(entry.cleared),
            highScore: clampInt(entry.highScore, 0, MAX_SCORE_LIMIT),
            attempts: clampInt(entry.attempts, 0, MAX_ATTEMPTS_LIMIT),
            badgeTitle:
              typeof entry.badgeTitle === 'string' ? entry.badgeTitle.slice(0, 80) : undefined,
            lastPlayedAt:
              typeof entry.lastPlayedAt === 'number' &&
              Number.isFinite(entry.lastPlayedAt) &&
              entry.lastPlayedAt >= 0
                ? entry.lastPlayedAt
                : undefined,
          };
        }
      }
      result.progress = safeProgress;
    }

    if (isPlainObject(parsed.jobCleared)) {
      const safeJobs: Record<number, boolean> = {};
      for (let i = 0; i < TOTAL_JOB_COUNT; i++) {
        const k = String(i);
        if (Object.prototype.hasOwnProperty.call(parsed.jobCleared, k)) {
          safeJobs[i] = Boolean(parsed.jobCleared[k]);
        }
      }
      result.jobCleared = safeJobs;
    }

    return result;
  } catch {
    return {};
  }
}

function savePersisted(state: AppState): void {
  try {
    const payload: PersistedData = {
      muted: state.muted,
      timeOfDay: state.timeOfDay,
      daylightDefaultApplied: true,
      progress: state.progress,
      jobCleared: state.jobCleared,
      masterClearedShown: state.masterClearedShown,
    };
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota or private browsing errors
  }
}

function cloneState(state: AppState): AppState {
  const progress = createEmptyProgress();
  for (const id of ALL_BUILDING_IDS) {
    progress[id] = { ...state.progress[id] };
  }
  const jobCleared: Record<number, boolean> = {};
  for (let i = 0; i < TOTAL_JOB_COUNT; i++) {
    jobCleared[i] = Boolean(state.jobCleared[i]);
  }
  return {
    ...state,
    progress,
    jobCleared,
  };
}

export function countClearedBuildings(state: AppState): number {
  return ALL_BUILDING_IDS.reduce((acc, id) => acc + (state.progress[id].cleared ? 1 : 0), 0);
}

export function createAppState(): AppStateAPI {
  const persisted = loadPersisted();
  const initialProgress = createEmptyProgress();
  const initialJobCleared = createEmptyJobCleared();

  if (persisted.progress) {
    for (const id of ALL_BUILDING_IDS) {
      const saved = persisted.progress[id];
      if (saved) {
        initialProgress[id] = {
          cleared: Boolean(saved.cleared),
          highScore: clampInt(saved.highScore, 0, MAX_SCORE_LIMIT),
          attempts: clampInt(saved.attempts, 0, MAX_ATTEMPTS_LIMIT),
          badgeTitle: typeof saved.badgeTitle === 'string' ? saved.badgeTitle : undefined,
          lastPlayedAt: typeof saved.lastPlayedAt === 'number' ? saved.lastPlayedAt : undefined,
        };
      }
    }
  }

  if (persisted.jobCleared) {
    for (let i = 0; i < TOTAL_JOB_COUNT; i++) {
      initialJobCleared[i] = Boolean(persisted.jobCleared[i]);
    }
  }

  const hasMigratedDaylight = persisted.daylightDefaultApplied === true;
  const validTime: TimeOfDay =
    hasMigratedDaylight &&
    (persisted.timeOfDay === 'day' ||
      persisted.timeOfDay === 'dusk' ||
      persisted.timeOfDay === 'night')
      ? persisted.timeOfDay
      : 'day';

  let state: AppState = {
    mode: 'title',
    muted: Boolean(persisted.muted),
    timeOfDay: validTime,
    activeBuildingId: null,
    activeJobIndex: null,
    nearbyBuildingId: null,
    progress: initialProgress,
    jobCleared: initialJobCleared,
    masterClearedShown: Boolean(persisted.masterClearedShown),
  };

  const listeners = new Set<(next: AppState) => void>();

  const emit = () => {
    const snapshot = cloneState(state);
    for (const listener of listeners) {
      listener(snapshot);
    }
  };

  return {
    getState(): AppState {
      return cloneState(state);
    },

    setMode(mode: AppMode): void {
      if (state.mode === mode) return;
      state = { ...state, mode };
      emit();
    },

    setMuted(muted: boolean): void {
      if (state.muted === muted) return;
      state = { ...state, muted };
      savePersisted(state);
      emit();
    },

    toggleMuted(): boolean {
      const next = !state.muted;
      state = { ...state, muted: next };
      savePersisted(state);
      emit();
      return next;
    },

    setTimeOfDay(time: TimeOfDay): void {
      if (state.timeOfDay === time) return;
      state = { ...state, timeOfDay: time };
      savePersisted(state);
      emit();
    },

    cycleTimeOfDay(): TimeOfDay {
      const order: TimeOfDay[] = ['day', 'dusk', 'night'];
      const next = order[(order.indexOf(state.timeOfDay) + 1) % order.length];
      state = { ...state, timeOfDay: next };
      savePersisted(state);
      emit();
      return next;
    },

    setActiveBuilding(id: BuildingId | null): void {
      if (state.activeBuildingId === id) return;
      state = { ...state, activeBuildingId: id };
      emit();
    },

    setActiveJob(jobIndex: number | null): void {
      const normalized =
        typeof jobIndex === 'number' && Number.isInteger(jobIndex) && jobIndex >= 0 && jobIndex < TOTAL_JOB_COUNT
          ? jobIndex
          : null;
      if (state.activeJobIndex === normalized) return;
      state = { ...state, activeJobIndex: normalized };
      emit();
    },

    setNearbyBuilding(id: BuildingId | null): void {
      if (state.nearbyBuildingId === id) return;
      state = { ...state, nearbyBuildingId: id };
      emit();
    },

    recordGameResult(result: MiniGameResult): RecordResultOutcome {
      if (!Object.prototype.hasOwnProperty.call(state.progress, result.buildingId)) {
        return { firstClear: false, newHighScore: false, allCleared: false };
      }

      const prev = state.progress[result.buildingId];
      const normalizedScore = clampInt(result.score, 0, MAX_SCORE_LIMIT);
      const firstClear = Boolean(result.won) && !prev.cleared;
      const newHighScore = normalizedScore > prev.highScore;

      const updatedBuilding: BuildingProgress = {
        cleared: prev.cleared || Boolean(result.won),
        highScore: Math.max(prev.highScore, normalizedScore),
        attempts: Math.min(MAX_ATTEMPTS_LIMIT, prev.attempts + 1),
        badgeTitle: result.won
          ? (result.badgeTitle ?? prev.badgeTitle)?.slice(0, 80)
          : prev.badgeTitle,
        lastPlayedAt: Date.now(),
      };

      state = {
        ...state,
        progress: {
          ...state.progress,
          [result.buildingId]: updatedBuilding,
        },
      };

      savePersisted(state);
      emit();

      const allCleared = ALL_BUILDING_IDS.every((id) => state.progress[id].cleared);
      return { firstClear, newHighScore, allCleared };
    },

    recordJobClear(jobIndex: number): boolean {
      if (!Number.isInteger(jobIndex) || jobIndex < 0 || jobIndex >= TOTAL_JOB_COUNT) {
        return false;
      }
      const firstClear = !state.jobCleared[jobIndex];
      state = {
        ...state,
        jobCleared: {
          ...state.jobCleared,
          [jobIndex]: true,
        },
      };
      savePersisted(state);
      emit();
      return firstClear;
    },

    markMasterClearedShown(): void {
      if (state.masterClearedShown) return;
      state = { ...state, masterClearedShown: true };
      savePersisted(state);
      emit();
    },

    resetProgress(): void {
      state = {
        ...state,
        progress: createEmptyProgress(),
        jobCleared: createEmptyJobCleared(),
        masterClearedShown: false,
      };
      savePersisted(state);
      emit();
    },

    subscribe(listener: (next: AppState) => void): () => void {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
