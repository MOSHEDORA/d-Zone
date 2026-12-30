import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Bell,
  Bike,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Droplet,
  HandHeart,
  HeartHandshake,
  MapPin,
  Phone,
  Plus,
  ShieldCheck,
  Shirt,
  Sparkles,
  Stethoscope,
  Users,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { subscribeRealtimeTopic, type User } from '../lib/firebase';
import {
  BLOOD_GROUPS,
  canDonateTo,
  createVolunteerRequest,
  fetchMyCommitments,
  fetchMyVolunteerProfile,
  fetchRequestCommitments,
  fetchVolunteerDirectory,
  fetchVolunteerNotifications,
  fetchVolunteerRequests,
  fetchVolunteerStats,
  joinVolunteerRequest,
  markAllVolunteerNotificationsRead,
  saveMyVolunteerProfile,
  updateNotificationStatus,
  updateVolunteerAvailability,
  updateVolunteerRequestStatus,
  withdrawVolunteerRequest,
  type VolunteerCommitment,
  type VolunteerNotification,
  type VolunteerProfile,
  type VolunteerRequest,
  type VolunteerRequestType,
  type VolunteerStats,
} from '../lib/volunteerClient';
import { playServiceAlertChime } from '../lib/serviceEngine';
import type { UserProfile } from '../types';

type VolunteerTab = 'drives' | 'notifications' | 'register' | 'post' | 'directory' | 'my_helps';

interface VolunteerViewProps {
  firebaseUser: User | null;
  userProfile: UserProfile | null;
  onOpenAuth: () => void;
  onNotify: (msg: string) => void;
  onUnreadCountChange?: (count: number) => void;
}

const REQUEST_TYPE_META: Record<
  VolunteerRequestType,
  { label: string; shortLabel: string; color: string; bg: string; border: string; icon: typeof Droplet; image: string }
> = {
  blood: {
    label: 'Blood Donation SOS',
    shortLabel: 'Blood',
    color: 'text-[#BE123C]',
    bg: 'bg-[#FFF1F2]',
    border: 'border-[#FECDD3]',
    icon: Droplet,
    image: '/assets/volunteer/blood-drive.jpg',
  },
  food_donation: {
    label: 'Surplus Food Pickup',
    shortLabel: 'Give Food',
    color: 'text-[#C2410C]',
    bg: 'bg-[#FFF7ED]',
    border: 'border-[#FED7AA]',
    icon: UtensilsCrossed,
    image: '/assets/volunteer/food-share.jpg',
  },
  food_distribution: {
    label: 'Food Distribution Drive',
    shortLabel: 'Distribute',
    color: 'text-[#047857]',
    bg: 'bg-[#ECFDF5]',
    border: 'border-[#A7F3D0]',
    icon: HeartHandshake,
    image: '/assets/volunteer/food-share.jpg',
  },
  clothes: {
    label: 'Clothes & Blankets',
    shortLabel: 'Clothes',
    color: 'text-[#0369A1]',
    bg: 'bg-[#F0F9FF]',
    border: 'border-[#BAE6FD]',
    icon: Shirt,
    image: '/assets/volunteer/community-help.jpg',
  },
  medical_aid: {
    label: 'Medical & First-Aid',
    shortLabel: 'Medical',
    color: 'text-[#6D28D9]',
    bg: 'bg-[#F5F3FF]',
    border: 'border-[#DDD6FE]',
    icon: Stethoscope,
    image: '/assets/volunteer/blood-drive.jpg',
  },
  shelter_drive: {
    label: 'Shelter & Relief Help',
    shortLabel: 'Shelter',
    color: 'text-[#B45309]',
    bg: 'bg-[#FFFBEB]',
    border: 'border-[#FDE68A]',
    icon: HandHeart,
    image: '/assets/volunteer/community-help.jpg',
  },
};

