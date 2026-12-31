import React from 'react';
import { motion } from 'motion/react';
import {
  ArrowLeftRight,
  HeartHandshake,
  HeartPulse,
  LayoutGrid,
  LogIn,
  Menu,
  ShoppingBag,
  ShoppingBasket,
  Tag,
  UtensilsCrossed,
  Wrench,
} from 'lucide-react';
import type { AppView, StorefrontSection, UserRole } from '../types';
import { GlossyScrollSheen } from './GlossySurface';

interface NavbarProps {
  userRole: UserRole;
  activeView: AppView;
  storefrontSection: StorefrontSection;
  bagCount: number;
  classifiedsUnreadCount?: number;
  volunteerUnreadCount?: number;
  featureStatusMap?: Record<string, 'ACTIVE' | 'COMING_SOON' | 'HIDDEN'>;
  isSignedIn: boolean;
  choosingRole: boolean;
  showSidebarToggle: boolean;
  sidebarOpen?: boolean;
  onToggleSidebar: () => void;
  onSelectStorefrontSection: (section: StorefrontSection) => void;
  onSelectServices: () => void;
  onSelectClassifieds: () => void;
  onSelectVolunteer: () => void;
  onOpenBag: () => void;
  onOpenAuth: () => void;
  onGoHome: () => void;
  onOpenRolePicker: () => void;
}

const ROLE_LABELS: Record<UserRole, string> = {
  buyer: 'Buy Products',
  service_buyer: 'Services',
  seller: 'Sale Products',
  service_supplier: 'Sale Services',
  employee: 'Employee Portal',
  admin: 'Admin Console',
};

const STOREFRONT_SECTION_TABS: readonly {
  id: StorefrontSection;
  label: string;
  shortLabel: string;
  icon: typeof LayoutGrid;
  dotColor: string;
  activeText: string;
  barColor: string;
}[] = [
  {
    id: 'marketplace',
    label: 'Marketplace',
    shortLabel: 'Shop',
    icon: LayoutGrid,
    dotColor: '#9E1B32',
    activeText: '#161311',
    barColor: '#9E1B32',
  },
  {
    id: 'groceries',
    label: 'Groceries & Kirana',
    shortLabel: 'Kirana',
    icon: ShoppingBasket,
    dotColor: '#047857',
    activeText: '#047857',
    barColor: '#047857',
  },
  {
    id: 'pharmacy',
    label: 'Health & Pharmacy',
    shortLabel: 'Pharmacy',
    icon: HeartPulse,
    dotColor: '#9E1B32',
    activeText: '#9E1B32',
    barColor: '#9E1B32',
  },
  {
    id: 'food',
    label: 'Food & Dining',
    shortLabel: 'Food',
    icon: UtensilsCrossed,
    dotColor: '#C2410C',
    activeText: '#C2410C',
    barColor: '#C2410C',
  },
];

function DZoneMonogram({ accent = '#9E1B32' }: { accent?: string }) {
  return (
    <svg
      width="22"
      height="22"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect x="3" y="3" width="18" height="18" transform="rotate(45 12 12)" stroke="#161311" strokeWidth="1.5" />
      <rect x="8.5" y="8.5" width="7" height="7" transform="rotate(45 12 12)" fill={accent} />
    </svg>
  );
}

