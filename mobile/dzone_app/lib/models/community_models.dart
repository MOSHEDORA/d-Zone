const List<String> kReuseCategories = [
  'Cars & Bikes',
  'Mobiles & Tablets',
  'Electronics & Appliances',
  'Furniture & Home',
  'Fashion & Accessories',
  'Books & Sports',
  'Rentals & Property',
  'Others',
];

const List<String> kReuseConditions = [
  'Like New',
  'Gently Used',
  'Used',
  'For Parts',
];

const List<String> kBloodGroups = [
  'O-',
  'O+',
  'A-',
  'A+',
  'B-',
  'B+',
  'AB-',
  'AB+',
];

const Map<String, List<String>> kCompatibleRecipients = {
  'O-': ['O-', 'O+', 'A-', 'A+', 'B-', 'B+', 'AB-', 'AB+'],
  'O+': ['O+', 'A+', 'B+', 'AB+'],
  'A-': ['A-', 'A+', 'AB-', 'AB+'],
  'A+': ['A+', 'AB+'],
  'B-': ['B-', 'B+', 'AB-', 'AB+'],
  'B+': ['B+', 'AB+'],
  'AB-': ['AB-', 'AB+'],
  'AB+': ['AB+'],
};

bool canDonateBloodTo(String? donor, String? needed) {
  if (donor == null || needed == null) return false;
  final d = donor.trim().toUpperCase();
  final n = needed.trim().toUpperCase();
  return (kCompatibleRecipients[d] ?? const []).contains(n);
}

String formatCommunityInr(double value) {
  final rounded = value.round();
  final s = rounded.abs().toString();
  if (s.length <= 3) return '${rounded < 0 ? '-' : ''}₹$s';
  final last3 = s.substring(s.length - 3);
  var rest = s.substring(0, s.length - 3);
  final buf = StringBuffer();
  while (rest.length > 2) {
    buf.write(',${rest.substring(rest.length - 2)}');
    rest = rest.substring(0, rest.length - 2);
  }
  final formatted = '$rest${buf.toString().split(',').reversed.where((e) => e.isNotEmpty).map((e) => ',$e').join()},$last3';
  return '${rounded < 0 ? '-' : ''}₹$formatted';
}

String formatRelativeAgo(String? iso) {
  if (iso == null || iso.isEmpty) return 'Recently';
  try {
    final dt = DateTime.parse(iso).toLocal();
    final diff = DateTime.now().difference(dt);
    if (diff.inMinutes < 1) return 'Just now';
    if (diff.inMinutes < 60) return '${diff.inMinutes}m ago';
    if (diff.inHours < 24) return '${diff.inHours}h ago';
    if (diff.inDays == 1) return 'Yesterday';
    if (diff.inDays < 30) return '${diff.inDays}d ago';
    return '${dt.day}/${dt.month}/${dt.year}';
  } catch (_) {
    return 'Recently';
  }
}

double _toDouble(dynamic v, [double fb = 0]) {
  if (v is num) return v.toDouble();
  return double.tryParse(v?.toString() ?? '') ?? fb;
}

int _toInt(dynamic v, [int fb = 0]) {
  if (v is int) return v;
  if (v is num) return v.toInt();
  return int.tryParse(v?.toString() ?? '') ?? fb;
}

bool _toBool(dynamic v, [bool fb = false]) {
  if (v is bool) return v;
  if (v == null) return fb;
  return v.toString().toLowerCase() == 'true';
}

class ReuseStats {
  final int activeAds;
  final int reservedAds;
  final int soldDeals;
  final int citiesCount;
  final List<String> cities;

  const ReuseStats({
    this.activeAds = 0,
    this.reservedAds = 0,
    this.soldDeals = 0,
    this.citiesCount = 0,
    this.cities = const [],
  });

