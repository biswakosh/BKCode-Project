import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, GitBranch, Plus } from 'lucide-react';
import { RepositoryOption } from '../types/chat';

interface RepositorySelectorProps {
  repositories: RepositoryOption[];
  selectedRepository: string;
  onSelectRepository: (repoName: string) => void;
  onAddRepository?: (repoName: string) => void;
}

export const RepositorySelector: React.FC<RepositorySelectorProps> = ({
  repositories,
  selectedRepository,
  onSelectRepository,
  onAddRepository,
}) => {
  const [open, setOpen] = useState(false);
  const [isAdding, setIsAdding] = useState(false);
  const [newName, setNewName] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
        setIsAdding(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newName.trim().replace(/\s+/g, '-').toLowerCase();
    if (!trimmed || !onAddRepository) return;
    onAddRepository(trimmed);
    onSelectRepository(trimmed);
    setNewName('');
    setIsAdding(false);
    setOpen(false);
  };

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="flex items-center gap-1.5 rounded-md px-2 py-1 text-[12.5px] font-medium text-[#A0A0A0] transition-colors duration-150 hover:bg-[#2F2F2F] hover:text-[#F5F5F5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]"
        aria-expanded={open}
        aria-haspopup="listbox"
      >
        <GitBranch className="h-3.5 w-3.5 shrink-0 text-[#888888]" />
        <span className="whitespace-nowrap">{selectedRepository}</span>
        <ChevronDown
          className={`h-3 w-3 shrink-0 text-[#707070] transition-transform duration-150 ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open && (
        <div
          role="listbox"
          className="animate-bk-fade-up absolute bottom-full left-0 z-50 mb-2 w-56 rounded-xl border border-[#353535] bg-[#262626] p-1 shadow-2xl"
        >
          <div className="px-2.5 py-1 text-[11px] font-medium text-[#707070]">
            Repository
          </div>
          {repositories.map((repo) => {
            const active = repo.name === selectedRepository;
            return (
              <button
                key={repo.id}
                type="button"
                role="option"
                aria-selected={active}
                onClick={() => {
                  onSelectRepository(repo.name);
                  setOpen(false);
                }}
                className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-[13px] transition-colors ${
                  active
                    ? 'bg-[#323232] text-[#F5F5F5]'
                    : 'text-[#A0A0A0] hover:bg-[#2E2E2E] hover:text-[#F5F5F5]'
                }`}
              >
                <div className="flex min-w-0 items-baseline gap-2">
                  <span className="truncate">{repo.name}</span>
                  <span className="font-mono text-[11px] text-[#707070]">{repo.branch}</span>
                </div>
                {active && <Check className="h-3.5 w-3.5 shrink-0 text-[#3B82F6]" />}
              </button>
            );
          })}

          {onAddRepository && (
            <>
              <div className="my-1 h-px bg-[#353535]" />
              {isAdding ? (
                <form onSubmit={handleAddSubmit} className="p-1">
                  <input
                    type="text"
                    autoFocus
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="repo-name..."
                    className="w-full rounded border border-[#3B82F6] bg-[#1C1C1C] px-2 py-1 font-mono text-[12px] text-[#F5F5F5] placeholder-[#707070] focus:outline-none"
                  />
                </form>
              ) : (
                <button
                  type="button"
                  onClick={() => setIsAdding(true)}
                  className="flex w-full items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-left text-[12.5px] text-[#A0A0A0] transition-colors hover:bg-[#2E2E2E] hover:text-[#F5F5F5]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add repository</span>
                </button>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
};
