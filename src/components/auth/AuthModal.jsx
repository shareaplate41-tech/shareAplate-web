import React, { useState, useEffect } from 'react';
import { Building2, HeartHandshake, Shield, LogIn, UserPlus, Sparkles, Navigation } from 'lucide-react';
import { Modal } from '../ui/Primitives.jsx';
import { CITY_ZONES, FOOD_CATEGORIES, getCurrentGpsCoordinates } from '../../engine/geo.js';

export function AuthModal({
  open,
  onClose,
  initialMode = 'login', // 'login' | 'register-hotel' | 'register-ngo'
  initialRoleHint = 'hotel',
  store,
  onToast,
}) {
  const [mode, setMode] = useState(initialMode);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (open) {
      setMode(initialMode);
      setErrorMsg('');
    }
  }, [open, initialMode]);

  // Login form
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  // Hotel registration form
  const [hotelForm, setHotelForm] = useState({
    email: '',
    password: '',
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

  // NGO registration form
  const [ngoForm, setNgoForm] = useState({
    email: '',
    password: '',
    name: '',
    neighborhood: CITY_ZONES[0].name,
    address: '',
    contactName: '',
    phone: '',
    dailyCapacity: 100,
    dailyRequirement: 85,
    foodPreferences: ['Prepared Meals', 'Bakery & Bread'],
    coordinates: CITY_ZONES[0].coordinates,
  });

  const handleLogin = async (e) => {
    e.preventDefault();
    setBusy(true);
    setErrorMsg('');
    const res = await store.login(email, password);
    setBusy(false);
    if (!res.ok) {
      setErrorMsg(res.message || 'Sign in failed.');
      return;
    }
    onToast(`Signed in as ${res.user.displayName}`, 'success');
    onClose();
  };

  const handleQuickDemoSignIn = async (demoEmail) => {
    setBusy(true);
    setErrorMsg('');
    const res = await store.login(demoEmail, 'shareaplate123');
    setBusy(false);
    if (!res.ok) {
      setErrorMsg(res.message || 'Sign in failed.');
      return;
    }
    onToast(`Signed in as ${res.user.displayName}`, 'success');
    onClose();
  };

  const handleRegisterHotel = async (e) => {
    e.preventDefault();
    setBusy(true);
    setErrorMsg('');
    const res = await store.registerHotelAccount(hotelForm);
    setBusy(false);
    if (!res.ok) {
      setErrorMsg(res.message || 'Registration failed.');
      return;
    }
    onToast(`Welcome to ShareAplate, ${res.user.displayName}!`, 'success');
    onClose();
  };

  const handleRegisterNgo = async (e) => {
    e.preventDefault();
    setBusy(true);
    setErrorMsg('');
    const res = await store.registerNgoAccount(ngoForm);
    setBusy(false);
    if (!res.ok) {
      setErrorMsg(res.message || 'Registration failed.');
      return;
    }
    onToast(`Welcome to ShareAplate, ${res.user.displayName}!`, 'success');
    onClose();
  };

  const quickAccounts = [
    { email: 'hotel-a@shareaplate.org', label: 'Hotel A — Grand Horizon', role: 'hotel' },
    { email: 'hotel-3@shareaplate.org', label: 'Artisan Hearth Bakery', role: 'hotel' },
    { email: 'ngo-a@shareaplate.org', label: 'NGO A — Hope Kitchen Relief', role: 'ngo' },
    { email: 'ngo-b@shareaplate.org', label: 'NGO B — City Shelter', role: 'ngo' },
    { email: 'ngo-c@shareaplate.org', label: 'Sunrise Community Trust', role: 'ngo' },
    { email: 'admin@shareaplate.org', label: 'Operations Admin', role: 'admin' },
  ];

  const sortedQuickAccounts = [...quickAccounts].sort((a, b) =>
    a.role === initialRoleHint ? -1 : b.role === initialRoleHint ? 1 : 0
  );

  const toggleCategory = (list, cat) =>
    list.includes(cat) ? list.filter((c) => c !== cat) : [...list, cat];

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="ShareAplate Partner Access"
      subtitle="Sign in to your Hotel, NGO, or Operations Admin portal — or register a new organization."
      maxWidth="max-w-xl"
    >
      <div className="space-y-4">
        {/* Mode Switcher */}
        <div className="grid grid-cols-3 gap-1.5 bg-slate-100 p-1 rounded-xl border border-slate-200">
          <button
            type="button"
            onClick={() => { setMode('login'); setErrorMsg(''); }}
            className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
              mode === 'login' ? 'bg-white text-emerald-700 shadow-xs' : 'text-slate-600'
            }`}
          >
            <LogIn className="w-3.5 h-3.5" />
            Sign In
          </button>
          <button
            type="button"
            onClick={() => { setMode('register-hotel'); setErrorMsg(''); }}
            className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
              mode === 'register-hotel' ? 'bg-white text-emerald-700 shadow-xs' : 'text-slate-600'
            }`}
          >
            <Building2 className="w-3.5 h-3.5" />
            Register Hotel
          </button>
          <button
            type="button"
            onClick={() => { setMode('register-ngo'); setErrorMsg(''); }}
            className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
              mode === 'register-ngo' ? 'bg-white text-sky-700 shadow-xs' : 'text-slate-600'
            }`}
          >
            <HeartHandshake className="w-3.5 h-3.5" />
            Register NGO
          </button>
        </div>

        {errorMsg && (
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-medium text-rose-800">
            {errorMsg}
          </div>
        )}

        {mode === 'login' && (
          <div className="space-y-4">
            <form onSubmit={handleLogin} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Organization Email
                </label>
                <input
                  type="email"
                  required
                  placeholder="e.g. hotel-a@shareaplate.org"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Password
                </label>
                <input
                  type="password"
                  required
                  placeholder="Enter your password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-bold cursor-pointer"
              >
                {busy ? 'Signing in...' : 'Sign In to Portal'}
              </button>
            </form>

            <div className="pt-3 border-t border-slate-200 space-y-2">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
                Partner Test Accounts (1-Click Sign In · Password: shareaplate123)
              </p>
              <div className="grid sm:grid-cols-2 gap-2">
                {sortedQuickAccounts.map((acc) => (
                  <button
                    key={acc.email}
                    type="button"
                    disabled={busy}
                    onClick={() => handleQuickDemoSignIn(acc.email)}
                    className="flex items-center gap-2 p-2.5 rounded-xl border border-slate-200 hover:border-emerald-300 hover:bg-emerald-50/40 text-left text-xs cursor-pointer transition-colors"
                  >
                    {acc.role === 'hotel' ? (
                      <Building2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    ) : acc.role === 'ngo' ? (
                      <HeartHandshake className="w-4 h-4 text-sky-600 shrink-0" />
                    ) : (
                      <Shield className="w-4 h-4 text-teal-700 shrink-0" />
                    )}
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-900 truncate">{acc.label}</p>
                      <p className="text-[10px] text-slate-500 truncate">{acc.email}</p>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {mode === 'register-hotel' && (
          <form onSubmit={handleRegisterHotel} className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Work Email
                </label>
                <input
                  type="email"
                  required
                  placeholder="kitchen@yourhotel.com"
                  value={hotelForm.email}
                  onChange={(e) => setHotelForm({ ...hotelForm, email: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Password (min 6 chars)
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={hotelForm.password}
                  onChange={(e) => setHotelForm({ ...hotelForm, password: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Hotel / Restaurant Name
              </label>
              <input
                required
                placeholder="e.g. Lakefront Regency Kitchen"
                value={hotelForm.name}
                onChange={(e) => setHotelForm({ ...hotelForm, name: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-semibold text-slate-700">
                    Area Zone
                  </label>
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        const coords = await getCurrentGpsCoordinates();
                        setHotelForm((prev) => ({ ...prev, coordinates: coords }));
                        onToast(`GPS locked: ${coords.lat}, ${coords.lng}`, 'success');
                      } catch (err) {
                        onToast(err.message, 'warning');
                      }
                    }}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 hover:underline cursor-pointer"
                  >
                    <Navigation className="w-3 h-3" />
                    Use Current GPS
                  </button>
                </div>
                <select
                  value={
                    CITY_ZONES.find(
                      (z) =>
                        z.coordinates.lat === hotelForm.coordinates?.lat &&
                        z.coordinates.lng === hotelForm.coordinates?.lng
                    )?.name || ''
                  }
                  onChange={(e) => {
                    const zone = CITY_ZONES.find((z) => z.name === e.target.value);
                    if (zone) {
                      setHotelForm({
                        ...hotelForm,
                        neighborhood: zone.name.replace(/\s*\(.*\)$/, ''),
                        coordinates: zone.coordinates,
                      });
                    }
                  }}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                >
                  <option value="">Custom GPS ({hotelForm.coordinates.lat}, {hotelForm.coordinates.lng})</option>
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
                  value={hotelForm.closingTime}
                  onChange={(e) => setHotelForm({ ...hotelForm, closingTime: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Pickup Street Address
              </label>
              <input
                required
                placeholder="e.g. 24 11th Main Road, Indiranagar"
                value={hotelForm.address}
                onChange={(e) => setHotelForm({ ...hotelForm, address: e.target.value })}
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
                  value={hotelForm.contactName}
                  onChange={(e) => setHotelForm({ ...hotelForm, contactName: e.target.value })}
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
                  value={hotelForm.phone}
                  onChange={(e) => setHotelForm({ ...hotelForm, phone: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Primary Surplus Categories
              </label>
              <div className="flex flex-wrap gap-1.5">
                {FOOD_CATEGORIES.map((cat) => {
                  const active = hotelForm.primaryCategories.includes(cat);
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() =>
                        setHotelForm({
                          ...hotelForm,
                          primaryCategories: toggleCategory(hotelForm.primaryCategories, cat),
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
            <button
              type="submit"
              disabled={busy}
              className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-bold cursor-pointer flex items-center justify-center gap-1.5"
            >
              <UserPlus className="w-4 h-4" />
              {busy ? 'Creating Account...' : 'Create Hotel Account & Enter Portal'}
            </button>
          </form>
        )}

        {mode === 'register-ngo' && (
          <form onSubmit={handleRegisterNgo} className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Organization Email
                </label>
                <input
                  type="email"
                  required
                  placeholder="dispatch@yourngo.org"
                  value={ngoForm.email}
                  onChange={(e) => setNgoForm({ ...ngoForm, email: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Password (min 6 chars)
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={ngoForm.password}
                  onChange={(e) => setNgoForm({ ...ngoForm, password: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                NGO / Relief Organization Name
              </label>
              <input
                required
                placeholder="e.g. Compassionate Plates Foundation"
                value={ngoForm.name}
                onChange={(e) => setNgoForm({ ...ngoForm, name: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-semibold text-slate-700">
                    Area Zone
                  </label>
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        const coords = await getCurrentGpsCoordinates();
                        setNgoForm((prev) => ({ ...prev, coordinates: coords }));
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
                        z.coordinates.lat === ngoForm.coordinates?.lat &&
                        z.coordinates.lng === ngoForm.coordinates?.lng
                    )?.name || ''
                  }
                  onChange={(e) => {
                    const zone = CITY_ZONES.find((z) => z.name === e.target.value);
                    if (zone) {
                      setNgoForm({
                        ...ngoForm,
                        neighborhood: zone.name.replace(/\s*\(.*\)$/, ''),
                        coordinates: zone.coordinates,
                      });
                    }
                  }}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                >
                  <option value="">Custom GPS ({ngoForm.coordinates.lat}, {ngoForm.coordinates.lng})</option>
                  {CITY_ZONES.map((z) => (
                    <option key={z.name} value={z.name}>
                      {z.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Coordinator Name
                </label>
                <input
                  required
                  placeholder="Coordinator"
                  value={ngoForm.contactName}
                  onChange={(e) => setNgoForm({ ...ngoForm, contactName: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Receiving Address
                </label>
                <input
                  required
                  placeholder="Street address"
                  value={ngoForm.address}
                  onChange={(e) => setNgoForm({ ...ngoForm, address: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Phone
                </label>
                <input
                  required
                  placeholder="+91 99001 00000"
                  value={ngoForm.phone}
                  onChange={(e) => setNgoForm({ ...ngoForm, phone: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Daily Receiving Capacity
                </label>
                <input
                  type="number"
                  min={10}
                  value={ngoForm.dailyCapacity}
                  onChange={(e) => setNgoForm({ ...ngoForm, dailyCapacity: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Daily Meal Requirement
                </label>
                <input
                  type="number"
                  min={10}
                  value={ngoForm.dailyRequirement}
                  onChange={(e) => setNgoForm({ ...ngoForm, dailyRequirement: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Food Preferences
              </label>
              <div className="flex flex-wrap gap-1.5">
                {FOOD_CATEGORIES.map((cat) => {
                  const active = ngoForm.foodPreferences.includes(cat);
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() =>
                        setNgoForm({
                          ...ngoForm,
                          foodPreferences: toggleCategory(ngoForm.foodPreferences, cat),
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
            <button
              type="submit"
              disabled={busy}
              className="w-full py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 disabled:opacity-60 text-white text-xs font-bold cursor-pointer flex items-center justify-center gap-1.5"
            >
              <UserPlus className="w-4 h-4" />
              {busy ? 'Creating Account...' : 'Create NGO Account & Enter Portal'}
            </button>
          </form>
        )}
      </div>
    </Modal>
  );
}
