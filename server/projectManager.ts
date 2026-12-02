import fs from 'fs/promises';
import path from 'path';
import { execFile } from 'child_process';
import { promisify } from 'util';

const execFileAsync = promisify(execFile);

export const PROJECTS_ROOT = path.resolve(process.cwd(), '.bkcode-projects');

export type ProjectTemplate =
  | 'fullstack-ts'
  | 'react-saas'
  | 'node-api'
  | 'python-service'
  | 'blank';

export interface ProjectMeta {
  id: string;
  name: string;
  repository: string;
  template: ProjectTemplate;
  description: string;
  createdAt: string;
  updatedAt: string;
  fileCount: number;
}

export interface FileTreeNode {
  name: string;
  path: string;
  type: 'file' | 'folder';
  size?: number;
  children?: FileTreeNode[];
}

function sanitizeId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '');
  if (!cleaned) {
    throw new Error('Invalid project identifier.');
  }
  return cleaned;
}

export function getProjectDir(projectId: string): string {
  const safeId = sanitizeId(projectId);
  return path.join(PROJECTS_ROOT, safeId);
}

export function resolveSafeProjectPath(projectId: string, relPath: string): string {
  const projectDir = getProjectDir(projectId);
  const normalizedRel = relPath.replace(/^\/+/, '');
  const resolved = path.resolve(projectDir, normalizedRel);
  if (resolved !== projectDir && !resolved.startsWith(projectDir + path.sep)) {
    throw new Error('Access outside project workspace is prohibited.');
  }
  return resolved;
}

async function countFiles(dir: string): Promise<number> {
  let count = 0;
  try {
    const entries = await fs.readdir(dir, { withFileTypes: true });
    for (const entry of entries) {
      if (
        entry.name === 'node_modules' ||
        entry.name === '.git' ||
        entry.name === '.bkcode-meta.json'
      ) {
        continue;
      }
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        count += await countFiles(fullPath);
      } else {
        count += 1;
      }
    }
  } catch {
    return 0;
  }
  return count;
}

