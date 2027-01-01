double toDoubleVal(dynamic v, [double fallback = 0]) {
  if (v == null) return fallback;
  if (v is num) return v.toDouble();
  return double.tryParse(v.toString()) ?? fallback;
}

int toIntVal(dynamic v, [int fallback = 0]) {
  if (v == null) return fallback;
  if (v is int) return v;
  if (v is num) return v.toInt();
  return int.tryParse(v.toString()) ?? fallback;
}

String toStrVal(dynamic v, [String fallback = '']) {
  if (v == null) return fallback;
  final s = v.toString();
  return s.isEmpty ? fallback : s;
}

bool toBoolVal(dynamic v, [bool fallback = false]) {
  if (v == null) return fallback;
  if (v is bool) return v;
  if (v is num) return v != 0;
  final s = v.toString().toLowerCase().trim();
  if (s == 'true' || s == '1' || s == 'yes') return true;
  if (s == 'false' || s == '0' || s == 'no') return false;
  return fallback;
}

List<String> toStrList(dynamic v) {
  if (v is List) {
    return v.map((e) => e.toString()).where((e) => e.trim().isNotEmpty).toList();
  }
  return [];
}

Map<String, int> toIntMap(dynamic v) {
  if (v is Map) {
    return v.map((k, val) => MapEntry(k.toString(), toIntVal(val)));
  }
  return {};
}

// ==================== DOMAIN CONSTANTS ====================

const List<String> kProductCategories = [
  'Groceries & Essentials',
  'Food & Restaurants',
  'Mobiles & Tablets',
  'Apparel & Fashion',
  'Electronics & Audio',
  'TVs & Appliances',
  'Home & Kitchen',
  'Beauty & Personal Care',
  'Furniture & Decor',
  'Sports & Mobility',
  'Toys & Baby Care',
  'Health & Wellness',
  'Books, Stationery & Auto',
];

const List<String> kServiceCategories = [
  "Women's Salon & Spa",
  "Men's Salon & Grooming",
  'AC & Appliance Repair',
  'Cleaning & Pest Control',
  'Electrician, Plumber & Carpenter',
  'Home Painting & Waterproofing',
  'RO & Water Purifier Care',
  'Smart Locks & CCTV Install',
  'Mobile & Phone Technician',
  'Laptop & Computer Technician',
  'Delivery Boy & Local Courier',
  'Kooli, Coolie & Daily Helper',
  'Bike & Two-Wheeler Mechanic',
  'Car Mechanic & Breakdown Help',
  'Driver on Demand & Auto/Cab',
  'Packers, Movers & Tempo Shifting',
  'Home Maid, Cook & Babysitter',
  'Laundry, Ironing & Dry Cleaning',
  'Tailor & Alteration Specialist',
  'Inverter, UPS & Solar Technician',
  'Welder, Mason & Civil Works',
  'Gardener, Catering & Event Helper',
];

const List<String> kKycProofTypes = [
  'Aadhaar Card',
  'PAN Card',
  'Driving Licence',
  'Passport',
  'Voter ID',
  'GST / Udyam Registration',
];

const List<String> kCancellationReasons = [
  'Changed my mind',
  'Found a better price',
  'Ordered by mistake',
  'Delivery taking too long',
  'Need to change address or size',
  'Other',
];

const List<String> kReturnReasons = [
  'Damaged or defective item',
  'Wrong item delivered',
  'Size or fit issue',
  'Quality not as expected',
  'Missing parts or accessories',
  'Other',
];

const List<String> kSupportCategories = [
  'Order Issue',
  'Delivery Delay',
  'Refund / Return',
  'Product Enquiry',
  'Service Booking',
  'Seller / KYC Help',
  'Assisted Order',
  'Other',
];

List<String> variantsForCategory(String category) {
  final c = category.toLowerCase();
  if (c.contains('grocer')) {
    return ['Standard', '250g', '500g', '1 kg', '5 kg', '500 ml', '1 L', 'Pack of 2', 'Pack of 4'];
  }
  if (c.contains('food')) {
    return ['Regular', 'Half Plate', 'Full Plate', 'Large', 'Combo Pack', 'Family Pack', 'Standard'];
  }
  if (c.contains('mobile') || c.contains('tablet')) {
    return ['Standard', '64 GB', '128 GB', '256 GB', '512 GB'];
  }
  if (c.contains('apparel') || c.contains('fashion')) {
    return ['Free Size', 'XS', 'S', 'M', 'L', 'XL', 'XXL'];
  }
  return ['Standard', 'Pack of 2', 'Combo Pack', 'Free Size'];
}

String colorLabelForCategory(String category) {
  final c = category.toLowerCase();
  if (c.contains('grocer') || c.contains('food')) return 'Flavor / Variant / Diet';
  if (c.contains('health') || c.contains('medicine')) return 'Form / Strength';
  if (c.contains('beauty')) return 'Shade / Skin Type';
  return 'Color / Finish';
}

String fabricLabelForCategory(String category) {
  final c = category.toLowerCase();
  if (c.contains('grocer') || c.contains('food')) return 'Ingredients / Pack Type';
  if (c.contains('health') || c.contains('medicine')) return 'Composition / Dosage';
  if (c.contains('mobile') || c.contains('electronic') || c.contains('tv')) return 'Processor / Material / Specs';
  if (c.contains('beauty')) return 'Key Ingredients';
  return 'Fabric / Material';
}

class CategoryAttrField {
  final String key;
  final String label;
  final String placeholder;
  final bool required;
  final List<String> options;

  const CategoryAttrField({
    required this.key,
    required this.label,
    this.placeholder = '',
    this.required = false,
    this.options = const [],
  });
}

const Map<String, List<CategoryAttrField>> kCategoryAttributeSchemas = {
  'Health & Wellness': [
    CategoryAttrField(key: 'batchNumber', label: 'Batch / Lot Number', placeholder: 'e.g. PCM-2026-B4', required: true),
    CategoryAttrField(key: 'mfgDate', label: 'Mfg Date (YYYY-MM)', placeholder: 'e.g. 2026-01'),
    CategoryAttrField(key: 'expiryDate', label: 'Expiry Date (YYYY-MM)', placeholder: 'e.g. 2027-12', required: true),
    CategoryAttrField(
      key: 'prescriptionType',
      label: 'Rx / Schedule Type',
      options: ['OTC (No Prescription)', 'Rx Prescription Required', 'Ayurvedic / Herbal', 'Medical Device / Equipment'],
    ),
    CategoryAttrField(key: 'composition', label: 'Active Composition / Dosage', placeholder: 'e.g. Paracetamol IP 650 mg'),
  ],
  'Groceries & Essentials': [
    CategoryAttrField(key: 'expiryDate', label: 'Expiry / Best Before (YYYY-MM)', placeholder: 'e.g. 2027-06', required: true),
    CategoryAttrField(key: 'mfgDate', label: 'Packed / Mfg Date (YYYY-MM)', placeholder: 'e.g. 2026-12'),
    CategoryAttrField(
      key: 'dietaryType',
      label: 'Food / Dietary Type',
      options: ['Vegetarian (Green Dot)', 'Vegan / Cold-Pressed', 'Non-Vegetarian', 'Household / Non-Food'],
    ),
    CategoryAttrField(key: 'fssaiLicense', label: 'FSSAI / Origin Note', placeholder: 'e.g. FSSAI 10012022000123'),
  ],
  'Food & Restaurants': [
    CategoryAttrField(
      key: 'dietaryType',
      label: 'Veg / Non-Veg Badge',
      required: true,
      options: ['Veg', 'Non-Veg', 'Egg', 'Vegan'],
    ),
    CategoryAttrField(
      key: 'cuisine',
      label: 'Cuisine Type',
      required: true,
      options: [
        'Biryani & Mughlai',
        'North Indian',
        'South Indian',
        'Pizza & Burgers',
        'Chinese & Asian',
        'Street Food & Chaat',
        'Desserts & Bakery',
        'Healthy Bowls & Salads',
      ],
    ),
    CategoryAttrField(key: 'prepTimeMins', label: 'Prep & Delivery ETA', placeholder: 'e.g. 20-25 mins', required: true),
    CategoryAttrField(
      key: 'spiceLevel',
      label: 'Spice Level',
      options: ['Mild', 'Medium', 'Spicy', 'Extra Spicy', 'Sweet / Dessert'],
    ),
    CategoryAttrField(key: 'servingSize', label: 'Serves / Calories', placeholder: 'e.g. Serves 1-2 · 520 kcal'),
    CategoryAttrField(key: 'fssaiLicense', label: 'Kitchen FSSAI License', placeholder: 'e.g. 11223344556677'),
  ],
  'Mobiles & Tablets': [
    CategoryAttrField(key: 'ramStorage', label: 'RAM / Storage', placeholder: 'e.g. 8GB / 128GB'),
    CategoryAttrField(key: 'warranty', label: 'Warranty', placeholder: 'e.g. 1 Year Brand Warranty'),
  ],
  'Electronics & Audio': [
    CategoryAttrField(key: 'warranty', label: 'Warranty', placeholder: 'e.g. 1 Year Brand Warranty'),
    CategoryAttrField(key: 'modelNumber', label: 'Model Number', placeholder: 'e.g. WH-1000XM5'),
  ],
  'Beauty & Personal Care': [
    CategoryAttrField(key: 'expiryDate', label: 'Expiry Date (YYYY-MM)', placeholder: 'e.g. 2028-01'),
    CategoryAttrField(key: 'skinType', label: 'Skin / Hair Type', placeholder: 'e.g. All Skin Types'),
  ],
};

const List<({String code, String name})> kCourierPartners = [
  (code: 'delhivery', name: 'Delhivery'),
  (code: 'bluedart', name: 'Blue Dart'),
  (code: 'dtdc', name: 'DTDC'),
  (code: 'xpressbees', name: 'XpressBees'),
  (code: 'ecom', name: 'Ecom Express'),
  (code: 'indiapost', name: 'India Post'),
];

const List<String> kSupportCategoriesFull = [
  'Order Issue',
  'Delivery Delay',
  'Refund / Return',
  'Product Enquiry',
  'Service Booking',
  'Seller / KYC Help',
  'Medicine Prescription Order',
  'Kirana Item List Order',
  'Assisted Order',
  'Other',
];

Map<String, String> toStrMap(dynamic v) {
  if (v is Map) {
    return v.map((k, val) => MapEntry(k.toString(), val?.toString() ?? ''));
  }
  return {};
}

// ==================== DOMAIN CONSTANTS ====================

class AuthUser {
  final String uid;
  final String email;
  final String displayName;
  final String accountMode;
  final bool emailVerified;

  const AuthUser({
    required this.uid,
    required this.email,
    required this.displayName,
    required this.accountMode,
    this.emailVerified = true,
  });

