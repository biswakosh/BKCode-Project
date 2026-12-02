import fs from 'fs/promises';
import path from 'path';
import {
  applyProjectFiles,
  FileTreeNode,
  flattenProjectFilePaths,
  getProjectDir,
  listProjectTree,
  readProjectFile,
  runProjectCommand,
} from './projectManager.ts';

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

export interface ParsedPatch {
  path: string;
  content: string;
  language?: string;
}

export interface ModelCallerInput {
  systemInstruction: string;
  messages: Array<{ role: 'user' | 'assistant'; content: string }>;
  projectFilesContext: string[];
  projectId?: string;
  projectName?: string;
}

export interface ModelCallerResult {
  reply: string;
  providerUsed: string;
  isBuiltInFallback?: boolean;
}

function parseFenceHeader(rawHeader: string): { language: string; filePath?: string } {
  const header = rawHeader.trim();
  if (!header) return { language: 'code' };

  const fileAttrMatch = header.match(/file\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s]+))/i);
  const langMatch = header.match(/^([a-zA-Z0-9_-]+)/);

  if (fileAttrMatch) {
    const filePath = (fileAttrMatch[1] || fileAttrMatch[2] || fileAttrMatch[3] || '').trim();
    return {
      language: langMatch ? langMatch[1] : 'code',
      filePath: filePath || undefined,
    };
  }

  const colonMatch = header.match(/^([a-zA-Z0-9_-]+):([^\s]+)$/);
  if (colonMatch) {
    return { language: colonMatch[1], filePath: colonMatch[2].trim() };
  }

  return { language: langMatch ? langMatch[1] : header };
}

