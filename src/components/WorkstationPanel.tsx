import React, { useState } from 'react';
import {
  Check,
  Copy,
  Cpu,
  Globe,
  Loader2,
  Play,
  PowerOff,
  Terminal,
  X,
} from 'lucide-react';
import {
  BrowserWorkstationStatus,
  ModelOption,
  WorkstationBridgeStatus,
} from '../types/chat';

interface WorkstationPanelProps {
  isOpen: boolean;
  onClose: () => void;
  models: ModelOption[];
  selectedModelId: string;
  bridgeStatus: WorkstationBridgeStatus;
  browserStatus: BrowserWorkstationStatus;
  onLoadBrowserModel: (model: ModelOption) => void;
  onUnloadBrowserModel: () => void;
  onConnectEndpoint: (url: string) => Promise<string | null>;
  onSelectModelAndClose: (modelId: string) => void;
}

type WorkstationTab = 'browser' | 'external';

const WORKSTATION_COMMANDS = [
  {
    label: 'Ollama Workstation (Qwen 2.5 Coder + DeepSeek R1)',
    command: 'ollama serve & ollama pull qwen2.5-coder:7b && ollama pull deepseek-r1:7b',
  },
  {
    label: 'Docker Open-Source Workstation (GPU)',
    command: 'docker run -d --gpus=all -v ollama:/root/.ollama -p 11434:11434 --name bkcode-workstation ollama/ollama',
  },
];

