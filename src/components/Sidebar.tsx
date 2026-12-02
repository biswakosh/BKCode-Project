import React from 'react';
import {
  Clock,
  Cpu,
  FileCode2,
  FolderGit2,
  FolderPlus,
  Orbit,
  PlusSquare,
} from 'lucide-react';
import { Conversation, Project, RailTab, WorkshopStatus } from '../types/chat';
import { BKCodeLogo } from './BKCodeLogo';
import { SidebarHeader } from './SidebarHeader';
import { NewChatButton } from './NewChatButton';
import { RecentConversations } from './RecentConversations';
import { ProjectsSection } from './ProjectsSection';

interface SidebarProps {
  isOpen: boolean;
  workshopStatus?: WorkshopStatus | null;
  activeRailTab: RailTab;
  onSelectRailTab: (tab: RailTab) => void;
  conversations: Conversation[];
  projects: Project[];
  activeProjectId: string | null;
  activeConversationId: string | null;
  isSearchOpen: boolean;
  searchQuery: string;
  showAllRecents: boolean;
  onToggleSearch: () => void;
  onSearchChange: (value: string) => void;
  onToggleSidebar: () => void;
  onNewChat: () => void;
  onSelectConversation: (id: string) => void;
  onDeleteConversation: (id: string) => void;
  onToggleShowAllRecents: () => void;
  onToggleProject: (projectId: string) => void;
  onNewChatInProject: (project: Project) => void;
  onOpenProjectIDE: (project: Project) => void;
  onDeleteProject: (projectId: string) => void;
  onOpenNewProjectModal: () => void;
  onMarkAllRead: () => void;
  onQuickPrompt: (prompt: string) => void;
  onOpenWorkstation: () => void;
}

const RAIL_ITEMS: Array<{ id: RailTab; label: string; icon: React.FC<{ className?: string }> }> = [
  { id: 'automations', label: 'Build presets', icon: Orbit },
  { id: 'history', label: 'Unread & recent', icon: Clock },
  { id: 'templates', label: 'Code templates', icon: FileCode2 },
  { id: 'packages', label: 'Repositories', icon: FolderGit2 },
];

