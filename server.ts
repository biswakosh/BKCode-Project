import 'dotenv/config';
import express, { NextFunction, Request, Response } from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { ChildProcess, spawn } from 'child_process';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import {
  applyProjectFiles,
  createProjectFolder,
  createRealProject,
  deleteProjectPath,
  deleteRealProject,
  flattenProjectFilePaths,
  getProjectDir,
  listProjectTree,
  listRealProjects,
  ProjectTemplate,
  readProjectFile,
  runProjectCommand,
  writeProjectFile,
} from './server/projectManager.ts';
import {
  deleteConversationById,
  loadConversations,
  loadWorkspaceMeta,
  saveConversations,
  saveWorkspaceMeta,
  StoredConversation,
  WorkspaceMetaState,
} from './server/conversationStore.ts';
import {
  CodexMode,
  ModelCallerInput,
  ModelCallerResult,
  runCodexAgentLoop,
} from './server/codexAgent.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;
const WORKSHOP_HOST = '127.0.0.1';
const parsedWorkshopPort = Number.parseInt(process.env.WORKSHOP_PORT || '3099', 10);
const WORKSHOP_PORT =
  Number.isInteger(parsedWorkshopPort) && parsedWorkshopPort >= 1024 && parsedWorkshopPort <= 65535
    ? parsedWorkshopPort
    : 3099;

const WORKSHOP_PREFIXES = [
  '/ws-admin',
  '/wp-admin',
  '/ws-login',
  '/wp-login',
  '/ws-signup',
  '/wp-signup',
  '/ws-activate',
  '/wp-activate',
  '/ws-comments-post',
  '/wp-comments-post',
  '/ws-cron',
  '/wp-cron',
  '/ws-links-opml',
  '/ws-mail',
  '/ws-trackback',
  '/ws-xmlrpc',
  '/ws-json',
  '/wp-json',
  '/ws-content',
  '/wp-content',
  '/ws-includes',
  '/wp-includes',
  '/public_html',
  '/apps',
  '/feed',
];

const WORKSHOP_EXACT_PATHS = new Set([
  '/sitemap.xml',
  '/robots.txt',
  '/readme.html',
  '/license.txt',
]);

let workshopProcess: ChildProcess | null = null;
let workshopShuttingDown = false;
let workshopRestartTimer: NodeJS.Timeout | null = null;

function isExplicitWorkshopPath(reqPath: string): boolean {
  if (WORKSHOP_EXACT_PATHS.has(reqPath)) {
    return true;
  }
  return WORKSHOP_PREFIXES.some(
    (prefix) =>
      reqPath === prefix ||
      reqPath.startsWith(`${prefix}/`) ||
      reqPath.startsWith(`${prefix}.`),
  );
}

function isStaticOrVitePath(reqPath: string, staticRoot: string): boolean {
  if (
    reqPath.startsWith('/@') ||
    reqPath.startsWith('/src/') ||
    reqPath.startsWith('/node_modules/') ||
    reqPath.startsWith('/assets/') ||
    reqPath.startsWith('/workbox-') ||
    reqPath.startsWith('/pwa-') ||
    reqPath.startsWith('/__vite') ||
    reqPath === '/dev-sw.js' ||
    reqPath === '/sw.js' ||
    reqPath === '/registerSW.js' ||
    reqPath === '/manifest.webmanifest' ||
    reqPath === '/icon.svg' ||
    reqPath === '/apple-touch-icon.png' ||
    reqPath === '/favicon.ico' ||
    reqPath === '/favicon.png'
  ) {
    return true;
  }

  if (reqPath === '/' || reqPath.includes('..')) {
    return false;
  }

  const candidate = path.resolve(staticRoot, reqPath.replace(/^\/+/, ''));
  if (!candidate.startsWith(staticRoot + path.sep)) {
    return false;
  }
  try {
    return fs.existsSync(candidate) && fs.statSync(candidate).isFile();
  } catch {
    return false;
  }
}

function fetchWorkshopJson<T>(urlPath: string, timeoutMs = 1500): Promise<T | null> {
  return new Promise((resolve) => {
    const req = http.request(
      {
        hostname: WORKSHOP_HOST,
        port: WORKSHOP_PORT,
        path: urlPath,
        method: 'GET',
        timeout: timeoutMs,
        headers: {
          Accept: 'application/json',
        },
      },
      (res) => {
        if (!res.statusCode || res.statusCode >= 400) {
          res.resume();
          resolve(null);
          return;
        }
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer) => chunks.push(chunk));
        res.on('end', () => {
          try {
            const parsed = JSON.parse(Buffer.concat(chunks).toString('utf-8')) as T;
            resolve(parsed);
          } catch {
            resolve(null);
          }
        });
      },
    );
    req.on('timeout', () => {
      req.destroy();
      resolve(null);
    });
    req.on('error', () => {
      resolve(null);
    });
    req.end();
  });
}