  factory AuthUser.fromJson(Map<String, dynamic> j) => AuthUser(
        uid: toStrVal(j['uid']),
        email: toStrVal(j['email']),
        displayName: toStrVal(j['displayName'], toStrVal(j['email']).split('@').first),
        accountMode: toStrVal(j['accountMode'], 'buyer'),
        emailVerified: toBoolVal(j['emailVerified'], true),
      );

  Map<String, dynamic> toJson() => {
        'uid': uid,
        'email': email,
        'displayName': displayName,
        'accountMode': accountMode,
        'emailVerified': emailVerified,
      };
}

class SavedAccountSession {
  final String uid;
  final String email;
  final String displayName;
  final String accountMode;
  final bool emailVerified;
  final String token;
  final String lastUsedAt;

  const SavedAccountSession({
    required this.uid,
    required this.email,
    required this.displayName,
    required this.accountMode,
    required this.token,
    this.emailVerified = true,
    this.lastUsedAt = '',
  });

  AuthUser toAuthUser() => AuthUser(
        uid: uid,
        email: email,
        displayName: displayName,
        accountMode: accountMode,
        emailVerified: emailVerified,
      );

  factory SavedAccountSession.fromJson(Map<String, dynamic> j) => SavedAccountSession(
        uid: toStrVal(j['uid']),
        email: toStrVal(j['email']),
        displayName: toStrVal(j['displayName'], toStrVal(j['email']).split('@').first),
        accountMode: toStrVal(j['accountMode'], 'buyer'),
        emailVerified: toBoolVal(j['emailVerified'], true),
        token: toStrVal(j['token']),
        lastUsedAt: toStrVal(j['lastUsedAt']),
      );

  Map<String, dynamic> toJson() => {
        'uid': uid,
        'email': email,
        'displayName': displayName,
        'accountMode': accountMode,
        'emailVerified': emailVerified,
        'token': token,
        'lastUsedAt': lastUsedAt,
      };
}

class AccessProfile {
  final String email;
  final bool isAdmin;
  final bool isPrimaryAdmin;
  final bool isEmployee;
  final List<String> adminEmails;

  const AccessProfile({
    this.email = '',
    this.isAdmin = false,
    this.isPrimaryAdmin = false,
    this.isEmployee = false,
    this.adminEmails = const [],
  });

  factory AccessProfile.fromJson(Map<String, dynamic> j) => AccessProfile(
        email: toStrVal(j['email']),
        isAdmin: toBoolVal(j['isAdmin']),
        isPrimaryAdmin: toBoolVal(j['isPrimaryAdmin']),
        isEmployee: toBoolVal(j['isEmployee']),
        adminEmails: toStrList(j['adminEmails']),
      );
}

class GoogleAuthConfig {
  final bool configured;
  final String clientId;

  const GoogleAuthConfig({required this.configured, required this.clientId});

  factory GoogleAuthConfig.fromJson(Map<String, dynamic> j) => GoogleAuthConfig(
        configured: toBoolVal(j['configured']),
        clientId: toStrVal(j['clientId']).trim(),
      );
}

class PasswordResetResult {
  final bool ok;
  final String email;
  final String delivery;
  final String verificationCode;
  final int expiresInMinutes;
  final String message;

  const PasswordResetResult({
    required this.ok,
    required this.email,
    required this.delivery,
    required this.verificationCode,
    required this.expiresInMinutes,
    required this.message,
  });

  factory PasswordResetResult.fromJson(Map<String, dynamic> j) => PasswordResetResult(
        ok: toBoolVal(j['ok'], true),
        email: toStrVal(j['email']),
        delivery: toStrVal(j['delivery'], 'on_screen'),
        verificationCode: toStrVal(j['verificationCode']),
        expiresInMinutes: toIntVal(j['expiresInMinutes'], 15),
        message: toStrVal(j['message'], 'Verification code generated.'),
      );
}

class UserProfile {
  final String uid;
  final String displayName;
  final String email;
  final String phone;
  final String addressLine;
  final String city;
  final String postalCode;
  final String accountMode;
  final int loyaltyPoints;
  final String status;
  final String deactivatedAt;

  const UserProfile({
    required this.uid,
    required this.displayName,
    required this.email,
    required this.phone,
    required this.addressLine,
    required this.city,
    required this.postalCode,
    required this.accountMode,
    required this.loyaltyPoints,
    this.status = 'active',
    this.deactivatedAt = '',
  });

  bool get isInactive => status.toLowerCase() == 'inactive';

  factory UserProfile.fromJson(Map<String, dynamic> j) => UserProfile(
        uid: toStrVal(j['uid']),
        displayName: toStrVal(j['displayName']),
        email: toStrVal(j['email']),
        phone: toStrVal(j['phone']),
        addressLine: toStrVal(j['addressLine']),
        city: toStrVal(j['city']),
        postalCode: toStrVal(j['postalCode']),
        accountMode: toStrVal(j['accountMode'], 'buyer'),
        loyaltyPoints: toIntVal(j['loyaltyPoints'], 50),
        status: toStrVal(j['status'], 'active'),
        deactivatedAt: toStrVal(j['deactivatedAt']),
      );
}

// ==================== SELLER, PAYOUTS & KYC ====================

class SellerStore {
  final String sellerId;
  final String storeName;
  final String tagline;
  final String categoryFocus;
  final List<String> registeredCategories;
  final String addressLine;
  final String city;
  final String postalCode;
  final bool gstVerified;

  const SellerStore({
    required this.sellerId,
    required this.storeName,
    required this.tagline,
    required this.categoryFocus,
    required this.registeredCategories,
    required this.addressLine,
    required this.city,
    required this.postalCode,
    required this.gstVerified,
  });

  factory SellerStore.fromJson(Map<String, dynamic> j) => SellerStore(
        sellerId: toStrVal(j['sellerId']),
        storeName: toStrVal(j['storeName']),
        tagline: toStrVal(j['tagline']),
        categoryFocus: toStrVal(j['categoryFocus'], 'Multi-Category Superstore'),
        registeredCategories: toStrList(j['registeredCategories']),
        addressLine: toStrVal(j['addressLine']),
        city: toStrVal(j['city']),
        postalCode: toStrVal(j['postalCode']),
        gstVerified: toBoolVal(j['gstVerified']),
      );
}

class SellerPayoutProfile {
  final String sellerId;
  final String beneficiaryName;
  final String bankName;
  final String accountLast4;
  final String ifscCode;
  final String upiId;
  final String gstNumber;
  final String settlementCycle;

  const SellerPayoutProfile({
    required this.sellerId,
    required this.beneficiaryName,
    required this.bankName,
    required this.accountLast4,
    required this.ifscCode,
    required this.upiId,
    required this.gstNumber,
    required this.settlementCycle,
  });

  factory SellerPayoutProfile.fromJson(Map<String, dynamic> j) => SellerPayoutProfile(
        sellerId: toStrVal(j['sellerId']),
        beneficiaryName: toStrVal(j['beneficiaryName']),
        bankName: toStrVal(j['bankName']),
        accountLast4: toStrVal(j['accountLast4']),
        ifscCode: toStrVal(j['ifscCode']),
        upiId: toStrVal(j['upiId']),
        gstNumber: toStrVal(j['gstNumber']),
        settlementCycle: toStrVal(j['settlementCycle'], 'T+2 Days'),
      );
}

class PayoutRecord {
  final String payoutId;
  final String sellerId;
  final String storeName;
  final double amount;
  final String method;
  final String status;
  final String referenceNote;
  final String createdAt;

  const PayoutRecord({
    required this.payoutId,
    required this.sellerId,
    required this.storeName,
    required this.amount,
    required this.method,
    required this.status,
    required this.referenceNote,
    required this.createdAt,
  });

  factory PayoutRecord.fromJson(Map<String, dynamic> j) => PayoutRecord(
        payoutId: toStrVal(j['payoutId']),
        sellerId: toStrVal(j['sellerId']),
        storeName: toStrVal(j['storeName'], 'Seller'),
        amount: toDoubleVal(j['amount']),
        method: toStrVal(j['method'], 'Bank Transfer'),
        status: toStrVal(j['status'], 'requested'),
        referenceNote: toStrVal(j['referenceNote']),
        createdAt: toStrVal(j['createdAt']),
      );
}

class VendorKycRecord {
  final String kycId;
  final String userId;
  final String userEmail;
  final String vendorRole;
  final String businessName;
  final String legalName;
  final String proofType;
  final String proofNumberMasked;
  final String secondaryProofType;
  final String secondaryProofNumberMasked;
  final String documentId;
  final String documentFileName;
  final String documentMimeType;
  final String status;
  final String reviewNote;
  final String updatedAt;

  const VendorKycRecord({
    required this.kycId,
    required this.userId,
    required this.userEmail,
    required this.vendorRole,
    required this.businessName,
    required this.legalName,
    required this.proofType,
    required this.proofNumberMasked,
    this.secondaryProofType = '',
    this.secondaryProofNumberMasked = '',
    this.documentId = '',
    this.documentFileName = '',
    this.documentMimeType = '',
    required this.status,
    this.reviewNote = '',
    this.updatedAt = '',
  });

  bool get isVerified => status == 'verified';
  bool get isPending => status == 'pending_review';
  bool get isRejected => status == 'rejected';

  factory VendorKycRecord.fromJson(Map<String, dynamic> j) => VendorKycRecord(
        kycId: toStrVal(j['kycId']),
        userId: toStrVal(j['userId']),
        userEmail: toStrVal(j['userEmail']),
        vendorRole: toStrVal(j['vendorRole'], 'seller'),
        businessName: toStrVal(j['businessName']),
        legalName: toStrVal(j['legalName']),
        proofType: toStrVal(j['proofType'], 'PAN Card'),
        proofNumberMasked: toStrVal(j['proofNumberMasked'], toStrVal(j['proofNumber'])),
        secondaryProofType: toStrVal(j['secondaryProofType']),
        secondaryProofNumberMasked: toStrVal(j['secondaryProofNumberMasked']),
        documentId: toStrVal(j['documentId']),
        documentFileName: toStrVal(j['documentFileName']),
        documentMimeType: toStrVal(j['documentMimeType']),
        status: toStrVal(j['status'], 'pending_review'),
        reviewNote: toStrVal(j['reviewNote']),
        updatedAt: toStrVal(j['updatedAt'], toStrVal(j['submittedAt'])),
      );
}

// ==================== PRODUCTS, CART, WISHLIST & COUPONS ====================

class Product {
  final String productId;
  final String sellerId;
  final String storeName;
  final String title;
  final String brand;
  final String category;
  final String subCategory;
  final String description;
  final double price;
  final double mrp;
  final int stock;
  final List<String> sizes;
  final Map<String, int> sizeStock;
  final String color;
  final String imageUrl;
  final List<String> imageUrls;
  final String sellerCity;
  final String sellerAreaName;
  final String stockPincode;
  final String fabric;
  final String status;
  final Map<String, String> attributes;
  final int outOfStockDays;
  final bool outOfStockAlertOver30Days;