  factory ReuseStats.fromJson(Map<String, dynamic> j) => ReuseStats(
        activeAds: _toInt(j['activeAds']),
        reservedAds: _toInt(j['reservedAds']),
        soldDeals: _toInt(j['soldDeals']),
        citiesCount: _toInt(j['citiesCount']),
        cities: (j['cities'] is List)
            ? (j['cities'] as List).map((e) => e.toString()).where((e) => e.isNotEmpty).toList()
            : const [],
      );
}

class ReuseListing {
  final String listingId;
  final String sellerId;
  final String sellerName;
  final String sellerPhone;
  final bool hidePhone;
  final String title;
  final String category;
  final String subCategory;
  final String brand;
  final String conditionGrade;
  final int? purchaseYear;
  final String itemAge;
  final bool hasBill;
  final bool hasBox;
  final bool hasWarranty;
  final String warrantyDetails;
  final String description;
  final double price;
  final bool negotiable;
  final bool freeGiveaway;
  final String city;
  final String area;
  final String pincode;
  final String imageUrl;
  final List<String> imageUrls;
  final String status;
  final String? buyerId;
  final String? buyerName;
  final double? soldPrice;
  final int viewsCount;
  final int favoritesCount;
  final bool isFeatured;
  final bool isFavorited;
  final String bumpedAt;
  final String createdAt;

  const ReuseListing({
    required this.listingId,
    required this.sellerId,
    required this.sellerName,
    this.sellerPhone = '',
    this.hidePhone = false,
    required this.title,
    required this.category,
    this.subCategory = '',
    this.brand = '',
    this.conditionGrade = 'Gently Used',
    this.purchaseYear,
    this.itemAge = '',
    this.hasBill = false,
    this.hasBox = false,
    this.hasWarranty = false,
    this.warrantyDetails = '',
    this.description = '',
    this.price = 0,
    this.negotiable = true,
    this.freeGiveaway = false,
    this.city = '',
    this.area = '',
    this.pincode = '',
    this.imageUrl = '',
    this.imageUrls = const [],
    this.status = 'active',
    this.buyerId,
    this.buyerName,
    this.soldPrice,
    this.viewsCount = 0,
    this.favoritesCount = 0,
    this.isFeatured = false,
    this.isFavorited = false,
    this.bumpedAt = '',
    this.createdAt = '',
  });

  factory ReuseListing.fromJson(Map<String, dynamic> j) => ReuseListing(
        listingId: j['listingId']?.toString() ?? '',
        sellerId: j['sellerId']?.toString() ?? '',
        sellerName: j['sellerName']?.toString() ?? 'Member',
        sellerPhone: j['sellerPhone']?.toString() ?? '',
        hidePhone: _toBool(j['hidePhone']),
        title: j['title']?.toString() ?? '',
        category: j['category']?.toString() ?? 'Others',
        subCategory: j['subCategory']?.toString() ?? '',
        brand: j['brand']?.toString() ?? '',
        conditionGrade: j['conditionGrade']?.toString() ?? 'Gently Used',
        purchaseYear: j['purchaseYear'] == null ? null : _toInt(j['purchaseYear']),
        itemAge: j['itemAge']?.toString() ?? '',
        hasBill: _toBool(j['hasBill']),
        hasBox: _toBool(j['hasBox']),
        hasWarranty: _toBool(j['hasWarranty']),
        warrantyDetails: j['warrantyDetails']?.toString() ?? '',
        description: j['description']?.toString() ?? '',
        price: _toDouble(j['price']),
        negotiable: _toBool(j['negotiable'], true),
        freeGiveaway: _toBool(j['freeGiveaway']),
        city: j['city']?.toString() ?? '',
        area: j['area']?.toString() ?? '',
        pincode: j['pincode']?.toString() ?? '',
        imageUrl: j['imageUrl']?.toString() ?? '',
        imageUrls: (j['imageUrls'] is List)
            ? (j['imageUrls'] as List).map((e) => e.toString()).where((e) => e.isNotEmpty).toList()
            : const [],
        status: j['status']?.toString() ?? 'active',
        buyerId: j['buyerId']?.toString(),
        buyerName: j['buyerName']?.toString(),
        soldPrice: j['soldPrice'] == null ? null : _toDouble(j['soldPrice']),
        viewsCount: _toInt(j['viewsCount']),
        favoritesCount: _toInt(j['favoritesCount']),
        isFeatured: _toBool(j['isFeatured']),
        isFavorited: _toBool(j['isFavorited']),
        bumpedAt: j['bumpedAt']?.toString() ?? '',
        createdAt: j['createdAt']?.toString() ?? '',
      );

