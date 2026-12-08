import { describe, it, expect } from 'vitest'
import { formatDateRange } from './dateRange'

describe('formatDateRange', () => {
  it('formats a range within the same month', () => {
    expect(formatDateRange('2026-06-14', '2026-06-20')).toBe('Jun 14, 2026 – Jun 20, 2026')
  })

  it('formats a range across months', () => {
    expect(formatDateRange('2026-06-28', '2026-07-04')).toBe('Jun 28, 2026 – Jul 4, 2026')
  })

  it('formats a single-day range once', () => {
    expect(formatDateRange('2026-06-14', '2026-06-14')).toBe('Jun 14, 2026')
  })

  it('does not shift the day through UTC conversion', () => {
    expect(formatDateRange('2026-01-01', '2026-01-01')).toBe('Jan 1, 2026')
  })
})