  const Product({
    required this.productId,
    required this.sellerId,
    required this.storeName,
    required this.title,
    required this.brand,
    required this.category,
    required this.subCategory,
    required this.description,
    required this.price,
    required this.mrp,
    required this.stock,
    required this.sizes,
    required this.sizeStock,
    this.color = '',
    required this.imageUrl,
    required this.imageUrls,
    required this.sellerCity,
    this.sellerAreaName = '',
    required this.stockPincode,
    required this.fabric,
    required this.status,
    this.attributes = const {},
    this.outOfStockDays = 0,
    this.outOfStockAlertOver30Days = false,
  });

  int get discountPercent {
    if (mrp <= price || mrp <= 0) return 0;
    return (((mrp - price) / mrp) * 100).round();
  }

  bool get isFood => category.toLowerCase().contains('food');
  bool get isGrocery => category.toLowerCase().contains('grocer');
  bool get isPharmacy => category.toLowerCase().contains('health') || category.toLowerCase().contains('pharmacy');
  bool get isQuickOnly => isFood || isGrocery;
  String get deliveryType => isQuickOnly
      ? 'quick'
      : ((attributes['deliveryType'] ?? '').toLowerCase() == 'quick' ? 'quick' : 'normal');
  bool get isQuickDeliveryEnabled => deliveryType == 'quick';
  bool get isOutOfStock => stock <= 0 || status != 'active';

  int availableStockForSize(String size) {
    if (sizeStock.containsKey(size)) return sizeStock[size] ?? 0;
    return stock;
  }

  List<String> get galleryImages {
    final out = <String>[];
    if (imageUrl.isNotEmpty) out.add(imageUrl);
    for (final u in imageUrls) {
      if (u.isNotEmpty && !out.contains(u)) out.add(u);
    }
    return out;
  }

  String resolveImageUrl(String baseUrl) {
    final raw = galleryImages.isNotEmpty ? galleryImages.first : '';
    if (raw.isEmpty) return '';
    if (raw.startsWith('data:image/')) return raw;
    if (raw.startsWith('http://') || raw.startsWith('https://')) return raw;
    if (raw.startsWith('/')) return '$baseUrl$raw';
    return '$baseUrl/$raw';
  }

  factory Product.fromJson(Map<String, dynamic> j) {
    final parsedSizes = toStrList(j['sizes']);
    return Product(
      productId: toStrVal(j['productId']),
      sellerId: toStrVal(j['sellerId']),
      storeName: toStrVal(j['storeName'], 'D-Zone Partner'),
      title: toStrVal(j['title'], 'D-Zone Product'),
      brand: toStrVal(j['brand'], 'D-Zone'),
      category: toStrVal(j['category'], 'Apparel & Fashion'),
      subCategory: toStrVal(j['subCategory']),
      description: toStrVal(j['description']),
      price: toDoubleVal(j['price']),
      mrp: toDoubleVal(j['mrp'], toDoubleVal(j['price'])),
      stock: toIntVal(j['stock']),
      sizes: parsedSizes.isEmpty ? ['Standard'] : parsedSizes,
      sizeStock: toIntMap(j['sizeStock']),
      color: toStrVal(j['color']),
      imageUrl: toStrVal(j['imageUrl']),
      imageUrls: toStrList(j['imageUrls']),
      sellerCity: toStrVal(j['sellerCity']),
      sellerAreaName: toStrVal(j['sellerAreaName']),
      stockPincode: toStrVal(j['stockPincode'], toStrVal(j['sellerPostalCode'])),
      fabric: toStrVal(j['fabric']),
      status: toStrVal(j['status'], 'active'),
      attributes: toStrMap(j['attributes']),
      outOfStockDays: toIntVal(j['outOfStockDays']),
      outOfStockAlertOver30Days: toBoolVal(j['outOfStockAlertOver30Days']),
    );
  }
}

class CartItem {
  final String cartItemId;
  final String productId;
  final String title;
  final String storeName;
  final String size;
  final int quantity;
  final double price;
  final double mrp;
  final String imageUrl;

  const CartItem({
    required this.cartItemId,
    required this.productId,
    required this.title,
    required this.storeName,
    required this.size,
    required this.quantity,
    required this.price,
    required this.mrp,
    required this.imageUrl,
  });

  factory CartItem.fromJson(Map<String, dynamic> j) => CartItem(
        cartItemId: toStrVal(j['cartItemId']),
        productId: toStrVal(j['productId']),
        title: toStrVal(j['title'], toStrVal(j['productTitle'], 'Item')),
        storeName: toStrVal(j['storeName'], 'D-Zone Partner'),
        size: toStrVal(j['size'], 'Standard'),
        quantity: toIntVal(j['quantity'], 1),
        price: toDoubleVal(j['price'], toDoubleVal(j['unitPrice'])),
        mrp: toDoubleVal(j['mrp'], toDoubleVal(j['price'])),
        imageUrl: toStrVal(j['imageUrl']),
      );
}

class ShoppingListItem {
  final String id;
  final String productId;
  final String title;
  final String brand;
  final String category;
  final String size;
  final double price;
  final String imageUrl;
  final int quantity;

  const ShoppingListItem({
    required this.id,
    required this.productId,
    required this.title,
    required this.brand,
    required this.category,
    this.size = 'Standard',
    required this.price,
    required this.imageUrl,
    required this.quantity,
  });

  factory ShoppingListItem.fromJson(Map<String, dynamic> j) => ShoppingListItem(
        id: toStrVal(j['listItemId'], toStrVal(j['id'], toStrVal(j['itemId']))),
        productId: toStrVal(j['productId']),
        title: toStrVal(j['title'], toStrVal(j['productTitle'], 'Staple')),
        brand: toStrVal(j['brand'], 'D-Zone'),
        category: toStrVal(j['category'], 'Groceries & Essentials'),
        size: toStrVal(j['size'], 'Standard'),
        price: toDoubleVal(j['price']),
        imageUrl: toStrVal(j['imageUrl']),
        quantity: toIntVal(j['quantity'], 1),
      );
}

class OrderRecord {
  final String orderId;
  final String orderNumber;
  final String sellerId;
  final String buyerId;
  final String buyerName;
  final String buyerPhone;
  final String productId;
  final String productTitle;
  final String productImage;
  final String storeName;
  final String size;
  final int quantity;
  final double totalAmount;
  final double unitPrice;
  final String couponCode;
  final double couponDiscount;
  final int loyaltyPointsRedeemed;
  final int loyaltyPointsEarned;
  final String status;
  final String paymentMethod;
  final String shippingAddress;
  final String shippingCity;
  final String shippingPostalCode;
  final String trackingCode;
  final String deliverySpeedMode;
  final String deliverySlot;
  final bool sameDayDelivery;
  final String deliverySla;
  final String createdAt;

  const OrderRecord({
    required this.orderId,
    required this.orderNumber,
    this.sellerId = '',
    this.buyerId = '',
    this.buyerName = '',
    this.buyerPhone = '',
    required this.productId,
    required this.productTitle,
    this.productImage = '',
    required this.storeName,
    required this.size,
    required this.quantity,
    required this.totalAmount,
    this.unitPrice = 0,
    this.couponCode = '',
    this.couponDiscount = 0,
    this.loyaltyPointsRedeemed = 0,
    this.loyaltyPointsEarned = 0,
    required this.status,
    required this.paymentMethod,
    this.shippingAddress = '',
    required this.shippingCity,
    required this.shippingPostalCode,
    this.trackingCode = '',
    this.deliverySpeedMode = 'normal',
    this.deliverySlot = '',
    this.sameDayDelivery = false,
    this.deliverySla = '',
    required this.createdAt,
  });

  factory OrderRecord.fromJson(Map<String, dynamic> j) => OrderRecord(
        orderId: toStrVal(j['orderId']),
        orderNumber: toStrVal(j['orderNumber'], toStrVal(j['orderId'])),
        sellerId: toStrVal(j['sellerId']),
        buyerId: toStrVal(j['buyerId']),
        buyerName: toStrVal(j['buyerName']),
        buyerPhone: toStrVal(j['buyerPhone']),
        productId: toStrVal(j['productId']),
        productTitle: toStrVal(j['productTitle'], 'D-Zone Order'),
        productImage: toStrVal(j['productImage'], toStrVal(j['imageUrl'])),
        storeName: toStrVal(j['storeName'], 'D-Zone Partner'),
        size: toStrVal(j['size'], 'Standard'),
        quantity: toIntVal(j['quantity'], 1),
        totalAmount: toDoubleVal(j['totalAmount']),
        unitPrice: toDoubleVal(j['unitPrice']),
        couponCode: toStrVal(j['couponCode']),
        couponDiscount: toDoubleVal(j['couponDiscount']),
        loyaltyPointsRedeemed: toIntVal(j['loyaltyPointsRedeemed']),
        loyaltyPointsEarned: toIntVal(j['loyaltyPointsEarned']),
        status: toStrVal(j['status'], 'placed'),
        paymentMethod: toStrVal(j['paymentMethod'], 'COD'),
        shippingAddress: toStrVal(j['shippingAddress']),
        shippingCity: toStrVal(j['shippingCity']),
        shippingPostalCode: toStrVal(j['shippingPostalCode']),
        trackingCode: toStrVal(j['trackingCode']),
        deliverySpeedMode: toStrVal(j['deliverySpeedMode'], 'normal'),
        deliverySlot: toStrVal(j['deliverySlot']),
        sameDayDelivery: toBoolVal(j['sameDayDelivery']),
        deliverySla: toStrVal(j['deliverySla']),
        createdAt: toStrVal(j['createdAt']),
      );
}

class OrderStageSummary {
  final String badge;
  final String headline;
  final String detail;
  final String pendingWith;
  final int stepIndex; // 0..4 for local stepper, -1 for cancelled/returning
  final String tone; // 'amber' | 'blue' | 'emerald' | 'crimson'

  const OrderStageSummary({
    required this.badge,
    required this.headline,
    required this.detail,
    required this.pendingWith,
    required this.stepIndex,
    required this.tone,
  });
}

