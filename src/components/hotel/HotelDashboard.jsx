import React, { useState, useMemo } from 'react';
import {
  Building2,
  Plus,
  CheckCircle2,
  Radar,
  Clock,
  MapPin,
  AlertTriangle,
  UserPlus,
  Settings,
  ShieldAlert,
  Sparkles,
  Utensils,
  Camera,
  Trash2,
} from 'lucide-react';
import {
  Card,
  StatCard,
  StatusBadge,
  AllocationProgressBar,
  SafetyDisclaimerBanner,
  EmptyState,
  Modal,
} from '../ui/Primitives.jsx';
import {
  FOOD_CATEGORIES,
  CITY_ZONES,
  formatDisplayTime,
  minutesRemaining,
} from '../../engine/geo.js';
import { getListingQuantities } from '../../engine/allocationEngine.js';
import {
  evaluateMatchingForListing,
  planMultiNgoSplit,
} from '../../engine/matchingEngine.js';
import { filterNotificationsForView } from '../../engine/notificationEngine.js';

function compressPhotoToDataUrl(file) {
  return new Promise((resolve, reject) => {
    if (!file || !file.type?.startsWith('image/')) {
      reject(new Error('Please select a valid image file (JPG, PNG, or WebP).'));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Unsupported or corrupted image file.'));
      img.onload = () => {
        const maxSide = 640;
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height, 1));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(reader.result);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.72));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

export function HotelDashboard({
  store,
  selectedHotelId,
  setSelectedHotelId,
  onToast,
}) {
  const {
    state,
    simTimeStr,
    registerHotel,
    updateHotelProfile,
    createSurplusListing,
    confirmActualQuantity,
    expandRadiusManually,
    testDoubleAllocationGuard,
  } = store;

  const activeHotel =
    state.hotels.find((h) => h.id === selectedHotelId) || state.hotels[0];

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [showRegisterModal, setShowRegisterModal] = useState(false);
  const [confirmListing, setConfirmListing] = useState(null);
  const [inspectListingId, setInspectListingId] = useState(null);

  const hotelListings = useMemo(
    () => state.listings.filter((l) => l.hotelId === activeHotel.id),
    [state.listings, activeHotel.id]
  );

  const hotelAllocs = useMemo(
    () => state.allocations.filter((a) => a.hotelId === activeHotel.id),
    [state.allocations, activeHotel.id]
  );

  const hotelNotifications = useMemo(
    () => filterNotificationsForView(state.notifications, 'hotel', activeHotel.id),
    [state.notifications, activeHotel.id]
  );

  const stats = useMemo(() => {
    const reserved = hotelAllocs
      .filter((a) => a.status === 'accepted')
      .reduce((s, a) => s + a.quantity, 0);
    const collected = hotelAllocs
      .filter((a) => a.status === 'collected')
      .reduce((s, a) => s + a.quantity, 0);
    const pendingActual = hotelListings.filter(
      (l) => !l.actualConfirmed && l.status !== 'unclaimed'
    ).length;
    return {
      totalListings: hotelListings.length,
      reserved,
      collected,
      pendingActual,
    };
  }, [hotelListings, hotelAllocs]);

  // Create Listing form state
  const [newForm, setNewForm] = useState({
    title: 'Grand Banquet Dinner Surplus (Rice, Curry & Bread)',
    foodCategory: 'Prepared Meals',
    expectedQuantity: 100,
    preparedTime: '19:00',
    availableFrom: '20:30',
    closingTime: activeHotel.closingTime,
    collectionDeadline: '22:30',
    location: activeHotel.address,
    notes: 'Hygienically packed in food-grade cambros. Independent safety verified.',
    photoUrl: '',
    hygienicStorage: true,
    safeTemperature: true,
    labelledAllergens: true,
    independentlyCheckedByHotel: true,
  });

  const openNewListingModal = () => {
    setNewForm({
      title:
        activeHotel.id === 'hotel-a'
          ? 'Evening Banquet Surplus Meals (100 Portions)'
          : `${activeHotel.name.split('—')[0].trim()} Surplus Batch`,
      foodCategory: activeHotel.primaryCategories[0] || 'Prepared Meals',
      expectedQuantity: activeHotel.id === 'hotel-a' ? 100 : 60,
      preparedTime: '19:00',
      availableFrom: simTimeStr,
      closingTime: activeHotel.closingTime,
      collectionDeadline: '22:30',
      location: activeHotel.address,
      notes: 'Stored in insulated containers. Staff ready at service entrance.',
      photoUrl: '',
      hygienicStorage: true,
      safeTemperature: true,
      labelledAllergens: true,
      independentlyCheckedByHotel: true,
    });
    setShowCreateModal(true);
  };

  const handlePhotoSelect = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressPhotoToDataUrl(file);
      setNewForm((prev) => ({ ...prev, photoUrl: dataUrl }));
    } catch (err) {
      onToast(err.message || 'Could not attach photo.', 'warning');
    } finally {
      e.target.value = '';
    }
  };

  const handleCreateSubmit = (e) => {
    e.preventDefault();
    if (!newForm.hygienicStorage || !newForm.safeTemperature || !newForm.independentlyCheckedByHotel) {
      onToast('Complete the independent food safety preparation checks first.', 'warning');
      return;
    }
    const id = createSurplusListing({
      hotelId: activeHotel.id,
      title: newForm.title,
      foodCategory: newForm.foodCategory,
      expectedQuantity: Number(newForm.expectedQuantity),
      preparedTime: newForm.preparedTime,
      availableFrom: newForm.availableFrom,
      closingTime: newForm.closingTime,
      collectionDeadline: newForm.collectionDeadline,
      location: newForm.location,
      notes: newForm.notes,
      photoUrl: newForm.photoUrl,
      safetyChecklist: {
        hygienicStorage: newForm.hygienicStorage,
        safeTemperature: newForm.safeTemperature,
        labelledAllergens: newForm.labelledAllergens,
        independentlyCheckedByHotel: newForm.independentlyCheckedByHotel,
      },
    });
    if (!id) {
      onToast('Please enter a valid batch title, pickup location, and positive meal quantity.', 'warning');
      return;
    }
    setShowCreateModal(false);
    setInspectListingId(id);
    onToast(
      `Listed ${newForm.expectedQuantity} expected meals. Matching engine dispatched NGO offers!`,
      'success'
    );
  };

  // Actual quantity modal state
  const [actualQtyInput, setActualQtyInput] = useState(0);
  const [actualSafetyOk, setActualSafetyOk] = useState(true);

  const openConfirmActualModal = (listing) => {
    setConfirmListing(listing);
    setActualQtyInput(listing.actualConfirmed ? listing.actualQuantity : listing.expectedQuantity);
    setActualSafetyOk(true);
  };

  const handleConfirmActualSubmit = (e) => {
    e.preventDefault();
    if (!actualSafetyOk) {
      onToast('Confirm physical kitchen safety check before confirming pickup quantity.', 'warning');
      return;
    }
    const res = confirmActualQuantity(confirmListing.id, Number(actualQtyInput), {
      ...confirmListing.safetyChecklist,
      independentlyCheckedByHotel: true,
    });
    if (!res.ok) {
      onToast(res.message, 'danger');
      return;
    }
    setConfirmListing(null);
    if (res.hadShortfall) {
      onToast(
        `Actual quantity (${actualQtyInput}) was below prior reservations. Affected NGOs were adjusted & notified.`,
        'warning'
      );
    } else {
      onToast(
        `Confirmed ${actualQtyInput} actual meals! ${res.quantities.remainingQty > 0 ? `${res.quantities.remainingQty} remaining meals continue searching.` : 'All reserved NGOs cleared for pickup.'}`,
        'success'
      );
    }
  };

  // Profile Edit State
  const [profileForm, setProfileForm] = useState(activeHotel);
  const openEditProfile = () => {
    setProfileForm(activeHotel);
    setShowProfileModal(true);
  };
  const handleSaveProfile = (e) => {
    e.preventDefault();
    if (!profileForm.name?.trim() || !profileForm.neighborhood?.trim() || !profileForm.address?.trim() || !profileForm.contactName?.trim()) {
      onToast('Please fill all required hotel profile fields.', 'warning');
      return;
    }
    updateHotelProfile(activeHotel.id, {
      ...profileForm,
      name: profileForm.name.trim(),
      neighborhood: profileForm.neighborhood.trim(),
      address: profileForm.address.trim(),
      contactName: profileForm.contactName.trim(),
      phone: (profileForm.phone || '').trim(),
      typicalDailySurplus: Number(profileForm.typicalDailySurplus),
    });
    setShowProfileModal(false);
    onToast('Hotel donor profile updated.', 'success');
  };

  // Register New Hotel State
  const [regForm, setRegForm] = useState({
    name: '',
    neighborhood: CITY_ZONES[0].name,
    address: '',
    contactName: '',
    phone: '',
    closingTime: '22:30',
    typicalDailySurplus: 70,
    primaryCategories: ['Prepared Meals'],
    coordinates: CITY_ZONES[0].coordinates,
  });
  const handleRegisterHotel = (e) => {
    e.preventDefault();
    const created = registerHotel(regForm);
    if (!created) {
      onToast('Please enter valid non-empty hotel details.', 'warning');
      return;
    }
    setSelectedHotelId(created.id);
    setShowRegisterModal(false);
    setRegForm({
      name: '',
      neighborhood: CITY_ZONES[0].name,
      address: '',
      contactName: '',
      phone: '',
      closingTime: '22:30',
      typicalDailySurplus: 70,
      primaryCategories: ['Prepared Meals'],
      coordinates: CITY_ZONES[0].coordinates,
    });
    onToast(`Registered new donor: ${created.name}`, 'success');
  };

  const inspectedListing = state.listings.find((l) => l.id === inspectListingId);
  const inspectionResult = useMemo(() => {
    if (!inspectedListing) return null;
    const evalRes = evaluateMatchingForListing(
      inspectedListing,
      state.ngos,
      state.allocations,
      state.offers
    );
    const q = getListingQuantities(inspectedListing, state.allocations);
    const split = planMultiNgoSplit(q.remainingQty, evalRes.eligibleCandidates);
    return { ...evalRes, quantities: q, split };
  }, [inspectedListing, state.ngos, state.allocations, state.offers]);

  return (
    <div className="space-y-6">
      {/* Top Bar: Hotel Selector + Actions */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
        <div className="flex items-start sm:items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center shrink-0">
            <Building2 className="w-5 h-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <label htmlFor="hotel-select" className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Active Donor Account:
              </label>
              <select
                id="hotel-select"
                value={activeHotel.id}
                onChange={(e) => setSelectedHotelId(e.target.value)}
                className="text-sm font-bold text-slate-900 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              >
                {state.hotels.map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.name} ({h.neighborhood})
                  </option>
                ))}
              </select>
            </div>
            <p className="text-xs text-slate-500 mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="inline-flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 text-slate-400" />
                {activeHotel.address}
              </span>
              <span className="inline-flex items-center gap-1">
                <Clock className="w-3.5 h-3.5 text-slate-400" />
                Closes {formatDisplayTime(activeHotel.closingTime)}
              </span>
              <span>Contact: {activeHotel.contactName}</span>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={openEditProfile}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
          >
            <Settings className="w-3.5 h-3.5" />
            Manage Profile
          </button>
          <button
            onClick={() => setShowRegisterModal(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
          >
            <UserPlus className="w-3.5 h-3.5" />
            Register Hotel
          </button>
          <button
            onClick={openNewListingModal}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Add Surplus Food
          </button>
        </div>
      </div>

      <SafetyDisclaimerBanner compact />

      {/* Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Surplus Batches"
          value={stats.totalListings}
          subtitle="Listed by this hotel"
          icon={Utensils}
          accent="slate"
        />
        <StatCard
          title="Meals Reserved"
          value={stats.reserved}
          subtitle="Awaiting NGO pickup"
          icon={Clock}
          accent="amber"
        />
        <StatCard
          title="Meals Collected"
          value={stats.collected}
          subtitle="Verified by NGOs"
          icon={CheckCircle2}
          accent="emerald"
        />
        <StatCard
          title="Confirm Actual Qty"
          value={stats.pendingActual}
          subtitle="Listings awaiting kitchen count"
          icon={AlertTriangle}
          accent={stats.pendingActual > 0 ? 'rose' : 'emerald'}
        />
      </div>

      {/* Main Content Grid */}
      <div className="grid lg:grid-cols-3 gap-6">
        {/* Listings Column */}
        <div className="lg:col-span-2 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900">
              Surplus Listings & Allocation Tracking
            </h2>
            <span className="text-xs text-slate-500">
              {hotelListings.length} listing(s)
            </span>
          </div>

          {hotelListings.length === 0 ? (
            <EmptyState
              icon={Utensils}
              title="No surplus food listed yet for this hotel"
              description="Add expected surplus meals before closing time so ShareAplate (FoodBridge AI) can automatically match and notify nearby NGOs."
              action={
                <button
                  onClick={openNewListingModal}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  Add Expected Surplus
                </button>
              }
            />
          ) : (
            hotelListings.map((listing) => {
              const q = getListingQuantities(listing, state.allocations);
              const listingAllocs = state.allocations.filter(
                (a) => a.listingId === listing.id && a.status !== 'cancelled_shortfall'
              );
              const listingOffers = state.offers.filter(
                (o) => o.listingId === listing.id
              );
              const minsLeft = minutesRemaining(state.simMinutes, listing.collectionDeadline);

              return (
                <Card key={listing.id} className="p-5 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      {listing.photoUrl && (
                        <img
                          src={listing.photoUrl}
                          alt={listing.title}
                          className="w-16 h-16 rounded-xl object-cover border border-slate-200 shrink-0"
                        />
                      )}
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-base font-bold text-slate-900">
                            {listing.title}
                          </h3>
                          <StatusBadge status={listing.status} />
                        </div>
                        <p className="text-xs text-slate-500 mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
                          <span className="font-medium text-emerald-700">
                            {listing.foodCategory}
                          </span>
                          <span>Prepared: {formatDisplayTime(listing.preparedTime)}</span>
                          <span>
                            Deadline: <strong>{formatDisplayTime(listing.collectionDeadline)}</strong>{' '}
                            {listing.status !== 'collected' && listing.status !== 'unclaimed' && (
                              <span
                                className={
                                  minsLeft <= 45 ? 'text-rose-600 font-semibold' : 'text-slate-500'
                                }
                              >
                                ({minsLeft > 0 ? `${minsLeft}m left` : 'Due'})
                              </span>
                            )}
                          </span>
                          <span className="inline-flex items-center gap-1 text-sky-700 font-medium">
                            <Radar className="w-3.5 h-3.5" />
                            Radius: {listing.searchRadiusKm} km
                          </span>
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {!listing.actualConfirmed ? (
                        <span className="text-[11px] font-semibold px-2.5 py-1 rounded-lg bg-amber-50 text-amber-800 border border-amber-200">
                          Expected Only (Unconfirmed)
                        </span>
                      ) : (
                        <span className="text-[11px] font-semibold px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200">
                          Actual Confirmed: {listing.actualQuantity}
                        </span>
                      )}
                    </div>
                  </div>

                  <AllocationProgressBar
                    expectedQty={q.expectedQty}
                    actualQty={q.actualQty}
                    actualConfirmed={q.actualConfirmed}
                    reservedQty={q.reservedQty}
                    collectedQty={q.collectedQty}
                    remainingQty={q.remainingQty}
                  />

                  {/* Reservations & Active Offers */}
                  <div className="grid sm:grid-cols-2 gap-3 pt-1">
                    <div className="bg-slate-50 rounded-xl p-3 border border-slate-100">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-2">
                        Confirmed NGO Allocations ({listingAllocs.length})
                      </p>
                      {listingAllocs.length === 0 ? (
                        <p className="text-xs text-slate-400">No NGO reservations yet.</p>
                      ) : (
                        <ul className="space-y-1.5">
                          {listingAllocs.map((a) => {
                            const ngo = state.ngos.find((n) => n.id === a.ngoId);
                            return (
                              <li
                                key={a.id}
                                className="flex items-center justify-between text-xs bg-white px-2.5 py-1.5 rounded-lg border border-slate-200/70"
                              >
                                <span className="font-medium text-slate-800 truncate pr-2">
                                  {ngo?.name || a.ngoId}
                                </span>
                                <span className="flex items-center gap-1.5 shrink-0">
                                  <strong className="text-slate-900">{a.quantity}</strong>
                                  <StatusBadge status={a.status} />
                                </span>
                              </li>
                            );
                          })}
                        </ul>
                      )}
                    </div>

                    <div className="bg-slate-50 rounded-xl p-3 border border-slate-100">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-2">
                        Engine Dispatched Offers ({listingOffers.length})
                      </p>
                      {listingOffers.length === 0 ? (
                        <p className="text-xs text-slate-400">No offers dispatched.</p>
                      ) : (
                        <ul className="space-y-1.5">
                          {listingOffers.slice(0, 4).map((o) => {
                            const ngo = state.ngos.find((n) => n.id === o.ngoId);
                            return (
                              <li
                                key={o.id}
                                className="flex items-center justify-between text-xs bg-white px-2.5 py-1.5 rounded-lg border border-slate-200/70"
                              >
                                <span className="text-slate-700 truncate pr-2">
                                  {ngo?.name || o.ngoId} ({o.distanceKm} km)
                                </span>
                                <StatusBadge status={o.status} />
                              </li>
                            );
                          })}
                        </ul>
                      )}
                    </div>
                  </div>

                  {/* Listing Action Buttons */}
                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
                    {listing.status !== 'unclaimed' && listing.status !== 'collected' && (
                      <button
                        onClick={() => openConfirmActualModal(listing)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                          listing.actualConfirmed
                            ? 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                            : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                        }`}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {listing.actualConfirmed
                          ? 'Update Actual Quantity'
                          : 'Confirm Actual Quantity'}
                      </button>
                    )}

                    <button
                      onClick={() => setInspectListingId(listing.id)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-sky-50 hover:bg-sky-100 text-sky-700 border border-sky-200 cursor-pointer"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      Inspect AI Matching
                    </button>

                    {q.remainingQty > 0 &&
                      !listing.unallocatedExpired &&
                      listing.status !== 'unclaimed' &&
                      listing.searchRadiusKm < 35 && (
                        <button
                          onClick={() => {
                            const res = expandRadiusManually(listing.id);
                            if (res.ok) {
                              onToast(`Expanded search radius to ${res.nextRadius} km.`, 'info');
                            } else {
                              onToast(res.message, 'warning');
                            }
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 cursor-pointer"
                        >
                          <Radar className="w-3.5 h-3.5" />
                          Expand Radius
                        </button>
                      )}

                    {!listing.unallocatedExpired &&
                      listing.status !== 'unclaimed' &&
                      listing.status !== 'collected' && (
                      <button
                        onClick={() => {
                          const res = testDoubleAllocationGuard(listing.id);
                          if (res && !res.ok) {
                            onToast(res.message, 'warning');
                          }
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-white hover:bg-rose-50 text-rose-700 border border-rose-200 cursor-pointer ml-auto"
                        title="Simulate claiming more than remaining meals to verify double-allocation protection"
                      >
                        <ShieldAlert className="w-3.5 h-3.5" />
                        Test Double-Alloc Guard
                      </button>
                    )}
                  </div>
                </Card>
              );
            })
          )}
        </div>

        {/* Notifications Sidebar */}
        <div className="space-y-4">
          <h2 className="text-base font-bold text-slate-900">
            Hotel Alerts & Acceptance Feed
          </h2>
          <Card className="divide-y divide-slate-100">
            {hotelNotifications.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                No notifications yet for {activeHotel.name}.
              </div>
            ) : (
              hotelNotifications.slice(0, 8).map((n) => (
                <div key={n.id} className="p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-900">
                      {n.title}
                    </span>
                    <span className="text-[11px] text-slate-400 shrink-0">
                      {formatDisplayTime(n.timestamp)}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                    {n.message}
                  </p>
                </div>
              ))
            )}
          </Card>
        </div>
      </div>

      {/* Modal: Create Surplus Listing */}
      <Modal
        open={showCreateModal}
        onClose={() => setShowCreateModal(false)}
        title="Add Expected Surplus Food"
        subtitle={`Listing from ${activeHotel.name}. Matching engine will immediately rank & notify nearby NGOs.`}
        maxWidth="max-w-xl"
      >
        <form onSubmit={handleCreateSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Food Description / Batch Title
            </label>
            <input
              required
              value={newForm.title}
              onChange={(e) => setNewForm({ ...newForm, title: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Food Category
              </label>
              <select
                value={newForm.foodCategory}
                onChange={(e) =>
                  setNewForm({ ...newForm, foodCategory: e.target.value })
                }
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
              >
                {FOOD_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Expected Quantity (Meals)
              </label>
              <input
                type="number"
                min={1}
                max={2000}
                required
                value={newForm.expectedQuantity}
                onChange={(e) =>
                  setNewForm({ ...newForm, expectedQuantity: e.target.value })
                }
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Prepared Time
              </label>
              <input
                type="time"
                value={newForm.preparedTime}
                onChange={(e) =>
                  setNewForm({ ...newForm, preparedTime: e.target.value })
                }
                className="w-full px-2.5 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Available From
              </label>
              <input
                type="time"
                value={newForm.availableFrom}
                onChange={(e) =>
                  setNewForm({ ...newForm, availableFrom: e.target.value })
                }
                className="w-full px-2.5 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Closing Time
              </label>
              <input
                type="time"
                value={newForm.closingTime}
                onChange={(e) =>
                  setNewForm({ ...newForm, closingTime: e.target.value })
                }
                className="w-full px-2.5 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Pickup Deadline
              </label>
              <input
                type="time"
                value={newForm.collectionDeadline}
                onChange={(e) =>
                  setNewForm({ ...newForm, collectionDeadline: e.target.value })
                }
                className="w-full px-2.5 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Pickup Location
            </label>
            <input
              required
              value={newForm.location}
              onChange={(e) => setNewForm({ ...newForm, location: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Packaging & Pickup Notes (Optional)
            </label>
            <input
              value={newForm.notes}
              onChange={(e) => setNewForm({ ...newForm, notes: e.target.value })}
              placeholder="e.g. Insulated steel cambros at service gate"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-semibold text-slate-700">
              Food Reference Photo for NGOs (Optional)
            </label>
            {newForm.photoUrl ? (
              <div className="flex items-center gap-3 p-2.5 rounded-xl border border-slate-200 bg-slate-50">
                <img
                  src={newForm.photoUrl}
                  alt="Uploaded surplus preview"
                  className="w-20 h-16 rounded-lg object-cover border border-slate-200 shrink-0"
                />
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-semibold text-slate-800">
                    Photo attached (visual reference only)
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Helps NGOs see food type and packaging. Never analyzed by AI.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setNewForm((prev) => ({ ...prev, photoUrl: '' }))}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-200 bg-white hover:bg-rose-50 text-rose-700 text-xs font-semibold cursor-pointer shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Remove
                </button>
              </div>
            ) : (
              <label className="flex items-center justify-center gap-2 p-3 rounded-xl border border-dashed border-slate-300 bg-slate-50/70 hover:bg-slate-100/70 text-xs font-medium text-slate-700 cursor-pointer transition-colors">
                <Camera className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>Upload photo of food trays / containers (visual preview for NGOs)</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handlePhotoSelect}
                  className="hidden"
                />
              </label>
            )}
          </div>

          <div className="bg-amber-50 border border-amber-200 rounded-xl p-3.5 space-y-2">
            <p className="text-xs font-bold text-amber-900">
              Independent Kitchen Food Safety Self-Check (Required)
            </p>
            <p className="text-[11px] text-amber-800">
              ShareAplate (FoodBridge AI) never certifies food safety from images. Kitchen staff must verify:
            </p>
            <label className="flex items-center gap-2 text-xs text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={newForm.hygienicStorage}
                onChange={(e) =>
                  setNewForm({ ...newForm, hygienicStorage: e.target.checked })
                }
              />
              Stored in clean, covered food-grade containers
            </label>
            <label className="flex items-center gap-2 text-xs text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={newForm.safeTemperature}
                onChange={(e) =>
                  setNewForm({ ...newForm, safeTemperature: e.target.checked })
                }
              />
              Held at safe holding temperature (&ge;60°C hot or &le;5°C chilled)
            </label>
            <label className="flex items-center gap-2 text-xs text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={newForm.independentlyCheckedByHotel}
                onChange={(e) =>
                  setNewForm({
                    ...newForm,
                    independentlyCheckedByHotel: e.target.checked,
                  })
                }
              />
              Kitchen duty manager verified batch freshness & allergens
            </label>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setShowCreateModal(false)}
              className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
            >
              Publish Surplus & Match NGOs
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal: Confirm Actual Quantity */}
      <Modal
        open={Boolean(confirmListing)}
        onClose={() => setConfirmListing(null)}
        title="Confirm Actual Available Quantity"
        subtitle={
          confirmListing
            ? `${confirmListing.title} · Expected: ${confirmListing.expectedQuantity} meals`
            : ''
        }
      >
        {confirmListing && (
          <form onSubmit={handleConfirmActualSubmit} className="space-y-4">
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700 space-y-1">
              {(() => {
                const q = getListingQuantities(confirmListing, state.allocations);
                return (
                  <>
                    <p>
                      Already Reserved by NGOs: <strong>{q.reservedQty} meals</strong>
                    </p>
                    <p>
                      Already Collected: <strong>{q.collectedQty} meals</strong>
                    </p>
                    <p className="text-slate-500">
                      NGOs cannot finalize pickup until you confirm actual kitchen availability.
                    </p>
                  </>
                );
              })()}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Actual Available Meals Confirmed in Kitchen
              </label>
              <input
                type="number"
                min={0}
                max={2000}
                required
                value={actualQtyInput}
                onChange={(e) => setActualQtyInput(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <label className="flex items-start gap-2 text-xs text-slate-700 cursor-pointer bg-amber-50 p-3 rounded-lg border border-amber-200">
              <input
                type="checkbox"
                className="mt-0.5"
                checked={actualSafetyOk}
                onChange={(e) => setActualSafetyOk(e.target.checked)}
              />
              <span>
                I confirm kitchen staff physically counted and inspected these meals for safe handover (independent of AI).
              </span>
            </label>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmListing(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
              >
                Confirm Actual Quantity
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Modal: AI Matching Inspector */}
      <Modal
        open={Boolean(inspectedListing && inspectionResult)}
        onClose={() => setInspectListingId(null)}
        title="Explainable NGO Matching Breakdown"
        subtitle={
          inspectedListing
            ? `${inspectedListing.title} · Current Radius: ${inspectedListing.searchRadiusKm} km · Remaining: ${inspectionResult?.quantities.remainingQty} meals`
            : ''
        }
        maxWidth="max-w-3xl"
      >
        {inspectedListing && inspectionResult && (
          <div className="space-y-4">
            <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900">
              <strong>Rule-Based Scoring Formula (Transparent):</strong> Proximity (35 pts) + Food
              Category Match (25 pts) + Remaining Capacity Fit (25 pts) + Unmet Daily Need (15 pts).
              Not a black-box ML model.
            </div>

            {inspectionResult.split.plan.length > 0 && (
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                <p className="text-xs font-bold text-slate-900 mb-2">
                  Recommended Multi-NGO Allocation Split for Remaining{' '}
                  {inspectionResult.quantities.remainingQty} Meals:
                </p>
                <div className="flex flex-wrap gap-2">
                  {inspectionResult.split.plan.map((p) => (
                    <span
                      key={p.ngoId}
                      className="text-xs px-2.5 py-1 rounded-lg bg-white border border-emerald-200 text-emerald-800 font-medium"
                    >
                      {p.ngoName}: <strong>{p.suggestedMeals} meals</strong> ({p.distanceKm} km)
                    </span>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-2.5">
              {inspectionResult.allCandidates.map((c) => (
                <div
                  key={c.ngoId}
                  className={`p-3.5 rounded-xl border ${
                    c.eligible
                      ? 'bg-white border-slate-200'
                      : 'bg-slate-50 border-slate-200/70 opacity-85'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-sm font-bold text-slate-900">
                        {c.ngoName}{' '}
                        <span className="text-xs font-normal text-slate-500">
                          ({c.ngoNeighborhood} · {c.distanceKm} km)
                        </span>
                      </p>
                      <div className="flex flex-wrap gap-1.5 mt-1">
                        {c.reasons.map((r, i) => (
                          <span
                            key={i}
                            className="text-[11px] px-2 py-0.5 rounded bg-slate-100 text-slate-700"
                          >
                            {r}
                          </span>
                        ))}
                      </div>
                    </div>
                    <div className="text-right">
                      <span className="text-lg font-extrabold text-emerald-700 tabular-nums">
                        {c.totalScore}
                      </span>
                      <span className="text-xs text-slate-400">/100</span>
                      {c.ineligibleReason ? (
                        <p className="text-[11px] font-medium text-amber-700 mt-0.5">
                          {c.ineligibleReason}
                        </p>
                      ) : (
                        <p className="text-[11px] font-semibold text-emerald-700 mt-0.5">
                          Eligible (up to {c.recommendedAllocation} meals)
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="mt-2 grid grid-cols-4 gap-2 text-[11px] text-slate-600 pt-2 border-t border-slate-100">
                    <span>Proximity: {c.breakdown.proximity}/35</span>
                    <span>Preference: {c.breakdown.preference}/25</span>
                    <span>Capacity: {c.breakdown.capacityFit}/25</span>
                    <span>Daily Need: {c.breakdown.dailyNeed}/15</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </Modal>

      {/* Modal: Edit Hotel Profile */}
      <Modal
        open={showProfileModal}
        onClose={() => setShowProfileModal(false)}
        title="Manage Hotel / Donor Profile"
      >
        <form onSubmit={handleSaveProfile} className="space-y-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Hotel Name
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
                Area Zone (for Distance Matching)
              </label>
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
                Closing Time
              </label>
              <input
                type="time"
                value={profileForm.closingTime}
                onChange={(e) =>
                  setProfileForm({ ...profileForm, closingTime: e.target.value })
                }
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Pickup Address
            </label>
            <input
              required
              value={profileForm.address}
              onChange={(e) =>
                setProfileForm({ ...profileForm, address: e.target.value })
              }
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Contact Person
              </label>
              <input
                required
                value={profileForm.contactName}
                onChange={(e) =>
                  setProfileForm({ ...profileForm, contactName: e.target.value })
                }
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Typical Daily Surplus (Meals)
              </label>
              <input
                type="number"
                min={10}
                value={profileForm.typicalDailySurplus}
                onChange={(e) =>
                  setProfileForm({
                    ...profileForm,
                    typicalDailySurplus: e.target.value,
                  })
                }
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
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
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Primary Surplus Categories
            </label>
            <div className="flex flex-wrap gap-2">
              {FOOD_CATEGORIES.map((cat) => {
                const cats = profileForm.primaryCategories || [];
                const active = cats.includes(cat);
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() =>
                      setProfileForm({
                        ...profileForm,
                        primaryCategories: active
                          ? cats.filter((c) => c !== cat)
                          : [...cats, cat],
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
              Save Profile
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal: Register New Hotel */}
      <Modal
        open={showRegisterModal}
        onClose={() => setShowRegisterModal(false)}
        title="Register New Hotel / Food Donor"
      >
        <form onSubmit={handleRegisterHotel} className="space-y-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Hotel / Restaurant Name
            </label>
            <input
              required
              placeholder="e.g. Lakefront Regency Kitchen"
              value={regForm.name}
              onChange={(e) => setRegForm({ ...regForm, name: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Area Zone (for Distance Matching)
              </label>
              <select
                value={
                  CITY_ZONES.find(
                    (z) =>
                      z.coordinates.lat === regForm.coordinates?.lat &&
                      z.coordinates.lng === regForm.coordinates?.lng
                  )?.name || CITY_ZONES[0].name
                }
                onChange={(e) => {
                  const zone = CITY_ZONES.find((z) => z.name === e.target.value);
                  if (zone) {
                    setRegForm({
                      ...regForm,
                      neighborhood: zone.name.replace(/\s*\(.*\)$/, ''),
                      coordinates: zone.coordinates,
                    });
                  }
                }}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              >
                {CITY_ZONES.map((z) => (
                  <option key={z.name} value={z.name}>
                    {z.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Closing Time
              </label>
              <input
                type="time"
                value={regForm.closingTime}
                onChange={(e) =>
                  setRegForm({ ...regForm, closingTime: e.target.value })
                }
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Street Address
            </label>
            <input
              required
              placeholder="e.g. 24 11th Main Road, Jayanagar"
              value={regForm.address}
              onChange={(e) => setRegForm({ ...regForm, address: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Contact Name
              </label>
              <input
                required
                placeholder="Duty Manager"
                value={regForm.contactName}
                onChange={(e) =>
                  setRegForm({ ...regForm, contactName: e.target.value })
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
                placeholder="+91 98450 00000"
                value={regForm.phone}
                onChange={(e) => setRegForm({ ...regForm, phone: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Primary Surplus Categories
            </label>
            <div className="flex flex-wrap gap-2">
              {FOOD_CATEGORIES.map((cat) => {
                const active = regForm.primaryCategories.includes(cat);
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() =>
                      setRegForm({
                        ...regForm,
                        primaryCategories: active
                          ? regForm.primaryCategories.filter((c) => c !== cat)
                          : [...regForm.primaryCategories, cat],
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
              onClick={() => setShowRegisterModal(false)}
              className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
            >
              Register & Switch Account
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
