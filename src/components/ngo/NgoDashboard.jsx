import React, { useState, useMemo, useRef, useEffect } from 'react';
import {
  HeartHandshake,
  MapPin,
  Clock,
  CheckCircle2,
  XCircle,
  PackageCheck,
  Settings,
  Info,
  Phone,
  ShieldCheck,
  AlertTriangle,
  Navigation,
  ExternalLink,
} from 'lucide-react';
import {
  Card,
  StatCard,
  StatusBadge,
  SafetyDisclaimerBanner,
  EmptyState,
  Modal,
} from '../ui/Primitives.jsx';
import {
  FOOD_CATEGORIES,
  CITY_ZONES,
  formatDisplayTime,
  minutesRemaining,
  getCurrentGpsCoordinates,
} from '../../engine/geo.js';
import {
  getListingQuantities,
  getNgoCapacityUsage,
} from '../../engine/allocationEngine.js';
import { filterNotificationsForView } from '../../engine/notificationEngine.js';

export function NgoDashboard({
  store,
  selectedNgoId,
  onToast,
}) {
  const {
    state,
    updateNgoProfile,
    respondToOffer,
    confirmCollection,
    updatePickupLocation,
  } = store;

  const activeNgo = state.ngos.find((n) => n.id === selectedNgoId) || state.ngos[0];
  const capacityInfo = useMemo(
    () =>
      activeNgo
        ? getNgoCapacityUsage(activeNgo, state.allocations)
        : { usedMeals: 0, dailyCapacity: 0, remainingCapacity: 0 },
    [activeNgo, state.allocations]
  );

  const [showProfileModal, setShowProfileModal] = useState(false);
  const [partialOffer, setPartialOffer] = useState(null);
  const [partialQty, setPartialQty] = useState(20);
  const [rejectOffer, setRejectOffer] = useState(null);
  const [rejectReason, setRejectReason] = useState('Vehicle / courier unavailable');
  const [collectAlloc, setCollectAlloc] = useState(null);
  const [photoPreview, setPhotoPreview] = useState(null);
  const [sharingAllocId, setSharingAllocId] = useState(null);
  const watchIdRef = useRef(null);
  const lastSentAtRef = useRef(0);

  const stopLiveLocation = async (allocId = sharingAllocId) => {
    if (watchIdRef.current !== null && typeof navigator !== 'undefined' && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    setSharingAllocId(null);
    if (allocId) {
      await updatePickupLocation(allocId, { active: false });
    }
  };

  useEffect(() => {
    return () => {
      if (watchIdRef.current !== null && typeof navigator !== 'undefined' && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
      }
    };
  }, []);

  const toggleLiveLocation = async (alloc) => {
    if (sharingAllocId === alloc.id) {
      await stopLiveLocation(alloc.id);
      onToast('Stopped live GPS sharing.', 'info');
      return;
    }
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      onToast('Browser geolocation is not supported on this device.', 'warning');
      return;
    }
    if (watchIdRef.current !== null) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    setSharingAllocId(alloc.id);
    lastSentAtRef.current = 0;

    watchIdRef.current = navigator.geolocation.watchPosition(
      async (pos) => {
        const now = Date.now();
        if (now - lastSentAtRef.current < 4000) return;
        lastSentAtRef.current = now;
        const lat = Math.round(pos.coords.latitude * 100000) / 100000;
        const lng = Math.round(pos.coords.longitude * 100000) / 100000;
        await updatePickupLocation(alloc.id, { lat, lng, active: true });
      },
      (err) => {
        onToast(err.message || 'Location permission denied.', 'warning');
        stopLiveLocation(alloc.id);
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 10000 }
    );
    onToast('Sharing live pickup GPS location with the donor hotel!', 'success');
  };
  const [safetyInspection, setSafetyInspection] = useState({
    temperatureOk: true,
    hygieneOk: true,
    packagingOk: true,
    sensoryCheckOk: true,
  });

  const ngoOffers = useMemo(
    () =>
      activeNgo
        ? state.offers.filter(
            (o) => o.ngoId === activeNgo.id && o.status === 'pending'
          )
        : [],
    [state.offers, activeNgo]
  );

  const activePickups = useMemo(
    () =>
      activeNgo
        ? state.allocations.filter(
            (a) => a.ngoId === activeNgo.id && a.status === 'accepted'
          )
        : [],
    [state.allocations, activeNgo]
  );

  const historyAllocs = useMemo(
    () =>
      activeNgo
        ? state.allocations.filter(
            (a) =>
              a.ngoId === activeNgo.id &&
              (a.status === 'collected' || a.status === 'cancelled_shortfall')
          )
        : [],
    [state.allocations, activeNgo]
  );

  const pastOffers = useMemo(
    () =>
      activeNgo
        ? state.offers.filter(
            (o) =>
              o.ngoId === activeNgo.id &&
              ['rejected', 'expired', 'superseded'].includes(o.status)
          )
        : [],
    [state.offers, activeNgo]
  );

  const ngoNotifications = useMemo(
    () =>
      activeNgo
        ? filterNotificationsForView(state.notifications, 'ngo', activeNgo.id)
        : [],
    [state.notifications, activeNgo]
  );

  // Profile form
  const [profileForm, setProfileForm] = useState(activeNgo || {});
  const openProfile = () => {
    setProfileForm(activeNgo);
    setShowProfileModal(true);
  };
  const handleSaveProfile = async (e) => {
    e.preventDefault();
    if (!profileForm.name?.trim() || !profileForm.neighborhood?.trim() || !profileForm.address?.trim() || !profileForm.contactName?.trim()) {
      onToast('Please fill all required NGO profile fields.', 'warning');
      return;
    }
    await updateNgoProfile(activeNgo.id, {
      ...profileForm,
      name: profileForm.name.trim(),
      neighborhood: profileForm.neighborhood.trim(),
      address: profileForm.address.trim(),
      contactName: profileForm.contactName.trim(),
      phone: (profileForm.phone || '').trim(),
      dailyCapacity: Number(profileForm.dailyCapacity),
      dailyRequirement: Number(profileForm.dailyRequirement),
    });
    setShowProfileModal(false);
    onToast('NGO profile & capacity updated.', 'success');
  };

  const toggleCategory = (list, cat) =>
    list.includes(cat) ? list.filter((c) => c !== cat) : [...list, cat];

  const handleQuickAccept = async (offer) => {
    const res = await respondToOffer(offer.id, 'accept');
    onToast(res.message || 'Offer updated.', res.ok ? 'success' : 'danger');
  };

  const openPartialModal = (offer) => {
    const listing = state.listings.find((l) => l.id === offer.listingId);
    const q = listing ? getListingQuantities(listing, state.allocations) : { remainingQty: offer.suggestedQuantity };
    const defaultQty = Math.min(
      Math.max(1, Math.floor(q.remainingQty / 2)),
      capacityInfo.remainingCapacity || 1,
      q.remainingQty
    );
    setPartialQty(defaultQty);
    setPartialOffer(offer);
  };

  const handlePartialSubmit = async (e) => {
    e.preventDefault();
    const res = await respondToOffer(partialOffer.id, 'partial', {
      quantity: Number(partialQty),
    });
    if (!res.ok) {
      onToast(res.message, 'danger');
      return;
    }
    setPartialOffer(null);
    onToast(
      `Reserved ${partialQty} meals! ${res.remainingAfter > 0 ? `${res.remainingAfter} meals continue searching for other NGOs.` : ''}`,
      'success'
    );
  };

  const handleRejectSubmit = async (e) => {
    e.preventDefault();
    const res = await respondToOffer(rejectOffer.id, 'reject', {
      rejectionReason: rejectReason,
    });
    setRejectOffer(null);
    onToast(res.message, res.ok ? 'info' : 'danger');
  };

  const openCollectModal = (alloc) => {
    setSafetyInspection({
      temperatureOk: true,
      hygieneOk: true,
      packagingOk: true,
      sensoryCheckOk: true,
    });
    setCollectAlloc(alloc);
  };

  const handleConfirmCollection = async (e) => {
    e.preventDefault();
    const res = await confirmCollection(collectAlloc.id, safetyInspection);
    if (!res.ok) {
      onToast(res.message, 'warning');
      return;
    }
    if (sharingAllocId === collectAlloc.id) {
      await stopLiveLocation(null);
    }
    setCollectAlloc(null);
    onToast('Collection confirmed & logged! Admin analytics updated.', 'success');
  };

  if (!activeNgo) {
    return (
      <div className="p-8 text-center text-sm text-slate-500">
        Loading your NGO portal...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Top Bar: Signed-in NGO Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
        <div className="flex items-start sm:items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-sky-50 border border-sky-200 text-sky-700 flex items-center justify-center shrink-0">
            <HeartHandshake className="w-5 h-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-base sm:text-lg font-bold text-slate-900">
                {activeNgo.name}
              </h1>
              <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-sky-50 text-sky-700 border border-sky-200">
                {activeNgo.neighborhood}
              </span>
            </div>
            <div className="text-xs text-slate-500 mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="inline-flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 text-slate-400" />
                {activeNgo.address}
              </span>
              <span>
                Preferences:{' '}
                <strong className="text-slate-700">
                  {activeNgo.foodPreferences.join(', ')}
                </strong>
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={openProfile}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
          >
            <Settings className="w-3.5 h-3.5" />
            Manage Capacity & Preferences
          </button>
        </div>
      </div>

      {/* Policy Notice: Donor-Initiated Only */}
      <div className="flex items-start gap-2.5 rounded-xl border border-sky-200 bg-sky-50/70 p-3.5 text-xs text-sky-900">
        <Info className="w-4 h-4 text-sky-600 shrink-0 mt-0.5" />
        <div>
          <strong>Donor-Initiated Workflow:</strong> NGOs receive curated surplus offers pushed by
          hotels and the ShareAplate (FoodBridge AI) matching engine. Direct food requests to hotels are
          intentionally unavailable to prevent donor solicitation.
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Incoming Offers"
          value={ngoOffers.length}
          subtitle="Awaiting your response"
          icon={Clock}
          accent="amber"
        />
        <StatCard
          title="Active Pickups"
          value={activePickups.length}
          subtitle="Reserved for collection"
          icon={PackageCheck}
          accent="emerald"
        />
        <StatCard
          title="Remaining Capacity"
          value={`${capacityInfo.remainingCapacity} meals`}
          subtitle={`${capacityInfo.usedMeals}/${capacityInfo.dailyCapacity} daily capacity used`}
          icon={HeartHandshake}
          accent="sky"
        />
        <StatCard
          title="Daily Target"
          value={`${activeNgo.dailyRequirement} meals`}
          subtitle={`Collected today: ${historyAllocs.filter((a) => a.status === 'collected').reduce((s, a) => s + a.quantity, 0)}`}
          icon={CheckCircle2}
          accent="slate"
        />
      </div>

      {/* Incoming Offers & Active Pickups */}
      <div className="grid lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          {/* Incoming Offers */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">
                Incoming Donation Offers ({ngoOffers.length})
              </h2>
              <span className="text-xs text-slate-500">
                Accept full, partial, or decline to trigger redistribution
              </span>
            </div>

            {ngoOffers.length === 0 ? (
              <EmptyState
                icon={HeartHandshake}
                title="No pending donation offers right now"
                description="When nearby hotels list surplus matching your capacity and preferences, offers will appear here automatically."
              />
            ) : (
              ngoOffers.map((offer) => {
                const listing = state.listings.find((l) => l.id === offer.listingId);
                const hotel = state.hotels.find((h) => h.id === offer.hotelId);
                if (!listing) return null;
                const q = getListingQuantities(listing, state.allocations);
                const minsLeft = minutesRemaining(state.simMinutes, listing.collectionDeadline);

                return (
                  <Card key={offer.id} className="p-5 space-y-4 border-l-4 border-l-emerald-500">
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
                            Match Score {offer.matchScore}/100
                          </span>
                          <span className="text-xs font-medium text-slate-500">
                            {offer.distanceKm} km away
                          </span>
                          {offer.reminderCount > 0 && (
                            <span className="text-xs font-semibold px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200">
                              Reminder #{offer.reminderCount}
                            </span>
                          )}
                        </div>
                        <h3 className="mt-2 text-base font-bold text-slate-900">
                          {listing.title}
                        </h3>
                        <p className="text-xs text-slate-600 mt-0.5">
                          From <strong>{hotel?.name}</strong> · {listing.foodCategory}
                        </p>
                      </div>

                      <div className="text-left sm:text-right shrink-0">
                        <p className="text-xl font-extrabold text-emerald-700 tabular-nums">
                          {q.remainingQty} meals open
                        </p>
                        <p className="text-[11px] text-slate-500">
                          Suggested for you: {Math.min(offer.suggestedQuantity, q.remainingQty)} meals
                        </p>
                      </div>
                    </div>

                    <div className="grid sm:grid-cols-2 gap-2 text-xs text-slate-600 bg-slate-50 p-3 rounded-xl border border-slate-100">
                      <div className="flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span>Pickup: {listing.location}</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span>
                          Deadline: <strong>{formatDisplayTime(listing.collectionDeadline)}</strong>{' '}
                          ({minsLeft > 0 ? `${minsLeft}m left` : 'Due'})
                        </span>
                      </div>
                      <div className="sm:col-span-2 flex flex-wrap gap-1.5 pt-1">
                        {offer.matchReasons?.map((r, idx) => (
                          <span
                            key={idx}
                            className="text-[11px] px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-700"
                          >
                            {r}
                          </span>
                        ))}
                      </div>
                      {listing.notes && (
                        <div className="sm:col-span-2 text-[11px] text-slate-600 pt-1 border-t border-slate-200/70">
                          <strong className="text-slate-700">Kitchen note:</strong> {listing.notes}
                        </div>
                      )}
                    </div>

                    {listing.photoUrl && (
                      <div className="flex items-center gap-3 p-2.5 rounded-xl bg-white border border-slate-200">
                        <button
                          type="button"
                          onClick={() => setPhotoPreview({ title: listing.title, url: listing.photoUrl, hotelName: hotel?.name })}
                          className="shrink-0 cursor-pointer group relative overflow-hidden rounded-lg border border-slate-200"
                          title="Click to enlarge food reference photo"
                        >
                          <img
                            src={listing.photoUrl}
                            alt={listing.title}
                            className="w-24 h-18 object-cover group-hover:scale-105 transition-transform"
                          />
                        </button>
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-slate-800">
                            Donor Visual Reference Photo (Click to enlarge)
                          </p>
                          <p className="text-[11px] text-slate-500 mt-0.5">
                            Shows food type and packaging only. Independently check temperature &amp; quality on arrival.
                          </p>
                        </div>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        onClick={() => handleQuickAccept(offer)}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        Accept ({Math.min(offer.suggestedQuantity, q.remainingQty)} meals)
                      </button>
                      <button
                        onClick={() => openPartialModal(offer)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-sky-50 hover:bg-sky-100 text-sky-800 border border-sky-200 text-xs font-semibold cursor-pointer"
                      >
                        Partial Accept (Choose Qty)
                      </button>
                      <button
                        onClick={() => setRejectOffer(offer)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-rose-50 text-rose-700 border border-rose-200 text-xs font-semibold cursor-pointer ml-auto"
                      >
                        <XCircle className="w-4 h-4" />
                        Decline
                      </button>
                    </div>
                  </Card>
                );
              })
            )}
          </section>

          {/* Confirmed Pickups */}
          <section className="space-y-3">
            <h2 className="text-base font-bold text-slate-900">
              Confirmed Pickups & Collection ({activePickups.length})
            </h2>

            {activePickups.length === 0 ? (
              <Card className="p-6 text-center text-xs text-slate-500">
                No active pickups awaiting collection. Accept an offer above to reserve meals.
              </Card>
            ) : (
              activePickups.map((alloc) => {
                const listing = state.listings.find((l) => l.id === alloc.listingId);
                const hotel = state.hotels.find((h) => h.id === alloc.hotelId);
                if (!listing) return null;

                return (
                  <Card key={alloc.id} className="p-5 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="flex items-start gap-3 min-w-0">
                        {listing.photoUrl && (
                          <button
                            type="button"
                            onClick={() => setPhotoPreview({ title: listing.title, url: listing.photoUrl, hotelName: hotel?.name })}
                            className="shrink-0 cursor-pointer rounded-lg overflow-hidden border border-slate-200"
                            title="View food reference photo"
                          >
                            <img
                              src={listing.photoUrl}
                              alt={listing.title}
                              className="w-14 h-14 object-cover"
                            />
                          </button>
                        )}
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-sm font-bold text-slate-900">
                              {listing.title}
                            </h3>
                            <StatusBadge status={alloc.status} />
                            {listing.actualConfirmed ? (
                              <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
                                Actual Qty Confirmed by Hotel
                              </span>
                            ) : (
                              <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200">
                                Awaiting Hotel Actual Confirmation
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-500 mt-1">
                            Reserved: <strong className="text-slate-900">{alloc.quantity} meals</strong> ·
                            Donor: {hotel?.name}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => toggleLiveLocation(alloc)}
                          className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border cursor-pointer ${
                            sharingAllocId === alloc.id || alloc.liveLocation?.active
                              ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                              : 'bg-white border-slate-200 hover:bg-slate-50 text-slate-700'
                          }`}
                        >
                          <Navigation className="w-3.5 h-3.5" />
                          {sharingAllocId === alloc.id || alloc.liveLocation?.active
                            ? 'Stop Live GPS'
                            : 'Share Live GPS'}
                        </button>
                        <button
                          onClick={() => openCollectModal(alloc)}
                          className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold cursor-pointer shrink-0 ${
                            listing.actualConfirmed
                              ? 'bg-teal-600 hover:bg-teal-700 text-white'
                              : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                          }`}
                        >
                          <PackageCheck className="w-4 h-4" />
                          Confirm Collection
                        </button>
                      </div>
                    </div>

                    <div className="grid sm:grid-cols-3 gap-2 text-xs text-slate-600 bg-slate-50 p-3 rounded-xl border border-slate-100">
                      <span className="flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span>
                          {listing.location}
                          {listing.coordinates && (
                            <>
                              {' '}
                              <a
                                href={`https://www.openstreetmap.org/?mlat=${listing.coordinates.lat}&mlon=${listing.coordinates.lng}#map=16/${listing.coordinates.lat}/${listing.coordinates.lng}`}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-0.5 font-semibold text-sky-700 hover:underline"
                              >
                                Map <ExternalLink className="w-2.5 h-2.5" />
                              </a>
                            </>
                          )}
                        </span>
                      </span>
                      <span className="flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        Collect before {formatDisplayTime(listing.collectionDeadline)}
                      </span>
                      <span className="flex items-center gap-1.5">
                        <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        {hotel?.contactName} · {hotel?.phone}
                      </span>
                    </div>

                    {(sharingAllocId === alloc.id || alloc.liveLocation?.active) && (
                      <div className="flex items-center justify-between text-xs text-emerald-900 bg-emerald-50 px-3 py-2 rounded-lg border border-emerald-200">
                        <span className="inline-flex items-center gap-1.5 font-semibold">
                          <Navigation className="w-3.5 h-3.5 text-emerald-600 animate-pulse" />
                          Live GPS active — sharing your approach coordinates with {hotel?.name || 'the hotel'}
                        </span>
                        {alloc.liveLocation?.lat && (
                          <span className="font-mono text-[11px] text-emerald-700">
                            {alloc.liveLocation.lat}, {alloc.liveLocation.lng}
                          </span>
                        )}
                      </div>
                    )}

                    {alloc.shortfallNote && (
                      <div className="flex items-start gap-2 text-xs text-amber-900 bg-amber-50 p-2.5 rounded-lg border border-amber-200">
                        <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                        <span>{alloc.shortfallNote}</span>
                      </div>
                    )}
                  </Card>
                );
              })
            )}
          </section>

          {/* History */}
          <section className="space-y-3">
            <h2 className="text-base font-bold text-slate-900">
              Donation & Offer History
            </h2>
            <Card className="overflow-hidden">
              {historyAllocs.length === 0 && pastOffers.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500">
                  No completed collections or past offers yet.
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {historyAllocs.map((a) => {
                    const listing = state.listings.find((l) => l.id === a.listingId);
                    const hotel = state.hotels.find((h) => h.id === a.hotelId);
                    return (
                      <div key={a.id} className="p-4 flex items-center justify-between gap-3">
                        <div>
                          <p className="text-xs font-bold text-slate-900">
                            {listing?.title || a.listingId}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            {hotel?.name} · {a.quantity} meals · Collected at{' '}
                            {formatDisplayTime(a.collectedAt || a.reservedAt)}
                          </p>
                        </div>
                        <StatusBadge status={a.status} />
                      </div>
                    );
                  })}
                  {pastOffers.map((o) => {
                    const listing = state.listings.find((l) => l.id === o.listingId);
                    return (
                      <div key={o.id} className="p-4 flex items-center justify-between gap-3 bg-slate-50/50">
                        <div>
                          <p className="text-xs font-semibold text-slate-700">
                            {listing?.title || o.listingId}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            {o.rejectionReason || 'Offer closed'}
                          </p>
                        </div>
                        <StatusBadge status={o.status} />
                      </div>
                    );
                  })}
                </div>
              )}
            </Card>
          </section>
        </div>

        {/* Notifications Sidebar */}
        <div className="space-y-4">
          <SafetyDisclaimerBanner compact />
          <h2 className="text-base font-bold text-slate-900">NGO Alerts & Reminders</h2>
          <Card className="divide-y divide-slate-100">
            {ngoNotifications.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                No alerts yet for {activeNgo.name}.
              </div>
            ) : (
              ngoNotifications.slice(0, 8).map((n) => (
                <div key={n.id} className="p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-900">{n.title}</span>
                    <span className="text-[11px] text-slate-400 shrink-0">
                      {formatDisplayTime(n.timestamp)}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-600 leading-relaxed">{n.message}</p>
                </div>
              ))
            )}
          </Card>
        </div>
      </div>

      {/* Modal: Partial Accept */}
      <Modal
        open={Boolean(partialOffer)}
        onClose={() => setPartialOffer(null)}
        title="Partially Accept Donation Offer"
        subtitle="Specify exact number of meals your NGO can safely receive and distribute."
      >
        {partialOffer && (
          <form onSubmit={handlePartialSubmit} className="space-y-4">
            {(() => {
              const listing = state.listings.find((l) => l.id === partialOffer.listingId);
              const q = listing
                ? getListingQuantities(listing, state.allocations)
                : { remainingQty: 0 };
              const maxAllowed = Math.min(q.remainingQty, capacityInfo.remainingCapacity);
              return (
                <>
                  <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700 space-y-1">
                    <p>
                      Listing remaining open: <strong>{q.remainingQty} meals</strong>
                    </p>
                    <p>
                      Your remaining daily capacity: <strong>{capacityInfo.remainingCapacity} meals</strong>
                    </p>
                    <p className="text-emerald-700 font-medium">
                      Maximum you can reserve now: {maxAllowed} meals
                    </p>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Meals to Reserve
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={Math.max(1, q.remainingQty)}
                      required
                      value={partialQty}
                      onChange={(e) => setPartialQty(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                    <p className="text-[11px] text-slate-500 mt-1">
                      Note: Entering more than {q.remainingQty} will trigger the atomic double-allocation guard.
                    </p>
                  </div>

                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setPartialOffer(null)}
                      className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                    >
                      Reserve {partialQty} Meals
                    </button>
                  </div>
                </>
              );
            })()}
          </form>
        )}
      </Modal>

      {/* Modal: Reject Offer */}
      <Modal
        open={Boolean(rejectOffer)}
        onClose={() => setRejectOffer(null)}
        title="Decline Donation Offer"
        subtitle="Declining immediately triggers automatic redistribution to the next best-matched NGO."
      >
        {rejectOffer && (
          <form onSubmit={handleRejectSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Reason for Declining
              </label>
              <select
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              >
                <option>Vehicle / courier unavailable</option>
                <option>Kitchen storage full tonight</option>
                <option>Volunteers unavailable before deadline</option>
                <option>Food category does not fit tonight&apos;s distribution</option>
              </select>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRejectOffer(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer"
              >
                Decline & Redistribute
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Modal: Confirm Collection with Independent Food Safety Check */}
      <Modal
        open={Boolean(collectAlloc)}
        onClose={() => setCollectAlloc(null)}
        title="Confirm Pickup & Independent Food Safety Check"
        subtitle={
          collectAlloc
            ? `Reserving ${collectAlloc.quantity} meals · Receiving NGO must inspect food independently.`
            : ''
        }
      >
        {collectAlloc && (
          <form onSubmit={handleConfirmCollection} className="space-y-4">
            {(() => {
              const listing = state.listings.find((l) => l.id === collectAlloc.listingId);
              if (!listing?.actualConfirmed) {
                return (
                  <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-900 space-y-2">
                    <p className="font-bold flex items-center gap-1.5">
                      <AlertTriangle className="w-4 h-4 text-rose-600" />
                      Waiting for Hotel Actual Quantity Confirmation
                    </p>
                    <p>
                      Business rule: The donor hotel must confirm actual available quantity in the
                      kitchen before pickup can be finalized. Switch to Hotel / Donor and click{' '}
                      <strong>Confirm Actual Quantity</strong>.
                    </p>
                  </div>
                );
              }
              return null;
            })()}

            <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 space-y-2.5">
              <p className="text-xs font-bold text-amber-900 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-amber-700" />
                NGO Independent Food Safety Inspection
              </p>
              <p className="text-[11px] text-amber-800">
                AI never certifies food edibility. Verify on-site before marking collected:
              </p>
              {[
                { key: 'temperatureOk', label: 'Holding temperature safe on arrival' },
                { key: 'hygieneOk', label: 'Clean containers & hygienic handling area' },
                { key: 'packagingOk', label: 'Packaging sealed & uncontaminated' },
                { key: 'sensoryCheckOk', label: 'Fresh aroma & visual check passed by NGO staff' },
              ].map((item) => (
                <label
                  key={item.key}
                  className="flex items-center gap-2 text-xs text-slate-800 cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={safetyInspection[item.key]}
                    onChange={(e) =>
                      setSafetyInspection({
                        ...safetyInspection,
                        [item.key]: e.target.checked,
                      })
                    }
                  />
                  {item.label}
                </label>
              ))}
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCollectAlloc(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold cursor-pointer"
              >
                Confirm Collection
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Modal: Manage NGO Profile */}
      <Modal
        open={showProfileModal}
        onClose={() => setShowProfileModal(false)}
        title="Manage NGO Receiver Profile"
      >
        <form onSubmit={handleSaveProfile} className="space-y-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              NGO Name
            </label>
            <input
              required
              value={profileForm.name}
              onChange={(e) => setProfileForm({ ...profileForm, name: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Daily Receiving Capacity (Meals)
              </label>
              <input
                type="number"
                min={10}
                value={profileForm.dailyCapacity}
                onChange={(e) =>
                  setProfileForm({ ...profileForm, dailyCapacity: e.target.value })
                }
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Daily Requirement (Meals)
              </label>
              <input
                type="number"
                min={10}
                value={profileForm.dailyRequirement}
                onChange={(e) =>
                  setProfileForm({ ...profileForm, dailyRequirement: e.target.value })
                }
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Address
            </label>
            <input
              required
              value={profileForm.address}
              onChange={(e) => setProfileForm({ ...profileForm, address: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-semibold text-slate-700">
                  Area Zone (for Distance Matching)
                </label>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      const coords = await getCurrentGpsCoordinates();
                      setProfileForm((prev) => ({ ...prev, coordinates: coords }));
                      onToast(`GPS locked: ${coords.lat}, ${coords.lng}`, 'success');
                    } catch (err) {
                      onToast(err.message, 'warning');
                    }
                  }}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-sky-700 hover:underline cursor-pointer"
                >
                  <Navigation className="w-3 h-3" />
                  Use Current GPS
                </button>
              </div>
              <select
                value={
                  CITY_ZONES.find(
                    (z) =>
                      z.coordinates.lat === profileForm.coordinates?.lat &&
                      z.coordinates.lng === profileForm.coordinates?.lng
                  )?.name || ''
                }
                onChange={(e) => {
                  const zone = CITY_ZONES.find((z) => z.name === e.target.value);
                  if (zone) {
                    setProfileForm({
                      ...profileForm,
                      neighborhood: zone.name.replace(/\s*\(.*\)$/, ''),
                      coordinates: zone.coordinates,
                    });
                  }
                }}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              >
                <option value="">Keep current coordinates</option>
                {CITY_ZONES.map((z) => (
                  <option key={z.name} value={z.name}>
                    {z.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Contact Name
              </label>
              <input
                required
                value={profileForm.contactName || ''}
                onChange={(e) =>
                  setProfileForm({ ...profileForm, contactName: e.target.value })
                }
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Phone
              </label>
              <input
                required
                value={profileForm.phone || ''}
                onChange={(e) =>
                  setProfileForm({ ...profileForm, phone: e.target.value })
                }
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Food Preferences
            </label>
            <div className="flex flex-wrap gap-2">
              {FOOD_CATEGORIES.map((cat) => {
                const prefs = profileForm.foodPreferences || [];
                const active = prefs.includes(cat);
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() =>
                      setProfileForm({
                        ...profileForm,
                        foodPreferences: toggleCategory(prefs, cat),
                      })
                    }
                    className={`px-2.5 py-1 rounded-lg text-xs font-medium border cursor-pointer ${
                      active
                        ? 'bg-emerald-600 text-white border-emerald-600'
                        : 'bg-white text-slate-600 border-slate-300'
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setShowProfileModal(false)}
              className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
            >
              Save NGO Profile
            </button>
          </div>
        </form>
      </Modal>
      {/* Modal: Donor Food Photo Preview */}
      <Modal
        open={Boolean(photoPreview)}
        onClose={() => setPhotoPreview(null)}
        title={photoPreview?.title || 'Donor Visual Reference'}
        subtitle={
          photoPreview?.hotelName
            ? `Uploaded by ${photoPreview.hotelName} · Visual reference only (not AI-certified)`
            : 'Visual reference only (not AI-certified)'
        }
        maxWidth="max-w-xl"
      >
        {photoPreview && (
          <div className="space-y-3">
            <img
              src={photoPreview.url}
              alt={photoPreview.title}
              className="w-full max-h-[60vh] object-contain rounded-xl border border-slate-200 bg-slate-50"
            />
            <SafetyDisclaimerBanner compact />
          </div>
        )}
      </Modal>
    </div>
  );
}
