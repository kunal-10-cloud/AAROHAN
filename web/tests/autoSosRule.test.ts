// Run from web/: node --test tests/autoSosRule.test.ts  (Node 22+ strips the types)
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { sosMode } from '../src/citizen/autoSosRule.ts'

const base = { urgency: 'go_now', hasMember: true, ageBand: '5-17', ageMonths: 96, conditions: [], riskLevel: 'safe' }

test('no danger signs never sends', () => {
  assert.equal(sosMode({ ...base, urgency: 'see_doctor_24h', ageMonths: 3 }), 'none')
  assert.equal(sosMode({ ...base, urgency: 'home_care', riskLevel: 'danger' }), 'none')
})
test('danger signs + high risk sends automatically', () => {
  assert.equal(sosMode({ ...base, ageMonths: 11 }), 'auto')
  assert.equal(sosMode({ ...base, ageBand: '75+' }), 'auto')
  assert.equal(sosMode({ ...base, conditions: ['asthma'] }), 'auto')
  assert.equal(sosMode({ ...base, riskLevel: 'high' }), 'auto')
  assert.equal(sosMode({ ...base, riskLevel: 'danger' }), 'auto')
})
test('danger signs, not high risk: manual button', () => {
  assert.equal(sosMode(base), 'manual')
  assert.equal(sosMode({ ...base, ageMonths: 12, riskLevel: 'caution' }), 'manual')
})
test('no household member: manual even when high risk', () => {
  assert.equal(sosMode({ ...base, hasMember: false, ageMonths: 2 }), 'manual')
})
