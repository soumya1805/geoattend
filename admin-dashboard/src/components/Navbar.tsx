import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { NotificationItem } from '../types';
import {
  ShieldCheck,
  LogOut,
  User as UserIcon,
  RefreshCw,
  Sun,
  Moon,
  Bell,
  CheckCheck,
} from 'lucide-react';

interface Props {
  onRefreshAll?: () => void;
  isRefreshing?: boolean;
  notifications?: NotificationItem[];
  onMarkRead?: (id: number) => void;
  onMarkAllRead?: () => void;
  wsConnected?: boolean;
}

export const Navbar: React.FC<Props> = ({
  onRefreshAll,
  isRefreshing,
  notifications = [],
  onMarkRead,
  onMarkAllRead,
  wsConnected = false,
}) => {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [notifOpen, setNotifOpen] = useState(false);

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  return (
    <header className="h-16 border-b border-[var(--border)] bg-[var(--card)]/95 backdrop-blur-md px-6 flex items-center justify-between sticky top-0 z-30 transition-colors">
      {/* Brand */}
      <div className="flex items-center gap-3">
        <div
          style={{ backgroundColor: 'var(--active-bg)', color: 'var(--active-text)' }}
          className="w-9 h-9 rounded-xl flex items-center justify-center font-bold"
        >
          <ShieldCheck className="w-5 h-5" />
        </div>
        <div>
          <span className="text-base font-extrabold text-[var(--text)] tracking-tight">GeoAttend</span>
          <span
            style={{ backgroundColor: 'var(--active-bg)', color: 'var(--active-text)' }}
            className="ml-2 text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider"
          >
            Admin
          </span>
        </div>
        <span
          className={`hidden md:inline-flex items-center gap-1.5 ml-3 text-[10px] font-semibold px-2 py-0.5 rounded-full border ${
            wsConnected
              ? 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20'
              : 'bg-slate-800/60 text-slate-400 border-slate-700'
          }`}
          title={wsConnected ? 'Real-time WebSocket stream active' : 'Polling fallback active'}
        >
          <span className={`w-1.5 h-1.5 rounded-full ${wsConnected ? 'bg-emerald-500 animate-pulse' : 'bg-slate-400'}`} />
          <span>{wsConnected ? 'Live' : 'Sync'}</span>
        </span>
      </div>

      {/* User Actions */}
      <div className="flex items-center gap-3 relative">
        {onRefreshAll && (
          <button
            onClick={onRefreshAll}
            disabled={isRefreshing}
            className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800/60 border border-transparent hover:border-slate-700/60 transition disabled:opacity-50"
            title="Refresh dashboard data"
          >
            <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin text-sky-400' : ''}`} />
          </button>
        )}

        {/* Notification Center */}
        <div className="relative">
          <button
            onClick={() => setNotifOpen(!notifOpen)}
            className="relative p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800/60 border border-slate-800 transition"
            title="Notification Center"
          >
            <Bell className="w-4 h-4" />
            {unreadCount > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center">
                {unreadCount > 9 ? '9+' : unreadCount}
              </span>
            )}
          </button>

          {notifOpen && (
            <div className="absolute right-0 mt-2 w-80 bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl z-50 overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between">
                <span className="text-xs font-bold text-white">Notifications ({unreadCount} unread)</span>
                {unreadCount > 0 && onMarkAllRead && (
                  <button
                    onClick={onMarkAllRead}
                    className="text-[11px] font-semibold text-sky-400 hover:text-sky-300 flex items-center gap-1"
                  >
                    <CheckCheck className="w-3.5 h-3.5" />
                    <span>Mark all read</span>
                  </button>
                )}
              </div>
              <div className="max-h-80 overflow-y-auto divide-y divide-slate-800">
                {notifications.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-400">
                    No notifications yet.
                  </div>
                ) : (
                  notifications.slice(0, 15).map((n) => (
                    <div
                      key={n.id}
                      onClick={() => {
                        if (!n.is_read && onMarkRead) onMarkRead(n.id);
                      }}
                      className={`p-3 cursor-pointer hover:bg-slate-800/50 transition ${
                        !n.is_read ? 'bg-sky-500/5' : 'opacity-75'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-sky-400">
                          {n.category}
                        </span>
                        <span className="text-[10px] text-slate-500">
                          {new Date(n.created_at).toLocaleTimeString()}
                        </span>
                      </div>
                      <p className="text-xs font-semibold text-white mt-0.5">{n.title}</p>
                      <p className="text-[11px] text-slate-400 mt-0.5">{n.message}</p>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        {/* Theme Switch Button */}
        <button
          onClick={toggleTheme}
          className="flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-medium text-slate-300 hover:text-white bg-slate-950/60 hover:bg-slate-800/60 border border-slate-800 hover:border-slate-700 transition"
          title={`Switch to ${theme === 'light' ? 'Dark' : 'Light'} Mode`}
        >
          {theme === 'light' ? (
            <>
              <Sun className="w-3.5 h-3.5 text-amber-500" />
              <span className="text-[11px] font-semibold text-slate-600">Light</span>
            </>
          ) : (
            <>
              <Moon className="w-3.5 h-3.5 text-sky-400" />
              <span className="text-[11px] font-semibold text-slate-300">Dark</span>
            </>
          )}
        </button>

        {/* User Badge */}
        <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-950/60 border border-slate-800 text-xs">
          <UserIcon className="w-3.5 h-3.5 text-slate-400" />
          <span className="font-semibold text-slate-200">{user?.name || 'Administrator'}</span>
          <span className="text-[10px] text-emerald-400 bg-emerald-500/10 px-1.5 py-0.5 rounded font-mono font-bold">
            {user?.role}
          </span>
        </div>

        {/* Logout */}
        <button
          onClick={logout}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-rose-400 hover:text-rose-300 hover:bg-rose-500/10 border border-transparent hover:border-rose-500/20 transition"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Sign Out</span>
        </button>
      </div>
    </header>
  );
};
