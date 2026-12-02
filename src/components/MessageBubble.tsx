import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  FileCheck2,
  FileCode,
  FileText,
  FolderSearch,
  FolderSync,
  Terminal,
} from 'lucide-react';
import { AgentStep, GeneratedFilePatch, Message } from '../types/chat';
import { BKCodeLogo } from './BKCodeLogo';

interface MessageBubbleProps {
  message: Message;
  activeProjectName?: string;
  onApplyFiles?: (files: GeneratedFilePatch[]) => Promise<void>;
  onSwitchToFallback?: () => void;
}

interface ContentBlock {
  type: 'text' | 'code';
  content: string;
  language?: string;
  filePath?: string;
}

function parseFenceHeader(rawHeader: string): {
  language: string;
  filePath?: string;
} {
  const header = rawHeader.trim();
  if (!header) {
    return { language: 'code' };
  }

  // Match file="path" or file='path' or file=path
  const fileAttrMatch = header.match(/file\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s]+))/i);
  const langMatch = header.match(/^([a-zA-Z0-9_-]+)/);

  if (fileAttrMatch) {
    const filePath = (fileAttrMatch[1] || fileAttrMatch[2] || fileAttrMatch[3] || '').trim();
    return {
      language: langMatch ? langMatch[1] : 'code',
      filePath: filePath || undefined,
    };
  }

  // Match lang:path/to/file.ext
  const colonMatch = header.match(/^([a-zA-Z0-9_-]+):([^\s]+)$/);
  if (colonMatch) {
    return {
      language: colonMatch[1],
      filePath: colonMatch[2].trim(),
    };
  }

  return { language: langMatch ? langMatch[1] : header };
}

function parseMessageContent(raw: string): ContentBlock[] {
  const blocks: ContentBlock[] = [];
  const codeFenceRegex = /```([^\n]*)\n([\s\S]*?)```/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null = codeFenceRegex.exec(raw);

  while (match !== null) {
    if (match.index > lastIndex) {
      blocks.push({
        type: 'text',
        content: raw.slice(lastIndex, match.index),
      });
    }
    const { language, filePath } = parseFenceHeader(match[1] || '');
    blocks.push({
      type: 'code',
      language,
      filePath,
      content: match[2].replace(/\n$/, ''),
    });
    lastIndex = codeFenceRegex.lastIndex;
    match = codeFenceRegex.exec(raw);
  }

  if (lastIndex < raw.length) {
    blocks.push({
      type: 'text',
      content: raw.slice(lastIndex),
    });
  }

  return blocks;
}

