import JSZip from 'jszip';
import type { PaymentRecord } from '../types';

const ROOT_BUILD_GRADLE = `plugins {
    id 'com.android.application' version '8.7.3' apply false
    id 'org.jetbrains.kotlin.android' version '2.0.21' apply false
}
`;

const ROOT_GRADLE_PROPERTIES = `org.gradle.jvmargs=-Xmx2048m -Dfile.encoding=UTF-8
android.useAndroidX=true
kotlin.code.style=official
`;

const ROOT_SETTINGS_GRADLE = `pluginManagement { repositories { google(); mavenCentral(); gradlePluginPortal() } }
dependencyResolutionManagement { repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS); repositories { google(); mavenCentral() } }
rootProject.name = 'H2HPaymentTracker'
include ':app'
`;

const README_ANDROID = `H2H PAYMENT TRACKER - ANDROID STUDIO PROJECT

This is a native Android wrapper project around the offline payment tracker.
It includes a native WorkManager reminder scheduled every 2 days. Android may delay background work slightly due to battery optimization; this is Android's normal behavior. Notifications require permission on Android 13+.

OPTION 1 — BUILD APK IN ANDROID STUDIO (LOCAL):
1. Install Android Studio (latest stable) on a Windows/Mac/Linux computer.
2. Open this extracted folder (the one containing settings.gradle) in Android Studio.
3. Allow Gradle sync and install Android SDK Platform 35 if prompted.
4. Select Build > Build Bundle(s) / APK(s) > Build APK(s).
5. The APK will be at app/build/outputs/apk/debug/app-debug.apk.
6. Copy that APK to your Android phone and install it. You may need to allow Install unknown apps for the file manager/browser.

OPTION 2 — BUILD APK IN THE CLOUD (NO ANDROID STUDIO NEEDED):
1. Create a new repository on GitHub (public or private).
2. Upload all files from this extracted folder (including .github/workflows/build-apk.yml).
3. Open the "Actions" tab in GitHub and run "Build Android APK" (or wait for the automatic push build).
4. Download the "H2HPaymentTracker-debug-apk" artifact ZIP, extract app-debug.apk, and install it on your Android phone.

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
`;

const APP_BUILD_GRADLE = `plugins {
    id 'com.android.application'
    id 'org.jetbrains.kotlin.android'
}

android {
    namespace 'com.h2h.paymenttracker'
    compileSdk 35

    defaultConfig {
        applicationId "com.h2h.paymenttracker"
        minSdk 24
        targetSdk 35
        versionCode 1
        versionName "1.0.0"
    }

    buildTypes {
        release {
            minifyEnabled false
            proguardFiles getDefaultProguardFile('proguard-android-optimize.txt'), 'proguard-rules.pro'
        }
    }

    compileOptions {
        sourceCompatibility JavaVersion.VERSION_17
        targetCompatibility JavaVersion.VERSION_17
    }

    kotlinOptions {
        jvmTarget = '17'
    }
}

dependencies {
    implementation 'androidx.core:core-ktx:1.15.0'
    implementation 'androidx.appcompat:appcompat:1.7.0'
    implementation 'com.google.android.material:material:1.12.0'
    implementation 'androidx.work:work-runtime-ktx:2.10.0'
}
`;

const ANDROID_MANIFEST = `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android">

    <uses-permission android:name="android.permission.POST_NOTIFICATIONS" />
    <uses-permission android:name="android.permission.RECEIVE_BOOT_COMPLETED" />

    <application
        android:allowBackup="true"
        android:icon="@mipmap/ic_launcher"
        android:label="@string/app_name"
        android:roundIcon="@mipmap/ic_launcher"
        android:supportsRtl="true"
        android:theme="@style/Theme.H2HPaymentTracker">

        <activity
            android:name=".MainActivity"
            android:configChanges="orientation|screenSize|keyboardHidden"
            android:exported="true">
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>
        </activity>

    </application>
</manifest>
`;

