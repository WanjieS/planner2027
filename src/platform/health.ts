export type HealthDay = { steps: number; calories: number };
export type Health = {
  source: string;
  available(): Promise<boolean>;
  connect(): Promise<boolean>;
  read(from: Date, to: Date): Promise<HealthDay>;
};
export const health: Health = {
  source: 'your phone',
  available: async () => false,
  connect: async () => false,
  read: async () => ({ steps: 0, calories: 0 }),
};
