import React, { useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'quiet' | 'panel';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ variant = 'quiet' }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  const baseClass =
    variant === 'panel'
      ? 'inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[var(--hairline-strong)] px-4 py-2.5 text-sm font-normal text-[var(--ink-primary)] transition-colors hover:bg-[var(--bg-surface)] focus-visible:outline focus-visible:outline-1 focus-visible:outline-[var(--accent-sand)] whitespace-nowrap shrink-0 cursor-pointer'
      : 'inline-flex min-h-[40px] items-center gap-1.5 text-sm text-[var(--ink-secondary)] transition-colors hover:text-[var(--ink-primary)] underline-offset-4 hover:underline focus-visible:outline focus-visible:outline-1 focus-visible:outline-[var(--accent-sand)] whitespace-nowrap shrink-0 cursor-pointer';

  if (isInstallable) {
    return (
      <button type="button" onClick={install} className={baseClass}>
        <Download className="h-4 w-4 stroke-[1.5]" aria-hidden="true" />
        <span>Install app</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button type="button" onClick={() => setShowIOSGuide(true)} className={baseClass}>
          <Share className="h-4 w-4 stroke-[1.5]" aria-hidden="true" />
          <span>Add to home screen</span>
        </button>

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-4 backdrop-blur-sm sm:items-center"
            role="dialog"
            aria-modal="true"
            aria-labelledby="ios-install-title"
          >
            <div className="w-full max-w-sm rounded-3xl border border-[var(--hairline)] bg-[var(--bg-canvas)] p-6 text-[var(--ink-primary)] shadow-2xl">
              <div className="flex items-start justify-between gap-4">
                <h3 id="ios-install-title" className="font-serif text-2xl font-normal">
                  Keep Cairn offline
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Close installation guide"
                  className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-full text-[var(--ink-muted)] transition-colors hover:text-[var(--ink-primary)] cursor-pointer"
                >
                  <X className="h-4 w-4 stroke-[1.5]" />
                </button>
              </div>
              <ol className="mt-4 space-y-2.5 text-sm leading-relaxed text-[var(--ink-secondary)]">
                <li>1. Tap the Share icon in your Safari toolbar.</li>
                <li>2. Scroll down and select Add to Home Screen.</li>
                <li>3. Open Cairn anytime — even in airplane mode.</li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-6 flex min-h-[44px] w-full items-center justify-center rounded-xl bg-[var(--ink-primary)] px-4 text-sm font-medium text-[var(--bg-canvas)] transition-opacity hover:opacity-90 cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
