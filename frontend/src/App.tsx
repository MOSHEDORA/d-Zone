import {
  BellRing,
  Bike,
  Briefcase,
  ClipboardList,
  Clock,
  Heart,
  HeartHandshake,
  HeartPulse,
  LifeBuoy,
  Package,
  Search,
  Settings,
  ShoppingBag,
  ShoppingBasket,
  Sparkles,
  Store,
  Tag,
  User as UserIcon,
  UtensilsCrossed,
  Wrench,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AdminDashboard } from './components/AdminDashboard';
import { AuthModal } from './components/AuthModal';
import { BuyerAccountView } from './components/BuyerAccountView';
import { BuyerStorefront } from './components/BuyerStorefront';
import { CartDrawer } from './components/CartDrawer';
import { ClassifiedsView } from './components/ClassifiedsView';
import { ComingSoonModal } from './components/ComingSoonModal';
import { CustomerSupportView } from './components/CustomerSupportView';
import { DoraAgentWidget } from './components/DoraAgentWidget';
import { QuickMartSwitcher } from './components/QuickMartSwitcher';
import {
  AppStartupSplash,
  RoleSwitchTransitionOverlay,
} from './components/DeliveryStatusMotion';
import { EmployeePortal } from './components/EmployeePortal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { GlossyViewTransition } from './components/GlossySurface';
import { MobileBottomNav } from './components/MobileBottomNav';
import { Navbar } from './components/Navbar';
import { VolunteerView } from './components/VolunteerView';
import {
  DEFAULT_FEATURE_CONFIG,
  fetchPublicFeatures,
  findFeatureMeta,
  isFeatureActive,
  type FeatureAvailabilityPayload,
  type VerticalFeatureConfig,
} from './lib/featureClient';
import { OrderByAttachmentModal } from './components/OrderByAttachmentModal';
import { ProductDetailModal } from './components/ProductDetailModal';
import { RoleSelectorScreen } from './components/RoleSelectorScreen';
import { RoleSidebarLayout, type RoleSidebarSection } from './components/RoleSidebarLayout';
import { SellerDashboard } from './components/SellerDashboard';
import { ServiceBuyerView, type ServiceBuyerSection } from './components/ServiceBuyerView';
import {
  ServiceSupplierDashboard,
  type SupplierTab,
} from './components/ServiceSupplierDashboard';
import { PortalAccessDeniedModal, SiteFooter } from './components/SiteFooter';
import { VendorRapidoAlertOverlay } from './components/VendorRapidoAlertOverlay';
import { WishlistDrawer } from './components/WishlistDrawer';
import { appConfig } from './config/appConfig';
import {
  fetchMyAccess,
  logUserTrainingSignal,
  type SyncedEmployeeRecord,
} from './lib/pyModelClient';
import {
  apiFetch,
  auth,
  formatAuthError,
  onAuthStateChanged,
  signOutAccount,
  subscribeRealtimeTopic,
  type User,
} from './lib/firebase';
import { normalizeTimestamps, type Timestamp } from './lib/timestamp';
import { subscribeVendorKycByRole } from './lib/kycClient';
import {
  dispatchBrowserAlertNotification,
  playServiceAlertChime,
} from './lib/serviceEngine';
import {
  addOrIncrementCartItem,
  ensureUserProfileExists,
  toggleWishlistProduct,
  updateCartItemQuantity,
} from './lib/storeService';
import { formatINR } from './lib/format';
import {
  foodAppApi,
  getVerticalAppForSection,
  kiranaAppApi,
  marketplaceAppApi,
  pharmacyAppApi,
} from './apps';
import {
  getFirstInStockSize,
  isAdminEmail,
  normalizeCategory,
  type AccountMode,
  type AppView,
  type CartItem,
  type Employee,
  type FinanceEntry,
  type GarmentSize,
  type Order,
  type Payout,
  type Product,
  type ProductCategory,
  type SellerPayoutAccount,
  type SellerStore,
  type ServiceAlert,
  type ServiceBooking,
  type ServiceOffering,
  type ServiceProviderProfile,
  type StorefrontSection,
  type UserProfile,
  type UserRole,
  type WishlistItem,
} from './types';

const LEGACY_SEEDED_PRODUCT_IDS = new Set([
  'divine-banarasi-ruby-saree',
  'divine-camel-wool-trench',
  'divine-ivory-linen-bandhgala',
  'divine-plum-chanderi-anarkali',
  'divine-sandstone-gala-blazer',
  'divine-selvedge-indigo-overshirt',
]);

function isLegacySeededRecord(productId?: string, imageUrl?: string): boolean {
  if (productId && LEGACY_SEEDED_PRODUCT_IDS.has(productId)) return true;
  if (typeof imageUrl === 'string' && imageUrl.startsWith('/src/assets/images/')) return true;
  return false;
}

function sortByCreatedDesc<T extends { createdAt?: Timestamp | null }>(items: T[]): T[] {
  return [...items].sort((a, b) => {
    const am = a.createdAt && typeof a.createdAt.toMillis === 'function' ? a.createdAt.toMillis() : 0;
    const bm = b.createdAt && typeof b.createdAt.toMillis === 'function' ? b.createdAt.toMillis() : 0;
    return bm - am;
  });
}

const ROLE_STORAGE_PREFIX = 'dzone_session_role_';

function readSessionRole(uid: string, canAdmin: boolean, canEmployee: boolean): UserRole | null {
  try {
    const raw = window.sessionStorage.getItem(`${ROLE_STORAGE_PREFIX}${uid}`);
    if (
      raw === 'buyer' ||
      raw === 'seller' ||
      raw === 'service_buyer' ||
      raw === 'service_supplier'
    ) {
      return raw;
    }
    if (raw === 'admin' && canAdmin) return 'admin';
    if (raw === 'employee' && canEmployee) return 'employee';
    return null;
  } catch {
    return null;
  }
}

function writeSessionRole(uid: string, role: UserRole | null) {
  try {
    const key = `${ROLE_STORAGE_PREFIX}${uid}`;
    if (role) {
      window.sessionStorage.setItem(key, role);
    } else {
      window.sessionStorage.removeItem(key);
    }
  } catch {
    // ignore storage restrictions
  }
}

