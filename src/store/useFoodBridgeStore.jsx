import React, { createContext, useContext, useEffect, useState, useCallback, useRef } from 'react';
import { createSeedState } from '../data/seedData.js';
import { minutesToTimeString } from '../engine/geo.js';
import {
  parseStoredState,
  registerHotelAction,
  updateHotelProfileAction,
  registerNgoAction,
  updateNgoProfileAction,
  createSurplusListingAction,
  respondToOfferAction,
  confirmActualQuantityAction,
  confirmCollectionAction,
  expandRadiusManuallyAction,
  advanceSimulationTimeAction,
  testDoubleAllocationGuardAction,
} from './storeActions.js';

const STORAGE_KEY = 'shareaplate_state_v1';
const LEGACY_STORAGE_KEY = 'foodbridge_ai_state_v1';

const FoodBridgeContext = createContext(null);

function loadInitialState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY) || localStorage.getItem(LEGACY_STORAGE_KEY);
    return parseStoredState(raw);
  } catch {
    return createSeedState();
  }
}

export function FoodBridgeProvider({ children }) {
  const [state, setState] = useState(loadInitialState);
  const stateRef = useRef(state);

  useEffect(() => {
    stateRef.current = state;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota errors
    }
  }, [state]);

  const applyState = useCallback((nextState) => {
    stateRef.current = nextState;
    setState(nextState);
  }, []);

  const simTimeStr = minutesToTimeString(state.simMinutes);

  const resetToSeed = useCallback(() => {
    const fresh = createSeedState();
    applyState(fresh);
    return fresh;
  }, [applyState]);

  const registerHotel = useCallback((hotelInput) => {
    const res = registerHotelAction(stateRef.current, hotelInput);
    if (!res.ok) return null;
    applyState(res.state);
    return res.hotel;
  }, [applyState]);

  const updateHotelProfile = useCallback((hotelId, patch) => {
    applyState(updateHotelProfileAction(stateRef.current, hotelId, patch));
  }, [applyState]);

  const registerNgo = useCallback((ngoInput) => {
    const res = registerNgoAction(stateRef.current, ngoInput);
    if (!res.ok) return null;
    applyState(res.state);
    return res.ngo;
  }, [applyState]);

  const updateNgoProfile = useCallback((ngoId, patch) => {
    applyState(updateNgoProfileAction(stateRef.current, ngoId, patch));
  }, [applyState]);

  const createSurplusListing = useCallback((listingInput) => {
    const res = createSurplusListingAction(stateRef.current, listingInput);
    if (!res.ok) return null;
    applyState(res.state);
    return res.listingId;
  }, [applyState]);

  const respondToOffer = useCallback((offerId, action, options = {}) => {
    const res = respondToOfferAction(stateRef.current, offerId, action, options);
    if (res.state !== stateRef.current) applyState(res.state);
    return res;
  }, [applyState]);

  const confirmActualQuantity = useCallback((listingId, actualQuantity, safetyChecklist) => {
    const res = confirmActualQuantityAction(stateRef.current, listingId, actualQuantity, safetyChecklist);
    if (res.state !== stateRef.current) applyState(res.state);
    return res;
  }, [applyState]);

  const confirmCollection = useCallback((allocationId, safetyInspection) => {
    const res = confirmCollectionAction(stateRef.current, allocationId, safetyInspection);
    if (res.state !== stateRef.current) applyState(res.state);
    return res;
  }, [applyState]);

  const expandRadiusManually = useCallback((listingId) => {
    const res = expandRadiusManuallyAction(stateRef.current, listingId);
    if (res.state !== stateRef.current) applyState(res.state);
    return res;
  }, [applyState]);

  const advanceSimulationTime = useCallback((deltaMinutes = 15) => {
    applyState(advanceSimulationTimeAction(stateRef.current, deltaMinutes));
  }, [applyState]);

  const testDoubleAllocationGuard = useCallback((listingId) => {
    const res = testDoubleAllocationGuardAction(stateRef.current, listingId);
    if (res.state !== stateRef.current) applyState(res.state);
    return res;
  }, [applyState]);

  const markNotificationRead = useCallback((notifId) => {
    const prev = stateRef.current;
    applyState({
      ...prev,
      notifications: prev.notifications.map((n) =>
        n.id === notifId ? { ...n, read: true } : n
      ),
    });
  }, [applyState]);

  const markAllNotificationsRead = useCallback((role, entityId = null) => {
    const prev = stateRef.current;
    applyState({
      ...prev,
      notifications: prev.notifications.map((n) => {
        if (role === 'admin' || n.targetRole === 'all') return { ...n, read: true };
        if (n.targetRole === role && (!entityId || !n.targetEntityId || n.targetEntityId === entityId)) {
          return { ...n, read: true };
        }
        return n;
      }),
    });
  }, [applyState]);

  const value = {
    state,
    simTimeStr,
    resetToSeed,
    registerHotel,
    updateHotelProfile,
    registerNgo,
    updateNgoProfile,
    createSurplusListing,
    respondToOffer,
    confirmActualQuantity,
    confirmCollection,
    expandRadiusManually,
    advanceSimulationTime,
    testDoubleAllocationGuard,
    markNotificationRead,
    markAllNotificationsRead,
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