OrderStageSummary describeOrderStage(
  String rawStage, {
  String storeName = '',
  String pickupCity = '',
  String shippingCity = '',
  String deliveryBoyName = '',
  String hubName = '',
  String courierPartner = '',
}) {
  final s = rawStage.trim().toLowerCase();
  final store = storeName.trim().isNotEmpty ? storeName.trim() : 'Seller';
  final storeLoc = pickupCity.trim().isNotEmpty ? '$store (${pickupCity.trim()})' : store;
  final rider = deliveryBoyName.trim().isNotEmpty ? deliveryBoyName.trim() : 'Delivery boy';
  final hub = hubName.trim().isNotEmpty
      ? hubName.trim()
      : (courierPartner.trim().isNotEmpty ? '${courierPartner.trim()} Hub' : 'Courier Hub');
  final dropCity = shippingCity.trim().isNotEmpty ? shippingCity.trim() : 'your address';

  switch (s) {
    case 'placed':
      return OrderStageSummary(
        badge: 'WITH SELLER',
        headline: 'Pending with seller',
        detail: '$storeLoc needs to confirm your order and start packing.',
        pendingWith: 'Seller · $storeLoc',
        stepIndex: 0,
        tone: 'amber',
      );
    case 'confirmed':
      return OrderStageSummary(
        badge: 'PACKING',
        headline: 'Seller is packing your order',
        detail: '$storeLoc is packing your item and getting it ready for pickup.',
        pendingWith: 'Seller · $storeLoc',
        stepIndex: 1,
        tone: 'blue',
      );
    case 'packed':
    case 'ready_for_pickup':
      return OrderStageSummary(
        badge: 'NEEDS PICKUP',
        headline: 'Delivery boy needs to pick up',
        detail: 'Packed at $storeLoc · Waiting for a delivery boy to pick up the parcel.',
        pendingWith: deliveryBoyName.trim().isNotEmpty
            ? 'Delivery boy · $rider'
            : 'Delivery boy pool (waiting pickup)',
        stepIndex: 2,
        tone: 'amber',
      );
    case 'picked':
      return OrderStageSummary(
        badge: 'PICKED UP',
        headline: 'Picked up by delivery boy',
        detail: '$rider picked up your parcel from $storeLoc.',
        pendingWith: 'Delivery boy · $rider',
        stepIndex: 3,
        tone: 'blue',
      );
    case 'taken':
    case 'shipped':
    case 'out_for_delivery':
      return OrderStageSummary(
        badge: 'WITH DELIVERY BOY',
        headline: 'Ready to deliver · On the way',
        detail: '$rider is on the way to $dropCity with your package.',
        pendingWith: 'Delivery boy · $rider',
        stepIndex: 3,
        tone: 'emerald',
      );
    case 'handed_to_hub':
      return OrderStageSummary(
        badge: 'AT ORIGIN HUB',
        headline: 'At courier origin hub',
        detail: 'Package handed to $hub${pickupCity.trim().isNotEmpty ? " (${pickupCity.trim()})" : ""}.',
        pendingWith: 'Hub team · $hub',
        stepIndex: 2,
        tone: 'blue',
      );
    case 'in_transit_hub':
      return OrderStageSummary(
        badge: 'IN TRANSIT',
        headline: 'In transit between hubs',
        detail: 'Moving from $hub towards $dropCity hub.',
        pendingWith: 'Courier transit · $hub',
        stepIndex: 3,
        tone: 'blue',
      );
    case 'at_dest_hub':
      return OrderStageSummary(
        badge: 'AT DEST HUB',
        headline: 'At destination hub · Needs delivery boy',
        detail: 'Arrived at $dropCity hub · Waiting for delivery boy assignment.',
        pendingWith: 'Destination hub · $dropCity',
        stepIndex: 3,
        tone: 'amber',
      );
    case 'hub_out_for_delivery':
      return OrderStageSummary(
        badge: 'OUT FOR DELIVERY',
        headline: 'With delivery boy · Out for delivery',
        detail: '$rider is out for final delivery in $dropCity.',
        pendingWith: 'Delivery boy · $rider',
        stepIndex: 3,
        tone: 'emerald',
      );
    case 'returning_to_seller':
      return OrderStageSummary(
        badge: 'RETURNING',
        headline: 'Delivery boy returning to seller',
        detail: 'Cancelled order is being returned to $storeLoc.',
        pendingWith: 'Delivery boy · $rider',
        stepIndex: -1,
        tone: 'crimson',
      );
    case 'returned_to_seller':
      return OrderStageSummary(
        badge: 'AT SELLER',
        headline: 'Returned to seller · Closing soon',
        detail: '$storeLoc is verifying the returned parcel to close this order.',
        pendingWith: 'Seller · $storeLoc',
        stepIndex: -1,
        tone: 'amber',
      );
    case 'delivered':
      return OrderStageSummary(
        badge: 'DELIVERED',
        headline: 'Delivered to you',
        detail: 'Package delivered to $dropCity.',
        pendingWith: 'Completed',
        stepIndex: 4,
        tone: 'emerald',
      );
    case 'cancelled':
    case 'closed_cancelled':
      return const OrderStageSummary(
        badge: 'CANCELLED',
        headline: 'Order cancelled',
        detail: 'This order has been cancelled and closed.',
        pendingWith: 'Closed',
        stepIndex: -1,
        tone: 'crimson',
      );
    default:
      return OrderStageSummary(
        badge: s.replaceAll('_', ' ').toUpperCase(),
        headline: s.replaceAll('_', ' '),
        detail: 'Order currently with $storeLoc.',
        pendingWith: storeLoc,
        stepIndex: 0,
        tone: 'blue',
      );
  }
}

class Coupon {
  final String code;
  final String title;
  final String description;
  final double minOrder;
  final double discountValue;
  final String discountType;
  final double maxDiscount;

  const Coupon({
    required this.code,
    required this.title,
    required this.description,
    required this.minOrder,
    required this.discountValue,
    required this.discountType,
    required this.maxDiscount,
  });

  factory Coupon.fromJson(Map<String, dynamic> j) => Coupon(
        code: toStrVal(j['code']),
        title: toStrVal(j['title']),
        description: toStrVal(j['description']),
        minOrder: toDoubleVal(j['minOrder']),
        discountValue: toDoubleVal(j['discountValue']),
        discountType: toStrVal(j['discountType'], 'flat'),
        maxDiscount: toDoubleVal(j['maxDiscount']),
      );
}

class CouponValidationResult {
  final bool valid;
  final String couponCode;
  final double couponDiscount;
  final int loyaltyPointsUsed;
  final double loyaltyDiscount;
  final double totalDiscount;
  final double payableAmount;
  final int estimatedPointsEarned;
  final String message;

  const CouponValidationResult({
    required this.valid,
    required this.couponCode,
    required this.couponDiscount,
    required this.loyaltyPointsUsed,
    required this.loyaltyDiscount,
    required this.totalDiscount,
    required this.payableAmount,
    this.estimatedPointsEarned = 0,
    required this.message,
  });

  factory CouponValidationResult.fromJson(Map<String, dynamic> j) => CouponValidationResult(
        valid: toBoolVal(j['ok'], toBoolVal(j['valid'], toDoubleVal(j['couponDiscount']) > 0)),
        couponCode: toStrVal(j['couponCode']),
        couponDiscount: toDoubleVal(j['couponDiscount'], toDoubleVal(j['discountAmount'])),
        loyaltyPointsUsed: toIntVal(j['loyaltyPointsRedeemed'], toIntVal(j['loyaltyPointsUsed'])),
        loyaltyDiscount: toDoubleVal(j['loyaltyDiscount']),
        totalDiscount: toDoubleVal(j['totalDiscount'], toDoubleVal(j['discountAmount'])),
        payableAmount: toDoubleVal(
          j['finalSubtotal'],
          toDoubleVal(j['payableAmount'], toDoubleVal(j['finalTotal'])),
        ),
        estimatedPointsEarned: toIntVal(j['estimatedPointsEarned']),
        message: toStrVal(j['message']),
      );
}

class PaymentConfig {
  final bool configured;
  final String mode;
  final String gateway;
  final String keyId;

  const PaymentConfig({
    this.configured = false,
    this.mode = 'unconfigured',
    this.gateway = 'razorpay',
    this.keyId = '',
  });

  factory PaymentConfig.fromJson(Map<String, dynamic> j) => PaymentConfig(
        configured: toBoolVal(j['configured']),
        mode: toStrVal(j['mode'], 'unconfigured'),
        gateway: toStrVal(j['gateway'], 'razorpay'),
        keyId: toStrVal(j['keyId']),
      );
}

// ==================== COMMERCE OPS: TRACKING, RETURNS, REVIEWS ====================

class QuickRangeResult {
  final bool eligible;
  final double distanceKm;
  final double maxKm;
  final String sellerPin;
  final String buyerPin;
  final String sellerCity;
  final String buyerCity;
  final String reason;

  const QuickRangeResult({
    required this.eligible,
    this.distanceKm = -1,
    this.maxKm = 20,
    this.sellerPin = '',
    this.buyerPin = '',
    this.sellerCity = '',
    this.buyerCity = '',
    this.reason = '',
  });

  factory QuickRangeResult.fromJson(Map<String, dynamic> j) => QuickRangeResult(
        eligible: toBoolVal(j['eligible']),
        distanceKm: toDoubleVal(j['distanceKm'], -1),
        maxKm: toDoubleVal(j['maxKm'], 20),
        sellerPin: toStrVal(j['sellerPin']),
        buyerPin: toStrVal(j['buyerPin']),
        sellerCity: toStrVal(j['sellerCity']),
        buyerCity: toStrVal(j['buyerCity']),
        reason: toStrVal(j['reason']),
      );
}

List<({double lat, double lng})> _parseCoordList(dynamic raw) {
  if (raw is! List) return const [];
  final out = <({double lat, double lng})>[];
  for (final item in raw) {
    if (item is Map) {
      final lat = toDoubleVal(item['lat']);
      final lng = toDoubleVal(item['lng']);
      if (lat.abs() > 0.001 && lng.abs() > 0.001) {
        out.add((lat: lat, lng: lng));
      }
    }
  }
  return out;
}

class OrderTrackingInfo {
  final String orderId;
  final String orderNumber;
  final String dispatchId;
  final String trackingCode;
  final String stage;
  final String statusHeadline;
  final String currentLocationLabel;
  final String pendingWithRole;
  final String pendingWithName;
  final String pendingWithContact;
  final String pendingWithAction;
  final String deliverySpeedMode;
  final String deliverySla;
  final bool sameDayDelivery;
  final String productTitle;
  final String storeName;
  final String buyerName;
  final String shippingAddress;
  final String pickupCity;
  final String shippingCity;
  final String shippingPostalCode;
  final String deliveryBoyName;
  final String deliveryNote;
  final String deliveryMode;
  final String courierPartner;
  final String courierTrackingId;
  final String hubName;
  final String hubStatus;
  final double distanceKm;
  final double remainingDistanceKm;
  final int etaMinutes;
  final double pickupLat;
  final double pickupLng;
  final double riderLat;
  final double riderLng;
  final double dropLat;
  final double dropLng;
  final double riderSpeedKmh;
  final double riderHeadingDeg;
  final bool gpsLiveActive;
  final List<({double lat, double lng})> waypoints;
  final List<({double lat, double lng})> remainingWaypoints;
  final List<({double lat, double lng})> gpsTrail;
  final String lastUpdatedAt;

