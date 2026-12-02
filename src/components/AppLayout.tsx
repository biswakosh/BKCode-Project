import React from 'react';

interface AppLayoutProps {
  sidebar: React.ReactNode;
  workspace: React.ReactNode;
}

export const AppLayout: React.FC<AppLayoutProps> = ({ sidebar, workspace }) => {
  return (
    <div className="flex h-screen w-screen overflow-hidden bg-[#1C1C1C] text-[#F5F5F5]">
      {sidebar}
      {workspace}
    </div>
  );
};
