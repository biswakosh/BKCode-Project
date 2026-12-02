import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Cpu, RefreshCw } from 'lucide-react';
import { ModelOption, OpenSourceProvider, ProviderOption } from '../types/chat';

interface ModelSelectorProps {
  models: ModelOption[];
  selectedModelId: string;
  onSelectModel: (modelId: string) => void;
  providers: ProviderOption[];
  selectedProvider: OpenSourceProvider;
  onSelectProvider: (provider: OpenSourceProvider) => void;
  configuredProviders: Record<string, boolean>;
  onRefreshModels: () => void;
  isRefreshingModels: boolean;
  onOpenWorkstation: () => void;
}

export const ModelSelector: React.FC<ModelSelectorProps> = ({
  models,
  selectedModelId,
  onSelectModel,
  providers,
  selectedProvider,
  onSelectProvider,
  configuredProviders,
  onRefreshModels,
  isRefreshingModels,
  onOpenWorkstation,
}) => {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const selectedModel =
    models.find((m) => m.id === selectedModelId) || models[0];

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const browserWorkstationModels = models.filter((m) => m.category === 'workstation-browser');
  const ollamaLocalModels = models.filter((m) => m.category === 'ollama-local');
  const openSourceModels = models.filter((m) => m.category === 'open-source');
  const standardModels = models.filter((m) => m.category === 'standard');

  const renderModelRow = (model: ModelOption) => {
    const active = model.id === selectedModel?.id;
    return (
      <button
        key={model.id}
        type="button"
        role="option"
        aria-selected={active}
        onClick={() => {
          onSelectModel(model.id);
          setOpen(false);
        }}
        className={`flex w-full items-center justify-between gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors ${
          active
            ? 'bg-[#323232] text-[#F5F5F5]'
            : 'text-[#D4D4D4] hover:bg-[#2E2E2E] hover:text-[#F5F5F5]'
        }`}
      >
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline gap-2">
            <span className="truncate text-[13px] font-medium">{model.label}</span>
            {model.paramsLabel && (
              <span className="shrink-0 font-mono text-[11px] text-[#707070]">
                {model.paramsLabel}
              </span>
            )}
          </div>
          <div className="truncate text-[11.5px] text-[#707070]">
            {model.description}
          </div>
        </div>
        {active && <Check className="h-3.5 w-3.5 shrink-0 text-[#3B82F6]" />}
      </button>
    );
  };

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[13px] font-medium text-[#D4D4D4] transition-colors duration-150 hover:bg-[#3A3A3A] hover:text-[#F5F5F5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]"
        aria-expanded={open}
        aria-haspopup="listbox"
      >
        <span className="max-w-[170px] truncate whitespace-nowrap">
          {selectedModel?.label || 'GPT-6'}
        </span>
        <ChevronDown
          className={`h-3.5 w-3.5 shrink-0 text-[#888888] transition-transform duration-150 ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open && (
        <div
          role="listbox"
          className="animate-bk-fade-up absolute bottom-full right-0 z-50 mb-2 flex max-h-[460px] w-[320px] flex-col overflow-hidden rounded-xl border border-[#353535] bg-[#242424] shadow-2xl sm:w-[368px]"
        >
          <div className="border-b border-[#323232] bg-[#202020] p-2.5">
            <div className="mb-2 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  onOpenWorkstation();
                }}
                className="flex items-center gap-1.5 rounded-lg border border-[#383838] bg-[#282828] px-2.5 py-1 text-[12px] font-medium text-[#F5F5F5] transition-colors hover:bg-[#323232]"
              >
                <Cpu className="h-3.5 w-3.5 text-[#3B82F6]" />
                <span>Open Model Workstation</span>
              </button>

              <button
                type="button"
                onClick={onRefreshModels}
                className="flex items-center gap-1 rounded px-1.5 py-1 text-[11px] text-[#8A8A8A] transition-colors hover:bg-[#2C2C2C] hover:text-[#F5F5F5]"
                title="Scan local workstation models"
              >
                <RefreshCw
                  className={`h-3 w-3 ${isRefreshingModels ? 'animate-spin' : ''}`}
                />
                <span>Scan</span>
              </button>
            </div>

            <div className="grid grid-cols-3 gap-1">
              {providers.map((prov) => {
                const isSelected = prov.id === selectedProvider;
                const isConfigured =
                  prov.id !== 'auto' && Boolean(configuredProviders[prov.id]);
                return (
                  <button
                    key={prov.id}
                    type="button"
                    onClick={() => onSelectProvider(prov.id)}
                    title={prov.hint}
                    className={`flex items-center justify-center gap-1 rounded-md px-2 py-1 text-[11.5px] font-medium transition-colors whitespace-nowrap ${
                      isSelected
                        ? 'bg-[#353535] text-[#F5F5F5]'
                        : 'bg-[#282828] text-[#8A8A8A] hover:bg-[#2F2F2F] hover:text-[#D4D4D4]'
                    }`}
                  >
                    <span className="truncate">{prov.label}</span>
                    {isConfigured && (
                      <span className="text-[10px] text-[#22C55E]" aria-label="Configured">
                        ✓
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="bk-scrollbar flex-1 overflow-y-auto p-1.5">
            {ollamaLocalModels.length > 0 && (
              <div className="mb-2">
                <div className="px-2.5 py-1 text-[11px] font-medium text-[#707070]">
                  Connected Workstation Models
                </div>
                {ollamaLocalModels.map(renderModelRow)}
              </div>
            )}

            <div className="mb-2">
              <div className="px-2.5 py-1 text-[11px] font-medium text-[#707070]">
                Browser GPU Workstation (WebGPU)
              </div>
              {browserWorkstationModels.map(renderModelRow)}
            </div>

            <div className="mb-2">
              <div className="px-2.5 py-1 text-[11px] font-medium text-[#707070]">
                Open-Source Cloud / Ollama
              </div>
              {openSourceModels.map(renderModelRow)}
            </div>

            <div className="border-t border-[#323232] pt-1.5">
              <div className="px-2.5 py-1 text-[11px] font-medium text-[#707070]">
                Standard Reasoning
              </div>
              {standardModels.map(renderModelRow)}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
