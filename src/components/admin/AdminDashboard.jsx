import React, { useState, useMemo } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  AreaChart,
  Area,
  Legend,
} from 'recharts';
import {
  BarChart3,
  Building2,
  HeartHandshake,
  CheckCircle2,
  Clock,
  XCircle,
  Search,
  Activity,
  Info,
  Radar,
  ShieldAlert,
} from 'lucide-react';
import {
  Card,
  StatCard,
  StatusBadge,
  AllocationProgressBar,
} from '../ui/Primitives.jsx';
import { formatDisplayTime } from '../../engine/geo.js';
import {
  getListingQuantities,
  getNgoCapacityUsage,
} from '../../engine/allocationEngine.js';
import { generateDemandSurplusForecast } from '../../engine/forecastEngine.js';

export function AdminDashboard({ store, onToast }) {
  const { state, testDoubleAllocationGuard } = store;
  const [statusFilter, setStatusFilter] = useState('all');
  const [directoryTab, setDirectoryTab] = useState('donations'); // 'donations' | 'hotels' | 'ngos' | 'logs'

  const summary = useMemo(() => {
    let totalMeals = 0;
    let collectedMeals = 0;
    let acceptedMeals = 0;
    let pendingMeals = 0;
    let unclaimedMeals = 0;

    const statusCounts = {
      searching: 0,
      partially_allocated: 0,
      fully_allocated: 0,
      collected: 0,
      unclaimed: 0,
    };

    const byCategory = {};

    state.listings.forEach((l) => {
      const q = getListingQuantities(l, state.allocations);
      totalMeals += q.baseAvailable;
      collectedMeals += q.collectedQty;
      acceptedMeals += q.reservedQty;
      if (l.status === 'unclaimed' || l.unallocatedExpired) {
        unclaimedMeals += q.remainingQty;
      } else {
        pendingMeals += q.remainingQty;
      }
      statusCounts[l.status] = (statusCounts[l.status] || 0) + 1;

      if (!byCategory[l.foodCategory]) {
        byCategory[l.foodCategory] = {
          category: l.foodCategory.replace(' & ', '/'),
          collected: 0,
          reserved: 0,
          open: 0,
          unclaimed: 0,
        };
      }
      byCategory[l.foodCategory].collected += q.collectedQty;
      byCategory[l.foodCategory].reserved += q.reservedQty;
      if (l.status === 'unclaimed' || l.unallocatedExpired) {
        byCategory[l.foodCategory].unclaimed += q.remainingQty;
      } else {
        byCategory[l.foodCategory].open += q.remainingQty;
      }
    });

    const rescuedOrCommitted = collectedMeals + acceptedMeals;
    const rescueRate =
      totalMeals > 0 ? Math.round((rescuedOrCommitted / totalMeals) * 100) : 0;

    return {
      totalMeals,
      collectedMeals,
      acceptedMeals,
      pendingMeals,
      unclaimedMeals,
      rescueRate,
      statusCounts,
      categoryChartData: Object.values(byCategory),
    };
  }, [state.listings, state.allocations]);

  const forecast = useMemo(
    () => generateDemandSurplusForecast(state.hotels, state.ngos),
    [state.hotels, state.ngos]
  );

  const filteredListings = useMemo(() => {
    if (statusFilter === 'all') return state.listings;
    if (statusFilter === 'pending') {
      return state.listings.filter(
        (l) => !l.unallocatedExpired && ['searching', 'partially_allocated'].includes(l.status)
      );
    }
    if (statusFilter === 'accepted') {
      return state.listings.filter((l) =>
        ['partially_allocated', 'fully_allocated'].includes(l.status)
      );
    }
    if (statusFilter === 'unclaimed') {
      return state.listings.filter((l) => l.status === 'unclaimed' || l.unallocatedExpired);
    }
    return state.listings.filter((l) => l.status === statusFilter);
  }, [state.listings, statusFilter]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold text-slate-900">
            Admin Control Tower & Analytics
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Live city-wide surplus tracking across {state.hotels.length} hotels and{' '}
            {state.ngos.length} verified NGOs
          </p>
        </div>
        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-800">
          <Activity className="w-4 h-4 text-emerald-600" />
          Rescue Commitment Rate: {summary.rescueRate}%
        </div>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <StatCard
          title="Total Surplus"
          value={`${summary.totalMeals} meals`}
          subtitle={`${state.listings.length} total listings`}
          icon={BarChart3}
          accent="slate"
        />
        <StatCard
          title="Pending / Open"
          value={`${summary.pendingMeals} meals`}
          subtitle={`${summary.statusCounts.searching + summary.statusCounts.partially_allocated} active searches`}
          icon={Search}
          accent="sky"
        />
        <StatCard
          title="Accepted / Reserved"
          value={`${summary.acceptedMeals} meals`}
          subtitle="Scheduled for pickup"
          icon={Clock}
          accent="amber"
        />
        <StatCard
          title="Collected"
          value={`${summary.collectedMeals} meals`}
          subtitle={`${summary.statusCounts.collected} fully collected`}
          icon={CheckCircle2}
          accent="emerald"
        />
        <StatCard
          title="Unclaimed"
          value={`${summary.unclaimedMeals} meals`}
          subtitle={`${summary.statusCounts.unclaimed} missed deadline`}
          icon={XCircle}
          accent="rose"
        />
      </div>

      {/* Charts Grid */}
      <div className="grid lg:grid-cols-2 gap-6">
        <Card className="p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Live Surplus Allocation by Category
              </h2>
              <p className="text-xs text-slate-500">
                Collected vs Reserved vs Open vs Unclaimed meals
              </p>
            </div>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={summary.categoryChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="category" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="collected" name="Collected" stackId="a" fill="#0d9488" />
                <Bar dataKey="reserved" name="Reserved" stackId="a" fill="#34d399" />
                <Bar dataKey="open" name="Searching" stackId="a" fill="#38bdf8" />
                <Bar dataKey="unclaimed" name="Unclaimed" stackId="a" fill="#fb7185" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="p-5">
          <div className="flex flex-wrap items-start justify-between gap-2 mb-3">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-bold text-slate-900">
                  7-Day Surplus & NGO Demand Forecast
                </h2>
                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-200">
                  Estimate Only
                </span>
              </div>
              <p className="text-[11px] text-slate-500 mt-0.5 flex items-center gap-1">
                <Info className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                Heuristic rolling average from sample historical data (not a trained ML model)
              </p>
            </div>
          </div>
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={forecast.weeklyForecast}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="day" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Area
                  type="monotone"
                  dataKey="estimatedDemand"
                  name="Est. NGO Demand"
                  stroke="#0284c7"
                  fill="#e0f2fe"
                  strokeWidth={2}
                />
                <Area
                  type="monotone"
                  dataKey="estimatedSurplus"
                  name="Est. Hotel Surplus"
                  stroke="#059669"
                  fill="#d1fae5"
                  strokeWidth={2}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-3 pt-3 border-t border-slate-100 grid grid-cols-2 sm:grid-cols-3 gap-2">
            {forecast.categoryTrends.slice(0, 3).map((cat) => (
              <div
                key={cat.category}
                className="p-2 rounded-lg bg-slate-50 border border-slate-100 text-[11px]"
              >
                <p className="font-semibold text-slate-800 truncate">{cat.category}</p>
                <p className="text-slate-500">
                  ~{cat.estimatedNext7Days} meals/wk · {cat.peakWindow}
                </p>
              </div>
            ))}
          </div>
        </Card>
      </div>

      {/* Directory & Monitoring Tabs */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex bg-slate-100 p-1 rounded-xl border border-slate-200">
            {[
              { id: 'donations', label: `Donations (${state.listings.length})` },
              { id: 'hotels', label: `Hotels (${state.hotels.length})` },
              { id: 'ngos', label: `NGOs (${state.ngos.length})` },
              { id: 'logs', label: `Engine Audit Log (${state.engineLogs.length})` },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setDirectoryTab(tab.id)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-all ${
                  directoryTab === tab.id
                    ? 'bg-white text-emerald-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {directoryTab === 'donations' && (
            <div className="flex flex-wrap items-center gap-1.5">
              {[
                { id: 'all', label: 'All' },
                { id: 'pending', label: 'Pending / Searching' },
                { id: 'accepted', label: 'Accepted' },
                { id: 'collected', label: 'Collected' },
                { id: 'unclaimed', label: 'Unclaimed' },
              ].map((f) => (
                <button
                  key={f.id}
                  onClick={() => setStatusFilter(f.id)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-medium border cursor-pointer ${
                    statusFilter === f.id
                      ? 'bg-emerald-600 text-white border-emerald-600'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Tab: Donations Monitor */}
        {directoryTab === 'donations' && (
          <Card className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-4">Listing & Hotel</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4 min-w-[210px]">Quantity Progress</th>
                  <th className="py-3 px-4">Kitchen Confirm</th>
                  <th className="py-3 px-4">Radius & Deadline</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Audit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filteredListings.map((l) => {
                  const hotel = state.hotels.find((h) => h.id === l.hotelId);
                  const q = getListingQuantities(l, state.allocations);
                  return (
                    <tr key={l.id} className="hover:bg-slate-50/70">
                      <td className="py-3.5 px-4">
                        <p className="font-bold text-slate-900">{l.title}</p>
                        <p className="text-slate-500">{hotel?.name}</p>
                      </td>
                      <td className="py-3.5 px-4 text-slate-700 font-medium">
                        {l.foodCategory}
                      </td>
                      <td className="py-3.5 px-4">
                        <AllocationProgressBar
                          expectedQty={q.expectedQty}
                          actualQty={q.actualQty}
                          actualConfirmed={q.actualConfirmed}
                          reservedQty={q.reservedQty}
                          collectedQty={q.collectedQty}
                          remainingQty={q.remainingQty}
                        />
                      </td>
                      <td className="py-3.5 px-4">
                        {l.actualConfirmed ? (
                          <span className="text-emerald-700 font-semibold">
                            Confirmed ({l.actualQuantity})
                          </span>
                        ) : (
                          <span className="text-amber-700 font-medium">
                            Expected Only
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-slate-600">
                        <span className="inline-flex items-center gap-1 mr-2">
                          <Radar className="w-3.5 h-3.5 text-sky-600" />
                          {l.searchRadiusKm} km
                        </span>
                        <span>{formatDisplayTime(l.collectionDeadline)}</span>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <StatusBadge status={l.status} />
                          {l.unallocatedExpired && l.status !== 'unclaimed' && (
                            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200">
                              Remainder Unclaimed
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        {!l.unallocatedExpired && l.status !== 'unclaimed' && l.status !== 'collected' && (
                          <button
                            onClick={async () => {
                              const res = await testDoubleAllocationGuard(l.id);
                              if (res && !res.ok && onToast) {
                                onToast(res.message, 'warning');
                              }
                            }}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold border border-rose-200 bg-rose-50/70 hover:bg-rose-100 text-rose-700 cursor-pointer"
                            title="Test double-allocation protection on this listing"
                          >
                            <ShieldAlert className="w-3 h-3" />
                            Test Guard
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </Card>
        )}

        {/* Tab: Hotels Directory */}
        {directoryTab === 'hotels' && (
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
            {state.hotels.map((h) => {
              const count = state.listings.filter((l) => l.hotelId === h.id).length;
              const est = forecast.hotelEstimates.find((e) => e.hotelId === h.id);
              return (
                <Card key={h.id} className="p-4 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Building2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      <h3 className="text-sm font-bold text-slate-900">{h.name}</h3>
                    </div>
                    <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                      Closes {formatDisplayTime(h.closingTime)}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500">{h.address}</p>
                  <p className="text-xs text-slate-600">
                    Contact: {h.contactName} · {h.phone}
                  </p>
                  <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs">
                    <span className="text-slate-600">
                      Active Listings: <strong>{count}</strong>
                    </span>
                    <span className="text-amber-800 bg-amber-50 px-2 py-0.5 rounded border border-amber-200 font-medium">
                      Est. Surplus: ~{est?.estimatedTonightMeals || h.typicalDailySurplus} meals
                    </span>
                  </div>
                </Card>
              );
            })}
          </div>
        )}

        {/* Tab: NGOs Directory */}
        {directoryTab === 'ngos' && (
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
            {state.ngos.map((n) => {
              const cap = getNgoCapacityUsage(n, state.allocations);
              const pct = Math.min(100, Math.round((cap.usedMeals / Math.max(cap.dailyCapacity, 1)) * 100));
              return (
                <Card key={n.id} className="p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <HeartHandshake className="w-4 h-4 text-sky-600 shrink-0" />
                      <h3 className="text-sm font-bold text-slate-900">{n.name}</h3>
                    </div>
                  </div>
                  <p className="text-xs text-slate-500">
                    {n.neighborhood} · {n.address}
                  </p>
                  <div className="flex flex-wrap gap-1">
                    {n.foodPreferences.map((p) => (
                      <span
                        key={p}
                        className="text-[10px] px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-medium"
                      >
                        {p}
                      </span>
                    ))}
                  </div>
                  <div className="space-y-1 pt-1">
                    <div className="flex justify-between text-xs text-slate-600">
                      <span>Capacity Used: {cap.usedMeals}/{cap.dailyCapacity}</span>
                      <span className="font-semibold text-emerald-700">
                        {cap.remainingCapacity} open
                      </span>
                    </div>
                    <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-sky-500"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>
        )}

        {/* Tab: Engine Audit Log */}
        {directoryTab === 'logs' && (
          <Card className="divide-y divide-slate-100">
            {state.engineLogs.map((log) => (
              <div key={log.id} className="p-3.5 flex items-start gap-3 text-xs">
                <span className="font-mono text-[11px] text-slate-500 shrink-0 mt-0.5">
                  {formatDisplayTime(log.timestamp)}
                </span>
                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-slate-100 text-slate-700 shrink-0">
                  {log.event}
                </span>
                <p className="text-slate-700 leading-relaxed">{log.detail}</p>
              </div>
            ))}
          </Card>
        )}
      </div>
    </div>
  );
}