  ReuseListing copyWith({bool? isFavorited, int? favoritesCount, String? status}) => ReuseListing(
        listingId: listingId,
        sellerId: sellerId,
        sellerName: sellerName,
        sellerPhone: sellerPhone,
        hidePhone: hidePhone,
        title: title,
        category: category,
        subCategory: subCategory,
        brand: brand,
        conditionGrade: conditionGrade,
        purchaseYear: purchaseYear,
        itemAge: itemAge,
        hasBill: hasBill,
        hasBox: hasBox,
        hasWarranty: hasWarranty,
        warrantyDetails: warrantyDetails,
        description: description,
        price: price,
        negotiable: negotiable,
        freeGiveaway: freeGiveaway,
        city: city,
        area: area,
        pincode: pincode,
        imageUrl: imageUrl,
        imageUrls: imageUrls,
        status: status ?? this.status,
        buyerId: buyerId,
        buyerName: buyerName,
        soldPrice: soldPrice,
        viewsCount: viewsCount,
        favoritesCount: favoritesCount ?? this.favoritesCount,
        isFeatured: isFeatured,
        isFavorited: isFavorited ?? this.isFavorited,
        bumpedAt: bumpedAt,
        createdAt: createdAt,
      );
}

class ReuseThread {
  final String threadId;
  final String listingId;
  final String listingTitle;
  final String listingImage;
  final double listingPrice;
  final String listingStatus;
  final String sellerId;
  final String sellerName;
  final String buyerId;
  final String buyerName;
  final String myRole;
  final String lastMessage;
  final String lastMessageAt;
  final int unreadCount;
  final int pendingOffers;

  const ReuseThread({
    required this.threadId,
    required this.listingId,
    required this.listingTitle,
    this.listingImage = '',
    this.listingPrice = 0,
    this.listingStatus = 'active',
    required this.sellerId,
    required this.sellerName,
    required this.buyerId,
    required this.buyerName,
    required this.myRole,
    this.lastMessage = '',
    this.lastMessageAt = '',
    this.unreadCount = 0,
    this.pendingOffers = 0,
  });

  factory ReuseThread.fromJson(Map<String, dynamic> j) => ReuseThread(
        threadId: j['threadId']?.toString() ?? '',
        listingId: j['listingId']?.toString() ?? '',
        listingTitle: j['listingTitle']?.toString() ?? '',
        listingImage: j['listingImage']?.toString() ?? '',
        listingPrice: _toDouble(j['listingPrice']),
        listingStatus: j['listingStatus']?.toString() ?? 'active',
        sellerId: j['sellerId']?.toString() ?? '',
        sellerName: j['sellerName']?.toString() ?? '',
        buyerId: j['buyerId']?.toString() ?? '',
        buyerName: j['buyerName']?.toString() ?? '',
        myRole: j['myRole']?.toString() ?? 'buyer',
        lastMessage: j['lastMessage']?.toString() ?? '',
        lastMessageAt: j['lastMessageAt']?.toString() ?? '',
        unreadCount: _toInt(j['unreadCount']),
        pendingOffers: _toInt(j['pendingOffers']),
      );
}

class ReuseMessage {
  final String messageId;
  final String threadId;
  final String listingId;
  final String senderId;
  final String senderName;
  final String senderRole;
  final String messageType;
  final String text;
  final double? offerAmount;
  final String? offerStatus;
  final String createdAt;

