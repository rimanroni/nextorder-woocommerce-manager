import * as BackgroundTask from 'expo-background-task';
import * as TaskManager from 'expo-task-manager';
import { getActiveStore, getSetting } from '@/database/repositories';
import { isOnline } from './network';
import { syncStore } from './sync';

export const BACKGROUND_SYNC_TASK = 'com.nextorder.background-sync';

/** Define in global scope so the OS can run it even when no screen is mounted. */
TaskManager.defineTask(BACKGROUND_SYNC_TASK, async () => {
  try {
    if (!(await isOnline())) return BackgroundTask.BackgroundTaskResult.Success;
    const store = await getActiveStore();
    if (!store) return BackgroundTask.BackgroundTaskResult.Success;
    const settings = await getSetting<{ backgroundSync?: boolean }>('settings', {});
    if (settings.backgroundSync === false) return BackgroundTask.BackgroundTaskResult.Success;
    const result = await syncStore(store.id, { notify: true });
    return result.ok ? BackgroundTask.BackgroundTaskResult.Success : BackgroundTask.BackgroundTaskResult.Failed;
  } catch {
    return BackgroundTask.BackgroundTaskResult.Failed;
  }
});

export async function isBackgroundSyncRegistered(): Promise<boolean> {
  return TaskManager.isTaskRegisteredAsync(BACKGROUND_SYNC_TASK);
}

export async function registerBackgroundSync(): Promise<boolean> {
  try {
    const status = await BackgroundTask.getStatusAsync();
    if (status === BackgroundTask.BackgroundTaskStatus.Restricted) return false;
    if (!(await isBackgroundSyncRegistered())) {
      await BackgroundTask.registerTaskAsync(BACKGROUND_SYNC_TASK, { minimumInterval: 30 });
    }
    return true;
  } catch {
    return false;
  }
}

export async function unregisterBackgroundSync(): Promise<void> {
  if (await isBackgroundSyncRegistered()) {
    await BackgroundTask.unregisterTaskAsync(BACKGROUND_SYNC_TASK);
  }
}

export async function backgroundSyncStatus(): Promise<{ available: boolean; registered: boolean }> {
  try {
    const status = await BackgroundTask.getStatusAsync();
    return {
      available: status === BackgroundTask.BackgroundTaskStatus.Available,
      registered: await isBackgroundSyncRegistered(),
    };
  } catch {
    return { available: false, registered: false };
  }
}
