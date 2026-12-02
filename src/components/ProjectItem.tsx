import React, { useState } from 'react';
import {
  Check,
  ChevronRight,
  Code2,
  Folder,
  FolderOpen,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { Conversation, Project } from '../types/chat';

interface ProjectItemProps {
  project: Project;
  isActiveProject: boolean;
  conversations: Conversation[];
  activeConversationId: string | null;
  onToggleExpand: (projectId: string) => void;
  onSelectConversation: (conversationId: string) => void;
  onNewChatInProject: (project: Project) => void;
  onOpenProjectIDE: (project: Project) => void;
  onDeleteProject: (projectId: string) => void;
}

export const ProjectItem: React.FC<ProjectItemProps> = ({
  project,
  isActiveProject,
  conversations,
  activeConversationId,
  onToggleExpand,
  onSelectConversation,
  onNewChatInProject,
  onOpenProjectIDE,
  onDeleteProject,
}) => {
  const [confirmDelete, setConfirmDelete] = useState(false);

  return (
    <div>
      <div
        className={`group flex items-center justify-between rounded-lg pr-1 transition-colors duration-150 ${
          isActiveProject ? 'bg-[#282828]' : 'hover:bg-[#272727]'
        }`}
      >
        <button
          type="button"
          onClick={() => onOpenProjectIDE(project)}
          className="flex min-w-0 flex-1 items-center gap-2.5 px-2.5 py-[7px] text-left text-[13.5px] text-[#E0E0E0] transition-colors hover:text-[#F5F5F5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]"
          title={`Open ${project.name} in IDE`}
        >
          {project.expanded ? (
            <FolderOpen className="h-4 w-4 shrink-0 text-[#3B82F6]" />
          ) : (
            <Folder
              className={`h-4 w-4 shrink-0 ${
                isActiveProject ? 'text-[#3B82F6]' : 'text-[#A0A0A0]'
              }`}
            />
          )}
          <span className="truncate">{project.name}</span>
          {typeof project.fileCount === 'number' && (
            <span className="shrink-0 font-mono text-[11px] tabular-nums text-[#707070]">
              {project.fileCount}
            </span>
          )}
        </button>

        {confirmDelete ? (
          <div className="flex items-center gap-0.5 pr-0.5">
            <button
              type="button"
              onClick={() => {
                onDeleteProject(project.id);
                setConfirmDelete(false);
              }}
              className="flex h-6 w-6 items-center justify-center rounded bg-red-500/20 text-red-400 hover:bg-red-500/30"
              title="Confirm delete project"
              aria-label={`Confirm delete ${project.name}`}
            >
              <Check className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setConfirmDelete(false)}
              className="flex h-6 w-6 items-center justify-center rounded text-[#8A8A8A] hover:bg-[#333333] hover:text-[#F5F5F5]"
              title="Cancel delete"
              aria-label="Cancel delete"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-0.5">
            <button
              type="button"
              onClick={() => onOpenProjectIDE(project)}
              className="flex h-6 w-6 items-center justify-center rounded text-[#707070] opacity-0 transition-opacity hover:bg-[#333333] hover:text-[#3B82F6] group-hover:opacity-100 focus:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]"
              title={`Open ${project.name} IDE`}
              aria-label={`Open ${project.name} IDE`}
            >
              <Code2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onNewChatInProject(project)}
              className="flex h-6 w-6 items-center justify-center rounded text-[#707070] opacity-0 transition-opacity hover:bg-[#333333] hover:text-[#F5F5F5] group-hover:opacity-100 focus:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]"
              title={`New chat in ${project.name}`}
              aria-label={`New chat in ${project.name}`}
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="flex h-6 w-6 items-center justify-center rounded text-[#707070] opacity-0 transition-opacity hover:bg-[#333333] hover:text-red-400 group-hover:opacity-100 focus:opacity-100"
              title={`Delete ${project.name}`}
              aria-label={`Delete ${project.name}`}
            >
              <Trash2 className="h-3 w-3" />
            </button>
            <button
              type="button"
              onClick={() => onToggleExpand(project.id)}
              className="flex h-6 w-6 items-center justify-center rounded text-[#707070] transition-colors hover:text-[#F5F5F5]"
              aria-label={project.expanded ? `Collapse ${project.name}` : `Expand ${project.name}`}
            >
              <ChevronRight
                className={`h-3.5 w-3.5 transition-transform duration-150 ${
                  project.expanded ? 'rotate-90 text-[#A0A0A0]' : ''
                }`}
              />
            </button>
          </div>
        )}
      </div>

      {project.expanded && (
        <div className="ml-5 mt-0.5 space-y-0.5 border-l border-[#353535] pl-2.5">
          {conversations.length === 0 ? (
            <button
              type="button"
              onClick={() => onNewChatInProject(project)}
              className="w-full rounded-md px-2 py-1.5 text-left text-[12.5px] text-[#707070] transition-colors hover:bg-[#272727] hover:text-[#A0A0A0]"
            >
              + Start a thread in {project.name}
            </button>
          ) : (
            conversations.map((conv) => (
              <button
                key={conv.id}
                type="button"
                onClick={() => onSelectConversation(conv.id)}
                className={`flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-[12.5px] transition-colors ${
                  conv.id === activeConversationId
                    ? 'bg-[#2C2C2C] text-[#F5F5F5]'
                    : 'text-[#A0A0A0] hover:bg-[#272727] hover:text-[#F5F5F5]'
                }`}
              >
                <span className="truncate">{conv.title}</span>
                {conv.unread && (
                  <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#3B82F6]" />
                )}
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
};
