import 'package:flutter_test/flutter_test.dart';
import 'package:brendy_app/services/background_gps_service.dart';

void main() {
  test('RideTrackingState defaults are inactive', () {
    const st = RideTrackingState();
    expect(st.active, isFalse);
    expect(st.sentCount, 0);
    expect(st.queuedCount, 0);
  });
}