export function VolunteerView({
  firebaseUser,
  userProfile,
  onOpenAuth,
  onNotify,
  onUnreadCountChange,
}: VolunteerViewProps) {
  const [tab, setTab] = useState<VolunteerTab>('drives');
  const [stats, setStats] = useState<VolunteerStats | null>(null);
  const [requests, setRequests] = useState<VolunteerRequest[]>([]);
  const [directory, setDirectory] = useState<VolunteerProfile[]>([]);
  const [myProfile, setMyProfile] = useState<VolunteerProfile | null>(null);
  const [notifications, setNotifications] = useState<VolunteerNotification[]>([]);
  const [myCommitments, setMyCommitments] = useState<{ commitment: VolunteerCommitment; request?: VolunteerRequest }[]>([]);
  const [loading, setLoading] = useState(true);
  const prevUnreadIdsRef = useRef<Set<string>>(new Set());

  // Filters
  const [typeFilter, setTypeFilter] = useState('all');
  const [cityFilter, setCityFilter] = useState('All');
  const [bloodFilter, setBloodFilter] = useState('ALL');
  const [dirBloodFilter, setDirBloodFilter] = useState('ALL');
  const [dirRoleFilter, setDirRoleFilter] = useState('all');
  const [dirAvailOnly, setDirAvailOnly] = useState(true);

  // Join modal
  const [joinTarget, setJoinTarget] = useState<VolunteerRequest | null>(null);
  const [joinNote, setJoinNote] = useState('');
  const [joinPhone, setJoinPhone] = useState('');
  const [joining, setJoining] = useState(false);

  // Roster modal
  const [rosterTarget, setRosterTarget] = useState<VolunteerRequest | null>(null);
  const [rosterList, setRosterList] = useState<VolunteerCommitment[]>([]);

  // Registration form state
  const [regName, setRegName] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regCity, setRegCity] = useState('Hyderabad');
  const [regArea, setRegArea] = useState('');
  const [regPincode, setRegPincode] = useState('');
  const [regBloodGroup, setRegBloodGroup] = useState('O+');
  const [regWillingBlood, setRegWillingBlood] = useState(true);
  const [regLastDonation, setRegLastDonation] = useState('');
  const [regAge, setRegAge] = useState('');
  const [regWeight, setRegWeight] = useState('');
  const [regFoodDonate, setRegFoodDonate] = useState(true);
  const [regFoodDistribute, setRegFoodDistribute] = useState(true);
  const [regClothes, setRegClothes] = useState(false);
  const [regMedical, setRegMedical] = useState(false);
  const [regTransport, setRegTransport] = useState(false);
  const [regShelter, setRegShelter] = useState(false);
  const [regHasVehicle, setRegHasVehicle] = useState(false);
  const [regVehicleType, setRegVehicleType] = useState('Two-Wheeler');
  const [regAvailability, setRegAvailability] = useState<'available' | 'weekends' | 'busy'>('available');
  const [regSlot, setRegSlot] = useState('Anytime');
  const [regNotifyBlood, setRegNotifyBlood] = useState(true);
  const [regNotifyFood, setRegNotifyFood] = useState(true);
  const [regNotifyDrives, setRegNotifyDrives] = useState(true);
  const [regBio, setRegBio] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  // New request / donation form state
  const [reqType, setReqType] = useState<VolunteerRequestType>('food_donation');
  const [reqTitle, setReqTitle] = useState('');
  const [reqDesc, setReqDesc] = useState('');
  const [reqUrgency, setReqUrgency] = useState<'critical' | 'urgent' | 'normal'>('urgent');
  const [reqCity, setReqCity] = useState('Hyderabad');
  const [reqArea, setReqArea] = useState('');
  const [reqAddress, setReqAddress] = useState('');
  const [reqPhone, setReqPhone] = useState('');
  const [reqBloodGroup, setReqBloodGroup] = useState('O-');
  const [reqUnits, setReqUnits] = useState('2');
  const [reqHospital, setReqHospital] = useState('');
  const [reqFoodType, setReqFoodType] = useState('Cooked Meals');
  const [reqDietary, setReqDietary] = useState('Pure Veg');
  const [reqQtyLabel, setReqQtyLabel] = useState('');
  const [reqMealsCount, setReqMealsCount] = useState('30');
  const [reqNeedsHelpers, setReqNeedsHelpers] = useState(true);
  const [reqHelpersNeeded, setReqHelpersNeeded] = useState('3');
  const [reqDate, setReqDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [reqTime, setReqTime] = useState('Within 3 hours');
  const [postingReq, setPostingReq] = useState(false);

  const uid = firebaseUser?.uid || null;
  const userName = userProfile?.displayName || firebaseUser?.displayName || firebaseUser?.email?.split('@')[0] || 'Member';

  const hydrateProfileForm = useCallback((p: VolunteerProfile | null) => {
    if (p) {
      setRegName(p.fullName || userName);
      setRegPhone(p.phone || userProfile?.phone || '');
      setRegCity(p.city || userProfile?.city || 'Hyderabad');
      setRegArea(p.area || '');
      setRegPincode(p.pincode || userProfile?.postalCode || '');
      setRegBloodGroup(p.bloodGroup && p.bloodGroup !== 'Unknown' ? p.bloodGroup : 'O+');
      setRegWillingBlood(p.willingBloodDonate);
      setRegLastDonation(p.lastBloodDonationDate || '');
      setRegAge(p.age ? String(p.age) : '');
      setRegWeight(p.weightKg ? String(p.weightKg) : '');
      setRegFoodDonate(p.willingFoodDonate);
      setRegFoodDistribute(p.willingFoodDistribute);
      setRegClothes(p.willingClothesDonate);
      setRegMedical(p.willingMedicineHelp);
      setRegTransport(p.willingTransportHelp);
      setRegShelter(p.willingShelterHelp);
      setRegHasVehicle(p.hasVehicle);
      setRegVehicleType(p.vehicleType || 'Two-Wheeler');
      setRegAvailability(p.availabilityStatus || 'available');
      setRegSlot(p.preferredTimeSlot || 'Anytime');
      setRegNotifyBlood(p.notifyBlood);
      setRegNotifyFood(p.notifyFood);
      setRegNotifyDrives(p.notifyDrives);
      setRegBio(p.bio || '');
    } else {
      setRegName(userName);
      setRegPhone(userProfile?.phone || '');
      setRegCity(userProfile?.city || 'Hyderabad');
      setRegPincode(userProfile?.postalCode || '');
    }
  }, [userName, userProfile]);

  const loadPublicData = useCallback(async () => {
    setLoading(true);
    try {
      const [s, reqs, dir] = await Promise.all([
        fetchVolunteerStats(),
        fetchVolunteerRequests({
          type: typeFilter,
          city: cityFilter,
          bloodGroup: bloodFilter,
        }),
        fetchVolunteerDirectory({
          bloodGroup: dirBloodFilter,
          role: dirRoleFilter,
          availableOnly: dirAvailOnly,
        }),
      ]);
      setStats(s);
      setRequests(reqs);
      setDirectory(dir);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to load volunteer drives.');
    } finally {
      setLoading(false);
    }
  }, [typeFilter, cityFilter, bloodFilter, dirBloodFilter, dirRoleFilter, dirAvailOnly, onNotify]);

  const loadPrivateData = useCallback(async () => {
    if (!uid) {
      setMyProfile(null);
      setNotifications([]);
      setMyCommitments([]);
      onUnreadCountChange?.(0);
      return;
    }
    try {
      const [prof, notifs, commits] = await Promise.all([
        fetchMyVolunteerProfile(),
        fetchVolunteerNotifications(),
        fetchMyCommitments(),
      ]);
      setMyProfile(prof);
      hydrateProfileForm(prof);
      setNotifications(notifs);
      setMyCommitments(commits);

      const unreadList = notifs.filter((n) => n.status === 'unread');
      onUnreadCountChange?.(unreadList.length);

      // Alert chime for brand-new urgent notifications
      const newUrgent = unreadList.find((n) => !prevUnreadIdsRef.current.has(n.notificationId));
      if (newUrgent && prevUnreadIdsRef.current.size > 0) {
        playServiceAlertChime();
        if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
          try {
            new Notification(`D-Zone Care Alert: ${newUrgent.title}`, {
              body: newUrgent.message,
              tag: `dzone-vol-${newUrgent.notificationId}`,
            });
          } catch {
            // ignore notification errors
          }
        }
        onNotify(`New Volunteer Alert: ${newUrgent.title}`);
      }
      prevUnreadIdsRef.current = new Set(unreadList.map((n) => n.notificationId));
    } catch {
      // ignore transient error
    }
  }, [uid, hydrateProfileForm, onUnreadCountChange, onNotify]);

  useEffect(() => {
    void loadPublicData();
  }, [loadPublicData]);

  useEffect(() => {
    void loadPrivateData();
  }, [loadPrivateData]);

  useEffect(() => {
    return subscribeRealtimeTopic(
      ['volunteer'],
      () => {
        void loadPublicData();
        if (uid) void loadPrivateData();
      },
      15000
    );
  }, [loadPublicData, loadPrivateData, uid]);

  const unreadCount = useMemo(
    () => notifications.filter((n) => n.status === 'unread').length,
    [notifications]
  );

  const cities = useMemo(() => {
    const s = new Set<string>(['Hyderabad', 'Bengaluru']);
    requests.forEach((r) => r.city && s.add(r.city));
    directory.forEach((d) => d.city && s.add(d.city));
    return Array.from(s).sort();
  }, [requests, directory]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uid) {
      onOpenAuth();
      return;
    }
    if (!regName.trim() || !regCity.trim()) {
      onNotify('Please enter your name and city.');
      return;
    }
    setSavingProfile(true);
    try {
      const saved = await saveMyVolunteerProfile({
        fullName: regName.trim(),
        phone: regPhone.trim(),
        city: regCity.trim(),
        area: regArea.trim(),
        pincode: regPincode.trim(),
        bloodGroup: regBloodGroup,
        willingBloodDonate: regWillingBlood,
        lastBloodDonationDate: regLastDonation,
        age: regAge ? Number(regAge) : null,
        weightKg: regWeight ? Number(regWeight) : null,
        willingFoodDonate: regFoodDonate,
        willingFoodDistribute: regFoodDistribute,
        willingClothesDonate: regClothes,
        willingMedicineHelp: regMedical,
        willingTransportHelp: regTransport,
        willingShelterHelp: regShelter,
        hasVehicle: regHasVehicle,
        vehicleType: regHasVehicle ? regVehicleType : 'None',
        availabilityStatus: regAvailability,
        preferredTimeSlot: regSlot,
        notifyBlood: regNotifyBlood,
        notifyFood: regNotifyFood,
        notifyDrives: regNotifyDrives,
        bio: regBio.trim(),
      });
      setMyProfile(saved);
      onNotify('Thank you! Your volunteer & donor profile is live. Matching alerts are enabled.');
      await Promise.all([loadPublicData(), loadPrivateData()]);
      setTab('notifications');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to save volunteer profile.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleQuickAvailability = async (status: 'available' | 'weekends' | 'busy') => {
    if (!uid) {
      onOpenAuth();
      return;
    }
    if (!myProfile) {
      setTab('register');
      onNotify('Register your blood group & helping roles first to turn on live alerts.');
      return;
    }
    try {
      const updated = await updateVolunteerAvailability(status);
      setMyProfile(updated);
      setRegAvailability(updated.availabilityStatus);
      onNotify(`Availability updated to "${status}".`);
      void loadPublicData();
      void loadPrivateData();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not update availability.');
    }
  };

  const handlePostRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uid) {
      onOpenAuth();
      return;
    }
    if (!reqTitle.trim() || !reqCity.trim()) {
      onNotify('Please provide a title and city.');
      return;
    }
    setPostingReq(true);
    try {
      const meta = REQUEST_TYPE_META[reqType];
      const created = await createVolunteerRequest({
        requestType: reqType,
        title: reqTitle.trim(),
        description: reqDesc.trim() || `${meta.label} in ${reqArea || reqCity}.`,
        creatorName: myProfile?.fullName || userName,
        contactPhone: reqPhone.trim() || myProfile?.phone || userProfile?.phone || '',
        urgency: reqUrgency,
        city: reqCity.trim(),
        area: reqArea.trim(),
        address: reqAddress.trim(),
        bloodGroupNeeded: reqType === 'blood' ? reqBloodGroup : '',
        unitsNeeded: reqType === 'blood' ? Number(reqUnits) || 1 : 0,
        hospitalName: reqType === 'blood' ? reqHospital.trim() : '',
        foodType: reqType.startsWith('food') ? reqFoodType : '',
        dietaryType: reqType.startsWith('food') ? reqDietary : '',
        quantityLabel: reqQtyLabel.trim() || (reqType.startsWith('food') ? `${reqMealsCount} Meals` : ''),
        mealsCount: reqType.startsWith('food') ? Number(reqMealsCount) || 0 : 0,
        needsDistributionHelpers: reqNeedsHelpers,
        helpersNeeded: Number(reqHelpersNeeded) || 2,
        eventDate: reqDate,
        eventTime: reqTime,
        imageUrl: meta.image,
      });
      onNotify(
        created.notifiedCount > 0
          ? `Request posted! Notified ${created.notifiedCount} matching available volunteer(s) instantly.`
          : 'Request posted live on Volunteer Hub! Available helpers can join right away.'
      );
      setReqTitle('');
      setReqDesc('');
      setReqAddress('');
      setReqHospital('');
      setReqQtyLabel('');
      setTab('drives');
      await Promise.all([loadPublicData(), loadPrivateData()]);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to post request.');
    } finally {
      setPostingReq(false);
    }
  };

  const openJoinModal = (req: VolunteerRequest) => {
    if (!uid) {
      onOpenAuth();
      onNotify('Sign in to join drives and receive notifications.');
      return;
    }
    setJoinTarget(req);
    setJoinPhone(myProfile?.phone || userProfile?.phone || '');
    setJoinNote(
      req.requestType === 'blood'
        ? `I am ${myProfile?.bloodGroup && myProfile.bloodGroup !== 'Unknown' ? myProfile.bloodGroup : 'available'} and ready to donate blood.`
        : req.requestType.startsWith('food')
          ? myProfile?.hasVehicle
            ? `Can pick up and help distribute using my ${myProfile.vehicleType}.`
            : 'Available to help pack and distribute meals.'
          : 'Count me in to help!'
    );
  };

  const confirmJoin = async () => {
    if (!joinTarget || !uid) return;
    setJoining(true);
    try {
      await joinVolunteerRequest(joinTarget.requestId, {
        volunteerName: myProfile?.fullName || userName,
        volunteerPhone: joinPhone.trim(),
        volunteerBloodGroup: myProfile?.bloodGroup || '',
        roleNote: joinNote.trim(),
      });
      onNotify(`You joined "${joinTarget.title}"! Thank you for helping.`);
      setJoinTarget(null);
      await Promise.all([loadPublicData(), loadPrivateData()]);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not join right now.');
    } finally {
      setJoining(false);
    }
  };

  const handleWithdraw = async (req: VolunteerRequest) => {
    try {
      await withdrawVolunteerRequest(req.requestId);
      onNotify('You withdrew from this request.');
      await Promise.all([loadPublicData(), loadPrivateData()]);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to withdraw.');
    }
  };

  const openRoster = async (req: VolunteerRequest) => {
    setRosterTarget(req);
    try {
      const list = await fetchRequestCommitments(req.requestId);
      setRosterList(list);
    } catch {
      setRosterList([]);
    }
  };

  const handleMarkFulfilled = async (req: VolunteerRequest) => {
    try {
      await updateVolunteerRequestStatus(req.requestId, 'fulfilled');
      onNotify('Marked fulfilled! Thank-you impact credits awarded to joined helpers.');
      await Promise.all([loadPublicData(), loadPrivateData()]);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not update request.');
    }
  };

  const handleNotifJoin = async (n: VolunteerNotification) => {
    const req = requests.find((r) => r.requestId === n.requestId);
    if (req) {
      openJoinModal(req);
    } else {
      await joinVolunteerRequest(n.requestId, {
        volunteerName: myProfile?.fullName || userName,
        volunteerPhone: myProfile?.phone || '',
        volunteerBloodGroup: myProfile?.bloodGroup || '',
        roleNote: 'Joining from notification alert!',
      });
      onNotify('Joined the request from your alert!');
      await Promise.all([loadPublicData(), loadPrivateData()]);
    }
  };

  const handleNotifDecline = async (n: VolunteerNotification) => {
    try {
      await updateNotificationStatus(n.notificationId, 'declined');
      onNotify('Alert dismissed — we’ll notify other available helpers.');
      void loadPrivateData();
    } catch {
      // ignore
    }
  };

  const requireAuthTab = (target: VolunteerTab) => {
    if (!uid) {
      onOpenAuth();
      onNotify('Sign in to register as a donor/helper and receive live alerts.');
      return;
    }
    setTab(target);
  };

  return (
    <div className="max-w-[1440px] mx-auto px-3 sm:px-6 lg:px-8 py-5 sm:py-7 space-y-6 pb-24 md:pb-12">
      {/* Hero Banner */}
      <section className="rounded-3xl bg-gradient-to-br from-[#881337] via-[#9F1239] to-[#BE123C] text-white p-5 sm:p-8 shadow-md relative overflow-hidden">
        <div className="absolute -right-14 -bottom-14 w-64 h-64 rounded-full bg-rose-300/15 blur-3xl pointer-events-none" />
        <div className="relative flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="max-w-2xl space-y-2">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/15 text-[11px] font-semibold tracking-wide">
              <HeartHandshake className="w-3.5 h-3.5" />
              <span>D-Zone Care &amp; Volunteer Hub · Separate from E-Commerce</span>
            </div>
            <h1 className="font-editorial text-3xl sm:text-5xl font-semibold leading-tight text-white">
              Donate Blood, Share Food, Help Neighbors
            </h1>
            <p className="text-sm text-rose-50/90 max-w-xl leading-relaxed">
              Register your blood group and food-distribution availability once. Whenever someone nearby needs urgent blood or helpers to distribute meals, available volunteers get notified instantly and can tap to join.
            </p>
          </div>

          <div className="space-y-3 shrink-0">
            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={() => requireAuthTab('register')}
                className="h-11 px-5 rounded-xl bg-white text-[#9F1239] hover:bg-rose-50 text-xs sm:text-sm font-bold inline-flex items-center gap-2 shadow-sm cursor-pointer"
              >
                <Droplet className="w-4 h-4" />
                {myProfile ? 'Update Donor Profile' : 'Register Blood & Help'}
              </button>
              <button
                type="button"
                onClick={() => requireAuthTab('post')}
                className="h-11 px-5 rounded-xl bg-white/15 hover:bg-white/25 border border-white/25 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
              >
                <Plus className="w-4 h-4" /> Post Need / Share Food
              </button>
            </div>

            {uid && myProfile && (
              <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-black/20 border border-white/15">
                {([
                  { id: 'available' as const, label: 'Available Now' },
                  { id: 'weekends' as const, label: 'Weekends' },
                  { id: 'busy' as const, label: 'Busy' },
                ]).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => void handleQuickAvailability(opt.id)}
                    className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                      myProfile.availabilityStatus === opt.id
                        ? 'bg-emerald-400 text-[#171514]'
                        : 'text-white/85 hover:bg-white/10'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Live Community Stats */}
        <div className="relative mt-6 pt-5 border-t border-white/15 grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="rounded-xl bg-white/10 px-4 py-2.5">
            <p className="text-xl sm:text-2xl font-mono font-bold tabular-nums">{stats?.bloodDonors ?? 0}</p>
            <p className="text-[11px] text-rose-100">Registered Blood Donors</p>
          </div>
          <div className="rounded-xl bg-white/10 px-4 py-2.5">
            <p className="text-xl sm:text-2xl font-mono font-bold tabular-nums">{stats?.foodHelpers ?? 0}</p>
            <p className="text-[11px] text-rose-100">Food &amp; Distribution Helpers</p>
          </div>
          <div className="rounded-xl bg-white/10 px-4 py-2.5">
            <p className="text-xl sm:text-2xl font-mono font-bold tabular-nums">{stats?.mealsShared ?? 0}</p>
            <p className="text-[11px] text-rose-100">Meals Shared / Scheduled</p>
          </div>
          <div className="rounded-xl bg-white/10 px-4 py-2.5">
            <p className="text-xl sm:text-2xl font-mono font-bold tabular-nums">{stats?.openRequests ?? 0}</p>
            <p className="text-[11px] text-rose-100">Active Needs &amp; Drives</p>
          </div>
        </div>
      </section>

      {/* DISTINCT CAUSE TILES (User explicitly asked for different tiles!) */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {[
          {
            type: 'blood' as const,
            title: 'Blood Donation',
            subtitle: 'Register blood group & answer urgent hospital SOS calls',
            badge: `${stats?.criticalBloodRequests ?? 0} Urgent`,
            bg: 'from-[#FFF1F2] to-white border-[#FECDD3] hover:border-[#BE123C]',
            iconBg: 'bg-[#BE123C] text-white',
            textColor: 'text-[#BE123C]',
            icon: Droplet,
          },
          {
            type: 'food_donation' as const,
            title: 'Donate Food',
            subtitle: 'Share extra cooked meals or dry rations for pickup',
            badge: 'Zero Waste',
            bg: 'from-[#FFF7ED] to-white border-[#FED7AA] hover:border-[#C2410C]',
            iconBg: 'bg-[#EA580C] text-white',
            textColor: 'text-[#C2410C]',
            icon: UtensilsCrossed,
          },
          {
            type: 'food_distribution' as const,
            title: 'Food Helpers',
            subtitle: 'Join drives to pack, carry & distribute meals nearby',
            badge: `${stats?.foodHelpers ?? 0} Ready`,
            bg: 'from-[#ECFDF5] to-white border-[#A7F3D0] hover:border-[#047857]',
            iconBg: 'bg-[#047857] text-white',
            textColor: 'text-[#047857]',
            icon: HeartHandshake,
          },
          {
            type: 'clothes' as const,
            title: 'Clothes & Relief',
            subtitle: 'Blankets, medicines, shelter support & community aid',
            badge: 'Open Drives',
            bg: 'from-[#F0F9FF] to-white border-[#BAE6FD] hover:border-[#0369A1]',
            iconBg: 'bg-[#0369A1] text-white',
            textColor: 'text-[#0369A1]',
            icon: Shirt,
          },
        ].map((tile) => {
          const Icon = tile.icon;
          const active = tab === 'drives' && typeFilter === tile.type;
          return (
            <button
              key={tile.type}
              type="button"
              onClick={() => {
                setTab('drives');
                setTypeFilter((prev) => (prev === tile.type ? 'all' : tile.type));
              }}
              className={`rounded-2xl border bg-gradient-to-br p-4 text-left transition-all shadow-xs hover:shadow-md cursor-pointer ${tile.bg} ${
                active ? 'ring-2 ring-[#171514]/20 scale-[1.01]' : ''
              }`}
            >
              <div className="flex items-start justify-between gap-2 mb-3">
                <span className={`w-10 h-10 rounded-xl inline-flex items-center justify-center shadow-xs ${tile.iconBg}`}>
                  <Icon className="w-5 h-5" />
                </span>
                <span className={`px-2 py-0.5 rounded-full bg-white text-[10px] font-bold border border-black/5 ${tile.textColor}`}>
                  {tile.badge}
                </span>
              </div>
              <h2 className="text-base font-bold text-[#171514] font-sans">{tile.title}</h2>
              <p className="text-xs text-[#57524C] mt-1 leading-relaxed">{tile.subtitle}</p>
            </button>
          );
        })}
      </section>

      {/* Sub-tabs Navigation */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
        {[
          { id: 'drives' as const, label: 'Live Requests & Drives', icon: Sparkles, count: requests.length },
          { id: 'notifications' as const, label: 'Alerts Inbox', icon: Bell, count: unreadCount },
          { id: 'register' as const, label: 'Donor Registration', icon: Droplet, count: 0 },
          { id: 'post' as const, label: 'Post Need / Share Food', icon: Plus, count: 0 },
          { id: 'directory' as const, label: 'Donors & Helpers', icon: Users, count: directory.length },
          { id: 'my_helps' as const, label: 'My Helps', icon: CheckCircle2, count: myCommitments.length },
        ].map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                if (item.id === 'drives' || item.id === 'directory') setTab(item.id);
                else requireAuthTab(item.id);
              }}
              className={`h-10 px-4 rounded-xl border text-xs sm:text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                active
                  ? 'bg-[#9F1239] text-white border-[#9F1239] shadow-xs'
                  : 'bg-white text-[#3F3A34] border-[#E5DED3] hover:border-[#9F1239]'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{item.label}</span>
              {item.count > 0 && (
                <span className={`min-w-[20px] h-5 px-1.5 rounded-full text-[10px] font-bold inline-flex items-center justify-center ${
                  active ? 'bg-white text-[#9F1239]' : item.id === 'notifications' ? 'bg-rose-600 text-white' : 'bg-rose-100 text-[#9F1239]'
                }`}>
                  {item.count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* LIVE REQUESTS & DRIVES TAB */}
      {tab === 'drives' && (
        <div className="space-y-4">
          <div className="bg-white rounded-2xl border border-[#E5DED3] p-3.5 flex flex-wrap gap-2.5 items-center justify-between">
            <div className="flex flex-wrap gap-2 items-center">
              <select
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value)}
                className="h-9 px-3 rounded-lg border border-[#DDD6CB] bg-[#FAF9F7] text-xs font-semibold"
              >
                <option value="all">All Causes</option>
                <option value="blood">Blood Donation</option>
                <option value="food_donation">Surplus Food Pickup</option>
                <option value="food_distribution">Food Distribution Drive</option>
                <option value="clothes">Clothes &amp; Blankets</option>
                <option value="medical_aid">Medical &amp; First-Aid</option>
                <option value="shelter_drive">Shelter &amp; Relief</option>
              </select>
              <select
                value={cityFilter}
                onChange={(e) => setCityFilter(e.target.value)}
                className="h-9 px-3 rounded-lg border border-[#DDD6CB] bg-[#FAF9F7] text-xs font-semibold"
              >
                <option value="All">All Cities</option>
                {cities.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
              <select
                value={bloodFilter}
                onChange={(e) => setBloodFilter(e.target.value)}
                className="h-9 px-3 rounded-lg border border-[#DDD6CB] bg-[#FAF9F7] text-xs font-semibold"
              >
                <option value="ALL">Any Blood Group</option>
                {BLOOD_GROUPS.map((bg) => <option key={bg} value={bg}>{bg}</option>)}
              </select>
            </div>
            {(typeFilter !== 'all' || cityFilter !== 'All' || bloodFilter !== 'ALL') && (
              <button
                type="button"
                onClick={() => {
                  setTypeFilter('all');
                  setCityFilter('All');
                  setBloodFilter('ALL');
                }}
                className="text-xs font-semibold text-[#9F1239] hover:underline cursor-pointer"
              >
                Reset filters
              </button>
            )}
          </div>

          {loading ? (
            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
              {Array.from({ length: 3 }).map((_, i) => (
                <div key={i} className="h-72 rounded-2xl bg-white border border-[#E5DED3] animate-pulse" />
              ))}
            </div>
          ) : requests.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#D8D0C3] bg-white p-12 text-center space-y-2">
              <HeartHandshake className="w-8 h-8 mx-auto text-[#8B8379]" />
              <p className="text-base font-bold text-[#171514]">No active requests match these filters</p>
              <p className="text-xs text-[#6A625A]">Post a blood request, share extra food, or start a distribution drive.</p>
            </div>
          ) : (
            <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
              {requests.map((req) => {
                const meta = REQUEST_TYPE_META[req.requestType] || REQUEST_TYPE_META.food_donation;
                const Icon = meta.icon;
                const isCreator = uid === req.creatorId;
                const pct = Math.min(100, Math.round((req.helpersJoined / Math.max(1, req.helpersNeeded)) * 100));
                const userCompatible =
                  req.requestType === 'blood' &&
                  myProfile?.willingBloodDonate &&
                  canDonateTo(myProfile.bloodGroup, req.bloodGroupNeeded);

                return (
                  <article
                    key={req.requestId}
                    className={`bg-white rounded-2xl border overflow-hidden shadow-xs hover:shadow-md transition-all flex flex-col ${meta.border}`}
                  >
                    <div className="relative h-36 bg-[#F1ECE3] overflow-hidden">
                      <img
                        src={req.imageUrl || meta.image}
                        alt={req.title}
                        className="w-full h-full object-cover"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/65 via-black/15 to-transparent" />
                      <div className="absolute top-3 left-3 flex flex-wrap gap-1.5">
                        <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold inline-flex items-center gap-1 bg-white shadow-xs ${meta.color}`}>
                          <Icon className="w-3 h-3" /> {meta.label}
                        </span>
                        {req.urgency === 'critical' && (
                          <span className="px-2 py-0.5 rounded-full bg-red-600 text-white text-[10px] font-bold uppercase animate-pulse">
                            Critical SOS
                          </span>
                        )}
                        {req.urgency === 'urgent' && (
                          <span className="px-2 py-0.5 rounded-full bg-amber-500 text-white text-[10px] font-bold uppercase">
                            Urgent
                          </span>
                        )}
                      </div>
                      {req.requestType === 'blood' && req.bloodGroupNeeded && (
                        <div className="absolute bottom-3 right-3 px-3 py-1 rounded-xl bg-[#BE123C] text-white font-mono text-base font-bold shadow-md">
                          {req.bloodGroupNeeded}
                        </div>
                      )}
                      {req.quantityLabel && req.requestType !== 'blood' && (
                        <div className="absolute bottom-3 right-3 px-2.5 py-1 rounded-lg bg-white/95 text-[#171514] text-xs font-bold shadow-sm">
                          {req.quantityLabel}
                        </div>
                      )}
                    </div>

                    <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                      <div className="space-y-2">
                        {userCompatible && (
                          <div className="px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-bold inline-flex items-center gap-1">
                            <Check className="w-3.5 h-3.5" /> Your {myProfile?.bloodGroup} group matches!
                          </div>
                        )}
                        <h3 className="text-base font-bold text-[#171514] leading-snug">{req.title}</h3>
                        <p className="text-xs text-[#57524C] line-clamp-2 leading-relaxed">{req.description}</p>

                        <div className="space-y-1 pt-1 text-[11px] text-[#57524C]">
                          <p className="flex items-center gap-1.5">
                            <MapPin className="w-3.5 h-3.5 text-[#9F1239] shrink-0" />
                            <span className="truncate">
                              {req.hospitalName ? `${req.hospitalName}, ` : ''}
                              {req.area ? `${req.area}, ` : ''}{req.city}
                            </span>
                          </p>
                          {(req.eventDate || req.eventTime) && (
                            <p className="flex items-center gap-1.5">
                              <Clock className="w-3.5 h-3.5 text-[#8B8379] shrink-0" />
                              <span>{[req.eventDate, req.eventTime].filter(Boolean).join(' · ')}</span>
                            </p>
                          )}
                          {req.notifiedCount > 0 && (
                            <p className="flex items-center gap-1.5 text-[#047857] font-medium">
                              <Bell className="w-3.5 h-3.5 shrink-0" />
                              <span>{req.notifiedCount} available helper(s) alerted</span>
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="space-y-2.5 pt-2 border-t border-[#F0EAE0]">
                        <div>
                          <div className="flex justify-between text-[11px] font-semibold mb-1">
                            <span className="text-[#4A453F]">
                              {req.helpersJoined} of {req.helpersNeeded} joined
                            </span>
                            <button
                              type="button"
                              onClick={() => void openRoster(req)}
                              className="text-[#9F1239] hover:underline cursor-pointer"
                            >
                              View Helpers
                            </button>
                          </div>
                          <div className="h-2 rounded-full bg-[#EFEAE1] overflow-hidden">
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-[#9F1239] to-[#E11D48] transition-all"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>

                        <div className="flex gap-2">
                          {isCreator ? (
                            <button
                              type="button"
                              onClick={() => void handleMarkFulfilled(req)}
                              className="flex-1 h-9 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                            >
                              Mark Fulfilled
                            </button>
                          ) : req.hasJoined ? (
                            <button
                              type="button"
                              onClick={() => void handleWithdraw(req)}
                              className="flex-1 h-9 rounded-xl bg-emerald-50 border border-emerald-300 text-emerald-800 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" /> Joined (Tap to Leave)
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => openJoinModal(req)}
                              className="flex-1 h-9 rounded-xl bg-[#9F1239] hover:bg-[#881337] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                            >
                              <HeartHandshake className="w-3.5 h-3.5" />
                              {req.requestType === 'blood' ? 'I Can Donate' : 'I Can Help / Join'}
                            </button>
                          )}
                          {req.contactPhone && uid && (
                            <a
                              href={`tel:${req.contactPhone}`}
                              className="h-9 px-3 rounded-xl border border-[#DDD6CB] text-[#171514] hover:bg-[#FAF9F7] inline-flex items-center justify-center"
                              aria-label="Call coordinator"
                              title={req.contactPhone}
                            >
                              <Phone className="w-3.5 h-3.5" />
                            </a>
                          )}
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ALERTS / NOTIFICATIONS INBOX */}
      {tab === 'notifications' && uid && (
        <div className="space-y-4 max-w-4xl mx-auto">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-editorial text-2xl font-semibold text-[#171514]">
                Matched Volunteer Alerts ({unreadCount} unread)
              </h2>
              <p className="text-xs text-[#6A625A]">
                Triggered automatically based on your blood group, location, helping roles, and availability.
              </p>
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={async () => {
                  await markAllVolunteerNotificationsRead();
                  void loadPrivateData();
                }}
                className="h-9 px-3.5 rounded-xl border border-[#DDD6CB] bg-white text-xs font-semibold hover:border-[#171514] cursor-pointer"
              >
                Mark All Read
              </button>
            )}
          </div>

          {!myProfile && (
            <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs text-amber-900">
                <strong>Not registered yet!</strong> Register your blood group &amp; food-distribution availability to receive matching alerts.
              </div>
              <button
                type="button"
                onClick={() => setTab('register')}
                className="h-9 px-4 rounded-xl bg-amber-600 text-white text-xs font-bold cursor-pointer"
              >
                Register Now
              </button>
            </div>
          )}

          {notifications.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#D8D0C3] bg-white p-12 text-center space-y-2">
              <Bell className="w-8 h-8 mx-auto text-[#8B8379]" />
              <p className="text-sm font-bold text-[#171514]">No notifications yet</p>
              <p className="text-xs text-[#6A625A]">
                Keep your availability set to <strong>Available Now</strong> so urgent blood &amp; food distribution alerts reach you immediately.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {notifications.map((n) => (
                <div
                  key={n.notificationId}
                  className={`rounded-2xl border p-4 sm:p-5 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                    n.status === 'unread' ? 'border-[#BE123C] ring-1 ring-[#BE123C]/15' : 'border-[#E5DED3]'
                  }`}
                >
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      {n.urgency === 'critical' && (
                        <span className="px-2 py-0.5 rounded bg-red-600 text-white text-[10px] font-bold uppercase">
                          Critical
                        </span>
                      )}
                      {n.bloodGroupNeeded && (
                        <span className="px-2 py-0.5 rounded bg-rose-100 text-[#BE123C] font-mono text-[11px] font-bold">
                          {n.bloodGroupNeeded}
                        </span>
                      )}
                      <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 text-[10px] font-semibold">
                        {n.matchReason}
                      </span>
                      {n.status === 'joined' && (
                        <span className="px-2 py-0.5 rounded bg-emerald-600 text-white text-[10px] font-bold uppercase">
                          Joined
                        </span>
                      )}
                    </div>
                    <h3 className="text-sm sm:text-base font-bold text-[#171514]">{n.title}</h3>
                    <p className="text-xs text-[#57524C] leading-relaxed">{n.message}</p>
                  </div>
                  {n.status !== 'joined' && n.status !== 'declined' && (
                    <div className="flex gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => void handleNotifJoin(n)}
                        className="h-9 px-4 rounded-xl bg-[#9F1239] hover:bg-[#881337] text-white text-xs font-bold cursor-pointer whitespace-nowrap"
                      >
                        Join / Help
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleNotifDecline(n)}
                        className="h-9 px-3 rounded-xl border border-[#DDD6CB] text-xs font-semibold text-[#57524C] cursor-pointer whitespace-nowrap"
                      >
                        Not Available
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* REGISTER AS DONOR / HELPER TAB */}
      {tab === 'register' && uid && (
        <form onSubmit={handleSaveProfile} className="max-w-4xl mx-auto bg-white rounded-2xl border border-[#E5DED3] shadow-sm overflow-hidden">
          <div className="px-5 sm:px-7 py-5 bg-gradient-to-r from-[#9F1239] to-[#BE123C] text-white">
            <h2 className="font-editorial text-2xl sm:text-3xl font-semibold">
              Register Your Blood Group &amp; Volunteer Profile
            </h2>
            <p className="text-xs text-rose-100 mt-1">
              You control which alerts you receive and can switch availability to Busy anytime.
            </p>
          </div>

          <div className="p-5 sm:p-7 space-y-6">
            {/* Personal & Location */}
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#4A453F] mb-1">Full Name *</label>
                <input
                  type="text"
                  required
                  value={regName}
                  onChange={(e) => setRegName(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-[#DDD6CB] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#4A453F] mb-1">Phone Number *</label>
                <input
                  type="tel"
                  required
                  value={regPhone}
                  onChange={(e) => setRegPhone(e.target.value)}
                  placeholder="10-digit mobile"
                  className="w-full h-10 px-3 rounded-xl border border-[#DDD6CB] text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#4A453F] mb-1">City *</label>
                <input
                  type="text"
                  required
                  value={regCity}
                  onChange={(e) => setRegCity(e.target.value)}
                  placeholder="e.g. Hyderabad"
                  className="w-full h-10 px-3 rounded-xl border border-[#DDD6CB] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#4A453F] mb-1">Area / Locality</label>
                <input
                  type="text"
                  value={regArea}
                  onChange={(e) => setRegArea(e.target.value)}
                  placeholder="e.g. Madhapur"
                  className="w-full h-10 px-3 rounded-xl border border-[#DDD6CB] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#4A453F] mb-1">Pincode</label>
                <input
                  type="text"
                  value={regPincode}
                  onChange={(e) => setRegPincode(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-[#DDD6CB] text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#4A453F] mb-1">Availability</label>
                <select
                  value={regAvailability}
                  onChange={(e) => setRegAvailability(e.target.value as 'available' | 'weekends' | 'busy')}
                  className="w-full h-10 px-3 rounded-xl border border-[#DDD6CB] text-sm font-semibold"
                >
                  <option value="available">Available Now (Get Instant Alerts)</option>
                  <option value="weekends">Weekends Only</option>
                  <option value="busy">Busy / Pause Alerts</option>
                </select>
              </div>
            </div>

            {/* Blood Donation Section */}
            <div className="rounded-2xl bg-[#FFF1F2] border border-[#FECDD3] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-[#BE123C] flex items-center gap-1.5">
                    <Droplet className="w-4 h-4" /> Blood Donation Details
                  </h3>
                  <p className="text-[11px] text-rose-800">
                    Used strictly to notify you when compatible blood is urgently needed in your city.
                  </p>
                </div>
                <label className="inline-flex items-center gap-2 text-xs font-bold text-[#BE123C] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={regWillingBlood}
                    onChange={(e) => setRegWillingBlood(e.target.checked)}
                    className="w-4 h-4 accent-[#BE123C]"
                  />
                  <span>Willing to Donate Blood</span>
                </label>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#4A453F] mb-2">Select Your Blood Group</label>
                <div className="grid grid-cols-4 sm:grid-cols-8 gap-2">
                  {BLOOD_GROUPS.map((bg) => (
                    <button
                      key={bg}
                      type="button"
                      onClick={() => setRegBloodGroup(bg)}
                      className={`h-10 rounded-xl font-mono text-sm font-bold border transition-all cursor-pointer ${
                        regBloodGroup === bg
                          ? 'bg-[#BE123C] text-white border-[#BE123C] shadow-xs'
                          : 'bg-white text-[#171514] border-rose-200 hover:border-[#BE123C]'
                      }`}
                    >
                      {bg}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#4A453F] mb-1">Last Donation Date</label>
                  <input
                    type="date"
                    value={regLastDonation}
                    onChange={(e) => setRegLastDonation(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl border border-rose-200 bg-white text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#4A453F] mb-1">Age (18–65)</label>
                  <input
                    type="number"
                    min={18}
                    max={65}
                    value={regAge}
                    onChange={(e) => setRegAge(e.target.value)}
                    placeholder="e.g. 26"
                    className="w-full h-10 px-3 rounded-xl border border-rose-200 bg-white text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#4A453F] mb-1">Weight (kg, min 45)</label>
                  <input
                    type="number"
                    min={40}
                    max={200}
                    value={regWeight}
                    onChange={(e) => setRegWeight(e.target.value)}
                    placeholder="e.g. 64"
                    className="w-full h-10 px-3 rounded-xl border border-rose-200 bg-white text-xs font-mono"
                  />
                </div>
              </div>
            </div>

            {/* Helping Roles Tiles */}
            <div className="space-y-3">
              <h3 className="text-sm font-bold text-[#171514]">How Else Would You Like to Help?</h3>
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {[
                  { label: 'Giving / Donating Food', desc: 'Share surplus meals or dry rations', checked: regFoodDonate, set: setRegFoodDonate },
                  { label: 'Food Distribution Helper', desc: 'Pick up & hand out meals to people in need', checked: regFoodDistribute, set: setRegFoodDistribute },
                  { label: 'Clothes & Blankets', desc: 'Donate or sort clothing & relief kits', checked: regClothes, set: setRegClothes },
                  { label: 'Medical & First-Aid', desc: 'Support pharmacy/hospital runs', checked: regMedical, set: setRegMedical },
                  { label: 'Transport / Pickup Helper', desc: 'Move donation boxes across areas', checked: regTransport, set: setRegTransport },
                  { label: 'Shelter & Community Care', desc: 'Join weekend drives & elder care', checked: regShelter, set: setRegShelter },
                ].map((role) => (
                  <label
                    key={role.label}
                    className={`p-3.5 rounded-xl border cursor-pointer flex items-start gap-2.5 transition-colors ${
                      role.checked ? 'bg-[#ECFDF5] border-[#047857]' : 'bg-[#FAF9F7] border-[#E5DED3]'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={role.checked}
                      onChange={(e) => role.set(e.target.checked)}
                      className="mt-0.5 w-4 h-4 accent-[#047857]"
                    />
                    <div>
                      <p className="text-xs font-bold text-[#171514]">{role.label}</p>
                      <p className="text-[11px] text-[#57524C]">{role.desc}</p>
                    </div>
                  </label>
                ))}
              </div>
            </div>

            {/* Vehicle & Notification Preferences */}
            <div className="grid sm:grid-cols-2 gap-4 pt-2 border-t border-[#EFEAE1]">
              <div className="space-y-2">
                <label className="inline-flex items-center gap-2 text-xs font-bold text-[#171514] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={regHasVehicle}
                    onChange={(e) => setRegHasVehicle(e.target.checked)}
                    className="w-4 h-4 accent-[#047857]"
                  />
                  <Bike className="w-4 h-4 text-[#047857]" />
                  <span>I have a vehicle for pickups/distribution</span>
                </label>
                {regHasVehicle && (
                  <select
                    value={regVehicleType}
                    onChange={(e) => setRegVehicleType(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg border border-[#DDD6CB] text-xs"
                  >
                    <option>Two-Wheeler</option>
                    <option>Car</option>
                    <option>Van/Auto</option>
                  </select>
                )}
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#4A453F] mb-1">Preferred Time Slot</label>
                <select
                  value={regSlot}
                  onChange={(e) => setRegSlot(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg border border-[#DDD6CB] text-xs"
                >
                  <option>Anytime</option>
                  <option>Morning</option>
                  <option>Afternoon</option>
                  <option>Evening</option>
                  <option>Night Emergency</option>
                </select>
              </div>
            </div>

            <div className="flex flex-wrap gap-4 text-xs">
              <label className="inline-flex items-center gap-1.5 font-medium cursor-pointer">
                <input type="checkbox" checked={regNotifyBlood} onChange={(e) => setRegNotifyBlood(e.target.checked)} className="accent-[#BE123C]" />
                Blood emergency alerts
              </label>
              <label className="inline-flex items-center gap-1.5 font-medium cursor-pointer">
                <input type="checkbox" checked={regNotifyFood} onChange={(e) => setRegNotifyFood(e.target.checked)} className="accent-[#047857]" />
                Food pickup &amp; distribution alerts
              </label>
              <label className="inline-flex items-center gap-1.5 font-medium cursor-pointer">
                <input type="checkbox" checked={regNotifyDrives} onChange={(e) => setRegNotifyDrives(e.target.checked)} className="accent-[#0369A1]" />
                Community relief drive alerts
              </label>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#4A453F] mb-1">Short Note / How You Can Help</label>
              <textarea
                rows={2}
                value={regBio}
                onChange={(e) => setRegBio(e.target.value)}
                placeholder="e.g. Available near Hitech City after 6 PM for food distribution or emergency blood donation."
                className="w-full p-3 rounded-xl border border-[#DDD6CB] text-xs"
              />
            </div>

            <button
              type="submit"
              disabled={savingProfile}
              className="w-full sm:w-auto h-11 px-8 rounded-xl bg-[#9F1239] hover:bg-[#881337] text-white text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
            >
              <ShieldCheck className="w-4 h-4" />
              {savingProfile ? 'Saving Profile...' : 'Save Volunteer Profile & Enable Alerts'}
            </button>
          </div>
        </form>
      )}

      {/* POST NEED / SHARE FOOD TAB */}
      {tab === 'post' && uid && (
        <form onSubmit={handlePostRequest} className="max-w-4xl mx-auto bg-white rounded-2xl border border-[#E5DED3] shadow-sm p-5 sm:p-7 space-y-5">
          <div>
            <h2 className="font-editorial text-2xl sm:text-3xl font-semibold text-[#171514]">
              Post a Need, Share Surplus Food, or Start a Drive
            </h2>
            <p className="text-xs text-[#6A625A]">
              Matching available donors &amp; helpers in the same city will automatically get notified.
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
            {(Object.keys(REQUEST_TYPE_META) as VolunteerRequestType[]).map((t) => {
              const m = REQUEST_TYPE_META[t];
              const Icon = m.icon;
              const selected = reqType === t;
              return (
                <button
                  key={t}
                  type="button"
                  onClick={() => setReqType(t)}
                  className={`p-3 rounded-xl border text-center cursor-pointer transition-all ${
                    selected ? `${m.bg} ${m.border} ${m.color} ring-2 ring-current/25` : 'bg-[#FAF9F7] border-[#E5DED3] text-[#4A453F]'
                  }`}
                >
                  <Icon className="w-4 h-4 mx-auto mb-1" />
                  <span className="text-[11px] font-bold block">{m.shortLabel}</span>
                </button>
              );
            })}
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-[#4A453F] mb-1">Title *</label>
              <input
                type="text"
                required
                value={reqTitle}
                onChange={(e) => setReqTitle(e.target.value)}
                placeholder={
                  reqType === 'blood'
                    ? 'e.g. Urgent O- Blood Needed at Apollo Hospital'
                    : reqType === 'food_donation'
                      ? 'e.g. 40 Fresh Veg Meal Packets Ready for Pickup'
                      : 'e.g. Sunday Morning Breakfast Distribution Drive'
                }
                className="w-full h-11 px-3.5 rounded-xl border border-[#DDD6CB] text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#4A453F] mb-1">Urgency</label>
              <select
                value={reqUrgency}
                onChange={(e) => setReqUrgency(e.target.value as 'critical' | 'urgent' | 'normal')}
                className="w-full h-10 px-3 rounded-xl border border-[#DDD6CB] text-xs font-semibold"
              >
                <option value="critical">Critical SOS (Immediate)</option>
                <option value="urgent">Urgent (Today)</option>
                <option value="normal">Scheduled Drive</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#4A453F] mb-1">Contact Phone</label>
              <input
                type="tel"
                value={reqPhone}
                onChange={(e) => setReqPhone(e.target.value)}
                placeholder={myProfile?.phone || 'Coordinator phone'}
                className="w-full h-10 px-3 rounded-xl border border-[#DDD6CB] text-xs font-mono"
              />
            </div>

            {reqType === 'blood' && (
              <>
                <div>
                  <label className="block text-xs font-semibold text-[#BE123C] mb-1">Blood Group Needed</label>
                  <select
                    value={reqBloodGroup}
                    onChange={(e) => setReqBloodGroup(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl border border-rose-300 bg-rose-50 text-xs font-mono font-bold text-[#BE123C]"
                  >
                    {BLOOD_GROUPS.map((bg) => <option key={bg} value={bg}>{bg}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#4A453F] mb-1">Units Required</label>
                  <input
                    type="number"
                    min={1}
                    max={10}
                    value={reqUnits}
                    onChange={(e) => setReqUnits(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl border border-[#DDD6CB] text-xs font-mono"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-[#4A453F] mb-1">Hospital Name &amp; Blood Bank</label>
                  <input
                    type="text"
                    value={reqHospital}
                    onChange={(e) => setReqHospital(e.target.value)}
                    placeholder="e.g. Apollo Hospitals, Jubilee Hills"
                    className="w-full h-10 px-3 rounded-xl border border-[#DDD6CB] text-xs"
                  />
                </div>
              </>
            )}

            {(reqType === 'food_donation' || reqType === 'food_distribution') && (
              <>
                <div>
                  <label className="block text-xs font-semibold text-[#4A453F] mb-1">Food Type</label>
                  <select
                    value={reqFoodType}
                    onChange={(e) => setReqFoodType(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl border border-[#DDD6CB] text-xs"
                  >
                    <option>Cooked Meals</option>
                    <option>Dry Rations</option>
                    <option>Bakery &amp; Packaged</option>
                    <option>Fruits &amp; Produce</option>
                    <option>Water / Beverages</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#4A453F] mb-1">Dietary Type</label>
                  <select
                    value={reqDietary}
                    onChange={(e) => setReqDietary(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl border border-[#DDD6CB] text-xs"
                  >
                    <option>Pure Veg</option>
                    <option>Non-Veg</option>
                    <option>Both</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#4A453F] mb-1">Estimated Meals Count</label>
                  <input
                    type="number"
                    min={1}
                    value={reqMealsCount}
                    onChange={(e) => setReqMealsCount(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl border border-[#DDD6CB] text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#4A453F] mb-1">Quantity Label</label>
                  <input
                    type="text"
                    value={reqQtyLabel}
                    onChange={(e) => setReqQtyLabel(e.target.value)}
                    placeholder="e.g. 40 sealed meal boxes"
                    className="w-full h-10 px-3 rounded-xl border border-[#DDD6CB] text-xs"
                  />
                </div>
              </>
            )}

            <div>
              <label className="block text-xs font-semibold text-[#4A453F] mb-1">City *</label>
              <input
                type="text"
                required
                value={reqCity}
                onChange={(e) => setReqCity(e.target.value)}
                className="w-full h-10 px-3 rounded-xl border border-[#DDD6CB] text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#4A453F] mb-1">Area / Locality</label>
              <input
                type="text"
                value={reqArea}
                onChange={(e) => setReqArea(e.target.value)}
                placeholder="e.g. Banjara Hills"
                className="w-full h-10 px-3 rounded-xl border border-[#DDD6CB] text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#4A453F] mb-1">Date</label>
              <input
                type="date"
                value={reqDate}
                onChange={(e) => setReqDate(e.target.value)}
                className="w-full h-10 px-3 rounded-xl border border-[#DDD6CB] text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#4A453F] mb-1">Time / Deadline</label>
              <input
                type="text"
                value={reqTime}
                onChange={(e) => setReqTime(e.target.value)}
                placeholder="e.g. Before 7 PM / 8 AM – 10 AM"
                className="w-full h-10 px-3 rounded-xl border border-[#DDD6CB] text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#4A453F] mb-1">Helpers Needed</label>
              <input
                type="number"
                min={1}
                max={50}
                value={reqHelpersNeeded}
                onChange={(e) => setReqHelpersNeeded(e.target.value)}
                className="w-full h-10 px-3 rounded-xl border border-[#DDD6CB] text-xs font-mono"
              />
            </div>
            <div className="flex items-end pb-2">
              <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={reqNeedsHelpers}
                  onChange={(e) => setReqNeedsHelpers(e.target.checked)}
                  className="accent-[#047857]"
                />
                <span>Alert helpers to assist with pickup / distribution</span>
              </label>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-[#4A453F] mb-1">Details &amp; Pickup Instructions</label>
              <textarea
                rows={3}
                value={reqDesc}
                onChange={(e) => setReqDesc(e.target.value)}
                placeholder="Share clear address landmarks, patient/event note, and how helpers can coordinate..."
                className="w-full p-3 rounded-xl border border-[#DDD6CB] text-xs"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={postingReq}
            className="h-11 px-7 rounded-xl bg-[#9F1239] hover:bg-[#881337] text-white text-sm font-bold inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
          >
            <Bell className="w-4 h-4" />
            {postingReq ? 'Broadcasting Alerts...' : 'Post & Notify Available Volunteers'}
          </button>
        </form>
      )}

      {/* DONOR & HELPER DIRECTORY TAB */}
      {tab === 'directory' && (
        <div className="space-y-4">
          <div className="bg-white rounded-2xl border border-[#E5DED3] p-3.5 flex flex-wrap gap-2.5 items-center">
            <select
              value={dirBloodFilter}
              onChange={(e) => setDirBloodFilter(e.target.value)}
              className="h-9 px-3 rounded-lg border border-[#DDD6CB] bg-[#FAF9F7] text-xs font-semibold"
            >
              <option value="ALL">All Blood Groups</option>
              {BLOOD_GROUPS.map((bg) => (
                <option key={bg} value={bg}>Compatible with {bg}</option>
              ))}
            </select>
            <select
              value={dirRoleFilter}
              onChange={(e) => setDirRoleFilter(e.target.value)}
              className="h-9 px-3 rounded-lg border border-[#DDD6CB] bg-[#FAF9F7] text-xs font-semibold"
            >
              <option value="all">All Helper Roles</option>
              <option value="blood">Blood Donors</option>
              <option value="food_helper">Food Distributors / Helpers</option>
              <option value="food_donor">Food Donors</option>
              <option value="transport">Has Vehicle / Pickup</option>
              <option value="clothes">Clothes &amp; Relief</option>
            </select>
            <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#3F3A34] cursor-pointer px-2">
              <input
                type="checkbox"
                checked={dirAvailOnly}
                onChange={(e) => setDirAvailOnly(e.target.checked)}
                className="accent-[#047857]"
              />
              Available Only
            </label>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {directory.map((vol) => (
              <div key={vol.userId} className="bg-white rounded-2xl border border-[#E5DED3] p-4 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-bold text-[#171514] flex items-center gap-1.5">
                      <span className={`w-2.5 h-2.5 rounded-full ${
                        vol.availabilityStatus === 'available'
                          ? 'bg-emerald-500'
                          : vol.availabilityStatus === 'weekends'
                            ? 'bg-amber-500'
                            : 'bg-slate-400'
                      }`} />
                      {vol.fullName}
                    </h3>
                    <p className="text-[11px] text-[#6A625A] mt-0.5 flex items-center gap-1">
                      <MapPin className="w-3 h-3" /> {vol.area ? `${vol.area}, ` : ''}{vol.city}
                    </p>
                  </div>
                  {vol.bloodGroup && vol.bloodGroup !== 'Unknown' && vol.willingBloodDonate && (
                    <span className="px-2.5 py-1 rounded-xl bg-[#FFF1F2] border border-[#FECDD3] text-[#BE123C] font-mono text-sm font-bold">
                      {vol.bloodGroup}
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {vol.willingFoodDistribute && (
                    <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-800 text-[10px] font-semibold">
                      Food Helper
                    </span>
                  )}
                  {vol.willingFoodDonate && (
                    <span className="px-2 py-0.5 rounded-md bg-orange-50 text-orange-800 text-[10px] font-semibold">
                      Food Donor
                    </span>
                  )}
                  {vol.hasVehicle && (
                    <span className="px-2 py-0.5 rounded-md bg-sky-50 text-sky-800 text-[10px] font-semibold">
                      {vol.vehicleType}
                    </span>
                  )}
                  {vol.willingMedicineHelp && (
                    <span className="px-2 py-0.5 rounded-md bg-violet-50 text-violet-800 text-[10px] font-semibold">
                      Medical Aid
                    </span>
                  )}
                </div>

                {vol.bio && <p className="text-xs text-[#57524C] leading-relaxed">{vol.bio}</p>}

                <div className="pt-2 border-t border-[#F0EAE0] flex items-center justify-between text-[11px] text-[#6A625A]">
                  <span>{vol.completedHelpsCount} helps · {vol.mealsDistributedCount} meals</span>
                  <span className="font-semibold capitalize">{vol.availabilityStatus}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* MY HELPS & IMPACT TAB */}
      {tab === 'my_helps' && uid && (
        <div className="space-y-5">
          {myProfile && (
            <div className="grid grid-cols-3 gap-3">
              <div className="rounded-2xl bg-[#FFF1F2] border border-[#FECDD3] p-4 text-center">
                <p className="text-2xl font-mono font-bold text-[#BE123C]">{myProfile.bloodDonationsCount}</p>
                <p className="text-xs font-semibold text-rose-900">Blood Donations</p>
              </div>
              <div className="rounded-2xl bg-[#ECFDF5] border border-[#A7F3D0] p-4 text-center">
                <p className="text-2xl font-mono font-bold text-[#047857]">{myProfile.mealsDistributedCount}</p>
                <p className="text-xs font-semibold text-emerald-900">Meals Distributed</p>
              </div>
              <div className="rounded-2xl bg-[#F0F9FF] border border-[#BAE6FD] p-4 text-center">
                <p className="text-2xl font-mono font-bold text-[#0369A1]">{myProfile.completedHelpsCount}</p>
                <p className="text-xs font-semibold text-sky-900">Completed Helps</p>
              </div>
            </div>
          )}

          <h2 className="font-editorial text-2xl font-semibold text-[#171514]">
            Commitments I Joined ({myCommitments.length})
          </h2>
          {myCommitments.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#D8D0C3] bg-white p-10 text-center text-xs text-[#6A625A]">
              You haven't joined any drives yet. Browse live requests to lend a hand!
            </div>
          ) : (
            <div className="grid md:grid-cols-2 gap-4">
              {myCommitments.map(({ commitment, request }) => (
                <div key={commitment.commitmentId} className="bg-white rounded-2xl border border-[#E5DED3] p-4 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-bold uppercase">
                      {commitment.status}
                    </span>
                    <span className="text-[11px] text-[#8B8379] inline-flex items-center gap-1">
                      <Calendar className="w-3 h-3" /> {request?.eventDate || 'Today'}
                    </span>
                  </div>
                  <h3 className="text-sm font-bold text-[#171514]">{request?.title || 'Volunteer Drive'}</h3>
                  <p className="text-xs text-[#57524C]">{commitment.roleNote}</p>
                  {request && (
                    <p className="text-[11px] text-[#6A625A]">
                      {request.area ? `${request.area}, ` : ''}{request.city}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Join Modal */}
      {joinTarget && (
        <div className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-[#E5DED3] shadow-2xl max-w-md w-full p-5 space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#9F1239]">Confirm Volunteering</p>
                <h3 className="text-base font-bold text-[#171514] mt-0.5">{joinTarget.title}</h3>
              </div>
              <button type="button" onClick={() => setJoinTarget(null)} className="p-1 text-[#6A625A] cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-[#4A453F] mb-1">Your Contact Phone</label>
                <input
                  type="tel"
                  value={joinPhone}
                  onChange={(e) => setJoinPhone(e.target.value)}
                  placeholder="So the coordinator can reach you"
                  className="w-full h-10 px-3 rounded-lg border border-[#DDD6CB] text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#4A453F] mb-1">How can you help?</label>
                <textarea
                  rows={3}
                  value={joinNote}
                  onChange={(e) => setJoinNote(e.target.value)}
                  className="w-full p-3 rounded-lg border border-[#DDD6CB] text-xs"
                />
              </div>
              {joinTarget.requestType === 'blood' && (
                <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-[11px] text-rose-800 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>Please confirm you are well-rested, hydrated, and haven't donated blood in the last 90 days.</span>
                </div>
              )}
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setJoinTarget(null)} className="h-9 px-4 rounded-lg border border-[#DDD6CB] text-xs font-semibold cursor-pointer">
                Cancel
              </button>
              <button
                type="button"
                disabled={joining}
                onClick={() => void confirmJoin()}
                className="h-9 px-5 rounded-lg bg-[#9F1239] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
              >
                {joining ? 'Joining...' : 'Confirm & Join'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Joined Helpers Roster Modal */}
      {rosterTarget && (
        <div className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-[#E5DED3] shadow-2xl max-w-md w-full p-5 space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-[#171514]">Volunteers Joined ({rosterList.length})</h3>
                <p className="text-xs text-[#6A625A]">{rosterTarget.title}</p>
              </div>
              <button type="button" onClick={() => setRosterTarget(null)} className="p-1 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            {rosterList.length === 0 ? (
              <p className="text-xs text-[#6A625A] py-6 text-center">No helpers have joined yet. Be the first!</p>
            ) : (
              <div className="space-y-2 max-h-72 overflow-y-auto">
                {rosterList.map((c) => (
                  <div key={c.commitmentId} className="p-3 rounded-xl bg-[#FAF9F7] border border-[#E5DED3]">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-bold text-[#171514]">{c.volunteerName}</p>
                      {c.volunteerBloodGroup && c.volunteerBloodGroup !== 'Unknown' && (
                        <span className="px-1.5 py-0.5 rounded bg-rose-100 text-[#BE123C] font-mono text-[10px] font-bold">
                          {c.volunteerBloodGroup}
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-[#57524C] mt-0.5">{c.roleNote}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
