/** Who gets an automatic SOS after a symptom check. Pure, so it can be tested without React.
 * Forecasts cannot see an emergency; the trigger is red-flag symptoms the person reports (triage "go_now"). */
export type AutoSosInput = {
  urgency: string                 // triage outcome; "go_now" = danger signs (aarohan_core.triage)
  hasMember: boolean              // POST /sos needs a household member
  ageBand?: string                // household member age band
  ageMonths?: number              // age entered in the symptom check
  conditions?: string[]
  riskLevel?: string | null       // member's current risk level
}

export function isHighRisk(i: AutoSosInput) {
  return i.ageBand === '75+' || (i.ageMonths != null && i.ageMonths < 12) || (i.conditions?.length ?? 0) > 0
    || i.riskLevel === 'high' || i.riskLevel === 'danger'
}

/** 'auto' = countdown then send; 'manual' = show a prominent Send SOS button; 'none' = no emergency. */
export function sosMode(i: AutoSosInput): 'auto' | 'manual' | 'none' {
  if (i.urgency !== 'go_now') return 'none'
  return i.hasMember && isHighRisk(i) ? 'auto' : 'manual'
}