const MAIN_ACTIVITY_KT = `package com.h2h.paymenttracker

import android.Manifest
import android.annotation.SuppressLint
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Environment
import android.provider.MediaStore
import android.webkit.JavascriptInterface
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Toast
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import java.io.File
import java.io.FileOutputStream
import java.util.concurrent.TimeUnit

class MainActivity : AppCompatActivity() {

    private lateinit var webView: WebView
    private var filePathCallback: ValueCallback<Array<Uri>>? = null

    private val fileChooserLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { result ->
        val callback = filePathCallback
        filePathCallback = null
        if (callback == null) return@registerForActivityResult

        val uri = result.data?.data
        if (result.resultCode == RESULT_OK && uri != null) {
            callback.onReceiveValue(arrayOf(uri))
        } else {
            callback.onReceiveValue(null)
        }
    }

    private val notificationPermissionLauncher = registerForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { /* Permission result handled gracefully by ReminderWorker */ }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        webView = WebView(this)
        setContentView(webView)

        val settings: WebSettings = webView.settings
        settings.javaScriptEnabled = true
        settings.domStorageEnabled = true
        settings.databaseEnabled = true
        settings.allowFileAccess = true
        settings.allowContentAccess = true
        settings.cacheMode = WebSettings.LOAD_DEFAULT

        webView.webViewClient = WebViewClient()
        webView.webChromeClient = object : WebChromeClient() {
            override fun onShowFileChooser(
                webView: WebView?,
                callback: ValueCallback<Array<Uri>>?,
                fileChooserParams: FileChooserParams?
            ): Boolean {
                filePathCallback?.onReceiveValue(null)
                filePathCallback = callback
                val intent = Intent(Intent.ACTION_GET_CONTENT).apply {
                    addCategory(Intent.CATEGORY_OPENABLE)
                    type = "*/*"
                    putExtra(Intent.EXTRA_MIME_TYPES, arrayOf("application/json", "text/plain"))
                }
                fileChooserLauncher.launch(Intent.createChooser(intent, "Select JSON Backup"))
                return true
            }
        }

        webView.addJavascriptInterface(AndroidBridge(this), "AndroidBridge")
        webView.loadUrl("file:///android_asset/index.html")

        requestNotificationPermissionIfNeeded()
        scheduleUnpaidReminder()
    }

    private fun requestNotificationPermissionIfNeeded() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            val granted = ContextCompat.checkSelfPermission(
                this,
                Manifest.permission.POST_NOTIFICATIONS
            ) == PackageManager.PERMISSION_GRANTED
            if (!granted) {
                notificationPermissionLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
            }
        }
    }

    private fun scheduleUnpaidReminder() {
        val workRequest = PeriodicWorkRequestBuilder<ReminderWorker>(2, TimeUnit.DAYS)
            .build()
        WorkManager.getInstance(applicationContext).enqueueUniquePeriodicWork(
            "H2HUnpaidBalanceReminder",
            ExistingPeriodicWorkPolicy.KEEP,
            workRequest
        )
    }

    @Deprecated("Deprecated in Java")
    override fun onBackPressed() {
        if (webView.canGoBack()) {
            webView.goBack()
        } else {
            super.onBackPressed()
        }
    }

    private class AndroidBridge(private val context: Context) {

        @JavascriptInterface
        fun syncUnpaidSummary(unpaidCount: Int, outstandingTotal: String) {
            val prefs = context.getSharedPreferences(ReminderWorker.PREFS_NAME, Context.MODE_PRIVATE)
            prefs.edit()
                .putInt(ReminderWorker.KEY_UNPAID_COUNT, unpaidCount)
                .putString(ReminderWorker.KEY_OUTSTANDING_TOTAL, outstandingTotal)
                .apply()
        }

        @JavascriptInterface
        fun exportBackupJson(fileName: String, jsonContent: String): Boolean {
            return try {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    val values = ContentValues().apply {
                        put(MediaStore.Downloads.DISPLAY_NAME, fileName)
                        put(MediaStore.Downloads.MIME_TYPE, "application/json")
                        put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS)
                    }
                    val uri = context.contentResolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values)
                        ?: return false
                    context.contentResolver.openOutputStream(uri)?.use { stream ->
                        stream.write(jsonContent.toByteArray(Charsets.UTF_8))
                    }
                } else {
                    val dir = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS)
                    if (!dir.exists()) dir.mkdirs()
                    FileOutputStream(File(dir, fileName)).use { stream ->
                        stream.write(jsonContent.toByteArray(Charsets.UTF_8))
                    }
                }
                Toast.makeText(context, "Saved backup to Downloads/$fileName", Toast.LENGTH_LONG).show()
                true
            } catch (e: Exception) {
                Toast.makeText(context, "Backup failed: \${e.message}", Toast.LENGTH_LONG).show()
                false
            }
        }
    }
}
`;

