import React from 'react';
import { Bell, CheckCheck, X, Clock, AlertTriangle, CheckCircle2, Info } from 'lucide-react';
import { formatDisplayTime } from '../../engine/geo.js';

export function NotificationDrawer({
  open,
  onClose,
  notifications,
  onMarkRead,
  onMarkAllRead,
  roleLabel,
}) {
  if (!open) return null;

  const iconFor = (severity) => {
    if (severity === 'success') return <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />;
    if (severity === 'warning') return <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />;
    if (severity === 'danger') return <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />;
    return <Info className="w-4 h-4 text-sky-600 shrink-0 mt-0.5" />;
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/35 backdrop-blur-xs">
      <div className="w-full max-w-md bg-white h-full shadow-2xl border-l border-slate-200 flex flex-col">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Bell className="w-5 h-5 text-emerald-600" />
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Notifications ({roleLabel})
              </h3>
              <p className="text-xs text-slate-500">
                Real-time coordination alerts & reminders
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={onMarkAllRead}
              className="text-xs font-medium text-emerald-700 hover:text-emerald-800 flex items-center gap-1 px-2 py-1 rounded hover:bg-emerald-50 cursor-pointer"
            >
              <CheckCheck className="w-3.5 h-3.5" />
              Mark all read
            </button>
            <button
              onClick={onClose}
              className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
          {notifications.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              No notifications for this view yet.
            </div>
          ) : (
            notifications.map((n) => (
              <div
                key={n.id}
                onClick={() => onMarkRead(n.id)}
                className={`p-4 transition-colors cursor-pointer ${
                  n.read ? 'bg-white' : 'bg-emerald-50/40'
                } hover:bg-slate-50`}
              >
                <div className="flex items-start gap-2.5">
                  {iconFor(n.severity)}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-semibold text-slate-900 truncate">
                        {n.title}
                      </p>
                      <span className="text-[11px] text-slate-400 flex items-center gap-1 shrink-0">
                        <Clock className="w-3 h-3" />
                        {formatDisplayTime(n.timestamp)}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                      {n.message}
                    </p>
                    <div className="mt-1.5 flex items-center gap-2">
                      <span className="text-[10px] uppercase tracking-wider font-semibold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                        {n.targetRole}
                      </span>
                      {!n.read && (
                        <span className="text-[10px] font-semibold text-emerald-700">
                          Unread
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
