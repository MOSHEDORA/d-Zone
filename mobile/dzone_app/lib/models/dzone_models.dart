double _toDouble(dynamic v, [double fallback = 0]) {
  if (v == null) return fallback;
  if (v is num) return v.toDouble();
  return double.tryParse(v.toString()) ?? fallback;
}

int _toInt(dynamic v, [int fallback = 0]) {
  if (v == null) return fallback;
  if (v is int) return v;
  if (v is num) return v.toInt();
  return int.tryParse(v.toString()) ?? fallback;
}

String _toStr(dynamic v, [String fallback = '']) {
  if (v == null) return fallback;
  final s = v.toString();
  return s.isEmpty ? fallback : s;
}

List<String> _toStrList(dynamic v) {
  if (v is List) {
    return v.map((e) => e.toString()).where((e) => e.trim().isNotEmpty).toList();
  }
  return [];
}

Map<String, int> _toIntMap(dynamic v) {
  if (v is Map) {
    return v.map((k, val) => MapEntry(k.toString(), _toInt(val)));
  }
  return {};
}

class AuthUser {
  final String uid;
  final String email;
  final String displayName;
  final String accountMode;

  const AuthUser({
    required this.uid,
    required this.email,
    required this.displayName,
    required this.accountMode,
  });

  factory AuthUser.fromJson(Map<String, dynamic> j) => AuthUser(
        uid: _toStr(j['uid']),
        email: _toStr(j['email']),
        displayName: _toStr(j['displayName'], _toStr(j['email']).split('@').first),
        accountMode: _toStr(j['accountMode'], 'buyer'),
      );

  Map<String, dynamic> toJson() => {
        'uid': uid,
        'email': email,
        'displayName': displayName,
        'accountMode': accountMode,
      };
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
        uid: _toStr(j['uid']),
        displayName: _toStr(j['displayName']),
        email: _toStr(j['email']),
        phone: _toStr(j['phone']),
        addressLine: _toStr(j['addressLine']),
        city: _toStr(j['city']),
        postalCode: _toStr(j['postalCode']),
        accountMode: _toStr(j['accountMode'], 'buyer'),
        loyaltyPoints: _toInt(j['loyaltyPoints'], 50),
      );
}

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
    final parsedSizes = _toStrList(j['sizes']);
    return Product(
      productId: _toStr(j['productId']),
      sellerId: _toStr(j['sellerId']),
      storeName: _toStr(j['storeName'], 'D-Zone Partner'),
      title: _toStr(j['title'], 'D-Zone Product'),
      brand: _toStr(j['brand'], 'D-Zone'),
      category: _toStr(j['category'], 'Apparel & Fashion'),
      subCategory: _toStr(j['subCategory']),
      description: _toStr(j['description']),
      price: _toDouble(j['price']),
      mrp: _toDouble(j['mrp'], _toDouble(j['price'])),
      stock: _toInt(j['stock']),
      sizes: parsedSizes.isEmpty ? ['Standard'] : parsedSizes,
      sizeStock: _toIntMap(j['sizeStock']),
      imageUrl: _toStr(j['imageUrl']),
      imageUrls: _toStrList(j['imageUrls']),
      sellerCity: _toStr(j['sellerCity']),
      stockPincode: _toStr(j['stockPincode'], _toStr(j['sellerPostalCode'])),
      fabric: _toStr(j['fabric']),
      status: _toStr(j['status'], 'active'),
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
        cartItemId: _toStr(j['cartItemId']),
        productId: _toStr(j['productId']),
        title: _toStr(j['title'], _toStr(j['productTitle'], 'Item')),
        storeName: _toStr(j['storeName'], 'D-Zone Partner'),
        size: _toStr(j['size'], 'Standard'),
        quantity: _toInt(j['quantity'], 1),
        price: _toDouble(j['price'], _toDouble(j['unitPrice'])),
        mrp: _toDouble(j['mrp'], _toDouble(j['price'])),
        imageUrl: _toStr(j['imageUrl']),
      );
}

class OrderRecord {
  final String orderId;
  final String orderNumber;
  final String productId;
  final String productTitle;
  final String storeName;
  final String size;
  final int quantity;
  final double totalAmount;
  final String status;
  final String paymentMethod;
  final String shippingCity;
  final String shippingPostalCode;
  final String createdAt;