  const ReuseMessage({
    required this.messageId,
    required this.threadId,
    required this.listingId,
    required this.senderId,
    required this.senderName,
    required this.senderRole,
    required this.messageType,
    required this.text,
    this.offerAmount,
    this.offerStatus,
    this.createdAt = '',
  });

  factory ReuseMessage.fromJson(Map<String, dynamic> j) => ReuseMessage(
        messageId: j['messageId']?.toString() ?? '',
        threadId: j['threadId']?.toString() ?? '',
        listingId: j['listingId']?.toString() ?? '',
        senderId: j['senderId']?.toString() ?? '',
        senderName: j['senderName']?.toString() ?? '',
        senderRole: j['senderRole']?.toString() ?? 'buyer',
        messageType: j['messageType']?.toString() ?? 'text',
        text: j['text']?.toString() ?? '',
        offerAmount: j['offerAmount'] == null ? null : _toDouble(j['offerAmount']),
        offerStatus: j['offerStatus']?.toString(),
        createdAt: j['createdAt']?.toString() ?? '',
      );
}

class VolunteerStats {
  final int totalVolunteers;
  final int activeVolunteers;
  final int bloodDonors;
  final int foodHelpers;
  final int openRequests;
  final int criticalBloodRequests;
  final int mealsShared;
  final int fulfilledDrives;

  const VolunteerStats({
    this.totalVolunteers = 0,
    this.activeVolunteers = 0,
    this.bloodDonors = 0,
    this.foodHelpers = 0,
    this.openRequests = 0,
    this.criticalBloodRequests = 0,
    this.mealsShared = 0,
    this.fulfilledDrives = 0,
  });

  factory VolunteerStats.fromJson(Map<String, dynamic> j) => VolunteerStats(
        totalVolunteers: _toInt(j['totalVolunteers']),
        activeVolunteers: _toInt(j['activeVolunteers']),
        bloodDonors: _toInt(j['bloodDonors']),
        foodHelpers: _toInt(j['foodHelpers']),
        openRequests: _toInt(j['openRequests']),
        criticalBloodRequests: _toInt(j['criticalBloodRequests']),
        mealsShared: _toInt(j['mealsShared']),
        fulfilledDrives: _toInt(j['fulfilledDrives']),
      );
}

class VolunteerProfile {
  final String userId;
  final String fullName;
  final String phone;
  final String city;
  final String area;
  final String pincode;
  final String bloodGroup;
  final bool willingBloodDonate;
  final String lastBloodDonationDate;
  final bool bloodEligible;
  final int? age;
  final int? weightKg;
  final bool willingFoodDonate;
  final bool willingFoodDistribute;
  final bool willingClothesDonate;
  final bool willingMedicineHelp;
  final bool willingTransportHelp;
  final bool willingShelterHelp;
  final bool hasVehicle;
  final String vehicleType;
  final String availabilityStatus;
  final String preferredTimeSlot;
  final bool notifyBlood;
  final bool notifyFood;
  final bool notifyDrives;
  final String bio;
  final int completedHelpsCount;
  final int mealsDistributedCount;
  final int bloodDonationsCount;

  const VolunteerProfile({
    required this.userId,
    required this.fullName,
    this.phone = '',
    this.city = '',
    this.area = '',
    this.pincode = '',
    this.bloodGroup = 'Unknown',
    this.willingBloodDonate = false,
    this.lastBloodDonationDate = '',
    this.bloodEligible = true,
    this.age,
    this.weightKg,
    this.willingFoodDonate = false,
    this.willingFoodDistribute = false,
    this.willingClothesDonate = false,
    this.willingMedicineHelp = false,
    this.willingTransportHelp = false,
    this.willingShelterHelp = false,
    this.hasVehicle = false,
    this.vehicleType = 'None',
    this.availabilityStatus = 'available',
    this.preferredTimeSlot = 'Anytime',
    this.notifyBlood = true,
    this.notifyFood = true,
    this.notifyDrives = true,
    this.bio = '',
    this.completedHelpsCount = 0,
    this.mealsDistributedCount = 0,
    this.bloodDonationsCount = 0,
  });

