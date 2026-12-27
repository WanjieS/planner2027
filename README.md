# BLOOM 2027

A private life planner for iOS and Android. The Home Hub holds eight folders: Today, Financial Liberation, CEO Era, Career, Academics, Networking & Social, Personal Wellness, and Content & Opportunities. Each opens a workspace you can read by day, week, fortnight, month or year. The Master Calendar gathers all of them, and quick entry (the + button) puts one item in as many places as you choose.

Everything lives on the phone. There is no Bloom account and no server. Connected services are optional, and the phone talks to them directly.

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
| `src/lib` | Rules with no phone or UI code: the shared agenda, connectors, M-Pesa parsing, money sums, task rollover, streaks, dates, backup encryption |
| `src/data` | SQLite tables, the Zustand store, unlock and lock |
| `src/platform` | Everything that touches the phone: keys, files, notifications, health, SMS, microphone, Google sign-in, AI |
| `src/ui` | Theme, icons, buttons, lists, sheets, charts and navigation |
| `src/pillars`, `src/screens` | The pages |
| `scripts/make-prints.py` | Draws the folder prints and the app icon (needs numpy, scipy and Pillow) |
| `modules/bloom-sms` | Small Kotlin module that reads SMS from the sender `MPESA` only |

## Connections

All of these are set up in Settings, under Connections, and none is needed to use the app.

| Service | How it signs in | What it does |
| --- | --- | --- |
| Google Calendar | Google sign-in (OAuth 2.0 with PKCE) | Shows your events, and can send your time blocks back |
| Google Drive and Docs, Gmail | The same | Recent file names, and starred mail as follow-ups. Read only |
| HubSpot, Pipedrive, monday.com, Shopify, Notion | A private key you make in that service | Leads, follow-ups, sales and documents in CEO Era. Read only |

The business tools use a private key because their OAuth needs a secret that only a server can keep, and Bloom has no server. To add another tool, add one entry to `src/lib/tools.ts`.

Google needs an OAuth client ID that belongs to you: one of type Android (package `ke.bloom.planner`, the SHA-1 of your build, custom URI scheme turned on under Advanced settings) or type iOS (bundle `ke.bloom.planner`). In Google Auth Platform, choose the Personal user type if you are the only user. In External testing mode, Google ends the sign-in every seven days.

## Security

- The database is encrypted with SQLCipher. Recordings and photos are encrypted with it.
- A random key opens the database. That key is wrapped by a key derived from the six-digit PIN (scrypt), and held in the iOS Keychain or Android Keystore. Fingerprint or face unlock uses a second copy that the phone releases only after a biometric check.
- Wrong PINs bring growing waits.
- The app is covered in the app switcher, and Android also blocks screenshots.
- Backups are one encrypted file, locked with a passphrase you choose. Nobody can recover it if you forget it.
- Sign-ins and keys for connected services are kept in the iOS Keychain or Android Keystore, and are never written to a backup. Synced events, leads and sales sit in the encrypted database, behind the same lock, and privacy masking covers them.
- The Claude API key is stored in the Keychain or Keystore. AI features send only the text you ask them to work on, directly to Anthropic.
- The code has not had an outside security review.

## Known limits

- iPhones do not let any app read SMS. Paste messages in, or use a Shortcut that opens `bloom://mpesa?text=...`, which fills the paste box and waits for you.
- On Android, M-Pesa messages are read while BLOOM is open and caught up when you unlock. Spending alerts do not fire while it is closed.
- Google Play restricts SMS permissions and asks for a declaration before it will accept an app that uses them.
- There is no Safaricom Daraja webhook. It needs a hosted server and a registered till or paybill, and it cannot see a personal M-Pesa account.
- Reminders are scheduled on the phone, so there is no Firebase. For exact times on Android, allow "Alarms and reminders".

## Credits

Type is Cormorant Garamond and DM Sans, under the SIL Open Font License. The folder prints are drawn by this repository's own script. Icons are from [Lucide](https://lucide.dev), under the ISC licence.
