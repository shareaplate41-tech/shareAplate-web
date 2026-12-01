/**
 * Notification & Reminder Engine
 * Builds human-readable, auditable notifications for Hotels, NGOs, and Admin.
 */

export function createNotification({
  targetRole, // 'hotel' | 'ngo' | 'admin' | 'all'
  targetEntityId = null,
  type, // 'offer' | 'acceptance' | 'partial' | 'rejection' | 'redistribution' | 'radius_expanded' | 'reminder' | 'deadline_approaching' | 'unclaimed' | 'actual_confirmed' | 'conflict' | 'collected'
  severity = 'info', // 'info' | 'success' | 'warning' | 'danger'
  title,
  message,
  listingId = null,
  timestamp,
}) {
  return {
    id: `notif-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    targetRole,
    targetEntityId,
    type,
    severity,
    title,
    message,
    listingId,
    timestamp,
    read: false,
  };
}

export function filterNotificationsForView(notifications, role, entityId = null) {
  return notifications.filter((n) => {
    if (role === 'admin') return true;
    if (n.targetRole === 'all') return true;
    if (n.targetRole !== role) return false;
    if (entityId && n.targetEntityId && n.targetEntityId !== entityId) return false;
    return true;
  });
}
