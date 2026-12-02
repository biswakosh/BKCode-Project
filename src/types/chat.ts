export type MessageRole = 'user' | 'assistant';

export type OpenSourceProvider =
  | 'auto'
  | 'ollama'
  | 'openrouter'
  | 'groq'
  | 'huggingface'
  | 'custom';

export type ProjectTemplate =
  | 'fullstack-ts'
  | 'react-saas'
  | 'node-api'
  | 'python-service'
  | 'blank';

export type WorkspaceViewMode = 'chat' | 'split' | 'ide';

export type CodexMode = 'suggest' | 'auto-edit' | 'full-auto';

export type AgentStepKind = 'inspect' | 'read' | 'write' | 'run' | 'verify';

export interface AgentStep {
  id: string;
  kind: AgentStepKind;
  title: string;
  detail?: string;
  status: 'done' | 'error';
  exitCode?: number;
}

export interface FileTreeNode {
  name: string;
  path: string;
  type: 'file' | 'folder';
  size?: number;
  children?: FileTreeNode[];
}

export interface GeneratedFilePatch {
  path: string;
  content: string;
  language?: string;
}

export interface AttachmentItem {
  id: string;
  name: string;
  size: number;
  type: string;
  content?: string;
}

export interface Message {
  id: string;
  role: MessageRole;
  content: string;
  timestamp: string;
  model?: string;
  providerUsed?: string;
  attachments?: AttachmentItem[];
  isError?: boolean;
  agentMode?: CodexMode;
  agentSteps?: AgentStep[];
  appliedFiles?: string[];
}

export interface Conversation {
  id: string;
  title: string;
  projectId: string;
  projectLabel: string;
  unread: boolean;
  updatedAt: string;
  workspace: string;
  repository: string;
  messages: Message[];
}

export interface Project {
  id: string;
  name: string;
  repository: string;
  template?: ProjectTemplate;
  description?: string;
  fileCount?: number;
  updatedAt?: string;
  expanded: boolean;
  isOfflineLocal?: boolean;
}

export type ModelCategory =
  | 'workstation-browser'
  | 'ollama-local'
  | 'open-source'
  | 'standard';

export interface ModelOption {
  id: string;
  label: string;
  description: string;
  category: ModelCategory;
  isOpenSource?: boolean;
  paramsLabel?: string;
  webllmModelId?: string;
  ollamaModel?: string;
  openRouterModel?: string;
  groqModel?: string;
  huggingFaceModel?: string;
}

export interface ProviderOption {
  id: OpenSourceProvider;
  label: string;
  hint: string;
}

export interface WorkstationBridgeStatus {
  customEndpointUrl: string;
  customEndpointType: 'none' | 'ollama' | 'openai';
  customModels: Array<{
    id: string;
    label: string;
    modelName: string;
    paramsLabel: string;
  }>;
}

export interface BrowserWorkstationStatus {
  supported: boolean;
  status: 'idle' | 'loading' | 'ready' | 'error';
  activeModelId: string | null;
  progress: number;
  progressText: string;
  error: string | null;
}

export interface WorkspaceOption {
  id: string;
  name: string;
}

export interface RepositoryOption {
  id: string;
  name: string;
  branch: string;
}

export interface SuggestedPromptItem {
  id: string;
  title: string;
  prompt: string;
  icon: 'globe' | 'terminal' | 'layers';
}

export type RailTab = 'chats' | 'automations' | 'history' | 'templates' | 'packages';

export interface BkcodeThemeOptions {
  root_mode?: 'workspace' | 'editorial';
  hero_kicker?: string;
  hero_title?: string;
  hero_subtitle?: string;
  header_cta_label?: string;
  header_cta_url?: string;
  footer_text?: string;
  show_sidebar_projects?: boolean;
  enable_codex_panel?: boolean;
  enable_workstation_panel?: boolean;
  enable_terminal?: boolean;
  show_editorial_posts?: boolean;
  show_projects_showcase?: boolean;
  custom_css?: string;
}

export interface BkcodeBackendConfig {
  defaultCodexMode?: CodexMode;
  defaultModelId?: string;
  defaultProvider?: OpenSourceProvider;
  systemPromptAddon?: string;
  suggestedPrompts?: SuggestedPromptItem[];
}

export interface WorkshopStatus {
  running: boolean;
  backend: string;
  version: string;
  siteTitle: string;
  activeTheme: string;
  activeThemeName: string;
  activeThemeEngine: string;
  themeVariation?: string;
  accentColor?: string;
  themeOptions?: BkcodeThemeOptions;
  backendConfig?: BkcodeBackendConfig;
  adminUrl: string;
  bkcodeThemeAdminUrl?: string;
  bkcodeProjectsAdminUrl?: string;
  bkcodeAiAdminUrl?: string;
  themesUrl: string;
  restBase: string;
}


