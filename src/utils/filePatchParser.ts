import { GeneratedFilePatch } from '../types/chat';

export function parseFenceHeaderInfo(rawHeader: string): {
  language: string;
  filePath?: string;
} {
  const header = rawHeader.trim();
  if (!header) {
    return { language: 'code' };
  }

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
    return {
      language: colonMatch[1],
      filePath: colonMatch[2].trim(),
    };
  }

  return { language: langMatch ? langMatch[1] : header };
}

export function extractFilePatchesFromMarkdown(raw: string): GeneratedFilePatch[] {
  const patches: GeneratedFilePatch[] = [];
  const seen = new Map<string, number>();
  const codeFenceRegex = /```([^\n]*)\n([\s\S]*?)```/g;
  let match: RegExpExecArray | null = codeFenceRegex.exec(raw);

  while (match !== null) {
    const { language, filePath } = parseFenceHeaderInfo(match[1] || '');
    if (filePath) {
      const cleanPath = filePath.replace(/^\/+/, '').replace(/^\.\//, '');
      const patch: GeneratedFilePatch = {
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

export function extractVerifyCommand(raw: string): string | null {
  const match = raw.match(/<verify_cmd>([\s\S]*?)<\/verify_cmd>/i);
  if (!match) return null;
  const cmd = match[1].trim().split('\n')[0]?.trim();
  return cmd || null;
}

export function stripAgentTags(raw: string): string {
  return raw.replace(/<verify_cmd>[\s\S]*?<\/verify_cmd>/gi, '').trim();
}
