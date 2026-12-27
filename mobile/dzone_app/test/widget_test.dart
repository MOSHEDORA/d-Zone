import 'package:flutter_test/flutter_test.dart';
import 'package:dzone_app/models/dzone_models.dart';
import 'package:dzone_app/theme/dzone_theme.dart';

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
}
