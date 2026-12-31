import { motion } from 'motion/react';
import {
  BarChart3,
  BellRing,
  Briefcase,
  ClipboardList,
  Home,
  LayoutGrid,
  Menu,
  Package,
  ShoppingBag,
  Truck,
  User as UserIcon,
  Wrench,
} from 'lucide-react';
import type { AppView, UserRole } from '../types';

interface MobileBottomNavProps {
  userRole: UserRole;
  activeView: AppView;
  bagCount: number;
  ordersCount: number;
  newServiceAlertCount: number;
  isSignedIn: boolean;
  choosingRole: boolean;
  onSelectHome: () => void;
  onSelectServices: () => void;
  onOpenOrders: () => void;
  onOpenBag: () => void;
  onOpenAccountOrAuth: () => void;
  onOpenSellerTab?: (tab: 'overview' | 'orders' | 'catalog' | 'nearby') => void;
  onOpenSupplierTab?: (tab: 'alerts' | 'jobs' | 'menu' | 'profile') => void;
  onOpenMenu: () => void;
  activeSellerTab?: string;
  activeSupplierTab?: string;
}

function tapHaptic() {
  try {
    (window as unknown as { DZoneNative?: { vibrateTap?: () => void } }).DZoneNative?.vibrateTap?.();
  } catch {
    // Non-native browser environment
  }
}

interface NavItem {
  id: string;
  label: string;
  icon: typeof Home;
  active: boolean;
  badge?: number;
  onClick: () => void;
}

/**
 * Flipkart/Amazon-style thumb-zone bottom tab bar for mobile & native Android app (< 768px).
 */