  const OrderRecord({
    required this.orderId,
    required this.orderNumber,
    required this.productId,
    required this.productTitle,
    required this.storeName,
    required this.size,
    required this.quantity,
    required this.totalAmount,
    required this.status,
    required this.paymentMethod,
    required this.shippingCity,
    required this.shippingPostalCode,
    required this.createdAt,
  });

  factory OrderRecord.fromJson(Map<String, dynamic> j) => OrderRecord(
        orderId: _toStr(j['orderId']),
        orderNumber: _toStr(j['orderNumber'], _toStr(j['orderId'])),
        productId: _toStr(j['productId']),
        productTitle: _toStr(j['productTitle'], 'D-Zone Order'),
        storeName: _toStr(j['storeName'], 'D-Zone Partner'),
        size: _toStr(j['size'], 'Standard'),
        quantity: _toInt(j['quantity'], 1),
        totalAmount: _toDouble(j['totalAmount']),
        status: _toStr(j['status'], 'placed'),
        paymentMethod: _toStr(j['paymentMethod'], 'COD'),
        shippingCity: _toStr(j['shippingCity']),
        shippingPostalCode: _toStr(j['shippingPostalCode']),
        createdAt: _toStr(j['createdAt']),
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
        code: _toStr(j['code']),
        title: _toStr(j['title']),
        description: _toStr(j['description']),
        minOrder: _toDouble(j['minOrder']),
        discountValue: _toDouble(j['discountValue']),
        discountType: _toStr(j['discountType'], 'flat'),
        maxDiscount: _toDouble(j['maxDiscount']),
      );
}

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
  });

  int get discountPercent {
    if (mrp <= price || mrp <= 0) return 0;
    return (((mrp - price) / mrp) * 100).round();
  }

  factory ServiceOffering.fromJson(Map<String, dynamic> j) => ServiceOffering(
        offeringId: _toStr(j['offeringId']),
        providerId: _toStr(j['providerId']),
        businessName: _toStr(j['businessName'], 'Verified Specialist'),
        category: _toStr(j['category'], 'Home Service'),
        title: _toStr(j['title'], 'Service Package'),
        description: _toStr(j['description']),
        durationMins: _toInt(j['durationMins'], 60),
        price: _toDouble(j['price']),
        mrp: _toDouble(j['mrp'], _toDouble(j['price'])),
        warrantyDays: _toInt(j['warrantyDays']),
        city: _toStr(j['city']),
        stock: _toInt(j['stock'], 1),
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
  });

  factory ServiceProvider.fromJson(Map<String, dynamic> j) => ServiceProvider(
        providerId: _toStr(j['providerId']),
        businessName: _toStr(j['businessName'], 'D-Zone Pro'),
        ownerName: _toStr(j['ownerName']),
        categories: _toStrList(j['categories']),
        city: _toStr(j['city']),
        areaName: _toStr(j['areaName']),
        postalCode: _toStr(j['postalCode']),
        isOnline: j['isOnline'] == true,
        completedJobs: _toInt(j['completedJobs']),
        experienceYears: _toInt(j['experienceYears'], 1),
      );
}

class ServiceBooking {
  final String bookingId;
  final String bookingNumber;
  final String category;
  final String serviceTitle;
  final double price;
  final String status;
  final String scheduledDate;
  final String scheduledSlot;
  final String city;

  const ServiceBooking({
    required this.bookingId,
    required this.bookingNumber,
    required this.category,
    required this.serviceTitle,
    required this.price,
    required this.status,
    required this.scheduledDate,
    required this.scheduledSlot,
    required this.city,
  });

  factory ServiceBooking.fromJson(Map<String, dynamic> j) => ServiceBooking(
        bookingId: _toStr(j['bookingId']),
        bookingNumber: _toStr(j['bookingNumber'], _toStr(j['bookingId'])),
        category: _toStr(j['category']),
        serviceTitle: _toStr(j['serviceTitle'], 'Service Booking'),
        price: _toDouble(j['price']),
        status: _toStr(j['status'], 'pending'),
        scheduledDate: _toStr(j['scheduledDate']),
        scheduledSlot: _toStr(j['scheduledSlot']),
        city: _toStr(j['city']),
      );
}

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
