import React, { useState } from 'react';
import { Check, Copy, Download, FolderArchive, Smartphone } from 'lucide-react';
import type { PaymentRecord } from '../types';
import { downloadAndroidStudioProjectZip } from '../lib/androidProjectZip';
import { PWAInstallButton } from './PWAInstallButton';

interface AndroidApkViewProps {
  records: PaymentRecord[];
  currency: string;
}

const INCLUDED_FILES = [
  { path: 'build.gradle', note: 'Your uploaded root Gradle config (AGP 8.7.3, Kotlin 2.0.21)' },
  { path: 'gradle.properties', note: 'Your uploaded AndroidX & JVM properties' },
  { path: 'settings.gradle', note: 'Your uploaded H2HPaymentTracker root module config' },
  { path: 'README_ANDROID.txt', note: 'Build guide for Android Studio & GitHub cloud APK' },
  { path: 'app/build.gradle', note: 'Complete Android SDK 35 + WorkManager 2.10.0 module' },
  { path: 'app/src/main/AndroidManifest.xml', note: 'Permissions for Android 13+ notifications & boot' },
  { path: 'app/src/main/java/.../MainActivity.kt', note: 'Offline WebView, JSON backup bridge & file picker' },
  { path: 'app/src/main/java/.../ReminderWorker.kt', note: 'Native 2-day WorkManager unpaid balance reminder' },
  { path: 'app/src/main/assets/index.html', note: 'Self-contained offline H2H Payment Tracker app' },
  { path: '.github/workflows/build-apk.yml', note: 'One-click cloud APK build via GitHub Actions' },
];