function renderInlineFormatting(text: string): React.ReactNode[] {
  const tokens = text.split(/(`[^`]+`|\*\*[^*]+\*\*)/g);
  return tokens.map((token, index) => {
    if (token.startsWith('`') && token.endsWith('`') && token.length >= 2) {
      return (
        <code
          key={index}
          className="rounded bg-[#2A2A2A] px-1.5 py-0.5 font-mono text-[12.5px] text-[#E5E5E5]"
        >
          {token.slice(1, -1)}
        </code>
      );
    }
    if (token.startsWith('**') && token.endsWith('**') && token.length >= 4) {
      return (
        <strong key={index} className="font-semibold text-[#F5F5F5]">
          {token.slice(2, -2)}
        </strong>
      );
    }
    return <React.Fragment key={index}>{token}</React.Fragment>;
  });
}

function renderTextBlock(text: string): React.ReactNode {
  const lines = text.split('\n');
  return (
    <div className="space-y-2">
      {lines.map((line, idx) => {
        const trimmed = line.trim();
        if (!trimmed) {
          return <div key={idx} className="h-1" />;
        }
        if (trimmed.startsWith('### ')) {
          return (
            <h3
              key={idx}
              className="pt-1 text-[14.5px] font-semibold tracking-tight text-[#F5F5F5]"
            >
              {renderInlineFormatting(trimmed.slice(4))}
            </h3>
          );
        }
        if (trimmed.startsWith('## ')) {
          return (
            <h2
              key={idx}
              className="pt-1 text-[15.5px] font-semibold tracking-tight text-[#F5F5F5]"
            >
              {renderInlineFormatting(trimmed.slice(3))}
            </h2>
          );
        }
        if (trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
          return (
            <div key={idx} className="flex items-start gap-2.5 pl-1 text-[14.5px] leading-relaxed text-[#D8D8D8]">
              <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-[#707070]" />
              <span>{renderInlineFormatting(trimmed.slice(2))}</span>
            </div>
          );
        }
        const orderedMatch = trimmed.match(/^(\d+)\.\s+(.*)$/);
        if (orderedMatch) {
          return (
            <div key={idx} className="flex items-start gap-2.5 pl-1 text-[14.5px] leading-relaxed text-[#D8D8D8]">
              <span className="min-w-[16px] font-mono text-[12.5px] tabular-nums text-[#8A8A8A]">
                {orderedMatch[1]}.
              </span>
              <span>{renderInlineFormatting(orderedMatch[2])}</span>
            </div>
          );
        }
        return (
          <p key={idx} className="text-[14.5px] leading-relaxed text-[#DCDCDC]">
            {renderInlineFormatting(line)}
          </p>
        );
      })}
    </div>
  );
}

export const MessageBubble: React.FC<MessageBubbleProps> = ({
  message,
  activeProjectName,
  onApplyFiles,
  onSwitchToFallback,
}) => {
  const [copiedBlockIndex, setCopiedBlockIndex] = useState<number | null>(null);
  const [appliedBlocks, setAppliedBlocks] = useState<Record<number, boolean>>({});
  const [isApplyingAll, setIsApplyingAll] = useState(false);
  const [appliedAll, setAppliedAll] = useState(false);

  const blocks = useMemo(() => parseMessageContent(message.content), [message.content]);

  const filePatches = useMemo<GeneratedFilePatch[]>(() => {
    return blocks
      .filter((b): b is ContentBlock & { filePath: string } => b.type === 'code' && Boolean(b.filePath))
      .map((b) => ({
        path: b.filePath,
        content: b.content,
        language: b.language,
      }));
  }, [blocks]);

  const handleCopyCode = async (code: string, index: number) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedBlockIndex(index);
      setTimeout(() => setCopiedBlockIndex(null), 1600);
    } catch {
      // Clipboard fallback ignored cleanly
    }
  };

  const handleApplySingle = async (block: ContentBlock, index: number) => {
    if (!onApplyFiles || !block.filePath) return;
    await onApplyFiles([
      {
        path: block.filePath,
        content: block.content,
        language: block.language,
      },
    ]);
    setAppliedBlocks((prev) => ({ ...prev, [index]: true }));
  };

  const handleApplyAll = async () => {
    if (!onApplyFiles || filePatches.length === 0 || isApplyingAll) return;
    setIsApplyingAll(true);
    try {
      await onApplyFiles(filePatches);
      const nextMap: Record<number, boolean> = {};
      blocks.forEach((b, idx) => {
        if (b.type === 'code' && b.filePath) nextMap[idx] = true;
      });
      setAppliedBlocks(nextMap);
      setAppliedAll(true);
    } finally {
      setIsApplyingAll(false);
    }
  };

  if (message.role === 'user') {
    return (
      <div className="animate-bk-fade-up flex justify-end">
        <div className="max-w-[85%] space-y-2 rounded-2xl border border-[#353535] bg-[#292929] px-4 py-3 text-[14.5px] leading-relaxed text-[#F5F5F5]">
          {message.attachments && message.attachments.length > 0 && (
            <div className="flex flex-wrap gap-2 pb-1">
              {message.attachments.map((att) => (
                <div
                  key={att.id}
                  className="flex items-center gap-1.5 rounded-md border border-[#3E3E3E] bg-[#222222] px-2 py-1 font-mono text-[11.5px] text-[#A0A0A0]"
                >
                  <FileCode className="h-3.5 w-3.5 text-[#3B82F6]" />
                  <span>{att.name}</span>
                </div>
              ))}
            </div>
          )}
          <p className="whitespace-pre-wrap">{message.content}</p>
        </div>
      </div>
    );
  }

  const renderStepIcon = (step: AgentStep) => {
    if (step.status === 'error') {
      return <AlertCircle className="h-3.5 w-3.5 shrink-0 text-red-400" />;
    }
    switch (step.kind) {
      case 'inspect':
        return <FolderSearch className="h-3.5 w-3.5 shrink-0 text-[#A0A0A0]" />;
      case 'read':
        return <FileText className="h-3.5 w-3.5 shrink-0 text-[#A0A0A0]" />;
      case 'write':
        return <FileCheck2 className="h-3.5 w-3.5 shrink-0 text-[#22C55E]" />;
      case 'run':
      case 'verify':
        return <Terminal className="h-3.5 w-3.5 shrink-0 text-[#3B82F6]" />;
      default:
        return <Check className="h-3.5 w-3.5 shrink-0 text-[#22C55E]" />;
    }
  };

  const autoAppliedSet = useMemo(
    () => new Set(message.appliedFiles || []),
    [message.appliedFiles],
  );

  return (
    <div className="animate-bk-fade-up flex items-start gap-3.5">
      <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[#353535] bg-[#242424] text-[#F5F5F5]">
        <BKCodeLogo size={16} />
      </div>

      <div className="min-w-0 flex-1 space-y-3">
        <div className="flex flex-wrap items-center gap-2 text-[12px] text-[#707070]">
          <span className="font-medium text-[#A0A0A0]">BKCode</span>
          {message.agentMode && message.agentMode !== 'suggest' && (
            <>
              <span aria-hidden="true">·</span>
              <span className="font-mono text-[11px] text-[#3B82F6]">
                {message.agentMode === 'full-auto' ? 'Codex Full Auto' : 'Codex Auto Edit'}
              </span>
            </>
          )}
          {message.model && (
            <>
              <span aria-hidden="true">·</span>
              <span>{message.model}</span>
            </>
          )}
          {message.providerUsed && (
            <>
              <span aria-hidden="true">·</span>
              <span>{message.providerUsed}</span>
            </>
          )}
          <span aria-hidden="true">·</span>
          <span className="font-mono text-[11px] tabular-nums">{message.timestamp}</span>
        </div>

        {message.agentSteps && message.agentSteps.length > 0 && (
          <div className="rounded-xl border border-[#2F2F2F] bg-[#181818] px-3.5 py-2.5">
            <div className="mb-1.5 text-[11px] font-medium uppercase tracking-wider text-[#707070]">
              Codex Execution Log
            </div>
            <div className="space-y-1.5">
              {message.agentSteps.map((step) => (
                <div
                  key={step.id}
                  className="flex items-start gap-2 text-[12px] leading-snug"
                >
                  <span className="mt-0.5">{renderStepIcon(step)}</span>
                  <div className="min-w-0 flex-1">
                    <span className="font-medium text-[#E5E5E5]">{step.title}</span>
                    {step.detail && (
                      <span className="ml-2 break-all font-mono text-[11px] text-[#8A8A8A]">
                        {step.detail}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        <div
          className={`space-y-3 ${
            message.isError
              ? 'rounded-xl border border-red-500/30 bg-red-950/20 px-4 py-3 text-red-200'
              : ''
          }`}
        >
          {blocks.map((block, index) => {
            if (block.type === 'code') {
              const isCopied = copiedBlockIndex === index;
              const isAutoApplied =
                Boolean(block.filePath) && autoAppliedSet.has(block.filePath!);
              const isApplied = Boolean(appliedBlocks[index]) || isAutoApplied;
              return (
                <div
                  key={index}
                  className="overflow-hidden rounded-xl border border-[#353535] bg-[#161616]"
                >
                  <div className="flex items-center justify-between gap-2 border-b border-[#2C2C2C] bg-[#202020] px-3.5 py-2">
                    <div className="flex min-w-0 items-center gap-2 font-mono text-[11.5px]">
                      {block.filePath ? (
                        <>
                          <FileCode className="h-3.5 w-3.5 shrink-0 text-[#3B82F6]" />
                          <span className="truncate text-[#F5F5F5]">{block.filePath}</span>
                          <span className="shrink-0 text-[#707070]">
                            {block.language || 'code'}
                          </span>
                        </>
                      ) : (
                        <span className="text-[#A0A0A0]">{block.language || 'code'}</span>
                      )}
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      {block.filePath && onApplyFiles && (
                        <button
                          type="button"
                          onClick={() => handleApplySingle(block, index)}
                          className={`flex items-center gap-1 whitespace-nowrap rounded-md border px-2 py-1 text-[11.5px] font-medium transition-colors ${
                            isApplied
                              ? 'border-[#22C55E]/40 bg-[#22C55E]/10 text-[#22C55E]'
                              : 'border-[#3B82F6]/40 bg-[#262B36] text-[#F5F5F5] hover:bg-[#2F3747]'
                          }`}
                          title={`Write ${block.filePath} to ${activeProjectName || 'project'}`}
                        >
                          {isApplied ? (
                            <>
                              <FileCheck2 className="h-3.5 w-3.5" />
                              <span>Applied</span>
                            </>
                          ) : (
                            <>
                              <FolderSync className="h-3.5 w-3.5 text-[#3B82F6]" />
                              <span>Apply to file</span>
                            </>
                          )}
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => handleCopyCode(block.content, index)}
                        className="flex items-center gap-1.5 whitespace-nowrap rounded-md px-2 py-1 text-[11.5px] text-[#A0A0A0] transition-colors hover:bg-[#2E2E2E] hover:text-[#F5F5F5]"
                        aria-label="Copy code snippet"
                      >
                        {isCopied ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-[#22C55E]" />
                            <span className="text-[#22C55E]">Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" />
                            <span>Copy</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                  <pre className="bk-scrollbar overflow-x-auto p-3.5 font-mono text-[12.5px] leading-relaxed text-[#E8E8E8]">
                    <code>{block.content}</code>
                  </pre>
                </div>
              );
            }
            return <div key={index}>{renderTextBlock(block.content)}</div>;
          })}

          {filePatches.length > 0 && onApplyFiles && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#353535] bg-[#202020] px-3.5 py-2.5">
              <div className="text-[12.5px] text-[#B8B8B8]">
                <span className="font-mono tabular-nums text-[#F5F5F5]">
                  {filePatches.length}
                </span>{' '}
                {filePatches.length === 1 ? 'file patch' : 'file patches'}{' '}
                {filePatches.every((fp) => autoAppliedSet.has(fp.path))
                  ? 'written automatically to'
                  : 'ready for'}{' '}
                <span className="font-medium text-[#F5F5F5]">
                  {activeProjectName || 'Active Project'}
                </span>
              </div>

              <button
                type="button"
                disabled={isApplyingAll}
                onClick={handleApplyAll}
                className={`flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-[12px] font-medium transition-colors ${
                  appliedAll || filePatches.every((fp) => autoAppliedSet.has(fp.path))
                    ? 'border border-[#22C55E]/40 bg-[#22C55E]/15 text-[#22C55E]'
                    : 'bg-[#3B82F6] text-white hover:bg-[#2563EB]'
                } disabled:opacity-50`}
              >
                {appliedAll || filePatches.every((fp) => autoAppliedSet.has(fp.path)) ? (
                  <>
                    <Check className="h-3.5 w-3.5" />
                    <span>All Files Applied to Disk</span>
                  </>
                ) : (
                  <>
                    <FolderSync className="h-3.5 w-3.5" />
                    <span>
                      {isApplyingAll
                        ? 'Writing to project...'
                        : `Apply All ${filePatches.length} Files to Project`}
                    </span>
                  </>
                )}
              </button>
            </div>
          )}

          {message.isError && onSwitchToFallback && (
            <div className="pt-1">
              <button
                type="button"
                onClick={onSwitchToFallback}
                className="rounded-lg border border-[#404040] bg-[#262626] px-3 py-1.5 text-[12.5px] font-medium text-[#F5F5F5] transition-colors hover:bg-[#323232]"
              >
                Use BKCode Built-in / Open-Source Model
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
