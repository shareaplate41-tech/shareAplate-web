import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  MessageSquare,
  X,
  Send,
  CheckCircle2,
  XCircle,
  Sparkles,
  Bot,
} from 'lucide-react';
import { getListingQuantities } from '../../engine/allocationEngine.js';
import {
  buildProactiveOfferMessage,
  parseAssistantCommand,
} from '../../engine/assistantEngine.js';

export function AssistantWidget({ store, onToast }) {
  const { user, state, respondToOffer, confirmActualQuantity } = store;
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [messages, setMessages] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);

  const seenOfferIdsRef = useRef(new Set());
  const seenNotifIdsRef = useRef(new Set());
  const lastUserIdRef = useRef(null);
  const scrollEndRef = useRef(null);

  const pendingNgoOffers = useMemo(() => {
    if (!user || user.role !== 'ngo') return [];
    return state.offers.filter(
      (o) => o.ngoId === user.entityId && o.status === 'pending'
    );
  }, [state.offers, user]);

  // Reset conversation when authenticated user changes
  useEffect(() => {
    if (!user) {
      setMessages([]);
      setUnreadCount(0);
      seenOfferIdsRef.current = new Set();
      seenNotifIdsRef.current = new Set();
      lastUserIdRef.current = null;
      return;
    }

    if (lastUserIdRef.current !== user.id) {
      lastUserIdRef.current = user.id;
      seenOfferIdsRef.current = new Set();
      seenNotifIdsRef.current = new Set();

      const greeting =
        user.role === 'ngo'
          ? `Hello ${user.displayName}! I notify you automatically whenever a nearby hotel has surplus food so you can accept or decline right here.`
          : user.role === 'hotel'
          ? `Hello ${user.displayName}! I track NGO acceptances and actual-quantity confirmations for your surplus batches.`
          : `Operations Assistant ready. Ask "summary" for a live platform snapshot.`;

      setMessages([
        {
          id: `greet-${user.id}`,
          sender: 'assistant',
          text: greeting,
          kind: 'info',
        },
      ]);
      setUnreadCount(0);
    }
  }, [user]);

  // Proactively notify NGO when pending offers arrive
  useEffect(() => {
    if (!user || user.role !== 'ngo') return;
    const newAlerts = [];

    pendingNgoOffers.forEach((offer) => {
      if (seenOfferIdsRef.current.has(offer.id)) return;
      seenOfferIdsRef.current.add(offer.id);
      const listing = state.listings.find((l) => l.id === offer.listingId);
      const hotel = state.hotels.find((h) => h.id === offer.hotelId);
      if (!listing) return;
      const q = getListingQuantities(listing, state.allocations);
      if (q.remainingQty <= 0) return;

      newAlerts.push({
        ...buildProactiveOfferMessage({
          offer,
          listing,
          hotel,
          remainingQty: q.remainingQty,
        }),
        photoUrl: listing.photoUrl || null,
      });
    });

    if (newAlerts.length > 0) {
      setMessages((prev) => [...prev, ...newAlerts]);
      if (!open) {
        setUnreadCount((c) => c + newAlerts.length);
      }
    }
  }, [user, pendingNgoOffers, state.listings, state.hotels, state.allocations, open]);

  // Proactively notify Hotel on new NGO acceptances/collections
  useEffect(() => {
    if (!user || user.role !== 'hotel') return;
    const fresh = [];
    state.notifications.slice(0, 5).forEach((n) => {
      if (seenNotifIdsRef.current.has(n.id)) return;
      seenNotifIdsRef.current.add(n.id);
      if (['acceptance', 'partial', 'rejection', 'collected'].includes(n.type)) {
        fresh.push({
          id: `hotel-n-${n.id}`,
          sender: 'assistant',
          text: `${n.title}: ${n.message}`,
          kind: 'hotel_alert',
        });
      }
    });
    if (fresh.length > 0) {
      setMessages((prev) => [...prev, ...fresh]);
      if (!open) setUnreadCount((c) => c + fresh.length);
    }
  }, [user, state.notifications, open]);

  useEffect(() => {
    if (open) {
      setUnreadCount(0);
      scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [open, messages.length]);

  if (!user) return null;

  const appendMessage = (msg) => {
    setMessages((prev) => [...prev, { id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`, ...msg }]);
  };

  const handleOfferAction = async (offerId, action, quantity = null) => {
    if (busy) return;
    setBusy(true);
    const res = await respondToOffer(
      offerId,
      action,
      action === 'reject'
        ? { rejectionReason: 'Declined via ShareAplate Assistant' }
        : quantity !== null
        ? { quantity }
        : {}
    );
    setBusy(false);

    if (!res?.ok) {
      appendMessage({
        sender: 'assistant',
        text: res?.message || 'Could not update this offer.',
        kind: 'error',
      });
      onToast?.(res?.message || 'Action blocked.', 'warning');
      return;
    }

    const offer = state.offers.find((o) => o.id === offerId);
    const listing = offer ? state.listings.find((l) => l.id === offer.listingId) : null;
    const hotel = offer ? state.hotels.find((h) => h.id === offer.hotelId) : null;

    if (action === 'reject') {
      appendMessage({
        sender: 'assistant',
        text: `Offer declined. I have notified ${hotel?.name || 'the hotel'} and automatically triggered redistribution to the next matched NGO.`,
        kind: 'info',
      });
      onToast?.('Offer declined. Redistribution started.', 'info');
    } else {
      appendMessage({
        sender: 'assistant',
        text: `Confirmed! Reserved ${res.allocation?.quantity || quantity} meals from ${hotel?.name || 'the hotel'}. Pickup at ${listing?.location || 'donor address'} before ${listing?.collectionDeadline || 'deadline'}.`,
        kind: 'success',
      });
      onToast?.(`Reserved ${res.allocation?.quantity || quantity} meals!`, 'success');
    }
  };

  const runTextCommand = async (rawText) => {
    const trimmed = rawText.trim();
    if (!trimmed || busy) return;
    appendMessage({ sender: 'user', text: trimmed });
    setInput('');

    const parsed = parseAssistantCommand({
      inputText: trimmed,
      user,
      state,
    });

    if (parsed.type === 'action_respond_offer') {
      await handleOfferAction(parsed.offerId, parsed.action, parsed.quantity);
      return;
    }

    if (parsed.type === 'action_confirm_actual') {
      setBusy(true);
      const res = await confirmActualQuantity(parsed.listingId, parsed.actualQuantity, {
        hygienicStorage: true,
        safeTemperature: true,
        labelledAllergens: true,
        independentlyCheckedByHotel: true,
      });
      setBusy(false);
      if (res?.ok) {
        appendMessage({
          sender: 'assistant',
          text: `Confirmed ${parsed.actualQuantity} actual meals for "${parsed.listingTitle}". Reserved NGOs have been notified that pickup is cleared.`,
          kind: 'success',
        });
        onToast?.(`Confirmed ${parsed.actualQuantity} actual meals!`, 'success');
      } else {
        appendMessage({
          sender: 'assistant',
          text: res?.message || 'Unable to confirm actual quantity.',
          kind: 'error',
        });
      }
      return;
    }

    appendMessage({
      sender: 'assistant',
      text: parsed.text,
      offerId: parsed.offerId || null,
      kind: 'info',
    });
  };

  const quickChips =
    user.role === 'ngo'
      ? ['Show active offers', 'My capacity', 'Confirmed pickups']
      : user.role === 'hotel'
      ? ['Status', 'Confirm actual']
      : ['Platform summary'];

  const activeBadge =
    user.role === 'ngo'
      ? Math.max(unreadCount, pendingNgoOffers.length)
      : unreadCount;

  return (
    <div className="fixed bottom-4 right-4 z-40 flex flex-col items-end">
      {open && (
        <div className="mb-3 w-[calc(100vw-2rem)] sm:w-96 h-[500px] max-h-[75vh] bg-white rounded-2xl border border-slate-200 shadow-2xl flex flex-col overflow-hidden">
          {/* Header */}
          <div className="px-4 py-3 bg-emerald-900 text-white flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-emerald-500/20 border border-emerald-400/30 flex items-center justify-center">
                <Bot className="w-4 h-4 text-emerald-300" />
              </div>
              <div>
                <h3 className="text-xs font-bold flex items-center gap-1.5">
                  ShareAplate Assistant
                  <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-emerald-800 text-emerald-200">
                    Rule-Based
                  </span>
                </h3>
                <p className="text-[10px] text-emerald-200">
                  {user.role === 'ngo'
                    ? 'Live hotel surplus alerts & quick order actions'
                    : user.role === 'hotel'
                    ? 'Kitchen pickup & NGO reservation assistant'
                    : 'Operations summary assistant'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="p-1 rounded-lg text-emerald-200 hover:text-white hover:bg-white/10 cursor-pointer"
              aria-label="Close assistant"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Messages */}
          <div className="flex-1 overflow-y-auto p-3.5 space-y-3 bg-slate-50">
            {messages.map((m) => {
              const isUser = m.sender === 'user';
              const liveOffer = m.offerId
                ? state.offers.find((o) => o.id === m.offerId)
                : null;
              const liveListing = liveOffer
                ? state.listings.find((l) => l.id === liveOffer.listingId)
                : null;
              const liveQ = liveListing
                ? getListingQuantities(liveListing, state.allocations)
                : null;
              const offerStillPending = liveOffer?.status === 'pending' && (liveQ?.remainingQty || 0) > 0;
              const suggestedNow = offerStillPending
                ? Math.min(liveOffer.suggestedQuantity, liveQ.remainingQty)
                : 0;
              const halfQty = Math.max(1, Math.floor(suggestedNow / 2));

              return (
                <div
                  key={m.id}
                  className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-line shadow-2xs ${
                      isUser
                        ? 'bg-emerald-600 text-white rounded-br-sm'
                        : m.kind === 'error'
                        ? 'bg-rose-50 text-rose-900 border border-rose-200 rounded-bl-sm'
                        : m.kind === 'success'
                        ? 'bg-emerald-50 text-emerald-950 border border-emerald-200 rounded-bl-sm'
                        : 'bg-white text-slate-800 border border-slate-200 rounded-bl-sm'
                    }`}
                  >
                    {m.photoUrl && (
                      <img
                        src={m.photoUrl}
                        alt="Food preview"
                        className="w-full h-24 object-cover rounded-lg mb-2 border border-slate-200"
                      />
                    )}
                    <p>{m.text}</p>

                    {user.role === 'ngo' && offerStillPending && (
                      <div className="mt-2.5 pt-2 border-t border-slate-100 flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleOfferAction(liveOffer.id, 'accept', suggestedNow)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold cursor-pointer"
                        >
                          <CheckCircle2 className="w-3 h-3" />
                          Accept ({suggestedNow})
                        </button>
                        {suggestedNow >= 2 && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleOfferAction(liveOffer.id, 'partial', halfQty)}
                            className="px-2.5 py-1 rounded-lg bg-sky-50 hover:bg-sky-100 text-sky-800 border border-sky-200 text-[11px] font-semibold cursor-pointer"
                          >
                            Take {halfQty}
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleOfferAction(liveOffer.id, 'reject')}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white hover:bg-rose-50 text-rose-700 border border-rose-200 text-[11px] font-semibold cursor-pointer"
                        >
                          <XCircle className="w-3 h-3" />
                          Decline
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
            <div ref={scrollEndRef} />
          </div>

          {/* Quick Chips */}
          <div className="px-3 py-1.5 border-t border-slate-100 bg-white flex flex-wrap gap-1.5">
            {quickChips.map((chip) => (
              <button
                key={chip}
                type="button"
                onClick={() => runTextCommand(chip)}
                className="text-[11px] font-medium px-2.5 py-1 rounded-full bg-slate-100 hover:bg-emerald-50 text-slate-700 hover:text-emerald-800 cursor-pointer transition-colors"
              >
                {chip}
              </button>
            ))}
          </div>

          {/* Input */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              runTextCommand(input);
            }}
            className="p-2.5 border-t border-slate-200 bg-white flex items-center gap-2"
          >
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={
                user.role === 'ngo'
                  ? 'Type "accept 40", "decline", or "offers"...'
                  : 'Ask status or type command...'
              }
              className="flex-1 px-3 py-2 text-xs border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
            <button
              type="submit"
              disabled={busy || !input.trim()}
              className="p-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white cursor-pointer"
              aria-label="Send message"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      )}

      {/* Floating Launcher Button */}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="relative inline-flex items-center gap-2 px-4 py-3 rounded-full bg-emerald-700 hover:bg-emerald-800 text-white shadow-lg border border-emerald-500/40 text-xs font-bold cursor-pointer transition-transform hover:scale-[1.02]"
      >
        {open ? <X className="w-4 h-4" /> : <MessageSquare className="w-4 h-4" />}
        <span>ShareAplate Assistant</span>
        {!open && activeBadge > 0 && (
          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[10px] font-extrabold">
            <Sparkles className="w-2.5 h-2.5" />
            {activeBadge}
          </span>
        )}
      </button>
    </div>
  );
}