export const Navbar: React.FC<NavbarProps> = ({
  userRole,
  activeView,
  storefrontSection,
  bagCount,
  classifiedsUnreadCount = 0,
  volunteerUnreadCount = 0,
  featureStatusMap,
  isSignedIn,
  choosingRole,
  showSidebarToggle,
  sidebarOpen = false,
  onToggleSidebar,
  onSelectStorefrontSection,
  onSelectServices,
  onSelectClassifieds,
  onSelectVolunteer,
  onOpenBag,
  onOpenAuth,
  onGoHome,
  onOpenRolePicker,
}) => {
  const isServicesHome =
    !choosingRole && (userRole === 'service_buyer' || activeView === 'services');
  const isClassifiedsHome = !choosingRole && activeView === 'classifieds';
  const isVolunteerHome = !choosingRole && activeView === 'volunteer';
  const isShopView =
    !choosingRole && userRole === 'buyer' && activeView === 'shop';

  const activeAccent = isClassifiedsHome
    ? '#0F766E'
    : isVolunteerHome
      ? '#9F1239'
      : isServicesHome
        ? '#1D4ED8'
        : storefrontSection === 'groceries'
          ? '#047857'
          : storefrontSection === 'food'
            ? '#C2410C'
            : '#9E1B32';

  const activeHeaderLabel = isClassifiedsHome
    ? 'ReUse Exchange'
    : isVolunteerHome
      ? 'Care Hub'
      : isServicesHome
        ? 'Services'
        : isShopView || activeView === 'orders'
          ? storefrontSection === 'groceries'
            ? 'Kirana'
            : storefrontSection === 'pharmacy'
              ? 'Pharmacy'
              : storefrontSection === 'food'
                ? 'Dining'
                : 'Marketplace'
          : ROLE_LABELS[userRole];

  return (
    <>
      <header className="sticky top-0 z-40 bg-[#F8F5EF]/92 backdrop-blur-xl border-b border-[#E0D8CC] safe-top safe-x">
        <div className="max-w-[1440px] mx-auto h-14 sm:h-[68px] px-3 sm:px-6 lg:px-8 flex items-center justify-between gap-2 sm:gap-4">
          {/* Left: Minimalist Masthead Mark + Menu Drawer Trigger */}
          <div className="flex items-center gap-2.5 sm:gap-3.5 min-w-0 shrink-0">
            {showSidebarToggle && !choosingRole && (
              <button
                type="button"
                onClick={onToggleSidebar}
                aria-label="Toggle left navigation menu"
                aria-expanded={sidebarOpen}
                title="Open navigation menu"
                className="h-9 w-9 sm:h-10 sm:w-10 rounded-full border border-[#D8CFC2] bg-white/70 text-[#161311] hover:border-[#161311] hover:bg-white active:scale-95 transition-all inline-flex items-center justify-center shrink-0 cursor-pointer"
              >
                <Menu className="w-4 h-4" />
              </button>
            )}

            <button
              type="button"
              onClick={onGoHome}
              title="Go to D-Zone Home"
              className="flex items-center gap-2.5 text-left group min-w-0 cursor-pointer active:scale-[0.98] transition-transform"
            >
              <DZoneMonogram accent={activeAccent} />
              <div className="flex items-baseline gap-2 min-w-0">
                <span className="font-editorial text-xl sm:text-2xl tracking-[0.06em] font-semibold text-[#161311] group-hover:text-[#9E1B32] transition-colors whitespace-nowrap leading-none">
                  D-Zone
                </span>
                {!choosingRole && (
                  <>
                    <span className="hidden 2xl:inline h-3.5 w-px bg-[#CFC6B8]" aria-hidden="true" />
                    <span className="hidden 2xl:inline font-mono text-[10px] uppercase tracking-[0.16em] text-[#665E55] truncate">
                      {activeHeaderLabel}
                    </span>
                  </>
                )}
              </div>
            </button>
          </div>

          {/* Center: Editorial Index Tabs with Animated Bottom Hairline Indicator (Desktop >= 1024px) */}
          {!choosingRole && (
            <nav
              aria-label="Storefront worlds"
              className="hidden lg:flex flex-1 items-center justify-center h-full min-w-0 max-w-full overflow-x-auto no-scrollbar gap-0.5 xl:gap-1.5 px-2"
            >
              {STOREFRONT_SECTION_TABS.map((tab) => {
                const isActive = isShopView && storefrontSection === tab.id;
                const featureKey = tab.id === 'groceries' ? 'kirana' : tab.id;
                const isSoon = featureStatusMap?.[featureKey] === 'COMING_SOON';
                if (featureStatusMap?.[featureKey] === 'HIDDEN') return null;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => onSelectStorefrontSection(tab.id)}
                    aria-current={isActive ? 'page' : undefined}
                    className="relative h-full px-2 xl:px-2.5 2xl:px-3.5 inline-flex items-center gap-1.5 text-[12px] xl:text-[13px] tracking-[0.01em] transition-colors whitespace-nowrap shrink-0 cursor-pointer group"
                    style={{
                      color: isActive ? tab.activeText : '#574F47',
                      fontWeight: isActive ? 700 : 500,
                    }}
                  >
                    <span
                      className="w-1.5 h-1.5 rounded-full transition-transform duration-200 group-hover:scale-125 shrink-0"
                      style={{
                        backgroundColor: isActive ? tab.dotColor : '#CFC6B8',
                      }}
                    />
                    <span className="hidden 2xl:inline">{tab.label}</span>
                    <span className="2xl:hidden">{tab.shortLabel}</span>
                    {isSoon && (
                      <span className="text-[9px] font-mono uppercase tracking-wider px-1 py-px bg-[#EFEAE0] text-[#7A5928]">
                        Soon
                      </span>
                    )}
                    {isActive && (
                      <motion.span
                        layoutId="navbar-world-underline"
                        transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                        className="absolute inset-x-1.5 bottom-0 h-[2.5px]"
                        style={{ backgroundColor: tab.barColor }}
                      />
                    )}
                  </button>
                );
              })}

              {featureStatusMap?.home_services !== 'HIDDEN' && (
                <button
                  type="button"
                  onClick={onSelectServices}
                  aria-current={isServicesHome ? 'page' : undefined}
                  className="relative h-full px-2 xl:px-2.5 2xl:px-3.5 inline-flex items-center gap-1.5 text-[12px] xl:text-[13px] tracking-[0.01em] transition-colors whitespace-nowrap shrink-0 cursor-pointer group"
                  style={{
                    color: isServicesHome ? '#1D4ED8' : '#574F47',
                    fontWeight: isServicesHome ? 700 : 500,
                  }}
                >
                  <span
                    className="w-1.5 h-1.5 rounded-full transition-transform duration-200 group-hover:scale-125"
                    style={{ backgroundColor: isServicesHome ? '#1D4ED8' : '#CFC6B8' }}
                  />
                  <span>Services</span>
                  {featureStatusMap?.home_services === 'COMING_SOON' && (
                    <span className="text-[9px] font-mono uppercase tracking-wider px-1 py-px bg-[#EFEAE0] text-[#7A5928]">
                      Soon
                    </span>
                  )}
                  {isServicesHome && (
                    <motion.span
                      layoutId="navbar-world-underline"
                      transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                      className="absolute inset-x-2 bottom-0 h-[2.5px] bg-[#1D4ED8]"
                    />
                  )}
                </button>
              )}

              <span className="w-px h-4 bg-[#D8CFC2] mx-1 shrink-0" aria-hidden="true" />

              {featureStatusMap?.reuse !== 'HIDDEN' && (
                <button
                  type="button"
                  onClick={onSelectClassifieds}
                  aria-current={isClassifiedsHome ? 'page' : undefined}
                  className="relative h-full px-2 xl:px-2.5 inline-flex items-center gap-1.5 text-[12px] xl:text-[13px] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  style={{
                    color: isClassifiedsHome ? '#0F766E' : '#0F766E',
                    fontWeight: isClassifiedsHome ? 700 : 600,
                  }}
                >
                  <Tag className="w-3.5 h-3.5 shrink-0" />
                  <span>ReUse</span>
                  {classifiedsUnreadCount > 0 && (
                    <span className="min-w-[16px] h-[16px] px-1 rounded-full bg-[#0F766E] text-white text-[9px] font-mono font-bold inline-flex items-center justify-center">
                      {classifiedsUnreadCount}
                    </span>
                  )}
                  {isClassifiedsHome && (
                    <motion.span
                      layoutId="navbar-world-underline"
                      transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                      className="absolute inset-x-1.5 bottom-0 h-[2.5px] bg-[#0F766E]"
                    />
                  )}
                </button>
              )}

              {featureStatusMap?.volunteer !== 'HIDDEN' && (
                <button
                  type="button"
                  onClick={onSelectVolunteer}
                  aria-current={isVolunteerHome ? 'page' : undefined}
                  className="relative h-full px-2 xl:px-2.5 inline-flex items-center gap-1.5 text-[12px] xl:text-[13px] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  style={{
                    color: '#9F1239',
                    fontWeight: isVolunteerHome ? 700 : 600,
                  }}
                >
                  <HeartHandshake className="w-3.5 h-3.5 shrink-0" />
                  <span>Volunteer</span>
                  {volunteerUnreadCount > 0 && (
                    <span className="min-w-[16px] h-[16px] px-1 rounded-full bg-[#BE123C] text-white text-[9px] font-mono font-bold inline-flex items-center justify-center">
                      {volunteerUnreadCount}
                    </span>
                  )}
                  {isVolunteerHome && (
                    <motion.span
                      layoutId="navbar-world-underline"
                      transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                      className="absolute inset-x-2 bottom-0 h-[2.5px] bg-[#9F1239]"
                    />
                  )}
                </button>
              )}
            </nav>
          )}

          {/* Right: Crisp Utility Controls */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {!choosingRole && (
              <button
                type="button"
                onClick={onOpenRolePicker}
                className="h-9 sm:h-10 px-2.5 sm:px-3.5 rounded-full border border-[#D8CFC2] bg-white/75 text-xs font-medium text-[#161311] hover:border-[#161311] hover:bg-white active:scale-95 transition-all inline-flex items-center gap-1.5 cursor-pointer"
              >
                <ArrowLeftRight className="w-3.5 h-3.5 text-[#9E1B32]" />
                <span className="hidden sm:inline">Roles</span>
              </button>
            )}

            {!choosingRole && userRole === 'buyer' && !isClassifiedsHome && !isVolunteerHome && (
              <button
                type="button"
                onClick={onOpenBag}
                aria-label="Shopping Bag"
                className="relative h-9 sm:h-10 px-2.5 sm:px-3.5 rounded-full border border-[#D8CFC2] bg-white text-xs font-semibold text-[#161311] hover:border-[#161311] active:scale-95 transition-all inline-flex items-center gap-1.5 cursor-pointer"
              >
                <ShoppingBag className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                <span className="hidden sm:inline">Bag</span>
                {bagCount > 0 && (
                  <span
                    className="min-w-[18px] h-[18px] px-1 rounded-full text-white text-[10px] font-mono font-bold inline-flex items-center justify-center tabular-nums"
                    style={{ backgroundColor: activeAccent }}
                  >
                    {bagCount}
                  </span>
                )}
              </button>
            )}

            {!isSignedIn && (
              <button
                type="button"
                onClick={onOpenAuth}
                className="gloss-btn h-9 sm:h-10 px-3 sm:px-4 rounded-full bg-[#161311] text-[#F8F5EF] text-xs font-semibold hover:bg-[#9E1B32] active:scale-95 transition-all inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>Sign In</span>
              </button>
            )}
          </div>
        </div>
        <GlossyScrollSheen />
      </header>

      {/* Mobile & Tablet Typographic Rail (< 1024px) — clean underline index tabs instead of rounded capsules */}
      {!choosingRole && (
        <div className="lg:hidden bg-[#F8F5EF] border-b border-[#E0D8CC] px-3 sm:px-6 flex items-stretch gap-4 overflow-x-auto no-scrollbar snap-x snap-mandatory touch-pan-x safe-x">
          {STOREFRONT_SECTION_TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = isShopView && storefrontSection === tab.id;
            return (
              <button
                key={`mob-${tab.id}`}
                type="button"
                onClick={() => onSelectStorefrontSection(tab.id)}
                className="relative py-2.5 inline-flex items-center gap-1.5 shrink-0 snap-start whitespace-nowrap text-xs transition-colors cursor-pointer"
                style={{
                  color: isActive ? tab.activeText : '#665E55',
                  fontWeight: isActive ? 700 : 500,
                }}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{tab.shortLabel}</span>
                {isActive && (
                  <span
                    className="absolute inset-x-0 bottom-0 h-[2px]"
                    style={{ backgroundColor: tab.barColor }}
                  />
                )}
              </button>
            );
          })}
          <button
            type="button"
            onClick={onSelectServices}
            aria-current={isServicesHome ? 'page' : undefined}
            className="relative py-2.5 inline-flex items-center gap-1.5 shrink-0 snap-start whitespace-nowrap text-xs transition-colors cursor-pointer"
            style={{
              color: isServicesHome ? '#1D4ED8' : '#665E55',
              fontWeight: isServicesHome ? 700 : 500,
            }}
          >
            <Wrench className="w-3.5 h-3.5 shrink-0" />
            <span>Services</span>
            {isServicesHome && <span className="absolute inset-x-0 bottom-0 h-[2px] bg-[#1D4ED8]" />}
          </button>
          <button
            type="button"
            onClick={onSelectClassifieds}
            aria-current={isClassifiedsHome ? 'page' : undefined}
            className="relative py-2.5 inline-flex items-center gap-1.5 shrink-0 snap-start whitespace-nowrap text-xs transition-colors cursor-pointer"
            style={{
              color: '#0F766E',
              fontWeight: isClassifiedsHome ? 700 : 600,
            }}
          >
            <Tag className="w-3.5 h-3.5 shrink-0" />
            <span>ReUse</span>
            {classifiedsUnreadCount > 0 && (
              <span className="min-w-[15px] h-[15px] px-1 rounded-full bg-[#0F766E] text-white text-[9px] font-mono font-bold inline-flex items-center justify-center">
                {classifiedsUnreadCount}
              </span>
            )}
            {isClassifiedsHome && <span className="absolute inset-x-0 bottom-0 h-[2px] bg-[#0F766E]" />}
          </button>
          <button
            type="button"
            onClick={onSelectVolunteer}
            aria-current={isVolunteerHome ? 'page' : undefined}
            className="relative py-2.5 inline-flex items-center gap-1.5 shrink-0 snap-start whitespace-nowrap text-xs transition-colors cursor-pointer"
            style={{
              color: '#9F1239',
              fontWeight: isVolunteerHome ? 700 : 600,
            }}
          >
            <HeartHandshake className="w-3.5 h-3.5 shrink-0" />
            <span>Volunteer</span>
            {volunteerUnreadCount > 0 && (
              <span className="min-w-[15px] h-[15px] px-1 rounded-full bg-[#BE123C] text-white text-[9px] font-mono font-bold inline-flex items-center justify-center">
                {volunteerUnreadCount}
              </span>
            )}
            {isVolunteerHome && <span className="absolute inset-x-0 bottom-0 h-[2px] bg-[#9F1239]" />}
          </button>
        </div>
      )}
    </>
  );
};