  const OrderTrackingInfo({
    required this.orderId,
    required this.orderNumber,
    this.dispatchId = '',
    this.trackingCode = '',
    required this.stage,
    this.statusHeadline = '',
    this.currentLocationLabel = '',
    this.pendingWithRole = '',
    this.pendingWithName = '',
    this.pendingWithContact = '',
    this.pendingWithAction = '',
    this.deliverySpeedMode = 'normal',
    this.deliverySla = '',
    this.sameDayDelivery = false,
    this.productTitle = '',
    this.storeName = '',
    this.buyerName = '',
    this.shippingAddress = '',
    this.pickupCity = '',
    this.shippingCity = '',
    this.shippingPostalCode = '',
    this.deliveryBoyName = '',
    this.deliveryNote = '',
    this.deliveryMode = 'local',
    this.courierPartner = '',
    this.courierTrackingId = '',
    this.hubName = '',
    this.hubStatus = '',
    this.distanceKm = 0,
    this.remainingDistanceKm = 0,
    this.etaMinutes = 0,
    this.pickupLat = 0,
    this.pickupLng = 0,
    this.riderLat = 0,
    this.riderLng = 0,
    this.dropLat = 0,
    this.dropLng = 0,
    this.riderSpeedKmh = 0,
    this.riderHeadingDeg = 0,
    this.gpsLiveActive = false,
    this.waypoints = const [],
    this.remainingWaypoints = const [],
    this.gpsTrail = const [],
    this.lastUpdatedAt = '',
  });

  factory OrderTrackingInfo.fromJson(Map<String, dynamic> j) => OrderTrackingInfo(
        orderId: toStrVal(j['orderId']),
        orderNumber: toStrVal(j['orderNumber'], toStrVal(j['orderId'])),
        dispatchId: toStrVal(j['dispatchId']),
        trackingCode: toStrVal(j['trackingCode']),
        stage: toStrVal(j['stage'], 'placed'),
        statusHeadline: toStrVal(j['statusHeadline']),
        currentLocationLabel: toStrVal(j['currentLocationLabel']),
        pendingWithRole: toStrVal(j['pendingWithRole']),
        pendingWithName: toStrVal(j['pendingWithName']),
        pendingWithContact: toStrVal(j['pendingWithContact']),
        pendingWithAction: toStrVal(j['pendingWithAction']),
        deliverySpeedMode: toStrVal(j['deliverySpeedMode'], 'normal'),
        deliverySla: toStrVal(j['deliverySla']),
        sameDayDelivery: toBoolVal(j['sameDayDelivery']),
        productTitle: toStrVal(j['productTitle']),
        storeName: toStrVal(j['storeName']),
        buyerName: toStrVal(j['buyerName']),
        shippingAddress: toStrVal(j['shippingAddress']),
        pickupCity: toStrVal(j['pickupCity']),
        shippingCity: toStrVal(j['shippingCity']),
        shippingPostalCode: toStrVal(j['shippingPostalCode']),
        deliveryBoyName: toStrVal(j['deliveryBoyName']),
        deliveryNote: toStrVal(j['deliveryNote']),
        deliveryMode: toStrVal(j['deliveryMode'], 'local'),
        courierPartner: toStrVal(j['courierPartner']),
        courierTrackingId: toStrVal(j['courierTrackingId']),
        hubName: toStrVal(j['hubName']),
        hubStatus: toStrVal(j['hubStatus']),
        distanceKm: toDoubleVal(j['distanceKm']),
        remainingDistanceKm: toDoubleVal(j['remainingDistanceKm']),
        etaMinutes: toIntVal(j['etaMinutes']),
        pickupLat: toDoubleVal(j['pickupLat']),
        pickupLng: toDoubleVal(j['pickupLng']),
        riderLat: toDoubleVal(j['riderLat']),
        riderLng: toDoubleVal(j['riderLng']),
        dropLat: toDoubleVal(j['dropLat']),
        dropLng: toDoubleVal(j['dropLng']),
        riderSpeedKmh: toDoubleVal(j['riderSpeedKmh']),
        riderHeadingDeg: toDoubleVal(j['riderHeadingDeg']),
        gpsLiveActive: toBoolVal(j['gpsLiveActive']),
        waypoints: _parseCoordList(j['waypoints']),
        remainingWaypoints: _parseCoordList(j['remainingWaypoints']),
        gpsTrail: _parseCoordList(j['gpsTrail']),
        lastUpdatedAt: toStrVal(j['lastLocationUpdatedAt']),
      );
}

String detectCardBrand(String rawNumber) {
  final d = rawNumber.replaceAll(RegExp(r'\D'), '');
  if (d.startsWith('4')) return 'Visa';
  if (RegExp(r'^(5[1-5]|2[2-7])').hasMatch(d)) return 'Mastercard';
  if (RegExp(r'^(34|37)').hasMatch(d)) return 'Amex';
  if (RegExp(r'^(60|65|81|82|508)').hasMatch(d)) return 'RuPay';
  return 'Card';
}

String extractCardLast4(String rawNumber) {
  final d = rawNumber.replaceAll(RegExp(r'\D'), '');
  return d.length >= 4 ? d.substring(d.length - 4) : '';
}

class SavedAddress {
  final String addressId;
  final String label;
  final String recipientName;
  final String phone;
  final String addressLine;
  final String city;
  final String postalCode;
  final bool isDefault;
  final String lastUsedAt;

  const SavedAddress({
    required this.addressId,
    this.label = 'Home',
    this.recipientName = '',
    this.phone = '',
    required this.addressLine,
    required this.city,
    this.postalCode = '',
    this.isDefault = false,
    this.lastUsedAt = '',
  });

  String get formattedSummary => [addressLine, city, postalCode].where((e) => e.trim().isNotEmpty).join(', ');

  Map<String, dynamic> toJson() => {
        'addressId': addressId,
        'label': label,
        'recipientName': recipientName,
        'phone': phone,
        'addressLine': addressLine,
        'city': city,
        'postalCode': postalCode,
        'isDefault': isDefault,
        'lastUsedAt': lastUsedAt,
      };

  factory SavedAddress.fromJson(Map<String, dynamic> j) => SavedAddress(
        addressId: toStrVal(j['addressId']),
        label: toStrVal(j['label'], 'Home'),
        recipientName: toStrVal(j['recipientName']),
        phone: toStrVal(j['phone']),
        addressLine: toStrVal(j['addressLine']),
        city: toStrVal(j['city']),
        postalCode: toStrVal(j['postalCode']),
        isDefault: toBoolVal(j['isDefault'], toBoolVal(j['default'])),
        lastUsedAt: toStrVal(j['lastUsedAt'], toStrVal(j['updatedAt'])),
      );
}

/// Masked bank card metadata ONLY (brand, last 4 digits, expiry, cardholder name).
/// Full card numbers and CVV are NEVER stored.
class SavedCard {
  final String cardId;
  final String label;
  final String cardholderName;
  final String brand;
  final String last4;
  final int expiryMonth;
  final int expiryYear;
  final bool isDefault;
  final String lastUsedAt;

  const SavedCard({
    required this.cardId,
    this.label = '',
    this.cardholderName = '',
    this.brand = 'Card',
    required this.last4,
    this.expiryMonth = 12,
    this.expiryYear = 2029,
    this.isDefault = false,
    this.lastUsedAt = '',
  });

  String get maskedNumber => '•••• •••• •••• $last4';
  String get expiryFormatted => '${expiryMonth.toString().padLeft(2, '0')}/$expiryYear';

  Map<String, dynamic> toJson() => {
        'cardId': cardId,
        'label': label,
        'cardholderName': cardholderName,
        'brand': brand,
        'last4': last4,
        'expiryMonth': expiryMonth,
        'expiryYear': expiryYear,
        'isDefault': isDefault,
        'lastUsedAt': lastUsedAt,
      };

  factory SavedCard.fromJson(Map<String, dynamic> j) => SavedCard(
        cardId: toStrVal(j['cardId']),
        label: toStrVal(j['label']),
        cardholderName: toStrVal(j['cardholderName']),
        brand: toStrVal(j['brand'], 'Card'),
        last4: toStrVal(j['last4']),
        expiryMonth: toIntVal(j['expiryMonth'], 12),
        expiryYear: toIntVal(j['expiryYear'], 2029),
        isDefault: toBoolVal(j['isDefault'], toBoolVal(j['default'])),
        lastUsedAt: toStrVal(j['lastUsedAt'], toStrVal(j['updatedAt'])),
      );
}

class ProductRecommendations {
  final String source;
  final String reason;
  final List<Product> products;

  const ProductRecommendations({
    this.source = 'popular',
    this.reason = '',
    this.products = const [],
  });

  factory ProductRecommendations.fromJson(Map<String, dynamic> j) => ProductRecommendations(
        source: toStrVal(j['source'], 'popular'),
        reason: toStrVal(j['reason']),
        products: j['products'] is List
            ? (j['products'] as List)
                .whereType<Map>()
                .map((e) => Product.fromJson(Map<String, dynamic>.from(e)))
                .toList()
            : const [],
      );
}

class DeliveryDispatch {
  final String dispatchId;
  final String orderId;
  final String orderNumber;
  final String storeName;
  final String pickupCity;
  final String buyerName;
  final String buyerPhone;
  final String shippingAddress;
  final String shippingCity;
  final String shippingPostalCode;
  final String productTitle;
  final String paymentMethod;
  final double totalAmount;
  final String stage;
  final String trackingCode;
  final String deliveryNote;
  final String deliveryMode;
  final String courierPartner;
  final String courierTrackingId;
  final String hubName;
  final String hubStatus;
  final String hubConnectionMode;

  const DeliveryDispatch({
    required this.dispatchId,
    required this.orderId,
    required this.orderNumber,
    required this.storeName,
    this.pickupCity = '',
    required this.buyerName,
    required this.buyerPhone,
    required this.shippingAddress,
    required this.shippingCity,
    required this.shippingPostalCode,
    required this.productTitle,
    required this.paymentMethod,
    required this.totalAmount,
    required this.stage,
    this.trackingCode = '',
    this.deliveryNote = '',
    this.deliveryMode = 'local',
    this.courierPartner = '',
    this.courierTrackingId = '',
    this.hubName = '',
    this.hubStatus = '',
    this.hubConnectionMode = '',
  });

  bool get isIntercityHub {
    if (deliveryMode == 'intercity_hub') return true;
    final p = pickupCity.trim().toLowerCase();
    final s = shippingCity.trim().toLowerCase();
    if (p.isNotEmpty && s.isNotEmpty && p != s) return true;
    return isHubStage;
  }

  bool get isHubStage =>
      stage == 'handed_to_hub' ||
      stage == 'in_transit_hub' ||
      stage == 'at_dest_hub' ||
      stage == 'hub_out_for_delivery';