export const WorkstationPanel: React.FC<WorkstationPanelProps> = ({
  isOpen,
  onClose,
  models,
  selectedModelId,
  bridgeStatus,
  browserStatus,
  onLoadBrowserModel,
  onUnloadBrowserModel,
  onConnectEndpoint,
  onSelectModelAndClose,
}) => {
  const [activeTab, setActiveTab] = useState<WorkstationTab>('browser');
  const [endpointInput, setEndpointInput] = useState(
    bridgeStatus.customEndpointUrl || 'http://127.0.0.1:11434',
  );
  const [isConnecting, setIsConnecting] = useState(false);
  const [connectError, setConnectError] = useState<string | null>(null);
  const [copiedCmdIndex, setCopiedCmdIndex] = useState<number | null>(null);

  if (!isOpen) return null;

  const browserModels = models.filter((m) => m.category === 'workstation-browser');
  const connectedModels = models.filter((m) => m.category === 'ollama-local');

  const handleConnectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setConnectError(null);
    setIsConnecting(true);
    const err = await onConnectEndpoint(endpointInput.trim());
    setIsConnecting(false);
    if (err) {
      setConnectError(err);
    }
  };

  const handleDisconnect = async () => {
    setConnectError(null);
    setIsConnecting(true);
    await onConnectEndpoint('');
    setIsConnecting(false);
  };

  const handleCopyCommand = async (cmd: string, idx: number) => {
    try {
      await navigator.clipboard.writeText(cmd);
      setCopiedCmdIndex(idx);
      setTimeout(() => setCopiedCmdIndex(null), 1500);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="BKCode Open-Source Model Workstation"
    >
      <div className="animate-bk-fade-up flex max-h-[88vh] w-full max-w-[680px] flex-col overflow-hidden rounded-2xl border border-[#353535] bg-[#202020] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#323232] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#353535] bg-[#262626] text-[#F5F5F5]">
              <Cpu className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-[15px] font-semibold text-[#F5F5F5]">
                Open-Source Model Workstation
              </h2>
              <p className="text-[12px] text-[#8A8A8A]">
                Run free open-weight coding models on Browser GPU or connect your Workstation server
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-[#A0A0A0] transition-colors hover:bg-[#2C2C2C] hover:text-[#F5F5F5]"
            aria-label="Close workstation"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Segmented Tab Bar */}
        <div className="border-b border-[#323232] bg-[#1C1C1C] px-5 py-2.5">
          <div className="grid grid-cols-2 gap-1.5 rounded-lg bg-[#252525] p-1">
            <button
              type="button"
              onClick={() => setActiveTab('browser')}
              className={`flex items-center justify-center gap-2 rounded-md px-3 py-1.5 text-[12.5px] font-medium transition-colors whitespace-nowrap ${
                activeTab === 'browser'
                  ? 'bg-[#353535] text-[#F5F5F5]'
                  : 'text-[#A0A0A0] hover:text-[#F5F5F5]'
              }`}
            >
              <Cpu className="h-3.5 w-3.5 shrink-0" />
              <span>Browser GPU (WebGPU)</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('external')}
              className={`flex items-center justify-center gap-2 rounded-md px-3 py-1.5 text-[12.5px] font-medium transition-colors whitespace-nowrap ${
                activeTab === 'external'
                  ? 'bg-[#353535] text-[#F5F5F5]'
                  : 'text-[#A0A0A0] hover:text-[#F5F5F5]'
              }`}
            >
              <Globe className="h-3.5 w-3.5 shrink-0" />
              <span>Workstation Bridge (Ollama / vLLM)</span>
            </button>
          </div>
        </div>

        {/* Tab Body */}
        <div className="bk-scrollbar flex-1 overflow-y-auto p-5">
          {activeTab === 'browser' && (
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-4 border-b border-[#2E2E2E] pb-3">
                <div>
                  <h3 className="text-[13.5px] font-medium text-[#F5F5F5]">
                    Browser GPU Workstation (100% Offline After First Load)
                  </h3>
                  <p className="mt-0.5 text-[12.5px] text-[#8A8A8A]">
                    {browserStatus.supported
                      ? 'WebGPU is ready. Once loaded, weights cache locally in browser storage so Codex runs completely offline without internet or API keys.'
                      : 'WebGPU is unavailable in this browser session. Open BKCode in Chrome or Edge with WebGPU enabled, or connect an offline local Ollama/vLLM workstation.'}
                  </p>
                </div>
                {browserStatus.status === 'ready' && (
                  <button
                    type="button"
                    onClick={onUnloadBrowserModel}
                    className="flex shrink-0 items-center gap-1.5 rounded-lg border border-[#3A3A3A] bg-[#262626] px-2.5 py-1.5 text-[12px] text-[#D4D4D4] transition-colors hover:bg-[#323232]"
                  >
                    <PowerOff className="h-3.5 w-3.5" />
                    <span>Unload</span>
                  </button>
                )}
              </div>

              {browserStatus.status === 'loading' && (
                <div className="rounded-xl border border-[#353535] bg-[#1C1C1C] p-3.5">
                  <div className="mb-2 flex items-center justify-between text-[12.5px]">
                    <span className="flex items-center gap-2 text-[#F5F5F5]">
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-[#3B82F6]" />
                      <span className="truncate">{browserStatus.progressText}</span>
                    </span>
                    <span className="font-mono text-[12px] tabular-nums text-[#A0A0A0]">
                      {browserStatus.progress}%
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#2E2E2E]">
                    <div
                      className="h-full bg-[#3B82F6] transition-all duration-200"
                      style={{ width: `${browserStatus.progress}%` }}
                    />
                  </div>
                </div>
              )}

              {browserStatus.status === 'error' && browserStatus.error && (
                <div className="rounded-xl border border-red-500/30 bg-red-950/20 px-3.5 py-2.5 text-[12.5px] text-red-200">
                  {browserStatus.error}
                </div>
              )}

              <div className="divide-y divide-[#2E2E2E] rounded-xl border border-[#353535] bg-[#1C1C1C]">
                {browserModels.map((model) => {
                  const isLoaded =
                    browserStatus.status === 'ready' &&
                    browserStatus.activeModelId === model.id;
                  const isLoadingThis =
                    browserStatus.status === 'loading' &&
                    browserStatus.activeModelId === model.id;
                  const isSelected = selectedModelId === model.id;

                  return (
                    <div
                      key={model.id}
                      className="flex flex-col justify-between gap-3 px-4 py-3.5 sm:flex-row sm:items-center"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-baseline gap-2">
                          <span className="text-[13.5px] font-medium text-[#F5F5F5]">
                            {model.label}
                          </span>
                          {model.paramsLabel && (
                            <span className="font-mono text-[11.5px] text-[#707070]">
                              {model.paramsLabel}
                            </span>
                          )}
                          {isLoaded && (
                            <span className="text-[11.5px] font-medium text-[#22C55E]">
                              · Ready in GPU
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-[12px] text-[#8A8A8A]">
                          {model.description}
                        </p>
                      </div>

                      <div className="flex shrink-0 items-center gap-2">
                        {!isLoaded && (
                          <button
                            type="button"
                            disabled={
                              !browserStatus.supported ||
                              browserStatus.status === 'loading'
                            }
                            onClick={() => onLoadBrowserModel(model)}
                            className="flex items-center gap-1.5 rounded-lg border border-[#3A3A3A] bg-[#262626] px-3 py-1.5 text-[12.5px] font-medium text-[#E5E5E5] transition-colors hover:bg-[#323232] disabled:opacity-40"
                          >
                            {isLoadingThis ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Cpu className="h-3.5 w-3.5 text-[#A0A0A0]" />
                            )}
                            <span>{isLoadingThis ? 'Loading...' : 'Load'}</span>
                          </button>
                        )}

                        <button
                          type="button"
                          disabled={!browserStatus.supported}
                          onClick={() => onSelectModelAndClose(model.id)}
                          className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[12.5px] font-medium transition-colors disabled:opacity-40 ${
                            isSelected
                              ? 'bg-[#3B82F6] text-white'
                              : 'bg-[#F5F5F5] text-[#1C1C1C] hover:bg-white'
                          }`}
                        >
                          {isSelected ? (
                            <>
                              <Check className="h-3.5 w-3.5" />
                              <span>Active</span>
                            </>
                          ) : (
                            <>
                              <Play className="h-3.5 w-3.5" />
                              <span>Use</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {activeTab === 'external' && (
            <div className="space-y-4">
              <div>
                <h3 className="text-[13.5px] font-medium text-[#F5F5F5]">
                  Connect Remote or Local Workstation (Ollama, LM Studio, vLLM, llama.cpp)
                </h3>
                <p className="mt-0.5 text-[12.5px] text-[#8A8A8A]">
                  Enter your workstation endpoint URL to pull installed 7B–70B open-source coding models directly into BKCode.
                </p>
              </div>

              <form onSubmit={handleConnectSubmit} className="flex flex-col gap-2 sm:flex-row">
                <input
                  type="url"
                  value={endpointInput}
                  onChange={(e) => setEndpointInput(e.target.value)}
                  placeholder="http://127.0.0.1:11434 or http://your-gpu-host:1234/v1"
                  className="flex-1 rounded-lg border border-[#353535] bg-[#1C1C1C] px-3 py-2 font-mono text-[12.5px] text-[#F5F5F5] placeholder-[#707070] focus:border-[#3B82F6] focus:outline-none"
                />
                <div className="flex items-center gap-2">
                  <button
                    type="submit"
                    disabled={isConnecting || !endpointInput.trim()}
                    className="flex items-center justify-center gap-1.5 rounded-lg bg-[#F5F5F5] px-4 py-2 text-[12.5px] font-medium text-[#1C1C1C] transition-colors hover:bg-white disabled:opacity-50"
                  >
                    {isConnecting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    <span>Connect</span>
                  </button>
                  {bridgeStatus.customEndpointUrl && (
                    <button
                      type="button"
                      onClick={handleDisconnect}
                      className="rounded-lg border border-[#3A3A3A] bg-[#262626] px-3 py-2 text-[12.5px] text-[#A0A0A0] hover:text-[#F5F5F5]"
                    >
                      Disconnect
                    </button>
                  )}
                </div>
              </form>

              {connectError && (
                <div className="rounded-xl border border-red-500/30 bg-red-950/20 px-3.5 py-2.5 text-[12.5px] text-red-200">
                  {connectError}
                </div>
              )}

              <div className="rounded-xl border border-[#353535] bg-[#1C1C1C] p-3.5">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-[12px] font-medium text-[#A0A0A0]">
                    {bridgeStatus.customEndpointUrl
                      ? `Connected: ${bridgeStatus.customEndpointUrl}`
                      : 'Discovered workstation models'}
                  </span>
                  <span className="font-mono text-[11px] tabular-nums text-[#707070]">
                    {connectedModels.length} models
                  </span>
                </div>

                {connectedModels.length === 0 ? (
                  <p className="text-[12.5px] text-[#707070]">
                    No workstation models detected yet. Start Ollama or LM Studio/vLLM on your machine or GPU VM and click Connect.
                  </p>
                ) : (
                  <div className="divide-y divide-[#2E2E2E]">
                    {connectedModels.map((m) => (
                      <div
                        key={m.id}
                        className="flex items-center justify-between py-2"
                      >
                        <div>
                          <div className="text-[13px] font-medium text-[#F5F5F5]">
                            {m.label}
                          </div>
                          <div className="font-mono text-[11px] text-[#707070]">
                            {m.paramsLabel}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onSelectModelAndClose(m.id)}
                          className="rounded-lg bg-[#2D2D2D] px-3 py-1 text-[12px] font-medium text-[#F5F5F5] hover:bg-[#3A3A3A]"
                        >
                          Use
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* 1-Command Workstation Launcher Recipes */}
              <div className="space-y-2.5 pt-1">
                <div className="flex items-center gap-2 text-[12px] font-medium text-[#A0A0A0]">
                  <Terminal className="h-3.5 w-3.5 text-[#707070]" />
                  <span>Quick workstation setup commands</span>
                </div>
                {WORKSTATION_COMMANDS.map((item, idx) => (
                  <div
                    key={item.label}
                    className="rounded-xl border border-[#323232] bg-[#181818] p-3"
                  >
                    <div className="mb-1.5 flex items-center justify-between gap-2">
                      <span className="text-[12px] text-[#A0A0A0]">{item.label}</span>
                      <button
                        type="button"
                        onClick={() => handleCopyCommand(item.command, idx)}
                        className="flex items-center gap-1 rounded px-2 py-0.5 text-[11px] text-[#A0A0A0] transition-colors hover:bg-[#282828] hover:text-[#F5F5F5]"
                      >
                        {copiedCmdIndex === idx ? (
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
                    <pre className="bk-scrollbar overflow-x-auto font-mono text-[11.5px] text-[#E5E5E5]">
                      <code>{item.command}</code>
                    </pre>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
