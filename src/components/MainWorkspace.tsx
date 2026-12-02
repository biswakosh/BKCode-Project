import React from 'react';
import { Code2, Columns2, FolderPlus, PanelLeftOpen } from 'lucide-react';
import {
  AttachmentItem,
  CodexMode,
  Conversation,
  FileTreeNode,
  GeneratedFilePatch,
  ModelOption,
  OpenSourceProvider,
  Project,
  ProviderOption,
  RepositoryOption,
  SuggestedPromptItem,
  WorkspaceOption,
  WorkspaceViewMode,
} from '../types/chat';
import { WelcomeScreen } from './WelcomeScreen';
import { ChatInterface } from './ChatInterface';
import { ChatComposer } from './ChatComposer';
import { ProjectWorkbench } from './ProjectWorkbench';
import { PWAInstallButton } from './PWAInstallButton';

interface MainWorkspaceProps {
  isSidebarOpen: boolean;
  onToggleSidebar: () => void;
  activeConversation: Conversation | null;
  suggestedPrompts: SuggestedPromptItem[];
  onSelectSuggestedPrompt: (prompt: string) => void;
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
  onAddWorkspace: (workspace: string) => void;
  onAddRepository: (repository: string) => void;
  onSelectModel: (modelId: string) => void;
  onSelectProvider: (provider: OpenSourceProvider) => void;
  onRefreshModels: () => void;
  onOpenWorkstation: () => void;
  onSwitchToFallback: () => void;
  onAddAttachments: (files: AttachmentItem[]) => void;
  onAttachProjectFile: (filePath: string) => Promise<void>;
  onRemoveAttachment: (id: string) => void;
  textareaRef: React.RefObject<HTMLTextAreaElement | null>;

  // Real Project Workbench props
  projects: Project[];
  activeProject: Project | null;
  viewMode: WorkspaceViewMode;
  onChangeViewMode: (mode: WorkspaceViewMode) => void;
  onOpenNewProjectModal: () => void;
  onSelectProject: (projectId: string) => void;
  fileTree: FileTreeNode[];
  openTabs: string[];
  activeFilePath: string | null;
  activeFileContent: string;
  dirtyMap: Record<string, boolean>;
  isSavingFile: boolean;
  commandOutput: {
    command: string;
    stdout: string;
    stderr: string;
    exitCode: number;
    durationMs: number;
  } | null;
  isRunningCommand: boolean;
  onSelectFile: (filePath: string) => void;
  onCloseTab: (filePath: string) => void;
  onChangeFileContent: (content: string) => void;
  onSaveFile: () => void;
  onCreateFile: (filePath: string) => void;
  onCreateFolder: (folderPath: string) => void;
  onDeletePath: (targetPath: string) => void;
  onRunCommand: (command: string) => void;
  onApplyFiles: (files: GeneratedFilePatch[]) => Promise<void>;
}

