import { PermissionsAndroid, Platform } from 'react-native';
import BloomSms, { type SmsMessage } from '../../modules/bloom-sms';

export const smsSupported = Platform.OS === 'android' && BloomSms !== null;

export async function askForSms(): Promise<boolean> {
  if (!smsSupported) return false;
  const { READ_SMS, RECEIVE_SMS } = PermissionsAndroid.PERMISSIONS;
  const got = await PermissionsAndroid.requestMultiple([READ_SMS, RECEIVE_SMS]);
  return got[READ_SMS] === 'granted' && got[RECEIVE_SMS] === 'granted';
}

export async function hasSms(): Promise<boolean> {
  if (!smsSupported) return false;
  const { READ_SMS, RECEIVE_SMS } = PermissionsAndroid.PERMISSIONS;
  return (await PermissionsAndroid.check(READ_SMS)) && (await PermissionsAndroid.check(RECEIVE_SMS));
}

export const readSms = (since: number): Promise<SmsMessage[]> => BloomSms!.readSince(since, 2000);

export function listenForSms(onMessage: (m: SmsMessage) => void): () => void {
  const sub = BloomSms!.addListener('onMessage', onMessage);
  BloomSms!.startListening();
  return () => {
    sub.remove();
    BloomSms!.stopListening();
  };
}