  factory DeliveryDispatch.fromJson(Map<String, dynamic> j) => DeliveryDispatch(
        dispatchId: toStrVal(j['dispatchId']),
        orderId: toStrVal(j['orderId']),
        orderNumber: toStrVal(j['orderNumber'], toStrVal(j['orderId'])),
        storeName: toStrVal(j['storeName']),
        pickupCity: toStrVal(j['pickupCity']),
        buyerName: toStrVal(j['buyerName']),
        buyerPhone: toStrVal(j['buyerPhone']),
        shippingAddress: toStrVal(j['shippingAddress']),
        shippingCity: toStrVal(j['shippingCity']),
        shippingPostalCode: toStrVal(j['shippingPostalCode']),
        productTitle: toStrVal(j['productTitle']),
        paymentMethod: toStrVal(j['paymentMethod'], 'COD'),
        totalAmount: toDoubleVal(j['totalAmount']),
        stage: toStrVal(j['stage'], 'ready_for_pickup'),
        trackingCode: toStrVal(j['trackingCode']),
        deliveryNote: toStrVal(j['deliveryNote']),
        deliveryMode: toStrVal(j['deliveryMode'], 'local'),
        courierPartner: toStrVal(j['courierPartner']),
        courierTrackingId: toStrVal(j['courierTrackingId']),
        hubName: toStrVal(j['hubName']),
        hubStatus: toStrVal(j['hubStatus']),
        hubConnectionMode: toStrVal(j['hubConnectionMode']),
      );
}

class CustomerReview {
  final String reviewId;
  final String orderId;
  final String productId;
  final String productTitle;
  final String sellerId;
  final String storeName;
  final String buyerName;
  final int rating;
  final String title;
  final String comment;
  final String sellerReply;
  final String createdAt;

  const CustomerReview({
    required this.reviewId,
    required this.orderId,
    required this.productId,
    required this.productTitle,
    required this.sellerId,
    required this.storeName,
    required this.buyerName,
    required this.rating,
    required this.title,
    required this.comment,
    this.sellerReply = '',
    this.createdAt = '',
  });

  factory CustomerReview.fromJson(Map<String, dynamic> j) => CustomerReview(
        reviewId: toStrVal(j['reviewId']),
        orderId: toStrVal(j['orderId']),
        productId: toStrVal(j['productId']),
        productTitle: toStrVal(j['productTitle']),
        sellerId: toStrVal(j['sellerId']),
        storeName: toStrVal(j['storeName']),
        buyerName: toStrVal(j['buyerName'], 'Customer'),
        rating: toIntVal(j['rating'], 5),
        title: toStrVal(j['title']),
        comment: toStrVal(j['comment']),
        sellerReply: j['reply'] is Map
            ? toStrVal((j['reply'] as Map)['body'])
            : toStrVal(j['sellerReply']),
        createdAt: toStrVal(j['createdAt']),
      );
}

class SellerScore {
  final String sellerId;
  final String storeName;
  final double averageRating;
  final int totalReviews;
  final int positiveReviews;
  final double positiveRate;
  final double trustScore;
  final String tier;
  final int fulfilledOrders;
  final int sellerCancelledCount;

  const SellerScore({
    required this.sellerId,
    this.storeName = '',
    required this.averageRating,
    required this.totalReviews,
    this.positiveReviews = 0,
    this.positiveRate = 100,
    required this.trustScore,
    this.tier = 'New Seller',
    this.fulfilledOrders = 0,
    this.sellerCancelledCount = 0,
  });

  factory SellerScore.fromJson(Map<String, dynamic> j) => SellerScore(
        sellerId: toStrVal(j['sellerId']),
        storeName: toStrVal(j['storeName']),
        averageRating: toDoubleVal(j['averageRating'], toDoubleVal(j['avgRating'])),
        totalReviews: toIntVal(j['totalReviews'], toIntVal(j['reviewCount'])),
        positiveReviews: toIntVal(j['positiveReviews']),
        positiveRate: toDoubleVal(j['positiveRate'], 100),
        trustScore: toDoubleVal(j['sellerScore'], toDoubleVal(j['trustScore'], toDoubleVal(j['score'], 100))),
        tier: toStrVal(j['tier'], 'New Seller'),
        fulfilledOrders: toIntVal(j['fulfilledOrders']),
        sellerCancelledCount: toIntVal(j['sellerCancelledCount']),
      );
}

class ReturnRequest {
  final String requestId;
  final String type;
  final String orderId;
  final String orderNumber;
  final String productTitle;
  final String storeName;
  final String buyerName;
  final int quantity;
  final double refundAmount;
  final String reasonCategory;
  final String reasonDetail;
  final String status;
  final String resolutionNote;
  final String createdAt;

  const ReturnRequest({
    required this.requestId,
    required this.type,
    required this.orderId,
    required this.orderNumber,
    required this.productTitle,
    required this.storeName,
    required this.buyerName,
    required this.quantity,
    required this.refundAmount,
    required this.reasonCategory,
    required this.reasonDetail,
    required this.status,
    this.resolutionNote = '',
    this.createdAt = '',
  });

  factory ReturnRequest.fromJson(Map<String, dynamic> j) => ReturnRequest(
        requestId: toStrVal(j['requestId']),
        type: toStrVal(j['type'], 'refund'),
        orderId: toStrVal(j['orderId']),
        orderNumber: toStrVal(j['orderNumber'], toStrVal(j['orderId'])),
        productTitle: toStrVal(j['productTitle']),
        storeName: toStrVal(j['storeName']),
        buyerName: toStrVal(j['buyerName']),
        quantity: toIntVal(j['quantity'], 1),
        refundAmount: toDoubleVal(j['refundAmount']),
        reasonCategory: toStrVal(j['reasonCategory']),
        reasonDetail: toStrVal(j['reasonDetail']),
        status: toStrVal(j['status'], 'requested'),
        resolutionNote: toStrVal(j['resolutionNote']),
        createdAt: toStrVal(j['createdAt']),
      );
}

// ==================== SERVICES ====================

class ServiceOffering {
  final String offeringId;
  final String providerId;
  final String businessName;
  final String category;
  final String title;
  final String description;
  final int durationMins;
  final double price;
  final double mrp;
  final double visitingCharge;
  final double serviceCharge;
  final double estimateMin;
  final double estimateMax;
  final String pricingUnit;
  final String estimateNote;
  final int warrantyDays;
  final String city;
  final int stock;
  final String status;

  const ServiceOffering({
    required this.offeringId,
    required this.providerId,
    required this.businessName,
    required this.category,
    required this.title,
    required this.description,
    required this.durationMins,
    required this.price,
    required this.mrp,
    this.visitingCharge = 0,
    this.serviceCharge = 0,
    this.estimateMin = 0,
    this.estimateMax = 0,
    this.pricingUnit = 'Per Service',
    this.estimateNote = '',
    required this.warrantyDays,
    required this.city,
    required this.stock,
    this.status = 'active',
  });

  int get discountPercent {
    if (mrp <= price || mrp <= 0) return 0;
    return (((mrp - price) / mrp) * 100).round();
  }

  factory ServiceOffering.fromJson(Map<String, dynamic> j) => ServiceOffering(
        offeringId: toStrVal(j['offeringId']),
        providerId: toStrVal(j['providerId']),
        businessName: toStrVal(j['businessName'], 'Verified Specialist'),
        category: toStrVal(j['category'], 'Home Service'),
        title: toStrVal(j['title'], 'Service Package'),
        description: toStrVal(j['description']),
        durationMins: toIntVal(j['durationMins'], 60),
        price: toDoubleVal(j['price']),
        mrp: toDoubleVal(j['mrp'], toDoubleVal(j['price'])),
        visitingCharge: toDoubleVal(j['visitingCharge']),
        serviceCharge: toDoubleVal(j['serviceCharge']),
        estimateMin: toDoubleVal(j['estimateMin']),
        estimateMax: toDoubleVal(j['estimateMax']),
        pricingUnit: toStrVal(j['pricingUnit'], 'Per Service'),
        estimateNote: toStrVal(j['estimateNote']),
        warrantyDays: toIntVal(j['warrantyDays']),
        city: toStrVal(j['city']),
        stock: toIntVal(j['stock'], 1),
        status: toStrVal(j['status'], 'active'),
      );
}

class ServiceProvider {
  final String providerId;
  final String businessName;
  final String ownerName;
  final List<String> categories;
  final String city;
  final String areaName;
  final String postalCode;
  final bool isOnline;
  final int completedJobs;
  final int experienceYears;
  final int radiusKm;

  const ServiceProvider({
    required this.providerId,
    required this.businessName,
    required this.ownerName,
    required this.categories,
    required this.city,
    required this.areaName,
    required this.postalCode,
    required this.isOnline,
    required this.completedJobs,
    required this.experienceYears,
    this.radiusKm = 15,
  });

  factory ServiceProvider.fromJson(Map<String, dynamic> j) => ServiceProvider(
        providerId: toStrVal(j['providerId']),
        businessName: toStrVal(j['businessName'], 'D-Zone Pro'),
        ownerName: toStrVal(j['ownerName']),
        categories: toStrList(j['categories']),
        city: toStrVal(j['city']),
        areaName: toStrVal(j['areaName']),
        postalCode: toStrVal(j['postalCode']),
        isOnline: j['isOnline'] == true,
        completedJobs: toIntVal(j['completedJobs']),
        experienceYears: toIntVal(j['experienceYears'], 1),
        radiusKm: toIntVal(j['radiusKm'], 15),
      );
}

class ServiceBooking {
  final String bookingId;
  final String bookingNumber;
  final String providerId;
  final String buyerName;
  final String buyerPhone;
  final String serviceAddress;
  final String category;
  final String serviceTitle;
  final double price;
  final double visitingCharge;
  final double serviceCharge;
  final String status;
  final String scheduledDate;
  final String scheduledSlot;
  final String city;
  final String completionOtp;
  final double quotedEstimateAmount;
  final String quotedBreakdownNote;
  final String estimateStatus;
  final bool estimateApproved;

  const ServiceBooking({
    required this.bookingId,
    required this.bookingNumber,
    this.providerId = '',
    this.buyerName = '',
    this.buyerPhone = '',
    this.serviceAddress = '',
    required this.category,
    required this.serviceTitle,
    required this.price,
    this.visitingCharge = 0,
    this.serviceCharge = 0,
    required this.status,
    required this.scheduledDate,
    required this.scheduledSlot,
    required this.city,
    this.completionOtp = '',
    this.quotedEstimateAmount = 0,
    this.quotedBreakdownNote = '',
    this.estimateStatus = 'initial',
    this.estimateApproved = false,
  });

