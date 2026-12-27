export const canBackUp = false;
const phoneOnly = async (): Promise<never> => {
  throw new Error('This works in the phone app.');
};
export const absorb = async (_uri: string, _mime: string): Promise<string> => phoneOnly();
export const reveal = async (_id: string): Promise<{ uri: string; done: () => void } | null> => null;
export const photoUri = async (_id: string): Promise<string | null> => null;
export const pickPhoto = async (): Promise<string | null> => phoneOnly();
export const shareBackup = async (_p: string, _s: string): Promise<void> => phoneOnly();
export const pickBackup = async (): Promise<string | null> => phoneOnly();
export const restoreBackup = async (_u: string, _p: string): Promise<void> => phoneOnly();
export const sweepTemp = () => {};
