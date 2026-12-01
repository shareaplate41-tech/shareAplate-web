import React from 'react';
import {
  Building2,
  HeartHandshake,
  BarChart3,
  Bell,
  Clock,
  RotateCcw,
  LogIn,
  LogOut,
  UserPlus,
} from 'lucide-react';
import { formatDisplayTime } from '../../engine/geo.js';

export function Navbar({
  user,
  simTimeStr,
  unreadCount,
  onOpenNotifications,
  onOpenAuth,
  onLogout,
  onAdvanceTime,
  onResetDemo,
}) {
  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
        {/* Brand */}
        <div className="flex items-center gap-2.5 text-left shrink-0">
          <img
            src="/logo.jpeg"
            alt="ShareAplate logo"
            className="w-10 h-10 rounded-xl object-cover border border-slate-200 shadow-xs shrink-0 bg-slate-950"
          />
          <div>
            <div className="flex items-center gap-1.5">
              <span className="font-bold text-slate-900 tracking-tight text-base">
                ShareAplate
              </span>
              <span className="hidden sm:inline-block text-[10px] font-semibold uppercase tracking-wider px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
                FoodBridge AI
              </span>
            </div>
            <p className="text-[11px] text-slate-500 hidden md:block">
              Surplus Food Coordination Network
            </p>
          </div>
        </div>

        {/* Center: Signed-in Organization Context */}
        {user ? (
          <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-xs">
            {user.role === 'hotel' && <Building2 className="w-4 h-4 text-emerald-600 shrink-0" />}
            {user.role === 'ngo' && <HeartHandshake className="w-4 h-4 text-sky-600 shrink-0" />}
            {user.role === 'admin' && <BarChart3 className="w-4 h-4 text-teal-700 shrink-0" />}
            <span className="font-semibold text-slate-900 truncate max-w-[220px]">
              {user.displayName}
            </span>
            <span className="text-[10px] uppercase tracking-wider font-bold px-1.5 py-0.5 rounded bg-white border border-slate-200 text-slate-600">
              {user.role === 'hotel'
                ? 'Hotel Portal'
                : user.role === 'ngo'
                ? 'NGO Portal'
                : 'Admin'}
            </span>
          </div>
        ) : (
          <div className="hidden md:flex items-center gap-4 text-xs font-medium text-slate-600">
            <span>For Hotels &amp; Restaurants</span>
            <span className="text-slate-300">·</span>
            <span>For Verified Relief NGOs</span>
          </div>
        )}

        {/* Right Controls */}
        <div className="flex items-center gap-2 shrink-0">
          {!user ? (
            <>
              <button
                onClick={() => onOpenAuth('login', 'hotel')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold cursor-pointer"
              >
                <LogIn className="w-3.5 h-3.5" />
                Sign In
              </button>
              <button
                onClick={() => onOpenAuth('register-hotel', 'hotel')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
              >
                <UserPlus className="w-3.5 h-3.5" />
                Join Network
              </button>
            </>
          ) : (
            <>
              <div className="hidden lg:flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1">
                <Clock className="w-3.5 h-3.5 text-emerald-600" />
                <span className="text-xs font-semibold text-slate-800 tabular-nums">
                  {formatDisplayTime(simTimeStr)}
                </span>
                {user.role === 'admin' && (
                  <>
                    <button
                      onClick={() => onAdvanceTime(15)}
                      title="Advance platform clock +15m (reminders & deadline rules)"
                      className="ml-1 px-1.5 py-0.5 text-[11px] font-medium bg-white hover:bg-emerald-50 text-emerald-700 border border-slate-200 rounded cursor-pointer"
                    >
                      +15m
                    </button>
                    <button
                      onClick={() => onAdvanceTime(30)}
                      title="Advance platform clock +30m"
                      className="px-1.5 py-0.5 text-[11px] font-medium bg-white hover:bg-emerald-50 text-emerald-700 border border-slate-200 rounded cursor-pointer"
                    >
                      +30m
                    </button>
                  </>
                )}
              </div>

              <button
                onClick={onOpenNotifications}
                className="relative p-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 transition-colors cursor-pointer"
                title="Notifications"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>

              {user.role === 'admin' && (
                <button
                  onClick={onResetDemo}
                  className="p-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 hover:text-slate-900 transition-colors cursor-pointer"
                  title="Reset platform data to seed dataset"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
              )}

              <button
                onClick={onLogout}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Sign Out</span>
              </button>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
