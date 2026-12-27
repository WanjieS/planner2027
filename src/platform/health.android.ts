import { aggregateRecord, getSdkStatus, initialize, requestPermission, SdkAvailabilityStatus } from 'react-native-health-connect';
import type { Health } from './health';

export const health: Health = {
  source: 'Health Connect',
  available: async () => (await getSdkStatus()) === SdkAvailabilityStatus.SDK_AVAILABLE,
  connect: async () => {
    if (!(await initialize())) return false;
    const granted = await requestPermission([
      { accessType: 'read', recordType: 'Steps' },
      { accessType: 'read', recordType: 'ActiveCaloriesBurned' },
    ]);
    return granted.some((g) => g.recordType === 'Steps');
  },
  read: async (from, to) => {
    await initialize();
    const timeRangeFilter = { operator: 'between' as const, startTime: from.toISOString(), endTime: to.toISOString() };
    const steps = await aggregateRecord({ recordType: 'Steps', timeRangeFilter });
    // Calories are a separate permission, so steps still show if only that one was refused.
    const energy = await aggregateRecord({ recordType: 'ActiveCaloriesBurned', timeRangeFilter }).catch(() => null);
    return { steps: Math.round(steps.COUNT_TOTAL ?? 0), calories: Math.round(energy?.ACTIVE_CALORIES_TOTAL?.inKilocalories ?? 0) };
  },
};