export const Sidebar: React.FC<SidebarProps> = ({
  isOpen,
  workshopStatus,
  activeRailTab,
  onSelectRailTab,
  conversations,
  projects,
  activeProjectId,
  activeConversationId,
  isSearchOpen,
  searchQuery,
  showAllRecents,
  onToggleSearch,
  onSearchChange,
  onToggleSidebar,
  onNewChat,
  onSelectConversation,
  onDeleteConversation,
  onToggleShowAllRecents,
  onToggleProject,
  onNewChatInProject,
  onOpenProjectIDE,
  onDeleteProject,
  onOpenNewProjectModal,
  onMarkAllRead,
  onQuickPrompt,
  onOpenWorkstation,
}) => {
  return (
    <>
      {/* Mobile / Tablet backdrop */}
      {isOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/60 backdrop-blur-[1px] lg:hidden"
          onClick={onToggleSidebar}
          aria-hidden="true"
        />
      )}

      <aside
        aria-label="Primary navigation"
        className={`fixed inset-y-0 left-0 z-40 flex h-full w-[320px] sm:w-[360px] shrink-0 border-r border-[#353535] bg-[#202020] transition-transform duration-200 ease-out lg:static lg:z-auto ${
          isOpen
            ? 'translate-x-0 lg:w-[360px]'
            : '-translate-x-full lg:hidden'
        }`}
      >
        {/* Far-left icon rail (desktop) */}
        <div className="hidden w-[50px] shrink-0 flex-col items-center justify-between border-r border-[#2B2B2B] bg-[#1A1A1A] py-3 sm:flex">
          <div className="flex flex-col items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onSelectRailTab('chats');
                onNewChat();
              }}
              className={`flex h-9 w-9 items-center justify-center rounded-lg transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6] ${
                activeRailTab === 'chats'
                  ? 'bg-[#2A2A2A] text-[#F5F5F5]'
                  : 'text-[#A0A0A0] hover:bg-[#252525] hover:text-[#F5F5F5]'
              }`}
              title="BKCode Workspace"
              aria-label="BKCode Workspace"
            >
              <BKCodeLogo size={22} />
            </button>

            <div className="my-0.5 h-px w-5 bg-[#2E2E2E]" />

            {RAIL_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeRailTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectRailTab(active ? 'chats' : item.id)}
                  className={`flex h-9 w-9 items-center justify-center rounded-lg transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6] ${
                    active
                      ? 'bg-[#2A2A2A] text-[#F5F5F5]'
                      : 'text-[#808080] hover:bg-[#252525] hover:text-[#E5E5E5]'
                  }`}
                  title={item.label}
                  aria-label={item.label}
                >
                  <Icon className="h-[17px] w-[17px]" />
                </button>
              );
            })}
          </div>

          <div className="flex flex-col items-center gap-1.5">
            <button
              type="button"
              onClick={onOpenWorkstation}
              className="flex h-9 w-9 items-center justify-center rounded-lg text-[#A0A0A0] transition-colors duration-150 hover:bg-[#252525] hover:text-[#3B82F6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]"
              title="Open-Source Model Workstation"
              aria-label="Open-Source Model Workstation"
            >
              <Cpu className="h-[17px] w-[17px]" />
            </button>

            <button
              type="button"
              onClick={onOpenNewProjectModal}
              className="flex h-9 w-9 items-center justify-center rounded-lg text-[#808080] transition-colors duration-150 hover:bg-[#252525] hover:text-[#E5E5E5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]"
              title="New real software project"
              aria-label="New real software project"
            >
              <FolderPlus className="h-[17px] w-[17px]" />
            </button>
          </div>
        </div>

        {/* Main Sidebar Navigation Column */}
        <div className="flex min-w-0 flex-1 flex-col bg-[#202020]">
          <SidebarHeader
            appName="BKCode"
            workshopStatus={workshopStatus}
            isSearchOpen={isSearchOpen}
            searchQuery={searchQuery}
            onToggleSearch={onToggleSearch}
            onSearchChange={onSearchChange}
            onToggleSidebar={onToggleSidebar}
            onMarkAllRead={onMarkAllRead}
            onCreateProjectPrompt={onOpenNewProjectModal}
            onNewChat={onNewChat}
          />

          <NewChatButton
            isActive={activeConversationId === null}
            onClick={onNewChat}
          />

          {/* Contextual rail helper banner when user clicks a utility rail icon */}
          {activeRailTab !== 'chats' && (
            <div className="animate-bk-fade-up mx-3 mt-1 rounded-xl border border-[#353535] bg-[#1C1C1C] p-2.5">
              <div className="mb-1.5 flex items-center justify-between">
                <span className="text-[11.5px] font-medium text-[#A0A0A0]">
                  {activeRailTab === 'automations' && 'Quick build presets'}
                  {activeRailTab === 'history' && 'Unread threads'}
                  {activeRailTab === 'templates' && 'Starter architectures'}
                  {activeRailTab === 'packages' && 'Real project repos'}
                </span>
                <button
                  type="button"
                  onClick={() => onSelectRailTab('chats')}
                  className="text-[11px] text-[#707070] hover:text-[#F5F5F5]"
                >
                  Close
                </button>
              </div>

              {activeRailTab === 'automations' && (
                <div className="space-y-1">
                  {[
                    'Generate REST API with Zod validation',
                    'Write unit tests with Vitest',
                  ].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => {
                        onQuickPrompt(preset);
                        onSelectRailTab('chats');
                      }}
                      className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[12px] text-[#E0E0E0] hover:bg-[#282828]"
                    >
                      <PlusSquare className="h-3.5 w-3.5 shrink-0 text-[#3B82F6]" />
                      <span className="truncate">{preset}</span>
                    </button>
                  ))}
                </div>
              )}

              {activeRailTab === 'history' && (
                <div className="space-y-1">
                  {conversations.filter((c) => c.unread).length === 0 ? (
                    <p className="px-1 py-1 text-[12px] text-[#707070]">All conversations read.</p>
                  ) : (
                    conversations
                      .filter((c) => c.unread)
                      .map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => {
                            onSelectConversation(c.id);
                            onSelectRailTab('chats');
                          }}
                          className="flex w-full items-center justify-between rounded-md px-2 py-1.5 text-left text-[12px] text-[#E0E0E0] hover:bg-[#282828]"
                        >
                          <span className="truncate">{c.title}</span>
                          <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#3B82F6]" />
                        </button>
                      ))
                  )}
                </div>
              )}

              {activeRailTab === 'templates' && (
                <div className="space-y-1">
                  <button
                    type="button"
                    onClick={() => {
                      onOpenNewProjectModal();
                      onSelectRailTab('chats');
                    }}
                    className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[12px] text-[#E0E0E0] hover:bg-[#282828]"
                  >
                    <FolderPlus className="h-3.5 w-3.5 shrink-0 text-[#3B82F6]" />
                    <span className="truncate">Create project from stack template</span>
                  </button>
                  {[
                    'Scaffold React + Tailwind dashboard',
                    'Create Express + TypeScript microservice',
                  ].map((tpl) => (
                    <button
                      key={tpl}
                      type="button"
                      onClick={() => {
                        onQuickPrompt(tpl);
                        onSelectRailTab('chats');
                      }}
                      className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[12px] text-[#E0E0E0] hover:bg-[#282828]"
                    >
                      <FileCode2 className="h-3.5 w-3.5 shrink-0 text-[#A0A0A0]" />
                      <span className="truncate">{tpl}</span>
                    </button>
                  ))}
                </div>
              )}

              {activeRailTab === 'packages' && (
                <div className="space-y-1 text-[12px] text-[#A0A0A0]">
                  {projects.length === 0 ? (
                    <p className="px-1 py-1 text-[12px] text-[#707070]">
                      No project repositories yet.
                    </p>
                  ) : (
                    projects.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          onOpenProjectIDE(p);
                          onSelectRailTab('chats');
                        }}
                        className="flex w-full items-center justify-between rounded-md px-2 py-1 text-left hover:bg-[#282828]"
                      >
                        <span className="truncate text-[#E0E0E0]">{p.name}</span>
                        <span className="font-mono text-[11px] text-[#707070]">
                          {p.repository}
                        </span>
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>
          )}

          {/* Scrollable Recents & Projects */}
          <div className="bk-scrollbar flex-1 overflow-y-auto">
            <RecentConversations
              conversations={conversations}
              activeConversationId={activeConversationId}
              showAll={showAllRecents}
              searchQuery={searchQuery}
              onSelectConversation={onSelectConversation}
              onDeleteConversation={onDeleteConversation}
              onToggleShowAll={onToggleShowAllRecents}
              onClearSearch={() => onSearchChange('')}
            />

            <ProjectsSection
              projects={projects}
              activeProjectId={activeProjectId}
              conversations={conversations}
              activeConversationId={activeConversationId}
              onOpenNewProjectModal={onOpenNewProjectModal}
              onToggleProject={onToggleProject}
              onSelectConversation={onSelectConversation}
              onNewChatInProject={onNewChatInProject}
              onOpenProjectIDE={onOpenProjectIDE}
              onDeleteProject={onDeleteProject}
            />
          </div>
        </div>
      </aside>
    </>
  );
};
