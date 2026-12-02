import React from 'react';
import { FolderPlus } from 'lucide-react';
import { Conversation, Project } from '../types/chat';
import { ProjectItem } from './ProjectItem';

interface ProjectsSectionProps {
  projects: Project[];
  activeProjectId: string | null;
  conversations: Conversation[];
  activeConversationId: string | null;
  onOpenNewProjectModal: () => void;
  onToggleProject: (projectId: string) => void;
  onSelectConversation: (conversationId: string) => void;
  onNewChatInProject: (project: Project) => void;
  onOpenProjectIDE: (project: Project) => void;
  onDeleteProject: (projectId: string) => void;
}

export const ProjectsSection: React.FC<ProjectsSectionProps> = ({
  projects,
  activeProjectId,
  conversations,
  activeConversationId,
  onOpenNewProjectModal,
  onToggleProject,
  onSelectConversation,
  onNewChatInProject,
  onOpenProjectIDE,
  onDeleteProject,
}) => {
  return (
    <section className="px-2.5 pb-4 pt-5" aria-label="Projects">
      <div className="mb-1.5 flex items-center justify-between px-2.5">
        <h2 className="text-[12px] font-medium text-[#707070]">Projects</h2>
        <button
          type="button"
          onClick={onOpenNewProjectModal}
          className="flex h-6 w-6 items-center justify-center rounded-md text-[#707070] transition-colors hover:bg-[#2A2A2A] hover:text-[#F5F5F5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]"
          title="Create real software project"
          aria-label="Create real software project"
        >
          <FolderPlus className="h-3.5 w-3.5" />
        </button>
      </div>

      {projects.length === 0 ? (
        <div className="px-2.5 py-2">
          <p className="text-[12.5px] text-[#707070]">
            No projects yet. Create one to write real files and run builds.
          </p>
          <button
            type="button"
            onClick={onOpenNewProjectModal}
            className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-[#3B3B3B] bg-[#1B1B1B] px-3 py-2 text-[12.5px] font-medium text-[#E5E5E5] transition-colors hover:border-[#3B82F6] hover:bg-[#242424]"
          >
            <FolderPlus className="h-3.5 w-3.5 text-[#3B82F6]" />
            <span>Create new project</span>
          </button>
        </div>
      ) : (
        <div className="space-y-0.5">
          {projects.map((project) => (
            <ProjectItem
              key={project.id}
              project={project}
              isActiveProject={project.id === activeProjectId}
              conversations={conversations.filter((c) => c.projectId === project.id)}
              activeConversationId={activeConversationId}
              onToggleExpand={onToggleProject}
              onSelectConversation={onSelectConversation}
              onNewChatInProject={onNewChatInProject}
              onOpenProjectIDE={onOpenProjectIDE}
              onDeleteProject={onDeleteProject}
            />
          ))}
        </div>
      )}
    </section>
  );
};
