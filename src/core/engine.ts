import { createSoundEngine } from '../audio/sound';
import { BUILDINGS, PROFILE_DATA } from '../data/profile';
import { createJobGame } from '../games/job-games/registry';
import { createMiniGameRegistry } from '../games/registry';
import type {
  AppState,
  BuildingDef,
  BuildingId,
  MiniGameInstance,
  MiniGameResult,
  PortfolioSection,
  VirtualInputState,
} from '../types/world';
import { createUIOverlay } from '../ui/UIOverlay';
import { createWorldScene } from '../world/WorldScene';
import { ALL_BUILDING_IDS, createAppState } from './state';

export interface GameEngine {
  mount(root: HTMLElement): void;
  dispose(): void;
}

export function createGameEngine(): GameEngine {
  const state = createAppState();
  const initialState = state.getState();
  const sound = createSoundEngine(initialState.muted);
  const registry = createMiniGameRegistry();

  const buildingMap = new Map<BuildingId, BuildingDef>(
    BUILDINGS.map((b) => [b.id, b]),
  );

  let worldContainer: HTMLElement | null = null;
  let activeGame: MiniGameInstance | null = null;
  let loadingBuildingId: BuildingId | null = null;
  let loadingJobIndex: number | null = null;
  let pendingMasterCelebration = false;
  let modeBeforePortfolio: 'title' | 'exploring' = 'exploring';
  let unsubscribeState: (() => void) | null = null;

  const world = createWorldScene({
    profile: PROFILE_DATA,
    buildings: BUILDINGS,
    sound,
    callbacks: {
      onPlayerUpdate(snapshot) {
        if (snapshot.nearbyBuildingId !== state.getState().nearbyBuildingId) {
          state.setNearbyBuilding(snapshot.nearbyBuildingId);
        }
        ui.updatePlayer(snapshot);
      },
      onEnterBuilding(buildingId) {
        if (state.getState().mode === 'exploring') {
          void openBuilding(buildingId);
        }
      },
      onSelectBuilding(buildingId) {
        if (state.getState().mode === 'exploring') {
          void openBuilding(buildingId);
        }
      },
      onSelectJob(jobIndex) {
        if (state.getState().mode === 'exploring') {
          sound.unlock();
          sound.playClick();
          modeBeforePortfolio = 'exploring';
          state.setMode('portfolio');
          world.setPaused(true);
          ui.openPortfolio('jobs', jobIndex);
        }
      },
      onActivityEvent(event) {
        ui.showToast(event.title, event.message, event.variant ?? 'success');
      },
    },
  });

  const ui = createUIOverlay({
    profile: PROFILE_DATA,
    buildings: BUILDINGS,
    sound,
    callbacks: {
      onEnterWorld() {
        sound.unlock();
        sound.playClick();
        state.setMode('exploring');
        world.setPaused(false);
      },
      onOpenBuilding(buildingId) {
        void openBuilding(buildingId);
      },
      onPlayJobGame(jobIndex) {
        void openJobGame(jobIndex);
      },
      onExitMiniGame() {
        exitMiniGame();
      },
      onFastTravel(target) {
        sound.unlock();
        sound.playClick();
        if (state.getState().mode === 'title') {
          state.setMode('exploring');
          world.setPaused(false);
        }
        world.teleportTo(target);
      },
      onFastTravelJob(jobIndex) {
        sound.unlock();
        sound.playClick();
        ui.closePortfolio();
        state.setMode('exploring');
        world.setPaused(false);
        world.teleportToJob(jobIndex);
      },
      onTriggerActivity() {
        sound.unlock();
        world.triggerActivityAction();
      },
      onToggleMute() {
        sound.unlock();
        const muted = state.toggleMuted();
        sound.setMuted(muted);
        if (!muted) {
          sound.playClick();
        }
      },
      onCycleTimeOfDay() {
        sound.unlock();
        sound.playClick();
        const nextTime = state.cycleTimeOfDay();
        world.setTimeOfDay(nextTime);
      },
      onResetCamera() {
        sound.unlock();
        sound.playClick();
        world.resetCamera();
      },
      onVirtualInput(input: VirtualInputState) {
        world.setVirtualInput(input);
      },
      onOpenPortfolio(section?: PortfolioSection, focusJobIndex?: number) {
        sound.unlock();
        sound.playClick();
        const currentMode = state.getState().mode;
        modeBeforePortfolio = currentMode === 'title' ? 'title' : 'exploring';
        state.setMode('portfolio');
        world.setPaused(true);
        ui.openPortfolio(section, focusJobIndex);
      },
      onClosePortfolio() {
        sound.playClick();
        ui.closePortfolio();
        state.setMode(modeBeforePortfolio);
        world.setPaused(false);
      },
    },
  });

  function syncWorldBuildingsFromState(appState: AppState): void {
    for (const id of ALL_BUILDING_IDS) {
      world.setBuildingCleared(id, appState.progress[id].cleared);
    }
  }

  function handleGameComplete(result: MiniGameResult): void {
    const outcome = state.recordGameResult(result);
    const building = buildingMap.get(result.buildingId);
    const label = building?.name ?? result.buildingId;

    if (result.won) {
      world.setBuildingCleared(result.buildingId, true);
      world.triggerCelebration(result.buildingId);

      if (outcome.firstClear) {
        ui.showToast(
          `${label} Cleared!`,
          `Unlocked badge: ${result.badgeTitle ?? building?.badgeTitle ?? 'Zone Master'}`,
          'gold',
        );
      } else if (outcome.newHighScore) {
        ui.showToast(
          `New High Score!`,
          `${label}: ${Math.round(result.score)} pts`,
          'success',
        );
      }

      if (outcome.allCleared && !state.getState().masterClearedShown) {
        state.markMasterClearedShown();
        pendingMasterCelebration = true;
      }
    }
  }

  async function openBuilding(buildingId: BuildingId): Promise<void> {
    if (loadingBuildingId || activeGame) return;
    const building = buildingMap.get(buildingId);
    if (!building) return;

    sound.unlock();
    sound.playEnterBuilding();

    loadingBuildingId = buildingId;
    state.setActiveBuilding(buildingId);
    state.setMode('minigame');
    world.setPaused(true);

    const highScore = state.getState().progress[buildingId].highScore;
    ui.openMiniGameModal(building, highScore);

    try {
      const factory = await registry.loadFactory(buildingId);

      const current = state.getState();
      if (current.mode !== 'minigame' || current.activeBuildingId !== buildingId) {
        return;
      }

      const container = ui.getGameContainer();
      container.innerHTML = '';

      activeGame = factory({
        container,
        building,
        profile: PROFILE_DATA,
        sound,
        state,
        onComplete: handleGameComplete,
        onExit: exitMiniGame,
      });
      activeGame.start();
    } catch (error) {
      console.error(`Failed to launch mini-game for ${buildingId}:`, error);
      ui.showToast('Launch Error', `Could not load ${building.miniGameTitle}.`, 'info');
      exitMiniGame();
    } finally {
      loadingBuildingId = null;
    }
  }

  async function openJobGame(jobIndex: number): Promise<void> {
    if (loadingBuildingId || loadingJobIndex !== null || activeGame) return;
    const jobs = PROFILE_DATA.experience.filter((e) => !e.role.startsWith('Education ·'));
    const job = jobs[jobIndex];
    if (!job) return;

    sound.unlock();
    sound.playEnterBuilding();

    loadingJobIndex = jobIndex;
    ui.closePortfolio();
    state.setActiveBuilding(null);
    state.setActiveJob(jobIndex);
    state.setMode('minigame');
    world.setPaused(true);

    const syntheticDef: BuildingDef = {
      id: 'hq-tower',
      name: job.org.split('(')[0].trim(),
      subtitle: job.period,
      icon: '💼',
      miniGameTitle: job.role.split('|')[0].trim(),
      miniGameTagline: job.summary,
      badgeTitle: 'Role Shift Cleared',
      themeColor: '#38bdf8',
      accentColor: '#818cf8',
      position: { x: 0, y: 0, z: 0 },
      radius: 6,
      portfolioSection: 'jobs',
    };

    ui.openMiniGameModal(syntheticDef, state.getState().jobCleared[jobIndex] ? 1000 : 0);

    try {
      const factory = await createJobGame(jobIndex);
      const current = state.getState();
      if (current.mode !== 'minigame' || current.activeJobIndex !== jobIndex) {
        return;
      }
      if (!factory) {
        ui.showToast('Unavailable', 'This 3D job module is not loaded yet.', 'info');
        exitMiniGame();
        return;
      }

      const container = ui.getGameContainer();
      container.innerHTML = '';

      activeGame = factory({
        container,
        building: syntheticDef,
        profile: PROFILE_DATA,
        sound,
        state,
        onComplete(result) {
          if (result.won) {
            const firstClear = state.recordJobClear(jobIndex);
            ui.showToast(
              firstClear ? 'Job Shift Completed!' : 'Role Re-Cleared!',
              `${syntheticDef.miniGameTitle} · ${syntheticDef.name}`,
              firstClear ? 'gold' : 'success',
            );
          }
        },
        onExit: exitMiniGame,
      });
      activeGame.start();
    } catch (error) {
      console.error(`Failed to launch 3D job game #${jobIndex}:`, error);
      ui.showToast('Launch Error', `Could not load ${syntheticDef.miniGameTitle}.`, 'info');
      exitMiniGame();
    } finally {
      loadingJobIndex = null;
    }
  }

  function exitMiniGame(): void {
    if (activeGame) {
      try {
        activeGame.destroy();
      } catch (error) {
        console.error('Error destroying mini-game:', error);
      }
      activeGame = null;
    }
    loadingBuildingId = null;
    loadingJobIndex = null;
    ui.closeMiniGameModal();
    state.setActiveBuilding(null);
    state.setActiveJob(null);
    state.setMode('exploring');
    world.setPaused(false);

    if (pendingMasterCelebration) {
      pendingMasterCelebration = false;
      ui.showMasterCelebration();
    }
  }

  function handleKeyDown(event: KeyboardEvent): void {
    if (event.key !== 'Escape') return;
    const mode = state.getState().mode;
    if (mode === 'minigame') {
      event.preventDefault();
      exitMiniGame();
    } else if (mode === 'portfolio') {
      event.preventDefault();
      ui.closePortfolio();
      state.setMode(modeBeforePortfolio);
      world.setPaused(false);
    }
  }

  return {
    mount(root: HTMLElement): void {
      root.innerHTML = '';

      worldContainer = document.createElement('div');
      worldContainer.className = 'world-canvas-host';
      root.appendChild(worldContainer);

      const uiRoot = document.createElement('div');
      uiRoot.className = 'ui-overlay-host';
      root.appendChild(uiRoot);

      world.mount(worldContainer);
      world.setTimeOfDay(initialState.timeOfDay);
      syncWorldBuildingsFromState(initialState);
      world.setPaused(false);

      ui.mount(uiRoot);
      ui.updateState(initialState);

      unsubscribeState = state.subscribe((nextState) => {
        ui.updateState(nextState);
        sound.setMuted(nextState.muted);
      });

      window.addEventListener('keydown', handleKeyDown);
    },

    dispose(): void {
      window.removeEventListener('keydown', handleKeyDown);
      if (unsubscribeState) {
        unsubscribeState();
        unsubscribeState = null;
      }
      if (activeGame) {
        activeGame.destroy();
        activeGame = null;
      }
      world.dispose();
      ui.dispose();
      sound.dispose();
      worldContainer = null;
    },
  };
}
