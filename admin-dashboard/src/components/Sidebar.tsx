import React from 'react';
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
  const menuItems: Array<{
    key: TabKey;
    label: string;
    icon: React.FC<any>;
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

  return (
    <aside className="w-64 border-r border-slate-800 bg-slate-900/50 p-4 flex flex-col justify-between shrink-0">
      <div className="space-y-1">
        <p className="px-3 pb-2 text-[10px] font-bold text-slate-500 uppercase tracking-wider">
          Workforce Operations
        </p>
        {menuItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.key;
          return (
            <button
              key={item.key}
              onClick={() => onSelectTab(item.key)}
              className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-semibold transition ${
                isActive
                  ? 'bg-sky-500/10 text-sky-400 border border-sky-500/20'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
              }`}
            >
              <div className="flex items-center gap-3">
                <Icon className={`w-4 h-4 ${isActive ? 'text-sky-400' : 'text-slate-400'}`} />
                <span>{item.label}</span>
              </div>
              {item.badge !== undefined && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/20 text-amber-400 border border-amber-500/30">
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      <div className="p-3.5 rounded-xl bg-slate-950/60 border border-slate-800/80 text-[11px] text-slate-400">
        <p className="font-semibold text-slate-300 mb-1">GeoAttend v2.0.0</p>
        <p className="text-[10px] text-slate-500">
          Workforce & Location Intelligence
        </p>
      </div>
    </aside>
  );
};