const REMINDER_WORKER_KT = `package com.h2h.paymenttracker

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import androidx.work.Worker
import androidx.work.WorkerParameters

class ReminderWorker(
    appContext: Context,
    workerParams: WorkerParameters
) : Worker(appContext, workerParams) {

    override fun doWork(): Result {
        val prefs = applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val unpaidCount = prefs.getInt(KEY_UNPAID_COUNT, 0)
        val outstandingTotal = prefs.getString(KEY_OUTSTANDING_TOTAL, "0") ?: "0"

        if (unpaidCount <= 0) {
            return Result.success()
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            val granted = ContextCompat.checkSelfPermission(
                applicationContext,
                Manifest.permission.POST_NOTIFICATIONS
            ) == PackageManager.PERMISSION_GRANTED
            if (!granted) {
                return Result.success()
            }
        }

        createNotificationChannel()

        val intent = Intent(applicationContext, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TASK
        }
        val pendingIntent = PendingIntent.getActivity(
            applicationContext,
            0,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val accountLabel = if (unpaidCount == 1) "account" else "accounts"
        val notification = NotificationCompat.Builder(applicationContext, CHANNEL_ID)
            .setSmallIcon(android.R.drawable.ic_dialog_info)
            .setContentTitle("H2H Payment Reminder")
            .setContentText("$unpaidCount unpaid $accountLabel remaining ($outstandingTotal outstanding).")
            .setPriority(NotificationCompat.PRIORITY_DEFAULT)
            .setContentIntent(pendingIntent)
            .setAutoCancel(true)
            .build()

        NotificationManagerCompat.from(applicationContext).notify(NOTIFICATION_ID, notification)
        return Result.success()
    }

    private fun createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(
                CHANNEL_ID,
                "Payment Reminders",
                NotificationManager.IMPORTANCE_DEFAULT
            ).apply {
                description = "Periodic reminders every 2 days for unpaid balances."
            }
            val manager = applicationContext.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            manager.createNotificationChannel(channel)
        }
    }

    companion object {
        const val PREFS_NAME = "h2h_payment_tracker_prefs"
        const val KEY_UNPAID_COUNT = "unpaid_count"
        const val KEY_OUTSTANDING_TOTAL = "outstanding_total"
        private const val CHANNEL_ID = "h2h_payment_reminders"
        private const val NOTIFICATION_ID = 2048
    }
}
`;

const STRINGS_XML = `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <string name="app_name">H2H Payment Tracker</string>
</resources>
`;

const THEMES_XML = `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <style name="Theme.H2HPaymentTracker" parent="Theme.Material3.DayNight.NoActionBar">
        <item name="android:statusBarColor">#0F172A</item>
        <item name="android:navigationBarColor">#F8FAFC</item>
    </style>
</resources>
`;

const IC_LAUNCHER_BG = `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="108dp"
    android:height="108dp"
    android:viewportWidth="108"
    android:viewportHeight="108">
    <path
        android:fillColor="#0F172A"
        android:pathData="M0,0h108v108h-108z" />
</vector>
`;

