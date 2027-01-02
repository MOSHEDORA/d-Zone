import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:dzone_app/models/dzone_models.dart';
import 'package:dzone_app/screens/account_screen.dart';
import 'package:dzone_app/services/affiliate_catalog.dart';
import 'package:dzone_app/services/app_store.dart';
import 'package:dzone_app/theme/dzone_theme.dart';
import 'package:dzone_app/widgets/dispatch_hub_actions.dart';
import 'package:dzone_app/widgets/partner_approval_gate.dart';

void main() {
  test('formatINR formats Indian rupee grouping accurately', () {
    expect(formatINR(50), '₹50');
    expect(formatINR(999), '₹999');
    expect(formatINR(1499), '₹1,499');
    expect(formatINR(125000), '₹1,25,000');
  });

  test('AccessProfile and GoogleAuthConfig parse backend JSON cleanly', () {
    final access = AccessProfile.fromJson({
      'email': 'admin@dzone.in',
      'isAdmin': true,
      'isPrimaryAdmin': true,
      'isEmployee': true,
    });
    expect(access.isAdmin, isTrue);
    expect(access.isEmployee, isTrue);

    final gcfg = GoogleAuthConfig.fromJson({
      'configured': true,
      'clientId': '12345.apps.googleusercontent.com',
    });
    expect(gcfg.configured, isTrue);
    expect(gcfg.clientId, '12345.apps.googleusercontent.com');
  });

  test('VendorKycRecord and SupportTicket parse status helpers', () {
    final kyc = VendorKycRecord.fromJson({
      'kycId': 'k1',
      'userId': 'u1',
      'vendorRole': 'seller',
      'proofType': 'PAN Card',
      'proofNumberMasked': 'ABCDE****F',
      'status': 'verified',
    });
    expect(kyc.isVerified, isTrue);
    expect(kyc.isPending, isFalse);

    final ticket = SupportTicket.fromJson({
      'ticketId': 't1',
      'ticketNumber': 'SUP-1001',
      'subject': 'Order help',
      'messages': [
        {'senderName': 'Customer', 'senderRole': 'customer', 'body': 'Hi'}
      ],
    });
    expect(ticket.messages.length, 1);
    expect(ticket.messages.first.body, 'Hi');
  });

  test('CouponValidationResult maps ok, loyaltyPointsRedeemed, and finalSubtotal', () {
    final res = CouponValidationResult.fromJson({
      'ok': true,
      'couponCode': 'DZONE50',
      'couponDiscount': 50,
      'loyaltyPointsRedeemed': 20,
      'loyaltyDiscount': 20,
      'totalDiscount': 70,
      'finalSubtotal': 430,
      'estimatedPointsEarned': 8,
      'message': 'Applied',
    });
    expect(res.valid, isTrue);
    expect(res.loyaltyPointsUsed, 20);
    expect(res.payableAmount, 430);
    expect(res.estimatedPointsEarned, 8);
  });

  test('ServiceBooking maps assignedProviderId and estimateStatus', () {
    final booking = ServiceBooking.fromJson({
      'bookingId': 'b1',
      'assignedProviderId': 'prov_9',
      'serviceTitle': 'AC Repair',
      'estimateStatus': 'approved',
      'quotedEstimateAmount': 650,
    });
    expect(booking.providerId, 'prov_9');
    expect(booking.estimateStatus, 'approved');
    expect(booking.estimateApproved, isTrue);
  });

  test('SellerScore maps sellerScore, tier, positiveRate, and sellerCancelledCount', () {
    final sc = SellerScore.fromJson({
      'sellerId': 's1',
      'storeName': 'D-Zone Store',
      'averageRating': 4.8,
      'totalReviews': 25,
      'positiveReviews': 24,
      'positiveRate': 96,
      'sellerScore': 92,
      'tier': 'Top Rated',
      'sellerCancelledCount': 1,
    });
    expect(sc.trustScore, 92);
    expect(sc.tier, 'Top Rated');
    expect(sc.positiveRate, 96);
    expect(sc.sellerCancelledCount, 1);
  });

  test('ShoppingListItem, Product, and ExtractedProductDraft parse new fields', () {
    final item = ShoppingListItem.fromJson({
      'listItemId': 'li_1',
      'productId': 'p_1',
      'title': 'Rice 5kg',
      'size': '5 kg',
      'quantity': 2,
    });
    expect(item.id, 'li_1');
    expect(item.size, '5 kg');
    expect(item.quantity, 2);

    final p = Product.fromJson({
      'productId': 'p_1',
      'title': 'Kurta',
      'price': 599,
      'mrp': 999,
      'stock': 8,
      'sizes': ['S', 'M', 'L'],
      'sizeStock': {'S': 0, 'M': 5, 'L': 3},
      'attributes': {'expiryDate': '2027-06'},
    });
    expect(p.availableStockForSize('S'), 0);
    expect(p.availableStockForSize('M'), 5);
    expect(p.attributes['expiryDate'], '2027-06');

    final draft = ExtractedProductDraft.fromJson({
      'title': 'Demo Tee',
      'category': 'Apparel & Fashion',
      'fetchedImages': [
        {'mimeType': 'image/jpeg', 'base64': 'AAAA'},
      ],
      'attributes': {'fssaiLicense': '12345'},
    });
    expect(draft.fetchedImageDataUrls.length, 1);
    expect(draft.fetchedImageDataUrls.first, 'data:image/jpeg;base64,AAAA');
    expect(draft.attributes['fssaiLicense'], '12345');
  });

  testWidgets('PartnerApprovalGate renders locked states for seller onboarding', (tester) async {
    Future<void> pumpGate({
      required bool hasProfile,
      VendorKycRecord? kyc,
    }) async {
      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: PartnerApprovalGate(
              vendorRole: 'seller',
              hasProfile: hasProfile,
              businessName: 'Demo Store',
              subtitle: 'Bengaluru 560001',
              kycRecord: kyc,
              onRefresh: () async {},
              onEditProfile: () {},
              onUploadKyc: () {},
            ),
          ),
        ),
      );
    }

    await pumpGate(hasProfile: false);
    expect(find.text('Set up your Seller Store'), findsOneWidget);
    expect(find.text('Step 1: Set Up Store Details'), findsOneWidget);

    await pumpGate(
      hasProfile: true,
      kyc: VendorKycRecord.fromJson({
        'kycId': 'k1',
        'userId': 'u1',
        'vendorRole': 'seller',
        'proofType': 'Aadhaar Card',
        'proofNumberMasked': 'XXXX1234',
        'status': 'pending_review',
      }),
    );
    expect(find.text('Access is waiting for Admin approval'), findsOneWidget);
    expect(find.text('Check Approval Status'), findsOneWidget);

    await pumpGate(
      hasProfile: true,
      kyc: VendorKycRecord.fromJson({
        'kycId': 'k1',
        'userId': 'u1',
        'vendorRole': 'seller',
        'proofType': 'PAN Card',
        'proofNumberMasked': 'ABCDE****F',
        'status': 'rejected',
        'reviewNote': 'Photo is blurry, please re-upload.',
      }),
    );
    expect(find.text('Photo is blurry, please re-upload.'), findsOneWidget);
    expect(find.text('Re-upload Government Proof (KYC)'), findsOneWidget);
  });

  test('Product defaults to normal delivery unless Groceries/Food or explicit quick opt-in', () {
    final purifier = Product.fromJson({
      'productId': 'p_ro_1',
      'title': 'Kent RO Water Purifier',
      'category': 'TVs & Appliances',
      'price': 12999,
      'stock': 5,
    });
    expect(purifier.deliveryType, 'normal');
    expect(purifier.isQuickDeliveryEnabled, isFalse);

    final quickItem = Product.fromJson({
      'productId': 'p_q_1',
      'title': 'Fast Charger',
      'category': 'Electronics & Audio',
      'price': 499,
      'stock': 10,
      'attributes': {'deliveryType': 'quick'},
    });
    expect(quickItem.deliveryType, 'quick');
    expect(quickItem.isQuickDeliveryEnabled, isTrue);

    final grocery = Product.fromJson({
      'productId': 'p_g_1',
      'title': 'Fresh Milk',
      'category': 'Groceries & Essentials',
      'price': 60,
      'stock': 20,
    });
    expect(grocery.deliveryType, 'quick');
    expect(grocery.isQuickDeliveryEnabled, isTrue);

    final uncertainVision = VisionAnalysisResult.fromJson({
      'color': 'Pure White',
      'isApparel': false,
      'needsProductDetails': true,
      'category': '',
      'fabric': '',
      'clothType': '',
      'suggestedTitle': '',
      'message': 'Please enter the product name and category.',
    });
    expect(uncertainVision.isApparel, isFalse);
    expect(uncertainVision.needsProductDetails, isTrue);
    expect(uncertainVision.suggestedTitle, isEmpty);
    expect(uncertainVision.message, contains('product name'));
  });

  test('Quick-enabled non-perishable product appears in both Quick and Normal tabs', () {
    final store = AppStore();
    store.location = const GeoLocation(
      city: 'Bengaluru',
      areaName: 'MG Road',
      postalCode: '560001',
      formattedAddress: 'MG Road, Bengaluru 560001',
      lat: 12.9716,
      lng: 77.5946,
    );
    store.activeSection = StorefrontSection.marketplace;
    store.products = [
      Product.fromJson({
        'productId': 'p_quick',
        'title': 'Quick RO Purifier',
        'category': 'TVs & Appliances',
        'price': 12999,
        'stock': 5,
        'sellerCity': 'Bengaluru',
        'stockPincode': '560001',
        'attributes': {'deliveryType': 'quick'},
      }),
      Product.fromJson({
        'productId': 'p_normal',
        'title': 'Normal Water Purifier',
        'category': 'TVs & Appliances',
        'price': 10999,
        'stock': 5,
        'sellerCity': 'Bengaluru',
        'stockPincode': '560001',
      }),
    ];

    expect(store.quickCount, 1);
    expect(store.normalCount, 2);

    store.isQuickDeliveryTab = true;
    expect(store.filteredProducts.map((p) => p.productId).toList(), ['p_quick']);

    store.isQuickDeliveryTab = false;
    final ownOnly = store.filteredProducts.where((p) => p.sellerId != '__affiliate_partner__').map((p) => p.productId).toList();
    expect(ownOnly, ['p_quick', 'p_normal']);
  });

  test('Affiliate products mix into catalog and filter together in search bar', () {
    final store = AppStore();
    store.activeSection = StorefrontSection.marketplace;
    store.products = [
      Product.fromJson({
        'productId': 'own_1',
        'title': 'D-Zone Wireless Earbuds',
        'brand': 'D-Zone Audio',
        'category': 'Electronics & Audio',
        'price': 1499,
        'stock': 4,
      }),
    ];
    store.affiliateCatalog = [
      const AffiliateProduct(
        id: 'aff_1',
        brand: 'Sony',
        title: 'Sony Wireless Earbuds Pro',
        category: 'Electronics & Audio',
        subCategory: 'Audio',
        mrp: 19990,
        amazonPrice: 14990,
        flipkartPrice: 15490,
        amazonRating: 4.5,
        flipkartRating: 4.4,
        imageUrl: '',
        searchQuery: 'Sony Wireless Earbuds Pro',
        matchKeywords: ['sony', 'earbuds'],
        amazonDirectUrl: 'https://www.amazon.in/dp/B0TEST1234',
      ),
    ];

    store.isQuickDeliveryTab = false;
    store.setSearchQuery('earbuds');
    final ids = store.filteredProducts.map((p) => p.productId).toList();
    expect(ids, ['own_1', 'aff_1']);
    final affProd = store.filteredProducts.last;
    expect(affProd.sellerId, '__affiliate_partner__');
    expect(affProd.attributes['amazonUrl']?.contains('amazon'), isTrue);
  });

  test('SavedAccountSession round-trips JSON and converts to AuthUser', () {
    final saved = SavedAccountSession.fromJson({
      'uid': 'usr_seller_1',
      'email': 'seller@dzone.in',
      'displayName': 'Demo Seller',
      'accountMode': 'seller',
      'emailVerified': true,
      'token': 'jwt_sample_token',
      'lastUsedAt': '2026-12-29T10:35:00Z',
    });
    expect(saved.uid, 'usr_seller_1');
    expect(saved.token, 'jwt_sample_token');
    final roundTrip = SavedAccountSession.fromJson(saved.toJson());
    expect(roundTrip.email, 'seller@dzone.in');
    final authUser = roundTrip.toAuthUser();
    expect(authUser.accountMode, 'seller');
    expect(authUser.displayName, 'Demo Seller');
  });

  test('Quick Delivery enforces 20km / PIN-prefix range and blocks 533406 to 500001', () {
    final store = AppStore();
    final coat = Product.fromJson({
      'productId': 'p_coat_1',
      'title': 'Winter Coat',
      'category': 'Apparel & Fashion',
      'price': 2499,
      'stock': 4,
      'sellerCity': 'Kakinada',
      'stockPincode': '533406',
      'attributes': {'deliveryType': 'quick'},
    });

    final blocked = store.checkQuickRangeForProduct(
      coat,
      buyerCity: 'Hyderabad',
      buyerPin: '500001',
    );
    expect(blocked.eligible, isFalse);
    expect(blocked.reason, contains('533406'));
    expect(blocked.reason, contains('500001'));

    final blockedByCoords = store.checkQuickRangeForProduct(
      coat,
      buyerCity: 'Hyderabad',
      buyerPin: '500001',
      sellerLat: 16.9891,
      sellerLng: 82.2475,
      buyerLat: 17.3850,
      buyerLng: 78.4867,
    );
    expect(blockedByCoords.eligible, isFalse);
    expect(blockedByCoords.distanceKm, greaterThan(300));

    final nearbyPin = store.checkQuickRangeForProduct(
      coat,
      buyerCity: 'Kakinada',
      buyerPin: '533001',
    );
    expect(nearbyPin.eligible, isTrue);

    final hydSellerItem = Product.fromJson({
      'productId': 'p_hyd_1',
      'title': 'Same Zone Item',
      'category': 'Apparel & Fashion',
      'price': 999,
      'stock': 5,
      'sellerCity': 'Hyderabad',
      'stockPincode': '500001',
      'attributes': {'deliveryType': 'quick'},
    });
    final sameZone = store.checkQuickRangeForProduct(
      hydSellerItem,
      buyerCity: 'Hyderabad',
      buyerPin: '500034',
    );
    expect(sameZone.eligible, isTrue);
  });

  test('OrderTrackingInfo parses human-readable location labels, pickup coords, and waypoints', () {
    final track = OrderTrackingInfo.fromJson({
      'orderId': 'ord_1',
      'orderNumber': 'DZ-1001',
      'stage': 'ready_for_pickup',
      'statusHeadline': 'Waiting for Delivery Agent Pickup',
      'currentLocationLabel': 'Packed with seller in Kakinada · Waiting for delivery agent to pick up',
      'deliverySpeedMode': 'quick',
      'sameDayDelivery': true,
      'pickupCity': 'Kakinada',
      'shippingCity': 'Kakinada',
      'pickupLat': 16.9891,
      'pickupLng': 82.2475,
      'riderLat': 16.9905,
      'riderLng': 82.2490,
      'dropLat': 16.9980,
      'dropLng': 82.2560,
      'etaMinutes': 14,
      'remainingDistanceKm': 2.4,
      'waypoints': [
        {'lat': 16.9891, 'lng': 82.2475},
        {'lat': 16.9935, 'lng': 82.2515},
        {'lat': 16.9980, 'lng': 82.2560},
      ],
      'remainingWaypoints': [
        {'lat': 16.9905, 'lng': 82.2490},
        {'lat': 16.9980, 'lng': 82.2560},
      ],
    });
    expect(track.statusHeadline, 'Waiting for Delivery Agent Pickup');
    expect(track.currentLocationLabel, contains('Kakinada'));
    expect(track.sameDayDelivery, isTrue);
    expect(track.deliverySpeedMode, 'quick');
    expect(track.pickupLat, closeTo(16.9891, 0.0001));
    expect(track.waypoints.length, 3);
    expect(track.remainingWaypoints.length, 2);
  });

  test('SavedAddress, SavedCard masking, and OrderTrackingInfo pendingWith fields parse accurately', () {
    final addr = SavedAddress.fromJson({
      'addressId': 'addr_1',
      'label': 'Home',
      'recipientName': 'Moshe',
      'phone': '9876543210',
      'addressLine': '12 Main Road',
      'city': 'Kakinada',
      'postalCode': '533406',
      'isDefault': true,
    });
    expect(addr.isDefault, isTrue);
    expect(addr.formattedSummary, '12 Main Road, Kakinada, 533406');

    expect(detectCardBrand('4111 1111 1111 4242'), 'Visa');
    expect(detectCardBrand('5500 0000 0000 0004'), 'Mastercard');
    expect(detectCardBrand('6070 0000 0000 1234'), 'RuPay');
    expect(extractCardLast4('4111 1111 1111 4242'), '4242');

    final card = SavedCard.fromJson({
      'cardId': 'card_1',
      'brand': 'Visa',
      'last4': '4242',
      'expiryMonth': 8,
      'expiryYear': 2029,
      'isDefault': true,
    });
    expect(card.maskedNumber, '•••• •••• •••• 4242');
    expect(card.expiryFormatted, '08/2029');

    final track = OrderTrackingInfo.fromJson({
      'orderId': 'ord_9',
      'orderNumber': 'DZ-999',
      'stage': 'ready_for_pickup',
      'pendingWithRole': 'Delivery Agent',
      'pendingWithName': 'Unassigned · Nearby Rider Pool (Kakinada)',
      'pendingWithAction': 'Picking up packed parcel from Kakinada Store',
    });
    expect(track.pendingWithRole, 'Delivery Agent');
    expect(track.pendingWithName, contains('Kakinada'));
    expect(track.pendingWithAction, contains('Picking up'));

    final ord = OrderRecord.fromJson({
      'orderId': 'ord_10',
      'orderNumber': 'DZ-1010',
      'productId': 'p_1',
      'productTitle': 'Winter Coat',
      'storeName': 'Demo Store',
      'size': 'L',
      'quantity': 2,
      'unitPrice': 1000,
      'couponCode': 'SAVE100',
      'couponDiscount': 100,
      'loyaltyPointsRedeemed': 50,
      'loyaltyPointsEarned': 37,
      'totalAmount': 1850,
      'status': 'placed',
      'paymentMethod': 'CARD',
      'shippingCity': 'Kakinada',
      'shippingPostalCode': '533406',
      'createdAt': '2026-12-29T10:00:00Z',
    });
    expect(ord.unitPrice, 1000);
    expect(ord.couponCode, 'SAVE100');
    expect(ord.couponDiscount, 100);
    expect(ord.loyaltyPointsRedeemed, 50);
    expect(ord.loyaltyPointsEarned, 37);
  });

  test('computeSimilarProducts recommends similar products from views, orders, and cart', () {
    final store = AppStore();
    final coat = Product.fromJson({
      'productId': 'p_coat',
      'title': 'Men Wool Winter Coat',
      'brand': 'NordicWear',
      'category': 'Apparel & Fashion',
      'subCategory': 'Winter Wear',
      'price': 2500,
      'stock': 5,
      'status': 'active',
    });
    final jacket = Product.fromJson({
      'productId': 'p_jacket',
      'title': 'Men Winter Puffer Jacket',
      'brand': 'NordicWear',
      'category': 'Apparel & Fashion',
      'subCategory': 'Winter Wear',
      'price': 2300,
      'stock': 5,
      'status': 'active',
    });
    final blender = Product.fromJson({
      'productId': 'p_blender',
      'title': 'Kitchen Mixer Blender',
      'brand': 'ChefPro',
      'category': 'Home & Kitchen',
      'subCategory': 'Appliances',
      'price': 3500,
      'stock': 5,
      'status': 'active',
    });
    store.products = [coat, jacket, blender];
    store.recentlyViewedIds = ['p_coat'];

    final recs = store.computeSimilarProducts(seed: coat, limit: 2);
    expect(recs.products.first.productId, 'p_jacket');
    expect(recs.products.any((p) => p.productId == 'p_coat'), isFalse);

    store.orders = [
      OrderRecord.fromJson({
        'orderId': 'o1',
        'orderNumber': 'DZ-1',
        'productId': 'p_coat',
        'productTitle': 'Men Wool Winter Coat',
        'storeName': 'Store',
        'size': 'L',
        'quantity': 1,
        'totalAmount': 2500,
        'status': 'delivered',
        'paymentMethod': 'COD',
        'shippingCity': 'Kakinada',
        'shippingPostalCode': '533406',
        'createdAt': '2026-12-29T10:00:00Z',
      }),
    ];
    final personal = store.computeSimilarProducts(limit: 2);
    expect(personal.products.first.productId, 'p_jacket');
    expect(personal.reason, contains('orders'));
  });

  test('describeOrderStage returns unmistakable pending-with status labels for every stage', () {
    final placed = describeOrderStage('placed', storeName: 'Kakinada Store', pickupCity: 'Kakinada');
    expect(placed.badge, 'WITH SELLER');
    expect(placed.headline.toLowerCase(), contains('pending with seller'));
    expect(placed.stepIndex, 0);

    final packing = describeOrderStage('confirmed', storeName: 'Kakinada Store');
    expect(packing.badge, 'PACKING');
    expect(packing.headline.toLowerCase(), contains('packing'));
    expect(packing.stepIndex, 1);

    final pickup = describeOrderStage('packed', storeName: 'Kakinada Store');
    expect(pickup.badge, 'NEEDS PICKUP');
    expect(pickup.headline.toLowerCase(), contains('delivery boy needs to pick up'));
    expect(pickup.stepIndex, 2);

    final withRider = describeOrderStage('taken', deliveryBoyName: 'Rahul', shippingCity: 'Kakinada');
    expect(withRider.badge, 'WITH DELIVERY BOY');
    expect(withRider.pendingWith, contains('Rahul'));
    expect(withRider.stepIndex, 3);

    final done = describeOrderStage('delivered', shippingCity: 'Kakinada');
    expect(done.badge, 'DELIVERED');
    expect(done.stepIndex, 4);
  });

  testWidgets('AccountScreen shows Buyer, Seller, and Service Seller options during login', (tester) async {
    final store = AppStore();
    await tester.pumpWidget(
      MaterialApp(
        home: AccountScreen(store: store),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('Continue As'), findsOneWidget);
    expect(find.text('Buyer'), findsOneWidget);
    expect(find.text('Seller'), findsOneWidget);
    expect(find.text('Service Seller'), findsOneWidget);

    await tester.tap(find.text('Service Seller'));
    await tester.pumpAndSettle();
    expect(find.textContaining('KYC approval required'), findsOneWidget);
  });

  test('ServiceAlert, GeoBroadcast delivery pickup, and DeliveryDispatch pickupCity parse cleanly', () {
    final alert = ServiceAlert.fromJson({
      'alertId': 'alt_1',
      'bookingId': 'sbk_1',
      'category': 'Delivery Boy & Local Courier',
      'serviceTitle': 'Express Parcel Pickup',
      'areaLabel': 'Kakinada · PIN 533406',
      'matchReason': 'Same PIN Code',
      'providerNetAmount': 120,
      'status': 'new',
    });
    expect(alert.matchReason, 'Same PIN Code');

    final gb = GeoBroadcast.fromJson({
      'broadcastId': 'geo_1',
      'broadcastType': 'delivery',
      'referenceNumber': 'DZ-9001',
      'category': 'Delivery Boy & Local Courier',
      'title': 'Pickup Ready · DZ-9001',
      'itemSummary': 'Water Purifier · Kakinada 533406 → Kakinada',
      'deliveryDispatchId': 'dsp_9001',
      'amount': 4500,
      'buyerName': 'Aqua Store',
      'buyerCity': 'Kakinada',
      'buyerPostalCode': '533406',
      'status': 'searching',
      'currentRadiusKm': 5,
    });
    expect(gb.broadcastType, 'delivery');
    expect(gb.deliveryDispatchId, 'dsp_9001');
    expect(gb.itemSummary, contains('533406'));

    final disp = DeliveryDispatch.fromJson({
      'dispatchId': 'dsp_9001',
      'orderId': 'ord_9001',
      'orderNumber': 'DZ-9001',
      'storeName': 'Aqua Store',
      'pickupCity': 'Kakinada',
      'buyerName': 'Ravi',
      'buyerPhone': '9999999999',
      'shippingAddress': 'Main Rd',
      'shippingCity': 'Kakinada',
      'shippingPostalCode': '533406',
      'productTitle': 'Water Purifier',
      'paymentMethod': 'COD',
      'totalAmount': 4500,
      'stage': 'ready_for_pickup',
    });
    expect(disp.pickupCity, 'Kakinada');
    expect(disp.stage, 'ready_for_pickup');
  });

  testWidgets('DispatchActionControls enforces Hub Handover flow for intercity orders', (tester) async {
    final store = AppStore();
    final intercityPicked = DeliveryDispatch.fromJson({
      'dispatchId': 'dsp_ic_1',
      'orderId': 'ord_ic_1',
      'orderNumber': 'DZ-IC1',
      'storeName': 'Kakinada Store',
      'pickupCity': 'Kakinada',
      'buyerName': 'Anil',
      'buyerPhone': '9999999999',
      'shippingAddress': 'Banjara Hills',
      'shippingCity': 'Hyderabad',
      'shippingPostalCode': '500034',
      'productTitle': 'Coat',
      'paymentMethod': 'UPI',
      'totalAmount': 2500,
      'deliveryMode': 'intercity_hub',
      'stage': 'picked',
    });

    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: DispatchActionControls(
            store: store,
            dispatch: intercityPicked,
            onRefresh: () async {},
            onToast: (_) {},
          ),
        ),
      ),
    );
    expect(find.text('2. Hand Over to Hub'), findsOneWidget);
    expect(find.text('Out for Delivery'), findsNothing);

    final hubConnected = DeliveryDispatch.fromJson({
      'dispatchId': 'dsp_ic_2',
      'orderId': 'ord_ic_2',
      'orderNumber': 'DZ-IC2',
      'storeName': 'Kakinada Store',
      'pickupCity': 'Kakinada',
      'buyerName': 'Anil',
      'buyerPhone': '9999999999',
      'shippingAddress': 'Banjara Hills',
      'shippingCity': 'Hyderabad',
      'shippingPostalCode': '500034',
      'productTitle': 'Coat',
      'paymentMethod': 'UPI',
      'totalAmount': 2500,
      'deliveryMode': 'intercity_hub',
      'courierPartner': 'Delhivery',
      'courierTrackingId': 'DLV999',
      'hubName': 'Delhivery Kakinada Origin Hub',
      'stage': 'handed_to_hub',
    });

    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: DispatchActionControls(
            store: store,
            dispatch: hubConnected,
            onRefresh: () async {},
            onToast: (_) {},
          ),
        ),
      ),
    );
    expect(find.text('AWB: DLV999'), findsOneWidget);
    expect(find.text('Sync Hub API'), findsOneWidget);
    expect(find.text('Hub: In Transit →'), findsOneWidget);
  });

  test('allowIntercityOrders blocks cross-city orders until Admin enables it, and InfraStatus parses Solr/Kafka', () {
    final regDefault = ServiceRegionCheck.fromJson({'serviceable': true});
    expect(regDefault.allowIntercityOrders, isFalse);

    final store = AppStore();
    store.allowIntercityOrders = false;
    final kkdItem = Product.fromJson({
      'productId': 'p_kkd_1',
      'title': 'Water Purifier',
      'category': 'Electronics & Appliances',
      'price': 5999,
      'stock': 3,
      'sellerCity': 'Kakinada',
      'stockPincode': '533406',
    });
    expect(store.isIntercityBlockedForProduct(kkdItem, buyerCity: 'Hyderabad', buyerPin: '500001'), isTrue);
    expect(store.isIntercityBlockedForProduct(kkdItem, buyerCity: 'Kakinada', buyerPin: '533001'), isFalse);

    store.allowIntercityOrders = true;
    expect(store.isIntercityBlockedForProduct(kkdItem, buyerCity: 'Hyderabad', buyerPin: '500001'), isFalse);

    final infra = InfraStatus.fromJson({
      'solr': {
        'enabled': true,
        'url': 'http://solr:8983/solr',
        'core': 'dzone_products',
        'indexedCount': 42,
      },
      'kafka': {
        'enabled': true,
        'bootstrapServers': 'kafka:9092',
        'publishedCount': 120,
        'consumedCount': 119,
        'fallbackCount': 0,
      },
    });
    expect(infra.solrEnabled, isTrue);
    expect(infra.solrIndexedCount, 42);
    expect(infra.kafkaEnabled, isTrue);
    expect(infra.kafkaPublishedCount, 120);
  });

  test('Direct affiliate URLs and short share links bypass /api/affiliate/go wrapper', () {
    const shortLinkItem = AffiliateProduct(
      id: 'aff-short-test',
      brand: 'TestBrand',
      title: 'Black Cotton Shirt',
      category: 'Apparel & Fashion',
      subCategory: 'Shirt',
      mrp: 1999,
      amazonPrice: 999,
      flipkartPrice: 0,
      amazonRating: 4.3,
      flipkartRating: 0,
      imageUrl: '',
      searchQuery: 'Black Cotton Shirt',
      matchKeywords: ['black shirt'],
      amazonDirectUrl: 'https://amzn.in/d/0fiLa5mO',
    );
    expect(shortLinkItem.amazonUrlFor(), 'https://amzn.in/d/0fiLa5mO');
    expect(shortLinkItem.toProduct().attributes['affiliateUrl'], 'https://amzn.in/d/0fiLa5mO');

    const asinItem = AffiliateProduct(
      id: 'aff-asin-test',
      brand: 'Apple',
      title: 'iPhone 15',
      category: 'Mobiles & Tablets',
      subCategory: 'Smartphone',
      mrp: 69900,
      amazonPrice: 57999,
      flipkartPrice: 56499,
      amazonRating: 4.5,
      flipkartRating: 4.6,
      imageUrl: '',
      searchQuery: 'Apple iPhone 15',
      matchKeywords: ['iphone 15'],
      amazonAsin: 'B0CHX1W1XY',
    );
    expect(asinItem.amazonUrlFor(), 'https://www.amazon.in/dp/B0CHX1W1XY?tag=${AffiliateConfig.amazonTag}');

    const fallbackItem = AffiliateProduct(
      id: 'aff-fallback-test',
      brand: 'Generic',
      title: 'Generic Item',
      category: 'General',
      subCategory: 'Other',
      mrp: 999,
      amazonPrice: 799,
      flipkartPrice: 0,
      amazonRating: 4.0,
      flipkartRating: 0,
      imageUrl: '',
      searchQuery: 'Generic Item',
      matchKeywords: ['generic'],
    );
    expect(fallbackItem.amazonUrlFor(), contains('/api/affiliate/go/amazon?'));

    for (final item in kAffiliateCatalog) {
      final fk = item.flipkartUrlFor();
      expect(isDirectProductUrl('flipkart', fk), isTrue, reason: '${item.id} Flipkart URL should be direct: $fk');
      expect(fk, contains('affid=${AffiliateConfig.flipkartId}'));
      final mixedUrl = item.toProduct().attributes['affiliateUrl'] ?? '';
      expect(mixedUrl, isNot(contains('/api/affiliate/go/')), reason: '${item.id} mixed card should prefer direct URL: $mixedUrl');
      expect(
        item.imageUrl.contains('flixcart.com') ||
            item.imageUrl.contains('m.media-amazon.com') ||
            item.imageUrl.contains('images.meesho.com'),
        isTrue,
        reason: '${item.id} should use original Amazon/Flipkart/Meesho image, got: ${item.imageUrl}',
      );
      expect(item.hasFlipkartListing, isTrue);
      expect(item.hasAmazonListing, isFalse);
      final quotes = item.buildAllQuotes();
      final amzQuote = quotes.firstWhere((q) => q.store == 'amazon');
      expect(amzQuote.available, isFalse);
      expect(amzQuote.subtitle, 'Not available on Amazon');
    }
  });
}
