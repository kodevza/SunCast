#!/usr/bin/env node
import { readFile } from 'node:fs/promises'
import {
  fetchOpenMeteoTiltedIrradiance,
  getForecastProductionReport,
  getPvgisProductionReport,
  type SelectedRoofSunInput,
} from '../core'
import { resolveReportDateIso } from './reportDate'
import { resolveReportYear } from './reportYear'
import { getMonthlyComparisonReport, type MonthlyComparisonReport } from '../core/production/monthlyComparison'

interface CliInput {
  roofs: SelectedRoofSunInput[]
}

function usage(): string {
  return 'Usage: suncast <report|monthly> <input.json> [--date YYYY-MM-DD] [--days 1|2|3] [--year YYYY] [--clear-sky-year YYYY] [--time-zone IANA] [--format table|json]'
}

function monthlyTable(report: MonthlyComparisonReport): string {
  return [
    `PVGIS reference: ${report.pvgisReference}`,
    `Clear-sky model year: ${report.clearSkyYear} (${report.timeZone})`,
    'Month  PVGIS kWh  Clear sky kWh',
    ...report.months.map(({ month, pvgisKwh, clearSkyKwh }) => `${String(month).padStart(2, '0')}     ${pvgisKwh.toFixed(2).padStart(9)}  ${clearSkyKwh.toFixed(2).padStart(13)}`),
    `Annual ${report.annual.pvgisKwh.toFixed(2)} kWh  ${report.annual.clearSkyKwh.toFixed(2)} kWh`,
    ...report.warnings.map((warning) => `Warning: ${warning}`),
  ].join('\n')
}

function parseInput(value: unknown): CliInput {
  if (!value || typeof value !== 'object') throw new Error('Input must be a JSON object.')
  const candidate = value as Partial<CliInput>
  if (!Array.isArray(candidate.roofs)) throw new Error('Input must contain a roofs array.')
  return { roofs: candidate.roofs as SelectedRoofSunInput[] }
}

function forecastTable(report: Awaited<ReturnType<typeof getForecastProductionReport>>): string {
  const lines = [
    `Forecast (local time) — ${report.dateIso}`,
    `Capacity: ${report.totalSelectedKwp.toFixed(1)} kWp`,
    `Status: ${report.status}`,
    `Total energy: ${report.totalEnergyKwh === null ? 'n/a' : `${report.totalEnergyKwh.toFixed(2)} kWh`}`,
    `Peak: ${report.peak ? `${report.peak.powerKw.toFixed(2)} kW at ${report.peak.timeLabel} local time` : 'n/a'}`,
  ]
  if (report.warnings.length > 0) lines.push('', 'Warnings:', ...report.warnings.map((warning) => `- ${warning}`))
  lines.push('', 'Assumptions:', ...report.assumptions.map((item) => `- ${item.text}`))
  return lines.join('\n')
}

function toTable(report: Awaited<ReturnType<typeof getPvgisProductionReport>>): string {
  const lines = [
    `PVGIS exact-day simulation — ${report.dateIso}`,
    `PVGIS climate-data year: ${report.year ?? 'default multi-year reference period'}`,
    `Capacity: ${report.totalSelectedKwp.toFixed(1)} kWp`,
    `Status: ${report.status}`,
    `Daily energy: ${report.dailyEnergyKwh === null ? 'n/a' : `${report.dailyEnergyKwh.toFixed(2)} kWh`}`,
    `Annual energy: ${report.annualEnergyKwh === null ? 'n/a' : `${report.annualEnergyKwh.toFixed(2)} kWh`}`,
    '',
    'Monthly distribution (kWh):',
    ...report.monthlyEnergyKwh.map(({ month, energyKwh }) => `- ${String(month).padStart(2, '0')}: ${energyKwh.toFixed(2)}`),
  ]
  if (report.warnings.length > 0) lines.push('', 'Warnings:', ...report.warnings.map((warning) => `- ${warning}`))
  return lines.join('\n')
}

async function main(args: string[]): Promise<void> {
  const [command, inputPath, ...options] = args
  if ((command !== 'report' && command !== 'monthly') || !inputPath) throw new Error(usage())
  const format = options.includes('--format') ? options[options.indexOf('--format') + 1] : 'table'
  if (format !== 'table' && format !== 'json') throw new Error('--format must be table or json.')
  const input = parseInput(JSON.parse(await readFile(inputPath, 'utf8')))
  const daysIndex = options.indexOf('--days')
  const days = daysIndex < 0 ? '1' : options[daysIndex + 1]
  if (!['1', '2', '3'].includes(days)) throw new Error('--days must be 1, 2 or 3.')
  if (command === 'monthly') {
    if (daysIndex >= 0) throw new Error('--days is only available for weather forecasts.')
    const year = resolveReportYear(options)
    const clearSkyYearOption = options.indexOf('--clear-sky-year')
    const clearSkyYear = clearSkyYearOption < 0 ? undefined : resolveReportYear(['--year', options[clearSkyYearOption + 1]])
    const timeZoneOption = options.indexOf('--time-zone')
    const timeZone = timeZoneOption < 0 ? 'UTC' : options[timeZoneOption + 1]
    if (!timeZone) throw new Error('--time-zone requires an IANA time zone.')
    try { new Intl.DateTimeFormat('en', { timeZone }) } catch { throw new Error('--time-zone requires a valid IANA time zone.') }
    const comparison = await getMonthlyComparisonReport({ roofs: input.roofs, year, clearSkyYear, timeZone })
    process.stdout.write(`${format === 'json' ? JSON.stringify(comparison, null, 2) : monthlyTable(comparison)}\n`)
    return
  }
  const now = new Date()
  const dateIso = resolveReportDateIso(options, now)
  const year = resolveReportYear(options)
  if (year === undefined && dateIso >= resolveReportDateIso([], now)) {
    const dates = Array.from({ length: Number(days) }, (_, offset) => {
      const date = new Date(dateIso)
      date.setUTCDate(date.getUTCDate() + offset)
      return date.toISOString().slice(0, 10)
    })
    const reports = await Promise.all(dates.map(day => getForecastProductionReport({
      dateIso: day,
      roofs: input.roofs,
      fetchRoofIrradiance: (roof, dateIso, signal) =>
        fetchOpenMeteoTiltedIrradiance({ ...roof, timeZone: 'auto', dateIso, signal }),
    })))
    const output = format === 'json'
      ? JSON.stringify(reports.length === 1 ? reports[0] : reports, null, 2)
      : reports.map(forecastTable).join('\n\n')
    process.stdout.write(output + '\n')
    if (reports.some(report => report.status === 'unavailable')) process.exitCode = 2
    return
  }
  if (daysIndex >= 0) throw new Error('--days requires a current or future date without --year.')
  const report = await getPvgisProductionReport({ dateIso, year, roofs: input.roofs })
  process.stdout.write(`${format === 'json' ? JSON.stringify(report, null, 2) : toTable(report)}\n`)
  if (report.status === 'unavailable') process.exitCode = 2
}

main(process.argv.slice(2)).catch((error: unknown) => {
  process.stderr.write(`${error instanceof Error ? error.message : 'Unknown CLI error'}\n`)
  process.exitCode = 1
})