  factory VolunteerProfile.fromJson(Map<String, dynamic> j) => VolunteerProfile(
        userId: j['userId']?.toString() ?? '',
        fullName: j['fullName']?.toString() ?? 'Volunteer',
        phone: j['phone']?.toString() ?? '',
        city: j['city']?.toString() ?? '',
        area: j['area']?.toString() ?? '',
        pincode: j['pincode']?.toString() ?? '',
        bloodGroup: j['bloodGroup']?.toString() ?? 'Unknown',
        willingBloodDonate: _toBool(j['willingBloodDonate']),
        lastBloodDonationDate: j['lastBloodDonationDate']?.toString() ?? '',
        bloodEligible: _toBool(j['bloodEligible'], true),
        age: j['age'] == null ? null : _toInt(j['age']),
        weightKg: j['weightKg'] == null ? null : _toInt(j['weightKg']),
        willingFoodDonate: _toBool(j['willingFoodDonate']),
        willingFoodDistribute: _toBool(j['willingFoodDistribute']),
        willingClothesDonate: _toBool(j['willingClothesDonate']),
        willingMedicineHelp: _toBool(j['willingMedicineHelp']),
        willingTransportHelp: _toBool(j['willingTransportHelp']),
        willingShelterHelp: _toBool(j['willingShelterHelp']),
        hasVehicle: _toBool(j['hasVehicle']),
        vehicleType: j['vehicleType']?.toString() ?? 'None',
        availabilityStatus: j['availabilityStatus']?.toString() ?? 'available',
        preferredTimeSlot: j['preferredTimeSlot']?.toString() ?? 'Anytime',
        notifyBlood: _toBool(j['notifyBlood'], true),
        notifyFood: _toBool(j['notifyFood'], true),
        notifyDrives: _toBool(j['notifyDrives'], true),
        bio: j['bio']?.toString() ?? '',
        completedHelpsCount: _toInt(j['completedHelpsCount']),
        mealsDistributedCount: _toInt(j['mealsDistributedCount']),
        bloodDonationsCount: _toInt(j['bloodDonationsCount']),
      );
}

class VolunteerRequest {
  final String requestId;
  final String requestType;
  final String title;
  final String description;
  final String creatorId;
  final String creatorName;
  final String contactPhone;
  final String urgency;
  final String status;
  final String city;
  final String area;
  final String address;
  final String bloodGroupNeeded;
  final int unitsNeeded;
  final String hospitalName;
  final String foodType;
  final String dietaryType;
  final String quantityLabel;
  final int mealsCount;
  final int helpersNeeded;
  final int helpersJoined;
  final String eventDate;
  final String eventTime;
  final String imageUrl;
  final int notifiedCount;
  final bool hasJoined;

  const VolunteerRequest({
    required this.requestId,
    required this.requestType,
    required this.title,
    this.description = '',
    required this.creatorId,
    required this.creatorName,
    this.contactPhone = '',
    this.urgency = 'normal',
    this.status = 'open',
    this.city = '',
    this.area = '',
    this.address = '',
    this.bloodGroupNeeded = '',
    this.unitsNeeded = 0,
    this.hospitalName = '',
    this.foodType = '',
    this.dietaryType = '',
    this.quantityLabel = '',
    this.mealsCount = 0,
    this.helpersNeeded = 1,
    this.helpersJoined = 0,
    this.eventDate = '',
    this.eventTime = '',
    this.imageUrl = '',
    this.notifiedCount = 0,
    this.hasJoined = false,
  });