function getTemplateFiles(
  name: string,
  template: ProjectTemplate,
  description: string,
): Record<string, string> {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'bkcode-app';

  switch (template) {
    case 'fullstack-ts':
      return {
        'package.json': JSON.stringify(
          {
            name: slug,
            version: '0.1.0',
            type: 'module',
            scripts: {
              dev: 'tsx src/server/index.ts',
              build: 'tsc --noEmit',
              start: 'node dist/server/index.js',
            },
            dependencies: {
              express: '^4.21.2',
            },
            devDependencies: {
              '@types/express': '^4.17.21',
              typescript: '^5.7.0',
            },
          },
          null,
          2,
        ),
        'tsconfig.json': JSON.stringify(
          {
            compilerOptions: {
              target: 'ES2022',
              module: 'ESNext',
              moduleResolution: 'bundler',
              strict: true,
              esModuleInterop: true,
              skipLibCheck: true,
            },
          },
          null,
          2,
        ),
        'src/server/index.ts': `import express from 'express';\nimport { healthRouter } from './routes/health.js';\n\nconst app = express();\napp.use(express.json());\napp.use('/api/health', healthRouter);\n\nconst PORT = process.env.PORT || 4000;\napp.listen(PORT, () => {\n  console.log('${name} API listening on port', PORT);\n});\n`,
        'src/server/routes/health.ts': `import { Router } from 'express';\n\nexport const healthRouter = Router();\n\nhealthRouter.get('/', (_req, res) => {\n  res.json({ ok: true, service: '${slug}', timestamp: new Date().toISOString() });\n});\n`,
        'src/client/App.tsx': `export function App() {\n  return (\n    <main className="min-h-screen bg-neutral-950 text-neutral-100 p-8">\n      <h1 className="text-2xl font-semibold">${name}</h1>\n      <p className="mt-2 text-neutral-400">${description || 'Full-stack TypeScript workspace.'}</p>\n    </main>\n  );\n}\n`,
        'README.md': `# ${name}\n\n${description || 'Full-stack TypeScript & React project created in BKCode.'}\n\n## Structure\n- \`src/server/\` — Express API & domain modules\n- \`src/client/\` — Frontend React components\n`,
      };

    case 'react-saas':
      return {
        'package.json': JSON.stringify(
          {
            name: slug,
            version: '0.1.0',
            type: 'module',
            scripts: {
              dev: 'vite',
              build: 'vite build',
              lint: 'tsc --noEmit',
            },
            dependencies: {
              react: '^19.0.0',
              'react-dom': '^19.0.0',
              'lucide-react': '^0.475.0',
            },
          },
          null,
          2,
        ),
        'src/App.tsx': `import { Sidebar } from './components/Sidebar';\n\nexport default function App() {\n  return (\n    <div className="flex min-h-screen bg-neutral-950 text-neutral-100">\n      <Sidebar />\n      <main className="flex-1 p-8">\n        <h1 className="text-2xl font-semibold">${name}</h1>\n        <p className="mt-2 text-sm text-neutral-400">${description || 'React SaaS application scaffold.'}</p>\n      </main>\n    </div>\n  );\n}\n`,
        'src/components/Sidebar.tsx': `export function Sidebar() {\n  return (\n    <aside className="w-64 border-r border-neutral-800 p-4">\n      <div className="text-sm font-semibold">${name}</div>\n    </aside>\n  );\n}\n`,
        'README.md': `# ${name}\n\n${description || 'React + TypeScript SaaS application.'}\n`,
      };

    case 'node-api':
      return {
        'package.json': JSON.stringify(
          {
            name: slug,
            version: '0.1.0',
            type: 'module',
            scripts: {
              start: 'node src/index.mjs',
            },
          },
          null,
          2,
        ),
        'src/index.mjs': `import { createStore } from './services/store.mjs';\n\nconst store = createStore();\nstore.add({ id: '1', title: '${name} initialized' });\nconsole.log('Records:', store.list());\n`,
        'src/services/store.mjs': `export function createStore() {\n  const items = [];\n  return {\n    add(item) { items.push(item); return item; },\n    list() { return [...items]; },\n  };\n}\n`,
        'README.md': `# ${name}\n\n${description || 'Modular Node.js service.'}\n`,
      };

    case 'python-service':
      return {
        'main.py': `from app.service import ProjectService\n\ndef main():\n    service = ProjectService("${name}")\n    print(service.summary())\n\nif __name__ == "__main__":\n    main()\n`,
        'app/__init__.py': '',
        'app/service.py': `class ProjectService:\n    def __init__(self, name: str):\n        self.name = name\n\n    def summary(self) -> dict:\n        return {"project": self.name, "status": "ready"}\n`,
        'requirements.txt': 'fastapi>=0.115.0\nuvicorn>=0.32.0\n',
        'README.md': `# ${name}\n\n${description || 'Python service scaffolded in BKCode.'}\n`,
      };

    case 'blank':
    default:
      return {
        'src/index.js': `console.log("Hello from ${name}");\n`,
        'README.md': `# ${name}\n\n${description || 'Blank workspace ready for development.'}\n`,
      };
  }
}

export async function createRealProject(input: {
  id?: string;
  name: string;
  repository?: string;
  template?: ProjectTemplate;
  description?: string;
}): Promise<ProjectMeta> {
  await fs.mkdir(PROJECTS_ROOT, { recursive: true });
  const id = input.id ? sanitizeId(input.id) : `proj-${Date.now()}`;
  const projectDir = getProjectDir(id);
  const template: ProjectTemplate = input.template || 'fullstack-ts';
  const repository =
    input.repository ||
    input.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') ||
    'app-repo';

  await fs.mkdir(projectDir, { recursive: true });

  const starterFiles = getTemplateFiles(
    input.name,
    template,
    input.description || '',
  );

  for (const [relPath, content] of Object.entries(starterFiles)) {
    const target = resolveSafeProjectPath(id, relPath);
    await fs.mkdir(path.dirname(target), { recursive: true });
    await fs.writeFile(target, content, 'utf8');
  }

  const now = new Date().toISOString();
  const meta: ProjectMeta = {
    id,
    name: input.name,
    repository,
    template,
    description: input.description || '',
    createdAt: now,
    updatedAt: now,
    fileCount: Object.keys(starterFiles).length,
  };

  await fs.writeFile(
    path.join(projectDir, '.bkcode-meta.json'),
    JSON.stringify(meta, null, 2),
    'utf8',
  );

  return meta;
}

