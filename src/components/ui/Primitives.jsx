import React from 'react';
import { ShieldAlert, CheckCircle2, Clock, AlertTriangle, XCircle, Search } from 'lucide-react';

const STATUS_STYLES = {
  searching: {
    label: 'Searching NGOs',
    classes: 'bg-sky-50 text-sky-700 border-sky-200',
    Icon: Search,
  },
  partially_allocated: {
    label: 'Partially Allocated',
    classes: 'bg-amber-50 text-amber-800 border-amber-200',
    Icon: Clock,
  },
  fully_allocated: {
    label: 'Fully Reserved',
    classes: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    Icon: CheckCircle2,
  },
  collected: {
    label: 'Collected',
    classes: 'bg-teal-50 text-teal-800 border-teal-200',
    Icon: CheckCircle2,
  },
  unclaimed: {
    label: 'Unclaimed',
    classes: 'bg-rose-50 text-rose-700 border-rose-200',
    Icon: XCircle,
  },
  pending: {
    label: 'Pending Response',
    classes: 'bg-amber-50 text-amber-800 border-amber-200',
    Icon: Clock,
  },
  accepted: {
    label: 'Accepted',
    classes: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    Icon: CheckCircle2,
  },
  partial_accepted: {
    label: 'Partial Accepted',
    classes: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    Icon: CheckCircle2,
  },
  rejected: {
    label: 'Declined',
    classes: 'bg-rose-50 text-rose-700 border-rose-200',
    Icon: XCircle,
  },
  expired: {
    label: 'Expired',
    classes: 'bg-slate-100 text-slate-600 border-slate-200',
    Icon: AlertTriangle,
  },
  superseded: {
    label: 'Covered by Others',
    classes: 'bg-slate-100 text-slate-600 border-slate-200',
    Icon: CheckCircle2,
  },
  cancelled_shortfall: {
    label: 'Cancelled (Shortfall)',
    classes: 'bg-rose-50 text-rose-700 border-rose-200',
    Icon: AlertTriangle,
  },
};

export function StatusBadge({ status }) {
  const cfg = STATUS_STYLES[status] || {
    label: status,
    classes: 'bg-slate-100 text-slate-700 border-slate-200',
    Icon: Clock,
  };
  const Icon = cfg.Icon;
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium border ${cfg.classes}`}
    >
      <Icon className="w-3.5 h-3.5" />
      {cfg.label}
    </span>
  );
}

export function Card({ children, className = '' }) {
  return (
    <div
      className={`bg-white rounded-xl border border-slate-200/90 shadow-xs ${className}`}
    >
      {children}
    </div>
  );
}

export function StatCard({ title, value, subtitle, icon: Icon, accent = 'emerald' }) {
  const accents = {
    emerald: 'bg-emerald-50 text-emerald-600 border-emerald-100',
    sky: 'bg-sky-50 text-sky-600 border-sky-100',
    amber: 'bg-amber-50 text-amber-600 border-amber-100',
    rose: 'bg-rose-50 text-rose-600 border-rose-100',
    slate: 'bg-slate-100 text-slate-700 border-slate-200',
  };
  return (
    <Card className="p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            {title}
          </p>
          <p className="mt-1.5 text-2xl font-bold text-slate-900 tabular-nums">
            {value}
          </p>
          {subtitle && (
            <p className="mt-1 text-xs text-slate-500">{subtitle}</p>
          )}
        </div>
        {Icon && (
          <div className={`p-2.5 rounded-lg border ${accents[accent] || accents.emerald}`}>
            <Icon className="w-5 h-5" />
          </div>
        )}
      </div>
    </Card>
  );
}

export function AllocationProgressBar({ expectedQty, actualQty, actualConfirmed, reservedQty, collectedQty, remainingQty }) {
  const total = Math.max(actualConfirmed ? actualQty : expectedQty, 1);
  const collectedPct = Math.min(100, Math.round((collectedQty / total) * 100));
  const reservedPct = Math.min(100 - collectedPct, Math.round((reservedQty / total) * 100));

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-xs text-slate-600">
        <span>
          <strong className="text-slate-900">{collectedQty}</strong> collected ·{' '}
          <strong className="text-emerald-700">{reservedQty}</strong> reserved ·{' '}
          <strong className="text-amber-700">{remainingQty}</strong> open
        </span>
        <span className="font-medium text-slate-700">
          {actualConfirmed ? `${actualQty} actual` : `${expectedQty} expected`}
        </span>
      </div>
      <div className="h-2.5 w-full bg-slate-100 rounded-full overflow-hidden flex border border-slate-200/70">
        {collectedPct > 0 && (
          <div
            className="bg-teal-600 h-full transition-all duration-300"
            style={{ width: `${collectedPct}%` }}
            title={`Collected: ${collectedQty}`}
          />
        )}
        {reservedPct > 0 && (
          <div
            className="bg-emerald-400 h-full transition-all duration-300"
            style={{ width: `${reservedPct}%` }}
            title={`Reserved: ${reservedQty}`}
          />
        )}
      </div>
    </div>
  );
}

export function SafetyDisclaimerBanner({ compact = false }) {
  return (
    <div
      className={`flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50/80 text-amber-900 ${
        compact ? 'p-2.5 text-xs' : 'p-3.5 text-sm'
      }`}
    >
      <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
      <div>
        <span className="font-semibold">Independent Food Safety Rule:</span> Food safety,
        temperature, and edibility must be independently verified by donor and receiving NGO staff.
        ShareAplate (FoodBridge AI) coordinates logistics only and never uses AI or images to certify food as safe.
      </div>
    </div>
  );
}

export function EmptyState({ icon: Icon, title, description, action }) {
  return (
    <div className="text-center py-12 px-6 bg-white rounded-xl border border-dashed border-slate-300">
      {Icon && (
        <div className="mx-auto w-11 h-11 rounded-full bg-slate-100 flex items-center justify-center text-slate-500 mb-3">
          <Icon className="w-5 h-5" />
        </div>
      )}
      <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
      <p className="mt-1 text-sm text-slate-500 max-w-md mx-auto">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Modal({ open, onClose, title, subtitle, children, maxWidth = 'max-w-lg' }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs">
      <div className={`bg-white rounded-2xl border border-slate-200 shadow-xl w-full ${maxWidth} max-h-[90vh] flex flex-col overflow-hidden`}>
        <div className="px-6 py-4 border-b border-slate-100 flex items-start justify-between gap-4">
          <div>
            <h3 className="text-lg font-bold text-slate-900">{title}</h3>
            {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-700 p-1 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
            aria-label="Close modal"
          >
            <XCircle className="w-5 h-5" />
          </button>
        </div>
        <div className="p-6 overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}