  factory VolunteerRequest.fromJson(Map<String, dynamic> j) => VolunteerRequest(
        requestId: j['requestId']?.toString() ?? '',
        requestType: j['requestType']?.toString() ?? 'food_donation',
        title: j['title']?.toString() ?? '',
        description: j['description']?.toString() ?? '',
        creatorId: j['creatorId']?.toString() ?? '',
        creatorName: j['creatorName']?.toString() ?? 'Community Member',
        contactPhone: j['contactPhone']?.toString() ?? '',
        urgency: j['urgency']?.toString() ?? 'normal',
        status: j['status']?.toString() ?? 'open',
        city: j['city']?.toString() ?? '',
        area: j['area']?.toString() ?? '',
        address: j['address']?.toString() ?? '',
        bloodGroupNeeded: j['bloodGroupNeeded']?.toString() ?? '',
        unitsNeeded: _toInt(j['unitsNeeded']),
        hospitalName: j['hospitalName']?.toString() ?? '',
        foodType: j['foodType']?.toString() ?? '',
        dietaryType: j['dietaryType']?.toString() ?? '',
        quantityLabel: j['quantityLabel']?.toString() ?? '',
        mealsCount: _toInt(j['mealsCount']),
        helpersNeeded: _toInt(j['helpersNeeded'], 1),
        helpersJoined: _toInt(j['helpersJoined']),
        eventDate: j['eventDate']?.toString() ?? '',
        eventTime: j['eventTime']?.toString() ?? '',
        imageUrl: j['imageUrl']?.toString() ?? '',
        notifiedCount: _toInt(j['notifiedCount']),
        hasJoined: _toBool(j['hasJoined']),
      );
}

class VolunteerCommitment {
  final String commitmentId;
  final String requestId;
  final String volunteerName;
  final String volunteerBloodGroup;
  final String roleNote;
  final String status;

  const VolunteerCommitment({
    required this.commitmentId,
    required this.requestId,
    required this.volunteerName,
    this.volunteerBloodGroup = '',
    this.roleNote = '',
    this.status = 'joined',
  });

  factory VolunteerCommitment.fromJson(Map<String, dynamic> j) => VolunteerCommitment(
        commitmentId: j['commitmentId']?.toString() ?? '',
        requestId: j['requestId']?.toString() ?? '',
        volunteerName: j['volunteerName']?.toString() ?? 'Volunteer',
        volunteerBloodGroup: j['volunteerBloodGroup']?.toString() ?? '',
        roleNote: j['roleNote']?.toString() ?? '',
        status: j['status']?.toString() ?? 'joined',
      );
}

class VolunteerNotificationItem {
  final String notificationId;
  final String requestId;
  final String requestType;
  final String title;
  final String message;
  final String urgency;
  final String bloodGroupNeeded;
  final String city;
  final String area;
  final String matchReason;
  final String status;
  final String createdAt;

  const VolunteerNotificationItem({
    required this.notificationId,
    required this.requestId,
    required this.requestType,
    required this.title,
    this.message = '',
    this.urgency = 'normal',
    this.bloodGroupNeeded = '',
    this.city = '',
    this.area = '',
    this.matchReason = '',
    this.status = 'unread',
    this.createdAt = '',
  });

  factory VolunteerNotificationItem.fromJson(Map<String, dynamic> j) => VolunteerNotificationItem(
        notificationId: j['notificationId']?.toString() ?? '',
        requestId: j['requestId']?.toString() ?? '',
        requestType: j['requestType']?.toString() ?? 'food_donation',
        title: j['title']?.toString() ?? '',
        message: j['message']?.toString() ?? '',
        urgency: j['urgency']?.toString() ?? 'normal',
        bloodGroupNeeded: j['bloodGroupNeeded']?.toString() ?? '',
        city: j['city']?.toString() ?? '',
        area: j['area']?.toString() ?? '',
        matchReason: j['matchReason']?.toString() ?? '',
        status: j['status']?.toString() ?? 'unread',
        createdAt: j['createdAt']?.toString() ?? '',
      );
}
