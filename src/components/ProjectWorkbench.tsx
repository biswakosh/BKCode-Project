import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Code2,
  Columns2,
  Download,
  FileCode2,
  FilePlus,
  Folder,
  FolderOpen,
  FolderPlus,
  Play,
  Save,
  Terminal,
  Trash2,
  X,
} from 'lucide-react';
import { FileTreeNode, Project, WorkspaceViewMode } from '../types/chat';

interface ProjectWorkbenchProps {
  project: Project;
  projects: Project[];
  fileTree: FileTreeNode[];
  openTabs: string[];
  activeFilePath: string | null;
  activeFileContent: string;
  dirtyMap: Record<string, boolean>;
  isSaving: boolean;
  viewMode: WorkspaceViewMode;
  commandOutput: {
    command: string;
    stdout: string;
    stderr: string;
    exitCode: number;
    durationMs: number;
  } | null;
  isRunningCommand: boolean;
  onSelectProject: (projectId: string) => void;
  onSelectFile: (filePath: string) => void;
  onCloseTab: (filePath: string) => void;
  onChangeFileContent: (content: string) => void;
  onSaveFile: () => void;
  onCreateFile: (filePath: string) => void;
  onCreateFolder: (folderPath: string) => void;
  onDeletePath: (targetPath: string) => void;
  onRunCommand: (command: string) => void;
  onOpenNewProject: () => void;
  onChangeViewMode: (mode: WorkspaceViewMode) => void;
}

function countFiles(nodes: FileTreeNode[]): number {
  let total = 0;
  for (const n of nodes) {
    if (n.type === 'file') total += 1;
    else if (n.children) total += countFiles(n.children);
  }
  return total;
}

function getBaseName(filePath: string): string {
  const idx = filePath.lastIndexOf('/');
  return idx === -1 ? filePath : filePath.slice(idx + 1);
}

