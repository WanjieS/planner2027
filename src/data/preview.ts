import { seedSample } from './sample';
import { createPlanner } from './session';

/** Opens the browser preview straight into the planner. Its data lives in memory and goes on reload. */
export async function openPreview() {
  await createPlanner('280427');
  await seedSample();
}
