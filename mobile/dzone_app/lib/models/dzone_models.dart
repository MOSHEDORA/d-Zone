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

// ==================== AUTH & PROFILE ====================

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
  });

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
  final String stockPincode;
  final String fabric;
  final String status;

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
    required this.stockPincode,
    required this.fabric,
    required this.status,
  });

  int get discountPercent {
    if (mrp <= price || mrp <= 0) return 0;
    return (((mrp - price) / mrp) * 100).round();
  }

  bool get isFood => category.toLowerCase().contains('food');
  bool get isGrocery => category.toLowerCase().contains('grocer');
  bool get isPharmacy => category.toLowerCase().contains('health') || category.toLowerCase().contains('pharmacy');
  bool get isQuickOnly => isFood || isGrocery;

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
      stockPincode: toStrVal(j['stockPincode'], toStrVal(j['sellerPostalCode'])),
      fabric: toStrVal(j['fabric']),
      status: toStrVal(j['status'], 'active'),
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
  final double price;
  final String imageUrl;
  final int quantity;

  const ShoppingListItem({
    required this.id,
    required this.productId,
    required this.title,
    required this.brand,
    required this.category,
    required this.price,
    required this.imageUrl,
    required this.quantity,
  });

  factory ShoppingListItem.fromJson(Map<String, dynamic> j) => ShoppingListItem(
        id: toStrVal(j['id'], toStrVal(j['itemId'])),
        productId: toStrVal(j['productId']),
        title: toStrVal(j['title'], toStrVal(j['productTitle'], 'Staple')),
        brand: toStrVal(j['brand'], 'D-Zone'),
        category: toStrVal(j['category'], 'Groceries & Essentials'),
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
  final String status;
  final String paymentMethod;
  final String shippingAddress;
  final String shippingCity;
  final String shippingPostalCode;
  final String trackingCode;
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
    required this.status,
    required this.paymentMethod,
    this.shippingAddress = '',
    required this.shippingCity,
    required this.shippingPostalCode,
    this.trackingCode = '',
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
        status: toStrVal(j['status'], 'placed'),
        paymentMethod: toStrVal(j['paymentMethod'], 'COD'),
        shippingAddress: toStrVal(j['shippingAddress']),
        shippingCity: toStrVal(j['shippingCity']),
        shippingPostalCode: toStrVal(j['shippingPostalCode']),
        trackingCode: toStrVal(j['trackingCode']),
        createdAt: toStrVal(j['createdAt']),
      );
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
  final String message;

  const CouponValidationResult({
    required this.valid,
    required this.couponCode,
    required this.couponDiscount,
    required this.loyaltyPointsUsed,
    required this.loyaltyDiscount,
    required this.totalDiscount,
    required this.payableAmount,
    required this.message,
  });

  factory CouponValidationResult.fromJson(Map<String, dynamic> j) => CouponValidationResult(
        valid: toBoolVal(j['valid'], toDoubleVal(j['couponDiscount']) > 0),
        couponCode: toStrVal(j['couponCode']),
        couponDiscount: toDoubleVal(j['couponDiscount'], toDoubleVal(j['discountAmount'])),
        loyaltyPointsUsed: toIntVal(j['loyaltyPointsUsed']),
        loyaltyDiscount: toDoubleVal(j['loyaltyDiscount']),
        totalDiscount: toDoubleVal(j['totalDiscount'], toDoubleVal(j['discountAmount'])),
        payableAmount: toDoubleVal(j['payableAmount'], toDoubleVal(j['finalTotal'])),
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

class OrderTrackingInfo {
  final String orderId;
  final String orderNumber;
  final String dispatchId;
  final String trackingCode;
  final String stage;
  final String productTitle;
  final String storeName;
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
  final double riderLat;
  final double riderLng;
  final double dropLat;
  final double dropLng;
  final bool gpsLiveActive;
  final String lastUpdatedAt;

  const OrderTrackingInfo({
    required this.orderId,
    required this.orderNumber,
    this.dispatchId = '',
    this.trackingCode = '',
    required this.stage,
    this.productTitle = '',
    this.storeName = '',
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
    this.riderLat = 0,
    this.riderLng = 0,
    this.dropLat = 0,
    this.dropLng = 0,
    this.gpsLiveActive = false,
    this.lastUpdatedAt = '',
  });

  factory OrderTrackingInfo.fromJson(Map<String, dynamic> j) => OrderTrackingInfo(
        orderId: toStrVal(j['orderId']),
        orderNumber: toStrVal(j['orderNumber'], toStrVal(j['orderId'])),
        dispatchId: toStrVal(j['dispatchId']),
        trackingCode: toStrVal(j['trackingCode']),
        stage: toStrVal(j['stage'], 'placed'),
        productTitle: toStrVal(j['productTitle']),
        storeName: toStrVal(j['storeName']),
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
        riderLat: toDoubleVal(j['riderLat']),
        riderLng: toDoubleVal(j['riderLng']),
        dropLat: toDoubleVal(j['dropLat']),
        dropLng: toDoubleVal(j['dropLng']),
        gpsLiveActive: toBoolVal(j['gpsLiveActive']),
        lastUpdatedAt: toStrVal(j['lastLocationUpdatedAt']),
      );
}

class DeliveryDispatch {
  final String dispatchId;
  final String orderId;
  final String orderNumber;
  final String storeName;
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

  const DeliveryDispatch({
    required this.dispatchId,
    required this.orderId,
    required this.orderNumber,
    required this.storeName,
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
  });

  factory DeliveryDispatch.fromJson(Map<String, dynamic> j) => DeliveryDispatch(
        dispatchId: toStrVal(j['dispatchId']),
        orderId: toStrVal(j['orderId']),
        orderNumber: toStrVal(j['orderNumber'], toStrVal(j['orderId'])),
        storeName: toStrVal(j['storeName']),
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
  final double averageRating;
  final int totalReviews;
  final double trustScore;
  final int fulfilledOrders;

  const SellerScore({
    required this.sellerId,
    required this.averageRating,
    required this.totalReviews,
    required this.trustScore,
    required this.fulfilledOrders,
  });

  factory SellerScore.fromJson(Map<String, dynamic> j) => SellerScore(
        sellerId: toStrVal(j['sellerId']),
        averageRating: toDoubleVal(j['averageRating'], toDoubleVal(j['avgRating'])),
        totalReviews: toIntVal(j['totalReviews'], toIntVal(j['reviewCount'])),
        trustScore: toDoubleVal(j['trustScore'], toDoubleVal(j['score'], 100)),
        fulfilledOrders: toIntVal(j['fulfilledOrders']),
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
  final String status;
  final String scheduledDate;
  final String scheduledSlot;
  final String city;
  final String completionOtp;
  final double quotedEstimateAmount;
  final String quotedBreakdownNote;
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
    required this.status,
    required this.scheduledDate,
    required this.scheduledSlot,
    required this.city,
    this.completionOtp = '',
    this.quotedEstimateAmount = 0,
    this.quotedBreakdownNote = '',
    this.estimateApproved = false,
  });

  factory ServiceBooking.fromJson(Map<String, dynamic> j) => ServiceBooking(
        bookingId: toStrVal(j['bookingId']),
        bookingNumber: toStrVal(j['bookingNumber'], toStrVal(j['bookingId'])),
        providerId: toStrVal(j['providerId']),
        buyerName: toStrVal(j['buyerName']),
        buyerPhone: toStrVal(j['buyerPhone']),
        serviceAddress: toStrVal(j['serviceAddress']),
        category: toStrVal(j['category']),
        serviceTitle: toStrVal(j['serviceTitle'], 'Service Booking'),
        price: toDoubleVal(j['price']),
        status: toStrVal(j['status'], 'pending'),
        scheduledDate: toStrVal(j['scheduledDate']),
        scheduledSlot: toStrVal(j['scheduledSlot']),
        city: toStrVal(j['city']),
        completionOtp: toStrVal(j['completionOtp']),
        quotedEstimateAmount: toDoubleVal(j['quotedEstimateAmount']),
        quotedBreakdownNote: toStrVal(j['quotedBreakdownNote']),
        estimateApproved: toBoolVal(j['estimateApproved']),
      );
}

class ServiceAlert {
  final String alertId;
  final String bookingId;
  final String category;
  final String serviceTitle;
  final String areaLabel;
  final double providerNetAmount;
  final String status;

  const ServiceAlert({
    required this.alertId,
    required this.bookingId,
    required this.category,
    required this.serviceTitle,
    required this.areaLabel,
    required this.providerNetAmount,
    required this.status,
  });

  factory ServiceAlert.fromJson(Map<String, dynamic> j) => ServiceAlert(
        alertId: toStrVal(j['alertId']),
        bookingId: toStrVal(j['bookingId']),
        category: toStrVal(j['category']),
        serviceTitle: toStrVal(j['serviceTitle'], 'Service Job'),
        areaLabel: toStrVal(j['areaLabel']),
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
  });

  factory ExtractedProductDraft.fromJson(Map<String, dynamic> j) => ExtractedProductDraft(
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
      );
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