export async function deleteRealProject(projectId: string): Promise<void> {
  const projectDir = getProjectDir(projectId);
  await fs.rm(projectDir, { recursive: true, force: true });
}

export async function listRealProjects(): Promise<ProjectMeta[]> {
  await fs.mkdir(PROJECTS_ROOT, { recursive: true });
  const entries = await fs.readdir(PROJECTS_ROOT, { withFileTypes: true });
  const result: ProjectMeta[] = [];

  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const projectDir = path.join(PROJECTS_ROOT, entry.name);
    const metaPath = path.join(projectDir, '.bkcode-meta.json');
    try {
      const raw = await fs.readFile(metaPath, 'utf8');
      const parsed = JSON.parse(raw) as ProjectMeta;
      parsed.fileCount = await countFiles(projectDir);
      result.push(parsed);
    } catch {
      const fileCount = await countFiles(projectDir);
      result.push({
        id: entry.name,
        name: entry.name,
        repository: entry.name,
        template: 'blank',
        description: '',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        fileCount,
      });
    }
  }

  return result.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function listProjectTree(projectId: string): Promise<FileTreeNode[]> {
  const projectDir = getProjectDir(projectId);
  await fs.access(projectDir);

  async function walk(dir: string, relPrefix: string): Promise<FileTreeNode[]> {
    const entries = await fs.readdir(dir, { withFileTypes: true });
    const sorted = entries.sort((a, b) => {
      if (a.isDirectory() && !b.isDirectory()) return -1;
      if (!a.isDirectory() && b.isDirectory()) return 1;
      return a.name.localeCompare(b.name);
    });

    const nodes: FileTreeNode[] = [];
    for (const entry of sorted) {
      if (
        entry.name === '.bkcode-meta.json' ||
        entry.name === 'node_modules' ||
        entry.name === '.git'
      ) {
        continue;
      }
      const relPath = relPrefix ? `${relPrefix}/${entry.name}` : entry.name;
      const fullPath = path.join(dir, entry.name);

      if (entry.isDirectory()) {
        nodes.push({
          name: entry.name,
          path: relPath,
          type: 'folder',
          children: await walk(fullPath, relPath),
        });
      } else {
        const stat = await fs.stat(fullPath);
        nodes.push({
          name: entry.name,
          path: relPath,
          type: 'file',
          size: stat.size,
        });
      }
    }
    return nodes;
  }

  return walk(projectDir, '');
}

export async function flattenProjectFilePaths(
  projectId: string,
  limit = 60,
): Promise<string[]> {
  const tree = await listProjectTree(projectId);
  const paths: string[] = [];

  function visit(nodes: FileTreeNode[]) {
    for (const n of nodes) {
      if (paths.length >= limit) return;
      if (n.type === 'file') {
        paths.push(n.path);
      } else if (n.children) {
        visit(n.children);
      }
    }
  }

  visit(tree);
  return paths;
}

export async function readProjectFile(
  projectId: string,
  filePath: string,
): Promise<{ path: string; content: string; size: number }> {
  const target = resolveSafeProjectPath(projectId, filePath);
  const content = await fs.readFile(target, 'utf8');
  const stat = await fs.stat(target);
  return { path: filePath.replace(/^\/+/, ''), content, size: stat.size };
}

export async function writeProjectFile(
  projectId: string,
  filePath: string,
  content: string,
): Promise<void> {
  const target = resolveSafeProjectPath(projectId, filePath);
  await fs.mkdir(path.dirname(target), { recursive: true });
  await fs.writeFile(target, content, 'utf8');
  await touchProjectMeta(projectId);
}

