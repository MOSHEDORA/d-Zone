import { subscribeRealtimeTopic, type User } from '../lib/firebase';
import { Timestamp } from '../lib/timestamp';
import {
  ArrowLeft,
  ArrowLeftRight,
  ArrowRight,
  Bell,
  BellOff,
  BellRing,
  Bike,
  Briefcase,
  Check,
  CheckCircle2,
  ClipboardList,
  Clock,
  Edit3,
  LocateFixed,
  LogOut,
  MapPin,
  Pause,
  Phone,
  Play,
  Plus,
  Power,
  Radio,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  Trash2,
  Volume2,
  VolumeX,
  Wallet,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import type { ServiceAgentDraft } from '../lib/agentClient';
import type {
  PythonServiceApplyResponse,
  PythonServiceSuggestedPackage,
} from '../lib/pyModelClient';
import { fetchDeliveryDispatches } from '../lib/commerceOpsClient';
import { formatAuthError } from '../lib/firebase';
import { formatINR, formatTimestamp } from '../lib/format';
import {
  detectBrowserGps,
  detectLocationSmart,
  geocodeLocationInput,
  upsertVendorLocation,
} from '../lib/geoDispatchClient';
import {
  fetchMyVendorKyc,
  readFileAsBase64,
  submitVendorKyc,
  subscribeVendorKycByRole,
} from '../lib/kycClient';
import {
  acceptServiceBookingAtomic,
  advanceServiceBookingStatus,
  createServiceOffering,
  declineServiceAlert,
  increaseServiceOfferingStock,
  markServiceAlertSeen,
  markServiceOfferingOutOfStock,
  requestBrowserNotificationAccess,
  saveServiceProviderProfile,
  submitServiceBookingEstimate,
  toggleServiceOfferingStatus,
  toggleServiceProviderOnline,
  updateServiceOffering,
} from '../lib/serviceEngine';
import {
  getServiceOfferingStock,
  SERVICE_CATEGORY_TILES,
  VALID_KYC_PROOF_TYPES,
  VALID_SERVICE_CATEGORIES,
  type DeliveryDispatchRecord,
  type KycProofType,
  type ServiceAlert,
  type ServiceBooking,
  type ServiceCategory,
  type ServiceCostItem,
  type ServiceOffering,
  type ServiceProviderProfile,
  type UserProfile,
  type VendorKycRecord,
} from '../types';
import { buildServiceSuggestionPools } from '../lib/suggestionCatalog';
import { AddWithAgentModal } from './AddWithAgentModal';
import { AutocompleteInput } from './AutocompleteInput';
import { EmployeeDeliveryDesk } from './EmployeeDeliveryDesk';
import { GovernmentProofSection } from './GovernmentProofSection';
import { AnimatedStatusBadge } from './DeliveryStatusMotion';
import { PartnerApprovalGate } from './PartnerApprovalGate';
import { PythonServiceApplyCard } from './PythonServiceApplyCard';
import { SmartImage } from './SmartImage';
import { VendorNearbyAlertsPanel } from './VendorNearbyAlertsPanel';

export type SupplierTab = 'alerts' | 'delivery' | 'jobs' | 'menu' | 'profile';

interface ServiceSupplierDashboardProps {
  firebaseUser: User | null;
  userProfile: UserProfile | null;
  providerProfile: ServiceProviderProfile | null;
  loadingProvider?: boolean;
  incomingAlerts: ServiceAlert[];
  assignedBookings: ServiceBooking[];
  providerOfferings: ServiceOffering[];
  soundEnabled: boolean;
  controlledTab?: SupplierTab;
  onTabChange?: (tab: SupplierTab) => void;
  onToggleSound: () => void;
  onOpenAuth: () => void;
  onOpenRolePicker: () => void;
  onSignOut: () => Promise<void>;
  onNotify: (msg: string) => void;
}

export function ServiceSupplierDashboard({
  firebaseUser,
  userProfile,
  providerProfile,
  loadingProvider = false,
  incomingAlerts,
  assignedBookings,
  providerOfferings,
  soundEnabled,
  controlledTab,
  onTabChange,
  onToggleSound,
  onOpenAuth,
  onOpenRolePicker,
  onSignOut,
  onNotify,
}: ServiceSupplierDashboardProps) {
  const [internalTab, setInternalTab] = useState<SupplierTab>('alerts');
  const activeTab = controlledTab ?? internalTab;
  const setActiveTab = (tab: SupplierTab) => {
    setInternalTab(tab);
    onTabChange?.(tab);
  };
  const [onboardingStep, setOnboardingStep] = useState<1 | 2 | 3>(1);
  const [notifPerm, setNotifPerm] = useState<string>(() =>
    typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'unsupported'
  );

  // Registration & Profile state
  const [businessName, setBusinessName] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [selectedCategories, setSelectedCategories] = useState<ServiceCategory[]>([
    'AC & Appliance Repair',
  ]);
  const [city, setCity] = useState('');
  const [areaName, setAreaName] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [coords, setCoords] = useState<{ lat: number; lng: number; hasCoords: boolean }>({
    lat: 0,
    lng: 0,
    hasCoords: false,
  });
  const [radiusKm, setRadiusKm] = useState(15);
  const [experienceYears, setExperienceYears] = useState(1);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [locatingGps, setLocatingGps] = useState(false);
  const [togglingOnline, setTogglingOnline] = useState(false);

  // Alert & Job action state
  const [busyAlertId, setBusyAlertId] = useState<string | null>(null);
  const [busyBookingId, setBusyBookingId] = useState<string | null>(null);
  const [otpInputs, setOtpInputs] = useState<Record<string, string>>({});
  const [estimateDrafts, setEstimateDrafts] = useState<
    Record<
      string,
      { visitingCharge: string; serviceCharge: string; quotedTotal: string; note: string }
    >
  >({});
  const [busyEstimateId, setBusyEstimateId] = useState<string | null>(null);

  // Custom Service Offering form state
  const [offCategory, setOffCategory] = useState<ServiceCategory>('AC & Appliance Repair');
  const [offCategorySearch, setOffCategorySearch] = useState<string>('AC & Appliance Repair');
  const [offTitle, setOffTitle] = useState('');
  const [offDescription, setOffDescription] = useState('');
  const [offDuration, setOffDuration] = useState('');
  const [offPrice, setOffPrice] = useState('');
  const [offMrp, setOffMrp] = useState('');
  const [offVisitingCharge, setOffVisitingCharge] = useState('149');
  const [offServiceCharge, setOffServiceCharge] = useState('');
  const [offEstimateMin, setOffEstimateMin] = useState('');
  const [offEstimateMax, setOffEstimateMax] = useState('');
  const [offPricingUnit, setOffPricingUnit] = useState('Per Visit');
  const [offEstimateNote, setOffEstimateNote] = useState('');
  const [offCostItems, setOffCostItems] = useState<ServiceCostItem[]>([
    { label: 'Doorstep Inspection & Diagnostics', amount: 149 },
  ]);
  const [newCostLabel, setNewCostLabel] = useState('');
  const [newCostAmount, setNewCostAmount] = useState('');
  const [offWarranty, setOffWarranty] = useState('0');
  const [offStock, setOffStock] = useState('');
  const [editingOfferingId, setEditingOfferingId] = useState<string | null>(null);
  const [savingOffering, setSavingOffering] = useState(false);
  const [offeringError, setOfferingError] = useState<string | null>(null);
  const [showAgentModal, setShowAgentModal] = useState(false);

  const buildCategoryRateCardPreset = (cat: ServiceCategory): ServiceCostItem[] => {
    const lc = cat.toLowerCase();
    if (lc.includes('electrician') || lc.includes('plumber') || lc.includes('carpenter')) {
      return [
        { label: 'Checking / Inspection', amount: 50 },
        { label: 'Fixing Fan (Repair / Check)', amount: 0 },
        { label: 'Fixing Light / Switch', amount: 100 },
        { label: 'Tap / Pipe Leak Repair', amount: 150 },
      ];
    }
    if (lc.includes('ac') || lc.includes('appliance') || lc.includes('ro')) {
      return [
        { label: 'Checking & Diagnostics', amount: 50 },
        { label: 'Minor Wiring / Capacitor Fix', amount: 150 },
        { label: 'Jet Wash / Deep Servicing', amount: 499 },
        { label: 'Gas Top-Up / Filter Swap', amount: 999 },
      ];
    }
    if (lc.includes('bike') || lc.includes('car') || lc.includes('mechanic')) {
      return [
        { label: 'Checking & Fault Scan', amount: 50 },
        { label: 'Headlight / Indicator Bulb Fix', amount: 100 },
        { label: 'Puncture / Tyre Patch', amount: 120 },
        { label: 'Oil & Brake Pad Service', amount: 350 },
      ];
    }
    if (lc.includes('clean') || lc.includes('maid') || lc.includes('laundry')) {
      return [
        { label: 'Site Visit / Inspection', amount: 50 },
        { label: 'Fan / Fixture Dusting', amount: 0 },
        { label: 'Room / Bathroom Deep Clean', amount: 399 },
      ];
    }
    return [
      { label: 'Checking / Inspection', amount: 50 },
      { label: 'Minor Adjustment / Fix', amount: 0 },
      { label: 'Standard Task Repair', amount: 100 },
    ];
  };

  const handleLoadRateCardPreset = () => {
    const preset = buildCategoryRateCardPreset(offCategory);
    setOffCostItems(preset);
    setOffPricingUnit('Per Service');
    const positives = preset.map((p) => p.amount).filter((a) => a > 0);
    const minPos = positives.length > 0 ? Math.min(...positives) : 50;
    const sumAll = preset.reduce((s, p) => s + p.amount, 0);
    setOffVisitingCharge(String(preset[0]?.amount ?? 50));
    setOffPrice(String(minPos));
    setOffMrp(String(Math.max(minPos + 50, sumAll)));
    setOffEstimateMin(String(minPos));
    setOffEstimateMax(String(Math.max(minPos, sumAll)));
    if (!offDuration) setOffDuration('45');
    if (!offStock) setOffStock('10');
    if (!offTitle.trim()) setOffTitle(`${offCategory} — Rate Card Menu`);
    if (!offDescription.trim()) {
      setOffDescription(
        `Per-service transparent rate card: ${preset
          .map((p) => `${p.label} ₹${p.amount}`)
          .join(', ')}.`
      );
    }
    onNotify(`Loaded per-service rate card preset for ${offCategory}. Edit any task or ₹ amount below!`);
  };

  const handleStartEditOffering = (o: ServiceOffering) => {
    setEditingOfferingId(o.offeringId);
    setOffCategory(o.category);
    setOffCategorySearch(o.category);
    setOffTitle(o.title);
    setOffDescription(o.description);
    setOffDuration(String(o.durationMins));
    setOffPrice(String(o.price));
    setOffMrp(String(o.mrp));
    setOffVisitingCharge(String(o.visitingCharge ?? 0));
    setOffServiceCharge(String(o.serviceCharge ?? 0));
    setOffEstimateMin(String(o.estimateMin ?? o.price));
    setOffEstimateMax(String(o.estimateMax ?? o.price));
    setOffPricingUnit(o.pricingUnit || 'Per Service');
    setOffEstimateNote(o.estimateNote || '');
    setOffCostItems(Array.isArray(o.costItems) && o.costItems.length > 0 ? o.costItems : []);
    setOffWarranty(String(o.warrantyDays ?? 0));
    setOffStock(String(o.stock ?? 10));
    setOfferingError(null);
    onNotify(`Editing "${o.title}" — modify tasks or prices on the left and click Save Updated.`);
  };

  // Python Quick-Apply Agent & Category Search state
  const [categoryFilter, setCategoryFilter] = useState('');
  const [pendingStarterPackage, setPendingStarterPackage] =
    useState<PythonServiceSuggestedPackage | null>(null);
  const [autoPublishStarter, setAutoPublishStarter] = useState(true);

  useEffect(() => {
    setOffCategorySearch(offCategory);
  }, [offCategory]);

  const supplierSuggestions = useMemo(
    () =>
      buildServiceSuggestionPools(
        providerOfferings,
        providerProfile ? [providerProfile] : [],
        offCategory
      ),
    [providerOfferings, providerProfile, offCategory]
  );

  // Mandatory Government Proof (KYC) & Delivery Boy Desk state
  const [supplierKyc, setSupplierKyc] = useState<VendorKycRecord | null>(null);
  const [loadingKyc, setLoadingKyc] = useState(true);
  const [kycProofType, setKycProofType] = useState<KycProofType>('Aadhaar Card');
  const [kycProofNumber, setKycProofNumber] = useState('');
  const [kycSecondaryType, setKycSecondaryType] = useState<KycProofType | ''>('Driving Licence');
  const [kycSecondaryNumber, setKycSecondaryNumber] = useState('');
  const [kycFile, setKycFile] = useState<File | null>(null);
  const [deliveryDispatches, setDeliveryDispatches] = useState<DeliveryDispatchRecord[]>([]);
  const [loadingDeliveries, setLoadingDeliveries] = useState(false);

  const isSupplierApproved = supplierKyc?.status === 'verified';
  const hasValidSupplierKyc = isSupplierApproved;

  const loadDeliveryDispatches = useCallback(async () => {
    if (!firebaseUser || !hasValidSupplierKyc) return;
    setLoadingDeliveries(true);
    try {
      const list = await fetchDeliveryDispatches('all');
      setDeliveryDispatches(list);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to load Delivery Boy queue.');
    } finally {
      setLoadingDeliveries(false);
    }
  }, [firebaseUser, hasValidSupplierKyc, onNotify]);

  useEffect(() => {
    if (!firebaseUser) {
      setSupplierKyc(null);
      setLoadingKyc(false);
      return;
    }
    setLoadingKyc(true);
    const unsub = subscribeVendorKycByRole(
      firebaseUser.uid,
      'service_supplier',
      (rec) => setSupplierKyc(rec),
      () => setLoadingKyc(false)
    );
    return unsub;
  }, [firebaseUser]);

  useEffect(() => {
    if (!hasValidSupplierKyc) return;
    void loadDeliveryDispatches();
    const unsubDelivery = subscribeRealtimeTopic(['delivery', 'orders', 'kyc', 'geo'], () => {
      void loadDeliveryDispatches();
    });
    return () => unsubDelivery();
  }, [hasValidSupplierKyc, loadDeliveryDispatches]);

  // Auto-sync Service Supplier coordinates & online state to the Geo-Dispatch expanding-radius registry
  useEffect(() => {
    if (!firebaseUser || !providerProfile || !isSupplierApproved) return;
    void upsertVendorLocation({
      vendorType: 'service_provider',
      businessName: providerProfile.businessName,
      ownerName: providerProfile.ownerName,
      categories: providerProfile.categories,
      city: providerProfile.city,
      areaName: providerProfile.areaName,
      postalCode: providerProfile.postalCode,
      lat: providerProfile.lat,
      lng: providerProfile.lng,
      hasCoords: providerProfile.hasCoords,
      baseRadiusKm: providerProfile.radiusKm,
      isOnline: providerProfile.isOnline,
    }).catch(() => {});
  }, [firebaseUser, providerProfile, isSupplierApproved]);

  useEffect(() => {
    if (providerProfile) {
      setBusinessName(providerProfile.businessName);
      setOwnerName(providerProfile.ownerName);
      setSelectedCategories(providerProfile.categories);
      setCity(providerProfile.city);
      setAreaName(providerProfile.areaName);
      setPostalCode(providerProfile.postalCode);
      setCoords({
        lat: providerProfile.lat,
        lng: providerProfile.lng,
        hasCoords: providerProfile.hasCoords,
      });
      setRadiusKm(providerProfile.radiusKm);
      setExperienceYears(providerProfile.experienceYears);
      if (providerProfile.categories[0]) {
        setOffCategory(providerProfile.categories[0]);
      }
    } else if (userProfile || firebaseUser) {
      setOwnerName(userProfile?.displayName || firebaseUser?.displayName || '');
      if (userProfile?.city) setCity(userProfile.city);
      if (userProfile?.postalCode) setPostalCode(userProfile.postalCode);
    }
  }, [providerProfile, userProfile, firebaseUser]);

  // Mark unseen incoming alerts as seen when viewing the Alerts tab
  useEffect(() => {
    if (activeTab !== 'alerts' || !providerProfile) return;
    const unseen = incomingAlerts.filter((a) => a.status === 'new');
    if (unseen.length === 0) return;
    const timer = window.setTimeout(() => {
      for (const a of unseen.slice(0, 10)) {
        void markServiceAlertSeen(a.alertId).catch(() => {});
      }
    }, 1500);
    return () => window.clearTimeout(timer);
  }, [activeTab, incomingAlerts, providerProfile]);

  const toggleCategory = (cat: ServiceCategory) => {
    setSelectedCategories((prev) => {
      if (prev.includes(cat)) {
        return prev.filter((c) => c !== cat);
      }
      if (prev.length >= 10) {
        onNotify('You can select up to 10 service categories per partner profile.');
        return prev;
      }
      return [...prev, cat];
    });
  };

  const filteredCategoryTiles = useMemo(() => {
    const q = categoryFilter.trim().toLowerCase();
    if (!q) return SERVICE_CATEGORY_TILES;
    return SERVICE_CATEGORY_TILES.filter(
      (t) =>
        t.id.toLowerCase().includes(q) ||
        t.shortTitle.toLowerCase().includes(q) ||
        t.subtitle.toLowerCase().includes(q)
    );
  }, [categoryFilter]);

  const handleApplyPythonOnboarding = (res: PythonServiceApplyResponse) => {
    const { draft } = res;
    if (draft.businessName) setBusinessName(draft.businessName);
    if (draft.ownerName && draft.ownerName !== 'Service Partner') {
      setOwnerName(draft.ownerName);
    }
    if (Array.isArray(draft.categories) && draft.categories.length > 0) {
      const validMatched = draft.categories.filter((c): c is ServiceCategory =>
        (VALID_SERVICE_CATEGORIES as readonly string[]).includes(c)
      );
      if (validMatched.length > 0) {
        setSelectedCategories(validMatched.slice(0, 10));
        setOffCategory(validMatched[0]);
      }
    }
    if (draft.city) setCity(draft.city);
    if (draft.areaName) setAreaName(draft.areaName);
    if (draft.postalCode) setPostalCode(draft.postalCode);
    if (Number.isFinite(draft.radiusKm)) setRadiusKm(draft.radiusKm);
    if (Number.isFinite(draft.experienceYears)) setExperienceYears(draft.experienceYears);
    if (res.coords && res.coords.hasCoords) {
      setCoords({
        lat: res.coords.lat,
        lng: res.coords.lng,
        hasCoords: true,
      });
    }
    if (draft.recommendDrivingLicence) {
      setKycSecondaryType('Driving Licence');
    }
    if (draft.suggestedPackage) {
      setPendingStarterPackage(draft.suggestedPackage);
      setOffCategory(draft.suggestedPackage.category);
      setOffTitle(draft.suggestedPackage.title);
      setOffDescription(draft.suggestedPackage.description);
      setOffPrice(String(draft.suggestedPackage.price));
      setOffMrp(String(draft.suggestedPackage.mrp));
      setOffDuration(String(draft.suggestedPackage.durationMins));
      setOffWarranty(String(draft.suggestedPackage.warrantyDays));
      setOffStock(String(draft.suggestedPackage.stock));
    }
    onNotify('DORA filled your application! Just attach your Government ID and submit.');
  };

  const handleApplyPythonPackageDraft = (res: PythonServiceApplyResponse) => {
    const pkg = res.draft?.suggestedPackage;
    if (!pkg) return;
    if ((VALID_SERVICE_CATEGORIES as readonly string[]).includes(pkg.category)) {
      setOffCategory(pkg.category);
    }
    setOffTitle(pkg.title);
    setOffDescription(pkg.description);
    setOffPrice(String(pkg.price));
    setOffMrp(String(pkg.mrp));
    setOffDuration(String(pkg.durationMins));
    setOffWarranty(String(pkg.warrantyDays));
    setOffStock(String(pkg.stock));
    onNotify(`DORA filled "${pkg.title}" at ${formatINR(pkg.price)} — review and publish!`);
  };

  const handleDetectGps = async () => {
    setLocatingGps(true);
    try {
      const loc = await detectBrowserGps({
        city,
        postalCode,
        areaName,
      });
      setCoords({
        lat: loc.lat,
        lng: loc.lng,
        hasCoords: true,
      });
      if (loc.city) setCity(loc.city);
      if (loc.postalCode) setPostalCode(loc.postalCode);
      if (loc.areaName) setAreaName(loc.areaName);
      onNotify(loc.message);
    } catch (err) {
      onNotify(
        err instanceof Error
          ? err.message
          : 'Allow Location permission in browser settings or enter City & PIN.'
      );
    } finally {
      setLocatingGps(false);
    }
  };

  const clearStaleCoords = () => {
    if (coords.hasCoords) {
      setCoords({ lat: 0, lng: 0, hasCoords: false });
    }
  };

  const handlePinEnteredLocation = async () => {
    const cleanCity = city.trim();
    const cleanArea = areaName.trim();
    const cleanPin = postalCode.trim();
    if (!cleanCity && !cleanArea && !cleanPin) {
      onNotify('Enter your service City, Area, or PIN code first (e.g. Rajahmundry, 533101).');
      return;
    }
    setLocatingGps(true);
    try {
      const geo = await geocodeLocationInput({
        city: cleanCity,
        areaName: cleanArea,
        postalCode: cleanPin,
      });
      if (geo && (Math.abs(geo.lat) > 0.001 || Math.abs(geo.lng) > 0.001)) {
        setCoords({ lat: geo.lat, lng: geo.lng, hasCoords: true });
        if (!cleanCity && geo.city) setCity(geo.city);
        if (!cleanArea && geo.areaName) setAreaName(geo.areaName);
        if (!cleanPin && geo.postalCode) setPostalCode(geo.postalCode);
        onNotify(
          `Service location pinned to ${[cleanArea || geo.areaName, cleanCity || geo.city, cleanPin || geo.postalCode]
            .filter(Boolean)
            .join(', ')} (${geo.lat.toFixed(4)}, ${geo.lng.toFixed(4)}).`
        );
      } else {
        onNotify(
          `Location set to ${[cleanArea, cleanCity, cleanPin].filter(Boolean).join(', ')} — coordinates will be resolved automatically on save.`
        );
      }
    } catch {
      onNotify(
        `Location set to ${[cleanArea, cleanCity, cleanPin].filter(Boolean).join(', ')}.`
      );
    } finally {
      setLocatingGps(false);
    }
  };

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) return;
    setProfileError(null);

    if (businessName.trim().length < 2 || ownerName.trim().length < 2) {
      setProfileError('Enter both Business Name and Owner / Specialist Name.');
      return;
    }
    if (selectedCategories.length === 0) {
      setProfileError('Select at least one service category you cover.');
      return;
    }
    if (city.trim().length < 2 || areaName.trim().length < 2 || postalCode.trim().length < 4) {
      setProfileError('Enter your City, Area / Locality, and PIN Code.');
      return;
    }
    if (!providerProfile && !hasValidSupplierKyc) {
      if (kycProofNumber.replace(/[^a-zA-Z0-9]/g, '').length < 6) {
        setProfileError(
          'Government Proof is required for Service Suppliers & Delivery Boys. Enter a valid Aadhaar, PAN, or Driving Licence number.'
        );
        return;
      }
      if (!kycFile) {
        setProfileError(
          'Please attach a clear photo or PDF of your Government ID Proof before going online.'
        );
        return;
      }
    }

    setSavingProfile(true);
    try {
      if (!hasValidSupplierKyc && kycFile && kycProofNumber.trim().length >= 6) {
        const base64Data = await readFileAsBase64(kycFile);
        const savedKyc = await submitVendorKyc({
          vendorRole: 'service_supplier',
          businessName: businessName.trim(),
          legalName: ownerName.trim(),
          proofType: kycProofType,
          proofNumber: kycProofNumber.trim(),
          secondaryProofType: kycSecondaryType,
          secondaryProofNumber: kycSecondaryNumber.trim(),
          fileName: kycFile.name,
          mimeType: kycFile.type,
          base64Data,
        });
        setSupplierKyc(savedKyc);
      }

      let finalLat = coords.lat;
      let finalLng = coords.lng;
      let finalHasCoords = coords.hasCoords && (Math.abs(coords.lat) > 0.001 || Math.abs(coords.lng) > 0.001);

      if (!finalHasCoords) {
        try {
          const geo = await geocodeLocationInput({
            city: city.trim(),
            postalCode: postalCode.trim(),
            areaName: areaName.trim(),
          });
          if (geo && (Math.abs(geo.lat) > 0.001 || Math.abs(geo.lng) > 0.001)) {
            finalLat = geo.lat;
            finalLng = geo.lng;
            finalHasCoords = true;
            setCoords({ lat: finalLat, lng: finalLng, hasCoords: true });
          }
        } catch {
          // Non-blocking fallback
        }
      }

      const effectiveOnline = Boolean(isSupplierApproved && providerProfile?.isOnline);

      await saveServiceProviderProfile(firebaseUser.uid, providerProfile, {
        businessName,
        ownerName,
        categories: selectedCategories,
        city,
        areaName,
        postalCode,
        lat: finalLat,
        lng: finalLng,
        hasCoords: finalHasCoords,
        radiusKm,
        experienceYears,
        isOnline: effectiveOnline,
      });

      void upsertVendorLocation({
        vendorType: 'service_provider',
        businessName,
        ownerName,
        categories: selectedCategories,
        city,
        areaName,
        postalCode,
        lat: finalLat,
        lng: finalLng,
        hasCoords: finalHasCoords,
        baseRadiusKm: radiusKm,
        isOnline: effectiveOnline,
      }).catch(() => {});

      let publishedStarterTitle = '';
      if (isSupplierApproved && !providerProfile && autoPublishStarter && pendingStarterPackage) {
        try {
          const nowTs = Timestamp.now();
          const syntheticProfile: ServiceProviderProfile = {
            providerId: firebaseUser.uid,
            businessName: businessName.trim(),
            ownerName: ownerName.trim(),
            categories: selectedCategories,
            city: city.trim(),
            cityKey: city.trim().toLowerCase(),
            areaName: areaName.trim(),
            postalCode: postalCode.trim(),
            pinPrefix: postalCode.replace(/\D/g, '').slice(0, 3) || '000',
            lat: finalLat,
            lng: finalLng,
            hasCoords: finalHasCoords,
            radiusKm,
            experienceYears,
            isOnline: effectiveOnline,
            completedJobs: 0,
            createdAt: nowTs,
            updatedAt: nowTs,
          };
          await createServiceOffering(syntheticProfile, pendingStarterPackage);
          publishedStarterTitle = pendingStarterPackage.title;
          setPendingStarterPackage(null);
        } catch {
          // Non-blocking: partner profile is still saved cleanly
        }
      }

      onNotify(
        providerProfile && isSupplierApproved
          ? 'Service coverage profile & live map coordinates updated.'
          : publishedStarterTitle
            ? `Partner profile activated & starter service "${publishedStarterTitle}" published live!`
            : 'Details & Government Proof sent to Admin for approval. Access is waiting until Admin approves.'
      );
      setActiveTab('alerts');
    } catch (err) {
      setProfileError(formatAuthError(err));
    } finally {
      setSavingProfile(false);
    }
  };

  const handleToggleOnline = async () => {
    if (!firebaseUser || !providerProfile) return;
    setTogglingOnline(true);
    try {
      const nextOnline = !providerProfile.isOnline;
      await toggleServiceProviderOnline(firebaseUser.uid, nextOnline);
      void upsertVendorLocation({
        vendorType: 'service_provider',
        businessName: providerProfile.businessName,
        ownerName: providerProfile.ownerName,
        categories: providerProfile.categories,
        city: providerProfile.city,
        areaName: providerProfile.areaName,
        postalCode: providerProfile.postalCode,
        lat: providerProfile.lat,
        lng: providerProfile.lng,
        hasCoords: providerProfile.hasCoords,
        baseRadiusKm: providerProfile.radiusKm,
        isOnline: nextOnline,
      }).catch(() => {});
      onNotify(
        nextOnline
          ? 'You are Online — receiving live nearby service alerts.'
          : 'You are Offline — nearby job alerts paused.'
      );
    } catch (err) {
      onNotify(formatAuthError(err));
    } finally {
      setTogglingOnline(false);
    }
  };

  const handleEnableBrowserNotifs = async () => {
    const res = await requestBrowserNotificationAccess();
    setNotifPerm(res);
    if (res === 'granted') {
      onNotify('Desktop notifications enabled for incoming nearby service requests.');
    } else if (res === 'unsupported') {
      onNotify('This browser does not support desktop notifications; in-app alerts & chime stay active.');
    } else {
      onNotify('Browser notifications blocked. In-app live alert radar & chime remain active.');
    }
  };

  const handleAcceptAlert = async (alert: ServiceAlert) => {
    if (!providerProfile) return;
    setBusyAlertId(alert.alertId);
    try {
      const res = await acceptServiceBookingAtomic(alert, providerProfile);
      onNotify(res.reason);
      if (res.accepted) {
        setActiveTab('jobs');
      }
    } catch (err) {
      onNotify(formatAuthError(err));
    } finally {
      setBusyAlertId(null);
    }
  };

  const handleDeclineAlert = async (alert: ServiceAlert) => {
    setBusyAlertId(alert.alertId);
    try {
      await declineServiceAlert(alert.alertId);
      onNotify('Alert declined.');
    } catch (err) {
      onNotify(formatAuthError(err));
    } finally {
      setBusyAlertId(null);
    }
  };

  const handleAdvanceJob = async (booking: ServiceBooking, nextStatus: 'en_route' | 'in_progress' | 'completed') => {
    if (nextStatus === 'completed') {
      const entered = (otpInputs[booking.bookingId] || '').trim();
      if (entered !== booking.completionOtp) {
        onNotify('Enter the exact 4-digit Completion OTP shared by the customer to finish this job.');
        return;
      }
    }
    setBusyBookingId(booking.bookingId);
    try {
      await advanceServiceBookingStatus(booking, nextStatus, providerProfile);
      onNotify(
        nextStatus === 'en_route'
          ? 'Customer notified that you are on the way.'
          : nextStatus === 'in_progress'
            ? 'Service started! Ask customer for the 4-digit OTP upon completion.'
            : `Job ${booking.bookingNumber} completed! Payout credited to your ledger.`
      );
    } catch (err) {
      onNotify(formatAuthError(err));
    } finally {
      setBusyBookingId(null);
    }
  };

  const handleCreateOffering = async (e: FormEvent) => {
    e.preventDefault();
    if (!providerProfile) return;
    setOfferingError(null);

    if (offTitle.trim().length < 3 || offDescription.trim().length < 10) {
      setOfferingError('Provide a clear service title (3+ chars) and description (10+ chars).');
      return;
    }
    const validCostItems = offCostItems.filter((c) => c.label.trim() && c.amount >= 0);
    const minFromTasks =
      validCostItems.length > 0 ? Math.min(...validCostItems.map((c) => c.amount)) : 0;
    const parsedPrice =
      offPrice.trim() !== ''
        ? Number(offPrice)
        : validCostItems.length > 0
          ? minFromTasks
          : Number(offVisitingCharge || 0);
    const parsedMrp = Number(offMrp);
    const parsedDuration = Number(offDuration);
    const parsedStock = Math.floor(Number(offStock));
    if (!Number.isFinite(parsedPrice) || parsedPrice < 0 || (parsedPrice === 0 && validCostItems.length === 0)) {
      setOfferingError('Enter a valid starting price or add at least one service rate-card task.');
      return;
    }
    if (!Number.isFinite(parsedDuration) || parsedDuration < 15 || parsedDuration > 480) {
      setOfferingError('Enter a valid duration between 15 and 480 minutes.');
      return;
    }
    if (!Number.isFinite(parsedStock) || parsedStock < 1 || parsedStock > 100000) {
      setOfferingError('Enter available stock / slots (at least 1).');
      return;
    }

    setSavingOffering(true);
    try {
      const submittedTitle = offTitle.trim();
      const parsedVisit = Math.max(0, Number(offVisitingCharge) || 0);
      const parsedSrvCharge =
        offServiceCharge.trim() !== ''
          ? Math.max(0, Number(offServiceCharge) || 0)
          : Math.max(0, parsedPrice - parsedVisit);
      const sumCostTasks = validCostItems.reduce((s, c) => s + (Number(c.amount) || 0), 0);
      const parsedEstMin =
        offEstimateMin.trim() !== '' ? Math.max(parsedPrice, Number(offEstimateMin) || parsedPrice) : parsedPrice;
      const parsedEstMax =
        offEstimateMax.trim() !== ''
          ? Math.max(parsedEstMin, Number(offEstimateMax) || parsedEstMin)
          : Math.max(parsedEstMin, sumCostTasks);

      const payload = {
        category: offCategory,
        title: submittedTitle,
        description: offDescription,
        durationMins: parsedDuration,
        price: parsedPrice,
        mrp: Number.isFinite(parsedMrp) && parsedMrp >= parsedPrice ? parsedMrp : Math.max(parsedPrice, parsedEstMax),
        visitingCharge: parsedVisit,
        serviceCharge: parsedSrvCharge,
        estimateMin: parsedEstMin,
        estimateMax: parsedEstMax,
        pricingUnit: offPricingUnit.trim() || 'Per Service',
        estimateNote: offEstimateNote.trim(),
        costItems: validCostItems,
        warrantyDays: Math.max(0, Number(offWarranty) || 0),
        stock: parsedStock,
      };

      if (editingOfferingId) {
        await updateServiceOffering(editingOfferingId, payload);
        setEditingOfferingId(null);
        onNotify(`Updated "${submittedTitle}" and its per-service rate card (${validCostItems.length} tasks).`);
      } else {
        const result = await createServiceOffering(providerProfile, payload);
        if (result.restocked) {
          onNotify(
            `Restocked existing "${submittedTitle}" — available stock increased to ${result.newStock}.`
          );
        } else {
          onNotify(
            `Published "${submittedTitle}" with ${validCostItems.length} per-service rate card task${validCostItems.length === 1 ? '' : 's'}!`
          );
        }
      }
      setOffTitle('');
      setOffDescription('');
      setOffPrice('');
      setOffMrp('');
      setOffVisitingCharge('50');
      setOffServiceCharge('');
      setOffEstimateMin('');
      setOffEstimateMax('');
      setOffEstimateNote('');
      setOffCostItems([
        { label: 'Checking / Inspection', amount: 50 },
        { label: 'Fixing Fan', amount: 0 },
        { label: 'Fixing Light', amount: 100 },
      ]);
      setOffDuration('');
      setOffStock('');
    } catch (err) {
      setOfferingError(formatAuthError(err));
    } finally {
      setSavingOffering(false);
    }
  };

  const handleApplyAgentDraft = (draft: ServiceAgentDraft) => {
    if (draft.category) setOffCategory(draft.category);
    if (draft.title) setOffTitle(draft.title);
    if (draft.description) setOffDescription(draft.description);
    if (draft.durationMins !== undefined) setOffDuration(String(draft.durationMins));
    if (draft.price !== undefined) setOffPrice(String(draft.price));
    if (draft.mrp !== undefined) {
      setOffMrp(String(draft.mrp));
    } else if (draft.price !== undefined) {
      setOffMrp(String(draft.price));
    }
    if (draft.warrantyDays !== undefined) setOffWarranty(String(draft.warrantyDays));
    if (draft.stock !== undefined) setOffStock(String(draft.stock));
    setOfferingError(null);
    setActiveTab('menu');
    onNotify('Agent categorized and filled your service form — review and publish!');
  };

  const handlePublishAgentService = async (draft: ServiceAgentDraft) => {
    if (!providerProfile) {
      throw new Error('Please set up your service supplier profile first.');
    }
    const title = (draft.title || '').trim();
    const category = draft.category || offCategory;
    const description = (draft.description || '').trim();
    const price = Number(draft.price);
    const mrpCandidate = Number(draft.mrp);
    const durationMins = Number(draft.durationMins);
    const stock = Math.floor(Number(draft.stock));
    const warrantyDays = Math.max(0, Math.floor(Number(draft.warrantyDays) || 0));

    if (!title || title.length < 2) {
      throw new Error('Service title is required before publishing.');
    }
    if (!Number.isFinite(price) || price <= 0) {
      throw new Error('Enter a valid service price.');
    }
    if (!Number.isFinite(durationMins) || durationMins < 15 || durationMins > 480) {
      throw new Error('Service duration must be between 15 and 480 minutes.');
    }
    if (!Number.isFinite(stock) || stock < 1 || stock > 100000) {
      throw new Error('Available stock / slots must be at least 1.');
    }

    const result = await createServiceOffering(providerProfile, {
      category,
      title,
      description,
      durationMins,
      price,
      mrp: Number.isFinite(mrpCandidate) && mrpCandidate >= price ? mrpCandidate : price,
      warrantyDays,
      stock,
    });
    setActiveTab('menu');
    if (result.restocked) {
      onNotify(
        `Restocked existing "${title}" — available stock increased to ${result.newStock}.`
      );
    } else {
      onNotify(`Published "${title}" live with ${result.newStock} in stock!`);
    }
  };

  const openAlerts = useMemo(
    () => incomingAlerts.filter((a) => a.status === 'new' || a.status === 'seen'),
    [incomingAlerts]
  );
  const pastAlerts = useMemo(
    () => incomingAlerts.filter((a) => a.status !== 'new' && a.status !== 'seen'),
    [incomingAlerts]
  );
  const activeJobs = useMemo(
    () => assignedBookings.filter((b) => b.status !== 'completed' && b.status !== 'cancelled'),
    [assignedBookings]
  );
  const netEarnings = useMemo(
    () =>
      assignedBookings
        .filter((b) => b.status === 'completed')
        .reduce((sum, b) => sum + b.providerNetAmount, 0),
    [assignedBookings]
  );

  // Guest state
  if (!firebaseUser) {
    return (
      <main className="max-w-[960px] mx-auto px-4 sm:px-6 py-16 text-center">
        <div className="bg-white border border-[#E7E3DC] p-8 sm:p-12">
          <Radio className="w-9 h-9 text-[#9E1B32] mx-auto mb-3" />
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#9E1B32]">
            D-Zone Service Partner Network
          </p>
          <h1 className="font-editorial text-[clamp(1.5rem,3.2vw+0.6rem,2.4rem)] font-semibold text-[#171514] mt-2">
            Receive live job alerts from surrounding customers
          </h1>
          <p className="text-sm text-[#57524C] mt-3 max-w-lg mx-auto leading-relaxed">
            Register as a Mobile/Laptop Technician, Delivery Boy, Kooli/Coolie Helper, Bike/Car
            Mechanic, Driver, Electrician, Plumber, Salon Pro &amp; 22+ local services using our
            1-line DORA Agentic Quick-Apply Helper.
          </p>
          <button
            type="button"
            onClick={onOpenAuth}
            className="mt-6 gloss-btn px-6 min-h-[46px] bg-[#9E1B32] hover:bg-[#7D1427] text-white text-sm font-medium cursor-pointer"
          >
            Sign In with Google to Register
          </button>
        </div>
      </main>
    );
  }

  if (loadingProvider && !providerProfile) {
    return (
      <main className="max-w-[960px] mx-auto px-4 sm:px-6 py-16 text-center">
        <div className="bg-white border border-[#E7E3DC] p-8 sm:p-10 space-y-3">
          <div className="w-8 h-8 border-2 border-[#9E1B32] border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#9E1B32]">
            Restoring Service Supplier Hub
          </p>
          <h2 className="font-editorial text-2xl font-semibold text-[#171514]">
            Loading your Service Profile &amp; verification status...
          </h2>
          <p className="text-xs text-[#6A625A]">
            Please wait a moment while we resume where you left off.
          </p>
        </div>
      </main>
    );
  }

  // First-time Service Supplier Onboarding (Clean 3-Step Guided Wizard)
  if (!providerProfile) {
    const goToStep2 = () => {
      setProfileError(null);
      if (businessName.trim().length < 2 || ownerName.trim().length < 2) {
        setProfileError('Enter both Business Name and Owner / Specialist Name first.');
        return;
      }
      if (selectedCategories.length === 0) {
        setProfileError('Select at least one service category you cover.');
        return;
      }
      setOnboardingStep(2);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    };

    const goToStep3 = () => {
      setProfileError(null);
      if (city.trim().length < 2 || areaName.trim().length < 2 || postalCode.trim().length < 4) {
        setProfileError('Enter your City, Area / Locality, and PIN Code before continuing.');
        return;
      }
      setOnboardingStep(3);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    };

    return (
      <main className="max-w-4xl mx-auto px-4 sm:px-6 py-8 sm:py-10">
        <div className="mb-6 pb-5 border-b border-[#E7E3DC]">
          <p className="text-xs font-medium uppercase tracking-[0.16em] text-[#9E1B32]">
            Service Supplier Onboarding
          </p>
          <h1 className="font-serif text-2xl sm:text-3xl font-medium text-[#171514] mt-1">
            {onboardingStep === 1 && 'Step 1: Choose your services (or ask DORA)'}
            {onboardingStep === 2 && 'Step 2: Set your service area & GPS'}
            {onboardingStep === 3 && 'Step 3: Upload Government ID & Go Online'}
          </h1>

          <ol className="mt-5 grid grid-cols-3 gap-2 sm:gap-3">
            {[
              { step: 1 as const, label: 'Services & Name' },
              { step: 2 as const, label: 'Location & GPS' },
              { step: 3 as const, label: 'Gov ID & Launch' },
            ].map((item) => {
              const active = onboardingStep === item.step;
              const done = onboardingStep > item.step;
              return (
                <li key={item.step}>
                  <button
                    type="button"
                    disabled={item.step > onboardingStep}
                    onClick={() => item.step < onboardingStep && setOnboardingStep(item.step)}
                    className={`w-full text-left px-3 py-2.5 rounded-lg border transition-colors ${
                      active
                        ? 'bg-[#171514] text-white border-[#171514]'
                        : done
                          ? 'bg-white text-[#171514] border-[#DCD6CC] hover:border-[#171514]'
                          : 'bg-[#FAF9F7] text-[#8B8379] border-[#EBE6DD] cursor-default'
                    }`}
                  >
                    <span className="text-[11px] font-mono uppercase tracking-wider block opacity-75">
                      Step {item.step}
                    </span>
                    <span className="text-xs sm:text-sm font-medium block truncate mt-0.5">
                      {item.label}
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
        </div>

        <form
          onSubmit={(e) => void handleSaveProfile(e)}
          className="space-y-6"
        >
          {/* STEP 1: PYTHON QUICK-APPLY + BUSINESS NAME + CATEGORIES */}
          {onboardingStep === 1 && (
            <>
              <PythonServiceApplyCard
                mode="onboarding"
                userName={ownerName || userProfile?.displayName || firebaseUser?.displayName || ''}
                currentCity={city}
                currentArea={areaName}
                currentPostalCode={postalCode}
                onApplied={handleApplyPythonOnboarding}
                autoPublishStarter={autoPublishStarter}
                onToggleAutoPublishStarter={setAutoPublishStarter}
              />

              <div className="bg-white rounded-xl border border-[#E7E3DC] p-5 sm:p-7 space-y-5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-[#4A453F] mb-1.5">
                      Business / Service Studio Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={businessName}
                      onChange={(e) => setBusinessName(e.target.value)}
                      placeholder="e.g. Ravi Mobile & Laptop Repair"
                      className="w-full h-11 px-3 rounded-lg border border-[#DCD6CC] text-sm focus:outline-none focus:border-[#171514]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#4A453F] mb-1.5">
                      Owner / Lead Specialist Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={ownerName}
                      onChange={(e) => setOwnerName(e.target.value)}
                      placeholder="Enter your full name"
                      className="w-full h-11 px-3 rounded-lg border border-[#DCD6CC] text-sm focus:outline-none focus:border-[#171514]"
                    />
                  </div>
                </div>

                <div>
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-2.5">
                    <label className="block text-xs font-medium text-[#4A453F]">
                      Service Categories You Cover (1 to 10 · {selectedCategories.length} selected)
                    </label>
                    <AutocompleteInput
                      wrapperClassName="w-full sm:w-64"
                      value={categoryFilter}
                      onChange={(val) => setCategoryFilter(val)}
                      onSelectOption={(opt) => {
                        const matched = VALID_SERVICE_CATEGORIES.find((c) => c === opt.value);
                        if (matched && !selectedCategories.includes(matched)) {
                          toggleCategory(matched);
                        }
                        setCategoryFilter('');
                      }}
                      suggestions={supplierSuggestions.categories}
                      maxVisible={12}
                      leftIcon={<Search className="w-3.5 h-3.5 text-[#7A7168]" />}
                      placeholder="Type service: Mobile, Kooli, Bike..."
                      className="w-full h-9 pl-8 pr-2.5 rounded-lg border border-[#DCD6CC] text-xs bg-[#FAF9F7] focus:outline-none focus:border-[#171514]"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-[320px] overflow-y-auto pr-1">
                    {filteredCategoryTiles.map((tile) => {
                      const active = selectedCategories.includes(tile.id);
                      return (
                        <button
                          key={tile.id}
                          type="button"
                          onClick={() => toggleCategory(tile.id)}
                          className={`min-h-[54px] p-2 rounded-lg text-left border flex items-center justify-between gap-2.5 transition-colors cursor-pointer ${
                            active
                              ? 'bg-[#171514] text-white border-[#171514]'
                              : 'bg-[#FAF9F7] text-[#171514] border-[#E7E3DC] hover:border-[#171514]'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0 flex-1">
                            <div className="w-10 h-10 rounded-md overflow-hidden shrink-0 border border-black/10 bg-white">
                              <SmartImage
                                src={tile.thumbnailUrl}
                                fallbackSrc={tile.thumbnailFallbackUrl}
                                alt={tile.shortTitle}
                                fallbackLabel={tile.shortTitle}
                                className="w-full h-full object-cover"
                              />
                            </div>
                            <div className="min-w-0">
                              <span className="text-xs font-semibold block truncate">{tile.id}</span>
                              <span
                                className={`text-[11px] block truncate ${
                                  active ? 'text-white/75' : 'text-[#6A625A]'
                                }`}
                              >
                                {tile.subtitle}
                              </span>
                            </div>
                          </div>
                          {active && <Check className="w-4 h-4 shrink-0 text-emerald-400" />}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {profileError && (
                  <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-3">
                    {profileError}
                  </p>
                )}

                <div className="pt-3 border-t border-[#EFEAE1] flex justify-end">
                  <button
                    type="button"
                    onClick={goToStep2}
                    className="h-11 px-6 rounded-lg bg-[#171514] hover:bg-[#9E1B32] text-white text-sm font-medium inline-flex items-center gap-2 transition-colors"
                  >
                    <span>Next: Location &amp; GPS</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </>
          )}

          {/* STEP 2: COVERAGE AREA (ANY CITY / AREA / PIN OR OPTIONAL GPS) */}
          {onboardingStep === 2 && (
            <div className="bg-white rounded-xl border border-[#E7E3DC] p-5 sm:p-7 space-y-5">
              <div className="p-4 rounded-lg bg-[#FAF9F7] border border-[#E7E3DC] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-medium text-[#171514]">
                    Register your service in any city (GPS is optional)
                  </p>
                  <p className="text-xs text-[#6E675F] mt-0.5">
                    {coords.hasCoords
                      ? `Location pinned (${coords.lat.toFixed(4)}, ${coords.lng.toFixed(4)}) — edit City/Area/PIN below anytime to register in another city.`
                      : 'You can enter any City, Area & PIN (e.g. register in Rajahmundry even while you are in Kakinada), or tap Use Current GPS.'}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => void handlePinEnteredLocation()}
                    disabled={locatingGps || (!city.trim() && !areaName.trim() && !postalCode.trim())}
                    className="h-10 px-3.5 rounded-lg bg-white border border-[#171514] hover:bg-[#171514] hover:text-white text-[#171514] text-xs font-medium inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
                  >
                    <MapPin className="w-3.5 h-3.5" />
                    <span>Pin Entered City</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleDetectGps}
                    disabled={locatingGps}
                    className="h-10 px-3.5 rounded-lg bg-[#171514] hover:bg-[#9E1B32] text-white text-xs font-medium inline-flex items-center justify-center gap-1.5"
                  >
                    <LocateFixed className="w-4 h-4" />
                    <span>{locatingGps ? 'Locating...' : 'Use Current GPS'}</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#4A453F] mb-1.5">City *</label>
                  <AutocompleteInput
                    required
                    value={city}
                    onChange={(val) => {
                      setCity(val);
                      clearStaleCoords();
                    }}
                    suggestions={supplierSuggestions.cities}
                    placeholder="e.g. Rajahmundry, Kakinada"
                    className="w-full h-11 px-3 rounded-lg border border-[#DCD6CC] text-sm focus:outline-none focus:border-[#171514]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#4A453F] mb-1.5">
                    Locality / Area *
                  </label>
                  <AutocompleteInput
                    required
                    value={areaName}
                    onChange={(val) => {
                      setAreaName(val);
                      clearStaleCoords();
                    }}
                    suggestions={supplierSuggestions.areas}
                    placeholder="Enter area or locality"
                    className="w-full h-11 px-3 rounded-lg border border-[#DCD6CC] text-sm focus:outline-none focus:border-[#171514]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#4A453F] mb-1.5">
                    PIN Code *
                  </label>
                  <AutocompleteInput
                    required
                    value={postalCode}
                    onChange={(val) => {
                      setPostalCode(val);
                      clearStaleCoords();
                    }}
                    suggestions={supplierSuggestions.postalCodes}
                    placeholder="e.g. 533101"
                    className="w-full h-11 px-3 rounded-lg border border-[#DCD6CC] text-sm font-mono tabular-nums focus:outline-none focus:border-[#171514]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#4A453F] mb-1.5">
                    Alert Radius (km)
                  </label>
                  <select
                    value={radiusKm}
                    onChange={(e) => setRadiusKm(Number(e.target.value))}
                    className="w-full h-11 px-3 rounded-lg border border-[#DCD6CC] bg-white text-sm font-mono tabular-nums"
                  >
                    {[5, 10, 15, 25, 40].map((km) => (
                      <option key={km} value={km}>
                        Within {km} km
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#4A453F] mb-1.5">
                    Experience (Years)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={60}
                    value={experienceYears}
                    onChange={(e) => setExperienceYears(Number(e.target.value))}
                    className="w-full h-11 px-3 rounded-lg border border-[#DCD6CC] text-sm font-mono tabular-nums"
                  />
                </div>
              </div>

              {profileError && (
                <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-3">
                  {profileError}
                </p>
              )}

              <div className="pt-3 border-t border-[#EFEAE1] flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => setOnboardingStep(1)}
                  className="h-11 px-4 rounded-lg border border-[#DCD6CC] text-sm font-medium text-[#4A453F] inline-flex items-center gap-1.5"
                >
                  <ArrowLeft className="w-4 h-4" />
                  Back
                </button>
                <button
                  type="button"
                  onClick={goToStep3}
                  className="h-11 px-6 rounded-lg bg-[#171514] hover:bg-[#9E1B32] text-white text-sm font-medium inline-flex items-center gap-2 transition-colors"
                >
                  <span>Next: Government ID</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* STEP 3: GOVERNMENT PROOF (KYC) & SUBMIT */}
          {onboardingStep === 3 && (
            <div className="bg-white rounded-xl border border-[#E7E3DC] p-5 sm:p-7 space-y-5">
              <div className="p-3.5 rounded-lg bg-[#FAF9F7] border border-[#E7E3DC] text-xs text-[#4A453F]">
                <strong>{businessName}</strong> · {selectedCategories.slice(0, 3).join(', ')}
                {selectedCategories.length > 3 ? ` +${selectedCategories.length - 3} more` : ''} ·{' '}
                {areaName}, {city} ({postalCode})
              </div>

              <div className="space-y-3">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-[#9E1B32]" />
                  <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-[#9E1B32]">
                    Government Proof (Service Supplier &amp; Delivery Boy KYC)
                  </h3>
                </div>
                {hasValidSupplierKyc && supplierKyc ? (
                  <p className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg p-3">
                    Government Proof already submitted:{' '}
                    <strong>
                      {supplierKyc.proofType} ({supplierKyc.proofNumberMasked})
                    </strong>
                    .
                  </p>
                ) : (
                  <div className="bg-[#FAF9F7] border border-[#E7E3DC] rounded-lg p-4 space-y-3.5">
                    <p className="text-xs text-[#57524C]">
                      Upload a valid Government ID (Aadhaar, PAN, or Driving Licence) to activate
                      nearby Service Alerts and the Delivery Boy desk.
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-medium text-[#4A453F] mb-1">
                          Primary Government ID *
                        </label>
                        <select
                          value={kycProofType}
                          onChange={(e) => setKycProofType(e.target.value as KycProofType)}
                          className="w-full h-11 px-3 rounded-lg border border-[#DCD6CC] bg-white text-xs"
                        >
                          {VALID_KYC_PROOF_TYPES.map((t) => (
                            <option key={t} value={t}>
                              {t}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-[#4A453F] mb-1">
                          Government ID Number *
                        </label>
                        <input
                          type="text"
                          required
                          minLength={6}
                          maxLength={40}
                          value={kycProofNumber}
                          onChange={(e) => setKycProofNumber(e.target.value.toUpperCase())}
                          placeholder="Aadhaar / PAN / DL Number"
                          className="w-full h-11 px-3 rounded-lg border border-[#DCD6CC] bg-white text-xs font-mono"
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-medium text-[#4A453F] mb-1">
                          Secondary ID (Recommended for Delivery Boys)
                        </label>
                        <select
                          value={kycSecondaryType}
                          onChange={(e) => setKycSecondaryType(e.target.value as KycProofType | '')}
                          className="w-full h-10 px-3 rounded-lg border border-[#DCD6CC] bg-white text-xs"
                        >
                          <option value="">None</option>
                          {VALID_KYC_PROOF_TYPES.map((t) => (
                            <option key={t} value={t}>
                              {t}
                            </option>
                          ))}
                        </select>
                      </div>
                      {kycSecondaryType && (
                        <div>
                          <label className="block text-xs font-medium text-[#4A453F] mb-1">
                            Secondary ID Number
                          </label>
                          <input
                            type="text"
                            maxLength={40}
                            value={kycSecondaryNumber}
                            onChange={(e) => setKycSecondaryNumber(e.target.value.toUpperCase())}
                            placeholder="e.g. Driving Licence No."
                            className="w-full h-10 px-3 rounded-lg border border-[#DCD6CC] bg-white text-xs font-mono"
                          />
                        </div>
                      )}
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#4A453F] mb-1">
                        Upload Government Proof Image / PDF * (JPG, PNG, WEBP, PDF · max 6 MB)
                      </label>
                      <input
                        type="file"
                        required
                        accept=".jpg,.jpeg,.png,.webp,.pdf,image/jpeg,image/png,image/webp,application/pdf"
                        onChange={(e) => setKycFile(e.target.files?.[0] || null)}
                        className="w-full text-xs text-[#4A453F] file:mr-3 file:py-2 file:px-3 file:rounded-md file:border file:border-[#171514] file:bg-white file:text-xs file:font-medium file:text-[#171514] hover:file:bg-[#171514] hover:file:text-white cursor-pointer"
                      />
                    </div>
                  </div>
                )}
              </div>

              {profileError && (
                <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-3">
                  {profileError}
                </p>
              )}

              <div className="pt-3 border-t border-[#EFEAE1] flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => setOnboardingStep(2)}
                  className="h-11 px-4 rounded-lg border border-[#DCD6CC] text-sm font-medium text-[#4A453F] inline-flex items-center gap-1.5"
                >
                  <ArrowLeft className="w-4 h-4" />
                  Back
                </button>
                <button
                  type="submit"
                  disabled={savingProfile}
                  className="h-11 px-6 rounded-lg bg-[#9E1B32] hover:bg-[#7D1427] text-white text-sm font-medium disabled:opacity-60"
                >
                  {savingProfile
                    ? 'Submitting Request for Admin Approval...'
                    : 'Submit Details for Admin Approval'}
                </button>
              </div>
            </div>
          )}
        </form>
      </main>
    );
  }

  if (loadingKyc || !isSupplierApproved) {
    return (
      <PartnerApprovalGate
        role="service_supplier"
        businessName={providerProfile.businessName}
        legalName={
          providerProfile.ownerName ||
          userProfile?.displayName ||
          firebaseUser.displayName ||
          ''
        }
        city={[providerProfile.areaName, providerProfile.city, providerProfile.postalCode]
          .filter(Boolean)
          .join(', ')}
        categoriesLabel={(providerProfile.categories || []).join(', ')}
        accountEmail={firebaseUser.email || userProfile?.email || ''}
        kycRecord={supplierKyc}
        loading={loadingKyc}
        onRefresh={async () => {
          const res = await fetchMyVendorKyc();
          setSupplierKyc(res.serviceSupplier);
          if (res.serviceSupplier?.status === 'verified') {
            onNotify('Admin approved your Service Partner request! Hub access unlocked.');
          } else {
            onNotify('Still waiting for Admin approval. Access will unlock automatically once approved.');
          }
        }}
        onKycUpdated={(rec) => setSupplierKyc(rec)}
        onOpenRolePicker={onOpenRolePicker}
        onSignOut={() => void onSignOut()}
        onNotify={onNotify}
      />
    );
  }

  const supplierTabs = [
    { id: 'alerts' as const, label: 'Alerts', fullLabel: `Nearby Job Alerts (${openAlerts.length})`, icon: BellRing, count: openAlerts.length },
    {
      id: 'delivery' as const,
      label: 'Delivery',
      fullLabel: `Delivery Boy Desk (${deliveryDispatches.filter((d) => d.stage !== 'delivered').length})`,
      icon: Bike,
      count: deliveryDispatches.filter((d) => d.stage !== 'delivered').length,
    },
    { id: 'jobs' as const, label: 'Jobs', fullLabel: `Assigned Jobs (${assignedBookings.length})`, icon: Briefcase, count: assignedBookings.length },
    { id: 'menu' as const, label: 'Menu', fullLabel: `My Service Menu (${providerOfferings.length})`, icon: ClipboardList, count: providerOfferings.length },
    { id: 'profile' as const, label: 'Profile', fullLabel: 'Coverage & Gov Proof', icon: Settings },
  ];

  return (
    <main className="bg-[#FAF9F7] min-h-screen">
      {/* Row 1: Dark Sapphire Folder-Tab Bar (matches Marketplace & Services) */}
      <div className="pt-2.5 sm:pt-3" style={{ backgroundColor: '#111B36' }}>
        <div
          role="tablist"
          aria-label="Service supplier availability tabs"
          className="max-w-[1380px] mx-auto px-3 sm:px-6 lg:px-8 flex items-end gap-2 sm:gap-3 overflow-x-auto no-scrollbar"
        >
          <button
            type="button"
            role="tab"
            aria-selected={providerProfile.isOnline}
            disabled={togglingOnline}
            onClick={() => {
              if (!providerProfile.isOnline) void handleToggleOnline();
            }}
            style={
              providerProfile.isOnline
                ? { backgroundColor: '#DBEAFE', color: '#1D4ED8' }
                : undefined
            }
            className={`relative shrink-0 inline-flex items-center justify-center gap-1.5 sm:gap-2 font-extrabold tracking-tight transition-all cursor-pointer ${
              providerProfile.isOnline
                ? 'h-[48px] px-4 sm:px-6 rounded-t-2xl text-sm sm:text-base shadow-none'
                : 'h-[40px] mb-1.5 px-3.5 sm:px-5 rounded-xl bg-white/92 hover:bg-white text-[#171514] text-xs sm:text-sm shadow-xs'
            }`}
          >
            <Radio className="w-4 h-4 shrink-0" />
            <span className="whitespace-nowrap">Online · Alerts</span>
            <span
              className={`ml-0.5 px-1.5 py-0.5 rounded-full text-[10px] sm:text-[11px] font-mono font-bold tabular-nums shrink-0 ${
                providerProfile.isOnline
                  ? 'bg-white/85 text-[#1D4ED8]'
                  : 'bg-[#171514]/10 text-[#171514]'
              }`}
            >
              {openAlerts.length}
            </span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={!providerProfile.isOnline}
            disabled={togglingOnline}
            onClick={() => {
              if (providerProfile.isOnline) void handleToggleOnline();
            }}
            style={
              !providerProfile.isOnline
                ? { backgroundColor: '#DBEAFE', color: '#1D4ED8' }
                : undefined
            }
            className={`relative shrink-0 inline-flex items-center justify-center gap-1.5 sm:gap-2 font-extrabold tracking-tight transition-all cursor-pointer ${
              !providerProfile.isOnline
                ? 'h-[48px] px-4 sm:px-6 rounded-t-2xl text-sm sm:text-base shadow-none'
                : 'h-[40px] mb-1.5 px-3.5 sm:px-5 rounded-xl bg-white/92 hover:bg-white text-[#171514] text-xs sm:text-sm shadow-xs'
            }`}
          >
            <Power className="w-4 h-4 shrink-0" />
            <span className="whitespace-nowrap">Offline · Paused</span>
          </button>

          <div className="hidden md:flex ml-auto mb-2.5 items-center gap-2 text-[11px] font-medium text-white/80 shrink-0">
            <MapPin className="w-3.5 h-3.5 text-[#93C5FD]" />
            <span>
              {providerProfile.areaName}, {providerProfile.city} ({providerProfile.postalCode}) ·{' '}
              {providerProfile.radiusKm} km radius
            </span>
          </div>
        </div>
      </div>

      {/* Seamless Royal Sapphire Gradient Canvas */}
      <div
        style={{
          background:
            'linear-gradient(180deg, #DBEAFE 0%, #EAF2FF 44%, #F4F6FC 82%, #FAF9F7 100%)',
        }}
        className="pb-5 sm:pb-6"
      >
        <div className="max-w-[1380px] mx-auto px-3.5 sm:px-6 lg:px-8 pt-3.5 sm:pt-4 space-y-3.5 sm:space-y-4">
          {/* Row 2: Business Header + Floating Earnings Bubble & Quick Pills */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="min-w-0 flex-1">
              <span className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#1D4ED8] leading-tight">
                D-Zone Sale Services
              </span>
              <h1 className="text-xl sm:text-2xl font-extrabold text-[#171514] truncate tracking-[-0.015em] mt-0.5">
                {providerProfile.businessName}
              </h1>
              <p className="text-[11px] sm:text-xs text-[#334155] truncate mt-0.5">
                Owner: {providerProfile.ownerName} · {(providerProfile.categories || []).join(', ')}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <div
                title={`Net Service Earnings (92%): ${formatINR(netEarnings)}`}
                className="relative w-11 h-11 rounded-full bg-white shadow-md flex items-center justify-center mr-1"
              >
                <Wallet className="w-5 h-5 text-[#1D4ED8]" />
                <span className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 px-1.5 py-[1px] rounded-full text-[9px] font-mono font-bold tabular-nums shadow-xs border bg-[#FFFBEB] border-[#FCD34D] text-[#92400E] whitespace-nowrap">
                  {formatINR(netEarnings)}
                </span>
              </div>

              <button
                type="button"
                onClick={onToggleSound}
                title={soundEnabled ? 'Mute alert chime' : 'Unmute alert chime'}
                className="min-h-[38px] px-3.5 rounded-full bg-white/95 hover:bg-white shadow-xs border border-white text-xs font-semibold text-[#171514] inline-flex items-center gap-1.5 cursor-pointer"
              >
                {soundEnabled ? (
                  <Volume2 className="w-3.5 h-3.5 text-[#1D4ED8]" />
                ) : (
                  <VolumeX className="w-3.5 h-3.5 text-[#6A625A]" />
                )}
                <span>{soundEnabled ? 'Chime On' : 'Muted'}</span>
              </button>

              {notifPerm !== 'granted' && notifPerm !== 'unsupported' && (
                <button
                  type="button"
                  onClick={() => void handleEnableBrowserNotifs()}
                  className="min-h-[38px] px-3.5 rounded-full bg-white/95 hover:bg-white shadow-xs border border-white text-xs font-semibold text-[#171514] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Bell className="w-3.5 h-3.5 text-[#1D4ED8]" />
                  <span>Desktop Alerts</span>
                </button>
              )}

              <button
                type="button"
                onClick={onOpenRolePicker}
                className="min-h-[38px] px-3.5 rounded-full bg-white/95 hover:bg-white shadow-xs border border-white text-xs font-semibold text-[#171514] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <ArrowLeftRight className="w-3.5 h-3.5" />
                <span>Switch Role</span>
              </button>

              <button
                type="button"
                onClick={() => void onSignOut()}
                className="min-h-[38px] px-3.5 rounded-full bg-[#171514] hover:bg-[#1D4ED8] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out</span>
              </button>
            </div>
          </div>

          {/* Row 3: Icon-Above-Label Horizontal Navigation Tabs (when not sidebar-controlled) */}
          {!controlledTab && (
            <div className="flex items-stretch gap-1 sm:gap-2 overflow-x-auto no-scrollbar pt-0.5 -mx-1 px-1">
              {supplierTabs.map((t) => {
                const Icon = t.icon;
                const active = activeTab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setActiveTab(t.id)}
                    className="relative flex flex-col items-center justify-start gap-1 min-w-[76px] sm:min-w-[92px] px-2 pt-1.5 pb-2.5 shrink-0 cursor-pointer"
                  >
                    <Icon
                      className={`w-5 h-5 transition-colors ${
                        active ? 'text-[#1D4ED8] stroke-[2.3]' : 'text-[#334155] stroke-[1.7]'
                      }`}
                    />
                    <span
                      className={`text-[11px] whitespace-nowrap leading-tight ${
                        active ? 'font-bold text-[#1D4ED8]' : 'font-medium text-[#334155]'
                      }`}
                    >
                      {t.label}
                      {typeof t.count === 'number' && t.count > 0 ? ` (${t.count})` : ''}
                    </span>
                    {active && (
                      <span className="absolute bottom-0 inset-x-2 h-[3px] rounded-full bg-[#1D4ED8]" />
                    )}
                  </button>
                );
              })}
            </div>
          )}

          {/* Row 4: Two-Card Marketplace-Style Bento Summary Strip */}
          <div className="relative grid grid-cols-1 sm:grid-cols-2 gap-3 pt-0.5">
            <button
              type="button"
              onClick={() => setActiveTab('alerts')}
              className="group bg-white rounded-2xl shadow-sm hover:shadow-md transition-shadow px-4 py-3 flex flex-col items-center justify-center text-center border border-white cursor-pointer"
            >
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-lg border-2 border-dashed border-white/60 bg-[#1D4ED8] text-white shadow-xs">
                <span className="text-[9px] font-bold uppercase tracking-wider opacity-90">
                  Net 92%
                </span>
                <span className="h-4 w-px bg-white/40" />
                <span className="font-mono text-sm sm:text-base font-extrabold tabular-nums">
                  {formatINR(netEarnings)}
                </span>
              </div>
              <p className="mt-1.5 text-xs font-extrabold text-[#171514]">
                {providerProfile.completedJobs} Completed Jobs · {activeJobs.length} Active
              </p>
            </button>

            <span
              aria-hidden="true"
              className="hidden sm:flex absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-10 w-7 h-7 rounded-full bg-[#1D4ED8] text-white items-center justify-center shadow-md ring-2 ring-white"
            >
              <Plus className="w-4 h-4 stroke-[2.8]" />
            </span>

            <button
              type="button"
              onClick={() => setActiveTab('menu')}
              className="group bg-white rounded-2xl shadow-sm hover:shadow-md transition-shadow px-4 py-3 flex flex-col items-center justify-center text-center border border-white cursor-pointer"
            >
              <div className="flex flex-wrap items-center justify-center gap-1.5">
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#FFF1F2] border border-[#FECDD3] text-[#9E1B32] tabular-nums">
                  {openAlerts.length} Open Alerts
                </span>
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#EFF6FF] border border-[#BFDBFE] text-[#1D4ED8] tabular-nums">
                  {activeJobs.length} Assigned
                </span>
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#ECFDF5] border border-[#A7F3D0] text-[#047857] tabular-nums">
                  {providerOfferings.length} Menu Items
                </span>
              </div>
              <p className="mt-1.5 text-xs text-[#6A625A]">
                Tap to update your service rate card or respond to live alerts
              </p>
            </button>
          </div>
        </div>
      </div>

      {/* Main Workspace Content Container */}
      <div className="max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-6">
        {/* Mandatory Government Proof Banner if missing/rejected */}
        {!loadingKyc && !hasValidSupplierKyc && (
          <div className="mb-6">
            <GovernmentProofSection
              vendorRole="service_supplier"
              businessName={providerProfile.businessName}
              defaultLegalName={providerProfile.ownerName}
              kycRecord={supplierKyc}
              loading={loadingKyc}
              onSubmitted={(rec) => setSupplierKyc(rec)}
              onNotify={onNotify}
              compact
            />
          </div>
        )}

      {/* TAB 1: NEARBY JOB ALERTS RADAR */}
      {activeTab === 'alerts' && (
        <section className="space-y-6">
          <VendorNearbyAlertsPanel
            vendorId={firebaseUser.uid}
            vendorType="service_provider"
            businessName={providerProfile.businessName}
            ownerName={providerProfile.ownerName}
            categories={providerProfile.categories}
            defaultCity={providerProfile.city}
            defaultAreaName={providerProfile.areaName}
            defaultPostalCode={providerProfile.postalCode}
            defaultLat={providerProfile.lat}
            defaultLng={providerProfile.lng}
            defaultHasCoords={providerProfile.hasCoords}
            defaultRadiusKm={providerProfile.radiusKm}
            defaultIsOnline={providerProfile.isOnline}
            kycVerifiedOrSubmitted={hasValidSupplierKyc}
            onLocationSaved={async (saved) => {
              if (!firebaseUser || !providerProfile) return;
              try {
                await saveServiceProviderProfile(firebaseUser.uid, providerProfile, {
                  businessName: providerProfile.businessName,
                  ownerName: providerProfile.ownerName,
                  categories: providerProfile.categories,
                  city: saved.city || providerProfile.city,
                  areaName: saved.areaName || providerProfile.areaName,
                  postalCode: saved.postalCode || providerProfile.postalCode,
                  lat: saved.lat,
                  lng: saved.lng,
                  hasCoords: saved.hasCoords || Math.abs(saved.lat) > 0.001,
                  radiusKm: Math.max(2, Math.min(100, saved.baseRadiusKm || providerProfile.radiusKm)),
                  experienceYears: providerProfile.experienceYears,
                  isOnline: saved.isOnline,
                });
              } catch {
                // Keep server geo-dispatch save even if Firestore transiently fails
              }
            }}
            onNotify={onNotify}
          />
          {openAlerts.length === 0 ? (
            <div className="bg-white border border-[#E7E3DC] p-10 text-center">
              {providerProfile.isOnline ? (
                <>
                  <Radio className="w-8 h-8 text-emerald-700 mx-auto mb-3" />
                  <h2 className="text-lg font-semibold text-[#171514]">
                    Listening for surrounding service requests...
                  </h2>
                  <p className="text-xs sm:text-sm text-[#57524C] mt-1 max-w-lg mx-auto">
                    Whenever a customer in <strong>{providerProfile.city}</strong> (PIN{' '}
                    <span className="font-mono">{providerProfile.postalCode}</span> or within{' '}
                    {providerProfile.radiusKm} km) orders a service in your categories, it will
                    appear here instantly with a live chime.
                  </p>
                </>
              ) : (
                <>
                  <BellOff className="w-8 h-8 text-[#6A625A] mx-auto mb-3" />
                  <h2 className="text-lg font-semibold text-[#171514]">You are currently Offline</h2>
                  <p className="text-xs text-[#57524C] mt-1">
                    Switch your status to Online above to receive surrounding customer alerts.
                  </p>
                </>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {openAlerts.map((alert) => {
                const distText =
                  alert.distanceKm >= 0
                    ? `${alert.distanceKm.toFixed(1)} km away · GPS Nearby`
                    : alert.matchReason;

                return (
                  <article
                    key={alert.alertId}
                    className={`bg-white border p-5 sm:p-6 flex flex-col justify-between ${
                      alert.status === 'new'
                        ? 'border-[#9E1B32] ring-1 ring-[#9E1B32]/20'
                        : 'border-[#E7E3DC]'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 text-xs mb-2">
                        <span className="font-semibold text-[#9E1B32] uppercase tracking-wider">
                          {alert.category}
                        </span>
                        <span className="font-mono font-medium text-emerald-700 tabular-nums">
                          {distText}
                        </span>
                      </div>

                      <h3 className="text-lg font-semibold text-[#171514]">{alert.serviceTitle}</h3>
                      <p className="text-xs text-[#57524C] mt-1">
                        {alert.areaLabel} · {alert.scheduledDate} · {alert.scheduledSlot}
                      </p>
                      <p className="text-[11px] text-[#8A8178] mt-1">
                        Ref {alert.bookingNumber} · Received {formatTimestamp(alert.createdAt)}
                      </p>
                    </div>

                    <div className="mt-5 pt-4 border-t border-[#EFECE6] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <p className="text-[11px] text-[#6A625A]">Your Net Payout</p>
                        <p className="text-xl font-semibold font-mono tabular-nums text-[#171514]">
                          {formatINR(alert.providerNetAmount)}{' '}
                          <span className="text-xs font-normal text-[#6A625A]">
                            (Order {formatINR(alert.price)})
                          </span>
                        </p>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={busyAlertId === alert.alertId}
                          onClick={() => void handleDeclineAlert(alert)}
                          className="min-h-[42px] px-3.5 border border-[#DCD5CA] hover:border-[#171514] text-xs font-medium text-[#57524C] cursor-pointer disabled:opacity-50"
                        >
                          Decline
                        </button>
                        <button
                          type="button"
                          disabled={busyAlertId === alert.alertId}
                          onClick={() => void handleAcceptAlert(alert)}
                          className="gloss-btn min-h-[42px] px-5 bg-[#9E1B32] hover:bg-[#7D1427] text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
                        >
                          {busyAlertId === alert.alertId ? 'Claiming...' : 'Accept Job'}
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {pastAlerts.length > 0 && (
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-[#6A625A] mb-3">
                Recent Alert History
              </h3>
              <div className="bg-white border border-[#E7E3DC] divide-y divide-[#F2EFE9]">
                {pastAlerts.slice(0, 12).map((a) => (
                  <div
                    key={a.alertId}
                    className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                  >
                    <div>
                      <span className="font-semibold text-[#171514]">{a.serviceTitle}</span>
                      <span className="text-[#6A625A]">
                        {' '}
                        · {a.areaLabel} · {a.bookingNumber}
                      </span>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="font-mono tabular-nums text-[#171514]">
                        {formatINR(a.providerNetAmount)}
                      </span>
                      <AnimatedStatusBadge
                        status={a.status}
                        label={a.status}
                        iconMode={a.status === 'accepted' ? 'check' : 'radar'}
                        className="uppercase text-xs"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {/* TAB 2: ASSIGNED JOBS */}
      {activeTab === 'jobs' && (
        <section className="space-y-4">
          {assignedBookings.length === 0 ? (
            <div className="bg-white border border-[#E7E3DC] p-10 text-center text-sm text-[#57524C]">
              No assigned jobs yet. Accept an incoming request from Nearby Job Alerts to unlock full
              customer contact details.
            </div>
          ) : (
            assignedBookings.map((job) => (
              <article key={job.bookingId} className="bg-white border border-[#E7E3DC] p-5 sm:p-6">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pb-4 border-b border-[#F2EFE9]">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#6A625A]">
                      <span className="font-mono font-semibold text-[#171514]">
                        {job.bookingNumber}
                      </span>
                      <span>·</span>
                      <span>{job.category}</span>
                      <span>·</span>
                      <AnimatedStatusBadge
                        status={job.status}
                        label={job.status.replace('_', ' ')}
                        iconMode={job.status === 'en_route' ? 'bike' : 'clock'}
                        className="uppercase text-xs"
                      />
                    </div>
                    <h3 className="text-lg font-semibold text-[#171514] mt-1">{job.serviceTitle}</h3>
                    {Array.isArray(job.selectedTasks) && job.selectedTasks.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 mt-1.5">
                        {job.selectedTasks.map((t, tIdx) => (
                          <span
                            key={`${job.bookingId}-task-${tIdx}`}
                            className="px-2 py-0.5 text-[11px] font-medium bg-[#FFF7ED] border border-[#FED7AA] text-[#9A3412]"
                          >
                            {t.label}: {t.amount === 0 ? '₹0 (Free)' : formatINR(t.amount)}
                          </span>
                        ))}
                      </div>
                    )}
                    <p className="text-xs text-[#57524C] mt-1">
                      Slot: <strong>{job.scheduledDate}</strong> · {job.scheduledSlot} ·{' '}
                      {job.durationMins} min
                    </p>
                  </div>

                  <div className="text-left sm:text-right">
                    <p className="text-lg font-semibold font-mono tabular-nums text-[#171514]">
                      {formatINR(job.providerNetAmount)}
                    </p>
                    <p className="text-[11px] text-[#6A625A]">
                      Net Payout · {job.paymentMethod}
                    </p>
                  </div>
                </div>

                {/* Unlocked Customer Details */}
                <div className="py-4 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="bg-[#FAF9F7] border border-[#EFECE6] p-3">
                    <p className="text-[11px] text-[#6A625A] mb-1">Customer Contact</p>
                    <p className="font-semibold text-[#171514]">{job.buyerName}</p>
                    <p className="text-[#4A453F] mt-0.5 inline-flex items-center gap-1.5 font-mono">
                      <Phone className="w-3.5 h-3.5 text-[#9E1B32]" />
                      {job.buyerPhone}
                    </p>
                  </div>
                  <div className="bg-[#FAF9F7] border border-[#EFECE6] p-3">
                    <p className="text-[11px] text-[#6A625A] mb-1">Service Address</p>
                    <p className="text-[#171514]">
                      {job.serviceAddress}, {job.city} - {job.postalCode}
                    </p>
                    {job.notes && <p className="text-[#6A625A] mt-1">Note: {job.notes}</p>}
                  </div>
                </div>

                {/* Technician Inspection Quote & Service Charges Panel */}
                {job.status !== 'completed' && job.status !== 'cancelled' && (
                  <div className="mb-3 p-3.5 bg-[#FAF9F7] border border-[#E7E3DC] space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-[#171514]">
                        Service Cost &amp; Inspection Estimate Quote
                      </span>
                      <span className="font-mono text-[11px] text-[#6A625A]">
                        Status:{' '}
                        <strong
                          className={
                            job.estimateStatus === 'approved'
                              ? 'text-emerald-700'
                              : job.estimateStatus === 'quoted'
                                ? 'text-[#9E1B32]'
                                : 'text-[#171514]'
                          }
                        >
                          {(job.estimateStatus || 'initial').toUpperCase()}
                        </strong>
                        {job.quotedEstimateAmount && job.quotedEstimateAmount > 0
                          ? ` · Quoted ${formatINR(job.quotedEstimateAmount)}`
                          : ''}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                      <input
                        type="number"
                        min={0}
                        value={
                          estimateDrafts[job.bookingId]?.visitingCharge ??
                          String(job.visitingCharge ?? 149)
                        }
                        onChange={(e) =>
                          setEstimateDrafts((prev) => ({
                            ...prev,
                            [job.bookingId]: {
                              visitingCharge: e.target.value,
                              serviceCharge:
                                prev[job.bookingId]?.serviceCharge ??
                                String(job.serviceCharge ?? job.price),
                              quotedTotal:
                                prev[job.bookingId]?.quotedTotal ??
                                String(job.quotedEstimateAmount || job.price),
                              note: prev[job.bookingId]?.note ?? job.quotedBreakdownNote ?? '',
                            },
                          }))
                        }
                        placeholder="Visit Fee (₹)"
                        className="min-h-[38px] px-2.5 bg-white border border-[#DCD5CA] text-xs font-mono"
                      />
                      <input
                        type="number"
                        min={0}
                        value={
                          estimateDrafts[job.bookingId]?.serviceCharge ??
                          String(job.serviceCharge ?? job.price)
                        }
                        onChange={(e) =>
                          setEstimateDrafts((prev) => ({
                            ...prev,
                            [job.bookingId]: {
                              visitingCharge:
                                prev[job.bookingId]?.visitingCharge ??
                                String(job.visitingCharge ?? 149),
                              serviceCharge: e.target.value,
                              quotedTotal:
                                prev[job.bookingId]?.quotedTotal ??
                                String(job.quotedEstimateAmount || job.price),
                              note: prev[job.bookingId]?.note ?? job.quotedBreakdownNote ?? '',
                            },
                          }))
                        }
                        placeholder="Service Charge (₹)"
                        className="min-h-[38px] px-2.5 bg-white border border-[#DCD5CA] text-xs font-mono"
                      />
                      <input
                        type="number"
                        min={1}
                        value={
                          estimateDrafts[job.bookingId]?.quotedTotal ??
                          String(job.quotedEstimateAmount || job.price)
                        }
                        onChange={(e) =>
                          setEstimateDrafts((prev) => ({
                            ...prev,
                            [job.bookingId]: {
                              visitingCharge:
                                prev[job.bookingId]?.visitingCharge ??
                                String(job.visitingCharge ?? 149),
                              serviceCharge:
                                prev[job.bookingId]?.serviceCharge ??
                                String(job.serviceCharge ?? job.price),
                              quotedTotal: e.target.value,
                              note: prev[job.bookingId]?.note ?? job.quotedBreakdownNote ?? '',
                            },
                          }))
                        }
                        placeholder="Final Est Total (₹)"
                        className="min-h-[38px] px-2.5 bg-white border border-[#DCD5CA] text-xs font-mono"
                      />
                      <button
                        type="button"
                        disabled={busyEstimateId === job.bookingId}
                        onClick={async () => {
                          const d = estimateDrafts[job.bookingId] || {
                            visitingCharge: String(job.visitingCharge ?? 149),
                            serviceCharge: String(job.serviceCharge ?? job.price),
                            quotedTotal: String(job.quotedEstimateAmount || job.price),
                            note: job.quotedBreakdownNote ?? '',
                          };
                          setBusyEstimateId(job.bookingId);
                          try {
                            await submitServiceBookingEstimate(job.bookingId, {
                              visitingCharge: Math.max(0, Number(d.visitingCharge) || 0),
                              serviceCharge: Math.max(0, Number(d.serviceCharge) || 0),
                              quotedEstimateAmount: Math.max(
                                1,
                                Number(d.quotedTotal) ||
                                  (Number(d.visitingCharge) || 0) + (Number(d.serviceCharge) || 0)
                              ),
                              quotedBreakdownNote: d.note.trim(),
                            });
                            onNotify(`Cost estimate sent to customer for ${job.bookingNumber}.`);
                          } catch (err) {
                            onNotify(formatAuthError(err));
                          } finally {
                            setBusyEstimateId(null);
                          }
                        }}
                        className="min-h-[38px] px-3 bg-[#171514] hover:bg-[#9E1B32] text-white text-xs font-medium cursor-pointer disabled:opacity-60"
                      >
                        {busyEstimateId === job.bookingId ? 'Sending...' : 'Send Quote to Buyer'}
                      </button>
                    </div>

                    <input
                      type="text"
                      maxLength={300}
                      value={estimateDrafts[job.bookingId]?.note ?? job.quotedBreakdownNote ?? ''}
                      onChange={(e) =>
                        setEstimateDrafts((prev) => ({
                          ...prev,
                          [job.bookingId]: {
                            visitingCharge:
                              prev[job.bookingId]?.visitingCharge ??
                              String(job.visitingCharge ?? 149),
                            serviceCharge:
                              prev[job.bookingId]?.serviceCharge ??
                              String(job.serviceCharge ?? job.price),
                            quotedTotal:
                              prev[job.bookingId]?.quotedTotal ??
                              String(job.quotedEstimateAmount || job.price),
                            note: e.target.value,
                          },
                        }))
                      }
                      placeholder="Itemized charges note (e.g. Inspection ₹149 + Coil Wash ₹450 + Relay ₹350)..."
                      className="w-full min-h-[36px] px-2.5 bg-white border border-[#DCD5CA] text-xs"
                    />
                  </div>
                )}

                {/* Step-by-Step Fulfillment Controls */}
                <div className="pt-3 border-t border-[#F2EFE9] flex flex-wrap items-center justify-between gap-3">
                  {job.status === 'accepted' && (
                    <button
                      type="button"
                      disabled={busyBookingId === job.bookingId}
                      onClick={() => void handleAdvanceJob(job, 'en_route')}
                      className="gloss-btn min-h-[42px] px-5 bg-[#171514] hover:bg-[#9E1B32] text-white text-xs font-medium cursor-pointer"
                    >
                      Mark On the Way
                    </button>
                  )}

                  {job.status === 'en_route' && (
                    <button
                      type="button"
                      disabled={busyBookingId === job.bookingId}
                      onClick={() => void handleAdvanceJob(job, 'in_progress')}
                      className="gloss-btn min-h-[42px] px-5 bg-[#171514] hover:bg-[#9E1B32] text-white text-xs font-medium cursor-pointer"
                    >
                      Arrived · Start Service
                    </button>
                  )}

                  {job.status === 'in_progress' && (
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        maxLength={4}
                        value={otpInputs[job.bookingId] || ''}
                        onChange={(e) =>
                          setOtpInputs((prev) => ({
                            ...prev,
                            [job.bookingId]: e.target.value.replace(/\D/g, '').slice(0, 4),
                          }))
                        }
                        placeholder="Customer 4-digit OTP"
                        className="min-h-[42px] w-44 px-3 border border-[#DCD5CA] text-xs font-mono tracking-widest tabular-nums focus:outline-none focus:border-[#171514]"
                      />
                      <button
                        type="button"
                        disabled={busyBookingId === job.bookingId}
                        onClick={() => void handleAdvanceJob(job, 'completed')}
                        className="gloss-btn min-h-[42px] px-5 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-medium cursor-pointer"
                      >
                        Verify OTP &amp; Complete Job
                      </button>
                    </div>
                  )}

                  {job.status === 'completed' && (
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                      <CheckCircle2 className="w-4 h-4" />
                      Completed &amp; Verified
                    </span>
                  )}
                </div>
              </article>
            ))
          )}
        </section>
      )}

      {/* TAB 3: MY CUSTOM SERVICE MENU */}
      {activeTab === 'menu' && (
        <section className="space-y-6">
          <PythonServiceApplyCard
            mode="package"
            userName={providerProfile.ownerName}
            currentCity={providerProfile.city}
            currentArea={providerProfile.areaName}
            currentPostalCode={providerProfile.postalCode}
            onApplied={handleApplyPythonPackageDraft}
          />
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={(e) => void handleCreateOffering(e)}
            className="lg:col-span-5 bg-white border border-[#E7E3DC] p-5 sm:p-6 space-y-4 h-fit"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#EFECE6]">
              <div className="flex items-center gap-2">
                <Plus className="w-4 h-4 text-[#9E1B32]" />
                <h2 className="text-base font-semibold text-[#171514]">Publish Custom Service</h2>
              </div>
              <button
                type="button"
                onClick={() => setShowAgentModal(true)}
                className="min-h-[36px] px-3 bg-[#171514] hover:bg-[#9E1B32] text-white text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5 text-[#F4B8C2]" />
                <span>Add with Agent</span>
              </button>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#4A453F] mb-1">Category</label>
              <AutocompleteInput
                required
                showDropdownChevron
                value={offCategorySearch}
                onChange={(val) => {
                  setOffCategorySearch(val);
                  const exact = VALID_SERVICE_CATEGORIES.find(
                    (c) => c.toLowerCase() === val.trim().toLowerCase()
                  );
                  if (exact) setOffCategory(exact);
                }}
                onSelectOption={(opt) => {
                  const exact = VALID_SERVICE_CATEGORIES.find((c) => c === opt.value);
                  if (exact) {
                    setOffCategory(exact);
                    setOffCategorySearch(exact);
                  }
                }}
                suggestions={supplierSuggestions.categories}
                maxVisible={12}
                placeholder="Type or pick service category..."
                className="w-full min-h-[42px] pl-3 pr-8 border border-[#DCD5CA] bg-white text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#4A453F] mb-1">
                Service Package Title
              </label>
              <AutocompleteInput
                required
                showDropdownChevron
                value={offTitle}
                onChange={(val) => setOffTitle(val)}
                suggestions={supplierSuggestions.serviceTitles}
                maxVisible={10}
                placeholder="Type to see service suggestions for this category..."
                className="w-full min-h-[42px] pl-3 pr-8 border border-[#DCD5CA] text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#4A453F] mb-1">Description</label>
              <textarea
                rows={3}
                required
                value={offDescription}
                onChange={(e) => setOffDescription(e.target.value)}
                placeholder="Describe what is included, tools used, and hygiene standards..."
                className="w-full px-3 py-2 border border-[#DCD5CA] text-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#4A453F] mb-1">
                  Starting / Base Price (₹)
                </label>
                <input
                  type="number"
                  min={0}
                  value={offPrice}
                  onChange={(e) => setOffPrice(e.target.value)}
                  placeholder="0 or auto from tasks"
                  className="w-full min-h-[42px] px-3 border border-[#DCD5CA] text-sm font-mono tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#4A453F] mb-1">MRP (₹)</label>
                <input
                  type="number"
                  min={0}
                  value={offMrp}
                  onChange={(e) => setOffMrp(e.target.value)}
                  placeholder="Optional MRP"
                  className="w-full min-h-[42px] px-3 border border-[#DCD5CA] text-sm font-mono tabular-nums"
                />
              </div>
            </div>

            {/* Per-Service Rate Card, Service Charges & Price Estimation Builder */}
            <div className="bg-[#FAF9F7] border border-[#E7E3DC] p-3.5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-semibold text-[#171514]">
                    Sell by Individual Service (Rate Card Menu)
                  </p>
                  <p className="text-[11px] text-[#6A625A]">
                    Set exact task rates (e.g. Checking ₹50, Fixing Fan ₹0, Fixing Light ₹100) so buyers pick what they need.
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleLoadRateCardPreset}
                    className="min-h-[32px] px-2.5 bg-[#171514] hover:bg-[#9E1B32] text-white text-[11px] font-semibold cursor-pointer"
                  >
                    + Load Rate Card Preset
                  </button>
                  <select
                    aria-label="Pricing unit"
                    value={offPricingUnit}
                    onChange={(e) => setOffPricingUnit(e.target.value)}
                    className="min-h-[32px] px-2 bg-white border border-[#DCD5CA] text-[11px] font-medium"
                  >
                    {['Per Service', 'Per Visit', 'Per Hour', 'Per Appliance', 'Per Sq Ft', 'Per Day'].map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-medium text-[#4A453F] mb-1">
                    Visiting / Inspection Charge (₹)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={offVisitingCharge}
                    onChange={(e) => setOffVisitingCharge(e.target.value)}
                    placeholder="e.g. 149"
                    className="w-full min-h-[38px] px-2.5 bg-white border border-[#DCD5CA] text-xs font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[#4A453F] mb-1">
                    Service / Labor Charge (₹)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={offServiceCharge}
                    onChange={(e) => setOffServiceCharge(e.target.value)}
                    placeholder="e.g. 450"
                    className="w-full min-h-[38px] px-2.5 bg-white border border-[#DCD5CA] text-xs font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[#4A453F] mb-1">
                    Est. Total Min (₹)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={offEstimateMin}
                    onChange={(e) => setOffEstimateMin(e.target.value)}
                    placeholder={offPrice || '599'}
                    className="w-full min-h-[38px] px-2.5 bg-white border border-[#DCD5CA] text-xs font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[#4A453F] mb-1">
                    Est. Total Max (₹)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={offEstimateMax}
                    onChange={(e) => setOffEstimateMax(e.target.value)}
                    placeholder="e.g. 1499"
                    className="w-full min-h-[38px] px-2.5 bg-white border border-[#DCD5CA] text-xs font-mono tabular-nums"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <p className="text-[11px] font-medium text-[#4A453F]">
                  Per-Service Tasks &amp; Prices (Customers select checkboxes from this list)
                </p>
                {offCostItems.map((ci, idx) => (
                  <div
                    key={`${ci.label}-${idx}`}
                    className="flex items-center justify-between gap-2 bg-white border border-[#E7E3DC] px-2.5 py-1.5 text-xs"
                  >
                    <input
                      type="text"
                      value={ci.label}
                      maxLength={80}
                      onChange={(e) =>
                        setOffCostItems((prev) =>
                          prev.map((item, i) => (i === idx ? { ...item, label: e.target.value } : item))
                        )
                      }
                      aria-label={`Service task ${idx + 1} name`}
                      className="flex-1 min-w-0 px-1.5 py-0.5 border border-transparent focus:border-[#DCD5CA] text-[#171514] text-xs"
                    />
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="text-[10px] text-[#6A625A]">₹</span>
                      <input
                        type="number"
                        min={0}
                        value={ci.amount}
                        onChange={(e) =>
                          setOffCostItems((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, amount: Math.max(0, Number(e.target.value) || 0) } : item
                            )
                          )
                        }
                        aria-label={`Service task ${idx + 1} price`}
                        className="w-16 px-1.5 py-0.5 border border-[#DCD5CA] text-right font-mono font-semibold text-xs"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setOffCostItems((prev) => prev.filter((_, i) => i !== idx))
                        }
                        className="text-[#8A8178] hover:text-[#DC2626] cursor-pointer"
                        aria-label="Remove service task"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={newCostLabel}
                    onChange={(e) => setNewCostLabel(e.target.value)}
                    placeholder="e.g. Fixing Fan / Fixing Light / Checking"
                    className="flex-1 min-h-[34px] px-2.5 bg-white border border-[#DCD5CA] text-xs"
                  />
                  <input
                    type="number"
                    min={0}
                    value={newCostAmount}
                    onChange={(e) => setNewCostAmount(e.target.value)}
                    placeholder="₹"
                    className="w-20 min-h-[34px] px-2 bg-white border border-[#DCD5CA] text-xs font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const lbl = newCostLabel.trim();
                      const amt = newCostAmount.trim() === '' ? 0 : Math.max(0, Number(newCostAmount) || 0);
                      if (!lbl) return;
                      setOffCostItems((prev) => [...prev, { label: lbl, amount: amt }]);
                      setNewCostLabel('');
                      setNewCostAmount('');
                    }}
                    className="min-h-[34px] px-2.5 border border-[#171514] bg-white hover:bg-[#171514] hover:text-white text-[11px] font-medium cursor-pointer"
                  >
                    + Add Task
                  </button>
                </div>
              </div>

              <input
                type="text"
                maxLength={280}
                value={offEstimateNote}
                onChange={(e) => setOffEstimateNote(e.target.value)}
                placeholder="Estimate policy (e.g. Visit charge adjusted in repair; spare parts at actuals)"
                className="w-full min-h-[36px] px-2.5 bg-white border border-[#DCD5CA] text-xs"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#4A453F] mb-1">
                  Duration (Mins)
                </label>
                <input
                  type="number"
                  min={15}
                  max={480}
                  required
                  value={offDuration}
                  onChange={(e) => setOffDuration(e.target.value)}
                  placeholder="e.g. 60"
                  className="w-full min-h-[42px] px-3 border border-[#DCD5CA] text-sm font-mono tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#4A453F] mb-1">
                  Warranty (Days)
                </label>
                <input
                  type="number"
                  min={0}
                  max={365}
                  value={offWarranty}
                  onChange={(e) => setOffWarranty(e.target.value)}
                  className="w-full min-h-[42px] px-3 border border-[#DCD5CA] text-sm font-mono tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#4A453F] mb-1">
                  Stock / Slots
                </label>
                <input
                  type="number"
                  min={1}
                  max={100000}
                  required
                  value={offStock}
                  onChange={(e) => setOffStock(e.target.value)}
                  placeholder="e.g. 5"
                  className="w-full min-h-[42px] px-3 border border-[#DCD5CA] text-sm font-mono tabular-nums"
                />
              </div>
            </div>

            {offeringError && (
              <p className="text-xs text-red-700 bg-red-50 border border-red-200 p-2.5">
                {offeringError}
              </p>
            )}

            <div className="flex gap-2">
              {editingOfferingId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingOfferingId(null);
                    setOffTitle('');
                    setOffDescription('');
                    setOffPrice('');
                    setOffMrp('');
                    setOffCostItems([
                      { label: 'Checking / Inspection', amount: 50 },
                      { label: 'Fixing Fan', amount: 0 },
                      { label: 'Fixing Light', amount: 100 },
                    ]);
                  }}
                  className="min-h-[44px] px-4 border border-[#DCD5CA] text-xs font-medium text-[#4A453F] cursor-pointer"
                >
                  Cancel Edit
                </button>
              )}
              <button
                type="submit"
                disabled={savingOffering}
                className="flex-1 gloss-btn min-h-[44px] bg-[#9E1B32] hover:bg-[#7D1427] text-white text-sm font-medium cursor-pointer disabled:opacity-60"
              >
                {savingOffering
                  ? 'Saving...'
                  : editingOfferingId
                    ? 'Save Updated Service & Rate Card'
                    : 'Publish / Increase Service Stock'}
              </button>
            </div>
            <p className="text-[11px] text-[#6A625A] leading-relaxed">
              Adding a service with the same title &amp; category increases its existing stock
              automatically instead of creating a duplicate.
            </p>
          </form>

          <div className="lg:col-span-7 space-y-3">
            {providerOfferings.length === 0 ? (
              <div className="bg-white border border-[#E7E3DC] p-8 text-center text-sm text-[#57524C]">
                No services published yet. Publish your real services using the form so customers
                can discover and book them in the Service Buyer tab.
              </div>
            ) : (
              providerOfferings.map((o) => {
                const stockCount = getServiceOfferingStock(o);
                const isOutOfStock = stockCount <= 0;
                return (
                  <article
                    key={o.offeringId}
                    className={`bg-white border p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                      isOutOfStock ? 'border-[#E7E3DC] opacity-90' : 'border-[#E7E3DC]'
                    }`}
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#6A625A]">
                        <span className="font-medium text-[#9E1B32]">{o.category}</span>
                        <span>·</span>
                        <span className="inline-flex items-center gap-1 tabular-nums">
                          <Clock className="w-3 h-3" /> {o.durationMins} min
                        </span>
                        <span>·</span>
                        <span
                          className={
                            isOutOfStock
                              ? 'text-[#9E1B32] font-semibold'
                              : o.status === 'active'
                                ? 'text-emerald-700 font-semibold'
                                : 'text-[#8A8178] font-semibold'
                          }
                        >
                          {isOutOfStock
                            ? 'OUT OF STOCK'
                            : o.status === 'active'
                              ? `${stockCount} IN STOCK`
                              : `PAUSED (${stockCount})`}
                        </span>
                      </div>
                      <h3 className="text-base font-semibold text-[#171514] mt-1">{o.title}</h3>
                      <p className="text-xs text-[#57524C] mt-0.5">{o.description}</p>
                      <p className="text-sm font-mono font-semibold tabular-nums text-[#171514] mt-2">
                        {formatINR(o.price)}{' '}
                        {o.mrp > o.price && (
                          <span className="text-xs text-[#8A8178] line-through font-normal">
                            {formatINR(o.mrp)}
                          </span>
                        )}
                        {o.pricingUnit ? (
                          <span className="text-[11px] font-normal text-[#6A625A] ml-1.5">
                            · {o.pricingUnit}
                          </span>
                        ) : null}
                      </p>
                      {(Number(o.visitingCharge) > 0 ||
                        Number(o.serviceCharge) > 0 ||
                        Number(o.estimateMax) > Number(o.price)) && (
                        <p className="text-[11px] text-[#57524C] mt-1 font-mono tabular-nums">
                          Visit: {formatINR(o.visitingCharge || 0)} · Service:{' '}
                          {formatINR(o.serviceCharge || o.price)} · Est Range:{' '}
                          {formatINR(o.estimateMin || o.price)}–{formatINR(o.estimateMax || o.price)}
                        </p>
                      )}
                      {Array.isArray(o.costItems) && o.costItems.length > 0 && (
                        <div className="mt-1.5 flex flex-wrap gap-1.5">
                          {o.costItems.map((ci, idx) => (
                            <span
                              key={`${o.offeringId}-ci-${idx}`}
                              className="px-2 py-0.5 text-[10px] bg-[#FAF9F7] border border-[#E7E3DC] text-[#4A453F]"
                            >
                              {ci.label}: {ci.amount === 0 ? '₹0 (Free)' : formatINR(ci.amount)}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleStartEditOffering(o)}
                        className="min-h-[38px] px-3 border border-[#DCD5CA] hover:border-[#171514] text-xs font-medium text-[#171514] inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" /> Edit
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          const nextStock = await increaseServiceOfferingStock(o, 1);
                          onNotify(`Restocked "${o.title}" — stock is now ${nextStock}.`);
                        }}
                        className="min-h-[38px] px-3 border border-[#DCD5CA] hover:border-[#171514] text-xs font-mono font-semibold text-[#171514] cursor-pointer"
                      >
                        +1 Stock
                      </button>
                      <button
                        type="button"
                        onClick={() => void toggleServiceOfferingStatus(o)}
                        className="min-h-[38px] px-3 border border-[#DCD5CA] hover:border-[#171514] text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        {o.status === 'active' ? (
                          <>
                            <Pause className="w-3.5 h-3.5" /> Pause
                          </>
                        ) : (
                          <>
                            <Play className="w-3.5 h-3.5" /> Activate
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        disabled={isOutOfStock}
                        title={
                          isOutOfStock
                            ? 'Already Out of Stock'
                            : 'Mark Out of Stock (keeps service visible in catalog)'
                        }
                        aria-label={`Mark ${o.title} out of stock`}
                        onClick={async () => {
                          await markServiceOfferingOutOfStock(o.offeringId);
                          onNotify(
                            `Marked "${o.title}" as Out of Stock. Add it again or tap +1 Stock anytime to restock.`
                          );
                        }}
                        className="min-h-[38px] px-3 border border-[#DCD5CA] hover:border-red-700 text-xs font-medium text-[#57524C] hover:text-red-700 inline-flex items-center gap-1 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </article>
                );
              })
            )}
          </div>
          </div>
        </section>
      )}

      {/* TAB: DELIVERY BOY DESK (Accessible directly as Service Supplier after Gov Proof KYC) */}
      {activeTab === 'delivery' && (
        <section className="space-y-6">
          {!hasValidSupplierKyc ? (
            <GovernmentProofSection
              vendorRole="service_supplier"
              businessName={providerProfile.businessName}
              defaultLegalName={providerProfile.ownerName}
              kycRecord={supplierKyc}
              loading={loadingKyc}
              onSubmitted={(rec) => {
                setSupplierKyc(rec);
                void loadDeliveryDispatches();
              }}
              onNotify={onNotify}
            />
          ) : (
            <EmployeeDeliveryDesk
              dispatches={deliveryDispatches}
              marketplaceOrders={[]}
              loading={loadingDeliveries}
              onRefresh={loadDeliveryDispatches}
              onDispatchUpdated={(updated) =>
                setDeliveryDispatches((prev) =>
                  prev.map((d) => (d.dispatchId === updated.dispatchId ? updated : d))
                )
              }
              onNotify={onNotify}
            />
          )}
        </section>
      )}

      {/* TAB 4: COVERAGE & PROFILE + GOVERNMENT PROOF KYC */}
      {activeTab === 'profile' && (
        <div className="space-y-6 max-w-3xl">
          <GovernmentProofSection
            vendorRole="service_supplier"
            businessName={providerProfile.businessName}
            defaultLegalName={providerProfile.ownerName}
            kycRecord={supplierKyc}
            loading={loadingKyc}
            onSubmitted={(rec) => setSupplierKyc(rec)}
            onNotify={onNotify}
          />
        <form
          onSubmit={(e) => void handleSaveProfile(e)}
          className="bg-white border border-[#E7E3DC] p-6 sm:p-8 space-y-5"
        >
          <h2 className="font-editorial text-2xl font-semibold text-[#171514]">
            Update Coverage Zone &amp; Categories
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#4A453F] mb-1">Business Name</label>
              <input
                type="text"
                required
                value={businessName}
                onChange={(e) => setBusinessName(e.target.value)}
                className="w-full min-h-[42px] px-3 border border-[#DCD5CA] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#4A453F] mb-1">Owner Name</label>
              <input
                type="text"
                required
                value={ownerName}
                onChange={(e) => setOwnerName(e.target.value)}
                className="w-full min-h-[42px] px-3 border border-[#DCD5CA] text-sm"
              />
            </div>
          </div>

          <div>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-2">
              <label className="block text-xs font-medium text-[#4A453F]">
                Active Service Categories ({selectedCategories.length}/10 selected)
              </label>
              <AutocompleteInput
                wrapperClassName="w-full sm:w-64"
                value={categoryFilter}
                onChange={(val) => setCategoryFilter(val)}
                onSelectOption={(opt) => {
                  const matched = VALID_SERVICE_CATEGORIES.find((c) => c === opt.value);
                  if (matched && !selectedCategories.includes(matched)) {
                    toggleCategory(matched);
                  }
                  setCategoryFilter('');
                }}
                suggestions={supplierSuggestions.categories}
                maxVisible={12}
                leftIcon={<Search className="w-3.5 h-3.5 text-[#7A7168]" />}
                placeholder="Type to filter or add service..."
                className="w-full min-h-[34px] pl-8 pr-2.5 border border-[#DCD5CA] text-xs bg-[#FAF9F7]"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-[320px] overflow-y-auto pr-1">
              {filteredCategoryTiles.map((tile) => {
                const active = selectedCategories.includes(tile.id);
                return (
                  <button
                    key={tile.id}
                    type="button"
                    onClick={() => toggleCategory(tile.id)}
                    className={`min-h-[48px] p-2 rounded-lg text-left border flex items-center justify-between gap-2 text-xs font-medium cursor-pointer ${
                      active
                        ? 'bg-[#171514] text-white border-[#171514]'
                        : 'bg-[#FAF9F7] text-[#171514] border-[#E7E3DC] hover:border-[#171514]'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      <div className="w-9 h-9 rounded-md overflow-hidden shrink-0 border border-black/10 bg-white">
                        <SmartImage
                          src={tile.thumbnailUrl}
                          fallbackSrc={tile.thumbnailFallbackUrl}
                          alt={tile.shortTitle}
                          fallbackLabel={tile.shortTitle}
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <span className="truncate">{tile.id}</span>
                    </div>
                    {active && <Check className="w-4 h-4 shrink-0 text-emerald-400" />}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#4A453F] mb-1">City</label>
              <AutocompleteInput
                required
                value={city}
                onChange={(val) => {
                  setCity(val);
                  clearStaleCoords();
                }}
                suggestions={supplierSuggestions.cities}
                className="w-full min-h-[42px] px-3 border border-[#DCD5CA] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#4A453F] mb-1">Area</label>
              <AutocompleteInput
                required
                value={areaName}
                onChange={(val) => {
                  setAreaName(val);
                  clearStaleCoords();
                }}
                suggestions={supplierSuggestions.areas}
                className="w-full min-h-[42px] px-3 border border-[#DCD5CA] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#4A453F] mb-1">PIN Code</label>
              <AutocompleteInput
                required
                value={postalCode}
                onChange={(val) => {
                  setPostalCode(val);
                  clearStaleCoords();
                }}
                suggestions={supplierSuggestions.postalCodes}
                className="w-full min-h-[42px] px-3 border border-[#DCD5CA] text-sm font-mono tabular-nums"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
            <div>
              <label className="block text-xs font-medium text-[#4A453F] mb-1">
                Alert Radius (km)
              </label>
              <select
                value={radiusKm}
                onChange={(e) => setRadiusKm(Number(e.target.value))}
                className="w-full min-h-[42px] px-3 border border-[#DCD5CA] bg-white text-sm font-mono"
              >
                {[5, 10, 15, 25, 40].map((km) => (
                  <option key={km} value={km}>
                    {km} km
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#4A453F] mb-1">
                Experience (Years)
              </label>
              <input
                type="number"
                min={0}
                max={60}
                value={experienceYears}
                onChange={(e) => setExperienceYears(Number(e.target.value))}
                className="w-full min-h-[42px] px-3 border border-[#DCD5CA] text-sm font-mono"
              />
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void handlePinEnteredLocation()}
                disabled={locatingGps || (!city.trim() && !areaName.trim() && !postalCode.trim())}
                className="flex-1 min-h-[42px] px-3 border border-[#171514] text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <MapPin className="w-3.5 h-3.5 text-[#9E1B32]" />
                <span>Pin City</span>
              </button>
              <button
                type="button"
                onClick={handleDetectGps}
                disabled={locatingGps}
                className="min-h-[42px] px-3 border border-[#DCD5CA] hover:border-[#171514] text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <LocateFixed className="w-3.5 h-3.5 text-[#9E1B32]" />
                <span>GPS</span>
              </button>
            </div>
          </div>

          {profileError && (
            <p className="text-xs text-red-700 bg-red-50 border border-red-200 p-3">
              {profileError}
            </p>
          )}

          <button
            type="submit"
            disabled={savingProfile}
            className="gloss-btn min-h-[44px] px-6 bg-[#9E1B32] hover:bg-[#7D1427] text-white text-sm font-medium cursor-pointer"
          >
            {savingProfile ? 'Saving...' : 'Save Coverage Settings'}
          </button>
        </form>
        </div>
      )}

      <AddWithAgentModal
        open={showAgentModal}
        mode="service"
        context={{
          businessName: providerProfile.businessName,
          categories: providerProfile.categories,
          city: providerProfile.city,
        }}
        onClose={() => setShowAgentModal(false)}
        onApplyDraft={(draft) => handleApplyAgentDraft(draft as ServiceAgentDraft)}
        onPublishDraft={(draft) => handlePublishAgentService(draft as ServiceAgentDraft)}
      />
      </div>
    </main>
  );
}