export const ProjectWorkbench: React.FC<ProjectWorkbenchProps> = ({
  project,
  projects,
  fileTree,
  openTabs,
  activeFilePath,
  activeFileContent,
  dirtyMap,
  isSaving,
  viewMode,
  commandOutput,
  isRunningCommand,
  onSelectProject,
  onSelectFile,
  onCloseTab,
  onChangeFileContent,
  onSaveFile,
  onCreateFile,
  onCreateFolder,
  onDeletePath,
  onRunCommand,
  onOpenNewProject,
  onChangeViewMode,
}) => {
  const [expandedDirs, setExpandedDirs] = useState<Record<string, boolean>>({
    src: true,
    'src/client': true,
    'src/server': true,
    'src/routes': true,
    'src/components': true,
    server: true,
  });
  const [createMode, setCreateMode] = useState<'none' | 'file' | 'folder'>('none');
  const [newItemPath, setNewItemPath] = useState('');
  const [terminalOpen, setTerminalOpen] = useState(true);
  const [commandInput, setCommandInput] = useState('ls -la');

  const totalFiles = countFiles(fileTree);
  const isCurrentDirty = activeFilePath ? Boolean(dirtyMap[activeFilePath]) : false;

  const toggleDir = (dirPath: string) => {
    setExpandedDirs((prev) => ({ ...prev, [dirPath]: !prev[dirPath] }));
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newItemPath.trim().replace(/^\/+/, '');
    if (!cleaned) return;
    if (createMode === 'folder') {
      onCreateFolder(cleaned);
    } else if (createMode === 'file') {
      onCreateFile(cleaned);
    }
    setNewItemPath('');
    setCreateMode('none');
  };

  const handleRunSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!commandInput.trim() || isRunningCommand) return;
    setTerminalOpen(true);
    onRunCommand(commandInput.trim());
  };

  const handleEditorKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
      e.preventDefault();
      if (activeFilePath && isCurrentDirty) {
        onSaveFile();
      }
      return;
    }
    if (e.key === 'Tab') {
      e.preventDefault();
      const target = e.currentTarget;
      const start = target.selectionStart;
      const end = target.selectionEnd;
      const updated =
        activeFileContent.slice(0, start) + '  ' + activeFileContent.slice(end);
      onChangeFileContent(updated);
      setTimeout(() => {
        target.selectionStart = target.selectionEnd = start + 2;
      }, 0);
    }
  };

  const renderNodes = (nodes: FileTreeNode[], depth = 0): React.ReactNode => {
    return nodes.map((node) => {
      if (node.type === 'folder') {
        const isOpen = expandedDirs[node.path] ?? depth === 0;
        return (
          <div key={node.path}>
            <div
              style={{ paddingLeft: `${depth * 12 + 8}px` }}
              className="group flex items-center justify-between rounded-md py-1 pr-1.5 transition-colors hover:bg-[#272727]"
            >
              <button
                type="button"
                onClick={() => toggleDir(node.path)}
                className="flex min-w-0 flex-1 items-center gap-1.5 text-left text-[12.5px] text-[#B8B8B8] hover:text-[#F5F5F5]"
              >
                {isOpen ? (
                  <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[#707070]" />
                ) : (
                  <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[#707070]" />
                )}
                {isOpen ? (
                  <FolderOpen className="h-3.5 w-3.5 shrink-0 text-[#8A8A8A]" />
                ) : (
                  <Folder className="h-3.5 w-3.5 shrink-0 text-[#8A8A8A]" />
                )}
                <span className="truncate">{node.name}</span>
              </button>
              <button
                type="button"
                onClick={() => onDeletePath(node.path)}
                className="rounded p-0.5 text-[#707070] opacity-0 transition-opacity hover:text-red-400 group-hover:opacity-100"
                title={`Delete ${node.name}`}
                aria-label={`Delete folder ${node.name}`}
              >
                <Trash2 className="h-3 w-3" />
              </button>
            </div>
            {isOpen && node.children && <div>{renderNodes(node.children, depth + 1)}</div>}
          </div>
        );
      }

      const isActive = node.path === activeFilePath;
      const isFileDirty = Boolean(dirtyMap[node.path]);
      return (
        <div
          key={node.path}
          style={{ paddingLeft: `${depth * 12 + 22}px` }}
          className={`group flex items-center justify-between gap-1 rounded-md py-1 pr-1.5 transition-colors ${
            isActive
              ? 'bg-[#2E2E2E] text-[#F5F5F5]'
              : 'text-[#A0A0A0] hover:bg-[#272727] hover:text-[#F5F5F5]'
          }`}
        >
          <button
            type="button"
            onClick={() => onSelectFile(node.path)}
            className="flex min-w-0 flex-1 items-center gap-1.5 text-left text-[12.5px]"
          >
            <FileCode2 className="h-3.5 w-3.5 shrink-0 text-[#3B82F6]" />
            <span className="truncate font-mono text-[12px]">{node.name}</span>
            {isFileDirty && (
              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-amber-400" />
            )}
          </button>
          <button
            type="button"
            onClick={() => onDeletePath(node.path)}
            className="rounded p-0.5 text-[#707070] opacity-0 transition-opacity hover:text-red-400 group-hover:opacity-100"
            title={`Delete ${node.name}`}
            aria-label={`Delete ${node.name}`}
          >
            <Trash2 className="h-3 w-3" />
          </button>
        </div>
      );
    });
  };

  return (
    <section
      aria-label="Project Codebase Workbench"
      className="flex h-full min-h-0 flex-col border-b border-[#323232] bg-[#181818]"
    >
      {/* Workbench Header */}
      <div className="flex h-11 shrink-0 items-center justify-between gap-3 border-b border-[#2C2C2C] bg-[#202020] pl-14 pr-3.5 lg:pl-3.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <select
            value={project.id}
            onChange={(e) => onSelectProject(e.target.value)}
            aria-label="Select project codebase"
            className="max-w-[180px] truncate rounded-md border border-[#353535] bg-[#181818] px-2.5 py-1 text-[12.5px] font-medium text-[#F5F5F5] focus:border-[#3B82F6] focus:outline-none"
          >
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>

          <span className="hidden font-mono text-[11.5px] tabular-nums text-[#707070] sm:inline">
            {totalFiles} files
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onOpenNewProject}
            className="flex items-center gap-1.5 whitespace-nowrap rounded-md border border-[#353535] bg-[#262626] px-2.5 py-1 text-[12px] text-[#E5E5E5] transition-colors hover:bg-[#303030]"
          >
            <FolderPlus className="h-3.5 w-3.5 text-[#A0A0A0]" />
            <span className="hidden sm:inline">New Project</span>
          </button>

          <a
            href={`/api/projects/${encodeURIComponent(project.id)}/export`}
            download={`${project.id}.tar.gz`}
            className="flex items-center gap-1.5 whitespace-nowrap rounded-md border border-[#353535] bg-[#262626] px-2.5 py-1 text-[12px] text-[#E5E5E5] transition-colors hover:bg-[#303030]"
            title="Download full project archive (.tar.gz)"
          >
            <Download className="h-3.5 w-3.5 text-[#A0A0A0]" />
            <span className="hidden sm:inline">Export</span>
          </a>

          <button
            type="button"
            onClick={() => setTerminalOpen((prev) => !prev)}
            className={`flex items-center gap-1.5 whitespace-nowrap rounded-md border px-2.5 py-1 text-[12px] transition-colors ${
              terminalOpen
                ? 'border-[#3B82F6]/50 bg-[#262B36] text-[#F5F5F5]'
                : 'border-[#353535] bg-[#262626] text-[#A0A0A0] hover:text-[#F5F5F5]'
            }`}
          >
            <Terminal className="h-3.5 w-3.5" />
            <span className="hidden md:inline">Terminal</span>
          </button>

          <div
            className="hidden items-center rounded-md border border-[#323232] bg-[#161616] p-0.5 sm:flex"
            role="group"
            aria-label="IDE Layout"
          >
            <button
              type="button"
              onClick={() => onChangeViewMode('split')}
              className={`rounded px-1.5 py-0.5 text-[11px] font-medium transition-colors ${
                viewMode === 'split'
                  ? 'bg-[#2C2C2C] text-[#F5F5F5]'
                  : 'text-[#8A8A8A] hover:text-[#F5F5F5]'
              }`}
              title="Split IDE + Chat"
            >
              <Columns2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onChangeViewMode('ide')}
              className={`rounded px-1.5 py-0.5 text-[11px] font-medium transition-colors ${
                viewMode === 'ide'
                  ? 'bg-[#2C2C2C] text-[#F5F5F5]'
                  : 'text-[#8A8A8A] hover:text-[#F5F5F5]'
              }`}
              title="Full IDE"
            >
              <Code2 className="h-3.5 w-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => onChangeViewMode('chat')}
            className="flex h-7 w-7 items-center justify-center rounded-md text-[#8A8A8A] transition-colors hover:bg-[#2E2E2E] hover:text-[#F5F5F5]"
            aria-label="Close IDE workbench"
            title="Close IDE workbench"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Main Split Area: Explorer + Code Editor */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* File Explorer */}
        <div className="flex w-[205px] shrink-0 flex-col border-r border-[#2C2C2C] bg-[#1B1B1B] sm:w-[240px]">
          <div className="flex items-center justify-between px-3 py-2">
            <span className="text-[11.5px] font-medium text-[#707070]">Explorer</span>
            <div className="flex items-center gap-0.5">
              <button
                type="button"
                onClick={() =>
                  setCreateMode((prev) => (prev === 'file' ? 'none' : 'file'))
                }
                className="flex h-6 w-6 items-center justify-center rounded text-[#8A8A8A] transition-colors hover:bg-[#282828] hover:text-[#F5F5F5]"
                title="New file"
                aria-label="Create new file"
              >
                <FilePlus className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() =>
                  setCreateMode((prev) => (prev === 'folder' ? 'none' : 'folder'))
                }
                className="flex h-6 w-6 items-center justify-center rounded text-[#8A8A8A] transition-colors hover:bg-[#282828] hover:text-[#F5F5F5]"
                title="New folder"
                aria-label="Create new folder"
              >
                <FolderPlus className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {createMode !== 'none' && (
            <form onSubmit={handleCreateSubmit} className="px-2 pb-2">
              <input
                type="text"
                autoFocus
                value={newItemPath}
                onChange={(e) => setNewItemPath(e.target.value)}
                placeholder={
                  createMode === 'folder' ? 'src/services' : 'src/utils/helper.ts'
                }
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    setCreateMode('none');
                    setNewItemPath('');
                  }
                }}
                className="w-full rounded border border-[#3B82F6] bg-[#141414] px-2 py-1 font-mono text-[11.5px] text-[#F5F5F5] placeholder-[#707070] focus:outline-none"
              />
            </form>
          )}

          <div className="bk-scrollbar flex-1 overflow-y-auto px-1.5 pb-3">
            {fileTree.length === 0 ? (
              <p className="px-2 py-2 text-[12px] text-[#707070]">
                Empty project. Create a file or ask BKCode to scaffold code.
              </p>
            ) : (
              renderNodes(fileTree)
            )}
          </div>
        </div>

        {/* Editor & Terminal Column */}
        <div className="flex min-w-0 flex-1 flex-col bg-[#161616]">
          {/* Open File Tabs & Save Action */}
          <div className="flex h-9 shrink-0 items-center justify-between border-b border-[#282828] bg-[#1C1C1C] pr-2.5">
            <div className="bk-scrollbar flex min-w-0 flex-1 items-center overflow-x-auto">
              {openTabs.length === 0 ? (
                <span className="px-3.5 font-mono text-[12px] text-[#707070]">
                  {activeFilePath || 'Select a file to inspect or edit'}
                </span>
              ) : (
                openTabs.map((tabPath) => {
                  const isActive = tabPath === activeFilePath;
                  const tabDirty = Boolean(dirtyMap[tabPath]);
                  return (
                    <div
                      key={tabPath}
                      className={`group flex h-9 shrink-0 items-center gap-1.5 border-r border-[#262626] px-3 text-[12px] transition-colors ${
                        isActive
                          ? 'bg-[#161616] text-[#F5F5F5]'
                          : 'bg-[#1C1C1C] text-[#8A8A8A] hover:bg-[#222222] hover:text-[#D5D5D5]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => onSelectFile(tabPath)}
                        className="flex items-center gap-1.5 font-mono text-[11.5px]"
                        title={tabPath}
                      >
                        <span>{getBaseName(tabPath)}</span>
                        {tabDirty && (
                          <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => onCloseTab(tabPath)}
                        className="rounded p-0.5 text-[#707070] opacity-70 hover:bg-[#2C2C2C] hover:text-[#F5F5F5] group-hover:opacity-100"
                        aria-label={`Close ${tabPath}`}
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  );
                })
              )}
            </div>

            {activeFilePath && (
              <button
                type="button"
                disabled={!isCurrentDirty || isSaving}
                onClick={onSaveFile}
                className="ml-2 flex shrink-0 items-center gap-1.5 rounded-md bg-[#2A2A2A] px-2.5 py-1 text-[11.5px] font-medium text-[#F5F5F5] transition-colors hover:bg-[#363636] disabled:opacity-40"
              >
                <Save className="h-3 w-3" />
                <span>{isSaving ? 'Saving...' : 'Save'}</span>
              </button>
            )}
          </div>

          {/* Code Editor */}
          <div className="min-h-0 flex-1 overflow-hidden">
            {activeFilePath ? (
              <textarea
                value={activeFileContent}
                onChange={(e) => onChangeFileContent(e.target.value)}
                onKeyDown={handleEditorKeyDown}
                spellCheck={false}
                aria-label={`Code editor for ${activeFilePath}`}
                className="bk-scrollbar h-full w-full resize-none bg-[#161616] p-4 font-mono text-[12.5px] leading-relaxed text-[#EAEAEA] focus:outline-none"
              />
            ) : (
              <div className="flex h-full items-center justify-center p-6 text-center text-[13px] text-[#707070]">
                Select any file in the explorer or ask BKCode to generate multi-file software code.
              </div>
            )}
          </div>

          {/* Terminal Runner Drawer */}
          {terminalOpen && (
            <div className="flex h-[155px] shrink-0 flex-col border-t border-[#2E2E2E] bg-[#141414]">
              <div className="flex items-center justify-between gap-2 border-b border-[#242424] bg-[#1B1B1B] px-3 py-1.5">
                <form onSubmit={handleRunSubmit} className="flex min-w-0 flex-1 items-center gap-2">
                  <span className="font-mono text-[11.5px] text-[#3B82F6]">$</span>
                  <input
                    type="text"
                    value={commandInput}
                    onChange={(e) => setCommandInput(e.target.value)}
                    placeholder="Run command inside project (e.g. ls -la, node -v)..."
                    className="min-w-0 flex-1 bg-transparent font-mono text-[12px] text-[#F5F5F5] placeholder-[#707070] focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={isRunningCommand || !commandInput.trim()}
                    className="flex items-center gap-1 rounded bg-[#2D2D2D] px-2 py-0.5 text-[11px] font-medium text-[#F5F5F5] hover:bg-[#3A3A3A] disabled:opacity-40"
                  >
                    <Play className="h-3 w-3" />
                    <span>{isRunningCommand ? 'Running' : 'Run'}</span>
                  </button>
                </form>

                <div className="hidden items-center gap-1 sm:flex">
                  {(project.template === 'python-service'
                    ? ['python3 main.py', 'ls -la']
                    : project.template === 'node-api'
                      ? ['node src/index.mjs', 'ls -la']
                      : project.template === 'fullstack-ts'
                        ? ['ls -la', 'cat package.json']
                        : ['ls -la', 'cat README.md']
                  ).map((cmd) => (
                    <button
                      key={cmd}
                      type="button"
                      onClick={() => {
                        setCommandInput(cmd);
                        onRunCommand(cmd);
                      }}
                      className="rounded border border-[#2E2E2E] bg-[#202020] px-2 py-0.5 font-mono text-[10.5px] text-[#A0A0A0] hover:text-[#F5F5F5]"
                    >
                      {cmd}
                    </button>
                  ))}
                </div>
              </div>

              <div className="bk-scrollbar flex-1 overflow-y-auto p-3 font-mono text-[11.5px] leading-relaxed">
                {!commandOutput ? (
                  <span className="text-[#707070]">
                    Ready to execute commands inside {project.name}.
                  </span>
                ) : (
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[#8A8A8A]">
                      <span>$ {commandOutput.command}</span>
                      <span
                        className={`tabular-nums ${
                          commandOutput.exitCode === 0
                            ? 'text-[#22C55E]'
                            : 'text-red-400'
                        }`}
                      >
                        exit {commandOutput.exitCode} · {commandOutput.durationMs}ms
                      </span>
                    </div>
                    {commandOutput.stdout && (
                      <pre className="whitespace-pre-wrap text-[#E5E5E5]">
                        {commandOutput.stdout}
                      </pre>
                    )}
                    {commandOutput.stderr && (
                      <pre className="whitespace-pre-wrap text-red-300">
                        {commandOutput.stderr}
                      </pre>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
