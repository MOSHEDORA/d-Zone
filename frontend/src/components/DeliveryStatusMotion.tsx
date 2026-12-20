import {
  Bike,
  Briefcase,
  CheckCircle2,
  Clock,
  Package,
  Radio,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Store,
  Truck,
  Wrench,
  XCircle,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type { DeliveryDispatchStage, UserRole } from '../types';

export type StatusTone = 'active' | 'warning' | 'success' | 'danger' | 'neutral';
export type StatusIconMode = 'truck' | 'bike' | 'package' | 'radar' | 'check' | 'clock' | 'danger' | 'none';

export interface TimelineStepItem {
  key: string;
  label: string;
  stamp?: string | null;
}

const ROLE_META: Record<
  UserRole,
  {
    title: string;
    subtitle: string;
    accent: string;
    icon: typeof ShoppingBag;
  }
> = {
  buyer: {
    title: 'Buy Products',
    subtitle: 'Storefront, instant search & local shops',
    accent: 'from-[#9E1B32] to-[#C92A49]',
    icon: ShoppingBag,
  },
  service_buyer: {
    title: 'Services',
    subtitle: 'Verified nearby technicians & booking',
    accent: 'from-[#C25E00] to-[#EA580C]',
    icon: Sparkles,
  },
  seller: {
    title: 'Sale Products',
    subtitle: 'Inventory, orders & instant dispatch',
    accent: 'from-[#047857] to-[#10B981]',
    icon: Store,
  },
  service_supplier: {
    title: 'Sale Services',
    subtitle: 'Live nearby alerts & delivery boy desk',
    accent: 'from-[#0369A1] to-[#0891B2]',
    icon: Wrench,
  },
  employee: {
    title: 'Employee Portal',
    subtitle: 'Support, delivery desk & KYC operations',
    accent: 'from-[#4338CA] to-[#6366F1]',
    icon: Briefcase,
  },
  admin: {
    title: 'Admin Console',
    subtitle: 'Platform governance & live telemetry',
    accent: 'from-[#171514] to-[#4A453F]',
    icon: ShieldCheck,
  },
};

/**
 * Full-screen app startup splash reveal with GPU-composited motion.
 */
export function AppStartupSplash({ visible }: { visible: boolean }) {
  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          key="dzone-app-splash"
          initial={{ opacity: 1 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, scale: 1.03 }}
          transition={{ duration: 0.42, ease: [0.16, 1, 0.3, 1] }}
          className="fixed inset-0 z-[90] flex flex-col items-center justify-center bg-[#171514] text-white overflow-hidden select-none pointer-events-auto"
          aria-label="Starting D-Zone Marketplace"
        >
          {/* Ambient radial glow orbs */}
          <motion.div
            aria-hidden="true"
            animate={{ scale: [1, 1.16, 1], opacity: [0.22, 0.38, 0.22] }}
            transition={{ duration: 2.4, repeat: Infinity, ease: 'easeInOut' }}
            className="absolute -top-24 -left-24 w-80 h-80 rounded-full bg-[#9E1B32] blur-[90px]"
          />
          <motion.div
            aria-hidden="true"
            animate={{ scale: [1, 1.2, 1], opacity: [0.15, 0.28, 0.15] }}
            transition={{ duration: 2.8, repeat: Infinity, ease: 'easeInOut' }}
            className="absolute -bottom-24 -right-24 w-80 h-80 rounded-full bg-[#E8D5B0] blur-[96px]"
          />

          <div className="relative z-10 flex flex-col items-center px-6 text-center">
            <motion.div
              initial={{ scale: 0.72, opacity: 0, rotate: -10 }}
              animate={{ scale: 1, opacity: 1, rotate: 0 }}
              transition={{ type: 'spring', stiffness: 260, damping: 20 }}
              className="w-16 h-16 rounded-2xl bg-gradient-to-br from-[#9E1B32] to-[#C92A49] shadow-2xl border border-white/20 flex items-center justify-center mb-5"
            >
              <ShoppingBag className="w-8 h-8 text-white" />
            </motion.div>

            <motion.h1
              initial={{ opacity: 0, y: 14, letterSpacing: '0.32em' }}
              animate={{ opacity: 1, y: 0, letterSpacing: '0.18em' }}
              transition={{ duration: 0.48, delay: 0.1, ease: [0.16, 1, 0.3, 1] }}
              className="font-serif text-2xl sm:text-4xl lg:text-5xl font-semibold text-white"
            >
              D-ZONE
            </motion.h1>

            <motion.p
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.42, delay: 0.22, ease: [0.16, 1, 0.3, 1] }}
              className="mt-2.5 text-[11px] sm:text-xs uppercase tracking-[0.22em] text-[#E8D5B0]"
            >
              Marketplace · Services · Instant Delivery
            </motion.p>

            <div className="mt-7 w-44 h-1 rounded-full bg-white/15 overflow-hidden">
              <motion.div
                initial={{ scaleX: 0 }}
                animate={{ scaleX: 1 }}
                transition={{ duration: 0.72, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
                className="h-full w-full origin-left bg-gradient-to-r from-[#9E1B32] via-[#E8D5B0] to-white delivery-bar-shimmer"
              />
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/**
 * Crisp animated overlay shown briefly when moving from one role/workspace to another.
 */
export function RoleSwitchTransitionOverlay({ targetRole }: { targetRole: UserRole | null }) {
  const meta = targetRole ? ROLE_META[targetRole] : null;
  const Icon = meta?.icon || ShoppingBag;

  return (
    <AnimatePresence>
      {targetRole && meta && (
        <motion.div
          key={`role-switch-${targetRole}`}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-[75] pointer-events-none flex items-center justify-center bg-[#FAF9F7]/75 backdrop-blur-sm px-4"
        >
          <motion.div
            initial={{ opacity: 0, y: 18, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -14, scale: 0.96 }}
            transition={{ type: 'spring', stiffness: 340, damping: 26 }}
            className="bg-white border border-[#E7E3DC] shadow-2xl px-7 py-6 flex flex-col items-center text-center max-w-xs w-full"
          >
            <motion.div
              initial={{ scale: 0.75, rotate: -8 }}
              animate={{ scale: 1, rotate: 0 }}
              transition={{ type: 'spring', stiffness: 360, damping: 18 }}
              className={`w-12 h-12 rounded-xl bg-gradient-to-br ${meta.accent} text-white flex items-center justify-center shadow-md mb-3.5`}
            >
              <Icon className="w-6 h-6" />
            </motion.div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#9E1B32]">
              Switching Mode
            </p>
            <h2 className="font-serif text-2xl font-semibold text-[#171514] mt-0.5">
              {meta.title}
            </h2>
            <p className="text-xs text-[#6A625A] mt-1">{meta.subtitle}</p>
            <div className="mt-4 w-full h-1 bg-[#EAE5DD] overflow-hidden">
              <motion.div
                initial={{ scaleX: 0 }}
                animate={{ scaleX: 1 }}
                transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
                className="h-full w-full origin-left bg-[#9E1B32] delivery-bar-shimmer"
              />
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/**
 * Animated delivery/order status label with live pulsing/motion indicator on transitions.
 */
export function AnimatedStatusBadge({
  status,
  label,
  tone,
  iconMode = 'truck',
  className = '',
  bordered = false,
}: {
  status: string;
  label: string;
  tone?: StatusTone;
  iconMode?: StatusIconMode;
  className?: string;
  bordered?: boolean;
}) {
  const s = (status || '').toLowerCase();
  const resolvedTone: StatusTone =
    tone ||
    (s === 'delivered' ||
    s === 'completed' ||
    s === 'resolved' ||
    s === 'accepted' ||
    s === 'verified' ||
    s === 'closed_returned'
      ? 'success'
      : s === 'cancelled' ||
          s === 'rejected' ||
          s === 'declined' ||
          s === 'escalated' ||
          s === 'closed_cancelled'
        ? 'danger'
        : s === 'picked' ||
            s === 'picked_up' ||
            s === 'searching' ||
            s === 'ready_for_pickup' ||
            s === 'waiting_customer' ||
            s === 'returning_to_seller' ||
            s === 'returned_to_seller'
          ? 'warning'
          : s === 'shipped' ||
              s === 'taken' ||
              s === 'out_for_delivery' ||
              s === 'handed_to_hub' ||
              s === 'in_transit_hub' ||
              s === 'at_dest_hub' ||
              s === 'hub_out_for_delivery' ||
              s === 'en_route' ||
              s === 'in_progress' ||
              s === 'packed' ||
              s === 'replacement_packed' ||
              s === 'replacement_out_for_delivery' ||
              s === 'confirmed' ||
              s === 'claimed'
            ? 'active'
            : 'neutral');

  const isInTransit =
    s === 'shipped' ||
    s === 'taken' ||
    s === 'out_for_delivery' ||
    s === 'handed_to_hub' ||
    s === 'in_transit_hub' ||
    s === 'at_dest_hub' ||
    s === 'hub_out_for_delivery' ||
    s === 'en_route' ||
    s === 'replacement_out_for_delivery' ||
    s === 'returning_to_seller';

  const isLivePulse =
    resolvedTone === 'active' ||
    resolvedTone === 'warning' ||
    s === 'searching' ||
    s === 'placed';

  const colorClasses =
    resolvedTone === 'success'
      ? bordered
        ? 'border-[#16A34A]/35 bg-[#16A34A]/10 text-[#16A34A]'
        : 'text-[#16A34A]'
      : resolvedTone === 'danger'
        ? bordered
          ? 'border-[#DC2626]/35 bg-[#DC2626]/10 text-[#DC2626]'
          : 'text-[#DC2626]'
        : resolvedTone === 'warning'
          ? bordered
            ? 'border-[#D97706]/35 bg-[#D97706]/10 text-[#B45309]'
            : 'text-[#B45309]'
          : resolvedTone === 'active'
            ? bordered
              ? 'border-[#9E1B32]/30 bg-[#9E1B32]/8 text-[#9E1B32]'
              : 'text-[#9E1B32]'
            : bordered
              ? 'border-[#E2DCD2] bg-[#FAF9F7] text-[#171514]'
              : 'text-[#171514]';

  const renderIcon = () => {
    if (iconMode === 'none') return null;
    if (resolvedTone === 'success') {
      return (
        <motion.span
          initial={{ scale: 0.6 }}
          animate={{ scale: 1 }}
          transition={{ type: 'spring', stiffness: 420, damping: 18 }}
          className="inline-flex shrink-0"
        >
          <CheckCircle2 className="w-3.5 h-3.5" />
        </motion.span>
      );
    }
    if (resolvedTone === 'danger') {
      return <XCircle className="w-3.5 h-3.5 shrink-0" />;
    }
    if (iconMode === 'radar' || s === 'searching') {
      return (
        <motion.span
          animate={{ scale: [1, 1.18, 1] }}
          transition={{ duration: 1.4, repeat: Infinity, ease: 'easeInOut' }}
          className="inline-flex shrink-0"
        >
          <Radio className="w-3.5 h-3.5" />
        </motion.span>
      );
    }
    if (iconMode === 'bike' || (iconMode === 'truck' && isInTransit)) {
      const IconComp = iconMode === 'bike' ? Bike : Truck;
      return (
        <motion.span
          animate={
            isInTransit
              ? { x: [0, 3, 0], y: [0, -1, 0] }
              : { scale: [1, 1.08, 1] }
          }
          transition={{ duration: isInTransit ? 1.2 : 1.8, repeat: Infinity, ease: 'easeInOut' }}
          className="inline-flex shrink-0"
        >
          <IconComp className="w-3.5 h-3.5" />
        </motion.span>
      );
    }
    if (iconMode === 'package' || s === 'packed' || s === 'ready_for_pickup' || s === 'picked') {
      return (
        <motion.span
          animate={isLivePulse ? { y: [0, -1.5, 0] } : undefined}
          transition={{ duration: 1.6, repeat: Infinity, ease: 'easeInOut' }}
          className="inline-flex shrink-0"
        >
          <Package className="w-3.5 h-3.5" />
        </motion.span>
      );
    }
    return <Clock className="w-3.5 h-3.5 shrink-0" />;
  };

  return (
    <motion.span
      key={`${status}-${label}`}
      initial={{ opacity: 0.55, y: 3, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
      className={`inline-flex items-center gap-1.5 font-semibold ${
        bordered ? 'px-2.5 py-1 border text-xs' : ''
      } ${colorClasses} ${className}`}
    >
      {isLivePulse && (
        <span className="relative flex h-2 w-2 shrink-0" aria-hidden="true">
          <span
            className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-70 ${
              resolvedTone === 'warning' ? 'bg-[#D97706]' : 'bg-[#9E1B32]'
            }`}
          />
          <span
            className={`relative inline-flex rounded-full h-2 w-2 ${
              resolvedTone === 'warning' ? 'bg-[#D97706]' : 'bg-[#9E1B32]'
            }`}
          />
        </span>
      )}
      {renderIcon()}
      <span>{label}</span>
    </motion.span>
  );
}

/**
 * Animated multi-stage delivery/service timeline with spring fills, active shimmer, and rider/stage marker.
 */
export function AnimatedDeliveryTimeline({
  steps,
  activeIndex,
  completed = false,
  className = '',
}: {
  steps: readonly TimelineStepItem[];
  activeIndex: number;
  completed?: boolean;
  className?: string;
}) {
  return (
    <div
      className={`grid gap-1.5 sm:gap-2 ${className}`}
      style={{ gridTemplateColumns: `repeat(${Math.max(1, steps.length)}, minmax(0, 1fr))` }}
    >
      {steps.map((st, idx) => {
        const reached = idx <= activeIndex;
        const isCurrent = idx === activeIndex && !completed;
        return (
          <div key={st.key} className="space-y-1.5 min-w-0">
            <div className="relative h-1.5 w-full bg-[#EAE5DD] rounded-full overflow-hidden">
              <motion.div
                initial={{ scaleX: 0 }}
                animate={{ scaleX: reached ? 1 : 0 }}
                transition={{
                  duration: 0.46,
                  delay: idx * 0.05,
                  ease: [0.16, 1, 0.3, 1],
                }}
                className={`h-full w-full origin-left ${
                  completed
                    ? 'bg-[#16A34A]'
                    : isCurrent
                      ? 'bg-[#9E1B32] delivery-bar-shimmer'
                      : 'bg-[#9E1B32]'
                }`}
              />
            </div>

            <div className="flex items-center gap-1 min-w-0">
              {isCurrent && (
                <motion.span
                  animate={{ scale: [1, 1.35, 1], opacity: [0.7, 1, 0.7] }}
                  transition={{ duration: 1.3, repeat: Infinity, ease: 'easeInOut' }}
                  className="w-1.5 h-1.5 rounded-full bg-[#9E1B32] shrink-0"
                  aria-hidden="true"
                />
              )}
              <p
                className={`text-[10px] sm:text-[11px] capitalize truncate ${
                  reached
                    ? isCurrent
                      ? 'text-[#9E1B32] font-semibold'
                      : 'text-[#171514] font-medium'
                    : 'text-[#9B9389]'
                }`}
              >
                {st.label}
              </p>
            </div>

            {st.stamp && (
              <p className="text-[10px] font-mono tabular-nums text-[#8A8178] truncate">
                {st.stamp}
              </p>
            )}
          </div>
        );
      })}
    </div>
  );
}

/**
 * Animated live Delivery Boy handover banner used in Buyer & Seller order cards.
 */
export function AnimatedRiderBanner({
  stage,
  riderName,
  stageText,
  note,
}: {
  stage: DeliveryDispatchStage;
  riderName?: string | null;
  stageText: string;
  note?: string | null;
}) {
  const isOut =
    stage === 'taken' ||
    stage === 'handed_to_hub' ||
    stage === 'in_transit_hub' ||
    stage === 'at_dest_hub' ||
    stage === 'hub_out_for_delivery' ||
    stage === 'returning_to_seller';
  const isDone = stage === 'delivered' || stage === 'closed_cancelled' || stage === 'closed_returned';

  return (
    <motion.div
      key={`${stage}-${stageText}`}
      initial={{ opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
      className={`mt-2 px-2.5 py-1.5 border text-xs inline-flex flex-wrap items-center gap-1.5 ${
        isDone
          ? 'bg-emerald-50/70 border-emerald-200 text-emerald-900'
          : isOut
            ? 'bg-[#FFF5F7] border-[#F2CDD6] text-[#171514]'
            : 'bg-[#FAF9F7] border-[#EFECE6] text-[#4A453F]'
      }`}
    >
      <motion.span
        animate={
          isOut
            ? { x: [0, 4, 0], y: [0, -1.5, 0] }
            : !isDone
              ? { scale: [1, 1.12, 1] }
              : { scale: 1 }
        }
        transition={{ duration: isOut ? 1.1 : 1.8, repeat: isDone ? 0 : Infinity, ease: 'easeInOut' }}
        className={`inline-flex shrink-0 ${isDone ? 'text-[#16A34A]' : 'text-[#9E1B32]'}`}
      >
        {isDone ? <CheckCircle2 className="w-3.5 h-3.5" /> : <Bike className="w-3.5 h-3.5" />}
      </motion.span>
      <span>
        Delivery Boy:{' '}
        <strong>{riderName || 'Assigned at Seller Hub'}</strong>
        {' · '}
        <span className={isOut ? 'font-semibold text-[#9E1B32]' : isDone ? 'font-semibold text-[#16A34A]' : ''}>
          {stageText}
        </span>
        {note ? ` · ${note}` : ''}
      </span>
    </motion.div>
  );
}