  factory ServiceBooking.fromJson(Map<String, dynamic> j) {
    final estStatus = toStrVal(j['estimateStatus'], toBoolVal(j['estimateApproved']) ? 'approved' : 'initial').toLowerCase();
    return ServiceBooking(
      bookingId: toStrVal(j['bookingId']),
      bookingNumber: toStrVal(j['bookingNumber'], toStrVal(j['bookingId'])),
      providerId: toStrVal(j['assignedProviderId'], toStrVal(j['providerId'])),
      buyerName: toStrVal(j['buyerName']),
      buyerPhone: toStrVal(j['buyerPhone']),
      serviceAddress: toStrVal(j['serviceAddress']),
      category: toStrVal(j['category']),
      serviceTitle: toStrVal(j['serviceTitle'], 'Service Booking'),
      price: toDoubleVal(j['price']),
      visitingCharge: toDoubleVal(j['visitingCharge']),
      serviceCharge: toDoubleVal(j['serviceCharge']),
      status: toStrVal(j['status'], 'pending'),
      scheduledDate: toStrVal(j['scheduledDate']),
      scheduledSlot: toStrVal(j['scheduledSlot']),
      city: toStrVal(j['city']),
      completionOtp: toStrVal(j['completionOtp']),
      quotedEstimateAmount: toDoubleVal(j['quotedEstimateAmount']),
      quotedBreakdownNote: toStrVal(j['quotedBreakdownNote']),
      estimateStatus: estStatus,
      estimateApproved: estStatus == 'approved' || toBoolVal(j['estimateApproved']),
    );
  }
}

class ServiceAlert {
  final String alertId;
  final String bookingId;
  final String category;
  final String serviceTitle;
  final String areaLabel;
  final String matchReason;
  final double providerNetAmount;
  final String status;

  const ServiceAlert({
    required this.alertId,
    required this.bookingId,
    required this.category,
    required this.serviceTitle,
    required this.areaLabel,
    this.matchReason = '',
    required this.providerNetAmount,
    required this.status,
  });

  factory ServiceAlert.fromJson(Map<String, dynamic> j) => ServiceAlert(
        alertId: toStrVal(j['alertId']),
        bookingId: toStrVal(j['bookingId']),
        category: toStrVal(j['category']),
        serviceTitle: toStrVal(j['serviceTitle'], 'Service Job'),
        areaLabel: toStrVal(j['areaLabel']),
        matchReason: toStrVal(j['matchReason']),
        providerNetAmount: toDoubleVal(j['providerNetAmount'], toDoubleVal(j['price'])),
        status: toStrVal(j['status'], 'pending'),
      );
}

// ==================== GEO DISPATCH ====================

class GeoBroadcast {
  final String broadcastId;
  final String broadcastType;
  final String referenceNumber;
  final String category;
  final String title;
  final String itemSummary;
  final String deliveryDispatchId;
  final double amount;
  final String buyerName;
  final String buyerCity;
  final String buyerPostalCode;
  final String status;
  final double currentRadiusKm;
  final String appTeamStatus;

  const GeoBroadcast({
    required this.broadcastId,
    required this.broadcastType,
    required this.referenceNumber,
    required this.category,
    required this.title,
    this.itemSummary = '',
    this.deliveryDispatchId = '',
    required this.amount,
    required this.buyerName,
    required this.buyerCity,
    required this.buyerPostalCode,
    required this.status,
    required this.currentRadiusKm,
    this.appTeamStatus = '',
  });

  factory GeoBroadcast.fromJson(Map<String, dynamic> j) => GeoBroadcast(
        broadcastId: toStrVal(j['broadcastId']),
        broadcastType: toStrVal(j['broadcastType'], 'product_order'),
        referenceNumber: toStrVal(j['referenceNumber'], toStrVal(j['referenceId'])),
        category: toStrVal(j['category']),
        title: toStrVal(j['title']),
        itemSummary: toStrVal(j['itemSummary']),
        deliveryDispatchId: toStrVal(j['deliveryDispatchId']),
        amount: toDoubleVal(j['amount']),
        buyerName: toStrVal(j['buyerName']),
        buyerCity: toStrVal(j['buyerCity']),
        buyerPostalCode: toStrVal(j['buyerPostalCode']),
        status: toStrVal(j['status'], 'searching'),
        currentRadiusKm: toDoubleVal(j['currentRadiusKm'], 5),
        appTeamStatus: toStrVal(j['appTeamStatus']),
      );
}

// ==================== SUPPORT DESK ====================

class SupportMessage {
  final String senderName;
  final String senderRole;
  final String body;
  final bool isInternal;
  final String createdAt;

  const SupportMessage({
    required this.senderName,
    required this.senderRole,
    required this.body,
    this.isInternal = false,
    this.createdAt = '',
  });

  factory SupportMessage.fromJson(Map<String, dynamic> j) => SupportMessage(
        senderName: toStrVal(j['senderName'], 'Support'),
        senderRole: toStrVal(j['senderRole'], 'customer'),
        body: toStrVal(j['body']),
        isInternal: toBoolVal(j['isInternal']),
        createdAt: toStrVal(j['createdAt']),
      );
}

class SupportAttachment {
  final String attachmentId;
  final String fileName;
  final String mimeType;

  const SupportAttachment({
    required this.attachmentId,
    required this.fileName,
    this.mimeType = 'image/jpeg',
  });

  factory SupportAttachment.fromJson(Map<String, dynamic> j) => SupportAttachment(
        attachmentId: toStrVal(j['attachmentId'], toStrVal(j['id'])),
        fileName: toStrVal(j['fileName'], 'attachment'),
        mimeType: toStrVal(j['mimeType'], 'image/jpeg'),
      );
}

class SupportTicket {
  final String ticketId;
  final String ticketNumber;
  final String category;
  final String priority;
  final String subject;
  final String description;
  final String status;
  final String customerName;
  final String customerEmail;
  final String assignedToName;
  final String resolutionSummary;
  final List<SupportMessage> messages;
  final List<SupportAttachment> attachments;
  final int customerRating;
  final String customerFeedback;
  final String createdAt;

  const SupportTicket({
    required this.ticketId,
    required this.ticketNumber,
    required this.category,
    required this.priority,
    required this.subject,
    required this.description,
    required this.status,
    required this.customerName,
    this.customerEmail = '',
    this.assignedToName = '',
    this.resolutionSummary = '',
    this.messages = const [],
    this.attachments = const [],
    this.customerRating = 0,
    this.customerFeedback = '',
    this.createdAt = '',
  });

  factory SupportTicket.fromJson(Map<String, dynamic> j) => SupportTicket(
        ticketId: toStrVal(j['ticketId']),
        ticketNumber: toStrVal(j['ticketNumber'], toStrVal(j['ticketId'])),
        category: toStrVal(j['category'], 'Order Issue'),
        priority: toStrVal(j['priority'], 'medium'),
        subject: toStrVal(j['subject']),
        description: toStrVal(j['description']),
        status: toStrVal(j['status'], 'open'),
        customerName: toStrVal(j['customerName'], 'Customer'),
        customerEmail: toStrVal(j['customerEmail']),
        assignedToName: toStrVal(j['assignedToName']),
        resolutionSummary: toStrVal(j['resolutionSummary']),
        messages: j['messages'] is List
            ? (j['messages'] as List)
                .whereType<Map>()
                .map((e) => SupportMessage.fromJson(Map<String, dynamic>.from(e)))
                .toList()
            : const [],
        attachments: j['attachments'] is List
            ? (j['attachments'] as List)
                .whereType<Map>()
                .map((e) => SupportAttachment.fromJson(Map<String, dynamic>.from(e)))
                .toList()
            : const [],
        customerRating: toIntVal(j['customerRating']),
        customerFeedback: toStrVal(j['customerFeedback']),
        createdAt: toStrVal(j['createdAt']),
      );
}

class AssistedOrder {
  final String orderId;
  final String orderNumber;
  final String status;
  final double totalAmount;
  final String paymentMethod;
  final String trackingCode;
  final String createdAt;

  const AssistedOrder({
    required this.orderId,
    required this.orderNumber,
    required this.status,
    required this.totalAmount,
    required this.paymentMethod,
    this.trackingCode = '',
    this.createdAt = '',
  });

  factory AssistedOrder.fromJson(Map<String, dynamic> j) => AssistedOrder(
        orderId: toStrVal(j['orderId']),
        orderNumber: toStrVal(j['orderNumber'], toStrVal(j['orderId'])),
        status: toStrVal(j['status'], 'placed'),
        totalAmount: toDoubleVal(j['totalAmount']),
        paymentMethod: toStrVal(j['paymentMethod'], 'COD'),
        trackingCode: toStrVal(j['trackingCode']),
        createdAt: toStrVal(j['createdAt']),
      );
}

// ==================== DORA AI ASSISTANT ====================

class DoraReply {
  final String reply;
  final String intent;
  final String targetSection;
  final List<Product> recommendedProducts;

  const DoraReply({
    required this.reply,
    this.intent = 'chat',
    this.targetSection = '',
    this.recommendedProducts = const [],
  });

  factory DoraReply.fromJson(Map<String, dynamic> j) => DoraReply(
        reply: toStrVal(j['reply'], 'How can I help you on D-Zone today?'),
        intent: toStrVal(j['intent'], 'chat'),
        targetSection: toStrVal(j['targetSection']),
        recommendedProducts: j['recommendedProducts'] is List
            ? (j['recommendedProducts'] as List)
                .whereType<Map>()
                .map((e) => Product.fromJson(Map<String, dynamic>.from(e)))
                .toList()
            : const [],
      );
}

class ExtractedProductDraft {
  final String title;
  final String brand;
  final String category;
  final String subCategory;
  final String description;
  final double price;
  final double mrp;
  final String color;
  final String fabric;
  final String imageUrl;
  final List<String> imageUrls;
  final List<String> fetchedImageDataUrls;
  final Map<String, String> attributes;
  final String fetchNote;
  final bool loginWall;

  const ExtractedProductDraft({
    required this.title,
    required this.brand,
    required this.category,
    required this.subCategory,
    required this.description,
    required this.price,
    required this.mrp,
    required this.color,
    required this.fabric,
    required this.imageUrl,
    required this.imageUrls,
    this.fetchedImageDataUrls = const [],
    this.attributes = const {},
    this.fetchNote = '',
    this.loginWall = false,
  });

