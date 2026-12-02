import React from 'react';
import { Conversation } from '../types/chat';
import { ConversationItem } from './ConversationItem';

interface RecentConversationsProps {
  conversations: Conversation[];
  activeConversationId: string | null;
  showAll: boolean;
  searchQuery: string;
  onSelectConversation: (id: string) => void;
  onDeleteConversation?: (id: string) => void;
  onToggleShowAll: () => void;
  onClearSearch: () => void;
}

const DEFAULT_VISIBLE_COUNT = 8;

export const RecentConversations: React.FC<RecentConversationsProps> = ({
  conversations,
  activeConversationId,
  showAll,
  searchQuery,
  onSelectConversation,
  onDeleteConversation,
  onToggleShowAll,
  onClearSearch,
}) => {
  const isSearching = searchQuery.trim().length > 0;
  const visibleConversations =
    isSearching || showAll ? conversations : conversations.slice(0, DEFAULT_VISIBLE_COUNT);

  const hasMore = !isSearching && conversations.length > DEFAULT_VISIBLE_COUNT;

  return (
    <section className="px-2.5 pt-3" aria-label="Recent conversations">
      <div className="mb-1.5 flex items-center justify-between px-2.5">
        <h2 className="text-[12px] font-medium text-[#707070]">Recents</h2>
        {isSearching && (
          <span className="font-mono text-[11px] tabular-nums text-[#707070]">
            {conversations.length} found
          </span>
        )}
      </div>

      {visibleConversations.length === 0 ? (
        isSearching ? (
          <div className="px-2.5 py-3 text-[12.5px] text-[#707070]">
            <p>No conversations match &ldquo;{searchQuery}&rdquo;.</p>
            <button
              type="button"
              onClick={onClearSearch}
              className="mt-1.5 text-[12.5px] font-medium text-[#3B82F6] hover:underline"
            >
              Clear filter
            </button>
          </div>
        ) : (
          <div className="px-2.5 py-2.5 text-[12.5px] text-[#707070]">
            No conversations yet. Start a prompt or create a project.
          </div>
        )
      ) : (
        <div className="space-y-0.5">
          {visibleConversations.map((conversation) => (
            <ConversationItem
              key={conversation.id}
              conversation={conversation}
              isActive={conversation.id === activeConversationId}
              onSelect={onSelectConversation}
              onDelete={onDeleteConversation}
            />
          ))}
        </div>
      )}

      {hasMore && (
        <button
          type="button"
          onClick={onToggleShowAll}
          className="mt-1 w-full rounded-lg px-2.5 py-1.5 text-left text-[13px] font-normal text-[#A0A0A0] transition-colors duration-150 hover:bg-[#272727] hover:text-[#F5F5F5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]"
        >
          {showAll ? 'Show less' : 'Show more'}
        </button>
      )}
    </section>
  );
};
