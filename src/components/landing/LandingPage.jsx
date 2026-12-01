import React from 'react';
import {
  ArrowRight,
  Building2,
  HeartHandshake,
  BarChart3,
  ShieldCheck,
  Sparkles,
  Radar,
  Scale,
  CheckCircle2,
  PlayCircle,
  Clock,
} from 'lucide-react';
import { Card } from '../ui/Primitives.jsx';

export function LandingPage({
  state,
  onSelectView,
  onOpenScenarioGuide,
  onLaunchScenarioAQuick,
}) {
  const totalCollectedMeals = state.allocations
    .filter((a) => a.status === 'collected')
    .reduce((sum, a) => sum + a.quantity, 0);
  const totalReservedMeals = state.allocations
    .filter((a) => a.status === 'accepted')
    .reduce((sum, a) => sum + a.quantity, 0);

  return (
    <div className="space-y-10 pb-12">
      {/* Hero */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-emerald-900 via-emerald-800 to-teal-900 text-white p-8 sm:p-12 shadow-lg">
        <div className="absolute -right-24 -top-24 w-96 h-96 bg-emerald-500/20 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -left-20 -bottom-24 w-72 h-72 bg-teal-400/15 rounded-full blur-3xl pointer-events-none" />

        <div className="relative z-10 max-w-4xl">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 border border-white/20 text-emerald-100 text-xs font-medium mb-5">
            <Sparkles className="w-3.5 h-3.5 text-emerald-300" />
            <span>ShareAplate · Powered by FoodBridge AI Coordination Engine</span>
          </div>

          <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight leading-tight">
            Rescue hotel surplus before closing time — with{' '}
            <span className="text-emerald-300">intelligent NGO allocation</span>.
          </h1>

          <p className="mt-4 text-base sm:text-lg text-emerald-100/90 max-w-2xl leading-relaxed">
            ShareAplate (FoodBridge AI) connects hotels and restaurants with verified NGOs through
            transparent distance, preference, and capacity matching. Supports partial
            fulfillment, automatic redistribution, radius expansion, and atomic quantity locking.
          </p>

          <div className="mt-7 flex flex-wrap items-center gap-3">
            <button
              onClick={onLaunchScenarioAQuick}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-emerald-950 font-bold text-sm shadow-sm transition-colors cursor-pointer"
            >
              <PlayCircle className="w-4 h-4" />
              Run 10-Step Demo Scenario
            </button>
            <button
              onClick={() => onSelectView('hotel')}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-white text-slate-900 hover:bg-emerald-50 font-semibold text-sm transition-colors cursor-pointer"
            >
              <Building2 className="w-4 h-4 text-emerald-700" />
              Hotel / Donor Portal
            </button>
            <button
              onClick={() => onSelectView('ngo')}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-white/10 hover:bg-white/20 border border-white/25 text-white font-semibold text-sm transition-colors cursor-pointer"
            >
              <HeartHandshake className="w-4 h-4 text-emerald-300" />
              NGO / Receiver Portal
            </button>
            <button
              onClick={() => onSelectView('admin')}
              className="inline-flex items-center gap-2 px-4 py-3 rounded-xl bg-white/10 hover:bg-white/20 border border-white/25 text-white font-semibold text-sm transition-colors cursor-pointer"
            >
              <BarChart3 className="w-4 h-4 text-emerald-300" />
              Admin Analytics
            </button>
          </div>

          {/* Live Metrics Strip */}
          <div className="mt-9 grid grid-cols-2 sm:grid-cols-4 gap-3 pt-7 border-t border-white/15">
            <div>
              <p className="text-2xl sm:text-3xl font-extrabold tabular-nums">
                {state.hotels.length}
              </p>
              <p className="text-xs text-emerald-200 mt-0.5">Partner Hotels</p>
            </div>
            <div>
              <p className="text-2xl sm:text-3xl font-extrabold tabular-nums">
                {state.ngos.length}
              </p>
              <p className="text-xs text-emerald-200 mt-0.5">Verified Relief NGOs</p>
            </div>
            <div>
              <p className="text-2xl sm:text-3xl font-extrabold tabular-nums">
                {totalCollectedMeals}
              </p>
              <p className="text-xs text-emerald-200 mt-0.5">Meals Collected Today</p>
            </div>
            <div>
              <p className="text-2xl sm:text-3xl font-extrabold tabular-nums">
                {totalReservedMeals}
              </p>
              <p className="text-xs text-emerald-200 mt-0.5">Meals Reserved for Pickup</p>
            </div>
          </div>
        </div>
      </section>

      {/* Role Launch Cards */}
      <section className="grid md:grid-cols-3 gap-5">
        <Card className="p-6 flex flex-col justify-between hover:border-emerald-300 transition-colors">
          <div>
            <div className="w-11 h-11 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center mb-4">
              <Building2 className="w-5 h-5" />
            </div>
            <h2 className="text-lg font-bold text-slate-900">Hotel / Donor</h2>
            <p className="mt-2 text-sm text-slate-600 leading-relaxed">
              List expected surplus before closing, track real-time NGO partial acceptances,
              confirm actual available meals prior to dispatch, and avoid end-of-night waste.
            </p>
          </div>
          <button
            onClick={() => onSelectView('hotel')}
            className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-700 hover:text-emerald-800 cursor-pointer"
          >
            Enter Hotel Dashboard <ArrowRight className="w-4 h-4" />
          </button>
        </Card>

        <Card className="p-6 flex flex-col justify-between hover:border-emerald-300 transition-colors">
          <div>
            <div className="w-11 h-11 rounded-xl bg-sky-50 border border-sky-200 text-sky-700 flex items-center justify-center mb-4">
              <HeartHandshake className="w-5 h-5" />
            </div>
            <h2 className="text-lg font-bold text-slate-900">NGO / Receiver</h2>
            <p className="mt-2 text-sm text-slate-600 leading-relaxed">
              Configure capacity and food preferences, receive curated donor offers (hotels
              initiate all offers), accept full or partial quantities, and verify pickup safety.
            </p>
          </div>
          <button
            onClick={() => onSelectView('ngo')}
            className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-sky-700 hover:text-sky-800 cursor-pointer"
          >
            Enter NGO Dashboard <ArrowRight className="w-4 h-4" />
          </button>
        </Card>

        <Card className="p-6 flex flex-col justify-between hover:border-emerald-300 transition-colors">
          <div>
            <div className="w-11 h-11 rounded-xl bg-teal-50 border border-teal-200 text-teal-700 flex items-center justify-center mb-4">
              <BarChart3 className="w-5 h-5" />
            </div>
            <h2 className="text-lg font-bold text-slate-900">Admin Control Tower</h2>
            <p className="mt-2 text-sm text-slate-600 leading-relaxed">
              Monitor pending, accepted, collected, and unclaimed surplus across the city,
              inspect engine logs, and review heuristic demand & surplus forecasts.
            </p>
          </div>
          <button
            onClick={() => onSelectView('admin')}
            className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-teal-700 hover:text-teal-800 cursor-pointer"
          >
            Open Admin Analytics <ArrowRight className="w-4 h-4" />
          </button>
        </Card>
      </section>

      {/* Architecture & Critical Rules */}
      <section className="grid lg:grid-cols-2 gap-6">
        <Card className="p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Radar className="w-5 h-5 text-emerald-600" />
              Explainable Rule-Based Coordination Engine
            </h3>
            <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
              Transparent Scoring
            </span>
          </div>
          <div className="space-y-3 text-sm text-slate-600">
            <div className="flex items-start gap-3 p-3 rounded-lg bg-slate-50 border border-slate-100">
              <Scale className="w-4 h-4 text-emerald-600 mt-0.5 shrink-0" />
              <div>
                <p className="font-semibold text-slate-900">Weighted 100-Point NGO Match Score</p>
                <p className="text-xs text-slate-500 mt-0.5">
                  Proximity (35 pts) + Food Category Preference (25 pts) + Available Capacity Fit (25 pts) + Daily Unmet Need (15 pts). Every dispatch shows exact reasons.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3 p-3 rounded-lg bg-slate-50 border border-slate-100">
              <Clock className="w-4 h-4 text-amber-600 mt-0.5 shrink-0" />
              <div>
                <p className="font-semibold text-slate-900">Automatic Redistribution & Radius Expansion</p>
                <p className="text-xs text-slate-500 mt-0.5">
                  Declined or partial offers automatically dispatch remaining meals to the next ranked NGOs, expanding radius 5 → 10 → 20 → 35 km when needed.
                </p>
              </div>
            </div>
          </div>
        </Card>

        <Card className="p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-emerald-600" />
              Safety & Allocation Safeguards
            </h3>
            <button
              onClick={onOpenScenarioGuide}
              className="text-xs font-semibold text-emerald-700 hover:underline cursor-pointer"
            >
              View Demo Checklist
            </button>
          </div>
          <ul className="space-y-2.5 text-sm text-slate-600">
            <li className="flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <span>
                <strong className="text-slate-900">No Double Allocation:</strong> Atomic quantity reservation prevents claiming more than remaining available meals or NGO daily capacity.
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <span>
                <strong className="text-slate-900">Donor-Initiated Flow:</strong> NGOs only act on offers dispatched by hotels; NGOs cannot directly request food from hotels.
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <span>
                <strong className="text-slate-900">Independent Safety Checks:</strong> Hotels confirm actual quantity before pickup, and NGOs verify temperature & hygiene on site. AI never judges food edibility from photos.
              </span>
            </li>
          </ul>
        </Card>
      </section>
    </div>
  );
}
