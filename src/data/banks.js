// Your Bank for Zelle launcher presets (default: Amex — NO Plaid)
// All URLs point to verified live bank login / Universal Link pages (no dead marketing paths).

export const ZELLE_BANKS = [
  {
    id: 'amex',
    name: 'Amex',
    fullName: 'American Express',
    url: 'https://www.americanexpress.com/account/login',
    badge: 'AX',
  },
  {
    id: 'chase',
    name: 'Chase',
    fullName: 'Chase Bank',
    url: 'https://secure.chase.com/',
    badge: 'CH',
  },
  {
    id: 'bofa',
    name: 'Bank of America',
    fullName: 'Bank of America',
    url: 'https://www.bankofamerica.com/online-banking/sign-in/',
    badge: 'BA',
  },
  {
    id: 'wellsfargo',
    name: 'Wells Fargo',
    fullName: 'Wells Fargo',
    url: 'https://www.wellsfargo.com/',
    badge: 'WF',
  },
  {
    id: 'capitalone',
    name: 'Capital One',
    fullName: 'Capital One',
    url: 'https://verified.capitalone.com/auth/signin',
    badge: 'C1',
  },
  {
    id: 'citi',
    name: 'Citi',
    fullName: 'Citibank',
    url: 'https://www.citi.com/',
    badge: 'CT',
  },
  {
    id: 'usbank',
    name: 'US Bank',
    fullName: 'U.S. Bank',
    url: 'https://www.usbank.com/online-mobile-banking.html',
    badge: 'US',
  },
  {
    id: 'pnc',
    name: 'PNC',
    fullName: 'PNC Bank',
    url: 'https://www.pnc.com/en/personal-banking/banking/online-and-mobile-banking.html',
    badge: 'PN',
  },
  {
    id: 'ally',
    name: 'Ally',
    fullName: 'Ally Bank',
    url: 'https://secure.ally.com/',
    badge: 'AL',
  },
  {
    id: 'other',
    name: 'Other Bank',
    fullName: 'Other Zelle Bank',
    url: 'https://www.zelle.com/get-started',
    badge: 'BK',
  },
];

export function getBankById(bankId) {
  return ZELLE_BANKS.find((b) => b.id === bankId) || ZELLE_BANKS[0];
}
