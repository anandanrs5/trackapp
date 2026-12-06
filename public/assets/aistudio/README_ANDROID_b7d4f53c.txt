H2H PAYMENT TRACKER - ANDROID STUDIO PROJECT

This is a native Android wrapper project around the offline payment tracker.
It includes a native WorkManager reminder scheduled every 2 days. Android may delay background work slightly due to battery optimization; this is Android's normal behavior. Notifications require permission on Android 13+.

BUILD APK:
1. Install Android Studio (latest stable) on a Windows/Mac/Linux computer.
2. Open this extracted folder (the one containing settings.gradle) in Android Studio.
3. Allow Gradle sync and install Android SDK Platform 35 if prompted.
4. Select Build > Build Bundle(s) / APK(s) > Build APK(s).
5. The APK will be at app/build/outputs/apk/debug/app-debug.apk.
6. Copy that APK to your Android phone and install it. You may need to allow Install unknown apps for the file manager/browser.

APP FEATURES:
- Add company/customer, work description, amount and date
- Record initial payment and partial payments
- Paid / partially paid / unpaid status
- Automatic outstanding and received totals
- Search, filter, edit and delete
- JSON backup and restore
- Native Android reminder every 2 days for unpaid balances

DATA:
Records are stored locally on the phone. Use the Backup button regularly. Clearing app data or uninstalling can erase records; keep backup files safe.
