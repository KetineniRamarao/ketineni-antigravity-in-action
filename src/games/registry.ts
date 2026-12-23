import type { BuildingId, MiniGameFactory, MiniGameModule } from '../types/world';

export type MiniGameLoader = () => Promise<MiniGameModule>;

const GAME_LOADERS: Record<BuildingId, MiniGameLoader> = {
  'hq-tower': () => import('./hq-tower/index'),
  'code-forge': () => import('./code-forge/index'),
  'skill-lab': () => import('./skill-lab/index'),
  observatory: () => import('./observatory/index'),
  'trophy-arena': () => import('./trophy-arena/index'),
  'signal-relay': () => import('./signal-relay/index'),
};

export interface MiniGameRegistry {
  has(buildingId: BuildingId): boolean;
  loadFactory(buildingId: BuildingId): Promise<MiniGameFactory>;
  listIds(): readonly BuildingId[];
}

export function createMiniGameRegistry(): MiniGameRegistry {
  const cache = new Map<BuildingId, MiniGameFactory>();

  return {
    has(buildingId: BuildingId): boolean {
      return buildingId in GAME_LOADERS;
    },

    listIds(): readonly BuildingId[] {
      return Object.keys(GAME_LOADERS) as BuildingId[];
    },

    async loadFactory(buildingId: BuildingId): Promise<MiniGameFactory> {
      const cached = cache.get(buildingId);
      if (cached) return cached;

      const loader = GAME_LOADERS[buildingId];
      if (!loader) {
        throw new Error(`No mini-game registered for building "${buildingId}".`);
      }

      const mod = await loader();
      const factory = mod.createGame ?? mod.default;
      if (typeof factory !== 'function') {
        throw new Error(
          `Mini-game module for "${buildingId}" must export a factory as "createGame" or default export.`,
        );
      }

      cache.set(buildingId, factory);
      return factory;
    },
  };
}
