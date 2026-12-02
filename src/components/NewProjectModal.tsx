import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Code2,
  FolderPlus,
  Layers,
  Server,
  Terminal,
  X,
} from 'lucide-react';
import { ProjectTemplate, RepositoryOption } from '../types/chat';

interface NewProjectModalProps {
  isOpen: boolean;
  repositories: RepositoryOption[];
  onClose: () => void;
  onCreate: (input: {
    name: string;
    repository: string;
    template: ProjectTemplate;
    description: string;
    initialPrompt?: string;
  }) => Promise<void>;
}

const TEMPLATES: Array<{
  id: ProjectTemplate;
  title: string;
  subtitle: string;
  icon: React.FC<{ className?: string }>;
}> = [
  {
    id: 'fullstack-ts',
    title: 'Full-Stack TS + React',
    subtitle: 'Express API routes, React UI & TypeScript config',
    icon: Layers,
  },
  {
    id: 'react-saas',
    title: 'React SaaS Frontend',
    subtitle: 'Modular components & TypeScript SPA structure',
    icon: Code2,
  },
  {
    id: 'node-api',
    title: 'Node.js Backend API',
    subtitle: 'Runnable Node ESM service & store modules',
    icon: Server,
  },
  {
    id: 'python-service',
    title: 'Python Service',
    subtitle: 'Modular Python app with runnable main.py',
    icon: Terminal,
  },
  {
    id: 'blank',
    title: 'Blank Project',
    subtitle: 'Clean directory ready for custom architecture',
    icon: FolderPlus,
  },
];