export const AndroidApkView: React.FC<AndroidApkViewProps> = ({ records, currency }) => {
  const [includeRecords, setIncludeRecords] = useState(true);
  const [downloading, setDownloading] = useState(false);
  const [downloaded, setDownloaded] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);

  const currentUrl = typeof window !== 'undefined' ? window.location.origin : '';

  const handleDownloadZip = async () => {
    setDownloading(true);
    try {
      await downloadAndroidStudioProjectZip({
        includeCurrentRecords: includeRecords,
        records,
        currency,
      });
      setDownloaded(true);
      setTimeout(() => setDownloaded(false), 3500);
    } finally {
      setDownloading(false);
    }
  };

  const handleCopyUrl = async () => {
    if (!currentUrl) return;
    try {
      await navigator.clipboard.writeText(currentUrl);
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 2000);
    } catch {
      // Clipboard blocked
    }
  };

  return (
    <div className="space-y-6">
      {/* Honest explanation + overview */}
      <section className="bg-white border border-slate-200 rounded-2xl p-6">
        <h1 className="text-xl sm:text-2xl font-semibold text-slate-900 tracking-tight text-balance">
          Get H2H Payment Tracker on Android
        </h1>
        <p className="mt-2 text-sm text-slate-600 max-w-3xl leading-relaxed">
          A compiled <code className="font-mono text-xs bg-slate-100 px-1.5 py-0.5 rounded text-slate-800">.apk</code> binary cannot be compiled directly inside this web browser workspace (Java and the Android SDK are not installed here, and only the 4 root Gradle files were uploaded without the <code className="font-mono text-xs bg-slate-100 px-1.5 py-0.5 rounded text-slate-800">app/</code> folder). Use either option below to install right now or compile your APK cleanly.
        </p>
      </section>

      {/* Two primary actionable paths */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
        {/* Path 1: Instant Android PWA Install */}
        <section className="bg-white border border-slate-200 rounded-2xl p-6 flex flex-col justify-between gap-6">
          <div>
            <p className="text-xs font-medium text-slate-500">Option 1 · Fastest (No PC needed)</p>
            <h2 className="mt-1 text-lg font-semibold text-slate-900">
              Install Offline App Directly on Android
            </h2>
            <p className="mt-2 text-sm text-slate-600 leading-relaxed">
              This app is configured as an installable offline Progressive Web App. Open it in Chrome on your Android phone and tap Install to place <strong>H2H Pay</strong> on your home screen with offline caching and local storage.
            </p>

            {currentUrl && (
              <div className="mt-4 flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                <Smartphone className="w-4 h-4 text-slate-500 shrink-0" />
                <span className="text-xs font-mono text-slate-700 truncate flex-1">{currentUrl}</span>
                <button
                  type="button"
                  onClick={() => void handleCopyUrl()}
                  className="inline-flex items-center gap-1 min-h-[34px] px-2.5 rounded-md bg-white border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-100 transition-colors shrink-0 cursor-pointer"
                >
                  {copiedUrl ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedUrl ? 'Copied' : 'Copy URL'}</span>
                </button>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <PWAInstallButton variant="primary" showFallbackTrigger />
          </div>
        </section>

        {/* Path 2: Complete Android Studio Project ZIP + GitHub Cloud APK */}
        <section className="bg-white border border-slate-200 rounded-2xl p-6 flex flex-col justify-between gap-6">
          <div>
            <p className="text-xs font-medium text-slate-500">Option 2 · Native APK with 2-Day WorkManager</p>
            <h2 className="mt-1 text-lg font-semibold text-slate-900">
              Download Complete Android Project (.zip)
            </h2>
            <p className="mt-2 text-sm text-slate-600 leading-relaxed">
              Downloads a complete, build-ready Android Studio project combining your uploaded Gradle files with the reconstructed <code className="font-mono text-xs bg-slate-100 px-1 py-0.5 rounded">app/</code> module, Kotlin 2-day WorkManager reminder, offline WebView, and a GitHub Actions workflow to build <code className="font-mono text-xs bg-slate-100 px-1 py-0.5 rounded">app-debug.apk</code> in the cloud for free.
            </p>

            <label className="mt-4 flex items-center gap-2.5 text-sm text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={includeRecords}
                onChange={(e) => setIncludeRecords(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-[#0F172A] focus:ring-[#0284C7]"
              />
              <span>
                Bundle my current {records.length} {records.length === 1 ? 'record' : 'records'} inside the Android project
              </span>
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={downloading}
              onClick={() => void handleDownloadZip()}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-lg bg-[#0F172A] text-white text-sm font-medium hover:bg-slate-800 disabled:opacity-60 transition-colors cursor-pointer"
            >
              {downloaded ? (
                <>
                  <Check className="w-4 h-4 text-emerald-400" />
                  <span>ZIP Downloaded</span>
                </>
              ) : (
                <>
                  <FolderArchive className="w-4 h-4" />
                  <span>{downloading ? 'Packaging ZIP...' : 'Download Android Project (.zip)'}</span>
                </>
              )}
            </button>
          </div>
        </section>
      </div>

      {/* Step-by-step APK Build Instructions */}
      <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200">
          <h2 className="text-base font-semibold text-slate-900">How to compile the APK from the ZIP</h2>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
          <div className="p-6">
            <h3 className="text-sm font-semibold text-slate-900">
              01. Build in the cloud with GitHub Actions (No PC tools required)
            </h3>
            <ol className="mt-3 space-y-2 text-sm text-slate-600 list-decimal list-inside">
              <li>Download and extract <code className="font-mono text-xs text-slate-800">H2HPaymentTracker-AndroidStudio.zip</code>.</li>
              <li>Create a new GitHub repository and upload the extracted project files (including <code className="font-mono text-xs text-slate-800">.github/workflows/build-apk.yml</code>).</li>
              <li>Open the <strong>Actions</strong> tab in GitHub — the workflow compiles <code className="font-mono text-xs text-slate-800">app-debug.apk</code> automatically in about 2 minutes.</li>
              <li>Download the <strong>H2HPaymentTracker-debug-apk</strong> artifact directly to your Android phone and install it.</li>
            </ol>
          </div>

          <div className="p-6">
            <h3 className="text-sm font-semibold text-slate-900">
              02. Build locally in Android Studio (Windows / Mac / Linux)
            </h3>
            <ol className="mt-3 space-y-2 text-sm text-slate-600 list-decimal list-inside">
              <li>Install Android Studio and open the extracted <code className="font-mono text-xs text-slate-800">H2HPaymentTracker</code> folder (containing <code className="font-mono text-xs text-slate-800">settings.gradle</code>).</li>
              <li>Allow Gradle sync and install Android SDK Platform 35 if prompted.</li>
              <li>Click <strong>Build &gt; Build Bundle(s) / APK(s) &gt; Build APK(s)</strong>.</li>
              <li>Copy <code className="font-mono text-xs text-slate-800">app/build/outputs/apk/debug/app-debug.apk</code> to your phone and allow <em>Install unknown apps</em>.</li>
            </ol>
          </div>
        </div>
      </section>

      {/* Package contents table */}
      <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <h2 className="text-base font-semibold text-slate-900">Files included in the Android ZIP</h2>
          <button
            type="button"
            disabled={downloading}
            onClick={() => void handleDownloadZip()}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0284C7] hover:text-slate-900 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download ZIP</span>
          </button>
        </div>
        <ul className="divide-y divide-slate-200/80">
          {INCLUDED_FILES.map((file) => (
            <li
              key={file.path}
              className="px-6 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-sm"
            >
              <code className="font-mono text-xs font-medium text-slate-900">{file.path}</code>
              <span className="text-xs text-slate-500">{file.note}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
};
