import type { MiniGameFactory } from '../../types/world';

interface JobBatchAModule {
  createBatchAGame: (jobIndex: number) => MiniGameFactory | null;
}

interface JobBatchBModule {
  createBatchBGame: (jobIndex: number) => MiniGameFactory | null;
}

export async function createJobGame(jobIndex: number): Promise<MiniGameFactory | null> {
  if (!Number.isInteger(jobIndex) || jobIndex < 0 || jobIndex > 13) {
    return null;
  }

  if (jobIndex <= 6) {
    const mod = (await import('./batchA')) as JobBatchAModule;
    return typeof mod.createBatchAGame === 'function' ? mod.createBatchAGame(jobIndex) : null;
  }

  const mod = (await import('./batchB')) as JobBatchBModule;
  return typeof mod.createBatchBGame === 'function' ? mod.createBatchBGame(jobIndex) : null;
}
