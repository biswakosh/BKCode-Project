import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  MODEL_OPTIONS,
  OPEN_SOURCE_PROVIDERS,
  REPOSITORY_OPTIONS,
  SUGGESTED_PROMPTS,
  WORKSPACE_OPTIONS,
} from './data/mockData';
import {
  AgentStep,
  AttachmentItem,
  BrowserWorkstationStatus,
  CodexMode,
  Conversation,
  FileTreeNode,
  GeneratedFilePatch,
  Message,
  ModelOption,
  OpenSourceProvider,
  Project,
  ProjectTemplate,
  RailTab,
  RepositoryOption,
  WorkspaceOption,
  WorkspaceViewMode,
  WorkshopStatus,
  WorkstationBridgeStatus,
} from './types/chat';
import {
  generateBrowserWorkstationReply,
  isWebGPUSupported,
  loadBrowserWorkstationModel,
  unloadBrowserWorkstationModel,
} from './services/webgpuWorkstation';
import {
  buildTreeFromPaths,
  cacheProjectFile,
  loadOfflineCache,
  makeFileCacheKey,
  saveOfflineCache,
} from './services/offlineCache';
import {
  extractFilePatchesFromMarkdown,
  stripAgentTags,
} from './utils/filePatchParser';
import {
  buildTemplateTree,
  getStarterTemplateFiles,
} from './utils/projectTemplates';
import { AppLayout } from './components/AppLayout';
import { Sidebar } from './components/Sidebar';
import { MainWorkspace } from './components/MainWorkspace';
import { WorkstationPanel } from './components/WorkstationPanel';
import { NewProjectModal } from './components/NewProjectModal';
import { OfflineIndicator } from './components/OfflineIndicator';

interface ModelsApiResponse {
  ollamaReachable?: boolean;
  ollamaModels?: Array<{
    id: string;
    label: string;
    ollamaModel: string;
    paramsLabel: string;
  }>;
  workstationBridge?: WorkstationBridgeStatus;
  configuredProviders?: Record<string, boolean>;
}

interface DiskProjectMeta {
  id: string;
  name: string;
  repository: string;
  template?: ProjectTemplate;
  description?: string;
  fileCount?: number;
  updatedAt?: string;
}

function formatCurrentTime(): string {
  return new Date().toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });
}

function buildConversationTitle(prompt: string): string {
  const cleaned = prompt.replace(/\s+/g, ' ').trim();
  if (!cleaned) return 'New coding session';
  return cleaned.length > 42 ? `${cleaned.slice(0, 42).trim()}...` : cleaned;
}

function flattenTreeFiles(nodes: FileTreeNode[]): string[] {
  const flat: string[] = [];
  const walk = (items: FileTreeNode[]) => {
    for (const item of items) {
      if (item.type === 'file') flat.push(item.path);
      else if (item.children) walk(item.children);
    }
  };
  walk(nodes);
  return flat;
}

function findFirstFilePath(nodes: FileTreeNode[]): string | null {
  const preferredOrder = [
    'src/App.tsx',
    'src/client/App.tsx',
    'src/server/index.ts',
    'src/index.mjs',
    'main.py',
    'src/index.js',
    'README.md',
  ];

  const flat = flattenTreeFiles(nodes);
  for (const candidate of preferredOrder) {
    if (flat.includes(candidate)) return candidate;
  }
  return flat[0] || null;
}

function countTreeFiles(nodes: FileTreeNode[]): number {
  let count = 0;
  for (const n of nodes) {
    if (n.type === 'file') count += 1;
    else if (n.children) count += countTreeFiles(n.children);
  }
  return count;
}

