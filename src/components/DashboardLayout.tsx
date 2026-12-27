import React from 'react';
import { LucideIcon } from 'lucide-react';

export interface SidebarNavItem {
  id: string;
  label: string;
  count?: number;
  icon: LucideIcon;
}

interface DashboardLayoutProps {
  roleLabel: string;
  title: string;
  subtitle: React.ReactNode;
  headerActions?: React.ReactNode;
  navItems: SidebarNavItem[];
  activeTab: string;
  onTabChange: (id: string) => void;
  sidebarFooter?: React.ReactNode;
  children: React.ReactNode;
}

export function DashboardLayout({
  roleLabel,
  title,
  subtitle,
  headerActions,
  navItems,
  activeTab,
  onTabChange,
  sidebarFooter,
  children,
}: DashboardLayoutProps) {
  return (
    <div className="bg-[#FAFAF9] min-h-[calc(100vh-64px)]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <aside className="lg:col-span-3 bg-white text-stone-900 rounded-xl border border-stone-200 p-4 sm:p-5 lg:sticky lg:top-22 space-y-5">
            <div className="space-y-1 pb-4 border-b border-stone-200">
              <div className="text-xs font-semibold text-[#0F766E]">{roleLabel}</div>
              <div className="font-display text-lg font-bold text-stone-900 leading-snug">{title}</div>
              <div className="text-xs text-stone-500">{subtitle}</div>
            </div>

            <nav aria-label={`${roleLabel} navigation`} className="flex lg:flex-col gap-1 overflow-x-auto pb-1 lg:pb-0">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onTabChange(item.id)}
                    className={`flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-lg text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? 'bg-[#ECFDF5] text-[#0F766E] font-semibold'
                        : 'text-stone-600 hover:bg-stone-100 hover:text-stone-900'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2.5">
                      <Icon className={`w-4 h-4 ${active ? 'text-[#0F766E]' : 'text-stone-400'}`} />
                      <span>{item.label}</span>
                    </span>
                    {item.count !== undefined && (
                      <span
                        className={`font-mono text-xs tabular-nums ${
                          active ? 'text-[#0F766E] font-semibold' : 'text-stone-400'
                        }`}
                      >
                        {item.count}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>

            {sidebarFooter && (
              <div className="hidden lg:block pt-4 border-t border-stone-200">
                {sidebarFooter}
              </div>
            )}
          </aside>

          <div className="lg:col-span-9 space-y-6">
            {headerActions && (
              <div className="flex flex-wrap items-center justify-between gap-3 bg-white rounded-xl border border-stone-200 px-5 py-3.5">
                <div className="text-sm text-stone-600">
                  Manage active journeys, requests, and account verification.
                </div>
                <div className="flex flex-wrap items-center gap-2.5">{headerActions}</div>
              </div>
            )}
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}
