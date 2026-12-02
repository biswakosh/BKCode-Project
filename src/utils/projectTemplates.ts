import { FileTreeNode, ProjectTemplate } from '../types/chat';
import { buildTreeFromPaths } from '../services/offlineCache';

export function getStarterTemplateFiles(
  name: string,
  template: ProjectTemplate,
  description: string,
): Record<string, string> {
  const slug =
    name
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

export function buildTemplateTree(files: Record<string, string>): FileTreeNode[] {
  return buildTreeFromPaths(Object.keys(files));
}
