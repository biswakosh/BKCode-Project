import { Conversation, FileTreeNode, Project } from '../types/chat';

const CACHE_KEY = 'bkcode_offline_cache_v1';

export interface OfflineCacheState {
  conversations: Conversation[];
  projects: Project[];
  projectTrees: Record<string, FileTreeNode[]>;
  projectFiles: Record<string, string>;
}

const EMPTY_CACHE: OfflineCacheState = {
  conversations: [],
  projects: [],
  projectTrees: {},
  projectFiles: {},
};

export function makeFileCacheKey(projectId: string, filePath: string): string {
  return `${projectId}::${filePath}`;
}

export function loadOfflineCache(): OfflineCacheState {
  if (typeof window === 'undefined') return EMPTY_CACHE;
  try {
    const raw = window.localStorage.getItem(CACHE_KEY);
    if (!raw) return EMPTY_CACHE;
    const parsed = JSON.parse(raw) as Partial<OfflineCacheState>;
    return {
      conversations: Array.isArray(parsed.conversations) ? parsed.conversations : [],
      projects: Array.isArray(parsed.projects) ? parsed.projects : [],
      projectTrees:
        parsed.projectTrees && typeof parsed.projectTrees === 'object'
          ? parsed.projectTrees
          : {},
      projectFiles:
        parsed.projectFiles && typeof parsed.projectFiles === 'object'
          ? parsed.projectFiles
          : {},
    };
  } catch {
    return EMPTY_CACHE;
  }
}

export function saveOfflineCache(partial: Partial<OfflineCacheState>): void {
  if (typeof window === 'undefined') return;
  try {
    const current = loadOfflineCache();
    const next: OfflineCacheState = {
      conversations: partial.conversations ?? current.conversations,
      projects: partial.projects ?? current.projects,
      projectTrees: partial.projectTrees ?? current.projectTrees,
      projectFiles: partial.projectFiles ?? current.projectFiles,
    };
    window.localStorage.setItem(CACHE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function cacheProjectFile(projectId: string, filePath: string, content: string): void {
  const current = loadOfflineCache();
  saveOfflineCache({
    projectFiles: {
      ...current.projectFiles,
      [makeFileCacheKey(projectId, filePath)]: content,
    },
  });
}

export function buildTreeFromPaths(paths: string[]): FileTreeNode[] {
  const root: FileTreeNode[] = [];

  for (const relPath of paths.sort()) {
    const parts = relPath.split('/').filter(Boolean);
    let level = root;
    let accum = '';
    for (let i = 0; i < parts.length; i++) {
      const part = parts[i];
      accum = accum ? `${accum}/${part}` : part;
      const isLeaf = i === parts.length - 1;
      let existing = level.find((n) => n.name === part);
      if (!existing) {
        existing = isLeaf
          ? { name: part, path: accum, type: 'file' }
          : { name: part, path: accum, type: 'folder', children: [] };
        level.push(existing);
      }
      if (!isLeaf) {
        if (!existing.children) existing.children = [];
        level = existing.children;
      }
    }
  }

  return root;
}
