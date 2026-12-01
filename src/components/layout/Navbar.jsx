import React from 'react';
import {
  Leaf,
  Building2,
  HeartHandshake,
  BarChart3,
  Bell,
  Clock,
  RotateCcw,
  PlayCircle,
  Home,
} from 'lucide-react';
import { formatDisplayTime } from '../../engine/geo.js';

export function Navbar({
  activeView,
  setActiveView,
  simTimeStr,
  unreadCount,
  onOpenNotifications,
  onAdvanceTime,
  onToggleScenarioGuide,
  showScenarioGuide,
  onResetDemo,
}) {
  const navItems = [
    { id: 'landing', label: 'Overview', icon: Home },
    { id: 'hotel', label: 'Hotel / Donor', icon: Building2 },
    { id: 'ngo', label: 'NGO / Receiver', icon: HeartHandshake },
    { id: 'admin', label: 'Admin Analytics', icon: BarChart3 },
  ];

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
        {/* Brand */}
        <button
          onClick={() => setActiveView('landing')}
          className="flex items-center gap-2.5 text-left group cursor-pointer shrink-0"
        >
          <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shadow-xs group-hover:bg-emerald-700 transition-colors">
            <Leaf className="w-5 h-5" />
          </div>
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
              Surplus Food Coordination Engine
            </p>
          </div>
        </button>

        {/* Role Switcher Tabs */}
        <nav className="flex items-center gap-1 bg-slate-100/90 p-1 rounded-xl border border-slate-200/70 overflow-x-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveView(item.id)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs sm:text-sm font-medium transition-all whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-white text-emerald-700 shadow-xs border border-slate-200/60'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/40'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Right Utilities: Sim Clock, Scenario Walkthrough, Notifications, Reset */}
        <div className="flex items-center gap-2 shrink-0">
          <div className="hidden lg:flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1">
            <Clock className="w-3.5 h-3.5 text-emerald-600" />
            <span className="text-xs font-semibold text-slate-800 tabular-nums">
              {formatDisplayTime(simTimeStr)}
            </span>
            <button
              onClick={() => onAdvanceTime(15)}
              title="Advance simulation clock by 15 minutes (triggers reminders & deadline checks)"
              className="ml-1 px-1.5 py-0.5 text-[11px] font-medium bg-white hover:bg-emerald-50 text-emerald-700 border border-slate-200 rounded cursor-pointer transition-colors"
            >
              +15m
            </button>
            <button
              onClick={() => onAdvanceTime(30)}
              title="Advance simulation clock by 30 minutes"
              className="px-1.5 py-0.5 text-[11px] font-medium bg-white hover:bg-emerald-50 text-emerald-700 border border-slate-200 rounded cursor-pointer transition-colors"
            >
              +30m
            </button>
          </div>

          <button
            onClick={onToggleScenarioGuide}
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
              showScenarioGuide
                ? 'bg-emerald-600 text-white border-emerald-600'
                : 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
            }`}
            title="Interactive 10-step scenario & edge-case walkthrough"
          >
            <PlayCircle className="w-4 h-4" />
            <span className="hidden sm:inline">Demo Guide</span>
          </button>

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

          <button
            onClick={onResetDemo}
            className="p-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 hover:text-slate-900 transition-colors cursor-pointer"
            title="Reset all demo data to initial seed state"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
        </div>
      </div>
    </header>
  );
}
