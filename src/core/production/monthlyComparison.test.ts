import { describe, expect, it } from 'vitest'
import { getMonthlyComparisonReport } from './monthlyComparison'
import type { SelectedRoofSunInput } from '../../types/presentation-contracts'

const roof: SelectedRoofSunInput = { footprintId: 'roof', latDeg: 52.2, lonDeg: 21, kwp: 4, roofPitchDeg: 35, roofAzimuthDeg: 180, roofPlane: { p: 0, q: 0, r: 0 } }

describe('monthly PVGIS and clear-sky comparison', () => {
  it('exports twelve paired months and annual sums for the default PVGIS reference', async () => {
    const requestedYears: Array<number | undefined> = []
    const report = await getMonthlyComparisonReport({ roofs: [roof], timeZone: 'Europe/Warsaw', fetchRoofEstimate: async (_roof, year) => {
      requestedYears.push(year)
      return { annualYieldKwh: 120, monthlyYieldKwh: Array(12).fill(10), dailyYieldKwhByMonth: [], response: {} }
    } })
    expect(requestedYears).toEqual([undefined])
    expect(report.months).toHaveLength(12)
    expect(report.months[0]).toMatchObject({ month: 1, pvgisKwh: 10 })
    expect(report.months.every((month) => month.clearSkyKwh > 0)).toBe(true)
    expect(report.annual.pvgisKwh).toBe(120)
    expect(report.annual.clearSkyKwh).toBeCloseTo(report.months.reduce((sum, month) => sum + month.clearSkyKwh, 0))
  })

  it('rejects incomplete PVGIS months', async () => {
    await expect(getMonthlyComparisonReport({ roofs: [roof], fetchRoofEstimate: async () => ({ annualYieldKwh: 10, monthlyYieldKwh: [10], dailyYieldKwhByMonth: [], response: {} }) })).rejects.toThrow('incomplete monthly data')
  })
})
