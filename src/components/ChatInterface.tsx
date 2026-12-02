import React from 'react';
import { Code2, Columns2, MessageSquare } from 'lucide-react';
import {
  Conversation,
  GeneratedFilePatch,
  Project,
  WorkspaceViewMode,
} from '../types/chat';
import { MessageList } from './MessageList';
import { PWAInstallButton } from './PWAInstallButton';

interface ChatInterfaceProps {
  conversation: Conversation;
  isLoading: boolean;
  selectedModel: string;
  activeProject: Project | null;
  viewMode: WorkspaceViewMode;
  onChangeViewMode: (mode: WorkspaceViewMode) => void;
  onApplyFiles?: (files: GeneratedFilePatch[]) => Promise<void>;
  onSwitchToFallback: () => void;
}

export const ChatInterface: React.FC<ChatInterfaceProps> = ({
  conversation,
  isLoading,
  selectedModel,
  activeProject,
  viewMode,
  onChangeViewMode,
  onApplyFiles,
  onSwitchToFallback,
}) => {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex h-12 shrink-0 items-center justify-between gap-3 border-b border-[#2A2A2A] px-4 pl-14 sm:px-8 lg:pl-8">
        <div className="flex min-w-0 items-center gap-2 text-[13px]">
          <h1 className="truncate font-medium text-[#F5F5F5]">
            {conversation.title}
          </h1>
          <span className="text-[#505050]" aria-hidden="true">
            /
          </span>
          <span className="shrink-0 text-[#8A8A8A]">
            {activeProject?.name || conversation.projectLabel}
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-3">
          <div className="hidden items-center gap-2 text-[12px] text-[#707070] md:flex">
            <span>{conversation.workspace}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono text-[11.5px]">{conversation.repository}</span>
          </div>

          <PWAInstallButton />

          <div
            className="flex items-center rounded-lg border border-[#323232] bg-[#161616] p-0.5"
            role="group"
            aria-label="Workspace view mode"
          >
            <button
              type="button"
              onClick={() => onChangeViewMode('chat')}
              className={`flex items-center gap-1 whitespace-nowrap rounded-md px-2 py-1 text-[11.5px] font-medium transition-colors ${
                viewMode === 'chat'
                  ? 'bg-[#2C2C2C] text-[#F5F5F5]'
                  : 'text-[#8A8A8A] hover:text-[#F5F5F5]'
              }`}
              title="Chat view"
            >
              <MessageSquare className="h-3 w-3" />
              <span className="hidden sm:inline">Chat</span>
            </button>
            <button
              type="button"
              onClick={() => onChangeViewMode('split')}
              className={`flex items-center gap-1 whitespace-nowrap rounded-md px-2 py-1 text-[11.5px] font-medium transition-colors ${
                viewMode === 'split'
                  ? 'bg-[#2C2C2C] text-[#F5F5F5]'
                  : 'text-[#8A8A8A] hover:text-[#F5F5F5]'
              }`}
              title="Split IDE + Chat"
            >
              <Columns2 className="h-3 w-3" />
              <span className="hidden sm:inline">Split IDE</span>
            </button>
            <button
              type="button"
              onClick={() => onChangeViewMode('ide')}
              className={`flex items-center gap-1 whitespace-nowrap rounded-md px-2 py-1 text-[11.5px] font-medium transition-colors ${
                viewMode === 'ide'
                  ? 'bg-[#2C2C2C] text-[#F5F5F5]'
                  : 'text-[#8A8A8A] hover:text-[#F5F5F5]'
              }`}
              title="Full IDE & Terminal"
            >
              <Code2 className="h-3 w-3" />
              <span className="hidden sm:inline">IDE</span>
            </button>
          </div>
        </div>
      </div>

      <MessageList
        messages={conversation.messages}
        isLoading={isLoading}
        selectedModel={selectedModel}
        activeProjectName={activeProject?.name}
        onApplyFiles={onApplyFiles}
        onSwitchToFallback={onSwitchToFallback}
      />
    </div>
  );
};