export const NewProjectModal: React.FC<NewProjectModalProps> = ({
  isOpen,
  repositories,
  onClose,
  onCreate,
}) => {
  const [name, setName] = useState('');
  const [repository, setRepository] = useState(repositories[0]?.name || 'monorepo');
  const [template, setTemplate] = useState<ProjectTemplate>('fullstack-ts');
  const [description, setDescription] = useState('');
  const [initialPrompt, setInitialPrompt] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg(null);
    const timer = setTimeout(() => inputRef.current?.focus(), 40);
    return () => clearTimeout(timer);
  }, [isOpen]);

  useEffect(() => {
    if (isOpen && !repository && repositories[0]?.name) {
      setRepository(repositories[0].name);
    }
  }, [isOpen, repositories, repository]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSubmitting) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isSubmitting, onClose]);

  if (!isOpen) return null;

  const repoList =
    repositories.length > 0
      ? repositories
      : [{ id: 'repo-monorepo', name: 'monorepo', branch: 'main' }];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed || isSubmitting) return;
    setErrorMsg(null);
    setIsSubmitting(true);
    try {
      await onCreate({
        name: trimmed,
        repository: repository || repoList[0].name,
        template,
        description: description.trim(),
        initialPrompt: initialPrompt.trim() || undefined,
      });
      setName('');
      setDescription('');
      setInitialPrompt('');
      onClose();
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Unable to create project. Please try again.',
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/70 p-3 backdrop-blur-[2px] sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Create new software project"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !isSubmitting) {
          onClose();
        }
      }}
    >
      <div className="animate-bk-fade-up flex max-h-[calc(100dvh-1.5rem)] w-full max-w-[580px] flex-col overflow-hidden rounded-2xl border border-[#353535] bg-[#202020] shadow-2xl sm:max-h-[calc(100dvh-2rem)]">
        <div className="flex shrink-0 items-center justify-between border-b border-[#323232] px-5 py-4">
          <div>
            <h2 className="text-[15px] font-semibold text-[#F5F5F5]">
              Create Real Software Project
            </h2>
            <p className="mt-0.5 text-[12px] text-[#8A8A8A]">
              Scaffolds real project files with multi-file IDE, AI patch writer, and terminal runner
            </p>
          </div>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-[#A0A0A0] transition-colors hover:bg-[#2C2C2C] hover:text-[#F5F5F5] disabled:opacity-40"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col overflow-hidden">
          <div className="bk-scrollbar flex-1 space-y-4 overflow-y-auto p-5">
            {errorMsg && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2.5 text-[12.5px] text-red-300"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
                <span>{errorMsg}</span>
              </div>
            )}

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label className="mb-1.5 block text-[12px] font-medium text-[#A0A0A0]">
                  Project Name
                </label>
                <input
                  ref={inputRef}
                  type="text"
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    if (errorMsg) setErrorMsg(null);
                  }}
                  placeholder="e.g. SaaS Billing Engine"
                  className="w-full rounded-lg border border-[#353535] bg-[#1C1C1C] px-3 py-2 text-[13.5px] text-[#F5F5F5] placeholder-[#707070] focus:border-[#3B82F6] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-[12px] font-medium text-[#A0A0A0]">
                  Repository
                </label>
                <select
                  value={repository}
                  onChange={(e) => setRepository(e.target.value)}
                  className="w-full rounded-lg border border-[#353535] bg-[#1C1C1C] px-3 py-2 text-[13px] text-[#F5F5F5] focus:border-[#3B82F6] focus:outline-none"
                >
                  {repoList.map((repo) => (
                    <option key={repo.id} value={repo.name}>
                      {repo.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-[12px] font-medium text-[#A0A0A0]">
                Description <span className="text-[#707070]">(optional)</span>
              </label>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Short summary of the software system..."
                className="w-full rounded-lg border border-[#353535] bg-[#1C1C1C] px-3 py-2 text-[13px] text-[#F5F5F5] placeholder-[#707070] focus:border-[#3B82F6] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-2 block text-[12px] font-medium text-[#A0A0A0]">
                Architecture Template
              </label>
              <div className="grid gap-2 sm:grid-cols-2">
                {TEMPLATES.map((tpl) => {
                  const Icon = tpl.icon;
                  const active = template === tpl.id;
                  return (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => setTemplate(tpl.id)}
                      className={`flex items-start gap-2.5 rounded-xl border p-3 text-left transition-colors ${
                        active
                          ? 'border-[#3B82F6] bg-[#262B36]'
                          : 'border-[#353535] bg-[#1C1C1C] hover:border-[#484848]'
                      }`}
                    >
                      <Icon
                        className={`mt-0.5 h-4 w-4 shrink-0 ${
                          active ? 'text-[#3B82F6]' : 'text-[#8A8A8A]'
                        }`}
                      />
                      <div className="min-w-0">
                        <div className="text-[13px] font-medium text-[#F5F5F5]">
                          {tpl.title}
                        </div>
                        <div className="mt-0.5 text-[11.5px] leading-snug text-[#8A8A8A]">
                          {tpl.subtitle}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-[12px] font-medium text-[#A0A0A0]">
                AI Feature Spec{' '}
                <span className="text-[#707070]">
                  (optional — auto-generates modules after creation)
                </span>
              </label>
              <textarea
                rows={2}
                value={initialPrompt}
                onChange={(e) => setInitialPrompt(e.target.value)}
                placeholder="e.g. Build a multi-tenant invoice API with JWT auth middleware and dashboard components"
                className="w-full resize-none rounded-lg border border-[#353535] bg-[#1C1C1C] px-3 py-2 text-[13px] text-[#F5F5F5] placeholder-[#707070] focus:border-[#3B82F6] focus:outline-none"
              />
            </div>
          </div>

          <div className="flex shrink-0 items-center justify-end gap-2 border-t border-[#2E2E2E] bg-[#202020] px-5 py-3.5">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={onClose}
              className="whitespace-nowrap rounded-lg border border-[#353535] bg-[#262626] px-4 py-2 text-[13px] font-medium text-[#A0A0A0] transition-colors hover:text-[#F5F5F5] disabled:opacity-40"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!name.trim() || isSubmitting}
              className="whitespace-nowrap rounded-lg bg-[#F5F5F5] px-4 py-2 text-[13px] font-medium text-[#1C1C1C] transition-colors hover:bg-white disabled:opacity-40"
            >
              {isSubmitting ? 'Creating...' : 'Create Project'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