export async function createProjectFolder(
  projectId: string,
  folderPath: string,
): Promise<void> {
  const target = resolveSafeProjectPath(projectId, folderPath);
  await fs.mkdir(target, { recursive: true });
}

export async function deleteProjectPath(
  projectId: string,
  targetPath: string,
): Promise<void> {
  const clean = targetPath.replace(/^\/+/, '');
  if (!clean || clean === '.bkcode-meta.json') {
    throw new Error('Cannot delete project root or metadata.');
  }
  const target = resolveSafeProjectPath(projectId, clean);
  await fs.rm(target, { recursive: true, force: true });
  await touchProjectMeta(projectId);
}

export async function applyProjectFiles(
  projectId: string,
  files: Array<{ path: string; content: string }>,
): Promise<{ written: string[] }> {
  const written: string[] = [];
  for (const file of files) {
    if (!file.path || typeof file.content !== 'string') continue;
    const cleanPath = file.path.replace(/^\/+/, '').replace(/^\.\//, '');
    await writeProjectFile(projectId, cleanPath, file.content);
    written.push(cleanPath);
  }
  return { written };
}

async function touchProjectMeta(projectId: string): Promise<void> {
  const projectDir = getProjectDir(projectId);
  const metaPath = path.join(projectDir, '.bkcode-meta.json');
  try {
    const raw = await fs.readFile(metaPath, 'utf8');
    const parsed = JSON.parse(raw) as ProjectMeta;
    parsed.updatedAt = new Date().toISOString();
    parsed.fileCount = await countFiles(projectDir);
    await fs.writeFile(metaPath, JSON.stringify(parsed, null, 2), 'utf8');
  } catch {
    // Ignore if metadata doesn't exist
  }
}

const ALLOWED_BINARIES = new Set([
  'node',
  'python3',
  'ls',
  'cat',
  'pwd',
  'find',
  'wc',
  'echo',
  'npx',
  'npm',
  'tsc',
  'mkdir',
  'touch',
  'head',
  'tail',
  'grep',
]);

export async function runProjectCommand(
  projectId: string,
  rawCommand: string,
): Promise<{ exitCode: number; stdout: string; stderr: string }> {
  const projectDir = getProjectDir(projectId);
  await fs.access(projectDir);

  const trimmed = rawCommand.trim();
  if (!trimmed) {
    throw new Error('Command cannot be empty.');
  }

  if (/[;&|`$<>]/.test(trimmed)) {
    throw new Error(
      'Shell chaining operators (;, &, |, `, $, <, >) are disabled. Run one command at a time.',
    );
  }

  const tokens = trimmed.match(/(?:[^\s"']+|"[^"]*"|'[^']*')+/g) || [];
  if (tokens.length === 0) {
    throw new Error('Invalid command.');
  }

  const unquoted = tokens.map((t) =>
    (t.startsWith('"') && t.endsWith('"')) || (t.startsWith("'") && t.endsWith("'"))
      ? t.slice(1, -1)
      : t,
  );

  const binary = unquoted[0];
  const args = unquoted.slice(1);

  if (!ALLOWED_BINARIES.has(binary)) {
    throw new Error(
      `Command "${binary}" is not allowed in sandbox terminal. Allowed: ${Array.from(
        ALLOWED_BINARIES,
      ).join(', ')}`,
    );
  }

  try {
    const { stdout, stderr } = await execFileAsync(binary, args, {
      cwd: projectDir,
      timeout: 15000,
      maxBuffer: 256 * 1024,
    });
    return { exitCode: 0, stdout: stdout || '', stderr: stderr || '' };
  } catch (err) {
    const execErr = err as {
      code?: number | string;
      stdout?: string;
      stderr?: string;
      message?: string;
    };
    return {
      exitCode: typeof execErr.code === 'number' ? execErr.code : 1,
      stdout: execErr.stdout || '',
      stderr: execErr.stderr || execErr.message || 'Command failed',
    };
  }
}