function DivineFashionsApp() {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [sessionRole, setSessionRole] = useState<UserRole | null>('buyer');
  const [rolePickerOpen, setRolePickerOpen] = useState(false);
  const [featureConfig, setFeatureConfig] = useState<FeatureAvailabilityPayload>(DEFAULT_FEATURE_CONFIG);
  const [comingSoonFeature, setComingSoonFeature] = useState<VerticalFeatureConfig | null>(null);

  useEffect(() => {
    let active = true;
    fetchPublicFeatures()
      .then((cfg) => {
        if (active) setFeatureConfig(cfg);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [startupSplashVisible, setStartupSplashVisible] = useState(() => {
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      return false;
    }
    return true;
  });
  const [switchingToRole, setSwitchingToRole] = useState<UserRole | null>(null);
  const roleSwitchTimerRef = useRef<number | null>(null);
  const [serviceBuyerSection, setServiceBuyerSection] = useState<ServiceBuyerSection>('find');
  const [supplierTab, setSupplierTab] = useState<SupplierTab>('alerts');
  const pendingRoleAfterAuthRef = useRef<UserRole | null>(null);
  const pendingResumeAttachmentModalRef = useRef<boolean>(false);
  const resumedAttachmentAtRef = useRef<number>(0);

  const [activeView, setActiveView] = useState<AppView>('shop');
  const [storefrontSection, setStorefrontSection] = useState<StorefrontSection>('marketplace');
  const [activeCategory, setActiveCategory] = useState<'All' | ProductCategory>('All');
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [cartOpen, setCartOpen] = useState(false);
  const [wishlistOpen, setWishlistOpen] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authDefaultMode, setAuthDefaultMode] = useState<AccountMode>('buyer');
  const [attachmentModalOpen, setAttachmentModalOpen] = useState(false);
  const [attachmentModalDesk, setAttachmentModalDesk] = useState<'medicines' | 'kirana'>(
    'medicines'
  );
  const [supportRefreshKey, setSupportRefreshKey] = useState(0);
  const [deniedPortal, setDeniedPortal] = useState<'admin' | 'employee' | null>(null);
  const [gmpQuotaExceeded, setGmpQuotaExceeded] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // Real synced Firestore state (Shop & Seller)
  const [liveProducts, setLiveProducts] = useState<Product[]>([]);
  const [loadingProducts, setLoadingProducts] = useState(true);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [profileLoaded, setProfileLoaded] = useState(false);
  const [sellerStore, setSellerStore] = useState<SellerStore | null>(null);
  const [payoutAccount, setPayoutAccount] = useState<SellerPayoutAccount | null>(null);
  const [cartItems, setCartItems] = useState<CartItem[]>([]);
  const [wishlistItems, setWishlistItems] = useState<WishlistItem[]>([]);
  const [buyerAccountTabRequest, setBuyerAccountTabRequest] = useState<{
    tab: 'orders' | 'returns' | 'profile';
    nonce: number;
  } | null>(null);
  const [buyerOrders, setBuyerOrders] = useState<Order[]>([]);
  const [sellerProducts, setSellerProducts] = useState<Product[]>([]);
  const [sellerOrders, setSellerOrders] = useState<Order[]>([]);
  const [sellerPayouts, setSellerPayouts] = useState<Payout[]>([]);

  // Real synced Firestore state (Home Services: Buyer & Supplier)
  const [serviceProvider, setServiceProvider] = useState<ServiceProviderProfile | null>(null);
  const [onlineServiceProviders, setOnlineServiceProviders] = useState<ServiceProviderProfile[]>([]);
  const [liveServiceOfferings, setLiveServiceOfferings] = useState<ServiceOffering[]>([]);
  const [loadingServices, setLoadingServices] = useState(true);
  const [supplierServiceOfferings, setSupplierServiceOfferings] = useState<ServiceOffering[]>([]);
  const [buyerServiceBookings, setBuyerServiceBookings] = useState<ServiceBooking[]>([]);
  const [assignedServiceBookings, setAssignedServiceBookings] = useState<ServiceBooking[]>([]);
  const [incomingServiceAlerts, setIncomingServiceAlerts] = useState<ServiceAlert[]>([]);
  const [alertSoundEnabled, setAlertSoundEnabled] = useState(true);
  const [liveAlertBanner, setLiveAlertBanner] = useState<ServiceAlert | null>(null);
  const [sellerApproved, setSellerApproved] = useState(false);
  const [serviceSupplierApproved, setServiceSupplierApproved] = useState(false);
  const [classifiedsUnreadCount, setClassifiedsUnreadCount] = useState(0);
  const [volunteerUnreadCount, setVolunteerUnreadCount] = useState(0);

  // Admin-only live Firestore state
  const [allUsers, setAllUsers] = useState<UserProfile[]>([]);
  const [allSellers, setAllSellers] = useState<SellerStore[]>([]);
  const [allProducts, setAllProducts] = useState<Product[]>([]);
  const [allOrders, setAllOrders] = useState<Order[]>([]);
  const [allPayouts, setAllPayouts] = useState<Payout[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [financeLedger, setFinanceLedger] = useState<FinanceEntry[]>([]);

  // Verified server-side Admin & Employee RBAC state
  const [serverIsAdmin, setServerIsAdmin] = useState(false);
  const [serverIsEmployee, setServerIsEmployee] = useState(false);
  const [employeeRecord, setEmployeeRecord] = useState<SyncedEmployeeRecord | null>(null);
  const [adminEmails, setAdminEmails] = useState<string[]>([...appConfig.access.adminEmails]);

  const ensuringProfileUidRef = useRef<string | null>(null);
  const alertsInitializedRef = useRef(false);
  const seenAlertIdsRef = useRef<Set<string>>(new Set());
  const alertSoundRef = useRef(true);
  const pendingStaffPortalRef = useRef<'admin' | 'employee' | null>(null);
  alertSoundRef.current = alertSoundEnabled;

  const showToast = (message: string) => {
    setToast(message);
  };

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3800);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    const onQuotaExceeded = () => setGmpQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
  }, []);

  // Warm up both the Node.js Express backend and Python backend immediately on app start
  useEffect(() => {
    void Promise.allSettled([
      fetch('/api/health', { method: 'GET', headers: { Accept: 'application/json' } }),
      fetch('/api/catalog/health', { method: 'GET', headers: { Accept: 'application/json' } }),
    ]);
  }, []);

  useEffect(() => {
    if (!startupSplashVisible) return;
    const timer = window.setTimeout(() => setStartupSplashVisible(false), 920);
    return () => window.clearTimeout(timer);
  }, [startupSplashVisible]);

  useEffect(() => {
    return () => {
      if (roleSwitchTimerRef.current) {
        window.clearTimeout(roleSwitchTimerRef.current);
      }
    };
  }, []);

  const triggerRoleTransition = (targetRole: UserRole) => {
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      return;
    }
    if (roleSwitchTimerRef.current) {
      window.clearTimeout(roleSwitchTimerRef.current);
    }
    setSwitchingToRole(targetRole);
    roleSwitchTimerRef.current = window.setTimeout(() => {
      setSwitchingToRole(null);
      roleSwitchTimerRef.current = null;
    }, 450);
  };

  useEffect(() => {
    if (!liveAlertBanner) return;
    const timer = window.setTimeout(() => setLiveAlertBanner(null), 9000);
    return () => window.clearTimeout(timer);
  }, [liveAlertBanner]);

  // Role Resolution (strictly blocks normal customers & sellers from Admin and Employee portals)
  const isAdmin = Boolean(firebaseUser && (isAdminEmail(firebaseUser.email) || serverIsAdmin));
  const isEmployee = Boolean(firebaseUser && (isAdmin || serverIsEmployee));

  // Direct URL guard: if an unauthorized user visits /admin or /employee directly, deny entry cleanly
  useEffect(() => {
    if (!authReady) return;
    const path = `${window.location.pathname}${window.location.hash}`.toLowerCase();
    if (path.includes('admin') && !isAdmin) {
      setDeniedPortal('admin');
    } else if (path.includes('employee') && !isEmployee) {
      setDeniedPortal('employee');
    }
  }, [authReady, isAdmin, isEmployee]);
  // Default Home Landing: Buy Products ('buyer' / 'shop') by default; Role Selector only opens when explicitly requested
  const showRoleChooser = rolePickerOpen;
  const userRole: UserRole =
    sessionRole === 'admin' && isAdmin
      ? 'admin'
      : sessionRole === 'employee' && isEmployee
        ? 'employee'
        : sessionRole === 'seller'
          ? 'seller'
          : sessionRole === 'service_supplier'
            ? 'service_supplier'
            : sessionRole === 'service_buyer'
              ? 'service_buyer'
              : 'buyer';

  const isMarketplaceUser =
    userRole !== 'seller' && userRole !== 'admin' && userRole !== 'employee';
  const hasLeftNavigationPane = userRole !== 'admin' && userRole !== 'employee';

  // Enforce role-scoped view constraints
  useEffect(() => {
    if (showRoleChooser) {
      setCartOpen(false);
      setWishlistOpen(false);
      setSelectedProduct(null);
      return;
    }
    if (userRole === 'admin') {
      if (activeView !== 'admin') setActiveView('admin');
      setCartOpen(false);
      setWishlistOpen(false);
      setSelectedProduct(null);
    } else if (userRole === 'employee') {
      if (activeView !== 'employee') setActiveView('employee');
      setCartOpen(false);
      setWishlistOpen(false);
      setSelectedProduct(null);
    } else if (userRole === 'seller') {
      if (activeView !== 'seller' && activeView !== 'support') setActiveView('seller');
      setCartOpen(false);
      setWishlistOpen(false);
      setSelectedProduct(null);
    } else {
      if (activeView === 'admin' || activeView === 'employee' || activeView === 'seller') {
        if (userRole === 'service_supplier') {
          setActiveView('service_supplier');
        } else if (userRole === 'service_buyer') {
          setActiveView('services');
        } else {
          setActiveView('shop');
        }
      }
    }
  }, [userRole, activeView, showRoleChooser]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
      if (!user) {
        setSessionRole('buyer');
        setRolePickerOpen(false);
        setActiveView('shop');
        setUserProfile(null);
        setProfileLoaded(false);
        setSellerStore(null);
        setServiceProvider(null);
        setPayoutAccount(null);
        setCartItems([]);
        setWishlistItems([]);
        setBuyerOrders([]);
        setSellerProducts([]);
        setSellerOrders([]);
        setSellerPayouts([]);
        setBuyerServiceBookings([]);
        setAssignedServiceBookings([]);
        setIncomingServiceAlerts([]);
        setSellerApproved(false);
        setServiceSupplierApproved(false);
        setSupplierServiceOfferings([]);
        setAllUsers([]);
        setAllSellers([]);
        setAllProducts([]);
        setAllOrders([]);
        setAllPayouts([]);
        setEmployees([]);
        setFinanceLedger([]);
        setServerIsAdmin(false);
        setServerIsEmployee(false);
        setEmployeeRecord(null);
        setAdminEmails([...appConfig.access.adminEmails]);
        alertsInitializedRef.current = false;
      } else {
        const primaryAdmin = isAdminEmail(user.email);
        let shouldResumeAttachment = pendingResumeAttachmentModalRef.current;
        if (!shouldResumeAttachment) {
          try {
            shouldResumeAttachment =
              window.sessionStorage.getItem('dzone_resume_attachment_after_auth') === '1';
          } catch {
            // Ignore storage errors
          }
        }
        const pendingRole = pendingRoleAfterAuthRef.current;

        if (shouldResumeAttachment) {
          pendingResumeAttachmentModalRef.current = false;
          pendingRoleAfterAuthRef.current = null;
          resumedAttachmentAtRef.current = Date.now();
          try {
            window.sessionStorage.removeItem('dzone_resume_attachment_after_auth');
          } catch {
            // Ignore storage errors
          }
          writeSessionRole(user.uid, 'buyer');
          setSessionRole('buyer');
          setRolePickerOpen(false);
          setActiveView('shop');
          setAuthModalOpen(false);
          setAttachmentModalOpen(true);
        } else if (pendingRole && pendingRole !== 'admin' && pendingRole !== 'employee') {
          writeSessionRole(user.uid, pendingRole);
          setSessionRole(pendingRole);
          setRolePickerOpen(false);
          if (pendingRole === 'seller') setActiveView('seller');
          else if (pendingRole === 'service_buyer') setActiveView('services');
          else if (pendingRole === 'service_supplier') setActiveView('service_supplier');
          else setActiveView('shop');
        } else {
          const restored = readSessionRole(user.uid, primaryAdmin, primaryAdmin);
          setSessionRole(restored);
          if (restored === 'service_buyer') setActiveView('services');
          else if (restored === 'service_supplier') setActiveView('service_supplier');
          else if (restored === 'seller') setActiveView('seller');
          else if (restored === 'admin') setActiveView('admin');
          else if (restored === 'employee') setActiveView('employee');
          else if (restored === 'buyer') setActiveView('shop');
          else {
            writeSessionRole(user.uid, 'buyer');
            setSessionRole('buyer');
            setRolePickerOpen(false);
            setActiveView('shop');
          }
        }

        // Fetch cryptographically verified server-side Admin / Employee access permissions
        void fetchMyAccess()
          .then((profile) => {
            const resolvedAdmin = primaryAdmin || profile.isAdmin;
            const resolvedEmployee = resolvedAdmin || profile.isEmployee;
            setServerIsAdmin(profile.isAdmin);
            setServerIsEmployee(profile.isEmployee);
            setEmployeeRecord(profile.employeeRecord);
            if (profile.adminEmails && profile.adminEmails.length > 0) {
              setAdminEmails(profile.adminEmails);
            }

            const wantedPortal = pendingStaffPortalRef.current;
            if (wantedPortal) {
              pendingStaffPortalRef.current = null;
              const allowed = wantedPortal === 'admin' ? resolvedAdmin : resolvedEmployee;
              if (allowed) {
                writeSessionRole(user.uid, wantedPortal);
                setSessionRole(wantedPortal);
                setActiveView(wantedPortal);
                setRolePickerOpen(false);
                setDeniedPortal(null);
                showToast(
                  wantedPortal === 'admin'
                    ? 'Opened D-Zone Admin Console.'
                    : 'Opened D-Zone Employee Portal.'
                );
              } else {
                setRolePickerOpen(false);
                setDeniedPortal(wantedPortal);
              }
              return;
            }

            const verifiedRestored = readSessionRole(
              user.uid,
              resolvedAdmin,
              resolvedEmployee
            );
            if (verifiedRestored === 'admin' || verifiedRestored === 'employee') {
              setSessionRole(verifiedRestored);
              setActiveView(verifiedRestored);
              setRolePickerOpen(false);
            }
          })
          .catch(() => {
            setServerIsAdmin(false);
            setServerIsEmployee(false);
            setEmployeeRecord(null);
            const wantedPortal = pendingStaffPortalRef.current;
            if (wantedPortal) {
              pendingStaffPortalRef.current = null;
              if (primaryAdmin) {
                writeSessionRole(user.uid, wantedPortal);
                setSessionRole(wantedPortal);
                setActiveView(wantedPortal);
                setRolePickerOpen(false);
                setDeniedPortal(null);
              } else {
                setRolePickerOpen(false);
                setDeniedPortal(wantedPortal);
              }
            }
          });
      }
    });
    return unsubscribe;
  }, []);

  // Shop catalog listener (also powers Employee Portal Catalog Monitor & Java AI Engine)
  useEffect(() => {
    if (!authReady || showRoleChooser || (!isMarketplaceUser && userRole !== 'employee')) return;
    let cancelled = false;
    setLoadingProducts(true);
    const load = () => {
      const loader =
        isMarketplaceUser
          ? Promise.all([
              marketplaceAppApi.fetchProducts(),
              kiranaAppApi.fetchProducts(),
              pharmacyAppApi.fetchProducts(),
              foodAppApi.fetchProducts(),
            ]).then(([mkt, krn, med, fod]) => {
              const seen = new Map<string, Product>();
              for (const p of [...mkt, ...krn, ...med, ...fod]) {
                seen.set(p.productId, p);
              }
              return Array.from(seen.values());
            })
          : apiFetch<Product[]>('/api/store/products', { method: 'GET' }, false);

      void loader
        .then((docs) => {
          if (cancelled) return;
          const clean = normalizeTimestamps(docs).filter(
            (p) => !isLegacySeededRecord(p.productId, p.imageUrl)
          );
          setLiveProducts(sortByCreatedDesc(clean));
          setLoadingProducts(false);
        })
        .catch(() => {
          if (!cancelled) setLoadingProducts(false);
        });
    };
    load();
    const unsub = subscribeRealtimeTopic(['products', 'orders'], load, 15000);
    return () => {
      cancelled = true;
      unsub();
    };
  }, [authReady, isMarketplaceUser, userRole, showRoleChooser]);

  const uid = firebaseUser?.uid ?? null;

  // Identity listeners for signed-in user (profile, sellerStore, serviceProvider)
  useEffect(() => {
    if (!authReady || !uid) return;
    let cancelled = false;
    setProfileLoaded(false);
    setUserProfile(null);
    setSellerStore(null);
    setServiceProvider(null);

    const loadIdentity = () => {
      void apiFetch<UserProfile>('/api/store/profile', { method: 'GET' })
        .then((p) => {
          if (!cancelled) {
            setUserProfile(normalizeTimestamps(p));
            setProfileLoaded(true);
          }
        })
        .catch(() => {
          if (!cancelled) {
            setUserProfile(null);
            setProfileLoaded(true);
          }
        });

      void apiFetch<SellerStore | null>(
        `/api/store/sellers/${encodeURIComponent(uid)}`,
        { method: 'GET' },
        false
      )
        .then((s) => {
          if (!cancelled) setSellerStore(s && s.sellerId ? normalizeTimestamps(s) : null);
        })
        .catch(() => {
          if (!cancelled) setSellerStore(null);
        });

      void apiFetch<ServiceProviderProfile | null>('/api/services/providers/me', { method: 'GET' })
        .then((sp) => {
          if (!cancelled) setServiceProvider(sp && sp.providerId ? normalizeTimestamps(sp) : null);
        })
        .catch(() => {
          if (!cancelled) setServiceProvider(null);
        });
    };

    loadIdentity();
    const unsub = subscribeRealtimeTopic(['profile', 'seller', 'services'], loadIdentity, 15000);
    return () => {
      cancelled = true;
      unsub();
    };
  }, [authReady, uid]);

  // Live Admin approval listeners for Seller & Service Supplier roles
  useEffect(() => {
    if (!authReady || !uid) {
      setSellerApproved(false);
      setServiceSupplierApproved(false);
      return;
    }
    const unsubSellerKyc = subscribeVendorKycByRole(uid, 'seller', (rec) => {
      setSellerApproved(rec?.status === 'verified');
    });
    const unsubSupplierKyc = subscribeVendorKycByRole(uid, 'service_supplier', (rec) => {
      setServiceSupplierApproved(rec?.status === 'verified');
    });
    return () => {
      unsubSellerKyc();
      unsubSupplierKyc();
    };
  }, [authReady, uid]);

  // Real-time Surrounding Job Alerts listener (only active once Service Supplier is approved by Admin!)
  useEffect(() => {
    if (!authReady || !uid || !serviceProvider || !serviceSupplierApproved) {
      setIncomingServiceAlerts([]);
      setLiveAlertBanner(null);
      alertsInitializedRef.current = false;
      seenAlertIdsRef.current.clear();
      return;
    }
    let cancelled = false;
    const loadAlerts = () => {
      void apiFetch<ServiceAlert[]>('/api/services/alerts', { method: 'GET' })
        .then((raw) => {
          if (cancelled) return;
          const docs = sortByCreatedDesc(normalizeTimestamps(raw));
          setIncomingServiceAlerts(docs);

          if (!alertsInitializedRef.current) {
            alertsInitializedRef.current = true;
            for (const a of docs) seenAlertIdsRef.current.add(a.alertId);
            return;
          }

          for (const alert of docs) {
            if (!seenAlertIdsRef.current.has(alert.alertId)) {
              seenAlertIdsRef.current.add(alert.alertId);
              if (alert.status === 'new') {
                if (alertSoundRef.current) playServiceAlertChime();
                dispatchBrowserAlertNotification(alert);
                setLiveAlertBanner(alert);
              }
            }
          }
        })
        .catch(() => {});
    };

    loadAlerts();
    const unsub = subscribeRealtimeTopic(['services', 'kyc', 'geo'], loadAlerts, 8000);
    return () => {
      cancelled = true;
      unsub();
    };
  }, [authReady, uid, serviceProvider, serviceSupplierApproved]);

  // Service Buyer live discovery & bookings listeners
  useEffect(() => {
    if (!authReady || showRoleChooser || activeView !== 'services') {
      return;
    }
    let cancelled = false;
    setLoadingServices(true);

    const loadServices = () => {
      void apiFetch<ServiceProviderProfile[]>(
        '/api/services/providers?onlineOnly=true',
        { method: 'GET' },
        false
      )
        .then((pros) => {
          if (!cancelled) setOnlineServiceProviders(normalizeTimestamps(pros));
        })
        .catch((error) => {
          if (!cancelled) showToast(formatAuthError(error));
        });

      void apiFetch<ServiceOffering[]>('/api/services/offerings', { method: 'GET' }, false)
        .then((offs) => {
          if (!cancelled) {
            setLiveServiceOfferings(sortByCreatedDesc(normalizeTimestamps(offs)));
            setLoadingServices(false);
          }
        })
        .catch(() => {
          if (!cancelled) setLoadingServices(false);
        });

      if (uid) {
        void apiFetch<ServiceBooking[]>('/api/services/bookings?scope=buyer', { method: 'GET' })
          .then((bks) => {
            if (!cancelled) setBuyerServiceBookings(sortByCreatedDesc(normalizeTimestamps(bks)));
          })
          .catch(() => {});
      } else {
        setBuyerServiceBookings([]);
      }
    };

    loadServices();
    const unsub = subscribeRealtimeTopic(['services'], loadServices, 10000);
    return () => {
      cancelled = true;
      unsub();
    };
  }, [authReady, uid, activeView, showRoleChooser]);

  // Service Supplier assigned bookings & custom offerings listeners
  useEffect(() => {
    if (!authReady || !uid || showRoleChooser || activeView !== 'service_supplier') {
      return;
    }
    let cancelled = false;
    const loadSupplier = () => {
      void apiFetch<ServiceBooking[]>('/api/services/bookings?scope=provider', { method: 'GET' })
        .then((bks) => {
          if (!cancelled) setAssignedServiceBookings(sortByCreatedDesc(normalizeTimestamps(bks)));
        })
        .catch((error) => {
          if (!cancelled) showToast(formatAuthError(error));
        });

      void apiFetch<ServiceOffering[]>(
        `/api/services/offerings?providerId=${encodeURIComponent(uid)}`,
        { method: 'GET' },
        false
      )
        .then((offs) => {
          if (!cancelled) setSupplierServiceOfferings(sortByCreatedDesc(normalizeTimestamps(offs)));
        })
        .catch(() => {});
    };

    loadSupplier();
    const unsub = subscribeRealtimeTopic(['services'], loadSupplier, 10000);
    return () => {
      cancelled = true;
      unsub();
    };
  }, [authReady, uid, activeView, showRoleChooser]);

  // Buyer-scoped product cart/wishlist/orders listeners
  useEffect(() => {
    if (!authReady || !uid || showRoleChooser || !isMarketplaceUser) {
      setCartItems([]);
      setWishlistItems([]);
      setBuyerOrders([]);
      return;
    }
    let cancelled = false;
    const loadBuyerData = () => {
      void Promise.all([
        marketplaceAppApi.fetchCart(),
        kiranaAppApi.fetchCart(),
        pharmacyAppApi.fetchCart(),
        foodAppApi.fetchCart(),
      ])
        .then(([mkt, krn, med, fod]) => {
          if (cancelled) return;
          const merged = new Map<string, CartItem>();
          for (const c of [...mkt, ...krn, ...med, ...fod]) {
            merged.set(c.cartItemId, c);
          }
          setCartItems(
            normalizeTimestamps(Array.from(merged.values())).filter(
              (c) => !isLegacySeededRecord(c.productId, c.imageUrl)
            )
          );
        })
        .catch(() => {});

      void apiFetch<WishlistItem[]>('/api/store/wishlist', { method: 'GET' })
        .then((items) => {
          if (!cancelled) {
            setWishlistItems(
              normalizeTimestamps(items).filter((w) => !isLegacySeededRecord(w.productId, w.imageUrl))
            );
          }
        })
        .catch(() => {});

      void Promise.all([
        marketplaceAppApi.fetchOrders(),
        kiranaAppApi.fetchOrders(),
        pharmacyAppApi.fetchOrders(),
        foodAppApi.fetchOrders(),
      ])
        .then(([mkt, krn, med, fod]) => {
          if (cancelled) return;
          const merged = new Map<string, Order>();
          for (const o of [...mkt, ...krn, ...med, ...fod]) {
            merged.set(o.orderId, o);
          }
          setBuyerOrders(sortByCreatedDesc(normalizeTimestamps(Array.from(merged.values()))));
        })
        .catch(() => {});
    };

    loadBuyerData();
    const unsub = subscribeRealtimeTopic(['cart', 'wishlist', 'orders'], loadBuyerData, 10000);
    return () => {
      cancelled = true;
      unsub();
    };
  }, [authReady, uid, isMarketplaceUser, showRoleChooser]);

  // Refresh the newly focused mini-app's isolated endpoints whenever buyer switches vertical app
  useEffect(() => {
    if (!authReady || showRoleChooser || !isMarketplaceUser) return;
    let cancelled = false;
    const activeApp = getVerticalAppForSection(storefrontSection);
    void activeApp.fetchProducts().then((rows) => {
      if (cancelled || rows.length === 0) return;
      setLiveProducts((prev) => {
        const next = new Map(prev.map((p) => [p.productId, p]));
        for (const p of normalizeTimestamps(rows)) {
          if (!isLegacySeededRecord(p.productId, p.imageUrl)) {
            next.set(p.productId, p);
          }
        }
        return sortByCreatedDesc(Array.from(next.values()));
      });
    }).catch(() => {});
    if (uid) {
      void activeApp.fetchCart().catch(() => {});
      void activeApp.fetchOrders().catch(() => {});
    }
    return () => {
      cancelled = true;
    };
  }, [authReady, uid, isMarketplaceUser, showRoleChooser, storefrontSection]);

  // Seller-only listeners
  useEffect(() => {
    if (!authReady || !uid || showRoleChooser || userRole !== 'seller') {
      setPayoutAccount(null);
      setSellerProducts([]);
      setSellerOrders([]);
      setSellerPayouts([]);
      return;
    }
    let cancelled = false;
    const loadSellerData = () => {
      void apiFetch<SellerPayoutAccount | null>('/api/store/seller/payout-profile', { method: 'GET' })
        .then((acc) => {
          if (!cancelled) setPayoutAccount(acc ? normalizeTimestamps(acc) : null);
        })
        .catch(() => {});

      void apiFetch<Product[]>(
        `/api/store/products?sellerId=${encodeURIComponent(uid)}`,
        { method: 'GET' },
        false
      )
        .then((prods) => {
          if (!cancelled) {
            setSellerProducts(
              sortByCreatedDesc(
                normalizeTimestamps(prods).filter((p) => !isLegacySeededRecord(p.productId, p.imageUrl))
              )
            );
          }
        })
        .catch(() => {});

      void apiFetch<Order[]>('/api/store/orders?scope=seller', { method: 'GET' })
        .then((ords) => {
          if (!cancelled) setSellerOrders(sortByCreatedDesc(normalizeTimestamps(ords)));
        })
        .catch(() => {});

      void apiFetch<Payout[]>('/api/store/payouts?scope=seller', { method: 'GET' })
        .then((pays) => {
          if (!cancelled) setSellerPayouts(sortByCreatedDesc(normalizeTimestamps(pays)));
        })
        .catch(() => {});
    };

    loadSellerData();
    const unsub = subscribeRealtimeTopic(['products', 'orders', 'payouts', 'seller'], loadSellerData, 10000);
    return () => {
      cancelled = true;
      unsub();
    };
  }, [authReady, uid, userRole, showRoleChooser]);

  // Admin-only listeners
  useEffect(() => {
    if (!authReady || !uid || !isAdmin || showRoleChooser || userRole !== 'admin') {
      setAllUsers([]);
      setAllSellers([]);
      setAllProducts([]);
      setAllOrders([]);
      setAllPayouts([]);
      setEmployees([]);
      setFinanceLedger([]);
      return;
    }
    let cancelled = false;
    const loadAdminData = () => {
      void apiFetch<{
        users: UserProfile[];
        sellers: SellerStore[];
        products: Product[];
        orders: Order[];
        payouts: Payout[];
        employees: Employee[];
        financeLedger: FinanceEntry[];
      }>('/api/store/admin/overview', { method: 'GET' })
        .then((res) => {
          if (cancelled) return;
          setAllUsers(sortByCreatedDesc(normalizeTimestamps(res.users || [])));
          setAllSellers(sortByCreatedDesc(normalizeTimestamps(res.sellers || [])));
          setAllProducts(
            sortByCreatedDesc(
              normalizeTimestamps(res.products || []).filter(
                (p) => !isLegacySeededRecord(p.productId, p.imageUrl)
              )
            )
          );
          setAllOrders(sortByCreatedDesc(normalizeTimestamps(res.orders || [])));
          setAllPayouts(sortByCreatedDesc(normalizeTimestamps(res.payouts || [])));
          setEmployees(sortByCreatedDesc(normalizeTimestamps(res.employees || [])));
          setFinanceLedger(sortByCreatedDesc(normalizeTimestamps(res.financeLedger || [])));
        })
        .catch(() => {});
    };

    loadAdminData();
    const unsub = subscribeRealtimeTopic(
      ['admin', 'products', 'orders', 'payouts', 'seller', 'profile'],
      loadAdminData,
      12000
    );
    return () => {
      cancelled = true;
      unsub();
    };
  }, [authReady, uid, isAdmin, userRole, showRoleChooser]);

  // Auto-provision user profile
  useEffect(() => {
    if (
      authReady &&
      firebaseUser &&
      profileLoaded &&
      !userProfile &&
      ensuringProfileUidRef.current !== firebaseUser.uid
    ) {
      ensuringProfileUidRef.current = firebaseUser.uid;
      void ensureUserProfileExists(firebaseUser, 'buyer').catch(() => {
        ensuringProfileUidRef.current = null;
      });
    }
  }, [authReady, firebaseUser, profileLoaded, userProfile]);

  const productsById = useMemo(() => {
    const map: Record<string, Product> = {};
    for (const p of liveProducts) {
      map[p.productId] = p;
    }
    return map;
  }, [liveProducts]);

  const activeCartItems = useMemo(() => {
    return cartItems.filter((item) => {
      const prod = productsById[item.productId];
      const cat = prod?.category || item.category || '';
      if (cat) {
        const norm = normalizeCategory(cat);
        if (storefrontSection === 'groceries') return norm === 'Groceries & Essentials';
        if (storefrontSection === 'food') return norm === 'Food & Restaurants';
        if (storefrontSection === 'pharmacy') return norm === 'Health & Wellness';
        return (
          norm !== 'Groceries & Essentials' &&
          norm !== 'Food & Restaurants' &&
          norm !== 'Health & Wellness'
        );
      }
      const vert = item.vertical || 'others';
      if (storefrontSection === 'groceries') return vert === 'kirana';
      if (storefrontSection === 'food') return vert === 'food';
      if (storefrontSection === 'pharmacy') return vert === 'medicines';
      return vert === 'others';
    });
  }, [cartItems, productsById, storefrontSection]);

  const bagCount = useMemo(
    () => activeCartItems.reduce((sum, item) => sum + item.quantity, 0),
    [activeCartItems]
  );

  const activeBagSubtotal = useMemo(
    () => activeCartItems.reduce((sum, item) => sum + item.price * item.quantity, 0),
    [activeCartItems]
  );

  const handleInlineUpdateCartQty = async (
    cartItemId: string,
    quantity: number,
    verticalKey?: string
  ) => {
    if (!firebaseUser) return;
    try {
      await updateCartItemQuantity(firebaseUser.uid, cartItemId, quantity, verticalKey);
      setCartItems((prev) =>
        quantity <= 0
          ? prev.filter((c) => c.cartItemId !== cartItemId)
          : prev.map((c) =>
              c.cartItemId === cartItemId ? { ...c, quantity: Math.min(20, quantity) } : c
            )
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to update bag quantity.');
    }
  };

  const sectionOrdersCount = useMemo(() => {
    return buyerOrders.filter((o) => {
      const num = (o.orderNumber || '').toUpperCase();
      if (storefrontSection === 'groceries') return num.startsWith('KRN-');
      if (storefrontSection === 'food') return num.startsWith('FOD-');
      if (storefrontSection === 'pharmacy') return num.startsWith('MED-');
      return !num.startsWith('KRN-') && !num.startsWith('FOD-') && !num.startsWith('MED-');
    }).length;
  }, [buyerOrders, storefrontSection]);

  const newServiceAlertCount = useMemo(
    () => incomingServiceAlerts.filter((a) => a.status === 'new').length,
    [incomingServiceAlerts]
  );

  // Sync native Android status bar tint with the active storefront/services palette
  useEffect(() => {
    const color =
      rolePickerOpen
        ? '#241016'
        : activeView === 'services' || activeView === 'service_supplier'
          ? '#111B36'
          : storefrontSection === 'groceries'
            ? '#052B20'
            : storefrontSection === 'pharmacy'
              ? '#3A0A17'
              : storefrontSection === 'food'
                ? '#431407'
                : '#241016';
    try {
      (
        window as unknown as {
          DZoneNative?: { setStatusBarColor?: (hex: string) => void };
        }
      ).DZoneNative?.setStatusBarColor?.(color);
    } catch {
      // Ignore in non-native browsers
    }
  }, [activeView, storefrontSection, rolePickerOpen]);

  // Global scroll lock + overlay flag so drawers/modals never drag background or trigger pull-to-refresh
  const hasOpenOverlay = Boolean(
    mobileSidebarOpen ||
      selectedProduct ||
      cartOpen ||
      wishlistOpen ||
      attachmentModalOpen ||
      authModalOpen ||
      rolePickerOpen ||
      deniedPortal
  );
  useEffect(() => {
    const win = window as unknown as { __dzoneHasOpenOverlay?: boolean };
    win.__dzoneHasOpenOverlay = hasOpenOverlay;
    if (!hasOpenOverlay) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [hasOpenOverlay]);

  // Expose SPA back handler so Android hardware Back closes overlays and navigates back before exiting
  useEffect(() => {
    const win = window as unknown as { __dzoneHandleBack?: () => boolean };
    win.__dzoneHandleBack = () => {
      if (mobileSidebarOpen) {
        setMobileSidebarOpen(false);
        return true;
      }
      if (deniedPortal) {
        setDeniedPortal(null);
        return true;
      }
      if (authModalOpen) {
        setAuthModalOpen(false);
        return true;
      }
      if (attachmentModalOpen) {
        setAttachmentModalOpen(false);
        return true;
      }
      if (selectedProduct) {
        setSelectedProduct(null);
        return true;
      }
      if (cartOpen) {
        setCartOpen(false);
        return true;
      }
      if (wishlistOpen) {
        setWishlistOpen(false);
        return true;
      }
      if (rolePickerOpen) {
        setRolePickerOpen(false);
        return true;
      }
      if (activeView !== 'shop') {
        if (userRole !== 'buyer' && userRole !== 'seller' && userRole !== 'admin' && userRole !== 'employee') {
          setSessionRole('buyer');
        }
        if (activeView === 'orders' || activeView === 'support' || activeView === 'services') {
          setSessionRole('buyer');
          setActiveView('shop');
          window.scrollTo({ top: 0 });
          return true;
        }
        if (activeView === 'service_supplier') {
          setSessionRole('buyer');
          setActiveView('shop');
          window.scrollTo({ top: 0 });
          return true;
        }
      }
      if (storefrontSection !== 'marketplace' && activeView === 'shop') {
        setStorefrontSection('marketplace');
        setActiveCategory('All');
        window.scrollTo({ top: 0 });
        return true;
      }
      if (activeCategory !== 'All' && activeView === 'shop') {
        setActiveCategory('All');
        window.scrollTo({ top: 0 });
        return true;
      }
      return false;
    };
    return () => {
      delete win.__dzoneHandleBack;
    };
  }, [
    mobileSidebarOpen,
    deniedPortal,
    authModalOpen,
    attachmentModalOpen,
    selectedProduct,
    cartOpen,
    wishlistOpen,
    rolePickerOpen,
    activeView,
    userRole,
    storefrontSection,
    activeCategory,
  ]);

  const openAuthForMode = (mode: AccountMode) => {
    setAuthDefaultMode(mode);
    setAuthModalOpen(true);
  };

  const handleOpenAttachmentOrder = (desk: 'medicines' | 'kirana') => {
    setAttachmentModalDesk(desk);
    setAttachmentModalOpen(true);
  };

  const handleAfterGoogleSignIn = (user: User, preferredMode?: AccountMode) => {
    let shouldResumeAttachment =
      pendingResumeAttachmentModalRef.current ||
      Date.now() - resumedAttachmentAtRef.current < 5000;
    if (!shouldResumeAttachment) {
      try {
        shouldResumeAttachment =
          window.sessionStorage.getItem('dzone_resume_attachment_after_auth') === '1';
      } catch {
        // Ignore storage errors
      }
    }
    const pendingRole = pendingRoleAfterAuthRef.current;
    if (preferredMode !== 'seller') {
      pendingRoleAfterAuthRef.current = null;
    }

    const effectiveRole: UserRole | null =
      preferredMode === 'seller'
        ? 'seller'
        : pendingRole && pendingRole !== 'admin' && pendingRole !== 'employee'
          ? pendingRole
          : null;

    if (shouldResumeAttachment) {
      pendingResumeAttachmentModalRef.current = false;
      resumedAttachmentAtRef.current = Date.now();
      try {
        window.sessionStorage.removeItem('dzone_resume_attachment_after_auth');
      } catch {
        // Ignore storage errors
      }
      writeSessionRole(user.uid, 'buyer');
      setSessionRole('buyer');
      setRolePickerOpen(false);
      setActiveView('shop');
      setAttachmentModalOpen(true);
      showToast('Signed in! Your shopping list upload is restored and ready to submit.');
    } else if (effectiveRole) {
      writeSessionRole(user.uid, effectiveRole);
      setSessionRole(effectiveRole);
      setRolePickerOpen(false);
      if (effectiveRole === 'seller') setActiveView('seller');
      else if (effectiveRole === 'service_buyer') setActiveView('services');
      else if (effectiveRole === 'service_supplier') setActiveView('service_supplier');
      else setActiveView('shop');
    } else if (attachmentModalOpen) {
      writeSessionRole(user.uid, 'buyer');
      setSessionRole('buyer');
      setRolePickerOpen(false);
      setActiveView('shop');
    } else {
      writeSessionRole(user.uid, 'buyer');
      setSessionRole('buyer');
      setRolePickerOpen(false);
      setActiveView('shop');
    }
    setCartOpen(false);
    setWishlistOpen(false);
    setSelectedProduct(null);
    void ensureUserProfileExists(user, effectiveRole === 'seller' ? 'seller' : 'buyer').catch(() => {});
  };

  const handleSelectRole = (role: UserRole) => {
    setMobileSidebarOpen(false);
    if (role === 'service_buyer' && !isFeatureActive(featureConfig, 'home_services')) {
      setComingSoonFeature(findFeatureMeta(featureConfig, 'home_services'));
      return;
    }
    // Guests can browse Buy Products, Services, Sale Products, and Sale Services; staff portals require authorized sign-in
    if (!firebaseUser) {
      if (role === 'admin') {
        setDeniedPortal('admin');
        return;
      }
      if (role === 'employee') {
        setDeniedPortal('employee');
        return;
      }
      if (role !== userRole || rolePickerOpen) {
        triggerRoleTransition(role);
      }
      setSessionRole(role);
      setRolePickerOpen(false);
      if (role === 'seller') {
        setActiveView('seller');
      } else if (role === 'service_buyer') {
        setActiveView('services');
        setServiceBuyerSection('find');
      } else if (role === 'service_supplier') {
        setActiveView('service_supplier');
        setSupplierTab('alerts');
      } else {
        setActiveView('shop');
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    const resolvedRole: UserRole =
      role === 'admin' && !isAdmin
        ? 'buyer'
        : role === 'employee' && !isEmployee
          ? 'buyer'
          : role;
    if (resolvedRole !== userRole || rolePickerOpen) {
      triggerRoleTransition(resolvedRole);
    }
    writeSessionRole(firebaseUser.uid, resolvedRole);
    setSessionRole(resolvedRole);
    setRolePickerOpen(false);
    if (resolvedRole === 'admin') {
      setActiveView('admin');
      showToast('Opened D-Zone Admin Console.');
    } else if (resolvedRole === 'employee') {
      setActiveView('employee');
      showToast('Opened D-Zone Employee Portal.');
    } else if (resolvedRole === 'seller') {
      setActiveView('seller');
      showToast('Opened D-Zone Seller Hub.');
    } else if (resolvedRole === 'service_buyer') {
      setActiveView('services');
      setServiceBuyerSection('find');
      showToast('Opened Service Buyer.');
    } else if (resolvedRole === 'service_supplier') {
      setActiveView('service_supplier');
      setSupplierTab('alerts');
      showToast('Opened Service Supplier Hub.');
    } else {
      setActiveView('shop');
      showToast('Opened Product Buyer.');
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSelectStorefrontSection = (section: StorefrontSection) => {
    const featureKey = section === 'groceries' ? 'kirana' : section;
    if (!isFeatureActive(featureConfig, featureKey)) {
      setComingSoonFeature(findFeatureMeta(featureConfig, featureKey));
      return;
    }
    setMobileSidebarOpen(false);
    setRolePickerOpen(false);
    setCartOpen(false);
    setWishlistOpen(false);
    setSelectedProduct(null);
    setActiveCategory('All');
    setStorefrontSection(section);
    if (userRole !== 'buyer') {
      triggerRoleTransition('buyer');
      if (firebaseUser) {
        writeSessionRole(firebaseUser.uid, 'buyer');
      }
      setSessionRole('buyer');
    }
    setActiveView('shop');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenServicesHome = () => {
    if (!isFeatureActive(featureConfig, 'home_services')) {
      setComingSoonFeature(findFeatureMeta(featureConfig, 'home_services'));
      return;
    }
    setCartOpen(false);
    setWishlistOpen(false);
    setSelectedProduct(null);
    handleSelectRole('service_buyer');
  };

  const handleOpenClassifieds = () => {
    if (!isFeatureActive(featureConfig, 'reuse')) {
      setComingSoonFeature(findFeatureMeta(featureConfig, 'reuse'));
      return;
    }
    setMobileSidebarOpen(false);
    setRolePickerOpen(false);
    setCartOpen(false);
    setWishlistOpen(false);
    setSelectedProduct(null);
    if (userRole !== 'buyer') {
      if (firebaseUser) writeSessionRole(firebaseUser.uid, 'buyer');
      setSessionRole('buyer');
    }
    setActiveView('classifieds');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenVolunteer = () => {
    if (!isFeatureActive(featureConfig, 'volunteer')) {
      setComingSoonFeature(findFeatureMeta(featureConfig, 'volunteer'));
      return;
    }
    setMobileSidebarOpen(false);
    setRolePickerOpen(false);
    setCartOpen(false);
    setWishlistOpen(false);
    setSelectedProduct(null);
    if (userRole !== 'buyer') {
      if (firebaseUser) writeSessionRole(firebaseUser.uid, 'buyer');
      setSessionRole('buyer');
    }
    setActiveView('volunteer');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenRolePicker = () => {
    setMobileSidebarOpen(false);
    setCartOpen(false);
    setWishlistOpen(false);
    setSelectedProduct(null);
    setRolePickerOpen(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleGlobalSwitchAccount = async () => {
    try {
      setRolePickerOpen(false);
      openAuthForMode('buyer');
    } catch (err) {
      showToast(formatAuthError(err));
    }
  };

  const handleGlobalSignOut = async () => {
    const currentUid = firebaseUser?.uid;
    try {
      if (currentUid) writeSessionRole(currentUid, null);
      setSessionRole('buyer');
      setRolePickerOpen(false);
      setActiveView('shop');
      await signOutAccount();
      showToast('Signed out cleanly.');
    } catch (err) {
      showToast(formatAuthError(err));
    }
  };

  const ensureSignedInBuyer = async (): Promise<boolean> => {
    if (!firebaseUser) {
      openAuthForMode('buyer');
      showToast('Sign in with Google to sync your bag and wishlist across devices.');
      return false;
    }
    if (!userProfile) {
      await ensureUserProfileExists(firebaseUser, 'buyer');
    }
    return true;
  };

  const handleAddToBag = async (product: Product, size: GarmentSize) => {
    if (!(await ensureSignedInBuyer()) || !firebaseUser) return;
    try {
      await addOrIncrementCartItem(firebaseUser.uid, product, size, cartItems);
      showToast(`Added ${product.title} (${size}) to your synced bag.`);
      void logUserTrainingSignal({
        eventType: 'activity',
        action: 'add_to_bag',
        category: product.category,
        text: `${product.title} ${product.brand}`,
        userLabel: firebaseUser.email || 'buyer',
      });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to add item to bag.');
    }
  };

  const handleBuyNow = async (product: Product, size: GarmentSize) => {
    if (!(await ensureSignedInBuyer()) || !firebaseUser) return;
    try {
      await addOrIncrementCartItem(firebaseUser.uid, product, size, cartItems);
      setSelectedProduct(null);
      setCartOpen(true);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to add item to bag.');
    }
  };

  const handleToggleWishlist = async (product: Product) => {
    if (!(await ensureSignedInBuyer()) || !firebaseUser) return;
    const exists = wishlistItems.some((w) => w.productId === product.productId);
    await toggleWishlistProduct(firebaseUser.uid, product, exists);
    showToast(exists ? 'Removed from wishlist.' : `Saved ${product.title} to wishlist.`);
    if (!exists) {
      void logUserTrainingSignal({
        eventType: 'activity',
        action: 'wishlist_save',
        category: product.category,
        text: `${product.title} ${product.brand}`,
        userLabel: firebaseUser.email || 'buyer',
      });
    }
  };

  const handleNavigateMarketplaceView = (view: AppView) => {
    if (showRoleChooser) return;

    // Strictly restrict Admin and Employee top-level tabs to verified staff/admins only
    if (view === 'admin') {
      if (!isAdmin || !firebaseUser) {
        setDeniedPortal('admin');
        return;
      }
      writeSessionRole(firebaseUser.uid, 'admin');
      setSessionRole('admin');
      setActiveView('admin');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    if (view === 'employee') {
      if (!isEmployee || !firebaseUser) {
        setDeniedPortal('employee');
        return;
      }
      writeSessionRole(firebaseUser.uid, 'employee');
      setSessionRole('employee');
      setActiveView('employee');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    if (view === 'support') {
      setActiveView('support');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    if (userRole === 'seller') {
      setActiveView('seller');
    } else if (
      view === 'shop' ||
      view === 'services' ||
      view === 'service_supplier' ||
      view === 'orders'
    ) {
      setActiveView(view);
      if (firebaseUser) {
        const nextRole: UserRole =
          view === 'services'
            ? 'service_buyer'
            : view === 'service_supplier'
              ? 'service_supplier'
              : 'buyer';
        writeSessionRole(firebaseUser.uid, nextRole);
        setSessionRole(nextRole);
      }
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Build Left Navigation Pane (Buy Products, Services, Sale Products, Sale Services + Active Workspace Links)
  const marketplaceSidebarConfig = useMemo<{
    roleTitle: string;
    roleCategory: string;
    sections: RoleSidebarSection[];
  }>(() => {
    const primaryNavigationSection: RoleSidebarSection = {
      title: 'Browse & Sell',
      items: [
        {
          id: 'nav-buy-products',
          label: 'Buy Products',
          icon: ShoppingBag,
          active: userRole === 'buyer' && activeView === 'shop',
          onClick: () => handleSelectRole('buyer'),
        },
        {
          id: 'nav-services',
          label: 'Services',
          icon: Sparkles,
          active: userRole === 'service_buyer' && activeView === 'services',
          onClick: () => handleSelectRole('service_buyer'),
        },
        {
          id: 'nav-sale-products',
          label: 'Sale Products',
          icon: Store,
          active: userRole === 'seller' && activeView !== 'support',
          onClick: () => handleSelectRole('seller'),
        },
        {
          id: 'nav-sale-services',
          label: 'Sale Services',
          icon: Wrench,
          badge: newServiceAlertCount,
          active: userRole === 'service_supplier' && activeView === 'service_supplier',
          onClick: () => handleSelectRole('service_supplier'),
        },
      ],
    };

    const staffSections: RoleSidebarSection[] =
      isEmployee || isAdmin
        ? [
            {
              title: 'Staff Portals',
              items: [
                ...(isEmployee
                  ? [
                      {
                        id: 'nav-staff-employee',
                        label: 'Employee Portal',
                        icon: Briefcase,
                        active: false,
                        onClick: () => handleSelectRole('employee'),
                      },
                    ]
                  : []),
                ...(isAdmin
                  ? [
                      {
                        id: 'nav-staff-admin',
                        label: 'Admin Console',
                        icon: Settings,
                        active: false,
                        onClick: () => handleSelectRole('admin'),
                      },
                    ]
                  : []),
              ],
            },
          ]
        : [];

    if (userRole === 'seller') {
      return {
        roleTitle: 'Sale Products',
        roleCategory: 'Partner & Earn',
        sections: [
          primaryNavigationSection,
          {
            title: 'Seller Workspace',
            items: [
              {
                id: 'seller-hub',
                label: 'Seller Hub',
                icon: Store,
                active: activeView === 'seller',
                onClick: () => setActiveView('seller'),
              },
              {
                id: 'seller-support',
                label: 'Partner Support',
                icon: LifeBuoy,
                active: activeView === 'support',
                onClick: () => setActiveView('support'),
              },
            ],
          },
          ...staffSections,
        ],
      };
    }

    if (userRole === 'service_buyer') {
      const liveBookingsCount = buyerServiceBookings.filter(
        (b) => b.status !== 'completed' && b.status !== 'cancelled'
      ).length;
      return {
        roleTitle: 'Services',
        roleCategory: 'Shop & Book',
        sections: [
          primaryNavigationSection,
          {
            title: 'Local Services',
            items: [
              {
                id: 'svc-find',
                label: 'Find & Book Service',
                icon: Search,
                active: activeView === 'services' && serviceBuyerSection === 'find',
                onClick: () => {
                  setActiveView('services');
                  setServiceBuyerSection('find');
                },
              },
              {
                id: 'svc-bookings',
                label: 'My Service Bookings',
                icon: Sparkles,
                badge: liveBookingsCount,
                active: activeView === 'services' && serviceBuyerSection === 'bookings',
                onClick: () => {
                  setActiveView('services');
                  setServiceBuyerSection('bookings');
                },
              },
            ],
          },
          {
            title: 'Help',
            items: [
              {
                id: 'svc-support',
                label: 'Support & Tickets',
                icon: LifeBuoy,
                active: activeView === 'support',
                onClick: () => setActiveView('support'),
              },
            ],
          },
          ...staffSections,
        ],
      };
    }

    if (userRole === 'service_supplier') {
      if (!serviceSupplierApproved) {
        return {
          roleTitle: 'Sale Services',
          roleCategory: serviceProvider ? 'Waiting for Approval' : 'Partner Registration',
          sections: [
            primaryNavigationSection,
            {
              title: 'Partner Access',
              items: [
                {
                  id: 'sup-approval',
                  label: serviceProvider ? 'Approval Status' : 'Partner Registration',
                  icon: Clock,
                  active: activeView === 'service_supplier',
                  onClick: () => setActiveView('service_supplier'),
                },
              ],
            },
            {
              title: 'Help',
              items: [
                {
                  id: 'sup-support',
                  label: 'Partner Support',
                  icon: LifeBuoy,
                  active: activeView === 'support',
                  onClick: () => setActiveView('support'),
                },
              ],
            },
            ...staffSections,
          ],
        };
      }

      return {
        roleTitle: 'Sale Services',
        roleCategory: 'Partner & Earn',
        sections: [
          primaryNavigationSection,
          {
            title: 'Partner Operations',
            items: [
              {
                id: 'sup-alerts',
                label: 'Nearby Job Alerts',
                icon: BellRing,
                badge: newServiceAlertCount,
                active: activeView === 'service_supplier' && supplierTab === 'alerts',
                onClick: () => {
                  setActiveView('service_supplier');
                  setSupplierTab('alerts');
                },
              },
              {
                id: 'sup-delivery',
                label: 'Delivery Boy Desk',
                icon: Bike,
                active: activeView === 'service_supplier' && supplierTab === 'delivery',
                onClick: () => {
                  setActiveView('service_supplier');
                  setSupplierTab('delivery');
                },
              },
              {
                id: 'sup-jobs',
                label: 'Assigned Jobs',
                icon: Briefcase,
                badge: assignedServiceBookings.filter(
                  (b) => b.status !== 'completed' && b.status !== 'cancelled'
                ).length,
                active: activeView === 'service_supplier' && supplierTab === 'jobs',
                onClick: () => {
                  setActiveView('service_supplier');
                  setSupplierTab('jobs');
                },
              },
              {
                id: 'sup-menu',
                label: 'My Service Menu',
                icon: ClipboardList,
                active: activeView === 'service_supplier' && supplierTab === 'menu',
                onClick: () => {
                  setActiveView('service_supplier');
                  setSupplierTab('menu');
                },
              },
              {
                id: 'sup-profile',
                label: 'Coverage & Gov KYC',
                icon: Settings,
                active: activeView === 'service_supplier' && supplierTab === 'profile',
                onClick: () => {
                  setActiveView('service_supplier');
                  setSupplierTab('profile');
                },
              },
            ],
          },
          {
            title: 'Help',
            items: [
              {
                id: 'sup-support',
                label: 'Partner Support',
                icon: LifeBuoy,
                active: activeView === 'support',
                onClick: () => setActiveView('support'),
              },
            ],
          },
          ...staffSections,
        ],
      };
    }

    // Default: Buy Products
    return {
      roleTitle:
        storefrontSection === 'groceries'
          ? 'Groceries & Kirana'
          : storefrontSection === 'pharmacy'
            ? 'Health & Pharmacy'
            : storefrontSection === 'food'
              ? 'Food & Dining'
              : 'Marketplace (All Others)',
      roleCategory: 'Buy Products',
      sections: [
        primaryNavigationSection,
        {
          title: 'Product Screens',
          items: [
            {
              id: 'buyer-screen-marketplace',
              label: 'Marketplace (All Others)',
              icon: Search,
              active: activeView === 'shop' && storefrontSection === 'marketplace',
              onClick: () => handleSelectStorefrontSection('marketplace'),
            },
            {
              id: 'buyer-screen-groceries',
              label: 'Groceries & Kirana',
              icon: ShoppingBasket,
              active: activeView === 'shop' && storefrontSection === 'groceries',
              onClick: () => handleSelectStorefrontSection('groceries'),
            },
            {
              id: 'buyer-screen-pharmacy',
              label: 'Health & Pharmacy',
              icon: HeartPulse,
              active: activeView === 'shop' && storefrontSection === 'pharmacy',
              onClick: () => handleSelectStorefrontSection('pharmacy'),
            },
            {
              id: 'buyer-screen-food',
              label: 'Food & Dining (Swiggy/Zomato)',
              icon: UtensilsCrossed,
              active: activeView === 'shop' && storefrontSection === 'food',
              onClick: () => handleSelectStorefrontSection('food'),
            },
          ],
        },
        {
          title: 'Shopping Tools',
          items: [
            {
              id: 'buyer-bag',
              label:
                storefrontSection === 'groceries'
                  ? 'Kirana Bag'
                  : storefrontSection === 'food'
                    ? 'Food Bag'
                    : storefrontSection === 'pharmacy'
                      ? 'Pharmacy Bag'
                      : 'Marketplace Bag',
              icon: ShoppingBag,
              badge: bagCount,
              active: cartOpen,
              onClick: () => setCartOpen(true),
            },
            {
              id: 'buyer-wishlist',
              label: 'Wishlist',
              icon: Heart,
              badge: wishlistItems.length,
              active: wishlistOpen,
              onClick: () => {
                if (!firebaseUser) openAuthForMode('buyer');
                else setWishlistOpen(true);
              },
            },
          ],
        },
        {
          title: 'Quick Assisted Orders',
          items: [
            {
              id: 'buyer-kirana',
              label: 'Upload Kirana List',
              icon: ShoppingBasket,
              active: false,
              onClick: () => handleOpenAttachmentOrder('kirana'),
            },
            {
              id: 'buyer-meds',
              label: 'Medicine Prescription',
              icon: HeartPulse,
              active: false,
              onClick: () => handleOpenAttachmentOrder('medicines'),
            },
          ],
        },
        {
          title: 'Account & Help',
          items: [
            {
              id: 'buyer-orders',
              label:
                storefrontSection === 'groceries'
                  ? 'Kirana Orders'
                  : storefrontSection === 'food'
                    ? 'Food Orders'
                    : storefrontSection === 'pharmacy'
                      ? 'Medicine Orders'
                      : 'Marketplace Orders',
              icon: firebaseUser ? Package : UserIcon,
              badge: sectionOrdersCount,
              active: activeView === 'orders',
              onClick: () => setActiveView('orders'),
            },
            {
              id: 'buyer-support',
              label: 'Customer Support',
              icon: LifeBuoy,
              active: activeView === 'support',
              onClick: () => setActiveView('support'),
            },
          ],
        },
        {
          title: 'Community Hub (Separate)',
          items: [
            {
              id: 'buyer-classifieds',
              label: 'D-Zone ReUse (Old Products)',
              icon: Tag,
              badge: classifiedsUnreadCount,
              active: activeView === 'classifieds',
              onClick: handleOpenClassifieds,
            },
            {
              id: 'buyer-volunteer',
              label: 'Volunteer & Care Hub',
              icon: HeartHandshake,
              badge: volunteerUnreadCount,
              active: activeView === 'volunteer',
              onClick: handleOpenVolunteer,
            },
          ],
        },
        ...staffSections,
      ],
    };
  }, [
    userRole,
    activeView,
    storefrontSection,
    serviceBuyerSection,
    supplierTab,
    buyerServiceBookings,
    newServiceAlertCount,
    assignedServiceBookings,
    bagCount,
    wishlistItems.length,
    cartOpen,
    wishlistOpen,
    firebaseUser,
    serviceSupplierApproved,
    serviceProvider,
    isAdmin,
    isEmployee,
    classifiedsUnreadCount,
    volunteerUnreadCount,
  ]);

  return (
    <div className="min-h-screen bg-[#FAF9F7] text-[#171514]">
      <AppStartupSplash visible={startupSplashVisible} />
      <RoleSwitchTransitionOverlay targetRole={switchingToRole} />
      {gmpQuotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}
      <Navbar
        userRole={userRole}
        activeView={activeView}
        storefrontSection={storefrontSection}
        bagCount={bagCount}
        classifiedsUnreadCount={classifiedsUnreadCount}
        volunteerUnreadCount={volunteerUnreadCount}
        featureStatusMap={featureConfig.statusMap}
        isSignedIn={Boolean(firebaseUser)}
        choosingRole={showRoleChooser}
        showSidebarToggle={hasLeftNavigationPane}
        sidebarOpen={mobileSidebarOpen}
        onToggleSidebar={() => setMobileSidebarOpen((v) => !v)}
        onSelectStorefrontSection={handleSelectStorefrontSection}
        onSelectServices={handleOpenServicesHome}
        onSelectClassifieds={handleOpenClassifieds}
        onSelectVolunteer={handleOpenVolunteer}
        onOpenBag={() => setCartOpen(true)}
        onOpenAuth={() => openAuthForMode('buyer')}
        onGoHome={() => {
          setActiveView('shop');
          handleSelectStorefrontSection('marketplace');
        }}
        onOpenRolePicker={handleOpenRolePicker}
      />

      <AnimatePresence mode="wait">
        {showRoleChooser ? (
          <GlossyViewTransition key="view-role-chooser">
            <RoleSelectorScreen
              firebaseUser={firebaseUser}
              userProfile={userProfile}
              sellerStore={sellerStore}
              serviceProvider={serviceProvider}
              employeeRecord={employeeRecord}
              newServiceAlertCount={newServiceAlertCount}
              canAccessAdmin={isAdmin}
              canAccessEmployee={isEmployee}
              currentRole={sessionRole}
              canDismiss={sessionRole !== null}
              onSelectRole={handleSelectRole}
              onOpenClassifieds={handleOpenClassifieds}
              onOpenVolunteer={handleOpenVolunteer}
              onDismiss={() => setRolePickerOpen(false)}
              onOpenAuth={() => openAuthForMode('buyer')}
              onSwitchAccount={handleGlobalSwitchAccount}
              onSignOut={handleGlobalSignOut}
            />
          </GlossyViewTransition>
        ) : (
          <>
            {userRole === 'admin' && isAdmin && firebaseUser && (
              <GlossyViewTransition key="view-admin">
                <AdminDashboard
                  firebaseUser={firebaseUser}
                  allUsers={allUsers}
                  allSellers={allSellers}
                  allProducts={allProducts}
                  allOrders={allOrders}
                  allPayouts={allPayouts}
                  employees={employees}
                  financeLedger={financeLedger}
                  adminEmails={adminEmails}
                  onAdminEmailsChanged={setAdminEmails}
                  onOpenEmployeePortal={() => handleNavigateMarketplaceView('employee')}
                  onOpenRolePicker={handleOpenRolePicker}
                  onSwitchAccount={handleGlobalSwitchAccount}
                  onSignOut={handleGlobalSignOut}
                  onNotify={showToast}
                />
              </GlossyViewTransition>
            )}

            {userRole === 'employee' && isEmployee && firebaseUser && (
              <GlossyViewTransition key="view-employee">
                <EmployeePortal
                  firebaseUser={firebaseUser}
                  employeeRecord={employeeRecord}
                  isAdmin={isAdmin}
                  products={liveProducts}
                  orders={allOrders}
                  onOpenAdminTab={
                    isAdmin ? () => handleNavigateMarketplaceView('admin') : undefined
                  }
                  onOpenRolePicker={handleOpenRolePicker}
                  onSwitchAccount={handleGlobalSwitchAccount}
                  onSignOut={handleGlobalSignOut}
                  onNotify={showToast}
                />
              </GlossyViewTransition>
            )}

            {hasLeftNavigationPane && (
              <RoleSidebarLayout
                roleTitle={marketplaceSidebarConfig.roleTitle}
                roleCategory={marketplaceSidebarConfig.roleCategory}
                accountLabel={
                  firebaseUser?.email ||
                  userProfile?.displayName ||
                  'Guest browsing'
                }
                isSignedIn={Boolean(firebaseUser)}
                sections={marketplaceSidebarConfig.sections}
                mobileOpen={mobileSidebarOpen}
                onCloseMobile={() => setMobileSidebarOpen(false)}
                onSwitchRole={handleOpenRolePicker}
                onSignIn={() => openAuthForMode(userRole === 'seller' ? 'seller' : 'buyer')}
                onSignOut={() => void handleGlobalSignOut()}
              >
                <AnimatePresence mode="wait">
                  {userRole === 'seller' &&
                    activeView !== 'support' &&
                    activeView !== 'classifieds' &&
                    activeView !== 'volunteer' && (
                    <GlossyViewTransition key="view-seller">
                      <SellerDashboard
                      firebaseUser={firebaseUser}
                      userProfile={userProfile}
                      sellerStore={sellerStore}
                      payoutAccount={payoutAccount}
                      sellerProducts={sellerProducts}
                      sellerOrders={sellerOrders}
                      sellerPayouts={sellerPayouts}
                      onOpenSellerOnboarding={() => {
                        pendingRoleAfterAuthRef.current = 'seller';
                        openAuthForMode('seller');
                      }}
                      onOpenRolePicker={handleOpenRolePicker}
                      onSwitchAccount={handleGlobalSwitchAccount}
                      onSignOut={handleGlobalSignOut}
                      onNotify={showToast}
                    />
                  </GlossyViewTransition>
                )}

                {userRole === 'seller' && activeView === 'support' && (
                  <GlossyViewTransition key="view-seller-support">
                    <CustomerSupportView
                      key={supportRefreshKey}
                      firebaseUser={firebaseUser}
                      userProfile={userProfile}
                      orders={sellerOrders}
                      serviceBookings={buyerServiceBookings}
                      onOpenAuth={() => {
                        pendingRoleAfterAuthRef.current = 'seller';
                        openAuthForMode('seller');
                      }}
                      onOpenAttachmentOrder={handleOpenAttachmentOrder}
                      onNotify={showToast}
                    />
                  </GlossyViewTransition>
                )}

                {isMarketplaceUser && activeView === 'shop' && (
                  <GlossyViewTransition key={`view-shop-${storefrontSection}`}>
                    <BuyerStorefront
                      storefrontSection={storefrontSection}
                      products={liveProducts}
                      loadingProducts={loadingProducts}
                      activeCategory={activeCategory}
                      wishlist={wishlistItems}
                      cartItems={activeCartItems}
                      userProfile={userProfile}
                      isSignedIn={Boolean(firebaseUser)}
                      onSelectStorefrontSection={handleSelectStorefrontSection}
                      onCategoryChange={(cat) => {
                        setActiveCategory(cat);
                        if (cat !== 'All') {
                          void logUserTrainingSignal({
                            eventType: 'activity',
                            action: 'category_filter',
                            category: cat,
                            text: cat,
                            userLabel: firebaseUser?.email || 'guest',
                          });
                        }
                      }}
                      onSelectProduct={(prod) => {
                        setSelectedProduct(prod);
                        void logUserTrainingSignal({
                          eventType: 'activity',
                          action: 'product_view',
                          category: prod.category,
                          text: `${prod.title} ${prod.brand}`,
                          userLabel: firebaseUser?.email || 'guest',
                        });
                      }}
                      onQuickAdd={handleAddToBag}
                      onBuyNow={handleBuyNow}
                      onUpdateCartQuantity={handleInlineUpdateCartQty}
                      onToggleWishlist={handleToggleWishlist}
                      onOpenWishlist={() => {
                        if (!firebaseUser) {
                          openAuthForMode('buyer');
                        } else {
                          setWishlistOpen(true);
                        }
                      }}
                      onOpenAccount={() => {
                        if (!firebaseUser) {
                          openAuthForMode('buyer');
                        } else {
                          setBuyerAccountTabRequest({ tab: 'orders', nonce: Date.now() });
                          setActiveView('orders');
                        }
                      }}
                      onOpenProfile={() => {
                        if (!firebaseUser) {
                          openAuthForMode('buyer');
                        } else {
                          setBuyerAccountTabRequest({ tab: 'profile', nonce: Date.now() });
                          setActiveView('orders');
                        }
                      }}
                      onOpenAttachmentOrder={handleOpenAttachmentOrder}
                    />
                  </GlossyViewTransition>
                )}

                {isMarketplaceUser && activeView === 'services' && (
                  <GlossyViewTransition key="view-services">
                    <ServiceBuyerView
                      firebaseUser={firebaseUser}
                      userProfile={userProfile}
                      onlineProviders={onlineServiceProviders}
                      liveOfferings={liveServiceOfferings}
                      loadingServices={loadingServices}
                      buyerBookings={buyerServiceBookings}
                      activeSection={serviceBuyerSection}
                      onSectionChange={setServiceBuyerSection}
                      onOpenAuth={() => openAuthForMode('buyer')}
                      onOpenSupplierTab={() => handleSelectRole('service_supplier')}
                      onNotify={showToast}
                    />
                  </GlossyViewTransition>
                )}

                {isMarketplaceUser && activeView === 'service_supplier' && (
                  <GlossyViewTransition key="view-service-supplier">
                    <ServiceSupplierDashboard
                      firebaseUser={firebaseUser}
                      userProfile={userProfile}
                      providerProfile={serviceProvider}
                      incomingAlerts={incomingServiceAlerts}
                      assignedBookings={assignedServiceBookings}
                      providerOfferings={supplierServiceOfferings}
                      soundEnabled={alertSoundEnabled}
                      controlledTab={supplierTab}
                      onTabChange={setSupplierTab}
                      onToggleSound={() => setAlertSoundEnabled((v) => !v)}
                      onOpenAuth={() => {
                        pendingRoleAfterAuthRef.current = 'service_supplier';
                        openAuthForMode('buyer');
                      }}
                      onOpenRolePicker={handleOpenRolePicker}
                      onSignOut={handleGlobalSignOut}
                      onNotify={showToast}
                    />
                  </GlossyViewTransition>
                )}

                {isMarketplaceUser && activeView === 'classifieds' && (
                  <GlossyViewTransition key="view-classifieds">
                    <ClassifiedsView
                      firebaseUser={firebaseUser}
                      userProfile={userProfile}
                      onOpenAuth={() => openAuthForMode('buyer')}
                      onNotify={showToast}
                      onUnreadCountChange={setClassifiedsUnreadCount}
                    />
                  </GlossyViewTransition>
                )}

                {isMarketplaceUser && activeView === 'volunteer' && (
                  <GlossyViewTransition key="view-volunteer">
                    <VolunteerView
                      firebaseUser={firebaseUser}
                      userProfile={userProfile}
                      onOpenAuth={() => openAuthForMode('buyer')}
                      onNotify={showToast}
                      onUnreadCountChange={setVolunteerUnreadCount}
                    />
                  </GlossyViewTransition>
                )}

                {isMarketplaceUser && activeView === 'orders' && (
                  <GlossyViewTransition key="view-orders">
                    <BuyerAccountView
                      firebaseUser={firebaseUser}
                      userProfile={userProfile}
                      orders={buyerOrders}
                      serviceBookings={buyerServiceBookings}
                      activeSection={storefrontSection}
                      requestedTab={buyerAccountTabRequest?.tab}
                      requestedTabNonce={buyerAccountTabRequest?.nonce}
                      onBackToShop={() => setActiveView('shop')}
                      onOpenServices={() => handleSelectRole('service_buyer')}
                      onOpenAuth={() => openAuthForMode('buyer')}
                      onOpenRolePicker={handleOpenRolePicker}
                      onSwitchAccount={handleGlobalSwitchAccount}
                      onSignOut={handleGlobalSignOut}
                      onNotify={showToast}
                      onReorderOrder={async (order) => {
                        const prod = productsById[order.productId];
                        if (!prod || prod.stock <= 0) {
                          showToast(`"${order.productTitle}" is currently out of stock.`);
                          return;
                        }
                        const num = (order.orderNumber || '').toUpperCase();
                        const targetSec: StorefrontSection = num.startsWith('KRN-')
                          ? 'groceries'
                          : num.startsWith('FOD-')
                            ? 'food'
                            : num.startsWith('MED-')
                              ? 'pharmacy'
                              : 'marketplace';
                        setStorefrontSection(targetSec);
                        await handleAddToBag(prod, order.size || getFirstInStockSize(prod));
                        setCartOpen(true);
                      }}
                    />
                  </GlossyViewTransition>
                )}

                {isMarketplaceUser && activeView === 'support' && (
                  <GlossyViewTransition key="view-support">
                    <CustomerSupportView
                      key={supportRefreshKey}
                      firebaseUser={firebaseUser}
                      userProfile={userProfile}
                      orders={buyerOrders}
                      serviceBookings={buyerServiceBookings}
                      onOpenAuth={() => openAuthForMode('buyer')}
                      onOpenAttachmentOrder={handleOpenAttachmentOrder}
                      onNotify={showToast}
                    />
                  </GlossyViewTransition>
                )}
                </AnimatePresence>
              </RoleSidebarLayout>
            )}
          </>
        )}
      </AnimatePresence>

      <SiteFooter
        firebaseUser={firebaseUser}
        isAdmin={isAdmin}
        isEmployee={isEmployee}
        onRequestPortal={(portal) => {
          if (portal === 'admin') {
            if (!firebaseUser || !isAdmin) {
              setDeniedPortal('admin');
              return;
            }
            handleSelectRole('admin');
            return;
          }
          if (portal === 'employee') {
            if (!firebaseUser || !isEmployee) {
              setDeniedPortal('employee');
              return;
            }
            handleSelectRole('employee');
            return;
          }
          if (portal === 'service_supplier') {
            handleSelectRole('service_supplier');
            return;
          }
          handleSelectRole('seller');
        }}
        onOpenSupport={() => {
          if (sessionRole === null) setSessionRole('buyer');
          setRolePickerOpen(false);
          setActiveView('support');
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
      />

      <PortalAccessDeniedModal
        portal={deniedPortal}
        firebaseUser={firebaseUser}
        adminEmail={adminEmails[0] || appConfig.access.primaryAdminEmail}
        onClose={() => setDeniedPortal(null)}
        onSignIn={(requestedPortal) => {
          pendingStaffPortalRef.current = requestedPortal;
          openAuthForMode('buyer');
        }}
        onSwitchAccount={async (requestedPortal) => {
          pendingStaffPortalRef.current = requestedPortal;
          await handleGlobalSwitchAccount();
        }}
        onNotify={showToast}
      />

      {!showRoleChooser && isMarketplaceUser && (
        <>
          <ProductDetailModal
            product={selectedProduct}
            allProducts={Object.values(productsById)}
            isSignedIn={Boolean(uid)}
            isWishlisted={
              selectedProduct
                ? wishlistItems.some((w) => w.productId === selectedProduct.productId)
                : false
            }
            onClose={() => setSelectedProduct(null)}
            onSelectProduct={(prod) => setSelectedProduct(prod)}
            onAddToBag={handleAddToBag}
            onBuyNow={handleBuyNow}
            onToggleWishlist={handleToggleWishlist}
          />

          <CartDrawer
            isOpen={cartOpen}
            userId={uid}
            userProfile={userProfile}
            cartItems={cartItems}
            productsById={productsById}
            activeSection={storefrontSection}
            serviceBookings={buyerServiceBookings}
            onOpenServices={() => {
              setCartOpen(false);
              handleSelectRole('service_buyer');
            }}
            onClose={() => setCartOpen(false)}
            onViewOrders={() => setActiveView('orders')}
          />

          <WishlistDrawer
            isOpen={wishlistOpen}
            wishlist={wishlistItems}
            productsById={productsById}
            onClose={() => setWishlistOpen(false)}
            onMoveToBag={async (prod) => {
              await handleAddToBag(prod, getFirstInStockSize(prod));
              setWishlistOpen(false);
              setCartOpen(true);
            }}
            onRemove={handleToggleWishlist}
          />

          {/* Swiggy / Blinkit Floating Sticky Bag Bar */}
          <AnimatePresence>
            {activeView === 'shop' && bagCount > 0 && !cartOpen && !selectedProduct && (
              <motion.div
                key={`floating-bag-${storefrontSection}`}
                initial={{ opacity: 0, y: 24, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 24, scale: 0.96 }}
                transition={{ duration: 0.22 }}
                className="fixed bottom-4 left-1/2 -translate-x-1/2 z-30 w-[calc(100%-1.5rem)] max-w-md pointer-events-auto"
              >
                <button
                  type="button"
                  onClick={() => setCartOpen(true)}
                  className={`w-full px-4 py-3 rounded-2xl text-white shadow-xl border border-white/15 flex items-center justify-between gap-3 cursor-pointer transition-transform active:scale-[0.98] ${
                    storefrontSection === 'groceries'
                      ? 'bg-[#047857]'
                      : storefrontSection === 'food'
                        ? 'bg-[#EA580C]'
                        : storefrontSection === 'pharmacy'
                          ? 'bg-[#9E1B32]'
                          : 'bg-[#171514]'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-8 h-8 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
                      <ShoppingBag className="w-4 h-4" />
                    </span>
                    <div className="text-left min-w-0">
                      <p className="text-xs font-semibold truncate">
                        {bagCount} {bagCount === 1 ? 'item' : 'items'} in{' '}
                        {storefrontSection === 'groceries'
                          ? 'Kirana'
                          : storefrontSection === 'food'
                            ? 'Food'
                            : storefrontSection === 'pharmacy'
                              ? 'Pharmacy'
                              : 'Marketplace'}{' '}
                        Bag · {formatINR(activeBagSubtotal)}
                      </p>
                      <p className="text-[11px] text-white/80 truncate">
                        {activeBagSubtotal >= (storefrontSection === 'marketplace' ? 1999 : 299)
                          ? 'Complimentary delivery unlocked'
                          : `Add ${formatINR(
                              (storefrontSection === 'marketplace' ? 1999 : 299) - activeBagSubtotal
                            )} more for FREE delivery`}
                      </p>
                    </div>
                  </div>
                  <span className="px-3 py-1.5 rounded-xl bg-white text-[#171514] text-xs font-semibold shrink-0">
                    View Bag →
                  </span>
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        </>
      )}

      <OrderByAttachmentModal
        isOpen={attachmentModalOpen}
        initialDesk={attachmentModalDesk}
        userProfile={userProfile}
        isSignedIn={Boolean(firebaseUser)}
        onClose={() => setAttachmentModalOpen(false)}
        onRequireAuth={() => {
          pendingRoleAfterAuthRef.current = 'buyer';
          pendingResumeAttachmentModalRef.current = true;
          try {
            window.sessionStorage.setItem('dzone_resume_attachment_after_auth', '1');
          } catch {
            // Ignore storage errors
          }
          setAttachmentModalOpen(false);
          openAuthForMode('buyer');
        }}
        onCreated={() => {
          setSupportRefreshKey((k) => k + 1);
          setActiveView('support');
        }}
        onNotify={showToast}
      />

      <AuthModal
        isOpen={authModalOpen}
        firebaseUser={firebaseUser}
        userProfile={userProfile}
        sellerStore={sellerStore}
        defaultMode={authDefaultMode}
        onClose={() => {
          setAuthModalOpen(false);
          if (!firebaseUser && pendingResumeAttachmentModalRef.current) {
            pendingResumeAttachmentModalRef.current = false;
            pendingRoleAfterAuthRef.current = null;
            try {
              window.sessionStorage.removeItem('dzone_resume_attachment_after_auth');
            } catch {
              // Ignore storage errors
            }
            setAttachmentModalOpen(true);
          }
        }}
        onSignedIn={handleAfterGoogleSignIn}
        onSuccess={(role) => {
          if (uid) {
            void apiFetch<UserProfile>('/api/store/profile', { method: 'GET' })
              .then((p) => {
                setUserProfile(normalizeTimestamps(p));
                setProfileLoaded(true);
              })
              .catch(() => {});
            void apiFetch<SellerStore | null>(
              `/api/store/sellers/${encodeURIComponent(uid)}`,
              { method: 'GET' },
              false
            )
              .then((s) => {
                setSellerStore(s && s.sellerId ? normalizeTimestamps(s) : null);
              })
              .catch(() => {});
          }
          const pending = pendingRoleAfterAuthRef.current;
          pendingRoleAfterAuthRef.current = null;
          const nextRole =
            role === 'seller'
              ? 'seller'
              : role === 'service_supplier'
                ? 'service_supplier'
                : pending || role;
          handleSelectRole(nextRole);
        }}
      />

      {/* Rapido/Ola-style First-Come Live Vendor Order & Service Popup (only for Admin-approved partners) */}
      <VendorRapidoAlertOverlay
        enabled={Boolean(
          firebaseUser &&
            !showRoleChooser &&
            ((userRole === 'seller' && sellerApproved) ||
              (userRole === 'service_supplier' && serviceSupplierApproved))
        )}
        vendorUid={uid}
        soundEnabled={alertSoundEnabled}
        onNotify={showToast}
      />

      {/* Quick Mart Switcher menu button directly above DORA Agentic Helper */}
      <QuickMartSwitcher
        activeView={activeView}
        userRole={userRole}
        storefrontSection={storefrontSection}
        bagCount={bagCount}
        ordersCount={buyerOrders.length}
        reuseBadge={classifiedsUnreadCount}
        volunteerBadge={volunteerUnreadCount}
        featureConfig={featureConfig}
        onSelectStorefrontSection={handleSelectStorefrontSection}
        onOpenServices={handleOpenServicesHome}
        onOpenClassifieds={handleOpenClassifieds}
        onOpenVolunteer={handleOpenVolunteer}
        onOpenPriceCompare={() => {
          setRolePickerOpen(false);
          if (userRole !== 'buyer') {
            if (firebaseUser) writeSessionRole(firebaseUser.uid, 'buyer');
            setSessionRole('buyer');
          }
          if (activeView !== 'shop') {
            setActiveView('shop');
          }
          window.setTimeout(() => {
            const el = document.getElementById('dzone-affiliate-compare');
            if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }, activeView === 'shop' ? 0 : 120);
        }}
        onOpenOrders={() => {
          setRolePickerOpen(false);
          if (userRole !== 'buyer' && userRole !== 'service_buyer') {
            setSessionRole('buyer');
          }
          setActiveView('orders');
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        onOpenBag={() => setCartOpen(true)}
        onOpenRolePicker={handleOpenRolePicker}
      />

      {/* DORA — Persistent Agentic Helper for all app tasks */}
      <DoraAgentWidget
        userRole={userRole}
        storefrontSection={storefrontSection}
        isSignedIn={Boolean(firebaseUser)}
        products={liveProducts}
        bagCount={bagCount}
        ordersCount={buyerOrders.length}
        serviceBookingsCount={buyerServiceBookings.length}
        onSelectStorefrontSection={handleSelectStorefrontSection}
        onSelectRole={handleSelectRole}
        onOpenView={(view) => {
          setRolePickerOpen(false);
          if (userRole !== 'buyer' && userRole !== 'service_buyer') {
            setSessionRole('buyer');
          }
          setActiveView(view);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        onOpenAttachmentOrder={handleOpenAttachmentOrder}
        onOpenBag={() => setCartOpen(true)}
        onOpenWishlist={() => setWishlistOpen(true)}
        onOpenAuth={() => openAuthForMode('buyer')}
        onSelectProduct={(prod) => setSelectedProduct(prod)}
        onQuickAddProduct={handleAddToBag}
        onNotify={showToast}
      />

      {/* Live Incoming Surrounding Service Request Alert Banner */}
      <AnimatePresence>
        {liveAlertBanner && (
          <motion.div
            initial={{ opacity: 0, y: -20, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -16, scale: 0.98 }}
            transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
            className="fixed top-16 md:top-20 right-4 left-4 sm:left-auto sm:w-[400px] z-50 bg-[#171514] text-white border border-[#9E1B32] shadow-2xl p-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <BellRing className="w-5 h-5 text-[#F4B8C2] shrink-0 mt-0.5" />
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#F4B8C2]">
                    New Nearby Service Order ·{' '}
                    {liveAlertBanner.distanceKm >= 0
                      ? `${liveAlertBanner.distanceKm.toFixed(1)} km`
                      : liveAlertBanner.matchReason}
                  </p>
                  <p className="text-sm font-semibold mt-0.5">{liveAlertBanner.serviceTitle}</p>
                  <p className="text-xs text-white/75 mt-0.5">
                    {liveAlertBanner.areaLabel} · {liveAlertBanner.scheduledSlot}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setLiveAlertBanner(null)}
                className="text-white/60 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="mt-3 pt-3 border-t border-white/10 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setLiveAlertBanner(null);
                  setRolePickerOpen(false);
                  if (firebaseUser) {
                    writeSessionRole(firebaseUser.uid, 'service_supplier');
                    setSessionRole('service_supplier');
                  }
                  setActiveView('service_supplier');
                }}
                className="gloss-btn px-3.5 min-h-[34px] bg-[#9E1B32] hover:bg-[#7D1427] text-white text-xs font-semibold cursor-pointer"
              >
                Open Service Supplier &amp; Accept
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: 18, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.97 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="fixed bottom-[calc(4.5rem+env(safe-area-inset-bottom,0px))] md:bottom-5 left-3.5 right-3.5 sm:left-auto sm:right-5 z-50 sm:max-w-sm glass-dark text-white px-5 py-3.5 text-xs sm:text-sm shadow-2xl border border-white/15"
          >
            {toast}
          </motion.div>
        )}
      </AnimatePresence>
      <MobileBottomNav
        userRole={userRole}
        activeView={activeView}
        bagCount={bagCount}
        ordersCount={buyerOrders.length}
        newServiceAlertCount={newServiceAlertCount}
        isSignedIn={Boolean(firebaseUser)}
        choosingRole={showRoleChooser}
        activeSupplierTab={supplierTab}
        onSelectHome={() => handleSelectStorefrontSection(storefrontSection)}
        onSelectServices={handleOpenServicesHome}
        onOpenOrders={() => {
          setCartOpen(false);
          setWishlistOpen(false);
          setSelectedProduct(null);
          if (userRole !== 'buyer') {
            setSessionRole('buyer');
          }
          setBuyerAccountTabRequest({ tab: 'orders', nonce: Date.now() });
          setActiveView('orders');
          window.scrollTo({ top: 0 });
        }}
        onOpenBag={() => {
          setWishlistOpen(false);
          setSelectedProduct(null);
          setCartOpen(true);
        }}
        onOpenAccountOrAuth={() => {
          setCartOpen(false);
          setWishlistOpen(false);
          setSelectedProduct(null);
          if (!firebaseUser) {
            openAuthForMode('buyer');
            return;
          }
          if (userRole !== 'buyer') {
            setSessionRole('buyer');
          }
          setBuyerAccountTabRequest({ tab: 'profile', nonce: Date.now() });
          setActiveView('orders');
          window.scrollTo({ top: 0 });
        }}
        onOpenSupplierTab={(tab) => {
          setSupplierTab(tab);
          setActiveView('service_supplier');
          window.scrollTo({ top: 0 });
        }}
        onOpenMenu={() => setMobileSidebarOpen((v) => !v)}
      />
      <ComingSoonModal
        feature={comingSoonFeature}
        onClose={() => setComingSoonFeature(null)}
        onExploreActive={(target) => {
          if (target === 'reuse') handleOpenClassifieds();
          else if (target === 'kirana') handleSelectStorefrontSection('groceries');
          else handleSelectStorefrontSection('marketplace');
        }}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <DivineFashionsApp />
    </ErrorBoundary>
  );
}