function proxyToWorkshop(req: Request, res: Response): void {
  const forwardHeaders: http.OutgoingHttpHeaders = {};
  const passthroughHeaderNames = [
    'cookie',
    'content-type',
    'content-length',
    'authorization',
    'accept',
    'accept-language',
    'referer',
    'origin',
    'user-agent',
    'x-requested-with',
    'x-forwarded-for',
    'forwarded',
  ];
  for (const name of passthroughHeaderNames) {
    const val = req.headers[name];
    if (val !== undefined) {
      forwardHeaders[name] = val;
    }
  }
  const incomingHost =
    typeof req.headers.host === 'string' && req.headers.host.trim()
      ? req.headers.host.trim()
      : `localhost:${PORT}`;
  const existingForwardedHost =
    typeof req.headers['x-forwarded-host'] === 'string' &&
    req.headers['x-forwarded-host'].trim()
      ? req.headers['x-forwarded-host'].trim()
      : incomingHost;
  const incomingProto =
    typeof req.headers['x-forwarded-proto'] === 'string' &&
    req.headers['x-forwarded-proto'].trim()
      ? req.headers['x-forwarded-proto'].trim()
      : req.secure
        ? 'https'
        : 'http';

  forwardHeaders['host'] = incomingHost;
  forwardHeaders['x-forwarded-host'] = existingForwardedHost;
  forwardHeaders['x-forwarded-proto'] = incomingProto;

  const proxyReq = http.request(
    {
      hostname: WORKSHOP_HOST,
      port: WORKSHOP_PORT,
      path: req.originalUrl,
      method: req.method,
      headers: forwardHeaders,
    },
    (proxyRes) => {
      const responseHeaders: http.OutgoingHttpHeaders = {};
      for (const [key, value] of Object.entries(proxyRes.headers)) {
        if (value === undefined) continue;
        const lower = key.toLowerCase();
        if (lower === 'connection' || lower === 'keep-alive' || lower === 'transfer-encoding') {
          continue;
        }
        responseHeaders[key] = value;
      }
      res.writeHead(proxyRes.statusCode || 200, responseHeaders);
      proxyRes.pipe(res);
    },
  );

  proxyReq.on('error', (err) => {
    if (res.headersSent) {
      res.end();
      return;
    }
    res.status(502).json({
      error: 'Workshop CMS backend is unavailable.',
      detail: err.message,
    });
  });

  req.pipe(proxyReq);
}

function stopWorkshopServer(): void {
  workshopShuttingDown = true;
  if (workshopRestartTimer) {
    clearTimeout(workshopRestartTimer);
    workshopRestartTimer = null;
  }
  if (workshopProcess && !workshopProcess.killed) {
    try {
      workshopProcess.kill('SIGTERM');
    } catch {
      // Ignore cleanup errors
    }
  }
}

function spawnWorkshopProcess(): void {
  if (workshopShuttingDown) return;

  const child = spawn(
    'python3',
    ['manage.py', 'runserver', `${WORKSHOP_HOST}:${WORKSHOP_PORT}`],
    {
      cwd: __dirname,
      env: {
        ...process.env,
        PYTHONUNBUFFERED: '1',
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    },
  );

  workshopProcess = child;

  child.stdout?.on('data', (chunk: Buffer) => {
    const line = chunk.toString('utf-8').trim();
    if (line) {
      console.log(`[Workshop CMS] ${line}`);
    }
  });

  child.stderr?.on('data', (chunk: Buffer) => {
    const line = chunk.toString('utf-8').trim();
    if (line) {
      console.error(`[Workshop CMS] ${line}`);
    }
  });

  child.on('exit', (code, signal) => {
    if (workshopProcess === child) {
      workshopProcess = null;
    }
    if (!workshopShuttingDown) {
      console.warn(
        `[Workshop CMS] Exited unexpectedly (code=${code ?? 'null'}, signal=${signal ?? 'null'}). Restarting in 2s...`,
      );
      workshopRestartTimer = setTimeout(() => {
        spawnWorkshopProcess();
      }, 2000);
    }
  });
}

async function waitForWorkshopReady(maxWaitMs = 8000): Promise<boolean> {
  const start = Date.now();
  while (Date.now() - start < maxWaitMs) {
    const info = await fetchWorkshopJson<{ name?: string }>('/ws-json/ws/v2', 600);
    if (info && typeof info.name === 'string') {
      return true;
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  return false;
}

type OpenSourceProvider =
  | 'auto'
  | 'ollama'
  | 'openrouter'
  | 'groq'
  | 'huggingface'
  | 'custom';

interface ChatMessageInput {
  role: 'user' | 'assistant';
  content: string;
}

interface ModelConfigInput {
  id?: string;
  label?: string;
  category?: string;
  isOpenSource?: boolean;
  ollamaModel?: string;
  openRouterModel?: string;
  groqModel?: string;
  huggingFaceModel?: string;
}

interface ChatRequestBody {
  messages: ChatMessageInput[];
  model?: string;
  modelConfig?: ModelConfigInput;
  provider?: OpenSourceProvider;
  workspace?: string;
  repository?: string;
  projectId?: string;
  projectName?: string;
  activeFilePath?: string;
  activeFileContent?: string;
  attachments?: Array<{ name: string; size?: number; type?: string; content?: string }>;
  codexMode?: CodexMode;
}

interface OllamaTagsResponse {
  models?: Array<{
    name: string;
    size?: number;
    details?: {
      parameter_size?: string;
      family?: string;
    };
  }>;
}

interface OpenAICompatibleResponse {
  choices?: Array<{
    message?: {
      content?: string;
    };
  }>;
  error?: {
    message?: string;
  };
}

interface WorkstationBridgeState {
  customEndpointUrl: string;
  customEndpointType: 'none' | 'ollama' | 'openai';
  customModels: Array<{
    id: string;
    label: string;
    modelName: string;
    paramsLabel: string;
  }>;
}

const workstationBridge: WorkstationBridgeState = {
  customEndpointUrl: '',
  customEndpointType: 'none',
  customModels: [],
};

function getOllamaBaseUrl(): string {
  if (
    workstationBridge.customEndpointType === 'ollama' &&
    workstationBridge.customEndpointUrl
  ) {
    return workstationBridge.customEndpointUrl.replace(/\/+$/, '');
  }
  return (process.env.OLLAMA_BASE_URL || 'http://127.0.0.1:11434').replace(/\/+$/, '');
}

async function probeWorkstationEndpoint(rawUrl: string): Promise<{
  type: 'ollama' | 'openai';
  normalizedUrl: string;
  models: Array<{
    id: string;
    label: string;
    modelName: string;
    paramsLabel: string;
  }>;
}> {
  const cleanUrl = rawUrl.trim().replace(/\/+$/, '');
  if (!cleanUrl.startsWith('http://') && !cleanUrl.startsWith('https://')) {
    throw new Error('Workstation URL must start with http:// or https://');
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 3500);

  try {
    // 1. Try Ollama /api/tags
    try {
      const ollamaRes = await fetch(`${cleanUrl}/api/tags`, {
        signal: controller.signal,
      });
      if (ollamaRes.ok) {
        const data = (await ollamaRes.json()) as OllamaTagsResponse;
        const models = (data.models || []).map((m) => ({
          id: `ws-ext-${m.name}`,
          label: m.name,
          modelName: m.name,
          paramsLabel: m.details?.parameter_size
            ? `${m.details.parameter_size} · Workstation`
            : 'Workstation · Ollama',
        }));
        return { type: 'ollama', normalizedUrl: cleanUrl, models };
      }
    } catch {
      // Fall through to OpenAI-compatible check
    }

    // 2. Try OpenAI-compatible /v1/models (LM Studio, vLLM, llama.cpp)
    const modelsEndpoint = cleanUrl.endsWith('/v1')
      ? `${cleanUrl}/models`
      : `${cleanUrl}/v1/models`;
    const openaiRes = await fetch(modelsEndpoint, { signal: controller.signal });
    if (!openaiRes.ok) {
      throw new Error(`Workstation responded with HTTP ${openaiRes.status}`);
    }
    const data = (await openaiRes.json()) as { data?: Array<{ id: string }> };
    const models = (data.data || []).map((m) => ({
      id: `ws-ext-${m.id}`,
      label: m.id,
      modelName: m.id,
      paramsLabel: 'Workstation · OpenAI API',
    }));
    const normalizedUrl = cleanUrl.endsWith('/v1') ? cleanUrl : `${cleanUrl}/v1`;
    return { type: 'openai', normalizedUrl, models };
  } finally {
    clearTimeout(timeout);
  }
}

async function fetchOllamaTags(): Promise<{
  reachable: boolean;
  models: Array<{
    id: string;
    label: string;
    ollamaModel: string;
    paramsLabel: string;
  }>;
}> {
  const baseUrl = getOllamaBaseUrl();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 1200);

  try {
    const response = await fetch(`${baseUrl}/api/tags`, {
      signal: controller.signal,
    });
    if (!response.ok) {
      return { reachable: false, models: [] };
    }
    const data = (await response.json()) as OllamaTagsResponse;
    const models = (data.models || []).map((m) => {
      const paramInfo = m.details?.parameter_size
        ? `${m.details.parameter_size} · Ollama Local`
        : 'Ollama Local';
      return {
        id: `ollama-${m.name}`,
        label: m.name,
        ollamaModel: m.name,
        paramsLabel: paramInfo,
      };
    });
    return { reachable: true, models };
  } catch {
    return { reachable: false, models: [] };
  } finally {
    clearTimeout(timeout);
  }
}

function getThinkingLevel(modelLabel?: string): ThinkingLevel {
  switch (modelLabel) {
    case 'GPT-6 Medium':
      return ThinkingLevel.MEDIUM;
    case 'GPT-6 High':
    case 'GPT-6 Extra High':
      return ThinkingLevel.HIGH;
    default:
      return ThinkingLevel.LOW;
  }
}

async function callOllamaChat(
  modelName: string,
  systemInstruction: string,
  messages: ChatMessageInput[],
): Promise<string> {
  const baseUrl = getOllamaBaseUrl();
  const response = await fetch(`${baseUrl}/api/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: modelName,
      stream: false,
      messages: [
        { role: 'system', content: systemInstruction },
        ...messages,
      ],
    }),
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Ollama error (${response.status}): ${text || response.statusText}`);
  }

  const data = (await response.json()) as { message?: { content?: string } };
  const reply = data?.message?.content?.trim();
  if (!reply) {
    throw new Error('Ollama returned an empty response.');
  }
  return reply;
}

async function callOpenAICompatibleChat(
  endpointUrl: string,
  apiKey: string | undefined,
  modelName: string,
  systemInstruction: string,
  messages: ChatMessageInput[],
  extraHeaders?: Record<string, string>,
): Promise<string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...extraHeaders,
  };
  if (apiKey) {
    headers.Authorization = `Bearer ${apiKey}`;
  }

  const response = await fetch(endpointUrl, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      model: modelName,
      messages: [
        { role: 'system', content: systemInstruction },
        ...messages,
      ],
      temperature: 0.2,
    }),
  });

  const data = (await response.json()) as OpenAICompatibleResponse;
  if (!response.ok) {
    throw new Error(
      data?.error?.message || `Provider request failed (${response.status})`,
    );
  }

  const reply = data?.choices?.[0]?.message?.content?.trim();
  if (!reply) {
    throw new Error('Provider returned an empty response.');
  }
  return reply;
}

