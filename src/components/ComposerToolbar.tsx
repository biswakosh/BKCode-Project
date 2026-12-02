import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Eye, FilePenLine, Zap } from 'lucide-react';
import { CodexMode, RepositoryOption, WorkspaceOption } from '../types/chat';
import { WorkspaceSelector } from './WorkspaceSelector';
import { RepositorySelector } from './RepositorySelector';

interface ComposerToolbarProps {
  workspaces: WorkspaceOption[];
  repositories: RepositoryOption[];
  selectedWorkspace: string;
  selectedRepository: string;
  codexMode: CodexMode;
  onSelectWorkspace: (workspace: string) => void;
  onSelectRepository: (repository: string) => void;
  onChangeCodexMode: (mode: CodexMode) => void;
  onAddWorkspace?: (workspace: string) => void;
  onAddRepository?: (repository: string) => void;
}

const CODEX_MODES: Array<{
  id: CodexMode;
  label: string;
  hint: string;
  icon: React.FC<{ className?: string }>;
}> = [
  {
    id: 'full-auto',
    label: 'Full Auto',
    hint: 'Read, write files to disk, run checks & auto-fix',
    icon: Zap,
  },
  {
    id: 'auto-edit',
    label: 'Auto Edit',
    hint: 'Read workspace & write file edits automatically',
    icon: FilePenLine,
  },
  {
    id: 'suggest',
    label: 'Suggest',
    hint: 'Propose patches with manual Apply approval',
    icon: Eye,
  },
];

export const ComposerToolbar: React.FC<ComposerToolbarProps> = ({
  workspaces,
  repositories,
  selectedWorkspace,
  selectedRepository,
  codexMode,
  onSelectWorkspace,
  onSelectRepository,
  onChangeCodexMode,
  onAddWorkspace,
  onAddRepository,
}) => {
  const [modeOpen, setModeOpen] = useState(false);
  const modeRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (modeRef.current && !modeRef.current.contains(e.target as Node)) {
        setModeOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const currentMode = CODEX_MODES.find((m) => m.id === codexMode) || CODEX_MODES[0];
  const ModeIcon = currentMode.icon;

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
      <div className="flex items-center gap-2">
        <WorkspaceSelector
          workspaces={workspaces}
          selectedWorkspace={selectedWorkspace}
          onSelectWorkspace={onSelectWorkspace}
          onAddWorkspace={onAddWorkspace}
        />
        <RepositorySelector
          repositories={repositories}
          selectedRepository={selectedRepository}
          onSelectRepository={onSelectRepository}
          onAddRepository={onAddRepository}
        />
      </div>

      <div className="relative" ref={modeRef}>
        <button
          type="button"
          onClick={() => setModeOpen((prev) => !prev)}
          className="flex items-center gap-1.5 rounded-lg px-2 py-1 text-[12px] text-[#B8B8B8] transition-colors hover:bg-[#2E2E2E] hover:text-[#F5F5F5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]"
          title={`Codex mode: ${currentMode.hint}`}
          aria-expanded={modeOpen}
        >
          <ModeIcon
            className={`h-3.5 w-3.5 ${
              codexMode === 'full-auto'
                ? 'text-[#3B82F6]'
                : codexMode === 'auto-edit'
                  ? 'text-[#22C55E]'
                  : 'text-[#A0A0A0]'
            }`}
          />
          <span className="font-medium">{currentMode.label}</span>
          <ChevronDown className="h-3 w-3 text-[#707070]" />
        </button>

        {modeOpen && (
          <div className="animate-bk-fade-up absolute bottom-full right-0 z-50 mb-2 w-64 rounded-xl border border-[#353535] bg-[#262626] p-1.5 shadow-2xl">
            <div className="px-2.5 py-1 text-[11px] font-medium text-[#707070]">
              Codex Execution Policy
            </div>
            {CODEX_MODES.map((item) => {
              const Icon = item.icon;
              const isSelected = item.id === codexMode;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onChangeCodexMode(item.id);
                    setModeOpen(false);
                  }}
                  className={`flex w-full items-start justify-between gap-2 rounded-lg px-2.5 py-2 text-left transition-colors ${
                    isSelected ? 'bg-[#323232] text-[#F5F5F5]' : 'text-[#D4D4D4] hover:bg-[#2D2D2D]'
                  }`}
                >
                  <div className="flex items-start gap-2">
                    <Icon
                      className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${
                        item.id === 'full-auto'
                          ? 'text-[#3B82F6]'
                          : item.id === 'auto-edit'
                            ? 'text-[#22C55E]'
                            : 'text-[#A0A0A0]'
                      }`}
                    />
                    <div>
                      <div className="text-[12.5px] font-medium">{item.label}</div>
                      <div className="text-[11px] text-[#8A8A8A]">{item.hint}</div>
                    </div>
                  </div>
                  {isSelected && <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#3B82F6]" />}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
