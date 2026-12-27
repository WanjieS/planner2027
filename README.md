# BLOOM 2027

A private life planner for iOS and Android. The Home Hub holds nine folders: Today, Financial Liberation, CEO Era, Career, Academics, Networking & Social, Personal Wellness, Because She Can, and Opportunities. Each opens a workspace you can read by day, week, fortnight, month or year. The Master Calendar gathers all of them, and quick entry (the + button) puts one item in as many places as you choose.

It fits phones and tablets, upright and sideways. From 700 points wide, the tabs move to the left side and pages use two columns.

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
| `modules/bloom-google` | Small Kotlin module for Google's own sign-in on Android |
| `modules/bloom-sms` | Small Kotlin module that reads SMS from the sender `MPESA` only |

## Connections

All of these are set up in Settings, under Connections, and none is needed to use the app.

| Service | How it signs in | What it does |
| --- | --- | --- |
| Google Calendar | Google sign-in (Play services on Android, OAuth 2.0 with PKCE on iPhone) | Shows your events, and can send your time blocks back |
| Google Drive and Docs, Gmail | The same | Recent file names, and starred mail as follow-ups. Read only |
| Google Classroom | Its own Google sign-in, so it can be a school account | Coursework, due dates and what is handed in, on Academics and in the calendar. Read only |
| Slack | A user token (`xoxp-`) from a Slack app you create | The channels you choose, on Because She Can. Read only, no direct messages |
| Notion | A private key you make in Notion | Recent documents in CEO Era. Read only |

Slack and Notion use a token you make yourself because their usual sign-in needs a secret that only a server can keep, and Bloom has no server.

### Google sign-in

Google needs a Cloud project that belongs to you.

1. In [Google Cloud Console](https://console.cloud.google.com), make a project and turn on the API you want: Google Classroom, Google Calendar, Google Drive or Gmail.
2. In Google Auth Platform, set the audience. **Personal** lets in only the account that made the project, and stays signed in. **External** lets in other accounts you list under Test users, but Google may end the sign-in every seven days.
3. Create a client of type Android: package `ke.bloom.planner`, plus the SHA-1 of your build. For the CI test build that is `5E:8F:16:06:2E:A3:CD:2C:4A:0D:54:78:76:BA:A6:F3:8C:AB:F6:25`. For an iPhone, use type iOS with bundle `ke.bloom.planner`.
4. In Settings, under Connections, press **Continue with Google**. Android recognises the app by its package and SHA-1, so there is nothing to paste. On an iPhone, paste the client ID first.

On Android the sign-in is Google's own (`modules/bloom-google`), because [Google no longer accepts custom URI schemes](https://developers.google.com/identity/protocols/oauth2/native-app) from Android apps.

Google accepts one package and SHA-1 pair in one project only, so use the same project for Calendar and Classroom. If they are different accounts, choose External and list both as test users. A school can block apps it has not approved.

### Slack token

1. In Settings, under Connections, open Slack and press **Create the Slack app**. The permissions are filled in: `channels:read`, `channels:history`, `groups:read`, `groups:history`, `users:read`.
2. Choose the workspace, create the app, and install it. A workspace admin may have to approve it.
3. Copy the User OAuth Token from OAuth & Permissions, and paste it in the planner.

## Opportunity reminders

Paste a link on the Opportunities page and choose the day to apply by. The phone reminds you at 6 PM and 9 PM that day, until you mark it applied. Both times can be changed in Settings. The lock screen shows how many, never which. To fill in the name, the app opens the link once and reads the page title.

## Security

- The database is encrypted with SQLCipher. Recordings and photos are encrypted with it.
- A random key opens the database. That key is wrapped by a key derived from the six-digit PIN (scrypt), and held in the iOS Keychain or Android Keystore. Fingerprint or face unlock uses a second copy that the phone releases only after a biometric check.
- Wrong PINs bring growing waits.
- The app is covered in the app switcher. Android also blocks screenshots, unless **Allow screenshots** is switched on in Settings. The PIN screen is always blocked.
- Backups are one encrypted file, locked with a passphrase you choose. Nobody can recover it if you forget it.
- Sign-ins and keys for connected services are kept in the iOS Keychain or Android Keystore, and are never written to a backup. Synced events, messages, coursework and mail subjects sit in the encrypted database, behind the same lock, and privacy masking covers events, messages and mail subjects.
- The Claude API key is stored in the Keychain or Keystore. AI features send only the text you ask them to work on, directly to Anthropic.
- The code has not had an outside security review.

## Known limits

- iPhones do not let any app read SMS. Paste messages in, or use a Shortcut that opens `bloom://mpesa?text=...`, which fills the paste box and waits for you.
- On Android, M-Pesa messages are read while BLOOM is open and caught up when you unlock. Spending alerts do not fire while it is closed.
- Google Play restricts SMS permissions and asks for a declaration before it will accept an app that uses them.
- There is no Safaricom Daraja webhook. It needs a hosted server and a registered till or paybill, and it cannot see a personal M-Pesa account.
- Reminders are scheduled on the phone, so there is no Firebase. For exact times on Android, allow "Alarms and reminders".

## Credits

Type is Instrument Serif, Pinyon Script, Bebas Neue, Courier Prime and DM Sans, all under the SIL Open Font License. The folder prints are drawn by this repository's own script. Icons are from [Lucide](https://lucide.dev), under the ISC licence.
