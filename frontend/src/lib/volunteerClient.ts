import { apiFetch } from './firebase';

export const BLOOD_GROUPS = ['O-', 'O+', 'A-', 'A+', 'B-', 'B+', 'AB-', 'AB+'] as const;

export const COMPATIBLE_RECIPIENTS: Record<string, string[]> = {
  'O-': ['O-', 'O+', 'A-', 'A+', 'B-', 'B+', 'AB-', 'AB+'],
  'O+': ['O+', 'A+', 'B+', 'AB+'],
  'A-': ['A-', 'A+', 'AB-', 'AB+'],
  'A+': ['A+', 'AB+'],
  'B-': ['B-', 'B+', 'AB-', 'AB+'],
  'B+': ['B+', 'AB+'],
  'AB-': ['AB-', 'AB+'],
  'AB+': ['AB+'],
};

export function canDonateTo(donor?: string | null, needed?: string | null): boolean {
  if (!donor || !needed) return false;
  return (COMPATIBLE_RECIPIENTS[donor.toUpperCase()] || []).includes(needed.toUpperCase());
}

export type VolunteerRequestType =
  | 'blood'
  | 'food_donation'
  | 'food_distribution'
  | 'clothes'
  | 'medical_aid'
  | 'shelter_drive';

export interface VolunteerStats {
  totalVolunteers: number;
  activeVolunteers: number;
  bloodDonors: number;
  foodHelpers: number;
  openRequests: number;
  criticalBloodRequests: number;
  mealsShared: number;
  fulfilledDrives: number;
}

export interface VolunteerProfile {
  userId: string;
  fullName: string;
  phone: string;
  city: string;
  area: string;
  pincode: string;
  bloodGroup: string;
  willingBloodDonate: boolean;
  lastBloodDonationDate: string;
  bloodEligible: boolean;
  age?: number | null;
  weightKg?: number | null;
  willingFoodDonate: boolean;
  willingFoodDistribute: boolean;
  willingClothesDonate: boolean;
  willingMedicineHelp: boolean;
  willingTransportHelp: boolean;
  willingShelterHelp: boolean;
  hasVehicle: boolean;
  vehicleType: string;
  availabilityStatus: 'available' | 'weekends' | 'busy';
  preferredTimeSlot: string;
  notifyBlood: boolean;
  notifyFood: boolean;
  notifyDrives: boolean;
  bio: string;
  completedHelpsCount: number;
  mealsDistributedCount: number;
  bloodDonationsCount: number;
  updatedAt?: string;
}

export interface VolunteerRequest {
  requestId: string;
  requestType: VolunteerRequestType;
  title: string;
  description: string;
  creatorId: string;
  creatorName: string;
  contactPhone: string;
  urgency: 'critical' | 'urgent' | 'normal';
  status: 'open' | 'in_progress' | 'fulfilled' | 'cancelled';
  city: string;
  area: string;
  address: string;
  pincode: string;
  bloodGroupNeeded: string;
  unitsNeeded: number;
  hospitalName: string;
  foodType: string;
  dietaryType: string;
  quantityLabel: string;
  mealsCount: number;
  needsDistributionHelpers: boolean;
  helpersNeeded: number;
  helpersJoined: number;
  eventDate: string;
  eventTime: string;
  expiresAt: string;
  imageUrl: string;
  notifiedCount: number;
  hasJoined: boolean;
  myCommitmentStatus?: string | null;
  createdAt: string;
}

export interface VolunteerCommitment {
  commitmentId: string;
  requestId: string;
  volunteerId: string;
  volunteerName: string;
  volunteerPhone: string;
  volunteerBloodGroup: string;
  roleNote: string;
  status: string;
  mealsContributed: number;
  createdAt: string;
}

export interface VolunteerNotification {
  notificationId: string;
  recipientId: string;
  requestId: string;
  requestType: VolunteerRequestType;
  title: string;
  message: string;
  urgency: 'critical' | 'urgent' | 'normal';
  bloodGroupNeeded: string;
  city: string;
  area: string;
  matchReason: string;
  status: 'unread' | 'read' | 'joined' | 'declined';
  createdAt: string;
}

export async function fetchVolunteerStats(): Promise<VolunteerStats> {
  return apiFetch<VolunteerStats>('/api/volunteer/stats', { method: 'GET' }, false);
}

