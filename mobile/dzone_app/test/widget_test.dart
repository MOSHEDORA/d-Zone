import 'package:flutter_test/flutter_test.dart';
import 'package:dzone_app/theme/dzone_theme.dart';

void main() {
  test('formatINR formats Indian rupee grouping accurately', () {
    expect(formatINR(50), '₹50');
    expect(formatINR(999), '₹999');
    expect(formatINR(1499), '₹1,499');
    expect(formatINR(125000), '₹1,25,000');
  });
}