export default function App() {
  const [isSidebarOpen, setIsSidebarOpen] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    return window.innerWidth >= 1024;
  });

  const [activeRailTab, setActiveRailTab] = useState<RailTab>('chats');
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [hasLoadedConversations, setHasLoadedConversations] = useState(false);
  const [projects, setProjects] = useState<Project[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [activeProjectContext, setActiveProjectContext] = useState<Project | null>(null);

  // Real Disk Project & IDE State
  const [activeProjectId, setActiveProjectId] = useState<string>('');
  const [viewMode, setViewMode] = useState<WorkspaceViewMode>('chat');
  const [isNewProjectModalOpen, setIsNewProjectModalOpen] = useState(false);
  const [fileTree, setFileTree] = useState<FileTreeNode[]>([]);
  const [openTabs, setOpenTabs] = useState<string[]>([]);
  const [activeFilePath, setActiveFilePath] = useState<string | null>(null);
  const [editorContents, setEditorContents] = useState<Record<string, string>>({});
  const [savedContents, setSavedContents] = useState<Record<string, string>>({});
  const [isSavingFile, setIsSavingFile] = useState(false);
  const [isRunningCommand, setIsRunningCommand] = useState(false);
  const [commandOutput, setCommandOutput] = useState<{
    command: string;
    stdout: string;
    stderr: string;
    exitCode: number;
    durationMs: number;
  } | null>(null);

  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [showAllRecents, setShowAllRecents] = useState(false);
  const [isWorkstationOpen, setIsWorkstationOpen] = useState(false);

  const [inputValue, setInputValue] = useState('');
  const [attachments, setAttachments] = useState<AttachmentItem[]>([]);
  const [workspaces, setWorkspaces] = useState<WorkspaceOption[]>(WORKSPACE_OPTIONS);
  const [repositories, setRepositories] = useState<RepositoryOption[]>(REPOSITORY_OPTIONS);
  const [selectedWorkspace, setSelectedWorkspace] = useState(WORKSPACE_OPTIONS[0].name);
  const [selectedRepository, setSelectedRepository] = useState(REPOSITORY_OPTIONS[0].name);
  const [codexMode, setCodexMode] = useState<CodexMode>('full-auto');
  const [selectedModelId, setSelectedModelId] = useState('gpt-6');
  const [selectedProvider, setSelectedProvider] = useState<OpenSourceProvider>('auto');
  const [ollamaModels, setOllamaModels] = useState<ModelOption[]>([]);
  const [configuredProviders, setConfiguredProviders] = useState<Record<string, boolean>>({});
  const [isRefreshingModels, setIsRefreshingModels] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  const [bridgeStatus, setBridgeStatus] = useState<WorkstationBridgeStatus>({
    customEndpointUrl: '',
    customEndpointType: 'none',
    customModels: [],
  });

  const [browserStatus, setBrowserStatus] = useState<BrowserWorkstationStatus>(() => ({
    supported: isWebGPUSupported(),
    status: 'idle',
    activeModelId: null,
    progress: 0,
    progressText: 'No model loaded',
    error: null,
  }));

  const [workshopStatus, setWorkshopStatus] = useState<WorkshopStatus | null>(() => {
    if (typeof window === 'undefined') return null;
    const injected = (window as Window & { __WORKSHOP_CMS__?: Partial<WorkshopStatus> })
      .__WORKSHOP_CMS__;
    if (!injected) return null;
    return {
      running: true,
      backend: injected.backend || 'Workshop CMS',
      version: injected.version || '1.0.0',
      siteTitle: injected.siteTitle || 'BKCode · Workshop',
      activeTheme: injected.activeTheme || 'bkcode',
      activeThemeName: 'BKCode',
      activeThemeEngine: 'Workshop Native',
      themeVariation: injected.themeVariation || 'default',
      accentColor: injected.accentColor || '#3B82F6',
      themeOptions: injected.themeOptions,
      backendConfig: injected.backendConfig,
      adminUrl: injected.adminUrl || '/ws-admin/',
      bkcodeThemeAdminUrl: injected.bkcodeThemeAdminUrl || '/ws-admin/bkcode-theme',
      bkcodeProjectsAdminUrl: injected.bkcodeProjectsAdminUrl || '/ws-admin/bkcode-projects',
      bkcodeAiAdminUrl: injected.bkcodeAiAdminUrl || '/ws-admin/bkcode-ai',
      themesUrl: injected.themesUrl || '/ws-admin/themes',
      restBase: injected.restBase || '/ws-json/ws/v2',
    };
  });

  const appliedBackendDefaultsRef = useRef(false);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const loadFileFromServer = useCallback(async (projectId: string, filePath: string) => {
    try {
      const response = await fetch(
        `/api/projects/${encodeURIComponent(projectId)}/file?path=${encodeURIComponent(filePath)}`,
      );
      if (response.ok) {
        const data = (await response.json()) as { path: string; content: string };
        setEditorContents((prev) => ({ ...prev, [filePath]: data.content }));
        setSavedContents((prev) => ({ ...prev, [filePath]: data.content }));
        setOpenTabs((prev) => (prev.includes(filePath) ? prev : [...prev, filePath]));
        setActiveFilePath(filePath);
        cacheProjectFile(projectId, filePath, data.content);
        return;
      }
    } catch {
      // Fall back to offline cache if local server is offline
    }

    const cached = loadOfflineCache().projectFiles[makeFileCacheKey(projectId, filePath)];
    if (typeof cached === 'string') {
      setEditorContents((prev) => ({ ...prev, [filePath]: cached }));
      setSavedContents((prev) => ({ ...prev, [filePath]: cached }));
      setOpenTabs((prev) => (prev.includes(filePath) ? prev : [...prev, filePath]));
      setActiveFilePath(filePath);
    }
  }, []);

  const loadProjectWorkspace = useCallback(
    async (
      projectId: string,
      preferredFile?: string,
      preloaded?: { tree?: FileTreeNode[]; files?: Record<string, string> },
    ) => {
      if (!projectId) {
        setActiveProjectId('');
        setFileTree([]);
        setOpenTabs([]);
        setActiveFilePath(null);
        setEditorContents({});
        setSavedContents({});
        setCommandOutput(null);
        return;
      }

      setActiveProjectId(projectId);
      setOpenTabs([]);
      setActiveFilePath(null);
      setEditorContents({});
      setSavedContents({});
      setCommandOutput(null);

      if (preloaded?.tree) {
        setFileTree(preloaded.tree);
        if (preloaded.files) {
          setEditorContents(preloaded.files);
          setSavedContents(preloaded.files);
        }
        const target = preferredFile || findFirstFilePath(preloaded.tree);
        if (target) {
          if (preloaded.files && typeof preloaded.files[target] === 'string') {
            setOpenTabs([target]);
            setActiveFilePath(target);
          } else {
            await loadFileFromServer(projectId, target);
          }
        }
        return;
      }

      try {
        const res = await fetch(`/api/projects/${encodeURIComponent(projectId)}/files`);
        if (res.ok) {
          const data = (await res.json()) as { files?: FileTreeNode[] };
          const tree = data.files || [];
          setFileTree(tree);
          const cache = loadOfflineCache();
          saveOfflineCache({
            projectTrees: { ...cache.projectTrees, [projectId]: tree },
          });
          const target = preferredFile || findFirstFilePath(tree);
          if (target) {
            await loadFileFromServer(projectId, target);
          }
          return;
        }
      } catch {
        // Offline cache fallback
      }

      const cachedTree = loadOfflineCache().projectTrees[projectId] || [];
      setFileTree(cachedTree);
      const target = preferredFile || findFirstFilePath(cachedTree);
      if (target) {
        await loadFileFromServer(projectId, target);
      }
    },
    [loadFileFromServer],
  );

  const fetchRealProjects = useCallback(async () => {
    const applyProjectList = (diskProjects: Array<DiskProjectMeta & { isOfflineLocal?: boolean }>) => {
      setProjects((prev) => {
        const expandedLookup = new Map(prev.map((p) => [p.id, p.expanded]));
        const nextProjects: Project[] = diskProjects.map((dp, index) => ({
          id: dp.id,
          name: dp.name,
          repository: dp.repository,
          template: dp.template,
          description: dp.description,
          fileCount: dp.fileCount,
          updatedAt: dp.updatedAt,
          expanded: expandedLookup.get(dp.id) ?? index === 0,
          isOfflineLocal: dp.isOfflineLocal,
        }));
        saveOfflineCache({ projects: nextProjects });
        return nextProjects;
      });

      setRepositories((prev) => {
        const existingNames = new Set(prev.map((r) => r.name));
        const added: RepositoryOption[] = [];
        for (const dp of diskProjects) {
          if (dp.repository && !existingNames.has(dp.repository)) {
            existingNames.add(dp.repository);
            added.push({
              id: `repo-${dp.repository}`,
              name: dp.repository,
              branch: 'main',
            });
          }
        }
        return added.length > 0 ? [...prev, ...added] : prev;
      });

      if (diskProjects.length > 0) {
        const firstId = diskProjects[0].id;
        setActiveProjectId((curr) => {
          if (!curr || !diskProjects.some((d) => d.id === curr)) {
            loadProjectWorkspace(firstId);
            return firstId;
          }
          return curr;
        });
      } else {
        setActiveProjectId('');
        setFileTree([]);
        setViewMode('chat');
      }
    };

    const cachedProjects = loadOfflineCache().projects;

    try {
      const res = await fetch('/api/projects');
      if (res.ok) {
        const data = (await res.json()) as { projects?: DiskProjectMeta[] };
        const serverProjects = data.projects || [];
        const serverIds = new Set(serverProjects.map((p) => p.id));
        const offlineOnly = cachedProjects.filter(
          (cp) => cp.isOfflineLocal && !serverIds.has(cp.id),
        );
        applyProjectList([...offlineOnly, ...serverProjects]);
        return;
      }
    } catch {
      // Offline fallback from cached projects
    }

    if (cachedProjects.length > 0) {
      applyProjectList(cachedProjects);
    }
  }, [loadProjectWorkspace]);

  const fetchStoredConversations = useCallback(async () => {
    try {
      const res = await fetch('/api/conversations');
      if (res.ok) {
        const data = (await res.json()) as { conversations?: Conversation[] };
        if (Array.isArray(data.conversations)) {
          setConversations(data.conversations);
          saveOfflineCache({ conversations: data.conversations });
          setHasLoadedConversations(true);
          return;
        }
      }
    } catch {
      // Fall back to offline cache
    }
    const cached = loadOfflineCache().conversations;
    if (cached.length > 0) {
      setConversations(cached);
    }
    setHasLoadedConversations(true);
  }, []);

  const fetchWorkspaceMeta = useCallback(async () => {
    try {
      const res = await fetch('/api/workspace-meta');
      if (!res.ok) return;
      const data = (await res.json()) as {
        meta?: { workspaces?: WorkspaceOption[]; repositories?: RepositoryOption[] } | null;
      };
      if (data.meta?.workspaces && data.meta.workspaces.length > 0) {
        setWorkspaces(data.meta.workspaces);
      }
      if (data.meta?.repositories && data.meta.repositories.length > 0) {
        setRepositories((prev) => {
          const seen = new Set(prev.map((r) => r.name));
          const merged = [...prev];
          for (const repo of data.meta!.repositories!) {
            if (!seen.has(repo.name)) {
              seen.add(repo.name);
              merged.push(repo);
            }
          }
          return merged;
        });
      }
    } catch {
      // Ignore load error
    }
  }, []);

  // Persist real conversations to both server and offline browser cache
  useEffect(() => {
    if (!hasLoadedConversations) return;
    saveOfflineCache({ conversations });
    const timer = setTimeout(() => {
      fetch('/api/conversations', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ conversations }),
      }).catch(() => {});
    }, 200);
    return () => clearTimeout(timer);
  }, [conversations, hasLoadedConversations]);

  const refreshAvailableModels = useCallback(async () => {
    setIsRefreshingModels(true);
    try {
      const response = await fetch('/api/models');
      if (!response.ok) return;
      const data = (await response.json()) as ModelsApiResponse;
      const detected: ModelOption[] = (data.ollamaModels || []).map((m) => ({
        id: m.id,
        label: m.label,
        description: 'Local Ollama open-weight model',
        category: 'ollama-local',
        isOpenSource: true,
        paramsLabel: m.paramsLabel,
        ollamaModel: m.ollamaModel,
      }));
      setOllamaModels(detected);
      setConfiguredProviders(data.configuredProviders || {});
      if (data.workstationBridge) {
        setBridgeStatus(data.workstationBridge);
      }
    } catch {
      // Ignore discovery error cleanly
    } finally {
      setIsRefreshingModels(false);
    }
  }, []);

  const fetchWorkshopStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/workshop/status');
      if (!res.ok) return;
      const data = (await res.json()) as WorkshopStatus;
      setWorkshopStatus(data);
      if (data.accentColor) {
        document.documentElement.style.setProperty('--accent', data.accentColor);
      }
      if (!appliedBackendDefaultsRef.current && data.backendConfig) {
        appliedBackendDefaultsRef.current = true;
        if (data.backendConfig.defaultCodexMode) {
          setCodexMode(data.backendConfig.defaultCodexMode);
        }
        if (data.backendConfig.defaultModelId) {
          setSelectedModelId(data.backendConfig.defaultModelId);
        }
        if (data.backendConfig.defaultProvider) {
          setSelectedProvider(data.backendConfig.defaultProvider);
        }
      }
    } catch {
      // Offline / startup fallback
    }
  }, []);

  useEffect(() => {
    refreshAvailableModels();
    fetchRealProjects();
    fetchStoredConversations();
    fetchWorkspaceMeta();
    fetchWorkshopStatus();
  }, [
    refreshAvailableModels,
    fetchRealProjects,
    fetchStoredConversations,
    fetchWorkspaceMeta,
    fetchWorkshopStatus,
  ]);

  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth >= 1024) {
        setIsSidebarOpen(true);
      }
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const allModels = useMemo(() => {
    const externalCustomModels: ModelOption[] = (bridgeStatus.customModels || []).map(
      (m) => ({
        id: m.id,
        label: m.label,
        description: `Connected workstation (${bridgeStatus.customEndpointUrl})`,
        category: 'ollama-local',
        isOpenSource: true,
        paramsLabel: m.paramsLabel,
        ollamaModel: m.modelName,
        huggingFaceModel: m.modelName,
      }),
    );

    const seen = new Set<string>();
    const merged: ModelOption[] = [];
    for (const item of [...externalCustomModels, ...ollamaModels, ...MODEL_OPTIONS]) {
      if (!seen.has(item.id)) {
        seen.add(item.id);
        merged.push(item);
      }
    }
    return merged;
  }, [bridgeStatus.customModels, bridgeStatus.customEndpointUrl, ollamaModels]);

  const activeModelConfig = useMemo(
    () => allModels.find((m) => m.id === selectedModelId) || MODEL_OPTIONS[0],
    [allModels, selectedModelId],
  );

  const activeProject = useMemo(
    () => projects.find((p) => p.id === activeProjectId) || null,
    [projects, activeProjectId],
  );

  const projectFilePaths = useMemo(() => flattenTreeFiles(fileTree), [fileTree]);

  const dirtyMap = useMemo(() => {
    const map: Record<string, boolean> = {};
    for (const tabPath of openTabs) {
      map[tabPath] =
        (editorContents[tabPath] ?? '') !== (savedContents[tabPath] ?? '');
    }
    return map;
  }, [openTabs, editorContents, savedContents]);

  const activeFileContent = activeFilePath ? editorContents[activeFilePath] ?? '' : '';

  const filteredConversations = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) return conversations;
    return conversations.filter(
      (conv) =>
        conv.title.toLowerCase().includes(query) ||
        conv.projectLabel.toLowerCase().includes(query) ||
        conv.messages.some((m) => m.content.toLowerCase().includes(query)),
    );
  }, [conversations, searchQuery]);

  const activeConversation = useMemo(
    () => conversations.find((c) => c.id === activeConversationId) || null,
    [conversations, activeConversationId],
  );

  const persistWorkspaceMeta = (
    nextWorkspaces: WorkspaceOption[],
    nextRepositories: RepositoryOption[],
  ) => {
    fetch('/api/workspace-meta', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        workspaces: nextWorkspaces,
        repositories: nextRepositories,
      }),
    }).catch(() => {});
  };

  const handleAddWorkspace = (name: string) => {
    if (workspaces.some((w) => w.name === name)) return;
    const next = [...workspaces, { id: `ws-${Date.now()}`, name }];
    setWorkspaces(next);
    persistWorkspaceMeta(next, repositories);
  };

  const handleAddRepository = (name: string) => {
    if (repositories.some((r) => r.name === name)) return;
    const next = [...repositories, { id: `repo-${Date.now()}`, name, branch: 'main' }];
    setRepositories(next);
    persistWorkspaceMeta(workspaces, next);
  };

  const handleLoadBrowserModel = async (model: ModelOption) => {
    if (!model.webllmModelId) return;
    setBrowserStatus((prev) => ({
      ...prev,
      status: 'loading',
      activeModelId: model.id,
      progress: 2,
      progressText: `Initializing ${model.label}...`,
      error: null,
    }));
    try {
      await loadBrowserWorkstationModel(model.webllmModelId, (progress, text) => {
        setBrowserStatus((prev) => ({
          ...prev,
          progress,
          progressText: text,
        }));
      });
      setBrowserStatus((prev) => ({
        ...prev,
        status: 'ready',
        progress: 100,
        progressText: 'Model ready on WebGPU',
      }));
    } catch (err) {
      setBrowserStatus((prev) => ({
        ...prev,
        status: 'error',
        error: err instanceof Error ? err.message : 'Failed to load WebGPU model',
      }));
    }
  };

  const handleUnloadBrowserModel = async () => {
    await unloadBrowserWorkstationModel();
    setBrowserStatus((prev) => ({
      ...prev,
      status: 'idle',
      activeModelId: null,
      progress: 0,
      progressText: 'No model loaded',
      error: null,
    }));
  };

  const handleConnectEndpoint = async (url: string): Promise<string | null> => {
    try {
      const response = await fetch('/api/workstation/connect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url }),
      });
      const data = await response.json();
      if (!response.ok) {
        return data?.error || 'Could not connect to workstation endpoint.';
      }
      await refreshAvailableModels();
      return null;
    } catch (err) {
      return err instanceof Error ? err.message : 'Connection failed.';
    }
  };

  const handleToggleSidebar = () => {
    setIsSidebarOpen((prev) => !prev);
  };

  const handleToggleSearch = () => {
    setIsSearchOpen((prev) => {
      if (prev) setSearchQuery('');
      return !prev;
    });
  };

  const handleNewChat = () => {
    setActiveConversationId(null);
    setActiveProjectContext(null);
    setActiveRailTab('chats');
    if (viewMode === 'ide') setViewMode('split');
    if (window.innerWidth < 1024) {
      setIsSidebarOpen(false);
    }
    setTimeout(() => textareaRef.current?.focus(), 60);
  };

  const handleSelectConversation = (id: string) => {
    setActiveConversationId(id);
    setConversations((prev) =>
      prev.map((c) => (c.id === id ? { ...c, unread: false } : c)),
    );
    const chosen = conversations.find((c) => c.id === id);
    if (chosen) {
      setSelectedWorkspace(chosen.workspace);
      setSelectedRepository(chosen.repository);
      if (chosen.projectId && projects.some((p) => p.id === chosen.projectId)) {
        if (chosen.projectId !== activeProjectId) {
          loadProjectWorkspace(chosen.projectId);
        }
      }
    }
    if (viewMode === 'ide') setViewMode('split');
    if (window.innerWidth < 1024) {
      setIsSidebarOpen(false);
    }
  };

  const handleDeleteConversation = async (id: string) => {
    setConversations((prev) => prev.filter((c) => c.id !== id));
    if (activeConversationId === id) {
      setActiveConversationId(null);
    }
    await fetch(`/api/conversations/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }).catch(() => {});
  };

  const handleToggleProject = (projectId: string) => {
    setProjects((prev) =>
      prev.map((p) => (p.id === projectId ? { ...p, expanded: !p.expanded } : p)),
    );
  };

  const handleOpenProjectIDE = (project: Project) => {
    setSelectedRepository(project.repository);
    if (project.id !== activeProjectId || fileTree.length === 0) {
      void loadProjectWorkspace(project.id);
    }
    if (viewMode === 'chat') {
      setViewMode('split');
    }
    if (window.innerWidth < 1024) {
      setIsSidebarOpen(false);
    }
  };

  const handleDeleteProject = async (projectId: string) => {
    const targetProject = projects.find((p) => p.id === projectId);
    if (!targetProject?.isOfflineLocal) {
      try {
        const res = await fetch(`/api/projects/${encodeURIComponent(projectId)}`, {
          method: 'DELETE',
        });
        if (!res.ok && res.status !== 404) return;
      } catch {
        // Allow deleting locally even if offline
      }
    }

    const remaining = projects.filter((p) => p.id !== projectId);
    setProjects(remaining);

    const cache = loadOfflineCache();
    const nextTrees = { ...cache.projectTrees };
    delete nextTrees[projectId];
    const nextFiles = { ...cache.projectFiles };
    for (const key of Object.keys(nextFiles)) {
      if (key.startsWith(`${projectId}::`)) {
        delete nextFiles[key];
      }
    }
    saveOfflineCache({
      projects: remaining,
      projectTrees: nextTrees,
      projectFiles: nextFiles,
    });

    if (activeProjectId === projectId) {
      if (remaining.length > 0) {
        await loadProjectWorkspace(remaining[0].id);
      } else {
        await loadProjectWorkspace('');
        setViewMode('chat');
      }
    }
  };

  const handleNewChatInProject = (project: Project) => {
    setActiveConversationId(null);
    setActiveProjectContext(project);
    setSelectedRepository(project.repository);
    if (project.id !== activeProjectId) {
      loadProjectWorkspace(project.id);
    }
    if (viewMode === 'ide') setViewMode('split');
    if (window.innerWidth < 1024) {
      setIsSidebarOpen(false);
    }
    setTimeout(() => textareaRef.current?.focus(), 60);
  };

  const handleSelectFile = (filePath: string) => {
    if (filePath in editorContents) {
      setOpenTabs((prev) => (prev.includes(filePath) ? prev : [...prev, filePath]));
      setActiveFilePath(filePath);
      return;
    }
    if (activeProject) {
      loadFileFromServer(activeProject.id, filePath);
    }
  };

  const handleAttachProjectFile = async (filePath: string) => {
    if (!activeProject) return;
    let content = editorContents[filePath];
    if (typeof content !== 'string') {
      try {
        const res = await fetch(
          `/api/projects/${encodeURIComponent(activeProject.id)}/file?path=${encodeURIComponent(filePath)}`,
        );
        if (res.ok) {
          const data = (await res.json()) as { content: string };
          content = data.content;
        }
      } catch {
        content = '';
      }
    }
    setAttachments((prev) => [
      ...prev,
      {
        id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: filePath,
        size: (content || '').length,
        type: 'text/plain',
        content: content || '',
      },
    ]);
  };

  const handleCloseTab = (filePath: string) => {
    setOpenTabs((prev) => {
      const next = prev.filter((p) => p !== filePath);
      if (activeFilePath === filePath) {
        setActiveFilePath(next[next.length - 1] || null);
      }
      return next;
    });
  };

  const handleChangeFileContent = (content: string) => {
    if (!activeFilePath) return;
    setEditorContents((prev) => ({ ...prev, [activeFilePath]: content }));
  };

  const handleSaveFile = async () => {
    if (!activeProject || !activeFilePath || isSavingFile) return;
    const content = editorContents[activeFilePath] ?? '';
    setIsSavingFile(true);
    try {
      let updatedTree: FileTreeNode[] | undefined;
      if (!activeProject.isOfflineLocal) {
        try {
          const res = await fetch(
            `/api/projects/${encodeURIComponent(activeProject.id)}/file`,
            {
              method: 'PUT',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ path: activeFilePath, content }),
            },
          );
          if (res.ok) {
            const data = (await res.json()) as { files?: FileTreeNode[] };
            updatedTree = data.files;
          }
        } catch {
          // Offline fallback below
        }
      }
      setSavedContents((prev) => ({ ...prev, [activeFilePath]: content }));
      cacheProjectFile(activeProject.id, activeFilePath, content);
      if (updatedTree) {
        setFileTree(updatedTree);
        const count = countTreeFiles(updatedTree);
        setProjects((prev) =>
          prev.map((p) => (p.id === activeProject.id ? { ...p, fileCount: count } : p)),
        );
        const cache = loadOfflineCache();
        saveOfflineCache({
          projectTrees: { ...cache.projectTrees, [activeProject.id]: updatedTree },
        });
      }
    } finally {
      setIsSavingFile(false);
    }
  };

  const handleCreateFile = async (filePath: string) => {
    if (!activeProject) return;
    let updatedTree: FileTreeNode[] | undefined;
    if (!activeProject.isOfflineLocal) {
      try {
        const res = await fetch(
          `/api/projects/${encodeURIComponent(activeProject.id)}/file`,
          {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ path: filePath, content: '' }),
          },
        );
        if (res.ok) {
          const data = (await res.json()) as { files?: FileTreeNode[] };
          updatedTree = data.files;
        }
      } catch {
        // Offline fallback below
      }
    }
    if (!updatedTree) {
      const mergedPaths = Array.from(new Set([...flattenTreeFiles(fileTree), filePath]));
      updatedTree = buildTreeFromPaths(mergedPaths);
    }
    setFileTree(updatedTree);
    const count = countTreeFiles(updatedTree);
    setProjects((prev) =>
      prev.map((p) => (p.id === activeProject.id ? { ...p, fileCount: count } : p)),
    );
    cacheProjectFile(activeProject.id, filePath, '');
    const cache = loadOfflineCache();
    saveOfflineCache({
      projectTrees: { ...cache.projectTrees, [activeProject.id]: updatedTree },
    });
    setEditorContents((prev) => ({ ...prev, [filePath]: '' }));
    setSavedContents((prev) => ({ ...prev, [filePath]: '' }));
    setOpenTabs((prev) => (prev.includes(filePath) ? prev : [...prev, filePath]));
    setActiveFilePath(filePath);
  };

  const handleCreateFolder = async (folderPath: string) => {
    if (!activeProject) return;
    const res = await fetch(
      `/api/projects/${encodeURIComponent(activeProject.id)}/folder`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path: folderPath }),
      },
    ).catch(() => null);
    if (!res || !res.ok) return;
    const data = (await res.json()) as { files?: FileTreeNode[] };
    if (data.files) setFileTree(data.files);
  };

  const handleDeletePath = async (targetPath: string) => {
    if (!activeProject) return;
    let updatedTree: FileTreeNode[] | undefined;
    if (!activeProject.isOfflineLocal) {
      try {
        const res = await fetch(
          `/api/projects/${encodeURIComponent(activeProject.id)}/file?path=${encodeURIComponent(targetPath)}`,
          { method: 'DELETE' },
        );
        if (res.ok) {
          const data = (await res.json()) as { files?: FileTreeNode[] };
          updatedTree = data.files;
        }
      } catch {
        // Offline fallback below
      }
    }
    if (!updatedTree) {
      const remainingPaths = flattenTreeFiles(fileTree).filter(
        (p) => p !== targetPath && !p.startsWith(`${targetPath}/`),
      );
      updatedTree = buildTreeFromPaths(remainingPaths);
    }
    setFileTree(updatedTree);
    const count = countTreeFiles(updatedTree);
    setProjects((prev) =>
      prev.map((p) => (p.id === activeProject.id ? { ...p, fileCount: count } : p)),
    );
    const cache = loadOfflineCache();
    saveOfflineCache({
      projectTrees: { ...cache.projectTrees, [activeProject.id]: updatedTree },
    });
    setOpenTabs((prev) => {
      const next = prev.filter(
        (p) => p !== targetPath && !p.startsWith(`${targetPath}/`),
      );
      if (
        activeFilePath &&
        (activeFilePath === targetPath || activeFilePath.startsWith(`${targetPath}/`))
      ) {
        setActiveFilePath(next[next.length - 1] || null);
      }
      return next;
    });
  };

  const handleRunCommand = async (command: string) => {
    if (!activeProject || isRunningCommand) return;
    setIsRunningCommand(true);
    try {
      const res = await fetch(
        `/api/projects/${encodeURIComponent(activeProject.id)}/run`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ command }),
        },
      );
      const data = await res.json();
      if (!res.ok) {
        setCommandOutput({
          command,
          stdout: '',
          stderr: data?.error || 'Command failed',
          exitCode: 1,
          durationMs: 0,
        });
        return;
      }
      setCommandOutput({
        command,
        stdout: data.stdout || '',
        stderr: data.stderr || '',
        exitCode: data.exitCode ?? 0,
        durationMs: data.durationMs ?? 0,
      });
      if (data.files) {
        setFileTree(data.files);
        const count = countTreeFiles(data.files);
        setProjects((prev) =>
          prev.map((p) => (p.id === activeProject.id ? { ...p, fileCount: count } : p)),
        );
      }
    } finally {
      setIsRunningCommand(false);
    }
  };

  const handleApplyFiles = async (
    patches: GeneratedFilePatch[],
    targetProjectOverride?: Project | null,
  ) => {
    const targetProj = targetProjectOverride || activeProject;
    if (!targetProj || patches.length === 0) return;

    let tree: FileTreeNode[] | undefined;
    let writtenPaths = patches.map((p) => p.path);

    try {
      const res = await fetch(
        `/api/projects/${encodeURIComponent(targetProj.id)}/apply-files`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            files: patches.map((p) => ({ path: p.path, content: p.content })),
          }),
        },
      );
      if (res.ok) {
        const data = (await res.json()) as {
          written?: string[];
          files?: FileTreeNode[];
        };
        if (data.written) writtenPaths = data.written;
        if (data.files) tree = data.files;
      }
    } catch {
      // Offline browser cache fallback when local Node server is unreachable
      const mergedPaths = Array.from(
        new Set([...flattenTreeFiles(fileTree), ...writtenPaths]),
      );
      tree = buildTreeFromPaths(mergedPaths);
    }

    const updatedEditor: Record<string, string> = {};
    for (const patch of patches) {
      updatedEditor[patch.path] = patch.content;
      cacheProjectFile(targetProj.id, patch.path, patch.content);
    }

    if (tree) {
      setFileTree(tree);
      const count = countTreeFiles(tree);
      setProjects((prev) =>
        prev.map((p) => (p.id === targetProj.id ? { ...p, fileCount: count } : p)),
      );
      const cache = loadOfflineCache();
      saveOfflineCache({
        projectTrees: { ...cache.projectTrees, [targetProj.id]: tree },
      });
    }

    setEditorContents((prev) => ({ ...prev, ...updatedEditor }));
    setSavedContents((prev) => ({ ...prev, ...updatedEditor }));

    const firstWritten = writtenPaths[0] || patches[0].path;
    if (firstWritten) {
      setOpenTabs((prev) => {
        const merged = [...prev];
        for (const patch of patches) {
          if (!merged.includes(patch.path)) merged.push(patch.path);
        }
        return merged;
      });
      setActiveFilePath(firstWritten);
    }

    if (viewMode === 'chat') {
      setViewMode('split');
    }
  };

  const submitPromptText = async (
    rawText: string,
    overrideProject?: Project | null,
    forceNewConversation = false,
  ) => {
    const trimmed = rawText.trim();
    if ((!trimmed && attachments.length === 0) || isLoading) return;

    const messageText =
      trimmed || `Analyze attached file(s): ${attachments.map((a) => a.name).join(', ')}`;

    const userMessage: Message = {
      id: `msg-${Date.now()}`,
      role: 'user',
      content: messageText,
      timestamp: formatCurrentTime(),
      attachments:
        attachments.length > 0
          ? attachments.map((a) => ({ id: a.id, name: a.name, size: a.size, type: a.type }))
          : undefined,
    };

    const currentAttachments = [...attachments];
    const submittedModel = activeModelConfig;
    const effectiveProvider: OpenSourceProvider =
      submittedModel.category === 'ollama-local'
        ? bridgeStatus.customEndpointType === 'openai'
          ? 'custom'
          : 'ollama'
        : selectedProvider;

    const targetProj = overrideProject || activeProjectContext || activeProject;

    setInputValue('');
    setAttachments([]);
    setIsLoading(true);

    let targetConversationId = forceNewConversation ? null : activeConversationId;
    let updatedMessages: Message[] = [userMessage];

    if (!targetConversationId) {
      const newConvId = `conv-${Date.now()}`;
      const newConversation: Conversation = {
        id: newConvId,
        title: buildConversationTitle(messageText),
        projectId: targetProj?.id || '',
        projectLabel: targetProj?.name || selectedWorkspace,
        unread: false,
        updatedAt: 'Just now',
        workspace: selectedWorkspace,
        repository: targetProj?.repository || selectedRepository,
        messages: [userMessage],
      };

      setConversations((prev) => [newConversation, ...prev]);
      setActiveConversationId(newConvId);
      setActiveProjectContext(null);
      targetConversationId = newConvId;
    } else {
      const existing = conversations.find((c) => c.id === targetConversationId);
      updatedMessages = [...(existing?.messages || []), userMessage];
      setConversations((prev) =>
        prev.map((c) =>
          c.id === targetConversationId
            ? {
                ...c,
                messages: updatedMessages,
                updatedAt: 'Just now',
                unread: false,
              }
            : c,
        ),
      );
    }

    try {
      // Browser GPU Workstation (WebGPU via @mlc-ai/web-llm — 100% offline capable)
      if (
        submittedModel.category === 'workstation-browser' &&
        submittedModel.webllmModelId
      ) {
        const steps: AgentStep[] = [];
        if (targetProj) {
          steps.push({
            id: `step-${Date.now()}-1`,
            kind: 'inspect',
            title: `Scanned ${targetProj.name}`,
            detail: `${projectFilePaths.length} file${projectFilePaths.length === 1 ? '' : 's'} in workspace`,
            status: 'done',
          });
        }
        if (activeFilePath && activeFileContent) {
          steps.push({
            id: `step-${Date.now()}-2`,
            kind: 'read',
            title: 'Read active file context',
            detail: activeFilePath,
            status: 'done',
          });
        }

        const activeCtx =
          activeFilePath && activeFileContent
            ? `\nCurrently open file (${activeFilePath}):\n\`\`\`\n${activeFileContent.slice(0, 3000)}\n\`\`\``
            : '';
        const treeCtx =
          projectFilePaths.length > 0
            ? `\nProject files:\n${projectFilePaths.slice(0, 40).map((p) => `- ${p}`).join('\n')}`
            : '';
        const attachCtx =
          currentAttachments.length > 0
            ? `\nAttached files:\n${currentAttachments
                .map((a) =>
                  a.content
                    ? `--- ${a.name} ---\n\`\`\`\n${a.content.slice(0, 2500)}\n\`\`\``
                    : `- ${a.name}`,
                )
                .join('\n')}`
            : '';
        const systemInstruction = `You are BKCode Codex Agent operating offline inside "${selectedWorkspace}" / "${selectedRepository}" for project "${targetProj?.name || 'Workspace'}". When writing or updating files, annotate every code block with file="relative/path.ext" in the fence header (e.g. \`\`\`tsx file="src/App.tsx").${treeCtx}${attachCtx}${activeCtx}`;

        setBrowserStatus((prev) => ({
          ...prev,
          status: 'loading',
          activeModelId: submittedModel.id,
        }));

        const rawReply = await generateBrowserWorkstationReply(
          submittedModel.webllmModelId,
          systemInstruction,
          updatedMessages.map((m) => ({ role: m.role, content: m.content })),
          (progress, text) => {
            setBrowserStatus((prev) => ({
              ...prev,
              progress,
              progressText: text,
            }));
          },
        );

        setBrowserStatus((prev) => ({
          ...prev,
          status: 'ready',
          progress: 100,
          progressText: 'Model ready on WebGPU (Offline Ready)',
        }));

        const cleanReply = stripAgentTags(rawReply);
        const patches = extractFilePatchesFromMarkdown(cleanReply);
        let appliedFiles: string[] = [];

        if (targetProj && codexMode !== 'suggest' && patches.length > 0) {
          await handleApplyFiles(patches, targetProj);
          appliedFiles = patches.map((p) => p.path);
          steps.push({
            id: `step-${Date.now()}-3`,
            kind: 'write',
            title: `Applied ${appliedFiles.length} file${appliedFiles.length === 1 ? '' : 's'}`,
            detail: appliedFiles.join(', '),
            status: 'done',
          });
        }

        const assistantMessage: Message = {
          id: `msg-${Date.now() + 1}`,
          role: 'assistant',
          content: cleanReply,
          model: submittedModel.label,
          providerUsed: 'Browser GPU (WebGPU Offline)',
          timestamp: formatCurrentTime(),
          agentMode: codexMode,
          agentSteps: steps.length > 0 ? steps : undefined,
          appliedFiles: appliedFiles.length > 0 ? appliedFiles : undefined,
        };

        setConversations((prev) =>
          prev.map((c) =>
            c.id === targetConversationId
              ? { ...c, messages: [...c.messages, assistantMessage] }
              : c,
          ),
        );
        return;
      }

      // Codex Agent Execution Loop (Ollama / LM Studio / Cloud / Local Offline Built-in)
      const response = await fetch('/api/agent/execute', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: updatedMessages.map((m) => ({
            role: m.role,
            content: m.content,
          })),
          model: submittedModel.label,
          modelConfig: submittedModel,
          provider: effectiveProvider,
          workspace: selectedWorkspace,
          repository: targetProj?.repository || selectedRepository,
          projectId: targetProj?.id || undefined,
          projectName: targetProj?.name || undefined,
          activeFilePath: activeFilePath || undefined,
          activeFileContent: activeFilePath ? activeFileContent : undefined,
          attachments: currentAttachments,
          codexMode,
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data?.error || 'Request failed');
      }

      // Sync any files written onto disk by Codex directly into the live IDE editor & file tree
      if (targetProj && data.updatedFileContents && Object.keys(data.updatedFileContents).length > 0) {
        const updatedMap = data.updatedFileContents as Record<string, string>;
        setEditorContents((prev) => ({ ...prev, ...updatedMap }));
        setSavedContents((prev) => ({ ...prev, ...updatedMap }));
        for (const [fPath, fContent] of Object.entries(updatedMap)) {
          cacheProjectFile(targetProj.id, fPath, fContent);
        }
        const writtenList = Object.keys(updatedMap);
        setOpenTabs((prev) => {
          const merged = [...prev];
          for (const fp of writtenList) {
            if (!merged.includes(fp)) merged.push(fp);
          }
          return merged;
        });
        if (writtenList[0]) {
          setActiveFilePath(writtenList[0]);
        }
        if (viewMode === 'chat') {
          setViewMode('split');
        }
      }

      if (targetProj && Array.isArray(data.fileTree)) {
        setFileTree(data.fileTree);
        const count = countTreeFiles(data.fileTree);
        setProjects((prev) =>
          prev.map((p) => (p.id === targetProj.id ? { ...p, fileCount: count } : p)),
        );
        const cache = loadOfflineCache();
        saveOfflineCache({
          projectTrees: { ...cache.projectTrees, [targetProj.id]: data.fileTree },
        });
      }

      if (data.commandResult) {
        setCommandOutput(data.commandResult);
      }

      const assistantMessage: Message = {
        id: `msg-${Date.now() + 1}`,
        role: 'assistant',
        content: data.reply,
        model: submittedModel.label,
        providerUsed: data.providerUsed,
        timestamp: formatCurrentTime(),
        agentMode: codexMode,
        agentSteps: Array.isArray(data.agentSteps) ? data.agentSteps : undefined,
        appliedFiles: Array.isArray(data.appliedFiles) ? data.appliedFiles : undefined,
      };

      setConversations((prev) =>
        prev.map((c) =>
          c.id === targetConversationId
            ? { ...c, messages: [...c.messages, assistantMessage] }
            : c,
        ),
      );
    } catch (err) {
      const errorText =
        err instanceof Error
          ? err.message
          : 'Unable to reach BKCode backend. Please try again.';
      const errorMessage: Message = {
        id: `msg-${Date.now() + 1}`,
        role: 'assistant',
        content: errorText,
        model: submittedModel.label,
        timestamp: formatCurrentTime(),
        isError: true,
      };
      setConversations((prev) =>
        prev.map((c) =>
          c.id === targetConversationId
            ? { ...c, messages: [...c.messages, errorMessage] }
            : c,
        ),
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handleCreateRealProject = async (input: {
    name: string;
    repository: string;
    template: ProjectTemplate;
    description: string;
    initialPrompt?: string;
  }) => {
    const starterFiles = getStarterTemplateFiles(
      input.name,
      input.template,
      input.description,
    );
    const starterTree = buildTemplateTree(starterFiles);

    let createdProject: Project | null = null;
    let initialTree: FileTreeNode[] = starterTree;

    try {
      const res = await fetch('/api/projects', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: input.name,
          repository: input.repository,
          template: input.template,
          description: input.description,
        }),
      });

      if (!res.ok) {
        const errPayload = (await res.json().catch(() => null)) as {
          error?: string;
        } | null;
        throw new Error(
          errPayload?.error || `Server returned status ${res.status}`,
        );
      }

      const data = (await res.json()) as {
        project: DiskProjectMeta;
        files?: FileTreeNode[];
      };

      createdProject = {
        id: data.project.id,
        name: data.project.name,
        repository: data.project.repository,
        template: data.project.template,
        description: data.project.description,
        fileCount: data.project.fileCount ?? Object.keys(starterFiles).length,
        updatedAt: data.project.updatedAt,
        expanded: true,
      };
      if (Array.isArray(data.files) && data.files.length > 0) {
        initialTree = data.files;
      }
    } catch (err) {
      // If server responded with a validation error (non-network error), surface it in modal
      if (
        err instanceof Error &&
        err.message.startsWith('Server returned status')
      ) {
        throw err;
      }
      if (
        err instanceof Error &&
        !err.message.toLowerCase().includes('fetch') &&
        !err.message.toLowerCase().includes('network') &&
        navigator.onLine
      ) {
        throw err;
      }

      // Seamless offline PWA fallback when backend is unreachable
      const slugPart = input.name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 32);
      const offlineId = slugPart
        ? `proj-${slugPart}-${Date.now().toString().slice(-4)}`
        : `proj-${Date.now()}`;
      createdProject = {
        id: offlineId,
        name: input.name,
        repository: input.repository || 'monorepo',
        template: input.template,
        description: input.description,
        fileCount: Object.keys(starterFiles).length,
        updatedAt: new Date().toISOString(),
        expanded: true,
        isOfflineLocal: true,
      };
    }

    const nextCache = loadOfflineCache();
    const updatedCachedProjects = [
      createdProject,
      ...nextCache.projects.filter((p) => p.id !== createdProject!.id),
    ];
    const updatedFileCache = { ...nextCache.projectFiles };
    for (const [fPath, fContent] of Object.entries(starterFiles)) {
      updatedFileCache[makeFileCacheKey(createdProject.id, fPath)] = fContent;
    }
    saveOfflineCache({
      projects: updatedCachedProjects,
      projectTrees: {
        ...nextCache.projectTrees,
        [createdProject.id]: initialTree,
      },
      projectFiles: updatedFileCache,
    });

    setProjects((prev) => [
      createdProject!,
      ...prev.filter((p) => p.id !== createdProject!.id),
    ]);
    handleAddRepository(createdProject.repository);
    setSelectedRepository(createdProject.repository);
    setActiveProjectContext(createdProject);
    setViewMode('split');

    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      setIsSidebarOpen(false);
    }

    await loadProjectWorkspace(createdProject.id, undefined, {
      tree: initialTree,
      files: starterFiles,
    });

    if (input.initialPrompt) {
      void submitPromptText(input.initialPrompt, createdProject, true);
    }
  };

  const handleMarkAllRead = () => {
    setConversations((prev) => prev.map((c) => ({ ...c, unread: false })));
  };

  const handleSelectSuggestedPrompt = (promptText: string) => {
    setInputValue(promptText);
    setTimeout(() => {
      textareaRef.current?.focus();
    }, 20);
  };

  const handleAddAttachments = (files: AttachmentItem[]) => {
    setAttachments((prev) => [...prev, ...files]);
  };

  const handleRemoveAttachment = (id: string) => {
    setAttachments((prev) => prev.filter((item) => item.id !== id));
  };

  const handleSwitchToFallback = () => {
    setSelectedModelId('gpt-6');
    textareaRef.current?.focus();
  };

  const handleSubmitMessage = async () => {
    await submitPromptText(inputValue);
  };

  return (
    <>
      <AppLayout
        sidebar={
          <Sidebar
            isOpen={isSidebarOpen}
            workshopStatus={workshopStatus}
            activeRailTab={activeRailTab}
            onSelectRailTab={setActiveRailTab}
            conversations={filteredConversations}
            projects={projects}
            activeProjectId={activeProjectId || null}
            activeConversationId={activeConversationId}
            isSearchOpen={isSearchOpen}
            searchQuery={searchQuery}
            showAllRecents={showAllRecents}
            onToggleSearch={handleToggleSearch}
            onSearchChange={setSearchQuery}
            onToggleSidebar={handleToggleSidebar}
            onNewChat={handleNewChat}
            onSelectConversation={handleSelectConversation}
            onDeleteConversation={handleDeleteConversation}
            onToggleShowAllRecents={() => setShowAllRecents((prev) => !prev)}
            onToggleProject={handleToggleProject}
            onNewChatInProject={handleNewChatInProject}
            onOpenProjectIDE={handleOpenProjectIDE}
            onDeleteProject={handleDeleteProject}
            onOpenNewProjectModal={() => setIsNewProjectModalOpen(true)}
            onMarkAllRead={handleMarkAllRead}
            onQuickPrompt={handleSelectSuggestedPrompt}
            onOpenWorkstation={() => setIsWorkstationOpen(true)}
          />
        }
        workspace={
          <MainWorkspace
            isSidebarOpen={isSidebarOpen}
            onToggleSidebar={handleToggleSidebar}
            activeConversation={activeConversation}
            suggestedPrompts={
              workshopStatus?.backendConfig?.suggestedPrompts &&
              workshopStatus.backendConfig.suggestedPrompts.length > 0
                ? workshopStatus.backendConfig.suggestedPrompts
                : SUGGESTED_PROMPTS
            }
            onSelectSuggestedPrompt={handleSelectSuggestedPrompt}
            inputValue={inputValue}
            onInputChange={setInputValue}
            onSubmit={handleSubmitMessage}
            isLoading={isLoading}
            workspaces={workspaces}
            repositories={repositories}
            models={allModels}
            providers={OPEN_SOURCE_PROVIDERS}
            selectedWorkspace={selectedWorkspace}
            selectedRepository={selectedRepository}
            codexMode={codexMode}
            selectedModelId={selectedModelId}
            selectedProvider={selectedProvider}
            configuredProviders={configuredProviders}
            isRefreshingModels={isRefreshingModels}
            attachments={attachments}
            projectFilePaths={projectFilePaths}
            onSelectWorkspace={setSelectedWorkspace}
            onSelectRepository={setSelectedRepository}
            onChangeCodexMode={setCodexMode}
            onAddWorkspace={handleAddWorkspace}
            onAddRepository={handleAddRepository}
            onSelectModel={setSelectedModelId}
            onSelectProvider={setSelectedProvider}
            onRefreshModels={refreshAvailableModels}
            onOpenWorkstation={() => setIsWorkstationOpen(true)}
            onSwitchToFallback={handleSwitchToFallback}
            onAddAttachments={handleAddAttachments}
            onAttachProjectFile={handleAttachProjectFile}
            onRemoveAttachment={handleRemoveAttachment}
            textareaRef={textareaRef}
            projects={projects}
            activeProject={activeProject}
            viewMode={viewMode}
            onChangeViewMode={setViewMode}
            onOpenNewProjectModal={() => setIsNewProjectModalOpen(true)}
            onSelectProject={(id) => {
              const chosen = projects.find((p) => p.id === id);
              if (chosen) {
                setSelectedRepository(chosen.repository);
              }
              void loadProjectWorkspace(id);
            }}
            fileTree={fileTree}
            openTabs={openTabs}
            activeFilePath={activeFilePath}
            activeFileContent={activeFileContent}
            dirtyMap={dirtyMap}
            isSavingFile={isSavingFile}
            commandOutput={commandOutput}
            isRunningCommand={isRunningCommand}
            onSelectFile={handleSelectFile}
            onCloseTab={handleCloseTab}
            onChangeFileContent={handleChangeFileContent}
            onSaveFile={handleSaveFile}
            onCreateFile={handleCreateFile}
            onCreateFolder={handleCreateFolder}
            onDeletePath={handleDeletePath}
            onRunCommand={handleRunCommand}
            onApplyFiles={handleApplyFiles}
          />
        }
      />

      <NewProjectModal
        isOpen={isNewProjectModalOpen}
        repositories={repositories}
        onClose={() => setIsNewProjectModalOpen(false)}
        onCreate={handleCreateRealProject}
      />

      <WorkstationPanel
        isOpen={isWorkstationOpen}
        onClose={() => setIsWorkstationOpen(false)}
        models={allModels}
        selectedModelId={selectedModelId}
        bridgeStatus={bridgeStatus}
        browserStatus={browserStatus}
        onLoadBrowserModel={handleLoadBrowserModel}
        onUnloadBrowserModel={handleUnloadBrowserModel}
        onConnectEndpoint={handleConnectEndpoint}
        onSelectModelAndClose={(id) => {
          setSelectedModelId(id);
          setIsWorkstationOpen(false);
          setTimeout(() => textareaRef.current?.focus(), 40);
        }}
      />

      <OfflineIndicator />
    </>
  );
}
