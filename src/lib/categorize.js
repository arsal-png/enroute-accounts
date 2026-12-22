// Picks the category from the description. Salary is only ever chosen when the description says salary/wages.
const OUT = [
  [/\b(arsal|hamid)\b.*\b(salary|salaries)\b|\b(salary|salaries)\b.*\b(arsal|hamid)\b/, 'acc-5010'],
  [/\b(salary|salaries|wages?|payroll|tankhwah?|tankha)\b/, 'acc-5000'],
  [/\b(repairs?|repairing|repaired|maintenance|plumber|electrician|fix|fixing|servicing)\b/, 'acc-5700'],
  [/\b(petrol|fuel|taxi|uber|careem|indrive|yango|travel|transport|rickshaw|bus|flight|rent a car|car rent)\b/, 'acc-5950'],
  [/\b(electricity|electric|bijli|fesco|wapda)\b/, 'acc-5200'],
  [/\b(internet|wi-?fi|ptcl|nayatel|mobile package|call package|sim|mobile load|easyload|phone bill)\b/, 'acc-5300'],
  [/\b(water|pani)\b/, 'acc-5210'],
  [/\b(rent|kiraya)\b/, 'acc-5100'],
  [/\b(ads?|advert|adverts|advertising|advertisement|facebook|meta|instagram|tiktok|marketing|boost|boosting|flex|flyers?|brochures?)\b/, 'acc-5400'],
  [/\b(commission|referral)\b/, 'acc-5820'],
  [/\b(application fees?|visa fees?|appointment|embassy|sevis|attestation|courier|ielts|pte|hec|biometrics?|medical)\b/, 'acc-5800'],
  [/\b(tax|taxes|fbr|secp|registration|licen[cs]e|ntn)\b/, 'acc-5850'],
  [/\b(bank charges?|atm (fees?|charges?)|cheque ?book|service charges)\b/, 'acc-5900'],
  [/\b(tea|chai|coffee|lunch|dinner|breakfast|food|refreshments?|guests?|biscuits?|snacks?|milk|sugar|khana)\b/, 'acc-5500'],
  [/\b(petty)\b/, 'acc-5650'],
  [/\b(office|stationery|paper|ink|toner|printing|cleaning|supplies|soap|tissues?)\b/, 'acc-5600'],
]
const IN = [
  [/\bvisit visa\b/, 'acc-4100'],
  [/\b(student|study|admission|visa|case|application)\b/, 'acc-4000'],
  [/\b(consultation|consultancy|sop|documents?|service)\b/, 'acc-4200'],
]
const clean = (s) => (s || '').toLowerCase().replace(/[^a-z0-9-]+/g, ' ').trim()

export function suggestCategory({ type, description, contact_id }, accounts) {
  const text = clean(description), usable = (id) => accounts.some((a) => a.id === id && !a.archived)
  if (type === 'transfer' || (!text && !contact_id)) return ''
  // a category you added yourself (not one of the built-in acc-… ones) wins when its name appears in the description
  const kind = type === 'in' ? 'income' : 'expense'
  const own = accounts.filter((a) => a.type === kind && !a.archived && !/^acc-\d+$/.test(a.id) && clean(a.name) && ` ${text} `.includes(` ${clean(a.name)} `)).sort((a, b) => b.name.length - a.name.length)[0]
  if (own) return own.id
  const hit = (type === 'in' ? IN : OUT).find(([re, id]) => re.test(text) && usable(id))
  if (hit) return hit[1]
  if (contact_id) return type === 'in' ? 'acc-4000' : 'acc-5800'
  return type === 'out' && usable('acc-5990') ? 'acc-5990' : '' // money in without a clue: the person must choose
}
