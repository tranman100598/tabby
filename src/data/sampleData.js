export function createSampleState() {
  const now = Date.now();
  const day = 24 * 60 * 60 * 1000;

  return {
    version: 1,
    settings: {
      theme: 'light', // 'light' | 'dark'
      accent: 'blue', // 'blue' | 'mint' | 'coral'
      zelleBank: 'amex', // default Amex (NO Plaid)
      customBankUrl: '',
      profile: {
        name: 'Alex',
        checkoutEmail: 'alex@r.tabby.app',
        handles: {
          zelle: 'alex@tabby.app',
          venmo: '@alex-chen',
          appleCash: '+1 (415) 555-0142',
          cashApp: '$alexchen',
          paypal: 'alexchen',
        },
        zelleQrDataUrl: '',
      },
    },
    friends: [
      {
        id: 'f_maya',
        name: 'Maya Lin',
        handles: {
          zelle: 'maya.lin@gmail.com',
          venmo: '@mayalin',
          appleCash: '+1 (415) 555-0191',
          cashApp: '$mayalin',
          paypal: 'mayalin',
        },
      },
      {
        id: 'f_jordan',
        name: 'Jordan Park',
        handles: {
          zelle: 'jordan.park@icloud.com',
          venmo: '@jordanp',
          appleCash: '+1 (650) 555-0138',
          cashApp: '$jpark',
          paypal: 'jordanpark',
        },
      },
      {
        id: 'f_sam',
        name: 'Sam Rivera',
        handles: {
          zelle: '415-555-0188',
          venmo: '@samrivera',
          appleCash: '+1 (415) 555-0188',
          cashApp: '$samrivera',
          paypal: 'samrivera',
        },
      },
      {
        id: 'f_chloe',
        name: 'Chloe Brooks',
        handles: {
          zelle: 'chloe.b@me.com',
          venmo: '@chloebrooks',
          appleCash: '+1 (310) 555-0174',
          cashApp: '$chloeb',
          paypal: 'chloebrooks',
        },
      },
    ],
    groups: [
      {
        id: 'g_tahoe',
        emoji: '🏔️',
        name: 'Tahoe Cabin',
        memberIds: ['f_maya', 'f_jordan', 'f_sam'],
      },
      {
        id: 'g_supper',
        emoji: '🍜',
        name: 'Friday Supper Club',
        memberIds: ['f_maya', 'f_chloe'],
      },
    ],
    receipts: [
      {
        id: 'r_nopa',
        merchant: 'Nopa Kitchen & Bar',
        date: new Date(now - 1 * day).toISOString(),
        groupId: 'g_supper',
        paidBy: 'me',
        participants: ['me', 'f_maya', 'f_chloe'],
        tax: 12.18,
        tipPct: 20,
        sourceUrl: '',
        items: [
          { id: 'it_1', name: 'Wood-Fired Pork Chop', price: 36.0, claimers: ['me'] },
          { id: 'it_2', name: 'Truffle Flatbread (Shared)', price: 22.0, claimers: ['me', 'f_maya', 'f_chloe'] },
          { id: 'it_3', name: 'Wild Mushroom Risotto', price: 31.0, claimers: ['f_maya'] },
          { id: 'it_4', name: 'Seared Scallops', price: 34.0, claimers: ['f_chloe'] },
          { id: 'it_5', name: 'Yuzu Spritz ×2', price: 28.0, claimers: ['f_maya', 'f_chloe'] },
        ],
        paidByStatus: {
          f_chloe: true,
        },
      },
      {
        id: 'r_tahoe_market',
        merchant: 'Tahoe Mountain Market',
        date: new Date(now - 3 * day).toISOString(),
        groupId: 'g_tahoe',
        paidBy: 'f_jordan',
        participants: ['me', 'f_jordan', 'f_sam'],
        tax: 6.42,
        tipPct: 0,
        sourceUrl: '',
        items: [
          { id: 'tm_1', name: 'Cabin Breakfast Groceries', price: 54.0, claimers: ['me', 'f_jordan', 'f_sam'] },
          { id: 'tm_2', name: 'Craft IPA 12-Pack', price: 24.0, claimers: ['me', 'f_jordan'] },
          { id: 'tm_3', name: 'Firewood & Smores Kit', price: 21.0, claimers: ['me', 'f_jordan', 'f_sam'] },
        ],
        paidByStatus: {
          f_sam: true,
        },
      },
      {
        id: 'r_bluebottle',
        merchant: 'Blue Bottle Coffee',
        date: new Date(now - 5 * day).toISOString(),
        groupId: '',
        paidBy: 'me',
        participants: ['me', 'f_sam'],
        tax: 1.85,
        tipPct: 15,
        sourceUrl: '',
        items: [
          { id: 'bb_1', name: 'New Orleans Iced Coffee', price: 6.75, claimers: ['me'] },
          { id: 'bb_2', name: 'Oat Matcha Latte', price: 7.25, claimers: ['f_sam'] },
          { id: 'bb_3', name: 'Liege Waffle', price: 6.5, claimers: ['f_sam'] },
        ],
        paidByStatus: {},
      },
    ],
    eReceipts: [
      {
        id: 'er_1',
        merchant: 'Tartine Manufactory',
        receivedAt: new Date(now - 2 * 60 * 60 * 1000).toISOString(),
        sourceEmail: 'alex@r.tabby.app',
        provider: 'Square',
        tax: 5.12,
        tipPct: 18,
        items: [
          { id: 'eri_1', name: 'Country Tartine Loaf', price: 14.5 },
          { id: 'eri_2', name: 'Morning Bun ×2', price: 12.0 },
          { id: 'eri_3', name: 'Smoked Trout Smorrebrod', price: 19.5 },
          { id: 'eri_4', name: 'Cortado ×2', price: 11.0 },
        ],
      },
      {
        id: 'er_2',
        merchant: 'Marufuku Ramen',
        receivedAt: new Date(now - 14 * 60 * 60 * 1000).toISOString(),
        sourceEmail: 'receipts@tabby.app',
        provider: 'Toast',
        tax: 6.35,
        tipPct: 18,
        items: [
          { id: 'eri_5', name: 'Hakata Tonkotsu DX', price: 22.5 },
          { id: 'eri_6', name: 'Chicken Paitan Ramen', price: 19.5 },
          { id: 'eri_7', name: 'Crispy Karaage', price: 13.0 },
          { id: 'eri_8', name: 'Sapporo Draft ×2', price: 16.0 },
        ],
      },
    ],
    settlements: [
      {
        id: 's_1',
        friendId: 'f_chloe',
        direction: 'received', // 'received' (friend paid you) | 'paid' (you paid friend)
        amount: 66.24,
        method: 'Zelle',
        note: 'Nopa Kitchen & Bar',
        date: new Date(now - 18 * 60 * 60 * 1000).toISOString(),
      },
    ],
  };
}
