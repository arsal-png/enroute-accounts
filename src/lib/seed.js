// Chart of accounts for Enroute Consultants, based on the existing Google Sheets.
// subtype: bank | cash | ar | partner | loan | equity_open
const A = (code, name, type, subtype = null) => ({ id: 'acc-' + code, code, name, type, subtype, opening_balance: 0, archived: false })

export const DEFAULT_ACCOUNTS = [
  A('1000', 'Cash in Hand', 'asset', 'cash'),
  A('1010', 'Bank Islami Account', 'asset', 'bank'),
  A('1200', 'Client Receivables', 'asset', 'ar'),
  A('1500', 'Office Equipment & Furniture', 'asset'),
  A('2000', 'Accounts Payable', 'liability'),
  A('2100', 'Arsal – Partner Account', 'liability', 'partner'),
  A('2110', 'Hamid – Partner Account', 'liability', 'partner'),
  A('2200', 'Sir Taufeeq Ahmed – Loan', 'liability', 'loan'),
  A('3000', "Partners' Capital", 'equity'),
  A('3100', 'Partner Drawings', 'equity'),
  A('3900', 'Opening Balance Equity', 'equity', 'equity_open'),
  A('4000', 'Study Abroad / Student Visa Fees', 'income'),
  A('4100', 'Visit Visa Services', 'income'),
  A('4200', 'Consultation & Other Services', 'income'),
  A('4900', 'Other Income', 'income'),
  A('4950', 'Late Fines Collected', 'income'),
  A('5000', 'Staff Salaries', 'expense'),
  A('5010', 'Partner Salaries', 'expense'),
  A('5100', 'Office Rent', 'expense'),
  A('5200', 'Electricity', 'expense'),
  A('5210', 'Water', 'expense'),
  A('5300', 'Internet & Mobile Packages', 'expense'),
  A('5400', 'Advertising (Ads)', 'expense'),
  A('5500', 'Tea, Refreshments & Guests', 'expense'),
  A('5600', 'Office Expenses & Supplies', 'expense'),
  A('5650', 'Petty Expenses', 'expense'),
  A('5700', 'Repairs & Maintenance', 'expense'),
  A('5800', 'Client Case Expenses (fees, appointments)', 'expense'),
  A('5820', 'Referral Commissions', 'expense'),
  A('5850', 'Registration, Taxes & Licenses', 'expense'),
  A('5900', 'Bank Charges', 'expense'),
  A('5950', 'Travel & Transport', 'expense'),
  A('5990', 'Miscellaneous', 'expense'),
]

export const DEFAULT_SETTINGS = { id: 1, company_name: 'Enroute Consultants', currency: 'PKR', address: '1st Floor, Alif Tower, Bahadur Shah Zafar Road, Sargodha', phone: '+92 328 0200042', email: 'enrouteconsultantspvt@gmail.com' }

export function seedData() {
  return { accounts: DEFAULT_ACCOUNTS.map((a) => ({ ...a })), contacts: [], transactions: [], journals: [], contact_notes: [], settings: { ...DEFAULT_SETTINGS } }
}
