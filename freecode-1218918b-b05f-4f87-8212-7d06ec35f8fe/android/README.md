# JARVIS — Android wrapper

This folder is a small native Android app that loads the published JARVIS console in a WebView and adds native speech recognition, text-to-speech and a proper launcher icon. The site URL it opens lives in `app/src/main/res/values/strings.xml` (`app_url`).

The debug APK is for your own phone — it is signed with a local debug key and is not meant for the Play Store.

## Option A — let GitHub build it (no installs needed)

1. Create a new repository on GitHub and upload this whole project (the repository root must contain the `android/` folder and `.github/workflows/android.yml`).
2. Open the repository’s **Actions** tab, select **Build Android APK**, and wait for the green tick (about 3–5 minutes the first time).
3. Open the finished run and download the **jarvis-debug-apk** artifact — it is a ZIP containing `app-debug.apk`.
4. On your Android phone, open the downloaded `app-debug.apk` and allow “Install unknown apps” for your browser or Files app when prompted.

## Option B — Android Studio

1. Install [Android Studio](https://developer.android.com/studio) and open the `android` folder (not the project root).
2. Let Gradle sync finish; if Studio offers to create a Gradle wrapper, accept.
3. Choose **Build → Build App Bundle(s) / APK(s) → Build APK(s)**.
4. Click **locate** in the notification, or find the file at `android/app/build/outputs/apk/debug/app-debug.apk`.
5. Copy that file to your phone and open it to install.

## Option C — command line

Requires JDK 17, the Android SDK (with platform 35) and Gradle 8.9+ on your PATH, with `ANDROID_HOME` pointing at the SDK.

```bash
cd android
gradle assembleDebug
```

The APK is written to `app/build/outputs/apk/debug/app-debug.apk`.

## After installing

Open JARVIS on the phone. It loads the published site, so keep the URL in `strings.xml` up to date if the site moves. To share tasks and notes with your laptop, tap the chain-link icon in the header on either device, create a pairing code, and enter it on the other device.

## Notes

- `minSdk 26` (Android 8.0 and newer).
- Voice input uses Android’s speech recognition service (usually Google’s); spoken replies use the phone’s text-to-speech engine.
- Without a connection the app shows a notice instead of the console; changes already made stay on the device and sync when you are back online.
