import React from 'react';
import { Trash2 } from 'lucide-react';
import { Conversation } from '../types/chat';

interface ConversationItemProps {
  conversation: Conversation;
  isActive: boolean;
  onSelect: (id: string) => void;
  onDelete?: (id: string) => void;
}

export const ConversationItem: React.FC<ConversationItemProps> = ({
  conversation,
  isActive,
  onSelect,
  onDelete,
}) => {
  return (
    <div
      className={`group flex w-full items-center justify-between gap-1 rounded-lg pr-1 transition-colors duration-150 ${
        isActive
          ? 'bg-[#2C2C2C] text-[#F5F5F5]'
          : 'text-[#E0E0E0] hover:bg-[#272727] hover:text-[#F5F5F5]'
      }`}
    >
      <button
        type="button"
        onClick={() => onSelect(conversation.id)}
        className="flex min-w-0 flex-1 items-center justify-between gap-2 px-2.5 py-[7px] text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]"
      >
        <div className="flex min-w-0 flex-1 items-baseline gap-1.5">
          <span className="truncate text-[13.5px] font-normal leading-5">
            {conversation.title}
          </span>
          {conversation.projectLabel && (
            <span className="shrink-0 truncate text-[12.5px] font-normal text-[#707070] group-hover:text-[#8A8A8A]">
              {conversation.projectLabel}
            </span>
          )}
        </div>

        {conversation.unread && (
          <span
            className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#3B82F6]"
            aria-label="Unread conversation"
            title="Unread"
          />
        )}
      </button>

      {onDelete && (
        <button
          type="button"
          onClick={() => onDelete(conversation.id)}
          className="flex h-6 w-6 shrink-0 items-center justify-center rounded text-[#707070] opacity-0 transition-opacity hover:bg-[#333333] hover:text-red-400 group-hover:opacity-100 focus:opacity-100"
          title="Delete conversation"
          aria-label={`Delete ${conversation.title}`}
        >
          <Trash2 className="h-3 w-3" />
        </button>
      )}
    </div>
  );
};
