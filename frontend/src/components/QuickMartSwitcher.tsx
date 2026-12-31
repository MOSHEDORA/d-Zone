import { useEffect, useState, type ComponentType } from 'react';
import {
  HeartHandshake,
  LayoutGrid,
  LineChart,
  Lock,
  Package,
  ShoppingBag,
  ShoppingBasket,
  Store,
  Tag,
  UtensilsCrossed,
  Wrench,
  HeartPulse,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type { AppView, StorefrontSection, UserRole } from '../types';
import { isFeatureActive, type FeatureAvailabilityPayload } from '../lib/featureClient';

interface QuickMartSwitcherProps {
  activeView: AppView;
  userRole: UserRole;
  storefrontSection: StorefrontSection;
  bagCount: number;
  ordersCount: number;
  reuseBadge?: number;
  volunteerBadge?: number;
  featureConfig: FeatureAvailabilityPayload;
  onSelectStorefrontSection: (section: StorefrontSection) => void;
  onOpenServices: () => void;
  onOpenClassifieds: () => void;
  onOpenVolunteer: () => void;
  onOpenPriceCompare: () => void;
  onOpenOrders: () => void;
  onOpenBag: () => void;
  onOpenRolePicker: () => void;
}

type MartTile = {
  id: string;
  title: string;
  subtitle: string;
  icon: ComponentType<{ className?: string }>;
  color: string;
  softBg: string;
  active: boolean;
  locked?: boolean;
  badge?: number;
  onClick: () => void;
};

/**
 * Floating quick mart switcher positioned directly above the DORA Agentic Helper
 * button, matching the mobile app's QuickTileSwitcher experience.
 */
export function QuickMartSwitcher({
  activeView,
  userRole,
  storefrontSection,
  bagCount,
  ordersCount,
  reuseBadge = 0,
  volunteerBadge = 0,
  featureConfig,
  onSelectStorefrontSection,
  onOpenServices,
  onOpenClassifieds,
  onOpenVolunteer,
  onOpenPriceCompare,
  onOpenOrders,
  onOpenBag,
  onOpenRolePicker,
}: QuickMartSwitcherProps) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  const tiles: MartTile[] = [
    {
      id: 'groceries',
      title: 'Groceries',
      subtitle: 'Kirana & daily staples',
      icon: ShoppingBasket,
      color: '#047857',
      softBg: '#EBF7F1',
      active: activeView === 'shop' && storefrontSection === 'groceries',
      locked: !isFeatureActive(featureConfig, 'kirana'),
      onClick: () => onSelectStorefrontSection('groceries'),
    },
    {
      id: 'marketplace',
      title: 'Marketplace',
      subtitle: 'Mobiles, fashion & more',
      icon: Store,
      color: '#A6153A',
      softBg: '#FBEAD9',
      active: activeView === 'shop' && storefrontSection === 'marketplace',
      locked: !isFeatureActive(featureConfig, 'marketplace'),
      onClick: () => onSelectStorefrontSection('marketplace'),
    },
    {
      id: 'food',
      title: 'Food & Dining',
      subtitle: 'Meals, biryani & snacks',
      icon: UtensilsCrossed,
      color: '#C2410C',
      softBg: '#FDEEE2',
      active: activeView === 'shop' && storefrontSection === 'food',
      locked: !isFeatureActive(featureConfig, 'food'),
      onClick: () => onSelectStorefrontSection('food'),
    },
    {
      id: 'pharmacy',
      title: 'Pharmacy',
      subtitle: 'Medicines & Rx upload',
      icon: HeartPulse,
      color: '#B81D4E',
      softBg: '#FCE8EE',
      active: activeView === 'shop' && storefrontSection === 'pharmacy',
      locked: !isFeatureActive(featureConfig, 'pharmacy'),
      onClick: () => onSelectStorefrontSection('pharmacy'),
    },
    {
      id: 'services',
      title: 'Services',
      subtitle: 'Home pros & repairs',
      icon: Wrench,
      color: '#1D4ED8',
      softBg: '#EEF4FF',
      active: activeView === 'services' || userRole === 'service_buyer',
      locked: !isFeatureActive(featureConfig, 'home_services'),
      onClick: onOpenServices,
    },
    {
      id: 'reuse',
      title: 'Old Products',
      subtitle: 'D-Zone ReUse Market',
      icon: Tag,
      color: '#0F766E',
      softBg: '#EBF7F6',
      active: activeView === 'classifieds',
      locked: !isFeatureActive(featureConfig, 'reuse'),
      badge: reuseBadge,
      onClick: onOpenClassifieds,
    },
    {
      id: 'volunteer',
      title: 'Volunteer & Care',
      subtitle: 'Blood, food & helpers',
      icon: HeartHandshake,
      color: '#9E1B32',
      softBg: '#FCE8EE',
      active: activeView === 'volunteer',
      locked: !isFeatureActive(featureConfig, 'volunteer'),
      badge: volunteerBadge,
      onClick: onOpenVolunteer,
    },
    {
      id: 'price-compare',
      title: 'Price Compare',
      subtitle: 'Amazon, Flipkart & Meesho',
      icon: LineChart,
      color: '#9F2089',
      softBg: '#FDF2FA',
      active: false,
      onClick: onOpenPriceCompare,
    },
    {
      id: 'orders',
      title: 'My Orders',
      subtitle: 'Track & manage orders',
      icon: Package,
      color: '#171514',
      softBg: '#FFF8F1',
      active: activeView === 'orders',
      badge: ordersCount,
      onClick: onOpenOrders,
    },
    {
      id: 'bag',
      title: 'Shopping Bag',
      subtitle: bagCount > 0 ? `${bagCount} item(s) in bag` : 'View checkout bag',
      icon: ShoppingBag,
      color: '#5C1226',
      softBg: '#FBEAD9',
      active: false,
      badge: bagCount,
      onClick: onOpenBag,
    },
  ];

  return (
    <>
      {/* Floating Quick Mart Menu Button directly above DORA Agentic Helper */}
      <motion.button
        type="button"
        onClick={() => setOpen((v) => !v)}
        whileHover={{ y: -2, scale: 1.05 }}
        whileTap={{ scale: 0.94 }}
        aria-label={open ? 'Close mart switcher menu' : 'Switch between marts'}
        title="Switch Mart (Pharmacy, Food, Volunteer & more)"
        className="fixed bottom-[calc(7.35rem+env(safe-area-inset-bottom,0px))] md:bottom-[4.75rem] right-3 sm:right-5 z-30 w-10 h-10 sm:w-11 sm:h-11 rounded-2xl bg-[#171514] hover:bg-[#9E1B32] text-[#E8D5B0] shadow-xl border border-[#D4AF6A]/75 inline-flex items-center justify-center transition-colors cursor-pointer"
      >
        {open ? <X className="w-5 h-5" /> : <LayoutGrid className="w-5 h-5" />}
      </motion.button>

      {/* Backdrop + Quick Mart Switcher Sheet / Popover */}
      <AnimatePresence>
        {open && (
          <>
            <motion.div
              key="mart-switcher-backdrop"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16 }}
              onClick={() => setOpen(false)}
              className="fixed inset-0 z-40 bg-black/35 backdrop-blur-[1px]"
              aria-hidden="true"
            />
            <motion.section
              key="mart-switcher-panel"
              initial={{ opacity: 0, y: 18, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 14, scale: 0.97 }}
              transition={{ type: 'spring', stiffness: 380, damping: 28 }}
              role="dialog"
              aria-label="Switch D-Zone World"
              className="fixed bottom-[calc(4.5rem+env(safe-area-inset-bottom,0px))] md:bottom-[8.25rem] left-3 right-3 sm:left-auto sm:right-5 z-50 sm:w-[392px] max-h-[75dvh] flex flex-col bg-[#FBF7F0] border border-[#D4AF6A]/80 rounded-2xl shadow-2xl overflow-hidden"
            >
              <div className="px-4 py-3 bg-[#171514] text-white flex items-center justify-between gap-3 border-b border-[#D4AF6A]/30">
                <div className="min-w-0">
                  <p className="text-[15px] font-serif font-semibold leading-tight text-[#F8F5EF]">
                    Switch D-Zone World
                  </p>
                  <p className="text-[11px] text-[#E8D5B0]/85">
                    Jump to any mart or hub in one click
                  </p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setOpen(false);
                      onOpenRolePicker();
                    }}
                    className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-[#9E1B32] text-[10.5px] font-semibold text-[#F8F5EF] inline-flex items-center gap-1 transition-colors cursor-pointer"
                  >
                    <LayoutGrid className="w-3 h-3" />
                    <span>All Worlds</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setOpen(false)}
                    aria-label="Close switcher"
                    className="p-1.5 rounded-lg text-white/75 hover:text-white hover:bg-white/10 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="p-3 overflow-y-auto grid grid-cols-2 gap-2.5">
                {tiles.map((t) => {
                  const Icon = t.icon;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => {
                        setOpen(false);
                        t.onClick();
                      }}
                      style={{
                        backgroundColor: t.active
                          ? t.color
                          : t.locked
                            ? '#FFF8EC'
                            : t.softBg,
                        borderColor: t.locked
                          ? '#D97706'
                          : t.active
                            ? t.color
                            : `${t.color}38`,
                      }}
                      className="relative group text-left rounded-xl px-2.5 py-2.5 border transition-all hover:shadow-md hover:-translate-y-0.5 flex items-center gap-2.5 cursor-pointer"
                    >
                      <div
                        style={{
                          backgroundColor: t.active
                            ? 'rgba(255,255,255,0.2)'
                            : t.locked
                              ? '#B45309'
                              : t.color,
                        }}
                        className="relative w-9 h-9 rounded-lg flex items-center justify-center shrink-0 text-white"
                      >
                        <Icon className="w-4 h-4" />
                        {t.locked ? (
                          <span className="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-[#92400E] border border-[#FCD34D] flex items-center justify-center">
                            <Lock className="w-2.5 h-2.5 text-[#FFFBEB]" />
                          </span>
                        ) : typeof t.badge === 'number' && t.badge > 0 ? (
                          <span className="absolute -top-1.5 -right-1.5 min-w-[16px] h-4 px-1 rounded-full bg-[#9E1B32] border border-white text-[9px] font-bold text-white inline-flex items-center justify-center">
                            {t.badge > 99 ? '99+' : t.badge}
                          </span>
                        ) : null}
                      </div>
                      <div className="min-w-0">
                        <p
                          className={`text-[12px] font-bold leading-tight truncate ${
                            t.active ? 'text-white' : 'text-[#171514]'
                          }`}
                        >
                          {t.title}
                        </p>
                        <p
                          className={`text-[10px] leading-tight truncate mt-0.5 ${
                            t.active
                              ? 'text-white/80'
                              : t.locked
                                ? 'text-[#92400E] font-medium'
                                : 'text-[#665E55]'
                          }`}
                        >
                          {t.locked ? 'Coming Soon' : t.subtitle}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </motion.section>
          </>
        )}
      </AnimatePresence>
    </>
  );
}
