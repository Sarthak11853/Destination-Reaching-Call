# Running NearYet from GitHub Codespaces (step by step)

A Codespace is a computer in the cloud that you use through your web browser. It can
prepare and send the app for building, but it **cannot show a phone screen**, and the
app needs a real phone anyway (GPS, alarms, notifications). The plan:

1. **Codespace:** download the project's parts and check that everything is fine.
2. **Expo's free cloud service (EAS):** turns the code into an Android app file (`.apk`).
3. **Your Android phone:** install that file and use the app.

You need:

* your GitHub account;
* a free Expo account (made in step 4);
* an **Android phone**. iPhone is possible but needs a paid Apple Developer account
  (see the end).

---

## Step 1 — Open a Codespace on the right branch

The app's code is on the branch `claude/brave-ramanujan-macogb`, not on `main`.

1. Go to https://github.com/Sarthak11853/Destination-Reaching-Call
2. Near the top left, click the button that says **main** (the branch picker).
   Choose **claude/brave-ramanujan-macogb**.
3. Click the green **<> Code** button, then open the **Codespaces** tab.
4. Click **Create codespace on claude/brave-ramanujan-macogb**.
5. Wait 1–2 minutes. An editor (VS Code) opens in your browser.
6. Find the **Terminal** panel at the bottom. If you don't see it, click the ☰ menu
   (top left) → **Terminal** → **New Terminal**.

In the steps below you'll type commands into this terminal. Type a command (or copy
and paste it) and press **Enter**. Wait until it finishes and the cursor (`$`) comes
back before typing the next one.

## Step 2 — Check the Node.js version

```bash
node -v
```

You need **v22.13 or newer** (for example `v22.14.0` or `v24.x`). If yours is older,
for example `v20.x`, run these two commands, then run `node -v` again:

```bash
nvm install 22
```

```bash
nvm use 22
```

## Step 3 — Download the project's parts and check it

```bash
npm ci
```

This takes 2–5 minutes. Yellow `WARN` lines are normal. Red `ERR!` lines are not.

```bash
npm run verify
```

This checks the code. The end should say **Tests: 65 passed, 65 total**.

## Step 4 — Create an Expo account and log in

1. In a new browser tab, go to https://expo.dev/signup. Create a free account and
   remember your username and password.
2. Back in the Codespace terminal:

```bash
npx eas-cli@latest login
```

If it asks `Need to install the following packages ... Ok to proceed? (y)`, type
`y` and press Enter. Then type your Expo username and password. The password stays
invisible while you type; that's normal.

## Step 5 — Link the project to your Expo account (one time)

```bash
npx eas-cli@latest init
```

* If it asks to create a project called something like `@yourname/nearyet`, answer
  **Y**.
* It will then say it can't update `app.config.ts` automatically, and show a line
  like `projectId: "1a2b3c4d-...."`. **Copy that long ID**, without the quotes.

Now paste it into the project:

1. In the file list on the left, click **app.config.ts**.
2. Near the top, find this line:
   `const EAS_PROJECT_ID = '';`
3. Paste the ID between the two quotes, so it looks like:
   `const EAS_PROJECT_ID = '1a2b3c4d-....';`
4. Save with **Ctrl+S** (Mac: **Cmd+S**).

Run the command again to confirm. It should now say the project is already linked.

```bash
npx eas-cli@latest init
```

## Step 6 — Build the Android app in the cloud

```bash
npx eas-cli@latest build --profile preview --platform android
```

Questions you may see:

| Question | Answer |
| --- | --- |
| Generate a new Android Keystore? | **Y**. This is the app's signing key; Expo stores it safely for you. |
| Anything about app version or "remote" versioning | Press **Enter** to accept the default |

The build now runs on Expo's computers, not in your Codespace. It usually takes
**10–30 minutes**, plus waiting time in a queue on the free plan. The terminal shows
a link to the build page; you can follow progress there. You can also close the
Codespace, because the build keeps going. The free plan includes a limited number of
builds per month.

When it finishes, the terminal and the build page on https://expo.dev show a
**download link and a QR code** for the `.apk` file.

> **If the build fails:** open the build page, scroll to the red step, copy the error
> text, and send it to whoever is helping you (or to Claude). This is the first native
> build of this project, so a small fix may be needed.

## Step 7 — Install the app on your Android phone

1. On the phone, open the download link, or scan the QR code with the camera.
2. Download the `.apk` file and tap it when it's finished.
3. Android may say the browser isn't allowed to install apps. Tap **Settings**, turn on
   **Allow from this source**, then go back.
4. Tap **Install**. If Google Play Protect warns about an unknown app, choose
   **More details → Install anyway**. It warns because the app isn't from the Play
   Store.

## Step 8 — First launch: give the permissions

NearYet walks you through this. For alarms to work with the screen locked:

* **Notifications:** Allow.
* **Location:** choose **While using the app** first. When Android asks again, or in
  *Settings → Apps → NearYet → Permissions → Location*, choose
  **Allow all the time**.
* Open **Settings → Alarm readiness check** inside NearYet and fix anything that isn't
  green. Usually this means **Battery → Unrestricted** and **Alarms & reminders →
  Allow**.

## Step 9 — Try it

1. In NearYet’s **Settings** tab, tap **Play test sound** to hear the sound and feel the vibration.
2. On the Home screen, tap **Where to?**, search for a place, set the radius, and tap
   **Start alarm**.
3. For a real test, set an alarm about 1 km away, lock the phone and walk or ride
   there. `docs/TESTING.md` has a full checklist.

---

## Optional — Developer mode (see code changes live on your phone)

Only needed if you want to change the code and see the result immediately, or use the
built-in location simulator.

1. Build the developer version of the app, then install it on the phone as in step 7.
   It appears as **NearYet (Dev)**.

```bash
npx eas-cli@latest build --profile development --platform android
```

2. Start the development server in the Codespace:

```bash
APP_VARIANT=development npx expo start --dev-client --tunnel
```

If it asks to install `@expo/ngrok`, answer **y**. After a moment a QR code appears.

3. Open **NearYet (Dev)** on the phone and scan the QR code (or tap
   *Enter URL manually* and type the `exp+...` address shown in the terminal).
4. When you save a file in the Codespace, the app reloads on the phone. The simulator
   is at *Settings → Location simulator (dev)*.
5. To stop the server, click in the terminal and press **Ctrl+C**.

The Codespace must stay open while you use developer mode.

## iPhone

Installing your own app on an iPhone needs the **Apple Developer Program** (paid,
yearly). With that account:

```bash
npx eas-cli@latest device:create
```

Follow the link it gives on your iPhone to register the phone, then build:

```bash
npx eas-cli@latest build --profile preview --platform ios
```

## Common problems

| Problem | Fix |
| --- | --- |
| `npx: command not found` or the Node version is too old | Step 2 (`nvm install 22`, then `nvm use 22`) |
| The Codespace stopped or disappeared | It sleeps after about 30 minutes of no use. Reopen it from https://github.com/codespaces; your files are still there |
| `EAS project not configured` / missing project ID | Step 5: the ID must be pasted in `app.config.ts` and the file saved |
| Alarm didn't ring with the screen locked | Run the readiness check in the app; location must be **Allow all the time** and battery **Unrestricted** |
| Map shows no streets | Streets need internet the first time. The area around an active alarm is saved for offline use while the app is open and online |
| New version doesn't install over the old one / crashes on start | This update adds a native module (expo-network): build a new app with step 6 instead of only restarting the dev server |
