import React, { useEffect, useRef, useState } from 'react';
import { ArrowUp, FileCode, Mic, Paperclip, Plus, X } from 'lucide-react';
import {
  AttachmentItem,
  CodexMode,
  ModelOption,
  OpenSourceProvider,
  ProviderOption,
  RepositoryOption,
  WorkspaceOption,
} from '../types/chat';
import { ComposerToolbar } from './ComposerToolbar';
import { ModelSelector } from './ModelSelector';

interface ChatComposerProps {
  inputValue: string;
  onInputChange: (value: string) => void;
  onSubmit: () => void;
  isLoading: boolean;
  workspaces: WorkspaceOption[];
  repositories: RepositoryOption[];
  models: ModelOption[];
  providers: ProviderOption[];
  selectedWorkspace: string;
  selectedRepository: string;
  codexMode: CodexMode;
  selectedModelId: string;
  selectedProvider: OpenSourceProvider;
  configuredProviders: Record<string, boolean>;
  isRefreshingModels: boolean;
  attachments: AttachmentItem[];
  projectFilePaths: string[];
  onSelectWorkspace: (workspace: string) => void;
  onSelectRepository: (repository: string) => void;
  onChangeCodexMode: (mode: CodexMode) => void;
  onAddWorkspace?: (workspace: string) => void;
  onAddRepository?: (repository: string) => void;
  onSelectModel: (modelId: string) => void;
  onSelectProvider: (provider: OpenSourceProvider) => void;
  onRefreshModels: () => void;
  onOpenWorkstation: () => void;
  onAddAttachments: (files: AttachmentItem[]) => void;
  onAttachProjectFile: (filePath: string) => Promise<void>;
  onRemoveAttachment: (id: string) => void;
  textareaRef?: React.RefObject<HTMLTextAreaElement | null>;
}

interface SpeechRecognitionAlternative {
  transcript: string;
}

interface SpeechRecognitionResult {
  0: SpeechRecognitionAlternative;
}

interface SpeechRecognitionEvent {
  results: ArrayLike<SpeechRecognitionResult>;
}

