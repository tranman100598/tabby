// Your Bank for Zelle launcher presets (default: Amex — NO Plaid)

export const ZELLE_BANKS = [
  {
    id: 'amex',
    name: 'Amex',
    fullName: 'American Express',
    url: 'https://www.americanexpress.com/en-us/banking/checking/',
    appUrl: 'amex://',
    badge: 'AX',
  },
  {
    id: 'chase',
    name: 'Chase',
    fullName: 'Chase Bank',
    url: 'https://secure.chase.com/web/auth/dashboard#/dashboard/quickPay/sendMoney',
    appUrl: 'chase://',
    badge: 'CH',
  },
  {
    id: 'bofa',
    name: 'Bank of America',
    fullName: 'Bank of America',
    url: 'https://www.bankofamerica.com/online-banking/mobile-and-online-banking-features/money-transfer/',
    appUrl: 'bofa://',
    badge: 'BA',
  },
  {
    id: 'wellsfargo',
    name: 'Wells Fargo',
    fullName: 'Wells Fargo',
    url: 'https://connect.secure.wellsfargo.com/auth/login/present',
    appUrl: 'wellsfargo://',
    badge: 'WF',
  },
  {
    id: 'capitalone',
    name: 'Capital One',
    fullName: 'Capital One',
    url: 'https://myaccounts.capitalone.com/',
    appUrl: 'capitalone://',
    badge: 'C1',
  },
  {
    id: 'citi',
    name: 'Citi',
    fullName: 'Citibank',
    url: 'https://online.citi.com/US/login.do',
    appUrl: 'citimobile://',
    badge: 'CT',
  },
  {
    id: 'usbank',
    name: 'US Bank',
    fullName: 'U.S. Bank',
    url: 'https://www.usbank.com/online-mobile-banking/zelle.html',
    appUrl: 'usbank://',
    badge: 'US',
  },
  {
    id: 'pnc',
    name: 'PNC',
    fullName: 'PNC Bank',
    url: 'https://www.pnc.com/en/personal-banking/banking/online-and-mobile-banking/zelle.html',
    appUrl: 'pncmobile://',
    badge: 'PN',
  },
  {
    id: 'ally',
    name: 'Ally',
    fullName: 'Ally Bank',
    url: 'https://secure.ally.com/',
    appUrl: 'allymobile://',
    badge: 'AL',
  },
  {
    id: 'other',
    name: 'Other Bank',
    fullName: 'Other Zelle Bank',
    url: 'https://www.zellepay.com/get-started',
    appUrl: 'https://www.zellepay.com/get-started',
    badge: 'BK',
  },
];

export function getBankById(bankId) {
  return ZELLE_BANKS.find((b) => b.id === bankId) || ZELLE_BANKS[0];
}
