import { test } from 'node:test'
import assert from 'node:assert/strict'
import { suggestCategory } from '../src/lib/categorize.js'
import { amountInWords } from '../src/lib/words.js'
import { DEFAULT_ACCOUNTS } from '../src/lib/seed.js'
const out = (description, extra = {}) => suggestCategory({ type: 'out', description, ...extra }, DEFAULT_ACCOUNTS)
test('description decides the category', () => {
  for (const [d, c] of [['Office boy - miscellaneous office expense', '5600'], ['Office Boy', '5600'], ['Office boy salary December', '5000'], ['Hamid salary', '5010'], ['Office rent December', '5100'],
    ['Electricity bill', '5200'], ['Water bottles', '5210'], ['Tea for guests', '5500'], ['Application fee of student', '5800'], ['Facebook ads', '5400'], ['AC repair', '5700'], ['Petrol', '5950'],
    ['Given to Riyasat', '5990'], ['Current bill', '5990'], ['Parent meeting', '5990']]) assert.equal(out(d), 'acc-' + c, d)
  assert.equal(out('', { contact_id: 'x' }), 'acc-5800'); assert.equal(out(''), '')
  assert.equal(suggestCategory({ type: 'in', description: 'From Hamid' }, DEFAULT_ACCOUNTS), '')
  assert.equal(suggestCategory({ type: 'in', description: 'First installment', contact_id: 'x' }, DEFAULT_ACCOUNTS), 'acc-4000')
  assert.equal(suggestCategory({ type: 'out', description: 'Eid gifts for office' }, [...DEFAULT_ACCOUNTS, { id: 'n', name: 'Eid Gifts', type: 'expense' }]), 'n')
})
test('amount in words', () => {
  for (const [n, w] of [[500, 'Five Hundred Rupees Only'], [1, 'One Rupee Only'], [22500, 'Twenty-Two Thousand Five Hundred Rupees Only'], [600000, 'Six Lakh Rupees Only'], [12345678, 'One Crore Twenty-Three Lakh Forty-Five Thousand Six Hundred Seventy-Eight Rupees Only'], [99.5, 'Ninety-Nine Rupees and Fifty Paisa Only']]) assert.equal(amountInWords(n), w)
})