function generateLocalCodingFallback(
  prompt: string,
  workspace: string,
  repository: string,
  model: string,
  projectName?: string,
  projectFilesContext: string[] = [],
): string {
  const lower = prompt.toLowerCase();
  const isPythonProject = projectFilesContext.some((p) => p.endsWith('.py'));
  const isNodeMjsProject = projectFilesContext.some((p) => p.endsWith('.mjs'));

  if (isPythonProject && !lower.includes('react') && !lower.includes('tsx')) {
    return `Updated the Python module for **${projectName || workspace} / ${repository}** (${model}):

\`\`\`python file="app/service.py"
class ProjectService:
    def __init__(self, name: str):
        self.name = name

    def summary(self) -> dict:
        return {"project": self.name, "status": "ready", "mode": "offline-codex"}

    def health_check(self) -> bool:
        return bool(self.name and self.name.strip())
\`\`\`

\`\`\`python file="main.py"
from app.service import ProjectService


def main():
    service = ProjectService("${projectName || workspace}")
    if service.health_check():
        print(service.summary())


if __name__ == "__main__":
    main()
\`\`\``;
  }

  if (isNodeMjsProject && !lower.includes('react') && !lower.includes('tsx')) {
    return `Updated the Node.js service module for **${projectName || workspace} / ${repository}** (${model}):

\`\`\`js file="src/services/store.mjs"
export function createStore() {
  const items = [];
  return {
    add(item) {
      const entry = { ...item, createdAt: new Date().toISOString() };
      items.push(entry);
      return entry;
    },
    list() {
      return [...items];
    },
    count() {
      return items.length;
    },
  };
}
\`\`\`

\`\`\`js file="src/index.mjs"
import { createStore } from './services/store.mjs';

const store = createStore();
store.add({ id: '1', title: '${projectName || workspace} initialized' });
console.log('Records:', store.count(), store.list());
\`\`\``;
  }

  if (lower.includes('website') || lower.includes('landing') || lower.includes('ui') || lower.includes('dashboard')) {
    return `Here is a modular React + Tailwind implementation for **${projectName || workspace} / ${repository}**:

### 1. Component Architecture
- \`src/components/HeroSection.tsx\`: Primary landing header with crisp typography and single primary action.
- \`src/components/FeatureGrid.tsx\`: Structured responsive grid with hairline dividers.

\`\`\`tsx file="src/components/HeroSection.tsx"
export function HeroSection() {
  return (
    <section className="mx-auto max-w-6xl px-6 py-20">
      <div className="max-w-2xl space-y-6">
        <h1 className="text-4xl font-semibold tracking-tight text-neutral-100">
          Ship resilient software faster.
        </h1>
        <p className="text-base leading-relaxed text-neutral-400">
          Built for teams working across ${repository} with strict type safety and zero layout shift.
        </p>
        <div className="flex items-center gap-3 pt-2">
          <button className="rounded-lg bg-blue-500 px-4 py-2.5 text-sm font-medium text-white hover:bg-blue-600 transition-colors">
            Get started
          </button>
        </div>
      </div>
    </section>
  );
}
\`\`\`

\`\`\`tsx file="src/components/FeatureGrid.tsx"
const FEATURES = [
  { title: 'Modular Architecture', detail: 'Isolated domain services and typed API boundaries.' },
  { title: 'Fast Iteration', detail: 'Hot-reloaded components backed by real project files.' },
  { title: 'Production Ready', detail: 'Strict TypeScript compilation and clean state transitions.' },
];

export function FeatureGrid() {
  return (
    <section className="mx-auto grid max-w-6xl gap-4 px-6 pb-20 sm:grid-cols-3">
      {FEATURES.map((item) => (
        <div key={item.title} className="rounded-xl border border-neutral-800 bg-neutral-900 p-5">
          <h2 className="text-sm font-semibold text-neutral-100">{item.title}</h2>
          <p className="mt-1.5 text-sm text-neutral-400">{item.detail}</p>
        </div>
      ))}
    </section>
  );
}
\`\`\``;
  }

  if (lower.includes('debug') || lower.includes('fix') || lower.includes('error')) {
    return `Diagnosed and hardened the guard helper in **${projectName || workspace} / ${repository}** (${model}):

### Root-Cause Checklist
1. **State & Race Conditions**: Ensure async mutations guard against stale closures or unmounted updates via an \`AbortController\`.
2. **Boundary Validation**: Narrow unknown payloads before rendering or persisting state.

\`\`\`ts file="src/utils/fetchWithGuard.ts"
export async function fetchWithGuard<T>(
  url: string,
  signal?: AbortSignal,
): Promise<T> {
  const res = await fetch(url, { signal });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(\`Request failed (\${res.status}): \${body || res.statusText}\`);
  }
  return res.json() as Promise<T>;
}
\`\`\``;
  }

  return `Built module scaffold in **${projectName || workspace} / ${repository}** using **${model}**.

### Implementation Plan
1. **Domain Types**: Strict contracts shared across client and server.
2. **Service Client**: Typed request boundary with structured error handling.

\`\`\`ts file="src/services/client.ts"
export interface TaskResult<T> {
  ok: boolean;
  data?: T;
  error?: string;
}

export function createServiceClient(baseUrl: string) {
  return {
    async execute<T>(endpoint: string, payload: unknown): Promise<TaskResult<T>> {
      const response = await fetch(\`\${baseUrl}\${endpoint}\`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!response.ok) {
        return { ok: false, error: \`HTTP \${response.status}\` };
      }
      const data = (await response.json()) as T;
      return { ok: true, data };
    },
  };
}
\`\`\``;
}

