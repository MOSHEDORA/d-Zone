import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:dzone_app/models/dzone_models.dart';
import 'package:dzone_app/services/app_store.dart';
import 'package:dzone_app/theme/dzone_theme.dart';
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
    expect(store.filteredProducts.map((p) => p.productId).toList(), ['p_quick', 'p_normal']);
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
}
