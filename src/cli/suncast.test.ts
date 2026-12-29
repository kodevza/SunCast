import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it } from 'vitest'

function runReport(...options: string[]) {
  const dir = mkdtempSync(join(tmpdir(), 'suncast-'))
  try {
    const input = join(dir, 'input.json')
    writeFileSync(input, JSON.stringify({ roofs: [
      { latDeg: 52, lonDeg: 21, roofPitchDeg: 30, roofAzimuthDeg: 180, kwp: 4 },
    ] }))
    return spawnSync(process.execPath, ['--import', 'tsx', '--input-type=module', '--eval', `
      globalThis.fetch = async (url) => {
        if (url.hostname !== 'api.open-meteo.com' || url.searchParams.get('timezone') !== 'auto') {
          throw new Error('Expected local Open-Meteo forecast')
        }
        const date = url.searchParams.get('start_date')
        return Response.json({ hourly: { time: [date + 'T12:00'], global_tilted_irradiance: [500] } })
      }
      await import('./src/cli/suncast.ts')
    `, '--', 'suncast', 'report', input, '--format', 'json', ...options], { encoding: 'utf8' })
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

it('restores the default local weather report with hourly power, energy and peak', () => {
  const result = runReport()
  expect(JSON.parse(result.stdout)).toMatchObject({
    status: 'ready', totalEnergyKwh: 2, peak: { timeLabel: '12:00', powerKw: 2 },
    points: [{ timeLabel: '12:00', estimatedKw: 2 }],
  })
  expect(result.status).toBe(0)
})

it('reports three consecutive forecast days across a year boundary', () => {
  const result = runReport('--date', '2099-12-31', '--days', '3')
  expect(JSON.parse(result.stdout)).toEqual(['2099-12-31', '2100-01-01', '2100-01-02'].map(
    dateIso => expect.objectContaining({ dateIso, totalEnergyKwh: 2 }),
  ))
  expect(result.status).toBe(0)
})

it('keeps historical dates on PVGIS', () => {
  expect(JSON.parse(runReport('--date', '2020-06-01').stdout).provider).toBe('PVGIS PVcalc')
})