const IC_LAUNCHER_FG = `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="108dp"
    android:height="108dp"
    android:viewportWidth="108"
    android:viewportHeight="108">
    <path
        android:fillColor="#F8FAFC"
        android:pathData="M30,34h9v16h13v-16h9v40h-9v-16h-13v16h-9z" />
    <path
        android:fillColor="#0EA5E9"
        android:pathData="M66,34h12v20c0,11 -7,20 -18,20h-2v-8h2c6,0 9,-4 9,-12v-12h-3z" />
    <path
        android:fillColor="#16A34A"
        android:pathData="M73,70m-5,0a5,5 0,1 1,10 0a5,5 0,1 1,-10 0" />
</vector>
`;

const IC_LAUNCHER_ADAPTIVE = `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@drawable/ic_launcher_background" />
    <foreground android:drawable="@drawable/ic_launcher_foreground" />
</adaptive-icon>
`;

const GITHUB_ACTIONS_WORKFLOW = `name: Build Android APK

on:
  push:
    branches: [ main, master ]
  workflow_dispatch:

jobs:
  build-apk:
    runs-on: ubuntu-latest

    steps:
      - name: Checkout repository
        uses: actions/checkout@v4

      - name: Set up JDK 17
        uses: actions/setup-java@v4
        with:
          distribution: 'temurin'
          java-version: '17'

      - name: Set up Gradle
        uses: gradle/actions/setup-gradle@v4
        with:
          gradle-version: '8.10.2'

      - name: Build Debug APK
        run: gradle assembleDebug --stacktrace

      - name: Upload APK artifact
        uses: actions/upload-artifact@v4
        with:
          name: H2HPaymentTracker-debug-apk
          path: app/build/outputs/apk/debug/app-debug.apk
          retention-days: 30
`;

