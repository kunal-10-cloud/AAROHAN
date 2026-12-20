/** Shift-update spreadsheet: one row per form field as "key,label,value". The label is only for people; the key decides. */

export type CsvRow = { key: string; label: string; value: string }

const quote = (s: string) => (/[",;\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s)

export function csvTemplate(rows: CsvRow[]): string {
  return ['key,label,value', ...rows.map((r) => [r.key, r.label, r.value].map(quote).join(','))].join('\r\n') + '\r\n'
}

/** Splits one CSV line, honouring double quotes ("" inside quotes is a quote). */
function cells(line: string): string[] {
  const out: string[] = []
  let cur = ''
  let quoted = false
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++ }
      else if (ch === '"') quoted = false
      else cur += ch
    } else if (ch === '"') quoted = true
    else if (ch === ',' || ch === ';') { out.push(cur); cur = '' } // Excel in some locales saves with ";"
    else cur += ch
  }
  out.push(cur)
  return out.map((c) => c.trim())
}

/** Reads key (first cell) and value (last cell) of each row. Unknown, repeated or empty entries are errors with line numbers. */
export function parseCsv(text: string, allowed: ReadonlySet<string>): { values: Record<string, string>; errors: string[] } {
  const values: Record<string, string> = {}
  const errors: string[] = []
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/)
  lines.forEach((line, i) => {
    const n = i + 1
    if (!line.trim() || /^sep=/i.test(line)) return
    const c = cells(line)
    if (c[0].toLowerCase() === 'key') return // header row (after an optional sep= line)
    const key = c[0]
    const value = c.length >= 2 ? c[c.length - 1] : ''
    if (!allowed.has(key)) errors.push(`line ${n}: unknown key "${key}"`)
    else if (key in values) errors.push(`line ${n}: "${key}" appears twice`)
    else if (!value) errors.push(`line ${n}: "${key}" has no value`)
    else values[key] = value
  })
  return { values, errors }
}
