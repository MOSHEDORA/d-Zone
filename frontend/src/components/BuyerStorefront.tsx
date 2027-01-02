import { AnimatePresence, motion } from 'motion/react';
import {
  Armchair,
  ArrowRight,
  ArrowUpRight,
  Baby,
  BookOpen,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Copy,
  Droplets,
  Dumbbell,
  Flame,
  Heart,
  HeartPulse,
  Home,
  Laptop,
  LayoutGrid,
  Loader2,
  LocateFixed,
  MapPin,
  Minus,
  Paperclip,
  PhoneCall,
  Plus,
  Search,
  Shirt,
  ShoppingBag,
  ShoppingBasket,
  Smartphone,
  Sparkles,
  Tag,
  TicketPercent,
  Truck,
  Tv,
  User as UserIcon,
  UtensilsCrossed,
  Wallet,
  X,
  Zap,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { fetchSellerScores } from '../lib/commerceOpsClient';
import {
  classifyProductDeliveryTab,
  getEffectiveStockPincode,
  type DeliverySpeedTab,
} from '../lib/deliveryZone';
import { subscribeRealtimeTopic } from '../lib/firebase';
import { formatINR, getDiscountPercent } from '../lib/format';
import {
  addShoppingListAllToCart,
  fetchShoppingList,
  fetchStoreCoupons,
  toggleShoppingListItem,
} from '../lib/storeService';
import {
  evaluateCatalogRegionAvailability,
  fetchPublicServiceRegions,
  type PublicServiceRegionConfig,
} from '../lib/serviceRegionClient';
import {
  logUserTrainingSignal,
  runPythonSmartSearch,
  type PythonSmartSearchResponse,
} from '../lib/pyModelClient';
import {
  detectBrowserGps,
  detectLocationSmart,
  fetchOnlineGeoVendors,
  getLocationPermissionState,
  type LocationPermissionState,
} from '../lib/geoDispatchClient';
import {
  fetchDeliveryPricingQuote,
  type DeliveryPricingQuote,
} from '../lib/deliveryPricingClient';
import {
  computeLocalSimilarProducts,
  fetchRecommendations,
  readRecentViewedProductIds,
} from '../lib/customerPrefsClient';
import { haversineKm } from '../lib/serviceEngine';
import {
  CATEGORY_TILES,
  getCategoryMeta,
  getDeliveryPromise,
  getFirstInStockSize,
  getProductImages,
  getProductSizeStock,
  isSingleVariantProduct,
  normalizeCategory,
  type CartItem,
  type CategoryTileMeta,
  type CouponOffer,
  type GarmentSize,
  type Product,
  type ProductCategory,
  type SellerScoreSummary,
  type ShoppingListItem,
  type StorefrontSection,
  type UserProfile,
  type VendorLocationProfile,
  type WishlistItem,
} from '../types';
import {
  buildProductSuggestionPools,
  MAJOR_INDIAN_CITIES,
} from '../lib/suggestionCatalog';
import { AutocompleteInput, type SuggestionOption } from './AutocompleteInput';
import { AnimatedStatusBadge } from './DeliveryStatusMotion';
import { GeoapifyMap } from './GeoapifyMap';
import { GlossySurface } from './GlossySurface';
import { SmartImage } from './SmartImage';
import heroMarketplaceImg from '../assets/images/hero_marketplace.jpg';
import heroGroceriesImg from '../assets/images/hero_groceries.jpg';
import heroPharmacyImg from '../assets/images/hero_pharmacy.jpg';
import heroFoodImg from '../assets/images/hero_food.jpg';
import { VirtualTrialRoomModal } from './VirtualTrialRoomModal';
import { classifyGarmentSlot, isApparelProduct } from '../lib/outfitAdvisor';
import {
  AFFILIATE_CATALOG,
  affiliateProductToProduct,
  compareAffiliatePrices,
  compareInternalProductWithPartners,
  fetchAffiliateCatalog,
  openPartnerStoreWindow,
  type AffiliateProduct,
} from '../lib/affiliateClient';
import { PriceCompareSection } from './PriceCompareSection';

interface BuyerStorefrontProps {
  storefrontSection: StorefrontSection;
  products: Product[];
  loadingProducts: boolean;
  activeCategory: 'All' | ProductCategory;
  wishlist: WishlistItem[];
  cartItems?: CartItem[];
  userProfile: UserProfile | null;
  isSignedIn: boolean;
  onSelectStorefrontSection: (section: StorefrontSection) => void;
  onCategoryChange: (cat: 'All' | ProductCategory) => void;
  onSelectProduct: (product: Product) => void;
  onQuickAdd: (product: Product, size: GarmentSize) => Promise<void>;
  onBuyNow?: (product: Product, size: GarmentSize) => Promise<void>;
  onUpdateCartQuantity?: (cartItemId: string, quantity: number, verticalKey?: string) => Promise<void>;
  onToggleWishlist: (product: Product) => Promise<void>;
  onOpenWishlist: () => void;
  onOpenAccount: () => void;
  onOpenProfile?: () => void;
  onOpenAttachmentOrder: (desk: 'medicines' | 'kirana') => void;
}

type SortKey = 'featured' | 'discount-desc' | 'fastest' | 'price-asc' | 'price-desc' | 'popular';
type DealFilterKey =
  | 'all'
  | 'sameday'
  | 'under199'
  | 'under499'
  | 'range500_1999'
  | 'deals20'
  | 'veg'
  | 'fast30'
  | 'otc'
  | 'rx';

const GROCERIES_CATEGORY: ProductCategory = 'Groceries & Essentials';
const PHARMACY_CATEGORY: ProductCategory = 'Health & Wellness';
const FOOD_CATEGORY: ProductCategory = 'Food & Restaurants';

const CATEGORY_ICONS: Record<ProductCategory, typeof Shirt> = {
  'Groceries & Essentials': ShoppingBasket,
  'Food & Restaurants': UtensilsCrossed,
  'Mobiles & Tablets': Smartphone,
  'Apparel & Fashion': Shirt,
  'Electronics & Audio': Laptop,
  'TVs & Appliances': Tv,
  'Home & Kitchen': Home,
  'Beauty & Personal Care': Droplets,
  'Furniture & Decor': Armchair,
  'Sports & Mobility': Dumbbell,
  'Toys & Baby Care': Baby,
  'Health & Wellness': HeartPulse,
  'Books, Stationery & Auto': BookOpen,
};

function matchesStorefrontSection(category: ProductCategory, section: StorefrontSection): boolean {
  if (section === 'groceries') return category === GROCERIES_CATEGORY;
  if (section === 'pharmacy') return category === PHARMACY_CATEGORY;
  if (section === 'food') return category === FOOD_CATEGORY;
  return category !== GROCERIES_CATEGORY && category !== PHARMACY_CATEGORY && category !== FOOD_CATEGORY;
}

interface AtelierDepartmentCardProps {
  tile: CategoryTileMeta;
  icon: typeof Shirt;
  thumbnailUrl: string;
  thumbnailFallbackUrl: string;
  isSelected: boolean;
  inStockCount: number;
  minPrice?: number;
  index: number;
  featured?: boolean;
  onSelect: () => void;
}

function AtelierDepartmentCard({
  tile,
  icon: Icon,
  thumbnailUrl,
  thumbnailFallbackUrl,
  isSelected,
  inStockCount,
  minPrice,
  index,
  featured = false,
  onSelect,
}: AtelierDepartmentCardProps) {
  const indexNum = String(index + 1).padStart(2, '0');

  if (featured) {
    return (
      <motion.button
        type="button"
        onClick={onSelect}
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        whileTap={{ scale: 0.99 }}
        transition={{ duration: 0.34, delay: index * 0.05, ease: [0.16, 1, 0.3, 1] }}
        className={`group relative w-full text-left rounded-2xl overflow-hidden grid grid-cols-1 sm:grid-cols-12 sm:h-[236px] transition-all cursor-pointer border ${
          isSelected
            ? 'bg-[#161311] text-[#F8F5EF] border-[#161311] shadow-lg'
            : 'bg-white text-[#161311] border-[#E0D8CC] hover:border-[#161311] hover:shadow-md'
        }`}
      >
        <div className="sm:col-span-6 p-5 sm:p-6 flex flex-col justify-between gap-4 min-h-0">
          <div className="flex items-center justify-between">
            <span
              className={`font-mono text-[11px] tracking-[0.14em] uppercase ${
                isSelected ? 'text-[#D4AF6A]' : 'text-[#665E55]'
              }`}
            >
              {indexNum} · Aisle
            </span>
            <span
              className={`w-8 h-8 rounded-full inline-flex items-center justify-center transition-colors ${
                isSelected
                  ? 'bg-white/12 text-[#F8F5EF]'
                  : 'bg-[#F8F5EF] text-[#161311] group-hover:bg-[#161311] group-hover:text-white'
              }`}
            >
              <Icon className="w-4 h-4" />
            </span>
          </div>

          <div className="space-y-1.5">
            <h3 className="font-editorial text-2xl sm:text-[1.75rem] font-semibold leading-[1.08] tracking-[-0.01em]">
              {tile.shortTitle}
            </h3>
            <p
              className={`text-xs leading-relaxed line-clamp-2 ${
                isSelected ? 'text-[#C8BFB3]' : 'text-[#665E55]'
              }`}
            >
              {tile.subtitle}
            </p>
          </div>

          <div className="flex items-center justify-between gap-2 pt-2 border-t border-current/10">
            <span className="font-mono text-[11px] font-medium tabular-nums">
              {inStockCount > 0 && typeof minPrice === 'number'
                ? `From ${formatINR(minPrice)}`
                : inStockCount > 0
                  ? `${inStockCount} listed`
                  : tile.deliveryNote.replace(/^Delivery in\s*/i, '')}
            </span>
            <ArrowUpRight
              className={`w-4 h-4 transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 ${
                isSelected ? 'text-[#D4AF6A]' : 'text-[#9E1B32]'
              }`}
            />
          </div>
        </div>

        <div className="sm:col-span-6 relative bg-[#EFEAE0] overflow-hidden h-[170px] sm:h-full min-h-0">
          <SmartImage
            src={thumbnailUrl}
            fallbackSrc={thumbnailFallbackUrl}
            alt={tile.shortTitle}
            fallbackLabel={tile.shortTitle}
            className="w-full h-full object-cover transition-transform duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-105"
          />
          {inStockCount > 0 && (
            <span className="absolute bottom-3 right-3 px-2 py-0.5 rounded-full bg-[#161311]/78 backdrop-blur-md text-[#F8F5EF] font-mono text-[10px] tabular-nums">
              {inStockCount} live
            </span>
          )}
        </div>
      </motion.button>
    );
  }

  return (
    <motion.button
      type="button"
      onClick={onSelect}
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      whileTap={{ scale: 0.98 }}
      transition={{ duration: 0.3, delay: Math.min(index * 0.03, 0.24), ease: [0.16, 1, 0.3, 1] }}
      className={`group relative w-full text-left rounded-2xl overflow-hidden flex flex-col justify-between transition-all cursor-pointer border ${
        isSelected
          ? 'bg-[#161311] text-[#F8F5EF] border-[#161311] shadow-md'
          : 'bg-white text-[#161311] border-[#E0D8CC] hover:border-[#161311] hover:shadow-sm'
      }`}
    >
      <div className="relative w-full aspect-[4/3] bg-[#F2ECE3] overflow-hidden border-b border-current/8">
        <SmartImage
          src={thumbnailUrl}
          fallbackSrc={thumbnailFallbackUrl}
          alt={tile.shortTitle}
          fallbackLabel={tile.shortTitle}
          className="w-full h-full object-cover transition-transform duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-105"
        />
        <span
          className={`absolute top-2.5 left-2.5 font-mono text-[10px] px-1.5 py-0.5 rounded backdrop-blur-md ${
            isSelected
              ? 'bg-[#9E1B32] text-white'
              : 'bg-white/88 text-[#161311]'
          }`}
        >
          {indexNum}
        </span>
      </div>

      <div className="p-3.5 sm:p-4 flex flex-col gap-1.5 flex-1 justify-between">
        <div>
          <div className="flex items-start justify-between gap-2">
            <p className="text-[13px] sm:text-sm font-semibold leading-snug line-clamp-1">
              {tile.shortTitle}
            </p>
            <ArrowUpRight
              className={`w-3.5 h-3.5 shrink-0 mt-0.5 transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 ${
                isSelected ? 'text-[#D4AF6A]' : 'text-[#665E55] group-hover:text-[#9E1B32]'
              }`}
            />
          </div>
          <p
            className={`text-[11px] line-clamp-1 mt-0.5 ${
              isSelected ? 'text-[#C8BFB3]' : 'text-[#665E55]'
            }`}
          >
            {tile.subtitle}
          </p>
        </div>

        <div className="flex items-center justify-between pt-2 mt-1 border-t border-current/10 font-mono text-[10px] sm:text-[11px]">
          <span className="tabular-nums font-medium">
            {inStockCount > 0 && typeof minPrice === 'number'
              ? `From ${formatINR(minPrice)}`
              : tile.deliveryNote.replace(/^Delivery in\s*/i, '')}
          </span>
          <span
            className={isSelected ? 'text-[#D4AF6A]' : 'text-[#665E55]'}
          >
            {inStockCount > 0 ? `${inStockCount}` : '—'}
          </span>
        </div>
      </div>
    </motion.button>
  );
}

function resolveCatalogBuyerLocation(
  searchLocation: string,
  buyerGeo: { city?: string; postalCode?: string },
  userProfile?: UserProfile | null
): { buyerCity: string; buyerPostalCode: string } {
  const cleanLoc = searchLocation.trim();
  const typedPin = /^\d{3,6}$/.test(cleanLoc) ? cleanLoc : '';
  if (typedPin) {
    const geoMatchedPin =
      buyerGeo.postalCode && buyerGeo.postalCode.replace(/\s+/g, '') === typedPin;
    return {
      buyerCity: geoMatchedPin ? buyerGeo.city || '' : '',
      buyerPostalCode: typedPin,
    };
  }
  if (cleanLoc.length >= 2) {
    return {
      buyerCity: cleanLoc,
      buyerPostalCode: buyerGeo.postalCode || '',
    };
  }
  return {
    buyerCity: buyerGeo.city || userProfile?.city || '',
    buyerPostalCode: buyerGeo.postalCode || userProfile?.postalCode || '',
  };
}

export function BuyerStorefront({
  storefrontSection,
  products,
  loadingProducts,
  activeCategory,
  wishlist,
  cartItems = [],
  userProfile,
  isSignedIn,
  onSelectStorefrontSection,
  onCategoryChange,
  onSelectProduct,
  onQuickAdd,
  onBuyNow,
  onUpdateCartQuantity,
  onToggleWishlist,
  onOpenWishlist,
  onOpenAccount,
  onOpenProfile,
  onOpenAttachmentOrder,
}: BuyerStorefrontProps) {
  const [deliverySpeedTab, setDeliverySpeedTab] = useState<DeliverySpeedTab>('normal');
  const [editingLocation, setEditingLocation] = useState(false);
  const [copiedCouponCode, setCopiedCouponCode] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchLocation, setSearchLocation] = useState(
    userProfile?.postalCode || userProfile?.city || ''
  );
  const [searchingPython, setSearchingPython] = useState(false);
  const [pythonProductResult, setPythonProductResult] =
    useState<PythonSmartSearchResponse | null>(null);
  const [visibleCount, setVisibleCount] = useState(36);
  const [sortBy, setSortBy] = useState<SortKey>('featured');
  const [dealFilter, setDealFilter] = useState<DealFilterKey>('all');
  const [foodCuisineFilter, setFoodCuisineFilter] = useState<string>('All');
  const [addingId, setAddingId] = useState<string | null>(null);
  const [updatingCartId, setUpdatingCartId] = useState<string | null>(null);
  const [cardSelectedSize, setCardSelectedSize] = useState<Record<string, GarmentSize>>({});
  const [cardImageIndex, setCardImageIndex] = useState<Record<string, number>>({});
  const [feedbackKind, setFeedbackKind] = useState<'suggestion' | 'feedback'>('suggestion');
  const [trialRoomOpen, setTrialRoomOpen] = useState(false);
  const [trialInitialTop, setTrialInitialTop] = useState<Product | null>(null);
  const [trialInitialBottom, setTrialInitialBottom] = useState<Product | null>(null);

  const [affiliateCatalog, setAffiliateCatalog] = useState<AffiliateProduct[]>(AFFILIATE_CATALOG);

  useEffect(() => {
    let active = true;
    void fetchAffiliateCatalog().then((list) => {
      if (active && list.length > 0) setAffiliateCatalog(list);
    });
    return () => {
      active = false;
    };
  }, []);

  const apparelProducts = useMemo(() => {
    const liveApparel = products.filter((p) => isApparelProduct(p));
    const partnerApparel = affiliateCatalog
      .filter((aff) => isApparelProduct({ category: aff.category, title: aff.title, subCategory: aff.subCategory }))
      .map(affiliateProductToProduct);
    return [...liveApparel, ...partnerApparel];
  }, [products, affiliateCatalog]);

  const openTrialRoomWithProduct = (product?: Product | null) => {
    if (product) {
      const slot = classifyGarmentSlot(product);
      if (slot === 'bottom') {
        setTrialInitialBottom(product);
        setTrialInitialTop(null);
      } else {
        setTrialInitialTop(product);
        setTrialInitialBottom(null);
      }
    } else {
      setTrialInitialTop(null);
      setTrialInitialBottom(null);
    }
    setTrialRoomOpen(true);
  };
  const [feedbackText, setFeedbackText] = useState('');
  const [feedbackRating, setFeedbackRating] = useState<number>(5);
  const [feedbackSent, setFeedbackSent] = useState(false);
  const [submittingFeedback, setSubmittingFeedback] = useState(false);
  const [sellerScores, setSellerScores] = useState<Record<string, SellerScoreSummary>>({});
  const [onlineSellers, setOnlineSellers] = useState<VendorLocationProfile[]>([]);
  const [recommendedProducts, setRecommendedProducts] = useState<Product[]>([]);
  const [recommendedReason, setRecommendedReason] = useState<string>('');

  useEffect(() => {
    if (products.length === 0) return;
    let active = true;
    const local = computeLocalSimilarProducts({
      products,
      cartItems,
      viewedIds: readRecentViewedProductIds(),
      limit: 8,
    });
    setRecommendedProducts(local.products);
    setRecommendedReason(local.reason);
    void fetchRecommendations({ limit: 8 }).then((res) => {
      if (!active || !res || !Array.isArray(res.products) || res.products.length === 0) return;
      setRecommendedProducts(res.products);
      if (res.reason) setRecommendedReason(res.reason);
    });
    return () => {
      active = false;
    };
  }, [products.length, cartItems?.length, isSignedIn]);
  const [buyerGeo, setBuyerGeo] = useState<{
    lat: number;
    lng: number;
    label: string;
    city?: string;
    postalCode?: string;
    areaName?: string;
    formattedAddress?: string;
    accuracyMeters?: number;
    hasCoords: boolean;
    fromGps?: boolean;
  }>({
    lat: 12.9716,
    lng: 77.5946,
    label: userProfile?.city || '',
    city: userProfile?.city || '',
    postalCode: userProfile?.postalCode || '',
    areaName: '',
    formattedAddress: '',
    hasCoords: false,
    fromGps: false,
  });
  const [publicRegions, setPublicRegions] = useState<PublicServiceRegionConfig | null>(null);
  const [storeCoupons, setStoreCoupons] = useState<CouponOffer[]>([]);
  const [shoppingList, setShoppingList] = useState<ShoppingListItem[]>([]);
  const [showShoppingListPanel, setShowShoppingListPanel] = useState(false);
  const [busyShoppingList, setBusyShoppingList] = useState(false);
  const [shoppingListNotice, setShoppingListNotice] = useState('');
  const [gpsPermission, setGpsPermission] = useState<LocationPermissionState>('prompt');
  const [gpsErrorMsg, setGpsErrorMsg] = useState('');
  const [areaFuelQuote, setAreaFuelQuote] = useState<DeliveryPricingQuote | null>(null);
  const [showVerticalGeoMap, setShowVerticalGeoMap] = useState(true);
  const [selectedMapSellerId, setSelectedMapSellerId] = useState<string | null>(null);
  const [pinningGeo, setPinningGeo] = useState(false);
  const [sellerSearchQuery, setSellerSearchQuery] = useState('');
  const [selectedSellerFilterId, setSelectedSellerFilterId] = useState<string | null>(null);
  const skipNextSearchLocGeocodeRef = useRef(false);

  useEffect(() => {
    void fetchOnlineGeoVendors('seller')
      .then((list) => setOnlineSellers(list))
      .catch(() => {});
    void getLocationPermissionState().then(setGpsPermission);
  }, [storefrontSection]);

  useEffect(() => {
    const loadRegions = () => {
      void fetchPublicServiceRegions().then(setPublicRegions).catch(() => {});
    };
    loadRegions();
    void fetchStoreCoupons().then(setStoreCoupons).catch(() => {});
    return subscribeRealtimeTopic(['regions', 'admin'], loadRegions, 20000);
  }, []);

  useEffect(() => {
    if (!isSignedIn) {
      setShoppingList([]);
      return;
    }
    const loadList = () => {
      void fetchShoppingList().then(setShoppingList).catch(() => {});
    };
    loadList();
    return subscribeRealtimeTopic(['shopping_list'], loadList, 25000);
  }, [isSignedIn]);

  useEffect(() => {
    let active = true;
    const targetCity = buyerGeo.label && buyerGeo.label !== 'Pinned' && buyerGeo.label !== 'My GPS'
      ? buyerGeo.label
      : searchLocation.trim() || userProfile?.city || 'Bengaluru';
    const vert =
      storefrontSection === 'groceries'
        ? 'kirana'
        : storefrontSection === 'food'
          ? 'food'
          : storefrontSection === 'pharmacy'
            ? 'medicines'
            : 'marketplace';
    void fetchDeliveryPricingQuote({
      city: /^\d{6}$/.test(targetCity) ? '' : targetCity,
      postalCode: /^\d{6}$/.test(targetCity) ? targetCity : userProfile?.postalCode || '',
      vertical: vert,
      subtotal: 0,
    })
      .then((q) => {
        if (active) setAreaFuelQuote(q);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [buyerGeo.label, searchLocation, storefrontSection, userProfile?.city, userProfile?.postalCode]);

  const handleUseBrowserGps = async () => {
    setPinningGeo(true);
    setGpsErrorMsg('');
    try {
      const loc = await detectBrowserGps({
        city: searchLocation.trim() && !/^\d{6}$/.test(searchLocation.trim()) ? searchLocation.trim() : '',
        postalCode: /^\d{6}$/.test(searchLocation.trim()) ? searchLocation.trim() : '',
      });
      const label = [loc.areaName, loc.city].filter(Boolean).join(', ') || loc.postalCode || 'My GPS';
      setBuyerGeo({
        lat: loc.lat,
        lng: loc.lng,
        label,
        city: loc.city || '',
        postalCode: loc.postalCode || '',
        areaName: loc.areaName || '',
        formattedAddress: loc.formattedAddress || '',
        accuracyMeters: loc.accuracyMeters,
        hasCoords: true,
        fromGps: true,
      });
      if (loc.postalCode || loc.city) {
        skipNextSearchLocGeocodeRef.current = true;
        setSearchLocation(loc.postalCode || loc.city);
      }
      setGpsPermission('granted');
    } catch (err) {
      const perm = await getLocationPermissionState();
      setGpsPermission(perm);
      setGpsErrorMsg(
        err instanceof Error
          ? err.message
          : 'Unable to access GPS. Allow browser Location permission and try again.'
      );
    } finally {
      setPinningGeo(false);
    }
  };

  const didAutoDetectLocationRef = useRef(false);

  // Auto-detect customer location once when app loads (silent GPS first, smart fallback second).
  useEffect(() => {
    if (didAutoDetectLocationRef.current) return;
    if (searchLocation.trim() || buyerGeo.fromGps) {
      didAutoDetectLocationRef.current = true;
      return;
    }
    didAutoDetectLocationRef.current = true;
    let active = true;
    const autoDetect = async () => {
      try {
        const loc = await detectBrowserGps({
          city: userProfile?.city || '',
          postalCode: userProfile?.postalCode || '',
        });
        if (!active) return;
        const label = [loc.areaName, loc.city].filter(Boolean).join(', ') || loc.postalCode || 'My GPS';
        setBuyerGeo({
          lat: loc.lat,
          lng: loc.lng,
          label,
          city: loc.city || '',
          postalCode: loc.postalCode || '',
          areaName: loc.areaName || '',
          formattedAddress: loc.formattedAddress || '',
          accuracyMeters: loc.accuracyMeters,
          hasCoords: true,
          fromGps: true,
        });
        if (loc.postalCode || loc.city) {
          skipNextSearchLocGeocodeRef.current = true;
          setSearchLocation((prev) => prev || loc.postalCode || loc.city);
        }
        setGpsPermission('granted');
      } catch {
        // Silently fall back to smart location lookup (profile/IP/default) without showing an error banner on initial load.
        try {
          const fallback = await detectLocationSmart({
            city: userProfile?.city || '',
            postalCode: userProfile?.postalCode || '',
          });
          if (!active) return;
          if (fallback.city || fallback.postalCode) {
            const label = [fallback.areaName, fallback.city].filter(Boolean).join(', ') || fallback.postalCode || 'Detected';
            setBuyerGeo({
              lat: fallback.lat,
              lng: fallback.lng,
              label,
              city: fallback.city || '',
              postalCode: fallback.postalCode || '',
              areaName: fallback.areaName || '',
              formattedAddress: fallback.formattedAddress || '',
              accuracyMeters: fallback.accuracyMeters,
              hasCoords: Math.abs(fallback.lat) > 0.001 || Math.abs(fallback.lng) > 0.001,
              fromGps: false,
            });
            skipNextSearchLocGeocodeRef.current = true;
            setSearchLocation((prev) => prev || fallback.postalCode || fallback.city);
          }
        } catch {
          // Ignore quietly; user can still set PIN/GPS manually
        }
      }
    };
    void autoDetect();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    setSearchQuery('');
    setSellerSearchQuery('');
    setSelectedSellerFilterId(null);
    setSelectedMapSellerId(null);
    setPythonProductResult(null);
    setVisibleCount(36);
    setDealFilter('all');
    setFoodCuisineFilter('All');
    if (storefrontSection === 'groceries' || storefrontSection === 'food') {
      setDeliverySpeedTab('quick');
    } else {
      setDeliverySpeedTab('normal');
    }
  }, [storefrontSection]);

  useEffect(() => {
    if (!searchLocation && (userProfile?.postalCode || userProfile?.city)) {
      setSearchLocation(userProfile.postalCode || userProfile.city || '');
    }
  }, [userProfile?.postalCode, userProfile?.city, searchLocation]);

  const scrollToCatalog = () => {
    window.setTimeout(() => {
      const el = document.getElementById('dzone-catalog');
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 40);
  };

  const handleSelectTile = (cat: 'All' | ProductCategory) => {
    onCategoryChange(cat);
    scrollToCatalog();
  };

  const handleRunPythonProductSearch = async (e?: FormEvent, scrollAfter = false) => {
    if (e) e.preventDefault();
    const q = searchQuery.trim();
    const loc = searchLocation.trim();
    if (!q && !loc) {
      setPythonProductResult(null);
      return;
    }
    if (scrollAfter) {
      scrollToCatalog();
    }
    setSearchingPython(true);
    try {
      const isPin = /^\d{6}$/.test(loc);
      const forcedCategory =
        storefrontSection === 'groceries'
          ? GROCERIES_CATEGORY
          : storefrontSection === 'pharmacy'
            ? PHARMACY_CATEGORY
            : storefrontSection === 'food'
              ? FOOD_CATEGORY
              : '';
      const verticalKey =
        storefrontSection === 'groceries'
          ? 'kirana'
          : storefrontSection === 'pharmacy'
            ? 'medicines'
            : storefrontSection === 'food'
              ? 'food'
              : 'marketplace';
      const res = await runPythonSmartSearch({
        query: q,
        mode: 'product',
        vertical: verticalKey,
        category: forcedCategory,
        city: isPin ? '' : loc,
        postalCode: isPin ? loc : '',
      });
      setPythonProductResult(res);
      if (res.resolvedLocation?.hasCoords) {
        setBuyerGeo({
          lat: res.resolvedLocation.lat,
          lng: res.resolvedLocation.lng,
          label:
            res.resolvedLocation.city ||
            res.resolvedLocation.areaName ||
            res.resolvedLocation.postalCode ||
            loc,
          hasCoords: true,
        });
      }
    } catch {
      // Non-blocking fallback
    } finally {
      setSearchingPython(false);
    }
  };

  useEffect(() => {
    void fetchSellerScores()
      .then((scores) => setSellerScores(scores))
      .catch(() => {});
  }, []);

  // Auto-train backend search keywords
  useEffect(() => {
    const clean = searchQuery.trim();
    if (clean.length < 2) return;
    const timer = window.setTimeout(() => {
      void logUserTrainingSignal({
        eventType: 'search',
        text: clean,
        category:
          storefrontSection === 'groceries'
            ? GROCERIES_CATEGORY
            : storefrontSection === 'pharmacy'
              ? PHARMACY_CATEGORY
              : storefrontSection === 'food'
                ? FOOD_CATEGORY
                : activeCategory !== 'All'
                  ? activeCategory
                  : undefined,
        userLabel: userProfile?.email || 'shopper',
      });
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [searchQuery, activeCategory, storefrontSection, userProfile?.email]);

  const handleSubmitCustomerSignal = async (e: FormEvent) => {
    e.preventDefault();
    const clean = feedbackText.trim();
    if (clean.length < 3 || submittingFeedback) return;
    setSubmittingFeedback(true);
    try {
      await logUserTrainingSignal({
        eventType: feedbackKind,
        text: clean,
        category:
          storefrontSection === 'groceries'
            ? GROCERIES_CATEGORY
            : storefrontSection === 'pharmacy'
              ? PHARMACY_CATEGORY
              : storefrontSection === 'food'
                ? FOOD_CATEGORY
                : activeCategory !== 'All'
                  ? activeCategory
                  : undefined,
        rating: feedbackKind === 'feedback' ? feedbackRating : undefined,
        userLabel: userProfile?.displayName || userProfile?.email || 'shopper',
      });
      setFeedbackText('');
      setFeedbackSent(true);
      window.setTimeout(() => setFeedbackSent(false), 4000);
    } finally {
      setSubmittingFeedback(false);
    }
  };

  const wishlistIds = useMemo(() => new Set(wishlist.map((w) => w.productId)), [wishlist]);

  // ONLY available active products in SQL database (status === 'active' and stock > 0), zero dummy/simulated stock
  const databaseAvailableProducts = useMemo(
    () => products.filter((p) => p.status === 'active' && p.stock > 0),
    [products]
  );

  // Scoped cleanly to the selected top-bar screen: Marketplace (All Others), Groceries & Kirana, or Health & Pharmacy
  // Mixes D-Zone seller products with live affiliate products so search filters both together.
  const sectionProducts = useMemo(() => {
    const ownIds = new Set(databaseAvailableProducts.map((p) => p.productId));
    const partnerProducts = affiliateCatalog
      .filter((aff) => !ownIds.has(aff.id))
      .map(affiliateProductToProduct);
    return [...databaseAvailableProducts, ...partnerProducts].filter((p) =>
      matchesStorefrontSection(normalizeCategory(p.category), storefrontSection)
    );
  }, [databaseAvailableProducts, affiliateCatalog, storefrontSection]);

  // Separate category counts for the Marketplace departments (excluding Groceries, Health & Food)
  const marketplaceTiles = useMemo(
    () =>
      CATEGORY_TILES.filter(
        (tile) =>
          tile.id !== GROCERIES_CATEGORY &&
          tile.id !== PHARMACY_CATEGORY &&
          tile.id !== FOOD_CATEGORY
      ),
    []
  );

  const productSuggestions = useMemo(
    () => buildProductSuggestionPools(sectionProducts, [], activeCategory),
    [sectionProducts, activeCategory]
  );

  const locationSuggestions = useMemo<SuggestionOption[]>(() => {
    const items: SuggestionOption[] = [];
    if (userProfile?.city) items.push({ value: userProfile.city, meta: 'Your City' });
    if (userProfile?.postalCode) items.push({ value: userProfile.postalCode, meta: 'Your PIN' });
    for (const c of MAJOR_INDIAN_CITIES) {
      if (c.toLowerCase() !== (userProfile?.city || '').toLowerCase()) {
        items.push({ value: c, group: 'City' });
      }
    }
    return items;
  }, [userProfile?.city, userProfile?.postalCode]);

  const { categoryStats, categoryThumbnails } = useMemo(() => {
    const stats: Partial<Record<ProductCategory, number>> = {};
    const thumbs: Partial<Record<ProductCategory, { imageUrl: string; fallbackUrl: string }>> = {};
    for (const tile of marketplaceTiles) {
      stats[tile.id] = 0;
      thumbs[tile.id] = {
        imageUrl: tile.thumbnailUrl,
        fallbackUrl: tile.thumbnailFallbackUrl,
      };
    }
    for (const p of sectionProducts) {
      const normalized = normalizeCategory(p.category);
      const nextCount = (stats[normalized] || 0) + 1;
      stats[normalized] = nextCount;
      if (p.imageUrl && nextCount === 1) {
        thumbs[normalized] = {
          imageUrl: p.imageUrl,
          fallbackUrl: thumbs[normalized]?.fallbackUrl || p.imageUrl,
        };
      }
    }
    return { categoryStats: stats, categoryThumbnails: thumbs };
  }, [marketplaceTiles, sectionProducts]);

  const nearbySellerDistanceMap = useMemo(() => {
    const map: Record<string, number> = {};
    if (pythonProductResult?.nearbyVendorMatches) {
      for (const m of pythonProductResult.nearbyVendorMatches) {
        map[m.vendorId] = m.distanceKm;
      }
    }
    return map;
  }, [pythonProductResult]);

  const isGlobalSearchActive = searchQuery.trim().length > 0;
  const isHyperlocalSection =
    storefrontSection === 'groceries' ||
    storefrontSection === 'food' ||
    storefrontSection === 'pharmacy';
  const HYPERLOCAL_MAX_RADIUS_KM = 20;
  const [nearbyRadiusKm, setNearbyRadiusKm] = useState<3 | 5 | 10 | 20>(10);

  useEffect(() => {
    if (skipNextSearchLocGeocodeRef.current) {
      skipNextSearchLocGeocodeRef.current = false;
      return;
    }
    const cleanLoc = searchLocation.trim();
    if (!cleanLoc && !isHyperlocalSection) {
      return;
    }
    if ((!cleanLoc && buyerGeo.hasCoords) || buyerGeo.fromGps) return;
    let active = true;
    const isPin = /^\d{6}$/.test(cleanLoc);
    const timer = window.setTimeout(() => {
      void detectLocationSmart({
        city: isPin ? '' : cleanLoc || userProfile?.city || 'Bengaluru',
        postalCode: isPin ? cleanLoc : userProfile?.postalCode || '',
      })
        .then((loc) => {
          if (active && (Math.abs(loc.lat) > 0.001 || Math.abs(loc.lng) > 0.001)) {
            setBuyerGeo({
              lat: loc.lat,
              lng: loc.lng,
              label: loc.city || loc.postalCode || cleanLoc || 'Pinned',
              city: loc.city || (!isPin ? cleanLoc : ''),
              postalCode: loc.postalCode || (isPin ? cleanLoc : ''),
              hasCoords: true,
            });
          }
        })
        .catch(() => {});
    }, cleanLoc ? 280 : 0);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [isHyperlocalSection, searchLocation, userProfile?.city, userProfile?.postalCode]);

  const liveSellerDistanceMap = useMemo(() => {
    const map: Record<string, number> = { ...nearbySellerDistanceMap };
    if (buyerGeo.hasCoords) {
      for (const v of onlineSellers) {
        if (Math.abs(v.lat) > 0.001 || Math.abs(v.lng) > 0.001) {
          map[v.vendorId] = haversineKm(buyerGeo.lat, buyerGeo.lng, v.lat, v.lng);
        }
      }
    }
    return map;
  }, [buyerGeo.hasCoords, buyerGeo.lat, buyerGeo.lng, onlineSellers, nearbySellerDistanceMap]);

  // Separate Seller Directory strictly scoped to the active vertical (Kirana, Food, Medicines, or Others)
  const sectionSellers = useMemo(() => {
    const byId: Record<
      string,
      {
        sellerId: string;
        storeName: string;
        city: string;
        areaName: string;
        itemCount: number;
        distanceKm?: number;
        score?: SellerScoreSummary;
      }
    > = {};

    const geoBySellerId: Record<string, VendorLocationProfile> = {};
    for (const v of onlineSellers) {
      geoBySellerId[v.vendorId] = v;
    }

    for (const p of sectionProducts) {
      const geo = geoBySellerId[p.sellerId];
      if (!byId[p.sellerId]) {
        const dist =
          buyerGeo.hasCoords && geo && (Math.abs(geo.lat) > 0.001 || Math.abs(geo.lng) > 0.001)
            ? haversineKm(buyerGeo.lat, buyerGeo.lng, geo.lat, geo.lng)
            : nearbySellerDistanceMap[p.sellerId];
        byId[p.sellerId] = {
          sellerId: p.sellerId,
          storeName: p.storeName || geo?.businessName || 'D-Zone Seller',
          city: geo?.city || '',
          areaName: geo?.areaName || '',
          itemCount: 0,
          distanceKm: dist,
          score: sellerScores[p.sellerId],
        };
      }
      byId[p.sellerId].itemCount += 1;
    }

    const qSeller = sellerSearchQuery.trim().toLowerCase();
    return Object.values(byId)
      .filter((s) => {
        if (isHyperlocalSection && buyerGeo.hasCoords && typeof s.distanceKm === 'number' && s.distanceKm > nearbyRadiusKm) {
          return false;
        }
        if (!qSeller) return true;
        return `${s.storeName} ${s.city} ${s.areaName}`.toLowerCase().includes(qSeller);
      })
      .sort((a, b) => {
        if (typeof a.distanceKm === 'number' && typeof b.distanceKm === 'number') {
          return a.distanceKm - b.distanceKm;
        }
        return b.itemCount - a.itemCount;
      });
  }, [sectionProducts, onlineSellers, buyerGeo, nearbySellerDistanceMap, sellerScores, sellerSearchQuery, isHyperlocalSection, nearbyRadiusKm]);

  const activeCustomerLoc = useMemo(() => {
    const resolved = resolveCatalogBuyerLocation(searchLocation, buyerGeo, userProfile);
    return {
      city: resolved.buyerCity,
      postalCode: resolved.buyerPostalCode,
      lat: buyerGeo.lat,
      lng: buyerGeo.lng,
      hasCoords: buyerGeo.hasCoords,
    };
  }, [searchLocation, buyerGeo, userProfile]);

  const productDeliveryMap = useMemo(() => {
    const map: Record<string, ReturnType<typeof classifyProductDeliveryTab>> = {};
    for (const p of sectionProducts) {
      map[p.productId] = classifyProductDeliveryTab(
        p,
        activeCustomerLoc,
        liveSellerDistanceMap[p.sellerId]
      );
    }
    return map;
  }, [sectionProducts, activeCustomerLoc, liveSellerDistanceMap]);

  const baseFilteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const qTokens = q.split(/\s+/).filter((t) => t.length >= 2);
    const pyMatchedCats = (pythonProductResult?.matchedCategories || []).map((m) => m.category);
    const pyKeywords = pythonProductResult?.extractedKeywords || [];
    const pyMaxPrice = pythonProductResult?.detectedMaxPrice ?? null;

    const list = sectionProducts.filter((p) => {
      if (selectedSellerFilterId && p.sellerId !== selectedSellerFilterId) return false;
      if (isHyperlocalSection && buyerGeo.hasCoords) {
        const distKm = liveSellerDistanceMap[p.sellerId];
        if (typeof distKm === 'number' && distKm > nearbyRadiusKm) {
          return false;
        }
      }
      const normalized = normalizeCategory(p.category);
      if (storefrontSection === 'marketplace' && !q && activeCategory !== 'All' && normalized !== activeCategory) {
        return false;
      }
      if (pyMaxPrice !== null && p.price > pyMaxPrice) return false;

      if (dealFilter === 'sameday') {
        if (!getDeliveryPromise(normalized, p.attributes?.prepTimeMins).isSameDay) return false;
      }
      if (dealFilter === 'under199' && p.price > 199) return false;
      if (dealFilter === 'under499' && p.price > 499) return false;
      if (dealFilter === 'range500_1999' && (p.price < 500 || p.price > 1999)) return false;
      if (dealFilter === 'deals20' && getDiscountPercent(p.price, p.mrp) < 20) return false;
      if (dealFilter === 'fast30') {
        if (getDeliveryPromise(normalized, p.attributes?.prepTimeMins).sortMinutes > 35) return false;
      }
      if (dealFilter === 'otc') {
        const rx = String(p.attributes?.prescriptionType || 'OTC').toLowerCase();
        if (rx.includes('rx') || rx.includes('prescription required')) return false;
      }
      if (dealFilter === 'rx') {
        const rx = String(p.attributes?.prescriptionType || '').toLowerCase();
        if (!rx.includes('rx') && !rx.includes('prescription')) return false;
      }
      if (dealFilter === 'veg') {
        const dt = String(p.attributes?.dietaryType || p.color || '').toLowerCase();
        if (dt !== 'veg' && !dt.includes('pure veg') && dt !== 'vegan' && !dt.includes('vegetarian')) {
          return false;
        }
      }
      if (storefrontSection === 'food' && foodCuisineFilter !== 'All') {
        const c = String(p.attributes?.cuisine || p.subCategory || '').toLowerCase();
        if (!c.includes(foodCuisineFilter.toLowerCase())) return false;
      }

      if (!q) return true;

      const fullHaystack =
        `${p.title} ${p.brand} ${p.category} ${normalized} ${p.subCategory} ${p.fabric} ${p.description} ${p.storeName} ${getEffectiveStockPincode(p)}`.toLowerCase();
      if (fullHaystack.includes(q)) return true;
      if (qTokens.length > 1 && qTokens.every((tok) => fullHaystack.includes(tok))) return true;

      if (pythonProductResult) {
        const catHit = pyMatchedCats.includes(normalized);
        const kwHit = pyKeywords.some((k) => fullHaystack.includes(k.toLowerCase()));
        return catHit || kwHit;
      }
      return false;
    });

    const isAffiliateOrExternal = (p: Product) =>
      p.sellerId === '__affiliate_partner__' || p.sellerId === '__online_brand_catalog__';

    return [...list].sort((a, b) => {
      const aExt = isAffiliateOrExternal(a) ? 1 : 0;
      const bExt = isAffiliateOrExternal(b) ? 1 : 0;
      if (aExt !== bExt) return aExt - bExt;

      if (sortBy === 'price-asc') return a.price - b.price;
      if (sortBy === 'price-desc') return b.price - a.price;
      if (sortBy === 'popular') return b.soldCount - a.soldCount;
      if (sortBy === 'discount-desc') {
        return getDiscountPercent(b.price, b.mrp) - getDiscountPercent(a.price, a.mrp);
      }
      if (sortBy === 'fastest') {
        const diff =
          getDeliveryPromise(a.category, a.attributes?.prepTimeMins).sortMinutes -
          getDeliveryPromise(b.category, b.attributes?.prepTimeMins).sortMinutes;
        if (diff !== 0) return diff;
      }

      if (Object.keys(liveSellerDistanceMap).length > 0) {
        const da = liveSellerDistanceMap[a.sellerId] ?? Number.MAX_SAFE_INTEGER;
        const db = liveSellerDistanceMap[b.sellerId] ?? Number.MAX_SAFE_INTEGER;
        if (da !== db) return da - db;
      }
      return 0;
    });
  }, [
    sectionProducts,
    storefrontSection,
    activeCategory,
    searchQuery,
    selectedSellerFilterId,
    sortBy,
    dealFilter,
    foodCuisineFilter,
    pythonProductResult,
    liveSellerDistanceMap,
    nearbyRadiusKm,
    isHyperlocalSection,
    buyerGeo.hasCoords,
  ]);

  const isQuickOnlySection = storefrontSection === 'groceries' || storefrontSection === 'food';
  const effectiveDeliveryTab: DeliverySpeedTab = isQuickOnlySection ? 'quick' : deliverySpeedTab;

  const deliveryTabCounts = useMemo(() => {
    let quick = 0;
    let normal = 0;
    for (const p of baseFilteredProducts) {
      const info = productDeliveryMap[p.productId];
      if (info?.tab === 'quick') quick += 1;
      if (!info?.isQuickOnlyCategory) normal += 1;
    }
    return { quick, normal };
  }, [baseFilteredProducts, productDeliveryMap]);

  const filteredProducts = useMemo(
    () =>
      baseFilteredProducts.filter((p) => {
        const info = productDeliveryMap[p.productId];
        if (effectiveDeliveryTab === 'quick') {
          return (info?.tab || 'normal') === 'quick';
        }
        return !info?.isQuickOnlyCategory;
      }),
    [baseFilteredProducts, productDeliveryMap, effectiveDeliveryTab]
  );

  useEffect(() => {
    setVisibleCount(36);
  }, [
    storefrontSection,
    activeCategory,
    searchQuery,
    selectedSellerFilterId,
    sortBy,
    dealFilter,
    foodCuisineFilter,
    effectiveDeliveryTab,
  ]);

  const visibleProducts = useMemo(
    () => filteredProducts.slice(0, visibleCount),
    [filteredProducts, visibleCount]
  );

  type HeroSpotlightSlide = {
    id: string;
    eyebrow: string;
    badgeLabel: string;
    badgeTone: 'crimson' | 'gold' | 'partner';
    title: string;
    imageUrl: string;
    price: number;
    mrp: number;
    discountPct: number;
    kind: 'internal' | 'affiliate';
    internalProduct?: Product;
    affiliateUrl?: string;
  };

  const heroSpotlightSlides = useMemo<HeroSpotlightSlide[]>(() => {
    const isExternal = (p: Product) =>
      p.sellerId === '__affiliate_partner__' || p.sellerId === '__online_brand_catalog__';

    const ownProducts = sectionProducts.filter((p) => !isExternal(p) && Boolean(p.imageUrl || p.imageUrls?.[0]));

    const toMillis = (ts: unknown): number => {
      if (!ts) return 0;
      if (typeof ts === 'number') return ts;
      if (typeof ts === 'string') {
        const parsed = Date.parse(ts);
        return Number.isNaN(parsed) ? 0 : parsed;
      }
      if (typeof ts === 'object' && ts !== null && 'toMillis' in ts && typeof (ts as { toMillis: () => number }).toMillis === 'function') {
        return (ts as { toMillis: () => number }).toMillis();
      }
      if (typeof ts === 'object' && ts !== null && 'seconds' in ts && typeof (ts as { seconds: number }).seconds === 'number') {
        return (ts as { seconds: number }).seconds * 1000;
      }
      return 0;
    };

    const usedIds = new Set<string>();
    const slides: HeroSpotlightSlide[] = [];

    // 1. Best-offer D-Zone products first
    const bestOwnOffers = [...ownProducts]
      .map((p) => ({ p, disc: getDiscountPercent(p.price, p.mrp) }))
      .filter((x) => x.disc >= 10)
      .sort((a, b) => b.disc - a.disc);

    for (const { p, disc } of bestOwnOffers.slice(0, 3)) {
      if (usedIds.has(p.productId)) continue;
      usedIds.add(p.productId);
      slides.push({
        id: `own-offer-${p.productId}`,
        eyebrow: `${p.brand || 'D-Zone'} · Best Offer`,
        badgeLabel: `HOT OFFER · -${disc}%`,
        badgeTone: 'crimson',
        title: p.title,
        imageUrl: p.imageUrls?.[0] || p.imageUrl || '',
        price: p.price,
        mrp: p.mrp,
        discountPct: disc,
        kind: 'internal',
        internalProduct: p,
      });
    }

    // 2. Latest D-Zone arrivals
    const latestOwn = [...ownProducts].sort(
      (a, b) =>
        Math.max(toMillis(b.updatedAt), toMillis(b.createdAt)) -
        Math.max(toMillis(a.updatedAt), toMillis(a.createdAt))
    );

    for (const p of latestOwn) {
      if (slides.length >= 6) break;
      if (usedIds.has(p.productId)) continue;
      usedIds.add(p.productId);
      const disc = getDiscountPercent(p.price, p.mrp);
      slides.push({
        id: `own-new-${p.productId}`,
        eyebrow: `${p.brand || 'D-Zone'} · Latest Arrival`,
        badgeLabel: disc >= 15 ? `NEW · -${disc}% OFF` : 'NEW ARRIVAL',
        badgeTone: 'gold',
        title: p.title,
        imageUrl: p.imageUrls?.[0] || p.imageUrl || '',
        price: p.price,
        mrp: p.mrp,
        discountPct: disc,
        kind: 'internal',
        internalProduct: p,
      });
    }

    // 3. Top affiliate partner offers (Amazon, Flipkart, Meesho) only after our own products
    if (slides.length < 6) {
      const partnerCandidates = [...affiliateCatalog]
        .filter((aff) => Boolean(aff.imageUrl))
        .map((aff) => {
          const cmp = compareAffiliatePrices(aff, null);
          const disc = getDiscountPercent(cmp.lowestPrice, aff.mrp);
          return { aff, cmp, disc };
        })
        .sort((a, b) => b.disc - a.disc);

      for (const { aff, cmp, disc } of partnerCandidates) {
        if (slides.length >= 6) break;
        const affTargetUrl =
          cmp.lowestStore === 'flipkart'
            ? cmp.flipkartUrl
            : cmp.amazonUrl;
        slides.push({
          id: `aff-offer-${aff.id}`,
          eyebrow: `${aff.brand} · Partner Offer`,
          badgeLabel: disc > 0 ? `DEAL · -${disc}% OFF` : 'PARTNER DEAL',
          badgeTone: 'partner',
          title: aff.title,
          imageUrl: aff.imageUrl,
          price: cmp.lowestPrice,
          mrp: aff.mrp,
          discountPct: disc,
          kind: 'affiliate',
          affiliateUrl: affTargetUrl,
        });
      }
    }

    return slides;
  }, [sectionProducts, affiliateCatalog]);

  const [heroSlideIdx, setHeroSlideIdx] = useState(0);
  const [heroPaused, setHeroPaused] = useState(false);

  useEffect(() => {
    setHeroSlideIdx(0);
  }, [storefrontSection]);

  useEffect(() => {
    if (heroPaused || heroSpotlightSlides.length <= 1) return;
    const timer = window.setInterval(() => {
      setHeroSlideIdx((prev) => (prev + 1) % heroSpotlightSlides.length);
    }, 4500);
    return () => window.clearInterval(timer);
  }, [heroPaused, heroSpotlightSlides.length]);

  const activeHeroSlide =
    heroSpotlightSlides.length > 0
      ? heroSpotlightSlides[heroSlideIdx % heroSpotlightSlides.length]
      : null;

  const activeDepartmentMeta =
    storefrontSection === 'groceries'
      ? getCategoryMeta(GROCERIES_CATEGORY)
      : storefrontSection === 'pharmacy'
        ? getCategoryMeta(PHARMACY_CATEGORY)
        : storefrontSection === 'food'
          ? getCategoryMeta(FOOD_CATEGORY)
          : activeCategory === 'All'
            ? null
            : getCategoryMeta(activeCategory);

  const ActiveDepartmentIcon = activeDepartmentMeta
    ? CATEGORY_ICONS[activeDepartmentMeta.id]
    : LayoutGrid;

  const quickSearchSuggestions = useMemo(() => {
    const terms = Array.from(
      new Set(
        sectionProducts
          .flatMap((p) => [p.brand, p.subCategory])
          .map((s) => (s || '').trim())
          .filter((s) => s.length >= 2)
      )
    );
    return terms.slice(0, 8);
  }, [sectionProducts]);

  const categoryMinPrices = useMemo(() => {
    const mins: Partial<Record<ProductCategory, number>> = {};
    for (const p of sectionProducts) {
      const cat = normalizeCategory(p.category);
      if (mins[cat] === undefined || p.price < (mins[cat] as number)) {
        mins[cat] = p.price;
      }
    }
    return mins;
  }, [sectionProducts]);

  const theme = useMemo(() => {
    if (storefrontSection === 'groceries') {
      return {
        indexCode: '02 · GROCERIES & KIRANA',
        headline: 'Daily pantry staples, packed fresh nearby.',
        subcopy:
          'Farm-fresh produce, whole spices, oil & household essentials dispatched from verified neighborhood kirana stores.',
        heroImage: heroGroceriesImg,
        heroAlt: 'Fresh Indian kitchen pantry spices, grains, and heirloom tomatoes on honed limestone',
        heroCaption: 'Neighborhood Kirana · 15–45 mins',
        accentHex: '#047857',
        accentDarkHex: '#065F46',
        accentSoftBg: '#EBF7F1',
        accentBorder: '#9AD4BA',
        searchPlaceholder: 'Search atta, spices, cold-pressed oil, dairy...',
        shortWorld: 'Kirana',
      };
    }
    if (storefrontSection === 'pharmacy') {
      return {
        indexCode: '03 · HEALTH & PHARMACY',
        headline: 'Trusted care & wellness, delivered today.',
        subcopy:
          'OTC essentials, personal wellness, and assisted prescription fulfillment through licensed local pharmacies.',
        heroImage: heroPharmacyImg,
        heroAlt: 'Minimalist apothecary wellness essentials on pale warm marble',
        heroCaption: 'Licensed Pharmacies · 1–2 hrs',
        accentHex: '#9E1B32',
        accentDarkHex: '#620F15',
        accentSoftBg: '#FCE8EE',
        accentBorder: '#E5B2C1',
        searchPlaceholder: 'Search medicines, wellness, skincare, devices...',
        shortWorld: 'Pharmacy',
      };
    }
    if (storefrontSection === 'food') {
      return {
        indexCode: '04 · FOOD & DINING',
        headline: 'Hot local kitchens, straight to your table.',
        subcopy:
          'Freshly prepared biryani, tiffins, wood-fired pizzas, and everyday bowls from verified kitchens around you.',
        heroImage: heroFoodImg,
        heroAlt: 'Artisanal saffron biryani in clay handi with raita and garlic naan',
        heroCaption: 'Live Local Kitchens · 20–45 mins',
        accentHex: '#C2410C',
        accentDarkHex: '#8A2C0A',
        accentSoftBg: '#FDEEE2',
        accentBorder: '#E8BC96',
        searchPlaceholder: 'Search biryani, masala dosa, pizza, bowls...',
        shortWorld: 'Dining',
      };
    }
    return {
      indexCode: '01 · MARKETPLACE',
      headline: 'Curated goods, dispatched from your city.',
      subcopy:
        'Fashion, audio, mobiles, homeware & everyday essentials — live SQL-verified stock from local sellers and national partners.',
      heroImage: heroMarketplaceImg,
      heroAlt: 'Curated lifestyle headphones, linen garment, ceramic mug, and brass lamp on travertine stone',
      heroCaption: 'Verified Local & National Sellers',
      accentHex: '#A6153A',
      accentDarkHex: '#620F15',
      accentSoftBg: '#FBEAD9',
      accentBorder: '#DFB892',
      searchPlaceholder: 'Search apparel, headphones, mobiles, home, PIN...',
      shortWorld: 'Marketplace',
    };
  }, [storefrontSection]);

  const primaryCoupon = storeCoupons[0] || {
    code: 'DZONE50',
    title: 'Flat ₹50 OFF',
    description: 'On orders above ₹399',
  };
  const secondaryCoupon = storeCoupons[1] || null;

  const handleCopyCoupon = (code: string) => {
    try {
      void navigator.clipboard?.writeText(code);
    } catch {
      // Clipboard optional in insecure contexts
    }
    setCopiedCouponCode(code);
    window.setTimeout(() => setCopiedCouponCode(null), 2200);
  };

  const activeBuyerDisplayLabel = useMemo(() => {
    const area = buyerGeo.areaName?.trim();
    const pin = activeCustomerLoc.postalCode?.trim();
    const city = activeCustomerLoc.city?.trim();
    if (area && city && area.toLowerCase() !== city.toLowerCase()) {
      return pin ? `${area}, ${city} · ${pin}` : `${area}, ${city}`;
    }
    if (city && pin) return `${city} · ${pin}`;
    if (pin) return `PIN ${pin}`;
    if (city) return city;
    return 'Set delivery location';
  }, [buyerGeo.areaName, activeCustomerLoc.city, activeCustomerLoc.postalCode]);

  const activeBuyerSubline = useMemo(() => {
    const accTag =
      buyerGeo.fromGps && typeof buyerGeo.accuracyMeters === 'number' && buyerGeo.accuracyMeters > 0
        ? ` · ±${Math.round(buyerGeo.accuracyMeters)}m`
        : '';
    if (buyerGeo.fromGps && buyerGeo.formattedAddress?.trim()) {
      return `${buyerGeo.formattedAddress.trim()}${accTag}`;
    }
    if (userProfile?.addressLine?.trim()) return userProfile.addressLine.trim();
    if (buyerGeo.fromGps) return `Live GPS locked${accTag} · tap to edit`;
    if (activeCustomerLoc.postalCode || activeCustomerLoc.city) {
      return `Showing Quick stock near ${activeBuyerDisplayLabel}`;
    }
    return 'Tap to enter city or 6-digit PIN code';
  }, [
    buyerGeo.fromGps,
    buyerGeo.accuracyMeters,
    buyerGeo.formattedAddress,
    userProfile?.addressLine,
    activeCustomerLoc.postalCode,
    activeCustomerLoc.city,
    activeBuyerDisplayLabel,
  ]);

  const profileInitials = useMemo(() => {
    const name = (userProfile?.displayName || '').trim();
    if (!name) return '';
    return name
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() || '')
      .join('');
  }, [userProfile?.displayName]);

  const walletPoints = userProfile?.loyaltyPoints ?? 50;

  return (
    <main className="bg-[#FCF3E8] text-[#271215]">
      {/* Zone A: Signature Atelier Bazaar Split Hero (Champagne-Ruby-Gold Canvas + Bubble Heading Badge) */}
      <section
        className="relative overflow-hidden border-b border-[#E4C5A3]"
        style={{
          background:
            'radial-gradient(640px 280px at 8% 12%, rgba(251,211,183,0.65), transparent 65%), radial-gradient(560px 260px at 92% 4%, rgba(166,21,58,0.12), transparent 64%), #FCF3E8',
        }}
      >
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 pt-6 sm:pt-8 lg:pt-10 pb-6 sm:pb-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 xl:gap-10 items-stretch">
            {/* Left 7 Columns: Editorial Typography + Unified Architectural Command Deck */}
            <div className="lg:col-span-7 flex flex-col justify-between gap-6">
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span
                    className="nav-bubble-pill inline-flex items-center px-3.5 py-1.5 border font-mono text-[10.5px] sm:text-[11px] font-bold uppercase tracking-[0.18em] text-white"
                    style={{
                      background: `linear-gradient(135deg, ${theme.accentHex} 0%, ${theme.accentDarkHex} 100%)`,
                      borderColor: '#DFB892',
                      boxShadow: '0 8px 20px -10px rgba(98,15,21,0.55)',
                    }}
                  >
                    <span
                      aria-hidden="true"
                      className="nav-bubble-orb nav-bubble-orb-1"
                      style={{ backgroundColor: 'rgba(252,231,202,0.34)' }}
                    />
                    <span
                      aria-hidden="true"
                      className="nav-bubble-orb nav-bubble-orb-2"
                      style={{ backgroundColor: 'rgba(252,231,202,0.28)' }}
                    />
                    <span className="relative z-10">{theme.indexCode}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => (onOpenProfile ? onOpenProfile() : onOpenAccount())}
                    className="inline-flex items-center gap-2 text-[11px] font-medium text-[#6E5552] hover:text-[#271215] transition-colors cursor-pointer"
                  >
                    <span className="font-mono tabular-nums px-2.5 py-1 rounded-xl border border-[#DFB892] bg-[#F7E1CA] text-[#271215] font-semibold">
                      Wallet {formatINR(walletPoints)}
                    </span>
                    <span className="w-7 h-7 rounded-xl bg-gradient-to-br from-[#A6153A] to-[#620F15] border border-[#DFB892]/70 text-[#FCF3E8] text-[10px] font-bold inline-flex items-center justify-center">
                      {isSignedIn && profileInitials ? profileInitials : <UserIcon className="w-3 h-3" />}
                    </span>
                  </button>
                </div>

                <h1 className="font-editorial text-[2.35rem] sm:text-[3.1rem] xl:text-[3.65rem] font-semibold leading-[1.03] tracking-[-0.025em] text-[#271215] max-w-[16ch]">
                  {theme.headline}
                </h1>

                <p className="text-sm sm:text-[15px] text-[#5C544B] leading-relaxed max-w-[54ch]">
                  {theme.subcopy}
                </p>
              </div>

              {/* Unified Architectural Command Deck: Speed Switcher + Location Selector + DORA Search */}
              <div className="bg-white border border-[#DCD3C6] rounded-2xl shadow-[0_14px_38px_-24px_rgba(22,19,17,0.28)] overflow-hidden">
                {/* Deck Top Row: Mechanical Delivery Speed Segmented Control + Inline Zone Selector */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 p-2.5 sm:px-3.5 sm:py-2.5 bg-[#FCFAF6] border-b border-[#EAE3D8]">
                  <div
                    role="tablist"
                    aria-label="Delivery speed mode"
                    className="inline-flex items-center p-0.5 rounded-xl bg-[#EFEAE0] border border-[#E2D9CC] w-full sm:w-auto"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={effectiveDeliveryTab === 'quick'}
                      onClick={() => setDeliverySpeedTab('quick')}
                      className={`relative flex-1 sm:flex-initial px-3.5 py-1.5 rounded-[10px] text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                        effectiveDeliveryTab === 'quick'
                          ? 'text-white'
                          : 'text-[#574F47] hover:text-[#161311]'
                      }`}
                    >
                      {effectiveDeliveryTab === 'quick' && (
                        <motion.span
                          layoutId="delivery-speed-thumb"
                          transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                          style={{ backgroundColor: theme.accentHex }}
                          className="absolute inset-0 rounded-[10px] shadow-xs"
                        />
                      )}
                      <Zap className="relative z-10 w-3.5 h-3.5 shrink-0" />
                      <span className="relative z-10">Quick</span>
                      <span
                        className={`relative z-10 font-mono text-[10px] px-1.5 py-px rounded-full tabular-nums ${
                          effectiveDeliveryTab === 'quick'
                            ? 'bg-white/22 text-white'
                            : 'bg-white text-[#161311]'
                        }`}
                      >
                        {deliveryTabCounts.quick}
                      </span>
                    </button>

                    {!isQuickOnlySection ? (
                      <button
                        type="button"
                        role="tab"
                        aria-selected={effectiveDeliveryTab === 'normal'}
                        onClick={() => setDeliverySpeedTab('normal')}
                        className={`relative flex-1 sm:flex-initial px-3.5 py-1.5 rounded-[10px] text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                          effectiveDeliveryTab === 'normal'
                            ? 'text-white'
                            : 'text-[#574F47] hover:text-[#161311]'
                        }`}
                      >
                        {effectiveDeliveryTab === 'normal' && (
                          <motion.span
                            layoutId="delivery-speed-thumb"
                            transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                            className="absolute inset-0 rounded-[10px] bg-[#161311] shadow-xs"
                          />
                        )}
                        <Truck className="relative z-10 w-3.5 h-3.5 shrink-0" />
                        <span className="relative z-10">Standard</span>
                        <span
                          className={`relative z-10 font-mono text-[10px] px-1.5 py-px rounded-full tabular-nums ${
                            effectiveDeliveryTab === 'normal'
                              ? 'bg-white/20 text-white'
                              : 'bg-white text-[#161311]'
                          }`}
                        >
                          {deliveryTabCounts.normal}
                        </span>
                      </button>
                    ) : (
                      <span className="px-3 py-1.5 text-[11px] font-medium text-[#574F47] whitespace-nowrap">
                        Local quick only
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => setEditingLocation((v) => !v)}
                    title="Change delivery location or PIN code"
                    className="min-w-0 inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg hover:bg-[#EFEAE0] text-left transition-colors cursor-pointer max-w-full sm:max-w-[260px]"
                  >
                    <MapPin className="w-3.5 h-3.5 shrink-0" style={{ color: theme.accentHex }} />
                    <span className="text-xs font-semibold text-[#161311] truncate">
                      {activeBuyerDisplayLabel}
                    </span>
                    <ChevronDown
                      className={`w-3.5 h-3.5 text-[#665E55] shrink-0 transition-transform ${
                        editingLocation ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                </div>

                {/* Expandable Location / GPS Editor inside Command Deck */}
                {editingLocation && (
                  <div className="p-3 bg-[#F8F5EF] border-b border-[#EAE3D8] flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                    <AutocompleteInput
                      wrapperClassName="flex-1"
                      value={searchLocation}
                      onChange={(val) => {
                        setSearchLocation(val);
                        if (buyerGeo.fromGps) {
                          setBuyerGeo((prev) => ({ ...prev, fromGps: false }));
                        }
                      }}
                      suggestions={locationSuggestions}
                      maxVisible={8}
                      leftIcon={<MapPin className="w-4 h-4 text-[#9E1B32]" />}
                      placeholder="Enter City or 6-digit PIN (e.g. 560001)"
                      ariaLabel="City or PIN for Quick Delivery"
                      className="w-full min-h-[40px] pl-10 pr-3 py-2 text-xs sm:text-sm bg-white border border-[#DCD3C6] rounded-xl focus:border-[#161311] focus:outline-none"
                    />
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={pinningGeo}
                        onClick={() => void handleUseBrowserGps()}
                        style={{ backgroundColor: theme.accentHex }}
                        className="flex-1 sm:flex-initial min-h-[40px] px-3.5 rounded-xl text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                      >
                        {pinningGeo ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <LocateFixed className="w-3.5 h-3.5" />
                        )}
                        <span>{pinningGeo ? 'Locating...' : 'GPS'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingLocation(false)}
                        className="min-h-[40px] px-3.5 rounded-xl bg-[#161311] text-white text-xs font-semibold cursor-pointer"
                      >
                        Done
                      </button>
                    </div>
                  </div>
                )}

                {/* Deck Main Row: DORA Smart Search Input */}
                <form
                  onSubmit={(e) => void handleRunPythonProductSearch(e, true)}
                  className="flex items-center gap-2 px-2.5 sm:px-3.5 py-2"
                >
                  <AutocompleteInput
                    wrapperClassName="flex-1"
                    value={searchQuery}
                    onChange={(val) => {
                      setSearchQuery(val);
                      if (!val.trim()) setPythonProductResult(null);
                    }}
                    onSelectOption={(opt) => {
                      if (opt.group === 'Category' && storefrontSection === 'marketplace') {
                        setSearchQuery('');
                        setPythonProductResult(null);
                        onCategoryChange(opt.value as ProductCategory);
                      } else {
                        setSearchQuery(opt.value);
                      }
                      scrollToCatalog();
                    }}
                    suggestions={productSuggestions.universalSearch}
                    maxVisible={12}
                    leftIcon={<Search className="w-4 h-4 text-[#665E55]" />}
                    rightSlot={
                      searchQuery ? (
                        <button
                          type="button"
                          onClick={() => {
                            setSearchQuery('');
                            setPythonProductResult(null);
                          }}
                          aria-label="Clear search"
                          className="text-[#8A8178] hover:text-[#161311] p-1 cursor-pointer"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      ) : undefined
                    }
                    placeholder={theme.searchPlaceholder}
                    ariaLabel="Search available database products"
                    className="w-full min-h-[44px] pl-10 pr-8 py-2 text-sm bg-transparent focus:outline-none text-[#161311] placeholder:text-[#7A7167]"
                  />
                  <button
                    type="submit"
                    disabled={searchingPython}
                    aria-label="Search products"
                    className="gloss-btn h-10 px-4 sm:px-5 rounded-xl bg-[#161311] hover:bg-[#9E1B32] text-[#F8F5EF] text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {searchingPython ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <>
                        <span className="hidden sm:inline">Find</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </>
                    )}
                  </button>
                </form>
              </div>

              {/* Understated Editorial Trending Links & Location Subline */}
              <div className="space-y-2">
                {quickSearchSuggestions.length > 0 && (
                  <div className="flex items-center gap-x-3 gap-y-1.5 flex-wrap text-xs">
                    <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#7A7167] shrink-0">
                      Index:
                    </span>
                    {quickSearchSuggestions.map((term) => {
                      const active = searchQuery.toLowerCase() === term.toLowerCase();
                      return (
                        <button
                          key={term}
                          type="button"
                          onClick={() => {
                            setSearchQuery(term);
                            scrollToCatalog();
                          }}
                          className={`pb-0.5 border-b transition-colors cursor-pointer ${
                            active
                              ? 'border-[#161311] text-[#161311] font-semibold'
                              : 'border-[#CFC6B8] text-[#574F47] hover:border-[#9E1B32] hover:text-[#9E1B32]'
                          }`}
                        >
                          {term}
                        </button>
                      );
                    })}
                  </div>
                )}
                <p className="text-[11px] text-[#7A7167] truncate">
                  {activeBuyerSubline}
                </p>
              </div>
            </div>

            {/* Right 5 Columns: Art-Directed World Photography Frame + Perforated Boarding-Pass Coupon Ticket */}
            <div className="lg:col-span-5 flex flex-col gap-3.5">
              <div
                onMouseEnter={() => setHeroPaused(true)}
                onMouseLeave={() => setHeroPaused(false)}
                className="relative flex-1 min-h-[240px] sm:min-h-[290px] lg:min-h-[300px] rounded-2xl overflow-hidden border border-[#DCD3C6] bg-[#EFEAE0]"
              >
                {activeHeroSlide ? (
                  <>
                    <SmartImage
                      src={activeHeroSlide.imageUrl}
                      fallbackSrc={theme.heroImage}
                      alt={activeHeroSlide.title}
                      fallbackLabel={activeHeroSlide.title}
                      className="w-full h-full object-cover transition-transform duration-700 hover:scale-[1.03]"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#161311]/88 via-[#161311]/25 to-[#161311]/25 pointer-events-none" />

                    {/* Top Bar: Badge + Slide Controls */}
                    <div className="absolute inset-x-0 top-0 p-3.5 sm:p-4 flex items-center justify-between gap-2">
                      <span
                        className={`px-2.5 py-1 rounded-full font-mono text-[10px] font-bold uppercase tracking-[0.14em] inline-flex items-center gap-1 shadow-xs ${
                          activeHeroSlide.badgeTone === 'crimson'
                            ? 'bg-[#9E1B32] text-white'
                            : activeHeroSlide.badgeTone === 'gold'
                              ? 'bg-[#D4AF6A] text-[#161311]'
                              : 'bg-[#161311]/85 text-[#E8D5B0] border border-white/15 backdrop-blur-sm'
                        }`}
                      >
                        {activeHeroSlide.badgeTone === 'crimson' ? (
                          <Flame className="w-3 h-3" />
                        ) : (
                          <Sparkles className="w-3 h-3" />
                        )}
                        <span>{activeHeroSlide.badgeLabel}</span>
                      </span>

                      {heroSpotlightSlides.length > 1 && (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            aria-label="Previous featured product"
                            onClick={() =>
                              setHeroSlideIdx(
                                (prev) => (prev - 1 + heroSpotlightSlides.length) % heroSpotlightSlides.length
                              )
                            }
                            className="w-8 h-8 rounded-full bg-[#161311]/70 hover:bg-[#161311] text-white inline-flex items-center justify-center backdrop-blur-sm transition-colors cursor-pointer"
                          >
                            <ChevronLeft className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            aria-label="Next featured product"
                            onClick={() =>
                              setHeroSlideIdx((prev) => (prev + 1) % heroSpotlightSlides.length)
                            }
                            className="w-8 h-8 rounded-full bg-[#161311]/70 hover:bg-[#161311] text-white inline-flex items-center justify-center backdrop-blur-sm transition-colors cursor-pointer"
                          >
                            <ChevronRight className="w-4 h-4" />
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Bottom Overlay: Product Info + CTA + Indicator Dots */}
                    <div className="absolute inset-x-0 bottom-0 p-4 sm:p-5 text-[#F8F5EF] space-y-2.5">
                      <div className="flex items-end justify-between gap-3">
                        <div className="min-w-0">
                          <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#E8D5B0] truncate">
                            {activeHeroSlide.eyebrow}
                          </p>
                          <p className="font-editorial text-xl sm:text-2xl font-medium leading-tight mt-0.5 line-clamp-2">
                            {activeHeroSlide.title}
                          </p>
                          <div className="flex items-baseline gap-2 mt-1">
                            <span className="font-mono text-base sm:text-lg font-bold text-white tabular-nums">
                              {formatINR(activeHeroSlide.price)}
                            </span>
                            {activeHeroSlide.mrp > activeHeroSlide.price && (
                              <span className="font-mono text-xs text-white/70 line-through tabular-nums">
                                {formatINR(activeHeroSlide.mrp)}
                              </span>
                            )}
                          </div>
                        </div>

                        {activeHeroSlide.kind === 'internal' && activeHeroSlide.internalProduct ? (
                          <button
                            type="button"
                            onClick={() => onSelectProduct(activeHeroSlide.internalProduct!)}
                            className="h-9 px-3.5 rounded-full bg-[#F8F5EF] text-[#161311] hover:bg-[#D4AF6A] text-xs font-semibold inline-flex items-center gap-1 shrink-0 transition-colors cursor-pointer"
                          >
                            <span>View</span>
                            <ArrowUpRight className="w-3.5 h-3.5" />
                          </button>
                        ) : (
                          <a
                            href={activeHeroSlide.affiliateUrl || '#dzone-affiliate-compare'}
                            target={activeHeroSlide.affiliateUrl ? '_blank' : undefined}
                            rel={activeHeroSlide.affiliateUrl ? 'noopener noreferrer sponsored' : undefined}
                            className="h-9 px-3.5 rounded-full bg-[#F8F5EF] text-[#161311] hover:bg-[#D4AF6A] text-xs font-semibold inline-flex items-center gap-1 shrink-0 transition-colors"
                          >
                            <span>Offer</span>
                            <ArrowUpRight className="w-3.5 h-3.5" />
                          </a>
                        )}
                      </div>

                      {heroSpotlightSlides.length > 1 && (
                        <div className="flex items-center gap-1.5">
                          {heroSpotlightSlides.map((s, idx) => (
                            <button
                              key={s.id}
                              type="button"
                              aria-label={`Show featured slide ${idx + 1}`}
                              onClick={() => setHeroSlideIdx(idx)}
                              className={`h-1.5 rounded-full transition-all cursor-pointer ${
                                idx === heroSlideIdx % heroSpotlightSlides.length
                                  ? 'w-6 bg-[#D4AF6A]'
                                  : 'w-2 bg-white/45 hover:bg-white/75'
                              }`}
                            />
                          ))}
                        </div>
                      )}
                    </div>
                  </>
                ) : (
                  <>
                    <img
                      src={theme.heroImage}
                      alt={theme.heroAlt}
                      className="w-full h-full object-cover transition-transform duration-700 hover:scale-[1.03]"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#161311]/78 via-[#161311]/12 to-transparent pointer-events-none" />
                    <div className="absolute inset-x-0 bottom-0 p-4 sm:p-5 flex items-end justify-between gap-3 text-[#F8F5EF]">
                      <div className="min-w-0">
                        <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#E8D5B0]">
                          {theme.heroCaption}
                        </p>
                        <p className="font-editorial text-xl sm:text-2xl font-medium leading-tight mt-0.5">
                          {deliveryTabCounts.quick > 0
                            ? `${deliveryTabCounts.quick} instant items ready nearby`
                            : `${sectionProducts.length} curated items in live stock`}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={scrollToCatalog}
                        className="h-9 px-3.5 rounded-full bg-[#F8F5EF] text-[#161311] hover:bg-[#D4AF6A] text-xs font-semibold inline-flex items-center gap-1 shrink-0 transition-colors cursor-pointer"
                      >
                        <span>Browse</span>
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </>
                )}
              </div>

              {/* Perforated Boarding-Pass Coupon Stub (Replaces JioMart 2-card '+' bento) */}
              <div className="ticket-stub rounded-xl bg-white border border-[#DCD3C6] overflow-hidden">
                <div className="grid grid-cols-1 sm:grid-cols-12 items-stretch">
                  <button
                    type="button"
                    onClick={() => handleCopyCoupon(primaryCoupon.code)}
                    className="sm:col-span-7 p-3.5 sm:px-4 text-left flex items-center justify-between gap-3 hover:bg-[#FCFAF6] transition-colors cursor-pointer group"
                    title="Tap to copy coupon code"
                  >
                    <div className="min-w-0">
                      <span
                        className="font-mono text-[9.5px] font-semibold uppercase tracking-[0.16em]"
                        style={{ color: theme.accentHex }}
                      >
                        Privilege Pass · Copy Code
                      </span>
                      <p className="text-sm font-bold text-[#161311] truncate mt-0.5">
                        {copiedCouponCode === primaryCoupon.code
                          ? `Copied ${primaryCoupon.code}`
                          : primaryCoupon.title}
                      </p>
                      <p className="text-[11px] text-[#665E55] truncate">
                        {primaryCoupon.description || 'Redeemable inside Shopping Bag'}
                      </p>
                    </div>
                    <div className="shrink-0 flex flex-col items-end gap-1">
                      <span
                        className="px-2.5 py-1 rounded-md font-mono text-xs font-bold tracking-wider text-white inline-flex items-center gap-1.5"
                        style={{ backgroundColor: theme.accentHex }}
                      >
                        <span>{primaryCoupon.code}</span>
                        {copiedCouponCode === primaryCoupon.code ? (
                          <Check className="w-3 h-3" />
                        ) : (
                          <Copy className="w-3 h-3 opacity-85" />
                        )}
                      </span>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      secondaryCoupon ? handleCopyCoupon(secondaryCoupon.code) : onOpenAccount()
                    }
                    className="sm:col-span-5 p-3.5 sm:px-4 border-t sm:border-t-0 sm:border-l border-dashed border-[#D6CEC2] text-left flex items-center justify-between gap-2 bg-[#FCFAF6] hover:bg-[#F5EFE5] transition-colors cursor-pointer"
                  >
                    <div className="min-w-0">
                      <span className="font-mono text-[9.5px] font-semibold uppercase tracking-[0.15em] text-[#7A5928]">
                        {secondaryCoupon ? 'Bonus Offer' : 'Rewards Tier'}
                      </span>
                      <p className="text-xs font-bold text-[#161311] truncate mt-0.5">
                        {secondaryCoupon
                          ? copiedCouponCode === secondaryCoupon.code
                            ? `Copied ${secondaryCoupon.code}`
                            : secondaryCoupon.title
                          : '+2% Points on Orders'}
                      </p>
                      <p className="font-mono text-[10px] text-[#665E55] truncate">
                        {secondaryCoupon ? `Code: ${secondaryCoupon.code}` : `Balance: ${formatINR(walletPoints)}`}
                      </p>
                    </div>
                    <ArrowUpRight className="w-3.5 h-3.5 text-[#7A5928] shrink-0" />
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Horizontal Editorial Index Rail (replaces JioMart icon-above-label strip) */}
          <div className="mt-7 pt-4 border-t border-[#E0D8CC] flex items-center gap-5 overflow-x-auto no-scrollbar">
            {storefrontSection === 'marketplace' ? (
              <>
                <button
                  type="button"
                  onClick={() => handleSelectTile('All')}
                  className={`relative pb-2 text-xs whitespace-nowrap shrink-0 transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                    activeCategory === 'All'
                      ? 'font-bold text-[#161311]'
                      : 'font-medium text-[#665E55] hover:text-[#161311]'
                  }`}
                >
                  <span className="font-mono text-[10px] opacity-60">00</span>
                  <span>All Aisles</span>
                  {activeCategory === 'All' && (
                    <span className="absolute inset-x-0 bottom-0 h-[2px] bg-[#161311]" />
                  )}
                </button>
                {marketplaceTiles.map((tile, idx) => {
                  const isActive = activeCategory === tile.id;
                  const shortLabel = tile.shortTitle.split(' ')[0].replace('&', '');
                  return (
                    <button
                      key={`idx-${tile.id}`}
                      type="button"
                      onClick={() => handleSelectTile(tile.id)}
                      className={`relative pb-2 text-xs whitespace-nowrap shrink-0 transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                        isActive
                          ? 'font-bold text-[#161311]'
                          : 'font-medium text-[#665E55] hover:text-[#161311]'
                      }`}
                    >
                      <span className="font-mono text-[10px] opacity-55">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <span>{shortLabel}</span>
                      {isActive && (
                        <span
                          className="absolute inset-x-0 bottom-0 h-[2px]"
                          style={{ backgroundColor: theme.accentHex }}
                        />
                      )}
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => {
                    setDealFilter('deals20');
                    scrollToCatalog();
                  }}
                  className={`relative pb-2 text-xs whitespace-nowrap shrink-0 transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                    dealFilter === 'deals20'
                      ? 'font-bold text-[#9E1B32]'
                      : 'font-medium text-[#9E1B32]/80 hover:text-[#9E1B32]'
                  }`}
                >
                  <TicketPercent className="w-3.5 h-3.5" />
                  <span>20%+ Off</span>
                  {dealFilter === 'deals20' && (
                    <span className="absolute inset-x-0 bottom-0 h-[2px] bg-[#9E1B32]" />
                  )}
                </button>
                <a
                  href="#dzone-affiliate-compare"
                  className="relative pb-2 text-xs whitespace-nowrap shrink-0 transition-colors cursor-pointer inline-flex items-center gap-1.5 font-semibold text-[#1D4ED8] hover:text-[#1E3A8A]"
                >
                  <span>Amazon · Flipkart</span>
                </a>
              </>
            ) : (
              (
                [
                  { id: 'all' as const, label: 'All Curated', num: '00' },
                  ...(storefrontSection === 'groceries'
                    ? [{ id: 'under199' as const, label: 'Under ₹199', num: '01' }]
                    : []),
                  { id: 'under499' as const, label: 'Under ₹499', num: '02' },
                  ...(storefrontSection === 'food'
                    ? [
                        { id: 'veg' as const, label: 'Pure Veg', num: '03' },
                        { id: 'fast30' as const, label: '30 Mins', num: '04' },
                      ]
                    : []),
                  ...(storefrontSection === 'pharmacy'
                    ? [
                        { id: 'otc' as const, label: 'OTC Care', num: '03' },
                        { id: 'rx' as const, label: 'Rx Required', num: '04' },
                      ]
                    : []),
                  { id: 'deals20' as const, label: 'Offers & Deals', num: '05' },
                ] as { id: DealFilterKey; label: string; num: string }[]
              ).map((chip) => {
                const isActive = dealFilter === chip.id;
                return (
                  <button
                    key={chip.id}
                    type="button"
                    onClick={() => {
                      setDealFilter(chip.id);
                      scrollToCatalog();
                    }}
                    className={`relative pb-2 text-xs whitespace-nowrap shrink-0 transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                      isActive
                        ? 'font-bold text-[#161311]'
                        : 'font-medium text-[#665E55] hover:text-[#161311]'
                    }`}
                  >
                    <span className="font-mono text-[10px] opacity-55">{chip.num}</span>
                    <span>{chip.label}</span>
                    {isActive && (
                      <span
                        className="absolute inset-x-0 bottom-0 h-[2px]"
                        style={{ backgroundColor: theme.accentHex }}
                      />
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>
      </section>

      {/* Zone C1: Dedicated Assisted Upload Concierge Strip (Groceries & Pharmacy Only) */}
      {(storefrontSection === 'groceries' || storefrontSection === 'pharmacy') && (
        <section className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 pt-8 sm:pt-10">
          <div className="bg-[#161311] text-[#F8F5EF] rounded-2xl p-5 sm:p-7 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
            <div className="flex items-start gap-4 min-w-0">
              <div
                className="w-11 h-11 shrink-0 rounded-xl flex items-center justify-center text-white"
                style={{ backgroundColor: theme.accentHex }}
              >
                <Paperclip className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <p className="font-mono text-[10px] font-medium uppercase tracking-[0.18em] text-[#D4AF6A] flex items-center gap-1.5">
                  <PhoneCall className="w-3 h-3 shrink-0" />
                  <span>
                    {storefrontSection === 'pharmacy'
                      ? 'Pharmacy Concierge Desk'
                      : 'Kirana Concierge Desk'}
                  </span>
                </p>
                <h3 className="font-editorial text-xl sm:text-2xl font-semibold mt-1">
                  {storefrontSection === 'pharmacy'
                    ? 'Have a doctor prescription or medicine list?'
                    : 'Have a handwritten or PDF kirana grocery list?'}
                </h3>
                <p className="text-xs sm:text-sm text-[#B8AEA2] mt-1 leading-relaxed max-w-2xl">
                  Attach a photo, PDF, or item list. Our team confirms live store pricing by phone
                  and dispatches directly from SQL-backed inventory.
                </p>
              </div>
            </div>

            {storefrontSection === 'pharmacy' ? (
              <motion.button
                type="button"
                whileTap={{ scale: 0.98 }}
                onClick={() => onOpenAttachmentOrder('medicines')}
                className="gloss-btn min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-[#9E1B32] hover:bg-[#B8223D] text-white text-xs font-semibold whitespace-nowrap cursor-pointer shrink-0"
              >
                <HeartPulse className="w-4 h-4 shrink-0" />
                <span>Upload Prescription</span>
              </motion.button>
            ) : (
              <motion.button
                type="button"
                whileTap={{ scale: 0.98 }}
                onClick={() => onOpenAttachmentOrder('kirana')}
                className="gloss-btn min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-[#047857] hover:bg-[#059669] text-white text-xs font-semibold whitespace-nowrap cursor-pointer shrink-0"
              >
                <ShoppingBasket className="w-4 h-4 shrink-0" />
                <span>Upload Kirana List</span>
              </motion.button>
            )}
          </div>
        </section>
      )}

      {/* Zone C2: Hyperlocal Split Map + Store Directory (Groceries / Food / Pharmacy) OR Sellers Ledger (Marketplace) */}
      {(storefrontSection === 'groceries' ||
        storefrontSection === 'food' ||
        storefrontSection === 'pharmacy') ? (
        <section className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 pt-6 sm:pt-8">
          <div className="bg-white border border-[#E0D8CC] rounded-2xl overflow-hidden grid grid-cols-1 lg:grid-cols-12">
            {/* Left 7 Cols: Live Geoapify Map */}
            <div className="lg:col-span-7 flex flex-col border-b lg:border-b-0 lg:border-r border-[#E0D8CC]">
              <div className="px-4 sm:px-5 py-3.5 bg-[#FCFAF6] border-b border-[#EAE3D8] flex flex-wrap items-center justify-between gap-2.5">
                <div>
                  <p className="font-mono text-[10px] uppercase tracking-[0.16em]" style={{ color: theme.accentHex }}>
                    Live Radar · Within {nearbyRadiusKm} km (20 km max)
                  </p>
                  <p className="text-xs text-[#574F47] mt-0.5">
                    Nearest{' '}
                    {storefrontSection === 'groceries'
                      ? 'Kirana Stores'
                      : storefrontSection === 'food'
                        ? 'Kitchens'
                        : 'Pharmacies'}{' '}
                    around <strong>{buyerGeo.label || searchLocation || 'your area'}</strong>
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {([3, 5, 10, 20] as const).map((rKm) => (
                    <button
                      key={rKm}
                      type="button"
                      onClick={() => setNearbyRadiusKm(rKm)}
                      className={`px-2 py-0.5 rounded-full text-[11px] font-mono border cursor-pointer transition-colors ${
                        nearbyRadiusKm === rKm
                          ? 'bg-[#161311] border-[#161311] text-white font-semibold'
                          : 'bg-white border-[#DCD3C6] text-[#574F47] hover:border-[#161311]'
                      }`}
                    >
                      ≤{rKm}km
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setShowVerticalGeoMap((v) => !v)}
                    className="px-2.5 py-0.5 rounded-full border border-[#DCD3C6] bg-white text-[11px] font-medium text-[#161311] cursor-pointer"
                  >
                    {showVerticalGeoMap ? 'Hide' : 'Map'}
                  </button>
                </div>
              </div>

              {gpsErrorMsg && (
                <div className="px-4 py-2 bg-[#FFF1F2] border-b border-[#FECDD3] text-xs text-[#9E1B32] flex items-center justify-between gap-2">
                  <span>{gpsErrorMsg}</span>
                  <button
                    type="button"
                    onClick={() => setGpsErrorMsg('')}
                    className="font-semibold underline cursor-pointer"
                  >
                    Dismiss
                  </button>
                </div>
              )}

              {showVerticalGeoMap && (() => {
                const targetCategory =
                  storefrontSection === 'groceries'
                    ? GROCERIES_CATEGORY
                    : storefrontSection === 'food'
                      ? FOOD_CATEGORY
                      : PHARMACY_CATEGORY;
                const sectionSellerIds = new Set(sectionProducts.map((p) => p.sellerId));
                const matchedSellers = onlineSellers.filter(
                  (v) =>
                    (v.categories.includes(targetCategory) || sectionSellerIds.has(v.vendorId)) &&
                    (Math.abs(v.lat) > 0.001 || Math.abs(v.lng) > 0.001) &&
                    (!buyerGeo.hasCoords ||
                      haversineKm(buyerGeo.lat, buyerGeo.lng, v.lat, v.lng) <= nearbyRadiusKm)
                );
                return (
                  <GeoapifyMap
                    centerLat={buyerGeo.lat}
                    centerLng={buyerGeo.lng}
                    hasBuyerCoords={buyerGeo.hasCoords}
                    buyerLabel={buyerGeo.label}
                    selectedMarkerId={selectedMapSellerId}
                    heightClassName="h-[260px] sm:h-[320px] lg:h-[340px]"
                    markers={matchedSellers.map((v) => ({
                      id: v.vendorId,
                      label: v.businessName,
                      subtitle: `${v.areaName || v.city}`,
                      lat: v.lat,
                      lng: v.lng,
                      distanceKm: buyerGeo.hasCoords
                        ? haversineKm(buyerGeo.lat, buyerGeo.lng, v.lat, v.lng)
                        : undefined,
                      accentColor:
                        storefrontSection === 'groceries'
                          ? '#047857'
                          : storefrontSection === 'food'
                            ? '#EA580C'
                            : '#9E1B32',
                    }))}
                    onSelectMarker={(m) => {
                      setSelectedMapSellerId(m.id);
                      setSelectedSellerFilterId((prev) => (prev === m.id ? null : m.id));
                      scrollToCatalog();
                    }}
                  />
                );
              })()}
            </div>

            {/* Right 5 Cols: GPS + Fuel Quote + Vertical Store Directory */}
            <div className="lg:col-span-5 p-4 sm:p-5 flex flex-col gap-3.5 max-h-[430px]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#665E55]">
                    {storefrontSection === 'groceries'
                      ? 'Kirana Stores (KRN-)'
                      : storefrontSection === 'food'
                        ? 'Kitchens (FOD-)'
                        : 'Pharmacies (MED-)'}
                  </p>
                  <h3 className="font-editorial text-xl font-semibold text-[#161311]">
                    Verified Partners Nearby
                  </h3>
                </div>
                <button
                  type="button"
                  disabled={pinningGeo}
                  onClick={() => void handleUseBrowserGps()}
                  className="h-8 px-3 rounded-full text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-60"
                  style={{ backgroundColor: theme.accentHex }}
                >
                  <LocateFixed className="w-3 h-3" />
                  <span>{pinningGeo ? 'Locating...' : 'Use GPS'}</span>
                </button>
              </div>

              {(areaFuelQuote || buyerGeo.hasCoords || gpsPermission === 'granted') && (
                <div className="flex flex-wrap gap-1.5 text-[10px] font-mono">
                  {areaFuelQuote && (
                    <span className="px-2 py-0.5 rounded bg-[#FFF7ED] border border-[#FED7AA] text-[#9A3412]">
                      Petrol {formatINR(areaFuelQuote.petrolPricePerLitre)}/L · Fee {formatINR(areaFuelQuote.rawDeliveryFee)}
                    </span>
                  )}
                  {buyerGeo.hasCoords && (
                    <span className="px-2 py-0.5 rounded bg-[#ECFDF5] border border-[#A7F3D0] text-[#047857]">
                      {buyerGeo.fromGps ? 'GPS' : 'Pinned'}: {buyerGeo.label}
                    </span>
                  )}
                </div>
              )}

              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <Search className="w-3.5 h-3.5 text-[#8A8178] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="search"
                    value={sellerSearchQuery}
                    onChange={(e) => setSellerSearchQuery(e.target.value)}
                    placeholder={
                      storefrontSection === 'groceries'
                        ? 'Filter kirana store or area...'
                        : storefrontSection === 'food'
                          ? 'Filter restaurant or area...'
                          : 'Filter pharmacy or area...'
                    }
                    className="w-full min-h-[36px] pl-8 pr-3 py-1.5 text-xs bg-[#F8F5EF] border border-[#DCD3C6] rounded-xl focus:border-[#161311] focus:outline-none"
                  />
                </div>
                {selectedSellerFilterId && (
                  <button
                    type="button"
                    onClick={() => setSelectedSellerFilterId(null)}
                    className="min-h-[36px] px-2.5 bg-[#161311] text-white text-[11px] font-medium rounded-xl whitespace-nowrap cursor-pointer"
                  >
                    All
                  </button>
                )}
              </div>

              <div className="flex-1 overflow-y-auto space-y-2 pr-0.5">
                {sectionSellers.length === 0 ? (
                  <p className="text-xs text-[#665E55] py-4">
                    No partners match "{sellerSearchQuery}" within {nearbyRadiusKm} km.
                  </p>
                ) : (
                  sectionSellers.map((seller) => {
                    const isSelected = selectedSellerFilterId === seller.sellerId;
                    return (
                      <button
                        key={seller.sellerId}
                        type="button"
                        onClick={() =>
                          setSelectedSellerFilterId((prev) =>
                            prev === seller.sellerId ? null : seller.sellerId
                          )
                        }
                        className={`w-full text-left px-3.5 py-2.5 rounded-xl border transition-all cursor-pointer flex items-center justify-between gap-2 ${
                          isSelected
                            ? 'border-[#161311] bg-[#161311] text-[#F8F5EF]'
                            : 'border-[#EAE3D8] bg-[#FCFAF6] hover:border-[#161311] text-[#161311]'
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-semibold truncate">{seller.storeName}</p>
                          <p className={`text-[11px] truncate ${isSelected ? 'text-[#C8BFB3]' : 'text-[#665E55]'}`}>
                            {[seller.areaName, seller.city].filter(Boolean).join(', ') || 'Verified Partner'}
                            {typeof seller.distanceKm === 'number' && seller.distanceKm >= 0
                              ? ` · ${seller.distanceKm.toFixed(1)} km`
                              : ''}
                          </p>
                        </div>
                        <div className="text-right shrink-0 font-mono text-[10px]">
                          {seller.score && seller.score.totalReviews > 0 && (
                            <p className={isSelected ? 'text-[#D4AF6A]' : 'text-[#161311]'}>
                              ★ {seller.score.averageRating.toFixed(1)}
                            </p>
                          )}
                          <p className={isSelected ? 'text-emerald-300' : 'text-[#047857]'}>
                            {seller.itemCount} items
                          </p>
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        </section>
      ) : (
        <section className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 pt-8 sm:pt-10">
          <div className="bg-white border border-[#E0D8CC] rounded-2xl p-4 sm:p-5 space-y-3.5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#9E1B32]">
                  Verified Sellers Ledger (MKT-)
                </p>
                <h3 className="font-editorial text-xl sm:text-2xl font-semibold text-[#161311]">
                  Browse by Independent Store
                </h3>
              </div>

              <div className="flex items-center gap-2 w-full sm:w-auto">
                <div className="relative flex-1 sm:w-64">
                  <Search className="w-3.5 h-3.5 text-[#8A8178] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="search"
                    value={sellerSearchQuery}
                    onChange={(e) => setSellerSearchQuery(e.target.value)}
                    placeholder="Filter store or city..."
                    className="w-full min-h-[38px] pl-8 pr-3 py-1.5 text-xs bg-[#F8F5EF] border border-[#DCD3C6] rounded-full focus:border-[#161311] focus:outline-none"
                  />
                </div>
                {selectedSellerFilterId && (
                  <button
                    type="button"
                    onClick={() => setSelectedSellerFilterId(null)}
                    className="min-h-[38px] px-3.5 bg-[#161311] text-white text-xs font-medium rounded-full whitespace-nowrap cursor-pointer"
                  >
                    All Stores
                  </button>
                )}
              </div>
            </div>

            {sectionSellers.length === 0 ? (
              <p className="text-xs text-[#665E55]">
                No sellers match "{sellerSearchQuery}" in this world.
              </p>
            ) : (
              <div className="flex gap-2.5 overflow-x-auto pb-1 no-scrollbar">
                {sectionSellers.map((seller) => {
                  const isSelected = selectedSellerFilterId === seller.sellerId;
                  return (
                    <button
                      key={seller.sellerId}
                      type="button"
                      onClick={() =>
                        setSelectedSellerFilterId((prev) =>
                          prev === seller.sellerId ? null : seller.sellerId
                        )
                      }
                      className={`shrink-0 min-w-[180px] sm:min-w-[205px] max-w-[240px] text-left px-3.5 py-2.5 rounded-xl border transition-all cursor-pointer ${
                        isSelected
                          ? 'border-[#161311] bg-[#161311] text-[#F8F5EF]'
                          : 'border-[#E6DFD3] bg-[#FCFAF6] hover:border-[#161311] text-[#161311]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold truncate">{seller.storeName}</span>
                        {seller.score && seller.score.totalReviews > 0 && (
                          <span className={`font-mono text-[10px] ${isSelected ? 'text-[#D4AF6A]' : 'text-[#665E55]'}`}>
                            ★ {seller.score.averageRating.toFixed(1)}
                          </span>
                        )}
                      </div>
                      <p className={`text-[11px] mt-0.5 truncate ${isSelected ? 'text-[#C8BFB3]' : 'text-[#665E55]'}`}>
                        {[seller.areaName, seller.city].filter(Boolean).join(', ') || 'Verified Partner'}
                        {typeof seller.distanceKm === 'number' && seller.distanceKm >= 0
                          ? ` · ${seller.distanceKm.toFixed(1)} km`
                          : ''}
                      </p>
                      <p className={`font-mono text-[10px] mt-1 ${isSelected ? 'text-emerald-300' : 'text-[#047857]'}`}>
                        {seller.itemCount} {seller.itemCount === 1 ? 'listing' : 'listings'}
                      </p>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      )}

      {/* Section 4: Live Database Inventory Grid */}
      <section
        id="dzone-catalog"
        className="scroll-mt-20 max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-11 lg:py-14"
      >
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5 mb-6 sm:mb-8 pb-5 border-b border-[#E0D8CC]">
          <div className="flex items-start gap-3.5">
            {activeDepartmentMeta && (
              <div className="relative w-12 h-12 shrink-0 rounded-xl bg-white border border-[#E0D8CC] p-1.5 shadow-xs overflow-hidden flex items-center justify-center">
                <span
                  className={`w-full h-full rounded-lg flex items-center justify-center bg-gradient-to-br ${activeDepartmentMeta.orbGradient} text-white`}
                >
                  <ActiveDepartmentIcon className="w-5 h-5 stroke-[2]" />
                </span>
              </div>
            )}
            <div>
              <p className="font-mono text-[10.5px] uppercase tracking-[0.16em] text-[#665E55] mb-1">
                {isGlobalSearchActive
                  ? `${effectiveDeliveryTab === 'quick' ? 'Quick Dispatch' : 'Standard Shipping'} · ${filteredProducts.length} matches`
                  : `${effectiveDeliveryTab === 'quick' ? 'Quick Dispatch' : 'Standard Shipping'} · ${filteredProducts.length} live item${filteredProducts.length === 1 ? '' : 's'}`}
              </p>
              <h2 className="font-editorial text-3xl sm:text-[2.15rem] font-semibold text-[#161311] leading-tight">
                {isGlobalSearchActive
                  ? `Results for “${searchQuery.trim()}”`
                  : storefrontSection === 'groceries'
                    ? 'Groceries & Kirana Pantry'
                    : storefrontSection === 'pharmacy'
                      ? 'Health & Apothecary Essentials'
                      : storefrontSection === 'food'
                        ? 'Fresh Kitchens & Dining'
                        : activeDepartmentMeta
                          ? activeDepartmentMeta.shortTitle
                          : 'The Live Catalog'}
              </h2>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <select
              aria-label="Sort products"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortKey)}
              className="min-h-[42px] px-3.5 py-2 text-xs sm:text-sm rounded-full bg-white border border-[#DCD3C6] text-[#161311] focus:border-[#161311] focus:outline-none cursor-pointer"
            >
              <option value="featured">Sort: Nearest / Latest</option>
              <option value="popular">Sort: Best Sellers</option>
              <option value="discount-desc">Sort: Biggest Discount %</option>
              <option value="fastest">Sort: Fastest Delivery</option>
              <option value="price-asc">Price: Low to High</option>
              <option value="price-desc">Price: High to Low</option>
            </select>

            {storefrontSection === 'marketplace' && (
              <motion.button
                type="button"
                whileTap={{ scale: 0.97 }}
                onClick={() => openTrialRoomWithProduct(null)}
                className="gloss-btn min-h-[42px] rounded-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs sm:text-sm bg-[#161311] text-[#F8F5EF] hover:bg-[#9E1B32] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Sparkles className="w-4 h-4 text-[#D4AF6A] shrink-0" />
                <span className="font-semibold">Trial Room</span>
              </motion.button>
            )}

            <motion.button
              type="button"
              whileTap={{ scale: 0.97 }}
              onClick={onOpenWishlist}
              className="gloss-btn min-h-[42px] rounded-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs sm:text-sm bg-white border border-[#DCD3C6] text-[#161311] hover:border-[#161311] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Heart className="w-4 h-4 text-[#9E1B32] shrink-0" />
              <span className="tabular-nums font-medium">Wishlist ({wishlist.length})</span>
            </motion.button>
          </div>
        </div>

        {/* Atelier Virtual Trial Room Feature Banner (shown prominently in Marketplace & Clothing section) */}
        {storefrontSection === 'marketplace' && (activeCategory === 'Apparel & Fashion' || activeCategory === 'All') && (
          <div className="mb-6 rounded-2xl bg-[#161311] text-[#F8F5EF] border border-[#2C2521] p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
            <div className="space-y-1.5 min-w-0">
              <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#D4AF6A] flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 shrink-0" />
                <span>Atelier Virtual Trial Room · Clothing</span>
              </p>
              <h3 className="font-editorial text-2xl sm:text-[1.85rem] font-semibold leading-tight">
                Upload your photo &amp; try shirts with pants before you buy.
              </h3>
              <p className="text-xs sm:text-sm text-[#B8AEA2] leading-relaxed max-w-2xl">
                Swap tops &amp; bottoms live on your photo, tuck in or untuck, drag to align, and get an
                instant 10-point color harmony rating with smarter pairing suggestions.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => openTrialRoomWithProduct(null)}
                className="gloss-btn min-h-[44px] px-5 rounded-full bg-[#9E1B32] hover:bg-[#B8223D] text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap cursor-pointer"
              >
                <Shirt className="w-4 h-4" />
                <span>Open Trial Room</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Delivery Pincode & Configured Region Availability Bar (Visible Before Opening Any Product) */}
        {(() => {
          const { buyerCity: activeBuyerCity, buyerPostalCode: activeBuyerPin } =
            resolveCatalogBuyerLocation(searchLocation, buyerGeo, userProfile);
          const globalCheck = evaluateCatalogRegionAvailability(publicRegions, {
            buyerCity: activeBuyerCity,
            buyerPostalCode: activeBuyerPin,
          });
          return (
            <div
              className={`mb-5 p-3.5 border rounded-xl flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs ${
                !globalCheck.deliverable
                  ? 'bg-[#FFF1F2] border-[#FECDD3] text-[#9E1B32]'
                  : 'bg-[#FAF9F7] border-[#E7E3DC] text-[#171514]'
              }`}
            >
              <div className="space-y-0.5">
                <p className="font-semibold flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 shrink-0 text-[#9E1B32]" />
                  <span>
                    {publicRegions?.restrictToConfiguredRegions
                      ? `Currently Delivering Only In: ${globalCheck.allowedPlaceLabel}`
                      : 'Delivery Open Across All Configured Regions'}
                  </span>
                </p>
                <p className="text-[11px] opacity-85">
                  {!globalCheck.deliverable
                    ? `We have not expanded to ${globalCheck.buyerPlaceLabel} yet — orders & bookings are currently accepted only in ${globalCheck.allowedPlaceLabel}.`
                    : activeBuyerPin || activeBuyerCity
                      ? `Showing availability for ${globalCheck.buyerPlaceLabel}. You can browse from anywhere; pincode eligibility is shown directly on each product.`
                      : 'Open from anywhere to browse. Enter your 6-digit PIN code or city to check instant product availability without opening items.'}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <input
                  type="text"
                  value={searchLocation}
                  onChange={(e) => {
                    const val = e.target.value;
                    setSearchLocation(val);
                    const trimmed = val.trim();
                    if (/^\d{3,6}$/.test(trimmed)) {
                      setBuyerGeo((prev) => ({
                        ...prev,
                        postalCode: trimmed,
                        city: '',
                        label: trimmed,
                        fromGps: false,
                      }));
                    } else if (trimmed.length >= 2) {
                      setBuyerGeo((prev) => ({
                        ...prev,
                        city: trimmed,
                        postalCode: '',
                        label: trimmed,
                        fromGps: false,
                      }));
                    } else {
                      setBuyerGeo((prev) => ({ ...prev, city: '', postalCode: '', fromGps: false }));
                    }
                  }}
                  placeholder="Check PIN (e.g. 533001) or City"
                  className="min-h-[36px] w-48 px-3 bg-white border border-[#DCD5CA] text-xs text-[#171514] rounded-lg focus:border-[#171514] focus:outline-none font-mono"
                />
                <button
                  type="button"
                  disabled={pinningGeo}
                  onClick={() => void handleUseBrowserGps()}
                  className="min-h-[36px] px-3 bg-[#171514] hover:bg-[#9E1B32] text-white text-xs font-medium rounded-lg inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  <LocateFixed className="w-3.5 h-3.5" />
                  <span>{pinningGeo ? 'Locating...' : 'Use My GPS'}</span>
                </button>
              </div>
            </div>
          );
        })()}

        {/* DZone Offers & Monthly Shopping List Bar */}
        {(storeCoupons.length > 0 || isSignedIn) && (
          <div className="mb-5 p-3.5 bg-white border border-[#E7E3DC] rounded-xl space-y-2.5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                <span className="px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide bg-[#9E1B32] text-white">
                  DZone Deals &amp; Rewards
                </span>
                {storeCoupons.slice(0, 3).map((cp) => (
                  <span
                    key={cp.code}
                    className="px-2 py-0.5 text-[10px] bg-[#FAF9F7] border border-[#DCD5CA] text-[#171514] font-mono"
                    title={cp.description}
                  >
                    <strong>{cp.code}</strong> · {cp.title}
                  </span>
                ))}
                <span className="text-[11px] text-[#047857] font-medium">
                  · Earn +2% D-Zone Rewards Pts on every order
                </span>
              </div>

              {isSignedIn && (
                <button
                  type="button"
                  onClick={() => setShowShoppingListPanel((v) => !v)}
                  className="min-h-[32px] px-3 border border-[#171514] bg-[#FAF9F7] hover:bg-[#171514] hover:text-white text-[#171514] text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
                >
                  <ClipboardList className="w-3.5 h-3.5" />
                  <span>Monthly Shopping List ({shoppingList.length})</span>
                </button>
              )}
            </div>

            {shoppingListNotice && (
              <p className="text-[11px] font-medium text-[#047857]">{shoppingListNotice}</p>
            )}

            {showShoppingListPanel && isSignedIn && (
              <div className="pt-2.5 border-t border-[#EFECE6] space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-semibold text-[#171514]">
                    Saved Monthly Staples ({shoppingList.length})
                  </p>
                  {shoppingList.length > 0 && (
                    <button
                      type="button"
                      disabled={busyShoppingList}
                      onClick={async () => {
                        setBusyShoppingList(true);
                        try {
                          const res = await addShoppingListAllToCart();
                          setShoppingListNotice(
                            `Added ${res.addedCount} in-stock shopping list item(s) to your Bag!`
                          );
                        } finally {
                          setBusyShoppingList(false);
                        }
                      }}
                      className="min-h-[32px] px-3 bg-[#047857] hover:bg-[#065F46] text-white text-[11px] font-semibold rounded-lg cursor-pointer disabled:opacity-60"
                    >
                      {busyShoppingList ? 'Adding...' : 'Add All In-Stock to Bag'}
                    </button>
                  )}
                </div>
                {shoppingList.length === 0 ? (
                  <p className="text-[11px] text-[#6A625A]">
                    Tap the list icon on any grocery or daily item card to build your recurring monthly basket.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {shoppingList.map((entry) => (
                      <div
                        key={entry.listItemId}
                        className="inline-flex items-center gap-2 px-2.5 py-1.5 bg-[#FAF9F7] border border-[#E7E3DC] rounded-lg text-[11px]"
                      >
                        <span className="font-medium text-[#171514]">{entry.title}</span>
                        <span className="font-mono text-[#6A625A]">({entry.size})</span>
                        <button
                          type="button"
                          onClick={() =>
                            void toggleShoppingListItem({
                              productId: entry.productId,
                              size: entry.size,
                            }).then((res) => setShoppingList(res.items || []))
                          }
                          aria-label={`Remove ${entry.title} from shopping list`}
                          className="text-[#9E1B32] hover:underline font-semibold cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* Super-App Quick Filters Strip (Amazon / Flipkart / Meesho / Swiggy / Tata 1mg) */}
        <div className="mb-6 flex flex-wrap items-center gap-2 text-xs">
          {(
            [
              { id: 'all' as const, label: 'All Stock', icon: Sparkles },
              ...(storefrontSection === 'groceries'
                ? [{ id: 'under199' as const, label: 'Under ₹199 · Daily Basics', icon: Tag }]
                : []),
              { id: 'under499' as const, label: 'Under ₹499 · Value Picks', icon: Tag },
              ...(storefrontSection === 'marketplace'
                ? [{ id: 'range500_1999' as const, label: '₹500 – ₹1,999', icon: Tag }]
                : []),
              { id: 'deals20' as const, label: '20%+ Off · Super Deals', icon: Zap },
              ...(storefrontSection === 'food'
                ? [
                    { id: 'veg' as const, label: 'Pure Veg Only', icon: UtensilsCrossed },
                    { id: 'fast30' as const, label: 'Under 35 Mins Hot', icon: Zap },
                  ]
                : storefrontSection === 'pharmacy'
                  ? [
                      { id: 'otc' as const, label: 'OTC · No Rx Needed', icon: HeartPulse },
                      { id: 'rx' as const, label: 'Rx Medicines', icon: HeartPulse },
                    ]
                  : [{ id: 'sameday' as const, label: 'Same-Day Express', icon: Zap }]),
            ] satisfies Array<{ id: DealFilterKey; label: string; icon: typeof Sparkles }>
          ).map((pill) => {
            const PIcon = pill.icon;
            const active = dealFilter === pill.id;
            return (
              <button
                key={pill.id}
                type="button"
                onClick={() => setDealFilter(pill.id)}
                className={`min-h-[34px] px-3 py-1.5 rounded-full border font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#171514] border-[#171514] text-white'
                    : 'bg-white border-[#E4DDD2] text-[#4A453F] hover:border-[#171514]'
                }`}
              >
                <PIcon className="w-3.5 h-3.5 shrink-0" />
                <span>{pill.label}</span>
              </button>
            );
          })}

          {storefrontSection === 'food' &&
            ['All', 'Biryani', 'North Indian', 'South Indian', 'Pizza', 'Chinese'].map((cui) => (
              <button
                key={cui}
                type="button"
                onClick={() => setFoodCuisineFilter(cui)}
                className={`min-h-[34px] px-3 py-1.5 rounded-full border font-medium transition-colors cursor-pointer ${
                  foodCuisineFilter === cui
                    ? 'bg-[#EA580C] border-[#EA580C] text-white'
                    : 'bg-[#FFF7ED] border-[#FED7AA] text-[#9A3412] hover:border-[#EA580C]'
                }`}
              >
                {cui === 'All' ? 'All Cuisines' : cui}
              </button>
            ))}
        </div>

        {pythonProductResult && (
          <div className="mb-6 p-3.5 bg-white border border-[#E7E3DC] flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="text-[#171514]">
              <span className="font-semibold text-[#9E1B32]">Smart Match:</span>{' '}
              {pythonProductResult.summary}
              {pythonProductResult.nearbyVendorMatches.length > 0 && (
                <span className="text-[#5C564E]">
                  {' '}
                  · {pythonProductResult.nearbyVendorMatches.length} nearby online{' '}
                  {pythonProductResult.nearbyVendorMatches.length === 1 ? 'store' : 'stores'}{' '}
                  prioritized
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={() => {
                setPythonProductResult(null);
                setSearchQuery('');
              }}
              className="inline-flex items-center gap-1 text-[#6E675F] hover:text-[#171514] font-medium cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              Clear
            </button>
          </div>
        )}

        {/* Database Product Grid or Empty DB State */}
        {loadingProducts ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-2.5 sm:gap-3">
            {[1, 2, 3, 4, 5, 6].map((idx) => (
              <div key={idx} className="bg-white border border-[#EAE5DD] rounded-xl overflow-hidden animate-pulse">
                <div className="aspect-square bg-[#EFECE6]" />
                <div className="p-2.5 sm:p-3 space-y-2">
                  <div className="h-2.5 w-16 bg-[#EFECE6] rounded" />
                  <div className="h-3.5 w-4/5 bg-[#EFECE6] rounded" />
                  <div className="h-3 w-1/2 bg-[#EFECE6] rounded" />
                  <div className="h-7 w-full bg-[#EFECE6] rounded-lg mt-2" />
                </div>
              </div>
            ))}
          </div>
        ) : filteredProducts.length === 0 ? (
          <motion.div
            key={`empty-${storefrontSection}-${activeCategory}-${searchQuery}`}
            initial={{ opacity: 0, y: 12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
            className="py-14 sm:py-16 text-center bg-white border border-[#E7E3DC] rounded-2xl px-6"
          >
            <div className="flex justify-center mb-4">
              <span
                className={`bubble-icon-orb w-14 h-14 flex items-center justify-center bg-gradient-to-br ${
                  activeDepartmentMeta?.orbGradient || 'from-[#171514] to-[#4A453F]'
                } text-white`}
              >
                <ActiveDepartmentIcon className="w-6 h-6 stroke-[1.85] relative z-10" />
              </span>
            </div>
            <h3 className="font-editorial text-2xl sm:text-3xl font-semibold text-[#171514] mb-2">
              {effectiveDeliveryTab === 'quick' && deliveryTabCounts.normal > 0
                ? 'Quick delivery not available for these items'
                : effectiveDeliveryTab === 'normal' && deliveryTabCounts.quick > 0
                  ? 'No Normal Delivery items for this filter'
                  : 'No stock available in database'}
            </h3>
            <p className="text-sm text-[#6A625A] max-w-md mx-auto mb-6 leading-relaxed">
              {effectiveDeliveryTab === 'quick' && deliveryTabCounts.normal > 0
                ? `Normal delivery only available for ${deliveryTabCounts.normal} matching item${deliveryTabCounts.normal === 1 ? '' : 's'} from other pincodes.`
                : effectiveDeliveryTab === 'normal' && deliveryTabCounts.quick > 0
                  ? `Quick delivery available for ${deliveryTabCounts.quick} matching item${deliveryTabCounts.quick === 1 ? '' : 's'} stocked near you.`
                  : searchQuery.trim()
                    ? `No stocked items in the database match "${searchQuery.trim()}".`
                    : storefrontSection === 'groceries'
                      ? 'No Groceries & Kirana items are currently stocked in the database. Verified sellers can add stock under Sale Products, or you can upload a Kirana item list above.'
                      : storefrontSection === 'pharmacy'
                        ? 'No Health & Pharmacy items are currently stocked in the database. Verified pharmacies can add stock under Sale Products, or you can upload your prescription above.'
                        : storefrontSection === 'food'
                          ? 'No Food & Restaurants dishes are currently stocked in the database for this filter. Restaurants can add dishes under Sale Products → Food & Restaurants.'
                          : activeCategory !== 'All'
                            ? `No stocked items in ${activeCategory} are currently stored in the database.`
                            : 'No stocked products are currently stored in the database.'}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3">
              {!isQuickOnlySection && effectiveDeliveryTab === 'quick' && deliveryTabCounts.normal > 0 && (
                <motion.button
                  type="button"
                  whileHover={{ scale: 1.03 }}
                  whileTap={{ scale: 0.96 }}
                  onClick={() => setDeliverySpeedTab('normal')}
                  className="gloss-btn px-6 min-h-[44px] rounded-full text-sm font-semibold bg-[#171514] text-white hover:bg-[#9E1B32] inline-flex items-center gap-2 cursor-pointer"
                >
                  <Truck className="w-4 h-4" />
                  <span>View Normal Delivery ({deliveryTabCounts.normal})</span>
                </motion.button>
              )}
              {effectiveDeliveryTab === 'normal' && deliveryTabCounts.quick > 0 && (
                <motion.button
                  type="button"
                  whileHover={{ scale: 1.03 }}
                  whileTap={{ scale: 0.96 }}
                  onClick={() => setDeliverySpeedTab('quick')}
                  className="gloss-btn px-6 min-h-[44px] rounded-full text-sm font-semibold bg-[#047857] text-white hover:bg-[#065F46] inline-flex items-center gap-2 cursor-pointer"
                >
                  <Zap className="w-4 h-4" />
                  <span>View Quick Delivery ({deliveryTabCounts.quick})</span>
                </motion.button>
              )}
              {(searchQuery.trim() ||
                dealFilter !== 'all' ||
                foodCuisineFilter !== 'All' ||
                (storefrontSection === 'marketplace' && activeCategory !== 'All')) && (
                <motion.button
                  type="button"
                  whileHover={{ scale: 1.03 }}
                  whileTap={{ scale: 0.96 }}
                  onClick={() => {
                    setSearchQuery('');
                    setPythonProductResult(null);
                    setDealFilter('all');
                    setFoodCuisineFilter('All');
                    onCategoryChange('All');
                  }}
                  className="gloss-btn px-6 min-h-[44px] rounded-full text-sm font-medium bg-[#171514] text-white hover:bg-[#9E1B32] cursor-pointer"
                >
                  Clear Filters ({sectionProducts.length} in DB)
                </motion.button>
              )}
              {storefrontSection === 'groceries' && (
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.96 }}
                  onClick={() => onOpenAttachmentOrder('kirana')}
                  className="gloss-btn px-6 min-h-[44px] rounded-full text-sm font-semibold bg-[#047857] text-white hover:bg-[#065F46] cursor-pointer"
                >
                  Upload Kirana Item List
                </motion.button>
              )}
              {storefrontSection === 'pharmacy' && (
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.96 }}
                  onClick={() => onOpenAttachmentOrder('medicines')}
                  className="gloss-btn px-6 min-h-[44px] rounded-full text-sm font-semibold bg-[#9E1B32] text-white hover:bg-[#7D1427] cursor-pointer"
                >
                  Upload Medicine Prescription
                </motion.button>
              )}
            </div>
          </motion.div>
        ) : (
          <>
            <div
              className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-2.5 sm:gap-3"
            >
                {visibleProducts.map((product) => {
                  const normalizedCat = normalizeCategory(product.category);
                  const discount = getDiscountPercent(product.price, product.mrp);
                  const wishlisted = wishlistIds.has(product.productId);
                  const images = getProductImages(product);
                  const activeIdx =
                    images.length > 0 ? (cardImageIndex[product.productId] ?? 0) % images.length : 0;
                  const activeSrc = images[activeIdx] || product.imageUrl;
                  const sizeStock = getProductSizeStock(product);
                  const fallbackSize = getFirstInStockSize(product);
                  const chosenSize = cardSelectedSize[product.productId] || fallbackSize;
                  const defaultSize = (sizeStock[chosenSize] ?? 0) > 0 ? chosenSize : fallbackSize;
                  const defaultSizeQty = sizeStock[defaultSize] ?? 0;
                  const singleVariant = isSingleVariantProduct(product);
                  const cartMatch = cartItems.find(
                    (c) => c.productId === product.productId && c.size === defaultSize
                  );
                  const cardVerticalKey =
                    storefrontSection === 'groceries'
                      ? 'kirana'
                      : storefrontSection === 'pharmacy'
                        ? 'medicines'
                        : storefrontSection === 'food'
                          ? 'food'
                          : 'marketplace';

                  const stepCardImage = (delta: number) => {
                    if (images.length <= 1) return;
                    setCardImageIndex((prev) => ({
                      ...prev,
                      [product.productId]:
                        ((prev[product.productId] ?? 0) + delta + images.length) % images.length,
                    }));
                  };

                  return (
                    <div key={product.productId} className="h-full">
                      <GlossySurface
                        lift
                        className="group bg-white border border-[#EFE6DA] hover:border-[#9E1B32]/40 shadow-sm hover:shadow-md transition-shadow flex flex-col h-full rounded-xl overflow-hidden"
                      >
                        <div className="relative aspect-square bg-[#FFFBF5] overflow-hidden border-b border-[#F4EBDD]">
                          <button
                            type="button"
                            onClick={() => onSelectProduct(product)}
                            className="block w-full h-full text-left cursor-pointer bg-[#F4F0EA]"
                          >
                            <SmartImage
                              src={activeSrc}
                              alt={product.title}
                              fallbackLabel={product.title}
                              className="w-full h-full object-cover transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.04]"
                            />
                          </button>

                          {images.length > 1 && (
                            <>
                              <span className="absolute top-1.5 left-1.5 z-10 px-1.5 py-0.5 rounded-full bg-[#171514]/75 backdrop-blur-md text-white text-[9px] font-mono tabular-nums pointer-events-none">
                                {activeIdx + 1}/{images.length}
                              </span>

                              <button
                                type="button"
                                aria-label="Previous product photo"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  stepCardImage(-1);
                                }}
                                className="absolute left-1.5 top-1/2 -translate-y-1/2 z-10 min-w-[26px] min-h-[26px] rounded-full flex items-center justify-center bg-white/88 hover:bg-[#171514] text-[#171514] hover:text-white backdrop-blur-md transition-all opacity-90 md:opacity-0 md:group-hover:opacity-100 cursor-pointer"
                              >
                                <ChevronLeft className="w-3.5 h-3.5" />
                              </button>

                              <button
                                type="button"
                                aria-label="Next product photo"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  stepCardImage(1);
                                }}
                                className="absolute right-1.5 top-1/2 -translate-y-1/2 z-10 min-w-[26px] min-h-[26px] rounded-full flex items-center justify-center bg-white/88 hover:bg-[#171514] text-[#171514] hover:text-white backdrop-blur-md transition-all opacity-90 md:opacity-0 md:group-hover:opacity-100 cursor-pointer"
                              >
                                <ChevronRight className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}

                          <motion.button
                            type="button"
                            whileTap={{ scale: 0.88 }}
                            aria-label={wishlisted ? 'Remove from wishlist' : 'Save to wishlist'}
                            onClick={() => void onToggleWishlist(product)}
                            className={`absolute top-1.5 right-1.5 z-10 w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center backdrop-blur-md transition-colors cursor-pointer ${
                              wishlisted
                                ? 'bg-[#9E1B32] text-white'
                                : 'bg-white/88 text-[#171514] hover:bg-[#171514] hover:text-white'
                            }`}
                          >
                            <Heart className={`w-3.5 h-3.5 ${wishlisted ? 'fill-current' : ''}`} />
                          </motion.button>

                          {discount > 0 && (
                            <span className="absolute bottom-1.5 left-1.5 z-10 px-1.5 py-0.5 rounded bg-[#171514]/82 backdrop-blur-sm text-white text-[9px] sm:text-[10px] font-semibold leading-none">
                              {discount}% OFF
                            </span>
                          )}

                          {isApparelProduct(product) && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                openTrialRoomWithProduct(product);
                              }}
                              className="absolute bottom-1.5 right-1.5 z-10 px-2 py-1 rounded-full bg-[#161311]/88 hover:bg-[#9E1B32] backdrop-blur-md text-[#F8F5EF] text-[9.5px] font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer"
                              title="Try this garment in the Virtual Trial Room"
                            >
                              <Sparkles className="w-2.5 h-2.5 text-[#D4AF6A]" />
                              <span>Try On</span>
                            </button>
                          )}
                        </div>

                        <div className="p-2.5 sm:p-3 flex-1 flex flex-col justify-between">
                          <div>
                            <div className="flex items-center justify-between gap-1 text-[10px] text-[#6A625A] mb-1">
                              <span className="uppercase tracking-[0.04em] font-medium truncate inline-flex items-center gap-1 min-w-0">
                                {normalizedCat === FOOD_CATEGORY && (
                                  <span
                                    title={String(product.attributes?.dietaryType || 'Veg')}
                                    className={`inline-flex w-3 h-3 border items-center justify-center shrink-0 ${
                                      String(product.attributes?.dietaryType || 'Veg')
                                        .toLowerCase()
                                        .includes('non')
                                        ? 'border-[#DC2626]'
                                        : 'border-[#16A34A]'
                                    }`}
                                  >
                                    <span
                                      className={`w-1.5 h-1.5 rounded-full ${
                                        String(product.attributes?.dietaryType || 'Veg')
                                          .toLowerCase()
                                          .includes('non')
                                          ? 'bg-[#DC2626]'
                                          : 'bg-[#16A34A]'
                                      }`}
                                    />
                                  </span>
                                )}
                                <span className="truncate">
                                  {product.brand}
                                </span>
                              </span>
                              <AnimatedStatusBadge
                                status="verified"
                                label={`${product.stock}`}
                                iconMode="package"
                                className="text-[9px] font-mono tabular-nums shrink-0"
                              />
                            </div>

                            {/* Unified Quick vs Normal Proximity Badge + SLA + Stock Pincode/Region Pill */}
                            {(() => {
                              const sla = getDeliveryPromise(normalizedCat, product.attributes?.prepTimeMins);
                              const itemDistKm = liveSellerDistanceMap[product.sellerId];
                              const effectiveStockPin = getEffectiveStockPincode(product);
                              const deliveryZone = productDeliveryMap[product.productId];
                              const { buyerCity: activeBuyerCity, buyerPostalCode: activeBuyerPin } =
                                resolveCatalogBuyerLocation(searchLocation, buyerGeo, userProfile);
                              const cardRegion = evaluateCatalogRegionAvailability(publicRegions, {
                                buyerCity: activeBuyerCity,
                                buyerPostalCode: activeBuyerPin,
                                sellerCity: product.sellerCity,
                                sellerPostalCode: effectiveStockPin,
                              });
                              return (
                                <>
                                  <div className="flex flex-wrap items-center gap-1 mb-1">
                                    {deliveryZone && (
                                      <span
                                        className={`px-1.5 py-0.5 text-[9px] font-bold border inline-flex items-center gap-0.5 leading-tight rounded ${
                                          deliveryZone.tab === 'quick'
                                            ? 'bg-[#ECFDF5] text-[#047857] border-[#6EE7B7]'
                                            : 'bg-[#F5F2EC] text-[#171514] border-[#DCD5CA]'
                                        }`}
                                      >
                                        {deliveryZone.tab === 'quick' ? (
                                          <Zap className="w-2.5 h-2.5 shrink-0" />
                                        ) : (
                                          <Truck className="w-2.5 h-2.5 shrink-0" />
                                        )}
                                        <span className="truncate">{deliveryZone.tab === 'quick' ? 'Quick' : 'Normal'}</span>
                                      </span>
                                    )}
                                    <span
                                      className={`px-1.5 py-0.5 text-[9px] font-semibold border leading-tight rounded ${
                                        normalizedCat === FOOD_CATEGORY
                                          ? 'bg-[#FFF7ED] text-[#C2410C] border-[#FED7AA]'
                                          : normalizedCat === GROCERIES_CATEGORY
                                            ? 'bg-[#ECFDF5] text-[#047857] border-[#A7F3D0]'
                                            : normalizedCat === PHARMACY_CATEGORY
                                              ? 'bg-[#FFF1F2] text-[#9E1B32] border-[#FECDD3]'
                                              : 'bg-[#F5F2EC] text-[#4A453F] border-[#E4DDD2]'
                                      }`}
                                    >
                                      {sla.badgeText}
                                    </span>
                                    {isHyperlocalSection && typeof itemDistKm === 'number' && (
                                      <span className="px-1.5 py-0.5 text-[9px] font-mono font-semibold bg-[#ECFDF5] text-[#047857] border border-[#A7F3D0] rounded inline-flex items-center gap-0.5 leading-tight">
                                        <MapPin className="w-2.5 h-2.5 shrink-0" />
                                        {itemDistKm.toFixed(1)} km
                                      </span>
                                    )}
                                    {normalizedCat === PHARMACY_CATEGORY &&
                                      product.attributes?.prescriptionType && (
                                        <span className="px-1.5 py-0.5 text-[9px] font-semibold bg-white text-[#9E1B32] border border-[#FECDD3] rounded leading-tight">
                                          {product.attributes.prescriptionType}
                                        </span>
                                      )}
                                  </div>
                                  {(cardRegion.restricted || product.sellerCity || effectiveStockPin) && (
                                    <div
                                      className={`mb-1 px-1.5 py-0.5 text-[9px] font-medium border rounded flex items-center gap-1 ${
                                        !cardRegion.deliverable
                                          ? 'bg-[#FFF1F2] text-[#9E1B32] border-[#FECDD3]'
                                          : cardRegion.hasBuyerLocation
                                            ? 'bg-[#ECFDF5] text-[#047857] border-[#A7F3D0]'
                                            : 'bg-[#FFFBEB] text-[#92400E] border-[#FDE68A]'
                                      }`}
                                      title={cardRegion.badgeText}
                                    >
                                      <MapPin className="w-2.5 h-2.5 shrink-0" />
                                      <span className="truncate">{cardRegion.badgeText}</span>
                                    </div>
                                  )}
                                </>
                              );
                            })()}

                            <button
                              type="button"
                              onClick={() => onSelectProduct(product)}
                              title={product.title}
                              className="text-left text-xs sm:text-[13px] font-semibold text-[#171514] hover:text-[#9E1B32] transition-colors line-clamp-1 leading-snug cursor-pointer"
                            >
                              {product.title}
                            </button>

                            <p className="text-[10px] text-[#6A625A] mt-0.5 leading-snug line-clamp-1">
                              {product.subCategory || normalizedCat} · {product.storeName}
                              {sellerScores[product.sellerId] &&
                                sellerScores[product.sellerId].totalReviews > 0 && (
                                  <span className="text-[#171514] font-mono tabular-nums">
                                    {' '}
                                    · ★ {sellerScores[product.sellerId].averageRating}
                                  </span>
                                )}
                            </p>

                            <div className="mt-1.5 flex flex-wrap items-center gap-1 text-[9px] sm:text-[10px] font-mono tabular-nums text-[#57524C]">
                              {singleVariant ? (
                                <span className="truncate">
                                  {defaultSize === 'Free Size'
                                    ? `Free Size · ${defaultSizeQty}`
                                    : `Stock: ${defaultSizeQty}`}
                                </span>
                              ) : (
                                product.sizes.slice(0, 4).map((sz) => {
                                  const qty = sizeStock[sz] ?? 0;
                                  const isPicked = sz === defaultSize;
                                  return (
                                    <button
                                      key={`${product.productId}-${sz}`}
                                      type="button"
                                      title={`${sz} (${qty} available)`}
                                      disabled={qty <= 0}
                                      onClick={() =>
                                        setCardSelectedSize((prev) => ({
                                          ...prev,
                                          [product.productId]: sz,
                                        }))
                                      }
                                      className={`px-1.5 py-0.5 rounded border text-[9px] sm:text-[10px] leading-none transition-colors cursor-pointer disabled:opacity-45 disabled:line-through disabled:cursor-not-allowed ${
                                        isPicked
                                          ? 'bg-[#171514] border-[#171514] text-white font-semibold'
                                          : 'bg-[#FAF9F7] border-[#E4DDD2] text-[#4A453F] hover:border-[#171514]'
                                      }`}
                                    >
                                      {sz}
                                    </button>
                                  );
                                })
                              )}
                            </div>
                          </div>

                          <div className="pt-2 mt-2 border-t border-[#F2EFE9] space-y-1.5">
                            <div className="flex items-center justify-between gap-1">
                              <div className="flex items-baseline gap-1.5 min-w-0">
                                <span className="text-[13px] sm:text-sm font-bold text-[#171514] font-mono tabular-nums">
                                  {formatINR(product.price)}
                                </span>
                                {product.mrp > product.price && (
                                  <span className="text-[10px] text-[#8A8178] line-through font-mono tabular-nums truncate">
                                    {formatINR(product.mrp)}
                                  </span>
                                )}
                              </div>
                              {discount > 0 && (
                                <span className="hidden sm:inline text-[10px] font-semibold text-[#047857] tabular-nums shrink-0">
                                  {discount}% off
                                </span>
                              )}
                            </div>

                            {(() => {
                              const cmp = compareInternalProductWithPartners(product, affiliateCatalog);
                              const amz = cmp.quotes.find((q) => q.store === 'amazon');
                              const fk = cmp.quotes.find((q) => q.store === 'flipkart');
                              const amzAvail = Boolean(cmp.amazonAvailable);
                              const fkAvail = Boolean(cmp.flipkartAvailable);
                              return (
                                <div className="flex items-center justify-between gap-1 text-[9.5px] font-mono">
                                  {amzAvail ? (
                                    <a
                                      href={cmp.amazonUrl}
                                      target="_blank"
                                      rel="noopener noreferrer sponsored"
                                      onClick={(e) => e.stopPropagation()}
                                      className="px-1.5 py-0.5 rounded bg-[#FFFBEB] text-[#92400E] border border-[#FDE68A] hover:border-[#B45309] truncate"
                                      title="Compare & open on Amazon"
                                    >
                                      Amz{amz ? ` ${formatINR(amz.price)}` : ' ↗'}
                                    </a>
                                  ) : (
                                    <span
                                      aria-disabled="true"
                                      className="px-1.5 py-0.5 rounded bg-[#F1F5F9] text-[#94A3B8] border border-[#CBD5E1] cursor-not-allowed truncate"
                                      title="Product not available on Amazon"
                                    >
                                      Amz N/A
                                    </span>
                                  )}
                                  {fkAvail ? (
                                    <a
                                      href={cmp.flipkartUrl}
                                      target="_blank"
                                      rel="noopener noreferrer sponsored"
                                      onClick={(e) => e.stopPropagation()}
                                      className="px-1.5 py-0.5 rounded bg-[#EFF6FF] text-[#1E40AF] border border-[#BFDBFE] hover:border-[#1D4ED8] truncate"
                                      title="Compare & open on Flipkart"
                                    >
                                      Fk{fk ? ` ${formatINR(fk.price)}` : ' ↗'}
                                    </a>
                                  ) : (
                                    <span
                                      aria-disabled="true"
                                      className="px-1.5 py-0.5 rounded bg-[#F1F5F9] text-[#94A3B8] border border-[#CBD5E1] cursor-not-allowed truncate"
                                      title="Product not available on Flipkart"
                                    >
                                      Fk N/A
                                    </span>
                                  )}
                                </div>
                              );
                            })()}

                            {/* Interactive Action Row: Compact -/+ Stepper OR Add + Buy */}
                            <div className="flex items-center gap-1">
                              {cartMatch && onUpdateCartQuantity ? (
                                <div className="flex-1 min-h-[32px] rounded-lg bg-[#171514] text-white flex items-center justify-between px-1">
                                  <button
                                    type="button"
                                    aria-label="Decrease quantity in bag"
                                    disabled={updatingCartId === cartMatch.cartItemId}
                                    onClick={async () => {
                                      setUpdatingCartId(cartMatch.cartItemId);
                                      try {
                                        await onUpdateCartQuantity(
                                          cartMatch.cartItemId,
                                          cartMatch.quantity - 1,
                                          cardVerticalKey
                                        );
                                      } finally {
                                        setUpdatingCartId(null);
                                      }
                                    }}
                                    className="w-6 h-6 rounded hover:bg-white/15 flex items-center justify-center cursor-pointer disabled:opacity-50"
                                  >
                                    <Minus className="w-3 h-3" />
                                  </button>
                                  <span className="text-[11px] font-mono font-semibold tabular-nums">
                                    {updatingCartId === cartMatch.cartItemId
                                      ? '...'
                                      : `${cartMatch.quantity} in Bag`}
                                  </span>
                                  <button
                                    type="button"
                                    aria-label="Increase quantity in bag"
                                    disabled={
                                      updatingCartId === cartMatch.cartItemId ||
                                      cartMatch.quantity >= Math.min(20, defaultSizeQty)
                                    }
                                    onClick={async () => {
                                      setUpdatingCartId(cartMatch.cartItemId);
                                      try {
                                        await onUpdateCartQuantity(
                                          cartMatch.cartItemId,
                                          cartMatch.quantity + 1,
                                          cardVerticalKey
                                        );
                                      } finally {
                                        setUpdatingCartId(null);
                                      }
                                    }}
                                    className="w-6 h-6 rounded hover:bg-white/15 flex items-center justify-center cursor-pointer disabled:opacity-35"
                                  >
                                    <Plus className="w-3 h-3" />
                                  </button>
                                </div>
                              ) : product.sellerId === '__affiliate_partner__' ||
                                product.sellerId === '__online_brand_catalog__' ? (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    const targetUrl = String(
                                      product.attributes?.affiliateUrl ||
                                        product.attributes?.amazonUrl ||
                                        ''
                                    );
                                    const storeLabel = String(
                                      product.attributes?.affiliateStore || product.storeName || 'Partner'
                                    );
                                    openPartnerStoreWindow(targetUrl, storeLabel);
                                  }}
                                  className="flex-1 min-w-0 min-h-[32px] rounded-lg px-2 text-[11px] font-semibold inline-flex items-center justify-center gap-1 bg-[#B45309] hover:bg-[#92400E] text-white transition-colors cursor-pointer"
                                >
                                  <span className="truncate">
                                    Buy at {String(product.attributes?.affiliateStore || product.storeName || 'Partner')}
                                  </span>
                                </button>
                              ) : (() => {
                                const { buyerCity: activeBuyerCity, buyerPostalCode: activeBuyerPin } =
                                  resolveCatalogBuyerLocation(searchLocation, buyerGeo, userProfile);
                                const ctaRegion = evaluateCatalogRegionAvailability(publicRegions, {
                                  buyerCity: activeBuyerCity,
                                  buyerPostalCode: activeBuyerPin,
                                  sellerCity: product.sellerCity,
                                  sellerPostalCode: getEffectiveStockPincode(product),
                                });
                                const regionBlocked = !ctaRegion.deliverable;
                                return (
                                  <>
                                    <motion.button
                                      type="button"
                                      whileTap={{ scale: 0.97 }}
                                      title={regionBlocked ? `Only in ${ctaRegion.allowedPlaceLabel}` : 'Add to Bag'}
                                      disabled={defaultSizeQty <= 0 || regionBlocked || addingId === product.productId}
                                      onClick={async () => {
                                        setAddingId(product.productId);
                                        try {
                                          await onQuickAdd(product, defaultSize);
                                        } finally {
                                          setAddingId(null);
                                        }
                                      }}
                                      className="flex-1 min-w-0 min-h-[32px] rounded-lg px-2 text-[11px] font-semibold inline-flex items-center justify-center gap-1 bg-[#171514] hover:bg-[#9E1B32] text-white transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                                    >
                                      <ShoppingBag className="w-3 h-3 shrink-0" />
                                      <span className="truncate">
                                        {addingId === product.productId
                                          ? '...'
                                          : defaultSizeQty <= 0
                                            ? 'Out'
                                            : regionBlocked
                                              ? `${ctaRegion.allowedPlaceLabel}`
                                              : 'Add'}
                                      </span>
                                    </motion.button>

                                    {onBuyNow && (
                                      <motion.button
                                        type="button"
                                        whileTap={{ scale: 0.97 }}
                                        title={regionBlocked ? 'Unavailable' : cartMatch ? 'Checkout' : 'Buy Now'}
                                        disabled={defaultSizeQty <= 0 || regionBlocked}
                                        onClick={() => void onBuyNow(product, defaultSize)}
                                        className="min-h-[32px] rounded-lg px-2 text-[11px] font-semibold border border-[#171514] text-[#171514] hover:bg-[#FAF6F0] transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap shrink-0"
                                      >
                                        {regionBlocked ? 'N/A' : cartMatch ? 'Pay' : 'Buy'}
                                      </motion.button>
                                    )}

                                    {isSignedIn && (
                                      <button
                                        type="button"
                                        title="Save to Monthly Shopping List"
                                        aria-label="Toggle Monthly Shopping List"
                                        onClick={() =>
                                          void toggleShoppingListItem({
                                            productId: product.productId,
                                            size: defaultSize,
                                            quantity: 1,
                                          })
                                            .then((res) => {
                                              setShoppingList(res.items || []);
                                              setShoppingListNotice(
                                                res.saved
                                                  ? `Saved "${product.title}" to Monthly Shopping List.`
                                                  : `Removed "${product.title}" from Monthly Shopping List.`
                                              );
                                            })
                                            .catch(() => {})
                                        }
                                        className={`min-h-[32px] min-w-[30px] rounded-lg px-1.5 border inline-flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
                                          shoppingList.some((s) => s.productId === product.productId)
                                            ? 'bg-[#ECFDF5] border-[#047857] text-[#047857]'
                                            : 'bg-white border-[#DCD5CA] text-[#57524C] hover:border-[#171514]'
                                        }`}
                                      >
                                        <ClipboardList className="w-3 h-3" />
                                      </button>
                                    )}
                                  </>
                                );
                              })()}
                            </div>
                          </div>
                        </div>
                      </GlossySurface>
                    </div>
                  );
                })}
            </div>

            <div className="mt-8 flex flex-col sm:flex-row items-center justify-between gap-4 bg-white border border-[#E7E3DC] rounded-2xl px-5 py-4">
              <p className="text-xs text-[#57524C] font-mono tabular-nums">
                Showing <strong className="text-[#171514]">{visibleProducts.length}</strong> of{' '}
                <strong className="text-[#171514]">{filteredProducts.length}</strong> database
                in-stock items
              </p>
              {filteredProducts.length > visibleCount && (
                <button
                  type="button"
                  onClick={() => setVisibleCount((prev) => prev + 36)}
                  className="min-h-[42px] px-5 rounded-xl bg-[#171514] hover:bg-[#9E1B32] text-white text-xs font-semibold transition-colors cursor-pointer"
                >
                  Load More ({filteredProducts.length - visibleCount} remaining)
                </button>
              )}
            </div>
          </>
        )}
      </section>

      {/* Amazon & Flipkart Affiliate Showcase + 3-Way Price Comparison */}
      <PriceCompareSection
        affiliateCatalog={affiliateCatalog}
        internalProducts={products}
        storefrontSection={storefrontSection}
        activeCategory={activeCategory}
        searchQuery={searchQuery}
        onSelectInternalProduct={onSelectProduct}
        onTryOnProduct={(prod) => openTrialRoomWithProduct(prod)}
      />

      {/* Section 5: Architectural Editorial Promise Ledger */}
      <section className="border-t border-[#E0D8CC] bg-white">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-16">
          <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-[#E8E1D6]">
            {[
              {
                num: '01',
                eyebrow: 'Four Curated Worlds',
                title: 'Marketplace, Kirana, Pharmacy & Dining',
                copy: 'Each world keeps its own pace, curated aisles, and local dispatch rules — unified under one calm editorial masthead.',
              },
              {
                num: '02',
                eyebrow: 'Verified Stock Ledger',
                title: 'Real inventory from live sellers only',
                copy: 'Every listing shown comes straight from live SQL inventory managed by KYC-verified neighborhood shops and national partners.',
              },
              {
                num: '03',
                eyebrow: 'Dual-Speed Fulfillment',
                title: 'Hyperlocal radar & express OTP dispatch',
                copy: 'Choose Quick local drop for nearby stock or Standard nationwide delivery, with animated live tracking from pack to door.',
              },
            ].map((block, idx) => (
              <motion.div
                key={block.num}
                initial={{ opacity: 0, y: 14 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: '-40px' }}
                transition={{ duration: 0.36, delay: idx * 0.06, ease: [0.16, 1, 0.3, 1] }}
                className="py-7 md:py-2 md:px-8 first:pt-0 first:md:pl-0 last:pb-0 last:md:pr-0 space-y-2.5"
              >
                <div className="flex items-baseline gap-3">
                  <span className="font-editorial text-4xl sm:text-5xl font-medium text-[#D4AF6A] leading-none">
                    {block.num}
                  </span>
                  <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#9E1B32]">
                    {block.eyebrow}
                  </span>
                </div>
                <h3 className="font-editorial text-2xl font-semibold text-[#161311] leading-snug">
                  {block.title}
                </h3>
                <p className="text-sm text-[#5C544B] leading-relaxed">{block.copy}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* Personalized Recommendations Gallery */}
      {recommendedProducts.length > 0 && (
        <section className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-14 border-t border-[#E0D8CC]">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 mb-6">
            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#9E1B32]">
                Picked For You
              </p>
              <h2 className="font-editorial text-2xl sm:text-3xl font-semibold text-[#161311] mt-0.5">
                Curated Recommendations
              </h2>
            </div>
            {recommendedReason && (
              <p className="text-xs text-[#665E55]">{recommendedReason}</p>
            )}
          </div>
          <div className="flex gap-4 overflow-x-auto pb-2 no-scrollbar">
            {recommendedProducts.map((rec) => (
              <button
                key={rec.productId}
                type="button"
                onClick={() => onSelectProduct(rec)}
                className="group w-44 sm:w-52 shrink-0 text-left bg-white border border-[#E0D8CC] rounded-2xl overflow-hidden hover:border-[#161311] transition-all cursor-pointer"
              >
                <div className="aspect-[4/3] bg-[#F2ECE3] overflow-hidden">
                  <SmartImage
                    src={rec.imageUrl}
                    alt={rec.title}
                    className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                  />
                </div>
                <div className="p-3.5 space-y-1">
                  <p className="text-[10px] font-mono uppercase tracking-[0.08em] text-[#665E55] line-clamp-1">
                    {rec.brand || rec.category}
                  </p>
                  <p className="text-xs sm:text-[13px] font-semibold text-[#161311] line-clamp-1">
                    {rec.title}
                  </p>
                  <p className="text-xs font-mono font-bold text-[#161311] pt-0.5">
                    {formatINR(rec.price)}
                  </p>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Section 6: Obsidian Editorial Request & Feedback Band */}
      <section className="bg-[#1F1A17] text-[#F8F5EF] border-t border-[#E0D8CC]/15">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-14 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-5 space-y-2">
            <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#D4AF6A]">
              Shape The Catalog
            </p>
            <h3 className="font-editorial text-3xl font-semibold text-[#F8F5EF] leading-tight">
              Request an item or share your note.
            </h3>
            <p className="text-xs sm:text-sm text-[#B8AEA2] leading-relaxed">
              Looking for something specific in Kirana, Pharmacy, Dining, or Marketplace? Send a
              direct note to our seller desk.
            </p>
          </div>

          <form
            onSubmit={(e) => void handleSubmitCustomerSignal(e)}
            className="lg:col-span-7 space-y-3.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="inline-flex rounded-full border border-white/15 bg-white/6 p-0.5">
                <button
                  type="button"
                  onClick={() => setFeedbackKind('suggestion')}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-medium transition-colors cursor-pointer ${
                    feedbackKind === 'suggestion'
                      ? 'bg-[#F8F5EF] text-[#161311]'
                      : 'text-[#C8BFB3] hover:text-white'
                  }`}
                >
                  Request Item
                </button>
                <button
                  type="button"
                  onClick={() => setFeedbackKind('feedback')}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-medium transition-colors cursor-pointer ${
                    feedbackKind === 'feedback'
                      ? 'bg-[#F8F5EF] text-[#161311]'
                      : 'text-[#C8BFB3] hover:text-white'
                  }`}
                >
                  Experience Feedback
                </button>
              </div>

              {feedbackKind === 'feedback' && (
                <div className="flex items-center gap-1.5 text-xs text-[#C8BFB3]">
                  <span>Rating</span>
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setFeedbackRating(n)}
                      className={`w-7 h-7 rounded-full border text-xs font-mono tabular-nums cursor-pointer transition-colors ${
                        feedbackRating === n
                          ? 'bg-[#D4AF6A] text-[#161311] border-[#D4AF6A] font-bold'
                          : 'bg-transparent text-[#C8BFB3] border-white/20 hover:border-white/50'
                      }`}
                    >
                      {n}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5">
              <input
                type="text"
                required
                minLength={3}
                maxLength={400}
                value={feedbackText}
                onChange={(e) => setFeedbackText(e.target.value)}
                placeholder="Tell us what you'd like stocked or improved..."
                className="flex-1 min-h-[46px] px-4 rounded-full bg-white/8 border border-white/18 text-sm text-[#F8F5EF] placeholder:text-[#9E9488] focus:outline-none focus:border-[#D4AF6A]"
              />
              <button
                type="submit"
                disabled={submittingFeedback || feedbackText.trim().length < 3}
                className="gloss-btn min-h-[46px] px-6 rounded-full bg-[#9E1B32] hover:bg-[#B8223D] text-white text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-45"
              >
                {submittingFeedback ? 'Sending...' : 'Send Note'}
              </button>
            </div>

            {feedbackSent && (
              <p className="text-xs text-emerald-300 font-medium">
                Thank you! Your note has been recorded.
              </p>
            )}
          </form>
        </div>
      </section>
      <VirtualTrialRoomModal
        open={trialRoomOpen}
        apparelProducts={apparelProducts}
        initialTop={trialInitialTop}
        initialBottom={trialInitialBottom}
        onClose={() => setTrialRoomOpen(false)}
        onQuickAdd={onQuickAdd}
      />
    </main>
  );
}
