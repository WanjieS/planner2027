import { isHealthDataAvailable, queryStatisticsForQuantity, requestAuthorization } from '@kingstinct/react-native-healthkit';
import type { Health } from './health';

const STEPS = 'HKQuantityTypeIdentifierStepCount';
const ENERGY = 'HKQuantityTypeIdentifierActiveEnergyBurned';

export const health: Health = {
  source: 'Apple Health',
  available: async () => isHealthDataAvailable(),
  // Apple never tells an app that reading was refused; refused data simply comes back empty.
  connect: () => requestAuthorization({ toRead: [STEPS, ENERGY] }),
  read: async (startDate, endDate) => {
    const filter = { date: { startDate, endDate } };
    const [steps, energy] = await Promise.all([
      queryStatisticsForQuantity(STEPS, ['cumulativeSum'], { filter, unit: 'count' }),
      queryStatisticsForQuantity(ENERGY, ['cumulativeSum'], { filter, unit: 'kcal' }),
    ]);
    return { steps: Math.round(steps.sumQuantity?.quantity ?? 0), calories: Math.round(energy.sumQuantity?.quantity ?? 0) };
  },
};