function buildStandaloneOfflineHtml(seedRecords: PaymentRecord[], currency: string): string {
  const safeSeed = JSON.stringify(seedRecords).replace(/</g, '\\u003c');
  const safeCurrency = JSON.stringify(currency).replace(/</g, '\\u003c');

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
  <title>H2H Payment Tracker</title>
  <style>
    :root { --bg: #F8FAFC; --card: #FFFFFF; --ink: #0F172A; --muted: #64748B; --line: #E2E8F0; --red: #BE123C; --green: #15803D; --amber: #B45309; }
    * { box-sizing: border-box; font-family: system-ui, -apple-system, sans-serif; }
    body { margin: 0; background: var(--bg); color: var(--ink); padding-bottom: 84px; }
    header { position: sticky; top: 0; z-index: 10; background: #0F172A; color: #fff; padding: 14px 16px; display: flex; align-items: center; justify-content: space-between; }
    header h1 { margin: 0; font-size: 17px; font-weight: 700; }
    .btn { border: 0; border-radius: 8px; padding: 10px 14px; font-size: 13px; font-weight: 600; cursor: pointer; }
    .btn-primary { background: #0F172A; color: #fff; }
    .btn-light { background: #fff; color: #0F172A; border: 1px solid var(--line); }
    .btn-header { background: #fff; color: #0F172A; padding: 8px 12px; }
    .wrap { max-width: 720px; margin: 0 auto; padding: 14px; }
    .summary { display: grid; grid-template-columns: repeat(2, 1fr); background: var(--card); border: 1px solid var(--line); border-radius: 14px; overflow: hidden; margin-bottom: 14px; }
    .stat { padding: 12px 14px; border-right: 1px solid var(--line); border-bottom: 1px solid var(--line); }
    .stat:nth-child(even) { border-right: 0; }
    .stat:nth-child(n+3) { border-bottom: 0; }
    .stat small { color: var(--muted); font-size: 11px; display: block; }
    .stat strong { font-size: 18px; font-variant-numeric: tabular-nums; display: block; margin-top: 4px; }
    .controls { display: flex; flex-direction: column; gap: 10px; margin-bottom: 14px; }
    input, textarea, select { width: 100%; padding: 11px 12px; border: 1px solid #CBD5E1; border-radius: 8px; font-size: 14px; background: #fff; }
    .tabs { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; background: #E2E8F0; padding: 4px; border-radius: 10px; }
    .tabs button { border: 0; background: transparent; padding: 8px 4px; border-radius: 7px; font-size: 12px; font-weight: 600; color: #475569; cursor: pointer; }
    .tabs button.active { background: #fff; color: var(--ink); }
    .list { background: var(--card); border: 1px solid var(--line); border-radius: 14px; overflow: hidden; }
    .row { padding: 14px; border-bottom: 1px solid var(--line); }
    .row:last-child { border-bottom: 0; }
    .row-top { display: flex; justify-content: space-between; gap: 12px; }
    .company { font-weight: 700; font-size: 15px; }
    .desc { color: var(--muted); font-size: 13px; margin-top: 2px; }
    .meta { font-size: 12px; margin-top: 6px; color: var(--muted); }
    .status-paid { color: var(--green); font-weight: 600; }
    .status-partial { color: var(--amber); font-weight: 600; }
    .status-unpaid { color: var(--red); font-weight: 600; }
    .amt { text-align: right; font-variant-numeric: tabular-nums; }
    .amt strong { font-size: 15px; display: block; }
    .amt small { font-size: 11px; color: var(--muted); }
    .actions { display: flex; gap: 8px; margin-top: 10px; }
    .actions .btn { flex: 1; padding: 9px 10px; font-size: 12px; }
    .backup-bar { display: flex; gap: 8px; margin-top: 14px; }
    .backup-bar .btn { flex: 1; }
    .modal-bg { position: fixed; inset: 0; background: rgba(15,23,42,.55); display: none; align-items: flex-end; justify-content: center; z-index: 30; }
    .modal-bg.open { display: flex; }
    .modal { width: 100%; max-width: 520px; background: #fff; border-radius: 20px 20px 0 0; padding: 18px; max-height: 90vh; overflow-y: auto; }
    .modal h2 { margin: 0 0 12px; font-size: 17px; }
    .field { margin-bottom: 12px; }
    .field label { display: block; font-size: 12px; font-weight: 600; color: #334155; margin-bottom: 4px; }
    .empty { padding: 32px 16px; text-align: center; color: var(--muted); font-size: 14px; }
  </style>
</head>
<body>
  <header>
    <h1>H2H Payment Tracker</h1>
    <button class="btn btn-header" onclick="openRecordModal()">+ Add Record</button>
  </header>

  <main class="wrap">
    <section class="summary">
      <div class="stat"><small>Outstanding</small><strong id="sum-out" style="color:var(--red)">0</strong></div>
      <div class="stat"><small>Received</small><strong id="sum-rec" style="color:var(--green)">0</strong></div>
      <div class="stat"><small>Total Billed</small><strong id="sum-bill">0</strong></div>
      <div class="stat"><small>Open Accounts</small><strong id="sum-open">0</strong></div>
    </section>

    <section class="controls">
      <input id="search" type="search" placeholder="Search company, customer, or work..." oninput="render()" />
      <div class="tabs">
        <button id="f-all" class="active" onclick="setFilter('all')">All</button>
        <button id="f-unpaid" onclick="setFilter('unpaid')">Unpaid</button>
        <button id="f-partial" onclick="setFilter('partial')">Partial</button>
        <button id="f-paid" onclick="setFilter('paid')">Paid</button>
      </div>
    </section>

    <section id="list" class="list"></section>

    <section class="backup-bar">
      <button class="btn btn-light" onclick="exportBackup()">Backup JSON</button>
      <button class="btn btn-light" onclick="document.getElementById('restoreFile').click()">Restore JSON</button>
      <input id="restoreFile" type="file" accept=".json,application/json" style="display:none" onchange="importBackup(event)" />
    </section>
  </main>

  <div id="recordModal" class="modal-bg" onclick="if(event.target===this)closeModals()">
    <div class="modal">
      <h2 id="modalTitle">New Payment Record</h2>
      <input type="hidden" id="recId" />
      <div class="field"><label>Company / Customer</label><input id="recCompany" /></div>
      <div class="field"><label>Work Description</label><textarea id="recDesc" rows="2"></textarea></div>
      <div class="field"><label>Total Amount</label><input id="recTotal" type="number" step="0.01" /></div>
      <div class="field"><label>Date</label><input id="recDate" type="date" /></div>
      <div class="field" id="initPayWrap"><label>Initial Payment (optional)</label><input id="recInit" type="number" step="0.01" /></div>
      <div class="actions">
        <button class="btn btn-light" onclick="closeModals()">Cancel</button>
        <button class="btn btn-primary" onclick="saveRecord()">Save Record</button>
      </div>
    </div>
  </div>

  <div id="payModal" class="modal-bg" onclick="if(event.target===this)closeModals()">
    <div class="modal">
      <h2>Record Payment</h2>
      <p id="paySubtitle" style="margin:0 0 12px;font-size:13px;color:var(--muted)"></p>
      <input type="hidden" id="payRecId" />
      <div class="field"><label>Payment Amount</label><input id="payAmt" type="number" step="0.01" /></div>
      <div class="field"><label>Payment Date</label><input id="payDate" type="date" /></div>
      <div class="field"><label>Note (UPI, Cash, Bank)</label><input id="payNote" /></div>
      <div class="actions">
        <button class="btn btn-light" onclick="closeModals()">Cancel</button>
        <button class="btn btn-primary" onclick="savePayment()">Save Payment</button>
      </div>
    </div>
  </div>

  <script>
    const KEY = 'h2h_payment_tracker_records_v1';
    const CURRENCY = ${safeCurrency};
    const SEED = ${safeSeed};
    let filter = 'all';

    function todayISO() {
      const d = new Date();
      return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    }
    function load() {
      try {
        const raw = localStorage.getItem(KEY);
        if (raw) return JSON.parse(raw);
        if (SEED.length) { localStorage.setItem(KEY, JSON.stringify(SEED)); return SEED; }
        return [];
      } catch (e) { return []; }
    }
    function paidOf(r) { return (r.payments || []).reduce((s, p) => s + Number(p.amount || 0), 0); }
    function outOf(r) { return Math.max(0, Number(r.totalAmount || 0) - paidOf(r)); }
    function statusOf(r) {
      const p = paidOf(r);
      if (r.totalAmount > 0 && p >= r.totalAmount - 0.005) return 'paid';
      return p > 0 ? 'partial' : 'unpaid';
    }
    function fmt(n) { return CURRENCY + Number(n || 0).toLocaleString(undefined, { maximumFractionDigits: 2 }); }
    function save(list) {
      localStorage.setItem(KEY, JSON.stringify(list));
      const open = list.filter(r => statusOf(r) !== 'paid');
      const totalOut = open.reduce((s, r) => s + outOf(r), 0);
      if (window.AndroidBridge && window.AndroidBridge.syncUnpaidSummary) {
        window.AndroidBridge.syncUnpaidSummary(open.length, fmt(totalOut));
      }
    }
    function setFilter(f) {
      filter = f;
      ['all','unpaid','partial','paid'].forEach(id => {
        document.getElementById('f-' + id).classList.toggle('active', id === f);
      });
      render();
    }
    function render() {
      const list = load();
      let billed = 0, rec = 0, out = 0, openCount = 0;
      list.forEach(r => {
        billed += Number(r.totalAmount || 0);
        rec += paidOf(r);
        out += outOf(r);
        if (statusOf(r) !== 'paid') openCount++;
      });
      document.getElementById('sum-out').textContent = fmt(out);
      document.getElementById('sum-rec').textContent = fmt(rec);
      document.getElementById('sum-bill').textContent = fmt(billed);
      document.getElementById('sum-open').textContent = String(openCount);

      if (window.AndroidBridge && window.AndroidBridge.syncUnpaidSummary) {
        window.AndroidBridge.syncUnpaidSummary(openCount, fmt(out));
      }

      const q = (document.getElementById('search').value || '').trim().toLowerCase();
      const shown = list.filter(r => {
        if (filter !== 'all' && statusOf(r) !== filter) return false;
        if (!q) return true;
        return (r.company || '').toLowerCase().includes(q) || (r.description || '').toLowerCase().includes(q);
      }).sort((a, b) => (b.date || '').localeCompare(a.date || ''));

      const el = document.getElementById('list');
      if (!shown.length) {
        el.innerHTML = '<div class="empty">No payment records found. Tap "+ Add Record" to create one.</div>';
        return;
      }
      el.innerHTML = shown.map(r => {
        const st = statusOf(r);
        const stLabel = st === 'paid' ? 'Paid' : st === 'partial' ? 'Partially paid' : 'Unpaid';
        const o = outOf(r);
        const p = paidOf(r);
        return '<div class="row"><div class="row-top"><div>' +
          '<div class="company">' + esc(r.company) + '</div>' +
          '<div class="desc">' + esc(r.description) + '</div>' +
          '<div class="meta"><span class="status-' + st + '">' + stLabel + '</span> · ' + esc(r.date) + '</div>' +
          '</div><div class="amt"><strong style="color:' + (o > 0 ? 'var(--red)' : 'var(--green)') + '">' + fmt(o > 0 ? o : r.totalAmount) + '</strong>' +
          '<small>' + fmt(p) + ' / ' + fmt(r.totalAmount) + '</small></div></div>' +
          '<div class="actions">' +
          (st !== 'paid' ? '<button class="btn btn-primary" onclick="openPayModal(\\'' + r.id + '\\')">Pay</button>' : '') +
          '<button class="btn btn-light" onclick="openRecordModal(\\'' + r.id + '\\')">Edit</button>' +
          '<button class="btn btn-light" onclick="deleteRecord(\\'' + r.id + '\\')">Delete</button>' +
          '</div></div>';
      }).join('');
    }
    function esc(s) { return String(s || '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
    function closeModals() {
      document.getElementById('recordModal').classList.remove('open');
      document.getElementById('payModal').classList.remove('open');
    }
    function openRecordModal(id) {
      const list = load();
      const rec = id ? list.find(r => r.id === id) : null;
      document.getElementById('modalTitle').textContent = rec ? 'Edit Payment Record' : 'New Payment Record';
      document.getElementById('recId').value = rec ? rec.id : '';
      document.getElementById('recCompany').value = rec ? rec.company : '';
      document.getElementById('recDesc').value = rec ? rec.description : '';
      document.getElementById('recTotal').value = rec ? rec.totalAmount : '';
      document.getElementById('recDate').value = rec ? rec.date : todayISO();
      document.getElementById('recInit').value = '';
      document.getElementById('initPayWrap').style.display = rec ? 'none' : 'block';
      document.getElementById('recordModal').classList.add('open');
    }
    function saveRecord() {
      const id = document.getElementById('recId').value;
      const company = document.getElementById('recCompany').value.trim();
      const description = document.getElementById('recDesc').value.trim() || 'General work';
      const totalAmount = Number(document.getElementById('recTotal').value);
      const date = document.getElementById('recDate').value || todayISO();
      const initPay = Number(document.getElementById('recInit').value || 0);
      if (!company || !(totalAmount > 0)) return;
      const list = load();
      const now = new Date().toISOString();
      if (id) {
        const idx = list.findIndex(r => r.id === id);
        if (idx >= 0) {
          list[idx] = { ...list[idx], company, description, totalAmount, date, updatedAt: now };
        }
      } else {
        const payments = initPay > 0 ? [{ id: String(Date.now()), amount: Math.min(initPay, totalAmount), date, note: 'Initial payment' }] : [];
        list.unshift({ id: String(Date.now()), company, description, totalAmount, date, payments, createdAt: now, updatedAt: now });
      }
      save(list);
      closeModals();
      render();
    }
    function openPayModal(id) {
      const rec = load().find(r => r.id === id);
      if (!rec) return;
      document.getElementById('payRecId').value = rec.id;
      document.getElementById('paySubtitle').textContent = rec.company + ' — Remaining: ' + fmt(outOf(rec));
      document.getElementById('payAmt').value = outOf(rec);
      document.getElementById('payDate').value = todayISO();
      document.getElementById('payNote').value = '';
      document.getElementById('payModal').classList.add('open');
    }
    function savePayment() {
      const id = document.getElementById('payRecId').value;
      const amount = Number(document.getElementById('payAmt').value);
      const date = document.getElementById('payDate').value || todayISO();
      const note = document.getElementById('payNote').value.trim();
      if (!(amount > 0)) return;
      const list = load();
      const rec = list.find(r => r.id === id);
      if (!rec) return;
      rec.payments = rec.payments || [];
      rec.payments.push({ id: String(Date.now()), amount: Math.min(amount, outOf(rec)), date, note });
      rec.updatedAt = new Date().toISOString();
      save(list);
      closeModals();
      render();
    }
    function deleteRecord(id) {
      save(load().filter(r => r.id !== id));
      render();
    }
    function exportBackup() {
      const payload = JSON.stringify({ app: 'H2HPaymentTracker', version: 1, exportedAt: new Date().toISOString(), records: load() }, null, 2);
      const fileName = 'h2h-payment-backup-' + todayISO() + '.json';
      if (window.AndroidBridge && window.AndroidBridge.exportBackupJson) {
        window.AndroidBridge.exportBackupJson(fileName, payload);
        return;
      }
      const blob = new Blob([payload], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = fileName;
      a.click();
    }
    function importBackup(e) {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = function() {
        try {
          const parsed = JSON.parse(String(reader.result || '{}'));
          const records = Array.isArray(parsed) ? parsed : parsed.records;
          if (Array.isArray(records)) { save(records); render(); }
        } catch (err) {}
      };
      reader.readAsText(file);
    }
    render();
  </script>
</body>
</html>
`;
}

export async function downloadAndroidStudioProjectZip(options: {
  includeCurrentRecords: boolean;
  records: PaymentRecord[];
  currency: string;
}): Promise<void> {
  const zip = new JSZip();
  const root = zip.folder('H2HPaymentTracker')!;

  // Original uploaded root files preserved intact
  root.file('build.gradle', ROOT_BUILD_GRADLE);
  root.file('gradle.properties', ROOT_GRADLE_PROPERTIES);
  root.file('settings.gradle', ROOT_SETTINGS_GRADLE);
  root.file('README_ANDROID.txt', README_ANDROID);

  // Cloud APK build workflow (GitHub Actions)
  root.file('.github/workflows/build-apk.yml', GITHUB_ACTIONS_WORKFLOW);

  // Complete missing :app Android module
  root.file('app/build.gradle', APP_BUILD_GRADLE);
  root.file('app/proguard-rules.pro', '# Keep AndroidBridge JS interface methods\n-keepclassmembers class * {\n    @android.webkit.JavascriptInterface <methods>;\n}\n');
  root.file('app/src/main/AndroidManifest.xml', ANDROID_MANIFEST);
  root.file('app/src/main/java/com/h2h/paymenttracker/MainActivity.kt', MAIN_ACTIVITY_KT);
  root.file('app/src/main/java/com/h2h/paymenttracker/ReminderWorker.kt', REMINDER_WORKER_KT);
  root.file('app/src/main/res/values/strings.xml', STRINGS_XML);
  root.file('app/src/main/res/values/themes.xml', THEMES_XML);
  root.file('app/src/main/res/drawable/ic_launcher_background.xml', IC_LAUNCHER_BG);
  root.file('app/src/main/res/drawable/ic_launcher_foreground.xml', IC_LAUNCHER_FG);
  root.file('app/src/main/res/mipmap-anydpi-v26/ic_launcher.xml', IC_LAUNCHER_ADAPTIVE);
  root.file(
    'app/src/main/assets/index.html',
    buildStandaloneOfflineHtml(
      options.includeCurrentRecords ? options.records : [],
      options.currency
    )
  );

  const blob = await zip.generateAsync({ type: 'blob' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = 'H2HPaymentTracker-AndroidStudio.zip';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