export async function fetchMyVolunteerProfile(): Promise<VolunteerProfile | null> {
  return apiFetch<VolunteerProfile | null>('/api/volunteer/profile/me', { method: 'GET' });
}

export async function saveMyVolunteerProfile(payload: Record<string, unknown>): Promise<VolunteerProfile> {
  return apiFetch<VolunteerProfile>('/api/volunteer/profile/me', {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export async function updateVolunteerAvailability(
  availabilityStatus: 'available' | 'weekends' | 'busy'
): Promise<VolunteerProfile> {
  return apiFetch<VolunteerProfile>('/api/volunteer/profile/me/availability', {
    method: 'PATCH',
    body: JSON.stringify({ availabilityStatus }),
  });
}

export async function fetchVolunteerDirectory(filters: {
  bloodGroup?: string;
  role?: string;
  city?: string;
  availableOnly?: boolean;
}): Promise<VolunteerProfile[]> {
  const params = new URLSearchParams();
  if (filters.bloodGroup && filters.bloodGroup !== 'ALL') params.set('bloodGroup', filters.bloodGroup);
  if (filters.role && filters.role !== 'all') params.set('role', filters.role);
  if (filters.city && filters.city !== 'All') params.set('city', filters.city);
  if (filters.availableOnly) params.set('availableOnly', 'true');
  return apiFetch<VolunteerProfile[]>(`/api/volunteer/directory?${params.toString()}`, { method: 'GET' }, false);
}

export async function fetchVolunteerRequests(filters: {
  type?: string;
  city?: string;
  bloodGroup?: string;
  urgency?: string;
  includeClosed?: boolean;
}): Promise<VolunteerRequest[]> {
  const params = new URLSearchParams();
  if (filters.type && filters.type !== 'all') params.set('type', filters.type);
  if (filters.city && filters.city !== 'All') params.set('city', filters.city);
  if (filters.bloodGroup && filters.bloodGroup !== 'ALL') params.set('bloodGroup', filters.bloodGroup);
  if (filters.urgency && filters.urgency !== 'all') params.set('urgency', filters.urgency);
  if (filters.includeClosed) params.set('includeClosed', 'true');
  return apiFetch<VolunteerRequest[]>(`/api/volunteer/requests?${params.toString()}`, { method: 'GET' }, false);
}

export async function createVolunteerRequest(payload: Record<string, unknown>): Promise<VolunteerRequest> {
  return apiFetch<VolunteerRequest>('/api/volunteer/requests', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateVolunteerRequestStatus(requestId: string, status: string): Promise<VolunteerRequest> {
  return apiFetch<VolunteerRequest>(`/api/volunteer/requests/${encodeURIComponent(requestId)}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  });
}

export async function joinVolunteerRequest(
  requestId: string,
  payload: { volunteerName?: string; volunteerPhone?: string; volunteerBloodGroup?: string; roleNote?: string }
): Promise<{ commitment: VolunteerCommitment; request: VolunteerRequest }> {
  return apiFetch(`/api/volunteer/requests/${encodeURIComponent(requestId)}/join`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function withdrawVolunteerRequest(requestId: string): Promise<VolunteerRequest> {
  return apiFetch<VolunteerRequest>(`/api/volunteer/requests/${encodeURIComponent(requestId)}/withdraw`, {
    method: 'POST',
  });
}

export async function fetchRequestCommitments(requestId: string): Promise<VolunteerCommitment[]> {
  return apiFetch<VolunteerCommitment[]>(
    `/api/volunteer/requests/${encodeURIComponent(requestId)}/commitments`,
    { method: 'GET' },
    false
  );
}

export async function fetchMyCommitments(): Promise<{ commitment: VolunteerCommitment; request?: VolunteerRequest }[]> {
  return apiFetch('/api/volunteer/my-commitments', { method: 'GET' });
}

export async function fetchVolunteerNotifications(): Promise<VolunteerNotification[]> {
  return apiFetch<VolunteerNotification[]>('/api/volunteer/notifications', { method: 'GET' });
}

export async function updateNotificationStatus(notificationId: string, status: 'read' | 'declined' | 'joined') {
  return apiFetch<VolunteerNotification>(
    `/api/volunteer/notifications/${encodeURIComponent(notificationId)}/status`,
    { method: 'PATCH', body: JSON.stringify({ status }) }
  );
}

export async function markAllVolunteerNotificationsRead() {
  return apiFetch('/api/volunteer/notifications/mark-all-read', { method: 'POST' });
}
