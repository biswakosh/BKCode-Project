import React from 'react';
import { Globe, Layers, Terminal } from 'lucide-react';
import { SuggestedPromptItem } from '../types/chat';

interface SuggestedPromptsProps {
  prompts: SuggestedPromptItem[];
  onSelectPrompt: (promptText: string) => void;
}

export const SuggestedPrompts: React.FC<SuggestedPromptsProps> = ({
  prompts,
  onSelectPrompt,
}) => {
  const renderIcon = (icon: SuggestedPromptItem['icon']) => {
    switch (icon) {
      case 'globe':
        return <Globe className="h-4 w-4 text-[#3B82F6]" />;
      case 'terminal':
        return <Terminal className="h-4 w-4 text-[#22C55E]" />;
      case 'layers':
        return <Layers className="h-4 w-4 text-[#F5F5F5]" />;
    }
  };

  return (
    <div className="mx-auto w-full max-w-[720px] pb-3">
      <div className="space-y-1">
        {prompts.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => onSelectPrompt(item.prompt)}
            className="group flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left transition-colors duration-150 hover:bg-[#252525] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]"
          >
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[#353535] bg-[#252525] transition-colors group-hover:border-[#444444] group-hover:bg-[#2C2C2C]">
              {renderIcon(item.icon)}
            </span>
            <span className="text-[13.5px] font-normal text-[#B8B8B8] transition-colors group-hover:text-[#F5F5F5]">
              {item.title}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
};