export function extractPatchesFromReply(raw: string): ParsedPatch[] {
  const patches: ParsedPatch[] = [];
  const seen = new Map<string, number>();
  const codeFenceRegex = /```([^\n]*)\n([\s\S]*?)```/g;
  let match: RegExpExecArray | null = codeFenceRegex.exec(raw);

  while (match !== null) {
    const { language, filePath } = parseFenceHeader(match[1] || '');
    if (filePath) {
      const cleanPath = filePath.replace(/^\/+/, '').replace(/^\.\//, '');
      const patch: ParsedPatch = {
        path: cleanPath,
        content: match[2].replace(/\n$/, '') + '\n',
        language,
      };
      if (seen.has(cleanPath)) {
        patches[seen.get(cleanPath)!] = patch;
      } else {
        seen.set(cleanPath, patches.length);
        patches.push(patch);
      }
    }
    match = codeFenceRegex.exec(raw);
  }

  return patches;
}

function extractVerifyCmdTag(raw: string): string | null {
  const match = raw.match(/<verify_cmd>([\s\S]*?)<\/verify_cmd>/i);
  if (!match) return null;
  const cmd = match[1].trim().split('\n')[0]?.trim();
  return cmd || null;
}

function stripAgentTags(raw: string): string {
  return raw.replace(/<verify_cmd>[\s\S]*?<\/verify_cmd>/gi, '').trim();
}

async function hasNodeModules(projectId: string): Promise<boolean> {
  try {
    const dir = getProjectDir(projectId);
    await fs.access(path.join(dir, 'node_modules'));
    return true;
  } catch {
    return false;
  }
}

async function chooseVerificationCommand(
  projectId: string,
  allPaths: string[],
  writtenPaths: string[],
  modelSuggestedCmd: string | null,
): Promise<string | null> {
  const nodeModulesInstalled = await hasNodeModules(projectId);

  // Respect safe model-suggested verification commands when dependencies exist or binary is standalone
  if (modelSuggestedCmd) {
    const firstPart = modelSuggestedCmd.split(/&&|;/)[0]?.trim() || '';
    if (firstPart && !/[;&|`$<>]/.test(firstPart)) {
      const firstToken = firstPart.split(/\s+/)[0];
      const safeStandalone = new Set(['node', 'python3', 'ls', 'wc']);
      if (safeStandalone.has(firstToken)) {
        return firstPart;
      }
      if ((firstToken === 'npm' || firstToken === 'npx' || firstToken === 'tsc') && nodeModulesInstalled) {
        return firstPart;
      }
    }
  }

  const targetList = writtenPaths.length > 0 ? writtenPaths : allPaths;

  const pyFile = targetList.find((p) => p.endsWith('.py'));
  if (pyFile) {
    const entry = allPaths.includes('main.py') ? 'main.py' : pyFile;
    return `python3 -m py_compile ${entry}`;
  }

  const mjsOrJs = targetList.find((p) => p.endsWith('.mjs') || p.endsWith('.js'));
  if (mjsOrJs) {
    return `node --check ${mjsOrJs}`;
  }

  if (nodeModulesInstalled && allPaths.includes('package.json')) {
    return 'npm run build';
  }

  if (writtenPaths.length > 0) {
    return `wc -l ${writtenPaths.slice(0, 6).join(' ')}`;
  }

  if (allPaths.length > 0) {
    return 'ls -la';
  }

  return null;
}

export async function runCodexAgentLoop(params: {
  codexMode: CodexMode;
  projectId?: string;
  projectName?: string;
  workspace: string;
  repository: string;
  activeFilePath?: string;
  activeFileContent?: string;
  attachments: Array<{ name: string; size?: number; type?: string; content?: string }>;
  messages: Array<{ role: 'user' | 'assistant'; content: string }>;
  callModel: (input: ModelCallerInput) => Promise<ModelCallerResult>;
}): Promise<{
  reply: string;
  providerUsed: string;
  agentSteps: AgentStep[];
  appliedFiles: string[];
  updatedFileContents: Record<string, string>;
  fileTree?: FileTreeNode[];
  commandResult?: {
    command: string;
    stdout: string;
    stderr: string;
    exitCode: number;
    durationMs: number;
  };
}> {
  const {
    codexMode,
    projectId,
    projectName,
    workspace,
    repository,
    activeFilePath,
    activeFileContent,
    attachments,
    messages,
    callModel,
  } = params;

  const agentSteps: AgentStep[] = [];
  const stepId = () => `step-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

  let flatPaths: string[] = [];
  const readFilesMap: Record<string, string> = {};

  // 1. Inspect project workspace & read key files
  if (projectId) {
    try {
      flatPaths = await flattenProjectFilePaths(projectId, 80);
      agentSteps.push({
        id: stepId(),
        kind: 'inspect',
        title: `Scanned ${projectName || projectId}`,
        detail: `${flatPaths.length} file${flatPaths.length === 1 ? '' : 's'} in workspace`,
        status: 'done',
      });

      const priorityCandidates = [
        activeFilePath,
        'package.json',
        'tsconfig.json',
        'src/App.tsx',
        'src/client/App.tsx',
        'src/server/index.ts',
        'src/index.mjs',
        'src/index.js',
        'main.py',
        'README.md',
      ].filter((p): p is string => Boolean(p && flatPaths.includes(p)));

      // Include up to 2 more source files if space allows
      for (const candidate of flatPaths) {
        if (priorityCandidates.length >= 6) break;
        if (
          !priorityCandidates.includes(candidate) &&
          /\.(ts|tsx|js|mjs|py|json|css|html|md)$/i.test(candidate)
        ) {
          priorityCandidates.push(candidate);
        }
      }

      let totalBudget = 12000;
      const actuallyRead: string[] = [];

      for (const rel of priorityCandidates) {
        if (totalBudget <= 0) break;
        if (rel === activeFilePath && typeof activeFileContent === 'string') {
          const snippet = activeFileContent.slice(0, Math.min(4000, totalBudget));
          readFilesMap[rel] = snippet;
          totalBudget -= snippet.length;
          actuallyRead.push(rel);
          continue;
        }
        try {
          const data = await readProjectFile(projectId, rel);
          const snippet = data.content.slice(0, Math.min(3200, totalBudget));
          readFilesMap[rel] = snippet;
          totalBudget -= snippet.length;
          actuallyRead.push(rel);
        } catch {
          // Skip unreadable files
        }
      }

      if (actuallyRead.length > 0) {
        agentSteps.push({
          id: stepId(),
          kind: 'read',
          title: `Read ${actuallyRead.length} context file${actuallyRead.length === 1 ? '' : 's'}`,
          detail: actuallyRead.join(', '),
          status: 'done',
        });
      }
    } catch {
      // Project directory missing; continue gracefully
    }
  }

  const attachmentContext =
    attachments.length > 0
      ? `\nAttached files in composer:\n${attachments
          .map((a) =>
            a.content
              ? `--- ${a.name} ---\n\`\`\`\n${a.content.slice(0, 4000)}\n\`\`\``
              : `- ${a.name}`,
          )
          .join('\n')}`
      : '';

  let projectContext = '';
  if (flatPaths.length > 0) {
    projectContext += `\nActive Project "${projectName || projectId}" file tree:\n${flatPaths
      .map((p) => `- ${p}`)
      .join('\n')}`;
  }
  const readEntries = Object.entries(readFilesMap);
  if (readEntries.length > 0) {
    projectContext += `\n\nRead project files:\n${readEntries
      .map(([p, content]) => `--- ${p} ---\n\`\`\`\n${content}\n\`\`\``)
      .join('\n\n')}`;
  }

  const agentDirective =
    codexMode === 'suggest'
      ? `When proposing file edits, annotate every file block with file="relative/path.ext" in the code fence header (e.g. \`\`\`tsx file="src/App.tsx").`
      : `You are running in autonomous Codex ${codexMode} mode inside a real project workspace. Every file block you emit with \`\`\`lang file="relative/path.ext" will be written directly onto disk. Always output complete, working files without placeholders or ellipses.${
          codexMode === 'full-auto'
            ? ' Optionally include a single <verify_cmd>command</verify_cmd> line using node, python3, npm, or tsc to verify your changes.'
            : ''
        }`;

  const systemInstruction = [
    `You are BKCode Codex Agent, a senior full-stack software engineer operating inside "${workspace}" / "${repository}".`,
    agentDirective,
    attachmentContext,
    projectContext,
  ]
    .filter(Boolean)
    .join('\n');

  // 2. Call selected LLM
  let modelResult = await callModel({
    systemInstruction,
    messages,
    projectFilesContext: flatPaths,
    projectId,
    projectName,
  });

  let verifyCmdFromModel = extractVerifyCmdTag(modelResult.reply);
  let cleanReply = stripAgentTags(modelResult.reply);
  let patches = extractPatchesFromReply(cleanReply);
  let appliedFiles: string[] = [];
  const updatedFileContents: Record<string, string> = {};
  let latestTree: FileTreeNode[] | undefined;
  let commandResult:
    | {
        command: string;
        stdout: string;
        stderr: string;
        exitCode: number;
        durationMs: number;
      }
    | undefined;

  // 3. Auto-Apply files on disk in auto-edit / full-auto modes
  if (projectId && codexMode !== 'suggest' && patches.length > 0) {
    const applyRes = await applyProjectFiles(
      projectId,
      patches.map((p) => ({ path: p.path, content: p.content })),
    );
    appliedFiles = applyRes.written;
    for (const patch of patches) {
      updatedFileContents[patch.path] = patch.content;
    }
    latestTree = await listProjectTree(projectId);
    flatPaths = await flattenProjectFilePaths(projectId, 80);

    agentSteps.push({
      id: stepId(),
      kind: 'write',
      title: `Applied ${appliedFiles.length} file${appliedFiles.length === 1 ? '' : 's'} to disk`,
      detail: appliedFiles.join(', '),
      status: 'done',
    });
  }

  // 4. Full-Auto verification command + 1 self-repair pass if command fails
  const latestPromptText =
    [...messages].reverse().find((m) => m.role === 'user')?.content || '';
  const asksToRunOrVerify = /\b(run|test|verify|check|build|fix|debug|lint)\b/i.test(
    latestPromptText,
  );

  if (
    projectId &&
    codexMode === 'full-auto' &&
    (appliedFiles.length > 0 || asksToRunOrVerify)
  ) {
    const verifyCmd = await chooseVerificationCommand(
      projectId,
      flatPaths,
      appliedFiles,
      verifyCmdFromModel,
    );

    if (verifyCmd) {
      const startedAt = Date.now();
      try {
        const execRes = await runProjectCommand(projectId, verifyCmd);
        const durationMs = Date.now() - startedAt;
        commandResult = {
          command: verifyCmd,
          stdout: execRes.stdout,
          stderr: execRes.stderr,
          exitCode: execRes.exitCode,
          durationMs,
        };
        const outPreview = (execRes.stderr || execRes.stdout || 'ok')
          .trim()
          .split('\n')
          .slice(0, 2)
          .join(' ')
          .slice(0, 140);

        agentSteps.push({
          id: stepId(),
          kind: 'run',
          title: `Ran ${verifyCmd}`,
          detail: `exit ${execRes.exitCode} (${durationMs}ms)${outPreview ? ` · ${outPreview}` : ''}`,
          status: execRes.exitCode === 0 ? 'done' : 'error',
          exitCode: execRes.exitCode,
        });

        // Self-repair pass when verification fails & real model is active
        if (execRes.exitCode !== 0 && !modelResult.isBuiltInFallback) {
          const repairPrompt = `The verification command \`${verifyCmd}\` failed with exit code ${execRes.exitCode}.\nSTDERR:\n${execRes.stderr.slice(0, 2000)}\nSTDOUT:\n${execRes.stdout.slice(0, 1000)}\nFix the failing file(s) and output complete corrected code blocks with file="path".`;
          const repairResult = await callModel({
            systemInstruction,
            messages: [
              ...messages,
              { role: 'assistant', content: cleanReply },
              { role: 'user', content: repairPrompt },
            ],
            projectFilesContext: flatPaths,
            projectId,
            projectName,
          });
          const repairClean = stripAgentTags(repairResult.reply);
          const repairPatches = extractPatchesFromReply(repairClean);
          if (repairPatches.length > 0) {
            const repairApply = await applyProjectFiles(
              projectId,
              repairPatches.map((p) => ({ path: p.path, content: p.content })),
            );
            for (const rp of repairPatches) {
              updatedFileContents[rp.path] = rp.content;
              if (!appliedFiles.includes(rp.path)) appliedFiles.push(rp.path);
            }
            latestTree = await listProjectTree(projectId);
            agentSteps.push({
              id: stepId(),
              kind: 'write',
              title: `Auto-repaired ${repairApply.written.length} file(s)`,
              detail: repairApply.written.join(', '),
              status: 'done',
            });

            const retryStart = Date.now();
            const retryRes = await runProjectCommand(projectId, verifyCmd);
            const retryMs = Date.now() - retryStart;
            commandResult = {
              command: verifyCmd,
              stdout: retryRes.stdout,
              stderr: retryRes.stderr,
              exitCode: retryRes.exitCode,
              durationMs: retryMs,
            };
            agentSteps.push({
              id: stepId(),
              kind: 'verify',
              title: `Re-verified ${verifyCmd}`,
              detail: `exit ${retryRes.exitCode} (${retryMs}ms)`,
              status: retryRes.exitCode === 0 ? 'done' : 'error',
              exitCode: retryRes.exitCode,
            });
            cleanReply = `${cleanReply}\n\n---\n\n### Auto-Repair Verification\n${repairClean}`;
          }
        }
      } catch (err) {
        agentSteps.push({
          id: stepId(),
          kind: 'run',
          title: `Skipped verification (${verifyCmd})`,
          detail: err instanceof Error ? err.message : 'Unable to execute command',
          status: 'error',
        });
      }
    }
  }

  if (projectId && !latestTree) {
    try {
      latestTree = await listProjectTree(projectId);
    } catch {
      // Ignore
    }
  }

  return {
    reply: cleanReply,
    providerUsed: modelResult.providerUsed,
    agentSteps,
    appliedFiles,
    updatedFileContents,
    fileTree: latestTree,
    commandResult,
  };
}
