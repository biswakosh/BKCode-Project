import React, { useEffect, useRef } from 'react';
import { GeneratedFilePatch, Message } from '../types/chat';
import { BKCodeLogo } from './BKCodeLogo';
import { MessageBubble } from './MessageBubble';

interface MessageListProps {
  messages: Message[];
  isLoading: boolean;
  selectedModel: string;
  activeProjectName?: string;
  onApplyFiles?: (files: GeneratedFilePatch[]) => Promise<void>;
  onSwitchToFallback: () => void;
}

export const MessageList: React.FC<MessageListProps> = ({
  messages,
  isLoading,
  selectedModel,
  activeProjectName,
  onApplyFiles,
  onSwitchToFallback,
}) => {
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isLoading]);

  return (
    <div className="bk-scrollbar flex-1 overflow-y-auto px-4 py-6 sm:px-8">
      <div className="mx-auto w-full max-w-[740px] space-y-6 pb-4">
        {messages.map((msg) => (
          <MessageBubble
            key={msg.id}
            message={msg}
            activeProjectName={activeProjectName}
            onApplyFiles={onApplyFiles}
            onSwitchToFallback={onSwitchToFallback}
          />
        ))}

        {isLoading && (
          <div className="animate-bk-fade-up flex items-start gap-3.5">
            <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[#353535] bg-[#242424] text-[#F5F5F5]">
              <BKCodeLogo size={16} />
            </div>
            <div className="flex-1 space-y-2.5 pt-1">
              <div className="flex items-center gap-2 text-[12px] text-[#707070]">
                <span className="font-medium text-[#A0A0A0]">BKCode</span>
                <span aria-hidden="true">·</span>
                <span>{selectedModel}</span>
                <span aria-hidden="true">·</span>
                <span className="text-[#3B82F6]">Generating architecture...</span>
              </div>
              <div className="space-y-2">
                <div className="h-3 w-3/4 animate-pulse rounded bg-[#2A2A2A]" />
                <div className="h-3 w-1/2 animate-pulse rounded bg-[#262626]" />
              </div>
            </div>
          </div>
        )}

        <div ref={bottomRef} />
      </div>
    </div>
  );
};