async function startServer() {
  spawnWorkshopProcess();
  const workshopReady = await waitForWorkshopReady(8000);
  if (workshopReady) {
    console.log(`Workshop CMS backend ready on http://${WORKSHOP_HOST}:${WORKSHOP_PORT}`);
  } else {
    console.warn('Workshop CMS backend did not respond within startup timeout.');
  }

  const app = express();

  // Convenience redirect from /admin to /ws-admin/
  app.use((req: Request, res: Response, next: NextFunction) => {
    if (req.path === '/admin' || req.path === '/admin/') {
      res.redirect(302, '/ws-admin/');
      return;
    }
    next();
  });

  // Reverse-proxy Workshop CMS core paths BEFORE any JSON body parsing
  app.use((req: Request, res: Response, next: NextFunction) => {
    if (isExplicitWorkshopPath(req.path)) {
      proxyToWorkshop(req, res);
      return;
    }
    next();
  });

  app.use('/api', express.json({ limit: '5mb' }));

  interface BkcodeBackendConfig {
    defaultCodexMode?: CodexMode;
    defaultModelId?: string;
    defaultProvider?: OpenSourceProvider;
    systemPromptAddon?: string;
    suggestedPrompts?: Array<{ id: string; title: string; prompt: string; icon: string }>;
  }

  async function loadBkcodeBackendConfig(): Promise<BkcodeBackendConfig> {
    const cfgPath = path.resolve(__dirname, '.bkcode-data', 'bkcode-backend-config.json');
    try {
      const raw = await fs.promises.readFile(cfgPath, 'utf-8');
      const parsed = JSON.parse(raw) as BkcodeBackendConfig;
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  }

  app.get('/api/workshop/status', async (_req, res) => {
    interface WsRootInfo {
      name?: string;
      description?: string;
      generator?: string;
    }
    interface WsThemesInfo {
      active?: string;
      items?: Array<{
        slug: string;
        name: string;
        version?: string;
        engine?: string;
        active?: boolean;
        description?: string;
      }>;
    }
    interface WsPostsInfo {
      items?: Array<{
        id: number;
        title: string;
        slug: string;
        link?: string;
        date?: string;
      }>;
    }
    interface WsBkcodeInfo {
      activeTheme?: string;
      themeVariation?: string;
      accentColor?: string;
      themeOptions?: Record<string, unknown>;
      backendConfig?: BkcodeBackendConfig;
    }

    const [rootInfo, themesInfo, postsInfo, bkcodeInfo, localBackendCfg] = await Promise.all([
      fetchWorkshopJson<WsRootInfo>('/ws-json/ws/v2', 1500),
      fetchWorkshopJson<WsThemesInfo>('/ws-json/ws/v2/themes', 1500),
      fetchWorkshopJson<WsPostsInfo>('/ws-json/ws/v2/posts?per_page=5', 1500),
      fetchWorkshopJson<WsBkcodeInfo>('/ws-json/ws/v2/bkcode', 1500),
      loadBkcodeBackendConfig(),
    ]);

    const themes = Array.isArray(themesInfo?.items) ? themesInfo.items : [];
    const activeSlug = bkcodeInfo?.activeTheme || themesInfo?.active || 'bkcode';
    const activeThemeObj = themes.find((item) => item.slug === activeSlug || item.active);

    res.json({
      running: Boolean(rootInfo),
      backend: 'Workshop CMS',
      version: rootInfo?.generator || 'Workshop CMS 1.0.0',
      siteTitle: rootInfo?.name || 'BKCode · Workshop',
      description: rootInfo?.description || 'AI Coding Assistant Theme Powered by Workshop CMS',
      activeTheme: activeSlug,
      activeThemeName: activeThemeObj?.name || 'BKCode',
      activeThemeEngine: activeThemeObj?.engine || 'Workshop Native',
      themeVariation: bkcodeInfo?.themeVariation || 'default',
      accentColor: bkcodeInfo?.accentColor || '#3B82F6',
      themeOptions: bkcodeInfo?.themeOptions || {},
      backendConfig: bkcodeInfo?.backendConfig || localBackendCfg,
      themes,
      recentPosts: Array.isArray(postsInfo?.items) ? postsInfo.items : [],
      adminUrl: '/ws-admin/',
      bkcodeThemeAdminUrl: '/ws-admin/bkcode-theme',
      bkcodeProjectsAdminUrl: '/ws-admin/bkcode-projects',
      bkcodeAiAdminUrl: '/ws-admin/bkcode-ai',
      themesUrl: '/ws-admin/themes',
      restBase: '/ws-json/ws/v2',
    });
  });

  // --- Persistent Conversations & Workspaces ---
  app.get('/api/conversations', async (_req, res) => {
    try {
      const conversations = await loadConversations();
      res.json({ conversations });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to load conversations.',
      });
    }
  });

  app.put('/api/conversations', async (req, res) => {
    try {
      const { conversations } = req.body as { conversations?: StoredConversation[] };
      if (!Array.isArray(conversations)) {
        res.status(400).json({ error: 'conversations array is required.' });
        return;
      }
      await saveConversations(conversations);
      res.json({ ok: true });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to save conversations.',
      });
    }
  });

  app.delete('/api/conversations/:id', async (req, res) => {
    try {
      const conversations = await deleteConversationById(req.params.id);
      res.json({ ok: true, conversations });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to delete conversation.',
      });
    }
  });

  app.get('/api/workspace-meta', async (_req, res) => {
    try {
      const meta = await loadWorkspaceMeta();
      res.json({ meta });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to load workspace metadata.',
      });
    }
  });

  app.put('/api/workspace-meta', async (req, res) => {
    try {
      const meta = req.body as WorkspaceMetaState;
      if (!meta || !Array.isArray(meta.workspaces) || !Array.isArray(meta.repositories)) {
        res.status(400).json({ error: 'Invalid workspace metadata.' });
        return;
      }
      await saveWorkspaceMeta(meta);
      res.json({ ok: true });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to save workspace metadata.',
      });
    }
  });

  // --- Real Project Workspace Endpoints ---
  app.get('/api/projects', async (_req, res) => {
    try {
      const projects = await listRealProjects();
      res.json({ projects });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to list projects.',
      });
    }
  });

  app.delete('/api/projects/:id', async (req, res) => {
    try {
      await deleteRealProject(req.params.id);
      const projects = await listRealProjects();
      res.json({ ok: true, projects });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Failed to delete project.',
      });
    }
  });

  app.post('/api/projects', async (req, res) => {
    try {
      const { id, name, repository, template, description } = req.body as {
        id?: string;
        name?: string;
        repository?: string;
        template?: ProjectTemplate;
        description?: string;
      };
      if (!name || !name.trim()) {
        res.status(400).json({ error: 'Project name is required.' });
        return;
      }
      const slugPart = name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 32);
      const projectId =
        id?.trim() ||
        (slugPart
          ? `proj-${slugPart}-${Date.now().toString().slice(-4)}`
          : `proj-${Date.now()}`);
      const meta = await createRealProject({
        id: projectId,
        name: name.trim(),
        repository: repository || 'monorepo',
        template: template || 'fullstack-ts',
        description: description?.trim() || '',
      });
      const files = await listProjectTree(meta.id);
      res.status(201).json({ project: meta, files });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to create project.',
      });
    }
  });

  app.get('/api/projects/:id/files', async (req, res) => {
    try {
      const files = await listProjectTree(req.params.id);
      res.json({ files });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Failed to load files.',
      });
    }
  });

  app.get('/api/projects/:id/file', async (req, res) => {
    try {
      const relPath = String(req.query.path || '');
      if (!relPath) {
        res.status(400).json({ error: 'File path is required.' });
        return;
      }
      const fileData = await readProjectFile(req.params.id, relPath);
      res.json(fileData);
    } catch (err) {
      res.status(404).json({
        error: err instanceof Error ? err.message : 'File not found.',
      });
    }
  });

  app.put('/api/projects/:id/file', async (req, res) => {
    try {
      const { path: relPath, content } = req.body as {
        path?: string;
        content?: string;
      };
      if (!relPath || typeof content !== 'string') {
        res.status(400).json({ error: 'path and string content are required.' });
        return;
      }
      await writeProjectFile(req.params.id, relPath, content);
      const files = await listProjectTree(req.params.id);
      res.json({ ok: true, path: relPath, files });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Failed to save file.',
      });
    }
  });

  app.post('/api/projects/:id/folder', async (req, res) => {
    try {
      const { path: folderPath } = req.body as { path?: string };
      if (!folderPath || !folderPath.trim()) {
        res.status(400).json({ error: 'Folder path is required.' });
        return;
      }
      await createProjectFolder(req.params.id, folderPath.trim());
      const files = await listProjectTree(req.params.id);
      res.json({ ok: true, files });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Failed to create folder.',
      });
    }
  });

  app.post('/api/projects/:id/apply-files', async (req, res) => {
    try {
      const { files } = req.body as {
        files?: Array<{ path: string; content: string }>;
      };
      if (!Array.isArray(files) || files.length === 0) {
        res.status(400).json({ error: 'files array is required.' });
        return;
      }
      const result = await applyProjectFiles(req.params.id, files);
      const tree = await listProjectTree(req.params.id);
      res.json({ ok: true, written: result.written, files: tree });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Failed to apply files.',
      });
    }
  });

  app.delete('/api/projects/:id/file', async (req, res) => {
    try {
      const relPath = String(req.query.path || '');
      if (!relPath) {
        res.status(400).json({ error: 'File path is required.' });
        return;
      }
      await deleteProjectPath(req.params.id, relPath);
      const files = await listProjectTree(req.params.id);
      res.json({ ok: true, files });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Failed to delete path.',
      });
    }
  });

  app.post('/api/projects/:id/run', async (req, res) => {
    try {
      const { command } = req.body as { command?: string };
      if (!command) {
        res.status(400).json({ error: 'command is required.' });
        return;
      }
      const startedAt = Date.now();
      const result = await runProjectCommand(req.params.id, command);
      const durationMs = Date.now() - startedAt;
      const files = await listProjectTree(req.params.id);
      res.json({ ...result, durationMs, files });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Command execution failed.',
      });
    }
  });

  app.get('/api/projects/:id/export', (req, res) => {
    try {
      const projectDir = getProjectDir(req.params.id);
      res.setHeader('Content-Type', 'application/gzip');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${req.params.id}.tar.gz"`,
      );
      const tarProc = spawn(
        'tar',
        ['-czf', '-', '--exclude=.bkcode-meta.json', '--exclude=node_modules', '.'],
        { cwd: projectDir },
      );
      tarProc.stdout.pipe(res);
      tarProc.on('error', () => {
        if (!res.headersSent) {
          res.status(500).json({ error: 'Failed to create project archive.' });
        }
      });
      tarProc.on('close', (code) => {
        if (code !== 0 && !res.headersSent) {
          res.status(500).json({ error: 'Failed to archive project.' });
        }
      });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Failed to export project.',
      });
    }
  });

  app.get('/api/workstation/status', (_req, res) => {
    res.json({
      customEndpointUrl: workstationBridge.customEndpointUrl,
      customEndpointType: workstationBridge.customEndpointType,
      customModels: workstationBridge.customModels,
    });
  });

  app.post('/api/workstation/connect', async (req, res) => {
    try {
      const { url } = req.body as { url?: string };
      if (!url || !url.trim()) {
        workstationBridge.customEndpointUrl = '';
        workstationBridge.customEndpointType = 'none';
        workstationBridge.customModels = [];
        res.json({
          connected: false,
          customEndpointUrl: '',
          customEndpointType: 'none',
          customModels: [],
        });
        return;
      }

      const probed = await probeWorkstationEndpoint(url);
      workstationBridge.customEndpointUrl = probed.normalizedUrl;
      workstationBridge.customEndpointType = probed.type;
      workstationBridge.customModels = probed.models;

      res.json({
        connected: true,
        customEndpointUrl: probed.normalizedUrl,
        customEndpointType: probed.type,
        customModels: probed.models,
      });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Unable to reach workstation endpoint.';
      res.status(502).json({ error: message });
    }
  });

  app.get('/api/models', async (_req, res) => {
    const ollama = await fetchOllamaTags();
    res.json({
      ollamaReachable: ollama.reachable,
      ollamaBaseUrl: getOllamaBaseUrl(),
      ollamaModels: ollama.models,
      workstationBridge: {
        customEndpointUrl: workstationBridge.customEndpointUrl,
        customEndpointType: workstationBridge.customEndpointType,
        customModels: workstationBridge.customModels,
      },
      configuredProviders: {
        ollama: ollama.reachable,
        openrouter: Boolean(process.env.OPENROUTER_API_KEY),
        groq: Boolean(process.env.GROQ_API_KEY),
        huggingface: Boolean(process.env.HUGGINGFACE_API_KEY),
        custom:
          Boolean(process.env.OPENAI_COMPATIBLE_BASE_URL) ||
          workstationBridge.customEndpointType === 'openai',
        gemini: Boolean(
          process.env.GEMINI_API_KEY &&
            process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY',
        ),
      },
    });
  });

  async function resolveAndCallServerModel(opts: {
    modelLabel: string;
    modelConfig: ModelConfigInput;
    provider: OpenSourceProvider;
    workspace: string;
    repository: string;
    callInput: ModelCallerInput;
  }): Promise<ModelCallerResult> {
    const { modelLabel, modelConfig, provider, workspace, repository, callInput } = opts;
    const { systemInstruction, messages, projectFilesContext, projectName } = callInput;
    const latestUserMessage = [...messages].reverse().find((m) => m.role === 'user');
    const isOpenSourceModel = Boolean(modelConfig.isOpenSource);

    if (isOpenSourceModel) {
      const tryOllama = async (): Promise<ModelCallerResult> => {
        const ollamaModel = modelConfig.ollamaModel || 'qwen2.5-coder:32b';
        const reply = await callOllamaChat(ollamaModel, systemInstruction, messages);
        return { reply, providerUsed: 'Workstation · Ollama' };
      };

      const tryOpenRouter = async (): Promise<ModelCallerResult> => {
        const apiKey = process.env.OPENROUTER_API_KEY;
        if (!apiKey) {
          throw new Error(
            'OPENROUTER_API_KEY is not configured. Add it in Settings > Secrets or .env to use OpenRouter free coding models.',
          );
        }
        const modelId =
          modelConfig.openRouterModel || 'qwen/qwen-2.5-coder-32b-instruct:free';
        const reply = await callOpenAICompatibleChat(
          'https://openrouter.ai/api/v1/chat/completions',
          apiKey,
          modelId,
          systemInstruction,
          messages,
          {
            'HTTP-Referer': process.env.APP_URL || 'http://localhost:3000',
            'X-Title': 'BKCode',
          },
        );
        return { reply, providerUsed: 'OpenRouter Free' };
      };

      const tryGroq = async (): Promise<ModelCallerResult> => {
        const apiKey = process.env.GROQ_API_KEY;
        if (!apiKey) {
          throw new Error(
            'GROQ_API_KEY is not configured. Add it in Settings > Secrets or .env to run open-source models on Groq.',
          );
        }
        const modelId = modelConfig.groqModel || 'llama-3.3-70b-versatile';
        const reply = await callOpenAICompatibleChat(
          'https://api.groq.com/openai/v1/chat/completions',
          apiKey,
          modelId,
          systemInstruction,
          messages,
        );
        return { reply, providerUsed: 'Groq' };
      };

      const tryHuggingFace = async (): Promise<ModelCallerResult> => {
        const apiKey = process.env.HUGGINGFACE_API_KEY;
        if (!apiKey) {
          throw new Error(
            'HUGGINGFACE_API_KEY is not configured. Add it in Settings > Secrets or .env to call Hugging Face Inference.',
          );
        }
        const modelId =
          modelConfig.huggingFaceModel || 'Qwen/Qwen2.5-Coder-32B-Instruct';
        const reply = await callOpenAICompatibleChat(
          'https://router.huggingface.co/v1/chat/completions',
          apiKey,
          modelId,
          systemInstruction,
          messages,
        );
        return { reply, providerUsed: 'Hugging Face' };
      };

      const tryCustom = async (): Promise<ModelCallerResult> => {
        const customBase = (
          workstationBridge.customEndpointType === 'openai' &&
          workstationBridge.customEndpointUrl
            ? workstationBridge.customEndpointUrl
            : process.env.OPENAI_COMPATIBLE_BASE_URL || ''
        ).replace(/\/+$/, '');
        if (!customBase) {
          throw new Error(
            'No custom Workstation endpoint connected. Open the Model Workstation to connect Ollama / LM Studio / vLLM, or use a Browser GPU (WebGPU) model.',
          );
        }
        const endpoint = customBase.endsWith('/chat/completions')
          ? customBase
          : `${customBase}/chat/completions`;
        const modelId =
          modelConfig.ollamaModel ||
          modelConfig.huggingFaceModel ||
          'qwen2.5-coder-32b-instruct';
        const reply = await callOpenAICompatibleChat(
          endpoint,
          process.env.OPENAI_COMPATIBLE_API_KEY,
          modelId,
          systemInstruction,
          messages,
        );
        return { reply, providerUsed: 'Workstation · vLLM/LM Studio' };
      };

      if (provider === 'ollama') return tryOllama();
      if (provider === 'openrouter') return tryOpenRouter();
      if (provider === 'groq') return tryGroq();
      if (provider === 'huggingface') return tryHuggingFace();
      if (provider === 'custom') return tryCustom();

      const ollamaStatus = await fetchOllamaTags();
      if (ollamaStatus.reachable) return tryOllama();
      if (
        workstationBridge.customEndpointType === 'openai' &&
        workstationBridge.customEndpointUrl
      ) {
        return tryCustom();
      }
      if (process.env.OPENROUTER_API_KEY) return tryOpenRouter();
      if (process.env.GROQ_API_KEY) return tryGroq();
      if (process.env.HUGGINGFACE_API_KEY) return tryHuggingFace();
      if (process.env.OPENAI_COMPATIBLE_BASE_URL) return tryCustom();

      const err = new Error(
        `No external workstation or open-source cloud key is active for ${modelLabel}. Open the Model Workstation (CPU icon) to run Qwen 2.5 Coder or DeepSeek R1 directly on your Browser GPU (WebGPU), or connect an Ollama/vLLM workstation URL.`,
      ) as Error & { statusCode?: number; code?: string };
      err.statusCode = 503;
      err.code = 'NO_OSS_PROVIDER';
      throw err;
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
      return {
        reply: generateLocalCodingFallback(
          latestUserMessage?.content || '',
          workspace,
          repository,
          modelLabel,
          projectName,
          projectFilesContext,
        ),
        providerUsed: 'BKCode Built-in (Offline)',
        isBuiltInFallback: true,
      };
    }

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const conversationHistory = messages
        .map((m) => `${m.role === 'user' ? 'User' : 'Assistant'}: ${m.content}`)
        .join('\n\n');

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: conversationHistory,
        config: {
          systemInstruction,
          thinkingConfig: {
            thinkingLevel: getThinkingLevel(modelLabel),
          },
        },
      });

      const replyText = response.text?.trim();
      if (replyText) {
        return { reply: replyText, providerUsed: 'BKCode Cloud' };
      }
    } catch {
      // Offline / network error fallback when GEMINI_API_KEY is configured but device is offline
    }

    return {
      reply: generateLocalCodingFallback(
        latestUserMessage?.content || '',
        workspace,
        repository,
        modelLabel,
        projectName,
        projectFilesContext,
      ),
      providerUsed: 'BKCode Built-in (Offline)',
      isBuiltInFallback: true,
    };
  }

  app.post('/api/agent/execute', async (req, res) => {
    try {
      const body = req.body as ChatRequestBody;
      const backendCfg = await loadBkcodeBackendConfig();
      const messages = Array.isArray(body?.messages) ? body.messages : [];
      const modelLabel = body?.model || 'GPT-6';
      const modelConfig = body?.modelConfig || {};
      const provider: OpenSourceProvider =
        body?.provider || backendCfg.defaultProvider || 'auto';
      const workspace = body?.workspace || 'BKCode';
      const repository = body?.repository || 'monorepo';
      const attachments = Array.isArray(body?.attachments) ? body.attachments : [];
      const codexMode: CodexMode =
        body?.codexMode || backendCfg.defaultCodexMode || 'full-auto';
      const sysAddon = (backendCfg.systemPromptAddon || '').trim();

      const latestUserMessage = [...messages].reverse().find((m) => m.role === 'user');
      if (!latestUserMessage || !latestUserMessage.content.trim()) {
        res.status(400).json({ error: 'Message content is required.' });
        return;
      }

      const result = await runCodexAgentLoop({
        codexMode,
        projectId: body?.projectId,
        projectName: body?.projectName,
        workspace,
        repository,
        activeFilePath: body?.activeFilePath,
        activeFileContent: body?.activeFileContent,
        attachments,
        messages,
        callModel: (callInput) =>
          resolveAndCallServerModel({
            modelLabel,
            modelConfig,
            provider,
            workspace,
            repository,
            callInput: sysAddon
              ? {
                  ...callInput,
                  systemInstruction: `${callInput.systemInstruction}\n\nAdmin Policy Addon:\n${sysAddon}`,
                }
              : callInput,
          }),
      });

      res.json({ ...result, model: modelLabel });
    } catch (error) {
      const customErr = error as Error & { statusCode?: number; code?: string };
      res.status(customErr.statusCode || 500).json({
        error: customErr.message || 'Codex agent execution failed.',
        code: customErr.code,
      });
    }
  });

  app.post('/api/chat', async (req, res) => {
    try {
      const body = req.body as ChatRequestBody;
      const backendCfg = await loadBkcodeBackendConfig();
      const messages = Array.isArray(body?.messages) ? body.messages : [];
      const modelLabel = body?.model || 'GPT-6';
      const modelConfig = body?.modelConfig || {};
      const provider: OpenSourceProvider =
        body?.provider || backendCfg.defaultProvider || 'auto';
      const workspace = body?.workspace || 'BKCode';
      const repository = body?.repository || 'monorepo';
      const attachments = Array.isArray(body?.attachments) ? body.attachments : [];
      const sysAddon = (backendCfg.systemPromptAddon || '').trim();

      const latestUserMessage = [...messages].reverse().find((m) => m.role === 'user');
      if (!latestUserMessage || !latestUserMessage.content.trim()) {
        res.status(400).json({ error: 'Message content is required.' });
        return;
      }

      const result = await runCodexAgentLoop({
        codexMode: body?.codexMode || 'suggest',
        projectId: body?.projectId,
        projectName: body?.projectName,
        workspace,
        repository,
        activeFilePath: body?.activeFilePath,
        activeFileContent: body?.activeFileContent,
        attachments,
        messages,
        callModel: (callInput) =>
          resolveAndCallServerModel({
            modelLabel,
            modelConfig,
            provider,
            workspace,
            repository,
            callInput: sysAddon
              ? {
                  ...callInput,
                  systemInstruction: `${callInput.systemInstruction}\n\nAdmin Policy Addon:\n${sysAddon}`,
                }
              : callInput,
          }),
      });

      res.json({
        reply: result.reply,
        model: modelLabel,
        providerUsed: result.providerUsed,
        agentSteps: result.agentSteps,
        appliedFiles: result.appliedFiles,
      });
    } catch (error) {
      const customErr = error as Error & { statusCode?: number; code?: string };
      res.status(customErr.statusCode || 500).json({
        error: customErr.message || 'Unable to generate coding response.',
        code: customErr.code,
      });
    }
  });

  const isProd = process.env.NODE_ENV === 'production';
  const staticRoot = path.resolve(__dirname, isProd ? 'dist' : 'public');

  // Theme-aware root & CMS content routing before Vite/static fallbacks
  app.use(async (req: Request, res: Response, next: NextFunction) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      next();
      return;
    }
    const reqPath = req.path;

    // Never intercept BKCode API routes
    if (reqPath.startsWith('/api/')) {
      next();
      return;
    }

    // Direct escape hatch to open the BKCode IDE workspace even if another CMS theme is active
    if (reqPath === '/bkcode' || reqPath === '/bkcode/') {
      next();
      return;
    }

    if (reqPath === '/') {
      if (typeof req.query.p === 'string' || typeof req.query.s === 'string') {
        proxyToWorkshop(req, res);
        return;
      }
      const bkcodeInfo = await fetchWorkshopJson<{
        activeTheme?: string;
        themeOptions?: { root_mode?: string };
      }>('/ws-json/ws/v2/bkcode', 800);
      const activeTheme = bkcodeInfo?.activeTheme || 'bkcode';
      const rootMode = bkcodeInfo?.themeOptions?.root_mode || 'workspace';
      if (activeTheme !== 'bkcode' || rootMode === 'editorial' || isProd) {
        proxyToWorkshop(req, res);
        return;
      }
      next();
      return;
    }

    if (!isStaticOrVitePath(reqPath, staticRoot)) {
      proxyToWorkshop(req, res);
      return;
    }

    next();
  });

  const httpServer = http.createServer(app);

  if (!isProd) {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ws: { server: httpServer },
        allowedHosts: true,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      if (req.path === '/bkcode' || req.path === '/bkcode/') {
        res.sendFile(path.join(distPath, 'index.html'));
        return;
      }
      proxyToWorkshop(req, res);
    });
  }

  const handleShutdown = () => {
    stopWorkshopServer();
    httpServer.close(() => {
      process.exit(0);
    });
  };
  process.once('SIGINT', handleShutdown);
  process.once('SIGTERM', handleShutdown);
  process.once('exit', stopWorkshopServer);

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`BKCode server running on http://localhost:${PORT}`);
  });
}

startServer();
