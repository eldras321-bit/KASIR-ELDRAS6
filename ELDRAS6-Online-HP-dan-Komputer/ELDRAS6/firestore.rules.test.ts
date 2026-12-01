/**
 * Security Rule Verification Scenarios (Dirty Dozen) for Eldras6
 * Designed to verify firestore.rules against @firebase/rules-unit-testing when run with Firebase Emulator.
 */
export const DIRTY_DOZEN_PAYLOADS = [
  {
    name: '01_unauthenticated_create',
    path: '/users/userA/transactions/tx_01',
    auth: null,
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '02_unverified_email_create',
    path: '/users/userA/transactions/tx_02',
    auth: { uid: 'userA', token: { email_verified: false } },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '03_cross_tenant_list',
    path: '/users/userA/transactions',
    auth: { uid: 'userB', token: { email_verified: true } },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '04_owner_spoofing',
    path: '/users/userA/transactions/tx_04',
    auth: { uid: 'userA', token: { email_verified: true } },
    payload: { ownerId: 'userB' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '05_shadow_field_injection',
    path: '/users/userA/transactions/tx_05',
    auth: { uid: 'userA', token: { email_verified: true } },
    payload: { isAdmin: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '06_id_poisoning',
    path: `/users/userA/transactions/${'x'.repeat(200)}`,
    auth: { uid: 'userA', token: { email_verified: true } },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '07_orphaned_subcollection_write',
    path: '/users/userWithoutProfile/transactions/tx_07',
    auth: { uid: 'userWithoutProfile', token: { email_verified: true } },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '08_timestamp_spoofing',
    path: '/users/userA/transactions/tx_08',
    auth: { uid: 'userA', token: { email_verified: true } },
    payload: { createdAt: '2020-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '09_immutable_owner_tampering',
    path: '/users/userA/transactions/tx_09',
    auth: { uid: 'userA', token: { email_verified: true } },
    payload: { ownerId: 'userOther' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '10_invalid_enum_or_negative_qty',
    path: '/users/userA/transactions/tx_10',
    auth: { uid: 'userA', token: { email_verified: true } },
    payload: { roomType: 'VVIP', durationQty: -5 },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '11_terminal_state_reversal',
    path: '/users/userA/transactions/tx_completed',
    auth: { uid: 'userA', token: { email_verified: true } },
    payload: { checkedOutDone: false },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '12_javascript_url_injection_in_settings',
    path: '/users/userA/settings/config',
    auth: { uid: 'userA', token: { email_verified: true } },
    payload: { sheetWebAppUrl: 'javascript:alert(1)' },
    expected: 'PERMISSION_DENIED',
  },
] as const;