  factory ExtractedProductDraft.fromJson(Map<String, dynamic> j) {
    final fetched = <String>[];
    final rawFetched = j['fetchedImages'];
    if (rawFetched is List) {
      for (final item in rawFetched) {
        if (item is Map) {
          final b64 = toStrVal(item['base64']);
          final mime = toStrVal(item['mimeType'], 'image/jpeg');
          if (b64.isNotEmpty) {
            fetched.add(b64.startsWith('data:image/') ? b64 : 'data:$mime;base64,$b64');
          }
        }
      }
    }
    if (fetched.isEmpty && j['fetchedImage'] is Map) {
      final fi = j['fetchedImage'] as Map;
      final b64 = toStrVal(fi['base64']);
      final mime = toStrVal(fi['mimeType'], 'image/jpeg');
      if (b64.isNotEmpty) {
        fetched.add(b64.startsWith('data:image/') ? b64 : 'data:$mime;base64,$b64');
      }
    }
    if (fetched.isEmpty) {
      final b64 = toStrVal(j['imageBase64']);
      final mime = toStrVal(j['imageMimeType'], 'image/jpeg');
      if (b64.isNotEmpty) {
        fetched.add(b64.startsWith('data:image/') ? b64 : 'data:$mime;base64,$b64');
      }
    }
    return ExtractedProductDraft(
      title: toStrVal(j['title']),
      brand: toStrVal(j['brand'], 'D-Zone'),
      category: toStrVal(j['category'], 'Apparel & Fashion'),
      subCategory: toStrVal(j['subCategory']),
      description: toStrVal(j['description']),
      price: toDoubleVal(j['price']),
      mrp: toDoubleVal(j['mrp'], toDoubleVal(j['price'])),
      color: toStrVal(j['color']),
      fabric: toStrVal(j['fabric']),
      imageUrl: toStrVal(j['imageUrl']),
      imageUrls: toStrList(j['imageUrls']),
      fetchedImageDataUrls: fetched,
      attributes: toStrMap(j['attributes']),
      fetchNote: toStrVal(j['fetchNote']),
      loginWall: toBoolVal(j['loginWall']),
    );
  }
}

class VisionAnalysisResult {
  final String color;
  final String fabric;
  final String clothType;
  final String subCategory;
  final String category;
  final String suggestedTitle;
  final String suggestedDescription;
  final List<String> suggestedSizes;
  final bool isApparel;
  final bool needsProductDetails;
  final String message;

  const VisionAnalysisResult({
    this.color = '',
    this.fabric = '',
    this.clothType = '',
    this.subCategory = '',
    this.category = '',
    this.suggestedTitle = '',
    this.suggestedDescription = '',
    this.suggestedSizes = const [],
    this.isApparel = false,
    this.needsProductDetails = false,
    this.message = '',
  });

  factory VisionAnalysisResult.fromJson(Map<String, dynamic> j) => VisionAnalysisResult(
        color: toStrVal(j['color']),
        fabric: toStrVal(j['fabric']),
        clothType: toStrVal(j['clothType']),
        subCategory: toStrVal(j['subCategory']),
        category: toStrVal(j['category']),
        suggestedTitle: toStrVal(j['suggestedTitle']),
        suggestedDescription: toStrVal(j['suggestedDescription']),
        suggestedSizes: toStrList(j['suggestedSizes']),
        isApparel: j['isApparel'] == true,
        needsProductDetails: j['needsProductDetails'] == true,
        message: toStrVal(j['message']),
      );
}

class DeliveryPricingQuote {
  final String areaLabel;
  final double rawDeliveryFee;
  final double finalDeliveryFee;
  final double freeDeliveryThreshold;
  final bool complimentary;
  final bool configuredByAdmin;
  final double petrolPricePerLitre;
  final double fuelCostPerKm;
  final String suggestionNote;

  const DeliveryPricingQuote({
    this.areaLabel = '',
    this.rawDeliveryFee = 0,
    this.finalDeliveryFee = 0,
    this.freeDeliveryThreshold = 299,
    this.complimentary = false,
    this.configuredByAdmin = false,
    this.petrolPricePerLitre = 0,
    this.fuelCostPerKm = 0,
    this.suggestionNote = '',
  });

  factory DeliveryPricingQuote.fromJson(Map<String, dynamic> j) => DeliveryPricingQuote(
        areaLabel: toStrVal(j['areaLabel']),
        rawDeliveryFee: toDoubleVal(j['rawDeliveryFee']),
        finalDeliveryFee: toDoubleVal(j['finalDeliveryFee']),
        freeDeliveryThreshold: toDoubleVal(j['freeDeliveryThreshold'], 299),
        complimentary: toBoolVal(j['complimentary']),
        configuredByAdmin: toBoolVal(j['configuredByAdmin']),
        petrolPricePerLitre: toDoubleVal(j['petrolPricePerLitre']),
        fuelCostPerKm: toDoubleVal(j['fuelCostPerKm']),
        suggestionNote: toStrVal(j['suggestionNote']),
      );
}

class ServiceRegionCheck {
  final bool serviceable;
  final bool restrictToConfiguredRegions;
  final bool allowIntercityOrders;
  final List<String> activeCities;
  final String message;

  const ServiceRegionCheck({
    this.serviceable = true,
    this.restrictToConfiguredRegions = false,
    this.allowIntercityOrders = false,
    this.activeCities = const [],
    this.message = '',
  });

  factory ServiceRegionCheck.fromJson(Map<String, dynamic> j) => ServiceRegionCheck(
        serviceable: toBoolVal(j['serviceable'], true),
        restrictToConfiguredRegions: toBoolVal(j['restrictToConfiguredRegions']),
        allowIntercityOrders: toBoolVal(j['allowIntercityOrders'], false),
        activeCities: toStrList(j['activeCities']),
        message: toStrVal(j['message']),
      );
}

class InfraStatus {
  final bool solrEnabled;
  final String solrUrl;
  final String solrCore;
  final int solrIndexedCount;
  final String solrLastError;
  final bool kafkaEnabled;
  final String kafkaBroker;
  final int kafkaPublishedCount;
  final int kafkaConsumedCount;
  final int kafkaFallbackCount;
  final String kafkaLastError;

  const InfraStatus({
    this.solrEnabled = false,
    this.solrUrl = '',
    this.solrCore = 'dzone_products',
    this.solrIndexedCount = 0,
    this.solrLastError = '',
    this.kafkaEnabled = false,
    this.kafkaBroker = '',
    this.kafkaPublishedCount = 0,
    this.kafkaConsumedCount = 0,
    this.kafkaFallbackCount = 0,
    this.kafkaLastError = '',
  });

  factory InfraStatus.fromJson(Map<String, dynamic> j) {
    final solr = j['solr'] is Map ? Map<String, dynamic>.from(j['solr'] as Map) : <String, dynamic>{};
    final kafka = j['kafka'] is Map ? Map<String, dynamic>.from(j['kafka'] as Map) : <String, dynamic>{};
    return InfraStatus(
      solrEnabled: toBoolVal(solr['enabled']),
      solrUrl: toStrVal(solr['url']),
      solrCore: toStrVal(solr['core'], 'dzone_products'),
      solrIndexedCount: toIntVal(solr['indexedCount']),
      solrLastError: toStrVal(solr['lastError']),
      kafkaEnabled: toBoolVal(kafka['enabled']),
      kafkaBroker: toStrVal(kafka['bootstrapServers']),
      kafkaPublishedCount: toIntVal(kafka['publishedCount']),
      kafkaConsumedCount: toIntVal(kafka['consumedCount']),
      kafkaFallbackCount: toIntVal(kafka['fallbackCount']),
      kafkaLastError: toStrVal(kafka['lastError']),
    );
  }
}

// ==================== ADMIN OVERVIEW ====================

class EmployeeRecord {
  final String employeeId;
  final String email;
  final String fullName;
  final String roleTitle;
  final String department;
  final String status;

  const EmployeeRecord({
    required this.employeeId,
    required this.email,
    required this.fullName,
    required this.roleTitle,
    required this.department,
    required this.status,
  });

  factory EmployeeRecord.fromJson(Map<String, dynamic> j) => EmployeeRecord(
        employeeId: toStrVal(j['employeeId']),
        email: toStrVal(j['email']),
        fullName: toStrVal(j['fullName']),
        roleTitle: toStrVal(j['roleTitle']),
        department: toStrVal(j['department']),
        status: toStrVal(j['status'], 'active'),
      );
}

class FinanceEntry {
  final String entryId;
  final String type;
  final String category;
  final String description;
  final double amount;
  final String createdAt;

  const FinanceEntry({
    required this.entryId,
    required this.type,
    required this.category,
    required this.description,
    required this.amount,
    required this.createdAt,
  });

  factory FinanceEntry.fromJson(Map<String, dynamic> j) => FinanceEntry(
        entryId: toStrVal(j['entryId']),
        type: toStrVal(j['type'], 'income'),
        category: toStrVal(j['category']),
        description: toStrVal(j['description']),
        amount: toDoubleVal(j['amount']),
        createdAt: toStrVal(j['createdAt']),
      );
}

class AdminOverview {
  final List<UserProfile> users;
  final List<SellerStore> sellers;
  final List<Product> products;
  final List<OrderRecord> orders;
  final List<PayoutRecord> payouts;
  final List<EmployeeRecord> employees;
  final List<FinanceEntry> financeLedger;

  const AdminOverview({
    this.users = const [],
    this.sellers = const [],
    this.products = const [],
    this.orders = const [],
    this.payouts = const [],
    this.employees = const [],
    this.financeLedger = const [],
  });

  double get gmv => orders.where((o) => o.status != 'cancelled').fold(0, (s, o) => s + o.totalAmount);

  factory AdminOverview.fromJson(Map<String, dynamic> j) {
    List<T> parseList<T>(String key, T Function(Map<String, dynamic>) f) {
      final raw = j[key];
      if (raw is List) {
        return raw.whereType<Map>().map((e) => f(Map<String, dynamic>.from(e))).toList();
      }
      return [];
    }

    return AdminOverview(
      users: parseList('users', UserProfile.fromJson),
      sellers: parseList('sellers', SellerStore.fromJson),
      products: parseList('products', Product.fromJson),
      orders: parseList('orders', OrderRecord.fromJson),
      payouts: parseList('payouts', PayoutRecord.fromJson),
      employees: parseList('employees', EmployeeRecord.fromJson),
      financeLedger: parseList('financeLedger', FinanceEntry.fromJson),
    );
  }
}

// ==================== GEO LOCATION ====================

class GeoLocation {
  final String city;
  final String areaName;
  final String postalCode;
  final String formattedAddress;
  final double lat;
  final double lng;
  final double accuracyMeters;
  final bool fromGps;

  const GeoLocation({
    required this.city,
    required this.areaName,
    required this.postalCode,
    required this.formattedAddress,
    required this.lat,
    required this.lng,
    this.accuracyMeters = 0,
    this.fromGps = false,
  });

  String get displayLabel {
    final parts = <String>[];
    if (areaName.isNotEmpty && areaName.toLowerCase() != city.toLowerCase()) {
      parts.add(areaName);
    }
    if (city.isNotEmpty) parts.add(city);
    final base = parts.isNotEmpty ? parts.join(', ') : 'Select Location';
    return postalCode.isNotEmpty ? '$base · $postalCode' : base;
  }

  String get subline {
    if (formattedAddress.isNotEmpty) {
      return fromGps && accuracyMeters > 0
          ? '$formattedAddress · ±${accuracyMeters.round()}m'
          : formattedAddress;
    }
    if (fromGps && accuracyMeters > 0) {
      return 'GPS locked · ±${accuracyMeters.round()}m accuracy';
    }
    return 'Tap to set city or PIN code';
  }
}
