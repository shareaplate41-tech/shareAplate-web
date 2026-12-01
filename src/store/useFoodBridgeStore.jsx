import React, { createContext, useContext, useEffect, useState, useCallback, useRef } from 'react';
import { minutesToTimeString } from '../engine/geo.js';

const TOKEN_KEY = 'shareaplate_auth_token';
const FoodBridgeContext = createContext(null);

const EMPTY_STATE = {
  simMinutes: 20 * 60 + 15,
  hotels: [],
  ngos: [],
  listings: [],
  offers: [],
  allocations: [],
  notifications: [],
  engineLogs: [],
};

async function apiRequest(path, { method = 'GET', body, token } = {}) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(path, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  let data = {};
  try {
    data = await res.json();
  } catch {
    data = { ok: false, message: 'Unexpected server response.' };
  }
  if (!res.ok && data.ok !== false) {
    data.ok = false;
  }
  return { status: res.status, ...data };
}

export function FoodBridgeProvider({ children }) {
  const [token, setToken] = useState(() => {
    try {
      return localStorage.getItem(TOKEN_KEY) || '';
    } catch {
      return '';
    }
  });
  const [user, setUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(Boolean(token));
  const [state, setState] = useState(EMPTY_STATE);
  const [publicStats, setPublicStats] = useState({
    partnerHotels: 6,
    verifiedNgos: 6,
    totalCollectedMeals: 0,
    totalReservedMeals: 0,
    demoAccounts: [],
  });

  const tokenRef = useRef(token);
  tokenRef.current = token;

  const fetchPublicStats = useCallback(async () => {
    try {
      const res = await apiRequest('/api/public/stats');
      if (res.status === 200) {
        setPublicStats(res);
      }
    } catch {
      // Ignore transient network errors
    }
  }, []);

  const refreshState = useCallback(async (activeToken = tokenRef.current) => {
    if (!activeToken) return null;
    try {
      const res = await apiRequest('/api/state', { token: activeToken });
      if (res.status === 401) {
        localStorage.removeItem(TOKEN_KEY);
        setToken('');
        setUser(null);
        setState(EMPTY_STATE);
        return null;
      }
      if (res.ok && res.state) {
        setState(res.state);
        if (res.user) setUser(res.user);
        return res.state;
      }
    } catch {
      // Ignore transient polling errors
    }
    return null;
  }, []);

  // Initial load: fetch public stats & restore authenticated session if token exists
  useEffect(() => {
    fetchPublicStats();
    if (!token) {
      setAuthLoading(false);
      return;
    }
    let cancelled = false;
    (async () => {
      await refreshState(token);
      if (!cancelled) setAuthLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [token, fetchPublicStats, refreshState]);

  // Live background sync across devices every 3 seconds when signed in
  useEffect(() => {
    if (!token) return;
    const id = setInterval(() => {
      refreshState(token);
    }, 3000);
    return () => clearInterval(id);
  }, [token, refreshState]);

  const applySession = useCallback(async (newToken, newUser) => {
    try {
      localStorage.setItem(TOKEN_KEY, newToken);
    } catch {}
    tokenRef.current = newToken;
    setToken(newToken);
    await refreshState(newToken);
    setUser(newUser);
  }, [refreshState]);

  const login = useCallback(async (email, password) => {
    const res = await apiRequest('/api/auth/login', {
      method: 'POST',
      body: { email, password },
    });
    if (res.ok && res.token) {
      await applySession(res.token, res.user);
    }
    return res;
  }, [applySession]);

  const registerHotelAccount = useCallback(async (payload) => {
    const res = await apiRequest('/api/auth/register/hotel', {
      method: 'POST',
      body: payload,
    });
    if (res.ok && res.token) {
      await applySession(res.token, res.user);
      fetchPublicStats();
    }
    return res;
  }, [applySession, fetchPublicStats]);

  const registerNgoAccount = useCallback(async (payload) => {
    const res = await apiRequest('/api/auth/register/ngo', {
      method: 'POST',
      body: payload,
    });
    if (res.ok && res.token) {
      await applySession(res.token, res.user);
      fetchPublicStats();
    }
    return res;
  }, [applySession, fetchPublicStats]);

  const logout = useCallback(() => {
    try {
      localStorage.removeItem(TOKEN_KEY);
    } catch {}
    tokenRef.current = '';
    setToken('');
    setUser(null);
    setState(EMPTY_STATE);
    fetchPublicStats();
  }, [fetchPublicStats]);

  const updateHotelProfile = useCallback(async (_hotelId, patch) => {
    const res = await apiRequest('/api/hotel/profile', {
      method: 'PATCH',
      token: tokenRef.current,
      body: patch,
    });
    if (res.ok && res.state) setState(res.state);
    return res;
  }, []);

  const createSurplusListing = useCallback(async (listingInput) => {
    const res = await apiRequest('/api/hotel/listings', {
      method: 'POST',
      token: tokenRef.current,
      body: listingInput,
    });
    if (res.ok && res.state) {
      setState(res.state);
      fetchPublicStats();
    }
    return res;
  }, [fetchPublicStats]);

  const confirmActualQuantity = useCallback(async (listingId, actualQuantity, safetyChecklist) => {
    const res = await apiRequest(`/api/hotel/listings/${listingId}/confirm-actual`, {
      method: 'POST',
      token: tokenRef.current,
      body: { actualQuantity, safetyChecklist },
    });
    if (res.ok && res.state) setState(res.state);
    return res;
  }, []);

  const expandRadiusManually = useCallback(async (listingId) => {
    const res = await apiRequest(`/api/hotel/listings/${listingId}/expand-radius`, {
      method: 'POST',
      token: tokenRef.current,
    });
    if (res.ok && res.state) setState(res.state);
    return res;
  }, []);

  const updateNgoProfile = useCallback(async (_ngoId, patch) => {
    const res = await apiRequest('/api/ngo/profile', {
      method: 'PATCH',
      token: tokenRef.current,
      body: patch,
    });
    if (res.ok && res.state) setState(res.state);
    return res;
  }, []);

  const respondToOffer = useCallback(async (offerId, action, options = {}) => {
    const res = await apiRequest(`/api/ngo/offers/${offerId}/respond`, {
      method: 'POST',
      token: tokenRef.current,
      body: { action, ...options },
    });
    if (res.state) {
      setState(res.state);
      fetchPublicStats();
    }
    return res;
  }, [fetchPublicStats]);

  const confirmCollection = useCallback(async (allocationId, safetyInspection) => {
    const res = await apiRequest(`/api/ngo/allocations/${allocationId}/collect`, {
      method: 'POST',
      token: tokenRef.current,
      body: { safetyInspection },
    });
    if (res.ok && res.state) {
      setState(res.state);
      fetchPublicStats();
    }
    return res;
  }, [fetchPublicStats]);

  const updatePickupLocation = useCallback(async (allocationId, payload) => {
    const res = await apiRequest(`/api/ngo/allocations/${allocationId}/location`, {
      method: 'POST',
      token: tokenRef.current,
      body: payload,
    });
    if (res.ok && res.state) setState(res.state);
    return res;
  }, []);

  const markNotificationRead = useCallback(async (notifId) => {
    const res = await apiRequest(`/api/notifications/${notifId}/read`, {
      method: 'POST',
      token: tokenRef.current,
    });
    if (res.ok && res.state) setState(res.state);
  }, []);

  const markAllNotificationsRead = useCallback(async () => {
    const res = await apiRequest('/api/notifications/read-all', {
      method: 'POST',
      token: tokenRef.current,
    });
    if (res.ok && res.state) setState(res.state);
  }, []);

  const advanceSimulationTime = useCallback(async (deltaMinutes = 15) => {
    const res = await apiRequest('/api/admin/advance-time', {
      method: 'POST',
      token: tokenRef.current,
      body: { deltaMinutes },
    });
    if (res.ok && res.state) {
      setState(res.state);
      fetchPublicStats();
    }
    return res;
  }, [fetchPublicStats]);

  const resetToSeed = useCallback(async () => {
    const res = await apiRequest('/api/admin/reset-demo', {
      method: 'POST',
      token: tokenRef.current,
    });
    if (res.ok && res.state) {
      setState(res.state);
      fetchPublicStats();
    }
    return res;
  }, [fetchPublicStats]);

  const testDoubleAllocationGuard = useCallback(async (listingId) => {
    const res = await apiRequest(`/api/admin/test-conflict/${listingId}`, {
      method: 'POST',
      token: tokenRef.current,
    });
    if (res.state) setState(res.state);
    return res;
  }, []);

  const simTimeStr = minutesToTimeString(state.simMinutes);

  const value = {
    token,
    user,
    authLoading,
    state,
    publicStats,
    simTimeStr,
    login,
    registerHotelAccount,
    registerNgoAccount,
    logout,
    refreshState,
    updateHotelProfile,
    createSurplusListing,
    confirmActualQuantity,
    expandRadiusManually,
    updateNgoProfile,
    respondToOffer,
    confirmCollection,
    updatePickupLocation,
    markNotificationRead,
    markAllNotificationsRead,
    advanceSimulationTime,
    resetToSeed,
    testDoubleAllocationGuard,
  };

  return (
    <FoodBridgeContext.Provider value={value}>
      {children}
    </FoodBridgeContext.Provider>
  );
}

export function useFoodBridgeStore() {
  const ctx = useContext(FoodBridgeContext);
  if (!ctx) throw new Error('useFoodBridgeStore must be used inside FoodBridgeProvider');
  return ctx;
}