export function MobileBottomNav({
  userRole,
  activeView,
  bagCount,
  ordersCount,
  newServiceAlertCount,
  isSignedIn,
  choosingRole,
  onSelectHome,
  onSelectServices,
  onOpenOrders,
  onOpenBag,
  onOpenAccountOrAuth,
  onOpenSellerTab,
  onOpenSupplierTab,
  onOpenMenu,
  activeSellerTab,
  activeSupplierTab,
}: MobileBottomNavProps) {
  if (
    choosingRole ||
    userRole === 'admin' ||
    userRole === 'employee' ||
    (userRole === 'seller' && !onOpenSellerTab)
  ) {
    return null;
  }

  let items: NavItem[];
  let accentColor = '#9E1B32';

  if (userRole === 'seller' && onOpenSellerTab) {
    accentColor = '#9E1B32';
    items = [
      {
        id: 'seller-overview',
        label: 'Sales',
        icon: BarChart3,
        active: activeView === 'seller' && activeSellerTab === 'overview',
        onClick: () => onOpenSellerTab('overview'),
      },
      {
        id: 'seller-orders',
        label: 'Orders',
        icon: Truck,
        active: activeView === 'seller' && activeSellerTab === 'orders',
        badge: ordersCount,
        onClick: () => onOpenSellerTab('orders'),
      },
      {
        id: 'seller-catalog',
        label: 'Catalog',
        icon: Package,
        active: activeView === 'seller' && activeSellerTab === 'catalog',
        onClick: () => onOpenSellerTab('catalog'),
      },
      {
        id: 'seller-alerts',
        label: 'Alerts',
        icon: BellRing,
        active: activeView === 'seller' && activeSellerTab === 'nearby',
        badge: newServiceAlertCount,
        onClick: () => onOpenSellerTab('nearby'),
      },
      {
        id: 'seller-menu',
        label: 'Menu',
        icon: Menu,
        active: false,
        onClick: onOpenMenu,
      },
    ];
  } else if (userRole === 'service_supplier' && onOpenSupplierTab) {
    accentColor = '#1D4ED8';
    items = [
      {
        id: 'sup-alerts',
        label: 'Alerts',
        icon: BellRing,
        active: activeView === 'service_supplier' && activeSupplierTab === 'alerts',
        badge: newServiceAlertCount,
        onClick: () => onOpenSupplierTab('alerts'),
      },
      {
        id: 'sup-jobs',
        label: 'Jobs',
        icon: Briefcase,
        active: activeView === 'service_supplier' && activeSupplierTab === 'jobs',
        onClick: () => onOpenSupplierTab('jobs'),
      },
      {
        id: 'sup-menu',
        label: 'Services',
        icon: ClipboardList,
        active: activeView === 'service_supplier' && activeSupplierTab === 'menu',
        onClick: () => onOpenSupplierTab('menu'),
      },
      {
        id: 'sup-profile',
        label: 'Profile',
        icon: UserIcon,
        active: activeView === 'service_supplier' && activeSupplierTab === 'profile',
        onClick: () => onOpenSupplierTab('profile'),
      },
      {
        id: 'sup-drawer',
        label: 'Menu',
        icon: Menu,
        active: false,
        onClick: onOpenMenu,
      },
    ];
  } else {
    accentColor = activeView === 'services' ? '#1D4ED8' : '#A6153A';
    items = [
      {
        id: 'shop',
        label: 'Shop',
        icon: Home,
        active: activeView === 'shop',
        onClick: onSelectHome,
      },
      {
        id: 'services',
        label: 'Services',
        icon: Wrench,
        active: activeView === 'services',
        onClick: onSelectServices,
      },
      {
        id: 'orders',
        label: 'Orders',
        icon: LayoutGrid,
        active: activeView === 'orders',
        onClick: onOpenOrders,
      },
      {
        id: 'bag',
        label: 'Bag',
        icon: ShoppingBag,
        active: false,
        badge: bagCount,
        onClick: onOpenBag,
      },
      {
        id: 'account',
        label: isSignedIn ? 'Account' : 'Sign In',
        icon: UserIcon,
        active: false,
        onClick: onOpenAccountOrAuth,
      },
    ];
  }

  return (
    <div className="md:hidden fixed bottom-0 inset-x-0 z-40 pointer-events-none px-3 pb-[max(0.65rem,env(safe-area-inset-bottom,0px))] safe-x">
      <nav
        aria-label="Mobile Navigation"
        className="pointer-events-auto mx-auto max-w-md rounded-2xl bg-[#271215]/95 backdrop-blur-xl border border-[#DFB892]/35 shadow-[0_14px_34px_-10px_rgba(39,18,21,0.6)] px-1.5 py-1"
      >
        <div className="grid grid-cols-5 h-[54px] gap-0.5">
          {items.map((item) => {
            const Icon = item.icon;
            const hasBadge = typeof item.badge === 'number' && item.badge > 0;
            return (
              <motion.button
                key={item.id}
                type="button"
                whileTap={{ scale: 0.92 }}
                onClick={() => {
                  tapHaptic();
                  item.onClick();
                }}
                aria-current={item.active ? 'page' : undefined}
                className={`relative flex flex-col items-center justify-center gap-0.5 rounded-xl min-h-[46px] px-1 text-[10px] leading-tight transition-colors cursor-pointer select-none ${
                  item.active ? 'text-[#FCF3E8] font-semibold' : 'text-[#DFB892]/80 font-medium hover:text-[#FCF3E8]'
                }`}
              >
                {item.active && (
                  <motion.span
                    layoutId="mobile-dock-active-pill"
                    transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                    style={{ backgroundColor: accentColor }}
                    className="absolute inset-0 rounded-xl shadow-sm border border-[#DFB892]/45"
                  />
                )}
                <span className="relative z-10 flex items-center justify-center">
                  <Icon className={`w-[18px] h-[18px] shrink-0 ${item.active ? 'stroke-[2.2]' : 'stroke-[1.7]'}`} />
                  {hasBadge && (
                    <span
                      className="absolute -top-1.5 -right-2 min-w-[16px] h-[16px] px-1 rounded-full text-[9px] font-mono font-bold flex items-center justify-center tabular-nums ring-2 ring-[#271215]"
                      style={{
                        backgroundColor: item.active ? '#FCF3E8' : accentColor,
                        color: item.active ? '#271215' : '#FFFFFF',
                      }}
                    >
                      {item.badge! > 99 ? '99+' : item.badge}
                    </span>
                  )}
                </span>
                <span className="relative z-10 truncate max-w-full">{item.label}</span>
              </motion.button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
