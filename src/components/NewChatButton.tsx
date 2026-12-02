import React from 'react';
import { SquarePen } from 'lucide-react';

interface NewChatButtonProps {
  isActive: boolean;
  onClick: () => void;
}

export const NewChatButton: React.FC<NewChatButtonProps> = ({ isActive, onClick }) => {
  return (
    <div className="px-2.5 py-1">
      <button
        type="button"
        onClick={onClick}
        className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13.5px] font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6] ${
          isActive
            ? 'bg-[#2A2A2A] text-[#F5F5F5]'
            : 'text-[#E5E5E5] hover:bg-[#2A2A2A] hover:text-[#F5F5F5]'
        }`}
      >
        <SquarePen className="h-4 w-4 shrink-0 text-[#A0A0A0]" />
        <span className="whitespace-nowrap">New chat</span>
      </button>
    </div>
  );
};
