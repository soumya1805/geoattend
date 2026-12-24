import React, { useState } from 'react';
import {
  LayoutDashboard,
  ClipboardCheck,
  MapPin,
  Users,
  Navigation,
  Briefcase,
  BarChart3,
  CalendarOff,
  FileSearch,
  ShieldCheck,
} from 'lucide-react';

export type TabKey =
  | 'overview'
  | 'livemap'
  | 'attendance'
  | 'fieldvisits'
  | 'analytics'
  | 'locations'
  | 'users'
  | 'leaves'
  | 'audit';

interface Props {
  activeTab: TabKey;
  onSelectTab: (tab: TabKey) => void;
  pendingCount?: number;
  pendingLeavesCount?: number;
}

export const Sidebar: React.FC<Props> = ({
  activeTab,
  onSelectTab,
  pendingCount = 0,
  pendingLeavesCount = 0,
}) => {
  const [query, setQuery] = useState('');

  const menuItems: Array<{
    key: TabKey;
    label: string;
    icon: React.FC<{ className?: string }>;
    badge?: number;
  }> = [
    { key: 'overview', label: 'Overview', icon: LayoutDashboard },
    { key: 'livemap', label: 'Live Map', icon: Navigation },
    {
      key: 'attendance',
      label: 'Attendance Review',
      icon: ClipboardCheck,
      badge: pendingCount > 0 ? pendingCount : undefined,
    },
    { key: 'fieldvisits', label: 'Field Visits', icon: Briefcase },
    { key: 'analytics', label: 'Analytics', icon: BarChart3 },
    { key: 'locations', label: 'Locations & Geofences', icon: MapPin },
    { key: 'users', label: 'Employees & Users', icon: Users },
    {
      key: 'leaves',
      label: 'Leave Management',
      icon: CalendarOff,
      badge: pendingLeavesCount > 0 ? pendingLeavesCount : undefined,
    },
    { key: 'audit', label: 'Audit Logs', icon: FileSearch },
  ];

  const filtered = menuItems.filter((m) =>
    m.label.toLowerCase().includes(query.trim().toLowerCase())
  );

  return (
    <aside className="w-64 bg-[#14123A] p-4 flex flex-col justify-between shrink-0 text-white">
      <div className="space-y-3">
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Filter menu..."
          className="w-full px-3 py-2 rounded-xl text-xs bg-white/10 border border-white/15 text-white placeholder:text-indigo-200/70 focus:outline-none focus:border-[#34D399]"
        />

        <div className="space-y-1">
          {filtered.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.key;
            return (
              <button
                key={item.key}
                onClick={() => onSelectTab(item.key)}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-semibold transition duration-150 ${
                  isActive
                    ? 'bg-gradient-to-r from-[#4F46E5] to-[#2563EB] text-white shadow-lg shadow-indigo-950/50'
                    : 'text-[#C7D2FE] hover:text-white hover:bg-white/10'
                }`}
              >
                <div className="flex items-center gap-3">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </div>
                {item.badge !== undefined && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-400/20 text-amber-300">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      <div className="p-3.5 rounded-2xl text-[11px] flex items-center gap-2.5 bg-emerald-500/15 text-emerald-300 border border-emerald-400/20">
        <ShieldCheck className="w-4 h-4 shrink-0" />
        <div>
          <p className="font-bold text-white">Geofencing Active</p>
          <p className="text-[10px] text-emerald-200/80">Live zones monitored</p>
        </div>
      </div>
    </aside>
  );
};
