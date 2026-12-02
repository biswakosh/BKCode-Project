import React, { useEffect, useRef, useState } from 'react';
import {
  Braces,
  Check,
  ChevronDown,
  FolderPlus,
  KeyRound,
  LayoutDashboard,
  Palette,
  PanelLeftClose,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { WorkshopStatus } from '../types/chat';
import { BKCodeLogo } from './BKCodeLogo';

interface SidebarHeaderProps {
  appName?: string;
  workshopStatus?: WorkshopStatus | null;
  isSearchOpen: boolean;
  searchQuery: string;
  onToggleSearch: () => void;
  onSearchChange: (value: string) => void;
  onToggleSidebar: () => void;
  onMarkAllRead: () => void;
  onCreateProjectPrompt: () => void;
  onNewChat: () => void;
}

export const SidebarHeader: React.FC<SidebarHeaderProps> = ({
  appName = 'BKCode',
  workshopStatus,
  isSearchOpen,
  searchQuery,
  onToggleSearch,
  onSearchChange,
  onToggleSidebar,
  onMarkAllRead,
  onCreateProjectPrompt,
  onNewChat,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const [copiedAction, setCopiedAction] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isSearchOpen) {
      searchInputRef.current?.focus();
    }
  }, [isSearchOpen]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleMarkRead = () => {
    onMarkAllRead();
    setCopiedAction(true);
    setTimeout(() => {
      setCopiedAction(false);
      setMenuOpen(false);
    }, 350);
  };

  return (
    <div className="shrink-0">
      <div className="flex h-12 items-center justify-between px-3.5 pt-1">
        {/* Brand dropdown */}
        <div className="relative" ref={menuRef}>
          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            className="flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-[15px] font-semibold tracking-tight text-[#F5F5F5] transition-colors duration-150 hover:bg-[#2A2A2A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]"
            aria-expanded={menuOpen}
            aria-haspopup="menu"
          >
            <span className="lg:hidden">
              <BKCodeLogo size={18} className="text-[#F5F5F5]" />
            </span>
            <span className="whitespace-nowrap">{appName}</span>
            <ChevronDown
              className={`h-3.5 w-3.5 text-[#A0A0A0] transition-transform duration-150 ${
                menuOpen ? 'rotate-180' : ''
              }`}
            />
          </button>

          {menuOpen && (
            <div
              role="menu"
              className="animate-bk-fade-up absolute left-0 top-full z-40 mt-1.5 w-60 rounded-xl border border-[#353535] bg-[#262626] p-1.5 shadow-xl"
            >
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  onNewChat();
                  setMenuOpen(false);
                }}
                className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] text-[#F5F5F5] transition-colors hover:bg-[#323232]"
              >
                <Sparkles className="h-3.5 w-3.5 text-[#A0A0A0]" />
                <span>Start fresh session</span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  onCreateProjectPrompt();
                  setMenuOpen(false);
                }}
                className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] text-[#F5F5F5] transition-colors hover:bg-[#323232]"
              >
                <FolderPlus className="h-3.5 w-3.5 text-[#A0A0A0]" />
                <span>New project folder</span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={handleMarkRead}
                className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-[13px] text-[#A0A0A0] transition-colors hover:bg-[#323232] hover:text-[#F5F5F5]"
              >
                <span>Mark all as read</span>
                {copiedAction && <Check className="h-3.5 w-3.5 text-[#22C55E]" />}
              </button>

              <div className="my-1.5 h-px bg-[#353535]" />

              <div className="flex items-center justify-between px-2.5 py-1">
                <span className="text-[10.5px] font-semibold uppercase tracking-wider text-[#7A7A7A]">
                  Workshop CMS
                </span>
                <span className="rounded-md border border-[#3A3A3A] bg-[#1E1E1E] px-1.5 py-0.5 text-[10.5px] font-medium text-[#93C5FD]">
                  Theme: {workshopStatus?.activeThemeName || 'BKCode'}
                </span>
              </div>

              <a
                href={workshopStatus?.adminUrl || '/ws-admin/'}
                role="menuitem"
                onClick={() => setMenuOpen(false)}
                className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] text-[#F5F5F5] transition-colors hover:bg-[#323232]"
              >
                <LayoutDashboard className="h-3.5 w-3.5 text-[#3B82F6]" />
                <span>Workshop Dashboard</span>
              </a>
              <a
                href={workshopStatus?.bkcodeThemeAdminUrl || '/ws-admin/bkcode-theme'}
                role="menuitem"
                onClick={() => setMenuOpen(false)}
                className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] text-[#F5F5F5] transition-colors hover:bg-[#323232]"
              >
                <Palette className="h-3.5 w-3.5 text-[#3B82F6]" />
                <span>BKCode Theme Functions</span>
              </a>
              <a
                href={workshopStatus?.bkcodeProjectsAdminUrl || '/ws-admin/bkcode-projects'}
                role="menuitem"
                onClick={() => setMenuOpen(false)}
                className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] text-[#F5F5F5] transition-colors hover:bg-[#323232]"
              >
                <FolderPlus className="h-3.5 w-3.5 text-[#22C55E]" />
                <span>BKCode Projects Admin</span>
              </a>
              <a
                href="/ws-login"
                role="menuitem"
                onClick={() => setMenuOpen(false)}
                className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] text-[#F5F5F5] transition-colors hover:bg-[#323232]"
              >
                <KeyRound className="h-3.5 w-3.5 text-[#A0A0A0]" />
                <span>Admin Login &amp; Password</span>
              </a>
              <a
                href={workshopStatus?.themesUrl || '/ws-admin/themes'}
                role="menuitem"
                onClick={() => setMenuOpen(false)}
                className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] text-[#F5F5F5] transition-colors hover:bg-[#323232]"
              >
                <Palette className="h-3.5 w-3.5 text-[#A0A0A0]" />
                <span>Themes Manager</span>
              </a>
              <a
                href={workshopStatus?.restBase || '/ws-json/ws/v2'}
                role="menuitem"
                onClick={() => setMenuOpen(false)}
                className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] text-[#A0A0A0] transition-colors hover:bg-[#323232] hover:text-[#F5F5F5]"
              >
                <Braces className="h-3.5 w-3.5 text-[#A0A0A0]" />
                <span>Workshop REST API</span>
              </a>
            </div>
          )}
        </div>

        {/* Right utility buttons */}
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onToggleSearch}
            className={`flex h-8 w-8 items-center justify-center rounded-lg transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6] ${
              isSearchOpen
                ? 'bg-[#2E2E2E] text-[#F5F5F5]'
                : 'text-[#A0A0A0] hover:bg-[#2A2A2A] hover:text-[#F5F5F5]'
            }`}
            aria-label="Search conversations"
            title="Search conversations"
          >
            <Search className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={onToggleSidebar}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-[#A0A0A0] transition-colors duration-150 hover:bg-[#2A2A2A] hover:text-[#F5F5F5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]"
            aria-label="Collapse sidebar"
            title="Collapse sidebar"
          >
            <PanelLeftClose className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Expandable Search Bar */}
      {isSearchOpen && (
        <div className="animate-bk-fade-up px-3.5 pb-2 pt-1">
          <div className="flex items-center gap-2 rounded-lg border border-[#353535] bg-[#1C1C1C] px-2.5 py-1.5 focus-within:border-[#3B82F6]">
            <Search className="h-3.5 w-3.5 shrink-0 text-[#707070]" />
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search chats or projects..."
              className="w-full bg-transparent text-[13px] text-[#F5F5F5] placeholder-[#707070] focus:outline-none"
              aria-label="Filter recent conversations"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                className="rounded p-0.5 text-[#707070] transition-colors hover:text-[#F5F5F5]"
                aria-label="Clear search"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
