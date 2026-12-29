import type { SelectedRoofSunInput } from '../../types/presentation-contracts'
import { deriveMonthlyProduction } from './modelled'
import { fetchPvgisFixedAnnualYield, type PvgisRoofEstimateResult } from '../providers/pvgis'

export interface MonthlyComparisonReport {
  pvgisReference: string
  clearSkyYear: number
  timeZone: string
  totalSelectedKwp: number
  months: Array<{ month: number; pvgisKwh: number; clearSkyKwh: number }>
  annual: { pvgisKwh: number; clearSkyKwh: number }
  warnings: string[]
}

export async function getMonthlyComparisonReport({ roofs, year, clearSkyYear = year ?? 2025, timeZone = 'UTC', fetchRoofEstimate = (roof, selectedYear) => fetchPvgisFixedAnnualYield({ ...roof, year: selectedYear }) }: {
  roofs: readonly SelectedRoofSunInput[]
  year?: number
  clearSkyYear?: number
  timeZone?: string
  fetchRoofEstimate?: (roof: SelectedRoofSunInput, year?: number) => Promise<PvgisRoofEstimateResult>
}): Promise<MonthlyComparisonReport> {
  const activeRoofs = roofs.filter((roof) => Number.isFinite(roof.kwp) && roof.kwp > 0)
  if (activeRoofs.length === 0) throw new Error('No solved roofs with a positive kWp capacity.')
  const clearSky = deriveMonthlyProduction({ year: clearSkyYear, timeZone, selectedRoofs: activeRoofs })
  if (!clearSky || clearSky.length !== 12 || clearSky.some((value) => !Number.isFinite(value))) throw new Error('Clear-sky monthly calculation failed.')
  const estimates = await Promise.all(activeRoofs.map((roof) => fetchRoofEstimate(roof, year)))
  if (estimates.some((estimate) => estimate.monthlyYieldKwh.length !== 12 || estimate.monthlyYieldKwh.some((value) => !Number.isFinite(value)))) {
    throw new Error('PVGIS returned incomplete monthly data.')
  }
  const months = clearSky.map((clearSkyKwh, index) => ({
    month: index + 1,
    pvgisKwh: estimates.reduce((sum, estimate) => sum + estimate.monthlyYieldKwh[index], 0),
    clearSkyKwh,
  }))
  return {
    pvgisReference: year === undefined ? 'default multi-year reference period' : String(year),
    clearSkyYear,
    timeZone,
    totalSelectedKwp: activeRoofs.reduce((sum, roof) => sum + roof.kwp, 0),
    months,
    annual: { pvgisKwh: months.reduce((sum, month) => sum + month.pvgisKwh, 0), clearSkyKwh: months.reduce((sum, month) => sum + month.clearSkyKwh, 0) },
    warnings: ['Clear sky assumes cloud-free conditions and does not apply PVGIS system losses; the two columns are not like-for-like production forecasts.'],
  }
}
