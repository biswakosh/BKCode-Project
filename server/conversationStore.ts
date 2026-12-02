import fs from 'fs/promises';
import path from 'path';

const DATA_ROOT = path.resolve(process.cwd(), '.bkcode-data');
const CONVERSATIONS_FILE = path.join(DATA_ROOT, 'conversations.json');
const WORKSPACE_STATE_FILE = path.join(DATA_ROOT, 'workspace-meta.json');

export interface StoredMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  model?: string;
  providerUsed?: string;
  attachments?: Array<{ id: string; name: string; size: number; type: string; content?: string }>;
  isError?: boolean;
}

export interface StoredConversation {
  id: string;
  title: string;
  projectId: string;
  projectLabel: string;
  unread: boolean;
  updatedAt: string;
  workspace: string;
  repository: string;
  messages: StoredMessage[];
}

export interface WorkspaceMetaState {
  workspaces: Array<{ id: string; name: string }>;
  repositories: Array<{ id: string; name: string; branch: string }>;
}

async function ensureDataDir(): Promise<void> {
  await fs.mkdir(DATA_ROOT, { recursive: true });
}

export async function loadConversations(): Promise<StoredConversation[]> {
  await ensureDataDir();
  try {
    const raw = await fs.readFile(CONVERSATIONS_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as StoredConversation[]) : [];
  } catch {
    return [];
  }
}

export async function saveConversations(
  conversations: StoredConversation[],
): Promise<void> {
  await ensureDataDir();
  await fs.writeFile(
    CONVERSATIONS_FILE,
    JSON.stringify(conversations, null, 2),
    'utf8',
  );
}

export async function deleteConversationById(id: string): Promise<StoredConversation[]> {
  const existing = await loadConversations();
  const next = existing.filter((c) => c.id !== id);
  await saveConversations(next);
  return next;
}

export async function loadWorkspaceMeta(): Promise<WorkspaceMetaState | null> {
  await ensureDataDir();
  try {
    const raw = await fs.readFile(WORKSPACE_STATE_FILE, 'utf8');
    return JSON.parse(raw) as WorkspaceMetaState;
  } catch {
    return null;
  }
}

export async function saveWorkspaceMeta(state: WorkspaceMetaState): Promise<void> {
  await ensureDataDir();
  await fs.writeFile(
    WORKSPACE_STATE_FILE,
    JSON.stringify(state, null, 2),
    'utf8',
  );
}
