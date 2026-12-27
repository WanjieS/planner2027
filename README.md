# BLOOM 2027

A private life planner for iOS and Android, in pink and white. Pick a period along the top (day, week, fortnight, month, year) and a part of life along the bottom: Financial Liberation, CEO Era, Career, Teach Yourself, Networking & Social, Personal Wellness.

Everything lives on the phone. There is no account and no server.

## Run it

Needs Node 22 or later.

```sh
npm ci
npx expo run:android   # or: npx expo run:ios
```

BLOOM uses native code (SQLCipher, M-Pesa SMS, health data), so it does not run in Expo Go. Every pull request also builds an Android APK, under the `bloom-2027-android-test` artifact of the CI run. It is signed with a debug key, so use it on your own phone only.

`npm run web` opens a preview in the browser with sample data. It keeps data in memory, has no encryption and starts again on each reload. Do not put real data in it.

```sh
npm test
npm run typecheck
```

## Where things are

| Path | What it holds |
| --- | --- |
| `src/lib` | Rules with no phone or UI code: M-Pesa parsing, money sums, task rollover, streaks, dates, backup encryption |
| `src/data` | SQLite tables, the Zustand store, unlock and lock |
| `src/platform` | Everything that touches the phone: keys, files, notifications, health, SMS, microphone, AI |
| `src/ui` | Theme, icons, buttons, lists, sheets, charts and navigation |
| `src/pillars`, `src/screens` | The pages |
| `modules/bloom-sms` | Small Kotlin module that reads SMS from the sender `MPESA` only |

## Security

- The database is encrypted with SQLCipher. Recordings and photos are encrypted with it.
- A random key opens the database. That key is wrapped by a key derived from the six-digit PIN (scrypt), and held in the iOS Keychain or Android Keystore. Fingerprint or face unlock uses a second copy that the phone releases only after a biometric check.
- Wrong PINs bring growing waits.
- The app is covered in the app switcher, and Android also blocks screenshots.
- Backups are one encrypted file, locked with a passphrase you choose. Nobody can recover it if you forget it.
- The Claude API key is stored in the Keychain or Keystore. AI features send only the text you ask them to work on, directly to Anthropic.
- The code has not had an outside security review.

## Known limits

- iPhones do not let any app read SMS. Paste messages in, or use a Shortcut that opens `bloom://mpesa?text=...`, which fills the paste box and waits for you.
- On Android, M-Pesa messages are read while BLOOM is open and caught up when you unlock. Spending alerts do not fire while it is closed.
- Google Play restricts SMS permissions and asks for a declaration before it will accept an app that uses them.
- There is no Safaricom Daraja webhook. It needs a hosted server and a registered till or paybill, and it cannot see a personal M-Pesa account.
- Reminders are scheduled on the phone, so there is no Firebase. For exact times on Android, allow "Alarms and reminders".

## Credits

Type is Instrument Sans, under the SIL Open Font License. Icons are from [Lucide](https://lucide.dev), under the ISC licence.
