import React from 'react';
import { SuggestedPromptItem } from '../types/chat';
import { BKCodeLogo } from './BKCodeLogo';
import { SuggestedPrompts } from './SuggestedPrompts';

interface WelcomeScreenProps {
  suggestedPrompts: SuggestedPromptItem[];
  onSelectPrompt: (promptText: string) => void;
  compact?: boolean;
}

export const WelcomeScreen: React.FC<WelcomeScreenProps> = ({
  suggestedPrompts,
  onSelectPrompt,
  compact = false,
}) => {
  if (compact) {
    return (
      <div className="bk-scrollbar flex min-h-0 flex-1 flex-col justify-end overflow-y-auto px-4 pt-3 sm:px-8">
        <SuggestedPrompts
          prompts={suggestedPrompts}
          onSelectPrompt={onSelectPrompt}
        />
      </div>
    );
  }

  return (
    <div className="bk-scrollbar flex min-h-0 flex-1 flex-col justify-between overflow-y-auto px-4 pt-8 sm:px-8">
      {/* Centered Hero Welcome */}
      <div className="flex flex-1 flex-col items-center justify-center pb-8 text-center">
        <BKCodeLogo size={48} className="mb-4 text-[#F5F5F5]" />
        <h1 className="text-balance text-[26px] font-medium tracking-[-0.02em] text-[#F5F5F5] sm:text-[28px]">
          What should we build?
        </h1>
      </div>

      {/* Suggested Activities aligned directly above the floating composer */}
      <SuggestedPrompts
        prompts={suggestedPrompts}
        onSelectPrompt={onSelectPrompt}
      />
    </div>
  );
};
