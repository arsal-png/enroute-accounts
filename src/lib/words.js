// 125000 -> "One Lakh Twenty-Five Thousand Rupees Only"
const ONES = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen']
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety']
const say = (n) => {
  for (const [v, w] of [[1e7, 'Crore'], [1e5, 'Lakh'], [1e3, 'Thousand'], [100, 'Hundred']]) if (n >= v) return `${say(Math.floor(n / v))} ${w}${n % v ? ' ' + say(n % v) : ''}`
  return n < 20 ? ONES[n] : TENS[Math.floor(n / 10)] + (n % 10 ? '-' + ONES[n % 10] : '')
}
export function amountInWords(amount) {
  const p = Math.round(Number(amount) * 100), r = Math.floor(p / 100), paisa = p % 100
  return `${r ? say(r) : 'Zero'} Rupee${r === 1 ? '' : 's'}${paisa ? ` and ${say(paisa)} Paisa` : ''} Only`
}
