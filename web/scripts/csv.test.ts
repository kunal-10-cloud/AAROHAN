// Run: node --test web/scripts/ (Node 24 runs TypeScript directly; no test framework needed)
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { csvTemplate, parseCsv, parseRows } from '../src/hospital/csv.ts'

const KEYS = new Set(['general.free', 'icu.free', 'ox.status'])

test('template round-trips through the parser, labels with commas and quotes included', () => {
  const text = csvTemplate([
    { key: 'general.free', label: 'General, free', value: '12' },
    { key: 'icu.free', label: 'ICU "free"', value: '4' },
  ])
  assert.deepEqual(parseCsv(text, KEYS), { values: { 'general.free': '12', 'icu.free': '4' }, errors: [] })
})

test('Excel exports: BOM, CRLF, sep= line, semicolons, blank lines', () => {
  const text = '\uFEFFsep=;\r\nkey;label;value\r\n\r\ngeneral.free;General · Free;7\r\nox.status;Oxygen;low\r\n'
  assert.deepEqual(parseCsv(text, KEYS), { values: { 'general.free': '7', 'ox.status': 'low' }, errors: [] })
})

test('a two-column file (key,value) works too', () => {
  assert.deepEqual(parseCsv('general.free,9\n', KEYS).values, { 'general.free': '9' })
})

test('unknown, repeated and empty rows are reported with line numbers and not applied', () => {
  const r = parseCsv('key,label,value\nbeds,x,1\ngeneral.free,x,3\ngeneral.free,x,5\nicu.free,x,\nsolo\n', KEYS)
  assert.deepEqual(r.values, { 'general.free': '3' })
  assert.deepEqual(r.errors, [
    'line 2: unknown key "beds"',
    'line 4: "general.free" appears twice',
    'line 5: "icu.free" has no value',
    'line 6: unknown key "solo"',
  ])
})

test('Excel sheet rows: extra empty columns, blank rows, an empty value cell', () => {
  const rows = [['key', 'label', 'value', ''], ['general.free', 'General · Free', '14', ''], ['', '', '', ''], ['icu.free', 'ICU', '', '']]
  assert.deepEqual(parseRows(rows, KEYS), { values: { 'general.free': '14' }, errors: ['line 4: "icu.free" has no value'] })
})