interface SpeechRecognitionInstance {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: SpeechRecognitionEvent) => void) | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export const ChatComposer: React.FC<ChatComposerProps> = ({
  inputValue,
  onInputChange,
  onSubmit,
  isLoading,
  workspaces,
  repositories,
  models,
  providers,
  selectedWorkspace,
  selectedRepository,
  codexMode,
  selectedModelId,
  selectedProvider,
  configuredProviders,
  isRefreshingModels,
  attachments,
  projectFilePaths,
  onSelectWorkspace,
  onSelectRepository,
  onChangeCodexMode,
  onAddWorkspace,
  onAddRepository,
  onSelectModel,
  onSelectProvider,
  onRefreshModels,
  onOpenWorkstation,
  onAddAttachments,
  onAttachProjectFile,
  onRemoveAttachment,
  textareaRef: externalRef,
}) => {
  const internalRef = useRef<HTMLTextAreaElement>(null);
  const textareaRef = externalRef || internalRef;
  const fileInputRef = useRef<HTMLInputElement>(null);
  const attachMenuRef = useRef<HTMLDivElement>(null);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);

  const [attachMenuOpen, setAttachMenuOpen] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [micNotice, setMicNotice] = useState<string | null>(null);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    const nextHeight = Math.min(Math.max(el.scrollHeight, 52), 180);
    el.style.height = `${nextHeight}px`;
  }, [inputValue, textareaRef]);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (attachMenuRef.current && !attachMenuRef.current.contains(e.target as Node)) {
        setAttachMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const canSend =
    !isLoading && (inputValue.trim().length > 0 || attachments.length > 0);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (canSend) {
        onSubmit();
      }
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;

    const newFiles: AttachmentItem[] = await Promise.all(
      Array.from(fileList).map(async (file, idx) => {
        let content: string | undefined;
        if (file.size <= 200_000) {
          try {
            content = await file.text();
          } catch {
            content = undefined;
          }
        }
        return {
          id: `att-${Date.now()}-${idx}`,
          name: file.name,
          size: file.size,
          type: file.type || 'text/plain',
          content,
        };
      }),
    );

    onAddAttachments(newFiles);
    e.target.value = '';
    setAttachMenuOpen(false);
  };

  const handleSelectProjectContextFile = async (filePath: string) => {
    await onAttachProjectFile(filePath);
    setAttachMenuOpen(false);
    textareaRef.current?.focus();
  };

  const handleToggleMic = () => {
    setMicNotice(null);
    if (isRecording) {
      recognitionRef.current?.stop();
      setIsRecording(false);
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;

    if (!SpeechRec) {
      setMicNotice('Speech recognition is unavailable in this browser.');
      setTimeout(() => setMicNotice(null), 2600);
      return;
    }

    try {
      const recognition = new SpeechRec();
      recognition.continuous = false;
      recognition.interimResults = false;
      recognition.lang = 'en-US';
      recognition.onresult = (event: SpeechRecognitionEvent) => {
        const transcript = event.results?.[0]?.[0]?.transcript;
        if (transcript) {
          onInputChange(inputValue ? `${inputValue.trim()} ${transcript}` : transcript);
        }
      };
      recognition.onend = () => setIsRecording(false);
      recognition.onerror = () => setIsRecording(false);
      recognitionRef.current = recognition;
      recognition.start();
      setIsRecording(true);
    } catch {
      setIsRecording(false);
    }
  };

  return (
    <div className="mx-auto w-full max-w-[720px]">
      <div className="rounded-[22px] border border-[#353535] bg-[#232323] shadow-[0_12px_40px_rgba(0,0,0,0.35)]">
        <ComposerToolbar
          workspaces={workspaces}
          repositories={repositories}
          selectedWorkspace={selectedWorkspace}
          selectedRepository={selectedRepository}
          codexMode={codexMode}
          onSelectWorkspace={onSelectWorkspace}
          onSelectRepository={onSelectRepository}
          onChangeCodexMode={onChangeCodexMode}
          onAddWorkspace={onAddWorkspace}
          onAddRepository={onAddRepository}
        />

        <div className="mx-1.5 mb-1.5 rounded-[17px] border border-[#3B3B3B] bg-[#303030] transition-colors duration-150 focus-within:border-[#4F4F4F]">
          <textarea
            ref={textareaRef}
            rows={1}
            value={inputValue}
            onChange={(e) => onInputChange(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Describe what you want to build..."
            aria-label="Describe what you want to build"
            className="bk-scrollbar block w-full resize-none bg-transparent px-4 pt-3.5 pb-1.5 text-[14.5px] leading-relaxed text-[#F5F5F5] placeholder-[#8A8A8A] focus:outline-none"
          />

          {attachments.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 px-4 pb-2 pt-1">
              {attachments.map((file) => (
                <div
                  key={file.id}
                  className="flex items-center gap-1.5 rounded-md border border-[#424242] bg-[#262626] px-2.5 py-1 text-[12px] text-[#E0E0E0]"
                >
                  <FileCode className="h-3.5 w-3.5 text-[#3B82F6]" />
                  <span className="max-w-[160px] truncate font-mono text-[11.5px]">
                    {file.name}
                  </span>
                  <button
                    type="button"
                    onClick={() => onRemoveAttachment(file.id)}
                    className="ml-0.5 rounded text-[#707070] transition-colors hover:text-[#F5F5F5]"
                    aria-label={`Remove ${file.name}`}
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {micNotice && (
            <div className="px-4 pb-1 text-[11.5px] text-amber-400">
              {micNotice}
            </div>
          )}

          <div className="flex items-center justify-between px-3 pb-2.5 pt-1">
            <div className="relative" ref={attachMenuRef}>
              <input
                ref={fileInputRef}
                type="file"
                multiple
                className="hidden"
                onChange={handleFileChange}
              />
              <button
                type="button"
                onClick={() => setAttachMenuOpen((prev) => !prev)}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-[#A0A0A0] transition-colors duration-150 hover:bg-[#3B3B3B] hover:text-[#F5F5F5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]"
                aria-label="Attach files or context"
                title="Attach files"
              >
                <Plus className="h-[18px] w-[18px]" />
              </button>

              {attachMenuOpen && (
                <div className="animate-bk-fade-up absolute bottom-full left-0 z-50 mb-2 w-60 rounded-xl border border-[#353535] bg-[#262626] p-1.5 shadow-2xl">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] text-[#F5F5F5] transition-colors hover:bg-[#323232]"
                  >
                    <Paperclip className="h-3.5 w-3.5 text-[#A0A0A0]" />
                    <span>Upload file from device</span>
                  </button>
                  <div className="my-1 h-px bg-[#353535]" />
                  <div className="px-2.5 py-1 text-[11px] font-medium text-[#707070]">
                    Active project files
                  </div>
                  {projectFilePaths.length === 0 ? (
                    <div className="px-2.5 py-1.5 text-[11.5px] text-[#707070]">
                      No active project files yet
                    </div>
                  ) : (
                    <div className="bk-scrollbar max-h-40 overflow-y-auto">
                      {projectFilePaths.slice(0, 15).map((fname) => (
                        <button
                          key={fname}
                          type="button"
                          onClick={() => handleSelectProjectContextFile(fname)}
                          className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left font-mono text-[12px] text-[#A0A0A0] transition-colors hover:bg-[#323232] hover:text-[#F5F5F5]"
                        >
                          <FileCode className="h-3.5 w-3.5 shrink-0 text-[#707070]" />
                          <span className="truncate">{fname}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              <ModelSelector
                models={models}
                selectedModelId={selectedModelId}
                onSelectModel={onSelectModel}
                providers={providers}
                selectedProvider={selectedProvider}
                onSelectProvider={onSelectProvider}
                configuredProviders={configuredProviders}
                onRefreshModels={onRefreshModels}
                isRefreshingModels={isRefreshingModels}
                onOpenWorkstation={onOpenWorkstation}
              />

              <button
                type="button"
                onClick={handleToggleMic}
                className={`flex h-8 w-8 items-center justify-center rounded-lg transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6] ${
                  isRecording
                    ? 'bg-[#3B82F6]/20 text-[#3B82F6]'
                    : 'text-[#A0A0A0] hover:bg-[#3B3B3B] hover:text-[#F5F5F5]'
                }`}
                aria-label={isRecording ? 'Stop voice input' : 'Voice input'}
                title={isRecording ? 'Listening...' : 'Voice input'}
              >
                <Mic className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={onSubmit}
                disabled={!canSend}
                className={`flex h-8 w-8 items-center justify-center rounded-full transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6] ${
                  canSend
                    ? 'bg-[#F5F5F5] text-[#1C1C1C] hover:scale-105 hover:bg-white active:scale-95'
                    : 'cursor-not-allowed bg-[#454545] text-[#808080]'
                }`}
                aria-label="Send message"
                title="Send message"
              >
                <ArrowUp className="h-4 w-4 stroke-[2.25]" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
