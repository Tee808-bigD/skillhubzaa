import React, { useState } from 'react';
import { Notification, NotificationType } from '../types';
import {
  Bell,
  CheckCheck,
  Briefcase,
  BookOpen,
  ShoppingBag,
  Users,
  MessageSquare,
  CheckCircle2,
  FileCheck2,
  Star,
  Trash2,
} from 'lucide-react';

interface NotificationsViewProps {
  notifications: Notification[];
  onMarkAsRead?: (notificationId: string) => void;
  onMarkAllAsRead: () => void;
  onDeleteNotification?: (notificationId: string) => void;
  onNavigateView: (view: any) => void;
  isAuthenticated?: boolean;
  onOpenLogin?: () => void;
}

const renderNotificationIcon = (type: NotificationType) => {
  switch (type) {
    case 'message':
      return <MessageSquare className="w-4 h-4 text-sky-400" />;
    case 'job_application':
      return <FileCheck2 className="w-4 h-4 text-amber-400" />;
    case 'job_completed':
      return <CheckCircle2 className="w-4 h-4 text-emerald-400" />;
    case 'learnership':
      return <Briefcase className="w-4 h-4 text-emerald-400" />;
    case 'course':
      return <BookOpen className="w-4 h-4 text-indigo-400" />;
    case 'service_booking':
      return <ShoppingBag className="w-4 h-4 text-teal-400" />;
    case 'mentor':
      return <Users className="w-4 h-4 text-purple-400" />;
    case 'review':
      return <Star className="w-4 h-4 text-yellow-400" />;
    default:
      return <Bell className="w-4 h-4 text-emerald-400" />;
  }
};

export const NotificationsView: React.FC<NotificationsViewProps> = ({
  notifications,
  onMarkAsRead,
  onMarkAllAsRead,
  onDeleteNotification,
  onNavigateView,
  isAuthenticated = true,
  onOpenLogin,
}) => {
  const [filter, setFilter] = useState<'all' | 'unread'>('all');

  const unreadCount = notifications.filter((n) => !n.read).length;
  const visibleNotifications =
    filter === 'unread' ? notifications.filter((n) => !n.read) : notifications;

  return (
    <div className="max-w-3xl mx-auto bg-[#181818] rounded-3xl border border-neutral-800 shadow-2xl p-5 sm:p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-800 pb-4">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-xl bg-emerald-500/15 text-emerald-400">
            <Bell className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-extrabold text-base text-white">Notifications & Alerts</h2>
            <p className="text-xs text-neutral-400">
              {unreadCount > 0
                ? `${unreadCount} unread ${unreadCount === 1 ? 'alert' : 'alerts'}`
                : 'All caught up'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex bg-neutral-900 rounded-xl p-1 border border-neutral-800">
            <button
              type="button"
              onClick={() => setFilter('all')}
              className={`px-3 py-1 rounded-lg text-xs font-bold transition-colors ${
                filter === 'all'
                  ? 'bg-neutral-800 text-white'
                  : 'text-neutral-400 hover:text-white'
              }`}
            >
              All ({notifications.length})
            </button>
            <button
              type="button"
              onClick={() => setFilter('unread')}
              className={`px-3 py-1 rounded-lg text-xs font-bold transition-colors ${
                filter === 'unread'
                  ? 'bg-neutral-800 text-emerald-400'
                  : 'text-neutral-400 hover:text-white'
              }`}
            >
              Unread ({unreadCount})
            </button>
          </div>

          {unreadCount > 0 && (
            <button
              type="button"
              onClick={onMarkAllAsRead}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-400 text-xs font-bold transition-colors"
            >
              <CheckCheck className="w-3.5 h-3.5" />
              <span>Mark all read</span>
            </button>
          )}
        </div>
      </div>

      {!isAuthenticated ? (
        <div className="py-12 text-center space-y-3">
          <Bell className="w-10 h-10 text-neutral-600 mx-auto" />
          <p className="text-sm font-bold text-neutral-200">
            Sign in to receive real-time alerts
          </p>
          <p className="text-xs text-neutral-400 max-w-sm mx-auto">
            Get instant updates when clients send you messages, apply to your jobs, or release escrow milestones.
          </p>
          {onOpenLogin && (
            <button
              type="button"
              onClick={onOpenLogin}
              className="mt-2 px-5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black transition-colors"
            >
              Sign In
            </button>
          )}
        </div>
      ) : visibleNotifications.length === 0 ? (
        <div className="py-12 text-center space-y-2">
          <Bell className="w-10 h-10 text-neutral-600 mx-auto" />
          <p className="text-sm font-bold text-neutral-200">
            {filter === 'unread' ? 'No unread notifications' : 'No notifications yet'}
          </p>
          <p className="text-xs text-neutral-500">
            New messages, job applications, and learnership updates will appear here in real time.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {visibleNotifications.map((n) => (
            <div
              key={n.id}
              onClick={() => {
                if (!n.read && onMarkAsRead) {
                  onMarkAsRead(n.id);
                }
                if (n.actionUrl) {
                  onNavigateView(n.actionUrl);
                }
              }}
              className={`group p-4 rounded-2xl border transition-all cursor-pointer flex items-start gap-3.5 ${
                n.read
                  ? 'bg-[#141414] border-neutral-800/80 hover:border-neutral-700'
                  : 'bg-emerald-500/10 border-emerald-500/35 hover:border-emerald-400/60'
              }`}
            >
              <div className="mt-0.5 p-2.5 rounded-xl bg-neutral-900 border border-neutral-800 shrink-0">
                {renderNotificationIcon(n.type)}
              </div>

              <div className="flex-1 min-w-0 text-xs space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    {!n.read && (
                      <span
                        className="w-2 h-2 rounded-full bg-emerald-400 shrink-0"
                        aria-label="Unread notification"
                      />
                    )}
                    <h4 className="font-extrabold text-white truncate">{n.title}</h4>
                  </div>
                  <span className="text-[11px] text-neutral-500 shrink-0">{n.timestamp}</span>
                </div>
                <p className="text-neutral-300 font-medium leading-relaxed">{n.message}</p>
              </div>

              {onDeleteNotification && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onDeleteNotification(n.id);
                  }}
                  className="p-1.5 rounded-lg text-neutral-500 hover:text-rose-400 hover:bg-neutral-800/80 opacity-0 group-hover:opacity-100 transition-all shrink-0"
                  title="Dismiss notification"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
