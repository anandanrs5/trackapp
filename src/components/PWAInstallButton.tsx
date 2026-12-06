import React, { useState } from 'react';
import { Download, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'primary' | 'secondary';
  showFallbackTrigger?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = 'secondary',
  showFallbackTrigger = false,
}) => {
  const { isInstallable, isInstalled, isIOS, isAndroid, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  const buttonClasses =
    variant === 'primary'
      ? 'inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-lg bg-[#0F172A] text-white text-sm font-medium hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer'
      : 'inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-lg border border-slate-300 bg-white text-slate-900 text-sm font-medium hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer';

  if (isInstallable) {
    return (
      <button type="button" onClick={() => void install()} className={buttonClasses}>
        <Download className="w-4 h-4" />
        <span>Install App</span>
      </button>
    );
  }

  if (isIOS || showFallbackTrigger) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowGuide(true)}
          className={buttonClasses}
        >
          <Smartphone className="w-4 h-4" />
          <span>{isIOS ? 'Install on iOS' : 'Install on Phone'}</span>
        </button>

        {showGuide && (
          <div
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/50 backdrop-blur-xs p-4"
            onClick={() => setShowGuide(false)}
          >
            <div
              className="w-full max-w-md rounded-2xl bg-white border border-slate-200 p-6 shadow-xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h3 className="text-lg font-semibold text-slate-900">
                    {isIOS ? 'Install on iPhone or iPad' : 'Install on Android Phone'}
                  </h3>
                  <p className="mt-1 text-sm text-slate-600">
                    Runs full-screen offline and stores records locally on your device.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowGuide(false)}
                  aria-label="Close install instructions"
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {isIOS ? (
                <ol className="mt-4 space-y-2.5 text-sm text-slate-700 list-decimal list-inside">
                  <li>Open this app in Safari on your iPhone or iPad.</li>
                  <li>Tap the <strong>Share</strong> icon in the bottom toolbar.</li>
                  <li>Scroll down and tap <strong>Add to Home Screen</strong>.</li>
                  <li>Tap <strong>Add</strong> to launch H2H Pay like a native app.</li>
                </ol>
              ) : (
                <ol className="mt-4 space-y-2.5 text-sm text-slate-700 list-decimal list-inside">
                  <li>
                    Open this app&apos;s URL directly in <strong>Google Chrome</strong> on your
                    {isAndroid ? ' ' : ' Android '}phone (outside an embedded preview frame).
                  </li>
                  <li>
                    Tap the <strong>three-dot menu</strong> in the top-right corner of Chrome.
                  </li>
                  <li>
                    Tap <strong>Install app</strong> or <strong>Add to Home screen</strong>.
                  </li>
                  <li>Confirm to install H2H Pay to your home screen with offline caching.</li>
                </ol>
              )}

              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="mt-6 w-full min-h-[44px] rounded-lg bg-[#0F172A] px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 transition-colors cursor-pointer"
              >
                Got it
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
