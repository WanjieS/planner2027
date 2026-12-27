import { type NativeModule, requireOptionalNativeModule } from 'expo';

export type SmsMessage = { body: string; at: number };

declare class BloomSms extends NativeModule<{ onMessage: (m: SmsMessage) => void }> {
  readSince(sinceMs: number, limit: number): Promise<SmsMessage[]>;
  startListening(): void;
  stopListening(): void;
}

/** Null on iPhone and web, where apps cannot read text messages. */
export default requireOptionalNativeModule<BloomSms>('BloomSms');