export const MainWorkspace: React.FC<MainWorkspaceProps> = ({
  isSidebarOpen,
  onToggleSidebar,
  activeConversation,
  suggestedPrompts,
  onSelectSuggestedPrompt,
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
  onSwitchToFallback,
  onAddAttachments,
  onAttachProjectFile,
  onRemoveAttachment,
  textareaRef,
  projects,
  activeProject,
  viewMode,
  onChangeViewMode,
  onOpenNewProjectModal,
  onSelectProject,
  fileTree,
  openTabs,
  activeFilePath,
  activeFileContent,
  dirtyMap,
  isSavingFile,
  commandOutput,
  isRunningCommand,
  onSelectFile,
  onCloseTab,
  onChangeFileContent,
  onSaveFile,
  onCreateFile,
  onCreateFolder,
  onDeletePath,
  onRunCommand,
  onApplyFiles,
}) => {
  const selectedModelLabel =
    models.find((m) => m.id === selectedModelId)?.label || 'GPT-6';

  const showWorkbench = Boolean(activeProject) && viewMode !== 'chat';
  const showChatArea = !showWorkbench || viewMode !== 'ide';

  const handleRequestViewMode = (mode: WorkspaceViewMode) => {
    if (mode !== 'chat' && !activeProject) {
      onOpenNewProjectModal();
      return;
    }
    onChangeViewMode(mode);
  };

  return (
    <main className="relative flex min-w-0 flex-1 flex-col overflow-hidden bg-[#1C1C1C]">
      <div
        className={`absolute left-3 top-2.5 z-20 ${
          isSidebarOpen ? 'lg:hidden' : 'block'
        }`}
      >
        <button
          type="button"
          onClick={onToggleSidebar}
          className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#353535] bg-[#242424] text-[#A0A0A0] transition-colors duration-150 hover:bg-[#2E2E2E] hover:text-[#F5F5F5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]"
          aria-label="Open sidebar"
          title="Open sidebar"
        >
          <PanelLeftOpen className="h-4 w-4" />
        </button>
      </div>

      {/* Top quick bar on Welcome Screen when in chat mode */}
      {!activeConversation && viewMode === 'chat' && (
        <div className="flex h-12 shrink-0 items-center justify-end gap-2 px-4 pl-14 sm:px-8">
          <PWAInstallButton />

          <button
            type="button"
            onClick={onOpenNewProjectModal}
            className="flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#353535] bg-[#242424] px-3 py-1.5 text-[12px] font-medium text-[#E5E5E5] transition-colors hover:bg-[#2E2E2E]"
          >
            <FolderPlus className="h-3.5 w-3.5 text-[#3B82F6]" />
            <span>New Project</span>
          </button>

          {activeProject && (
            <button
              type="button"
              onClick={() => onChangeViewMode('split')}
              className="flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#3B82F6]/40 bg-[#262B36] px-3 py-1.5 text-[12px] font-medium text-[#F5F5F5] transition-colors hover:bg-[#2E3646]"
            >
              <Columns2 className="h-3.5 w-3.5 text-[#3B82F6]" />
              <span>Open IDE · {activeProject.name}</span>
            </button>
          )}
        </div>
      )}

      {/* Project Workbench (Split or Full IDE) */}
      {showWorkbench && activeProject && (
        <div
          className={
            viewMode === 'ide'
              ? 'flex min-h-0 flex-1 flex-col'
              : 'flex h-[52%] min-h-[220px] max-h-[60%] shrink-0 flex-col'
          }
        >
          <ProjectWorkbench
            project={activeProject}
            projects={projects}
            fileTree={fileTree}
            openTabs={openTabs}
            activeFilePath={activeFilePath}
            activeFileContent={activeFileContent}
            dirtyMap={dirtyMap}
            isSaving={isSavingFile}
            viewMode={viewMode}
            commandOutput={commandOutput}
            isRunningCommand={isRunningCommand}
            onSelectProject={onSelectProject}
            onSelectFile={onSelectFile}
            onCloseTab={onCloseTab}
            onChangeFileContent={onChangeFileContent}
            onSaveFile={onSaveFile}
            onCreateFile={onCreateFile}
            onCreateFolder={onCreateFolder}
            onDeletePath={onDeletePath}
            onRunCommand={onRunCommand}
            onOpenNewProject={onOpenNewProjectModal}
            onChangeViewMode={handleRequestViewMode}
          />
        </div>
      )}

      {/* Chat & Welcome Area */}
      {showChatArea && (
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
          {activeConversation ? (
            <ChatInterface
              conversation={activeConversation}
              isLoading={isLoading}
              selectedModel={selectedModelLabel}
              activeProject={activeProject}
              viewMode={viewMode}
              onChangeViewMode={handleRequestViewMode}
              onApplyFiles={activeProject ? onApplyFiles : undefined}
              onSwitchToFallback={onSwitchToFallback}
            />
          ) : (
            <WelcomeScreen
              suggestedPrompts={suggestedPrompts}
              onSelectPrompt={onSelectSuggestedPrompt}
              compact={showWorkbench}
            />
          )}

          <div className="shrink-0 px-4 pb-4 pt-2 sm:px-8 sm:pb-5">
            <ChatComposer
              inputValue={inputValue}
              onInputChange={onInputChange}
              onSubmit={onSubmit}
              isLoading={isLoading}
              workspaces={workspaces}
              repositories={repositories}
              models={models}
              providers={providers}
              selectedWorkspace={selectedWorkspace}
              selectedRepository={selectedRepository}
              codexMode={codexMode}
              selectedModelId={selectedModelId}
              selectedProvider={selectedProvider}
              configuredProviders={configuredProviders}
              isRefreshingModels={isRefreshingModels}
              attachments={attachments}
              projectFilePaths={projectFilePaths}
              onSelectWorkspace={onSelectWorkspace}
              onSelectRepository={onSelectRepository}
              onChangeCodexMode={onChangeCodexMode}
              onAddWorkspace={onAddWorkspace}
              onAddRepository={onAddRepository}
              onSelectModel={onSelectModel}
              onSelectProvider={onSelectProvider}
              onRefreshModels={onRefreshModels}
              onOpenWorkstation={onOpenWorkstation}
              onAddAttachments={onAddAttachments}
              onAttachProjectFile={onAttachProjectFile}
              onRemoveAttachment={onRemoveAttachment}
              textareaRef={textareaRef}
            />
          </div>
        </div>
      )}

      {/* Compact switcher bar when in Full IDE mode */}
      {viewMode === 'ide' && activeProject && (
        <div className="flex h-10 shrink-0 items-center justify-between border-t border-[#2E2E2E] bg-[#1E1E1E] px-4 text-[12px] text-[#8A8A8A]">
          <div className="flex items-center gap-2">
            <Code2 className="h-3.5 w-3.5 text-[#3B82F6]" />
            <span>
              Editing <strong className="font-medium text-[#E5E5E5]">{activeProject.name}</strong>
            </span>
          </div>
          <button
            type="button"
            onClick={() => onChangeViewMode('split')}
            className="flex items-center gap-1.5 whitespace-nowrap rounded-md border border-[#353535] bg-[#262626] px-2.5 py-1 text-[11.5px] font-medium text-[#F5F5F5] hover:bg-[#303030]"
          >
            <Columns2 className="h-3.5 w-3.5 text-[#3B82F6]" />
            <span>Show AI Chat</span>
          </button>
        </div>
      )}
    </main>
  );
};
