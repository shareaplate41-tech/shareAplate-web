import React from 'react';
import {
  PlayCircle,
  CheckCircle2,
  Circle,
  ArrowRight,
  X,
  Zap,
  Clock,
  ShieldAlert,
  Radar,
  RotateCcw,
} from 'lucide-react';
import { getListingQuantities, getNgoCapacityUsage } from '../../engine/allocationEngine.js';

export function ScenarioGuideDrawer({
  open,
  onClose,
  store,
  onNavigate,
  onToast,
}) {
  if (!open) return null;

  const {
    state,
    createSurplusListing,
    respondToOffer,
    confirmActualQuantity,
    confirmCollection,
    advanceSimulationTime,
    testDoubleAllocationGuard,
    expandRadiusManually,
    resetToSeed,
  } = store;

  // Find Hotel A's 100-meal scenario listing (or most recent Hotel A listing)
  const scenarioListing = state.listings.find(
    (l) => l.hotelId === 'hotel-a' && l.expectedQuantity >= 100
  );
  const scenarioQ = scenarioListing
    ? getListingQuantities(scenarioListing, state.allocations)
    : null;
  const scenarioOffers = scenarioListing
    ? state.offers.filter((o) => o.listingId === scenarioListing.id)
    : [];
  const scenarioAllocs = scenarioListing
    ? state.allocations.filter((a) => a.listingId === scenarioListing.id)
    : [];

  const ngoAAlloc = scenarioAllocs.find((a) => a.ngoId === 'ngo-a');
  const ngoBAlloc = scenarioAllocs.find((a) => a.ngoId === 'ngo-b');
  const anyCollected = scenarioAllocs.some((a) => a.status === 'collected');
  const ngoA = state.ngos.find((n) => n.id === 'ngo-a');
  const ngoB = state.ngos.find((n) => n.id === 'ngo-b');
  const ngoACap = ngoA ? getNgoCapacityUsage(ngoA, state.allocations) : { remainingCapacity: 0 };
  const ngoBCap = ngoB ? getNgoCapacityUsage(ngoB, state.allocations) : { remainingCapacity: 0 };
  const capacityConflictForScenario =
    (!ngoAAlloc && ngoACap.remainingCapacity < 40) ||
    (!ngoBAlloc && ngoBCap.remainingCapacity < 20);

  const nextReceiverOffer = scenarioOffers.find(
    (o) =>
      !['ngo-a', 'ngo-b'].includes(o.ngoId) &&
      ['pending', 'accepted', 'partial_accepted', 'collected'].includes(o.status)
  );

  const steps = [
    {
      num: 1,
      title: 'Hotel A lists 100 expected meals',
      done: Boolean(scenarioListing),
      actionLabel: 'Switch to Hotel A',
      onAction: () => onNavigate('hotel', { hotelId: 'hotel-a' }),
      quickRun: !scenarioListing
        ? () => {
            createSurplusListing({
              hotelId: 'hotel-a',
              title: 'Grand Horizon Evening Banquet Surplus',
              foodCategory: 'Prepared Meals',
              expectedQuantity: 100,
              preparedTime: '19:00',
              availableFrom: '20:15',
              closingTime: '23:00',
              collectionDeadline: '22:30',
              location: '42 Horizon Avenue, MG Road Central',
            });
            onNavigate('hotel', { hotelId: 'hotel-a' });
            onToast('Step 1 & 2 complete: Hotel A listed 100 meals & AI matched NGOs!', 'success');
          }
        : null,
    },
    {
      num: 2,
      title: 'AI identifies & dispatches offers to suitable NGOs',
      done: scenarioOffers.length >= 2,
      actionLabel: 'Inspect Hotel A',
      onAction: () => onNavigate('hotel', { hotelId: 'hotel-a' }),
    },
    {
      num: 3,
      title: 'NGO A accepts 40 meals (partial)',
      done: Boolean(ngoAAlloc && ngoAAlloc.quantity >= 40),
      actionLabel: 'Open NGO A',
      onAction: () => onNavigate('ngo', { ngoId: 'ngo-a' }),
      quickRun:
        scenarioListing && !ngoAAlloc
          ? () => {
              const off = scenarioOffers.find(
                (o) => o.ngoId === 'ngo-a' && o.status === 'pending'
              );
              if (off) {
                const res = respondToOffer(off.id, 'partial', { quantity: 40 });
                onNavigate('ngo', { ngoId: 'ngo-a' });
                onToast(
                  res.ok
                    ? res.message
                    : `${res.message} Tip: click "Reset Demo State" below to start fresh.`,
                  res.ok ? 'success' : 'danger'
                );
              } else {
                onToast('Ensure Hotel A listing is created first (or reset demo state if NGO A capacity was already used).', 'warning');
              }
            }
          : null,
    },
    {
      num: 4,
      title: 'NGO B accepts 20 meals (partial)',
      done: Boolean(ngoBAlloc && ngoBAlloc.quantity >= 20),
      actionLabel: 'Open NGO B',
      onAction: () => onNavigate('ngo', { ngoId: 'ngo-b' }),
      quickRun:
        scenarioListing && !ngoBAlloc
          ? () => {
              const off = scenarioOffers.find(
                (o) => o.ngoId === 'ngo-b' && o.status === 'pending'
              );
              if (off) {
                const res = respondToOffer(off.id, 'partial', { quantity: 20 });
                onNavigate('ngo', { ngoId: 'ngo-b' });
                onToast(res.message, res.ok ? 'success' : 'danger');
              } else {
                onToast('NGO B offer not pending. Check Step 1.', 'warning');
              }
            }
          : null,
    },
    {
      num: 5,
      title: 'Remaining 40 meals stay available',
      done: Boolean(
        scenarioQ && scenarioQ.reservedQty + scenarioQ.collectedQty >= 60 && scenarioQ.remainingQty <= 40
      ),
      actionLabel: 'View Hotel A',
      onAction: () => onNavigate('hotel', { hotelId: 'hotel-a' }),
    },
    {
      num: 6,
      title: 'Hotel A confirms actual available food',
      done: Boolean(scenarioListing?.actualConfirmed),
      actionLabel: 'Confirm on Hotel A',
      onAction: () => onNavigate('hotel', { hotelId: 'hotel-a' }),
      quickRun:
        scenarioListing && !scenarioListing.actualConfirmed
          ? () => {
              const res = confirmActualQuantity(scenarioListing.id, 100, {
                hygienicStorage: true,
                safeTemperature: true,
                labelledAllergens: true,
                independentlyCheckedByHotel: true,
              });
              onNavigate('hotel', { hotelId: 'hotel-a' });
              if (res.ok) onToast('Step 6 & 7: Actual 100 meals confirmed; continuing search for remaining 40!', 'success');
            }
          : null,
    },
    {
      num: 7,
      title: 'Platform continues searching for remaining 40 meals',
      done: Boolean(
        scenarioListing?.actualConfirmed &&
          (nextReceiverOffer || (scenarioQ && scenarioQ.remainingQty === 0))
      ),
      actionLabel: nextReceiverOffer ? 'Open Next NGO' : 'Open Sunrise Trust',
      onAction: () =>
        onNavigate('ngo', { ngoId: nextReceiverOffer?.ngoId || 'ngo-c' }),
    },
    {
      num: 8,
      title: 'NGO views confirmed pickup details',
      done: Boolean(scenarioListing?.actualConfirmed && scenarioAllocs.length > 0),
      actionLabel: 'View Pickup (NGO A)',
      onAction: () => onNavigate('ngo', { ngoId: 'ngo-a' }),
    },
    {
      num: 9,
      title: 'NGO confirms collection + safety check',
      done: anyCollected,
      actionLabel: 'Collect (NGO A)',
      onAction: () => onNavigate('ngo', { ngoId: 'ngo-a' }),
      quickRun:
        scenarioListing?.actualConfirmed && ngoAAlloc && ngoAAlloc.status === 'accepted'
          ? () => {
              const res = confirmCollection(ngoAAlloc.id, {
                temperatureOk: true,
                hygieneOk: true,
                packagingOk: true,
                sensoryCheckOk: true,
              });
              onNavigate('ngo', { ngoId: 'ngo-a' });
              onToast(res.message, res.ok ? 'success' : 'warning');
            }
          : null,
    },
    {
      num: 10,
      title: 'Admin dashboard updates donation statistics',
      done: anyCollected,
      actionLabel: 'Open Admin',
      onAction: () => onNavigate('admin'),
    },
  ];

  const handleRunFullScenario = () => {
    // Runs cleanly or picks up from current state step-by-step
    if (!scenarioListing) {
      steps[0].quickRun?.();
      return;
    }
    const nextPending = steps.find((s) => !s.done && s.quickRun);
    if (nextPending) {
      nextPending.quickRun();
    } else {
      onNavigate('admin');
      onToast('All 10 scenario steps completed! Inspect live metrics in Admin Analytics.', 'success');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/40 backdrop-blur-xs">
      <div className="w-full max-w-lg bg-white h-full shadow-2xl border-l border-slate-200 flex flex-col">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-emerald-950 text-white">
          <div className="flex items-center gap-2.5">
            <PlayCircle className="w-5 h-5 text-emerald-300" />
            <div>
              <h3 className="text-sm font-bold">Interactive Demo & Scenario Guide</h3>
              <p className="text-[11px] text-emerald-200">
                Verify all 10 end-to-end steps & edge cases live
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-emerald-200 hover:text-white hover:bg-white/10 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-6">
          {/* Primary 10-Step Flow */}
          <section className="space-y-3">
            {capacityConflictForScenario && (
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-950 flex items-center justify-between gap-2">
                <div>
                  <p className="font-bold">NGO Capacity Already Used in Earlier Actions</p>
                  <p className="text-[11px] text-amber-800 mt-0.5">
                    NGO A has {ngoACap.remainingCapacity} meals open (needs 40); NGO B has{' '}
                    {ngoBCap.remainingCapacity} open (needs 20).
                  </p>
                </div>
                <button
                  onClick={() => {
                    resetToSeed();
                    onToast('Demo state reset cleanly. Ready to run the 10-step scenario!', 'info');
                  }}
                  className="px-2.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-bold shrink-0 cursor-pointer"
                >
                  Reset &amp; Run Fresh
                </button>
              </div>
            )}
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                10-Step Core Scenario
              </h4>
              <button
                onClick={handleRunFullScenario}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
              >
                <Zap className="w-3.5 h-3.5" />
                Execute Next Step
              </button>
            </div>

            <div className="space-y-2">
              {steps.map((step) => (
                <div
                  key={step.num}
                  className={`p-3 rounded-xl border flex items-center justify-between gap-3 ${
                    step.done
                      ? 'bg-emerald-50/60 border-emerald-200'
                      : 'bg-white border-slate-200'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {step.done ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    ) : (
                      <Circle className="w-4 h-4 text-slate-300 shrink-0" />
                    )}
                    <span
                      className={`text-xs font-medium truncate ${
                        step.done ? 'text-emerald-950' : 'text-slate-800'
                      }`}
                    >
                      <strong>{step.num}.</strong> {step.title}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {step.quickRun && (
                      <button
                        onClick={step.quickRun}
                        className="px-2 py-1 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold cursor-pointer"
                      >
                        Run
                      </button>
                    )}
                    <button
                      onClick={step.onAction}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-[11px] font-semibold text-slate-700 cursor-pointer"
                    >
                      {step.actionLabel}
                      <ArrowRight className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Edge Case Verifiers */}
          <section className="space-y-2.5 pt-4 border-t border-slate-200">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Edge-Case Demonstrations
            </h4>

            <div className="grid gap-2.5">
              <button
                onClick={() => {
                  advanceSimulationTime(20);
                  onToast('Advanced clock +20m: sent periodic reminders & checked deadlines.', 'info');
                }}
                className="p-3 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-left flex items-center justify-between cursor-pointer"
              >
                <div>
                  <p className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-amber-600" />
                    Trigger Periodic Reminders & Deadline Checks (+20m)
                  </p>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Sends reminders for unresponded offers & marks expired listings unclaimed.
                  </p>
                </div>
                <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
              </button>

              <button
                onClick={() => {
                  const target =
                    scenarioListing ||
                    state.listings.find((l) => !['collected', 'unclaimed'].includes(l.status));
                  if (!target) {
                    onToast('No active listing available to test conflict guard.', 'warning');
                    return;
                  }
                  const res = testDoubleAllocationGuard(target.id);
                  if (res && !res.ok) onToast(res.message, 'warning');
                }}
                className="p-3 rounded-xl border border-rose-200 bg-rose-50/50 hover:bg-rose-50 text-left flex items-center justify-between cursor-pointer"
              >
                <div>
                  <p className="text-xs font-bold text-rose-900 flex items-center gap-1.5">
                    <ShieldAlert className="w-3.5 h-3.5 text-rose-600" />
                    Test Double-Allocation Prevention Guard
                  </p>
                  <p className="text-[11px] text-rose-700 mt-0.5">
                    Attempts over-claiming remaining meals & logs conflict block.
                  </p>
                </div>
                <ArrowRight className="w-4 h-4 text-rose-400 shrink-0" />
              </button>

              <button
                onClick={() => {
                  const target =
                    scenarioListing ||
                    state.listings.find((l) => l.status === 'searching' && l.searchRadiusKm < 35);
                  if (!target) {
                    onToast('No active searching listing under 35 km.', 'warning');
                    return;
                  }
                  const res = expandRadiusManually(target.id);
                  if (res.ok) {
                    onToast(`Expanded search radius for "${target.title}" to ${res.nextRadius} km.`, 'info');
                  } else {
                    onToast(res.message, 'warning');
                  }
                }}
                className="p-3 rounded-xl border border-sky-200 bg-sky-50/50 hover:bg-sky-50 text-left flex items-center justify-between cursor-pointer"
              >
                <div>
                  <p className="text-xs font-bold text-sky-900 flex items-center gap-1.5">
                    <Radar className="w-3.5 h-3.5 text-sky-600" />
                    Expand Search Radius (5 → 10 → 20 → 35 km)
                  </p>
                  <p className="text-[11px] text-sky-700 mt-0.5">
                    Broadens matching tier to reach farther NGOs when local ones cannot accept.
                  </p>
                </div>
                <ArrowRight className="w-4 h-4 text-sky-400 shrink-0" />
              </button>

              <button
                onClick={() => {
                  onNavigate('admin');
                  onToast('Viewing seeded unclaimed food, rejected offers & engine logs in Admin.', 'info');
                }}
                className="p-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-left flex items-center justify-between cursor-pointer"
              >
                <div>
                  <p className="text-xs font-bold text-slate-900">
                    Inspect Unclaimed & Rejected Records
                  </p>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Seeded examples include Metro Plaza (unclaimed) & Artisan Hearth (rejected → redistributed).
                  </p>
                </div>
                <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
              </button>
            </div>
          </section>
        </div>

        <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-between">
          <button
            onClick={() => {
              resetToSeed();
              onToast('Reset all demo data to initial seed state.', 'info');
            }}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Demo State
          </button>
          <button
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
