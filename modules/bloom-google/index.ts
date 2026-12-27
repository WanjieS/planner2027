import { type NativeModule, requireOptionalNativeModule } from 'expo';

export type Grant = { token: string; scopes: string[] };

declare class BloomGoogle extends NativeModule {
  /** Android's own account list. Null when it was closed without choosing. */
  chooseAccount(): Promise<string | null>;
  /** Null when Google needs to ask first and `ask` is false. */
  authorize(account: string, scopes: string[], ask: boolean): Promise<Grant | null>;
  clearToken(token: string): Promise<void>;
  revoke(account: string, scopes: string[]): Promise<void>;
}

/** Null on iPhone and web, which sign in through the browser. */
export default requireOptionalNativeModule<BloomGoogle>('BloomGoogle');
