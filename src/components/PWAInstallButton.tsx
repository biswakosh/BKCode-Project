import React, { useState } from 'react';
import { Check, Copy, Download, Laptop, Smartphone, Terminal, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuideModal, setShowGuideModal] = useState(false);
  const [copiedCmd, setCopiedCmd] = useState(false);

  // Suppress button when already running as an installed standalone desktop/mobile app
  if (isInstalled) {
    return null;
  }

  const localRunCmd = 'npm install && npm run build && npm start';

  const handleClick = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (accepted) return;
    }
    setShowGuideModal(true);
  };

  const handleCopyCommand = async () => {
    try {
      await navigator.clipboard.writeText(localRunCmd);
      setCopiedCmd(true);
      setTimeout(() => setCopiedCmd(false), 1600);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className={`flex items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-[12px] font-medium transition-colors ${
          isInstallable
            ? 'bg-[#3B82F6] text-white hover:bg-[#2563EB]'
            : 'border border-[#353535] bg-[#242424] text-[#D4D4D4] hover:bg-[#2E2E2E] hover:text-[#F5F5F5]'
        }`}
        title={isInstallable ? 'Install BKCode as Desktop App' : 'Offline & Desktop Install Guide'}
      >
        <Download className="h-3.5 w-3.5 shrink-0" />
        <span className="hidden sm:inline">
          {isInstallable ? 'Install App' : 'Offline App'}
        </span>
      </button>

      {showGuideModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-label="Install BKCode Offline App"
        >
          <div className="animate-bk-fade-up w-full max-w-[480px] overflow-hidden rounded-2xl border border-[#353535] bg-[#202020] shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#323232] px-5 py-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#353535] bg-[#262626] text-[#3B82F6]">
                  {isIOS ? <Smartphone className="h-4 w-4" /> : <Laptop className="h-4 w-4" />}
                </div>
                <div>
                  <h3 className="text-[14.5px] font-semibold text-[#F5F5F5]">
                    {isIOS ? 'Install BKCode on iPhone / iPad' : 'Install BKCode for Offline Use'}
                  </h3>
                  <p className="text-[12px] text-[#8A8A8A]">
                    Standalone desktop PWA + local Codex workspace
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuideModal(false)}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-[#A0A0A0] hover:bg-[#2C2C2C] hover:text-[#F5F5F5]"
                aria-label="Close install guide"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-4 p-5 text-[13px] text-[#D4D4D4]">
              {isIOS ? (
                <div className="space-y-2 rounded-xl border border-[#353535] bg-[#1A1A1A] p-3.5">
                  <p className="font-medium text-[#F5F5F5]">Safari Home Screen Setup</p>
                  <p className="text-[12.5px] leading-relaxed text-[#A0A0A0]">
                    1. Tap the <strong className="text-[#F5F5F5]">Share</strong> button in the Safari toolbar.
                    <br />
                    2. Scroll down and tap{' '}
                    <strong className="text-[#F5F5F5]">Add to Home Screen</strong>.
                  </p>
                </div>
              ) : (
                <div className="space-y-2 rounded-xl border border-[#353535] bg-[#1A1A1A] p-3.5">
                  <p className="font-medium text-[#F5F5F5]">1. Install Desktop App (PWA)</p>
                  <p className="text-[12.5px] leading-relaxed text-[#A0A0A0]">
                    Open this workspace in Chrome or Edge and click the{' '}
                    <strong className="text-[#F5F5F5]">Install BKCode</strong> icon in the address bar (or browser menu → Save &amp; Share → Install page as app). Service Worker precaches the full IDE shell &amp; WebGPU runtime for offline launch.
                  </p>
                </div>
              )}

              <div className="space-y-2 rounded-xl border border-[#353535] bg-[#1A1A1A] p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 font-medium text-[#F5F5F5]">
                    <Terminal className="h-3.5 w-3.5 text-[#3B82F6]" />
                    <span>2. Run Local Offline Codex Engine</span>
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyCommand}
                    className="flex items-center gap-1 rounded px-2 py-0.5 text-[11px] text-[#A0A0A0] hover:bg-[#2C2C2C] hover:text-[#F5F5F5]"
                  >
                    {copiedCmd ? (
                      <>
                        <Check className="h-3 w-3 text-[#22C55E]" />
                        <span className="text-[#22C55E]">Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" />
                        <span>Copy</span>
                      </>
                    )}
                  </button>
                </div>
                <pre className="bk-scrollbar overflow-x-auto rounded-lg bg-[#141414] px-3 py-2 font-mono text-[11.5px] text-[#E5E5E5]">
                  <code>{localRunCmd}</code>
                </pre>
                <p className="text-[12px] leading-relaxed text-[#8A8A8A]">
                  Pair with <strong className="text-[#D4D4D4]">Ollama</strong> or{' '}
                  <strong className="text-[#D4D4D4]">Browser GPU (WebGPU)</strong> in the Model Workstation so Codex reads files, writes edits to disk, and runs checks 100% offline.
                </p>
              </div>
            </div>

            <div className="flex justify-end border-t border-[#323232] bg-[#1A1A1A] px-5 py-3">
              <button
                type="button"
                onClick={() => setShowGuideModal(false)}
                className="rounded-lg bg-[#F5F5F5] px-4 py-1.5 text-[12.5px] font-medium text-[#1C1C1C] hover:bg-white"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
