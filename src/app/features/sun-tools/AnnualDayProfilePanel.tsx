import {
  CategoryScale,
  Chart as ChartJS,
  Filler,
  Legend,
  LineElement,
  LinearScale,
  PointElement,
  Tooltip,
  type ChartData,
  type ChartOptions,
} from 'chart.js'
import { useEffect, useMemo, useState } from 'react'
import { Line } from 'react-chartjs-2'
import { deriveAnnualDayProfile } from '../../../core'
import { fetchPvgisFixedAnnualYield } from '../../clients/pvgisClient'
import { extractYearInTimeZone } from './sunDateTime'
import type { SelectedRoofSunInput } from '../../../types/presentation-contracts'

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, Tooltip, Legend, Filler)

interface AnnualDayProfilePanelProps {
  datetimeIso: string
  timeZone: string
  selectedRoofs: SelectedRoofSunInput[]
  computationEnabled?: boolean
}

export function AnnualDayProfilePanel({
  datetimeIso,
  timeZone,
  selectedRoofs,
  computationEnabled = true,
}: AnnualDayProfilePanelProps) {
  const selectedYear = useMemo(() => extractYearInTimeZone(datetimeIso, timeZone) ?? new Date().getFullYear(), [datetimeIso, timeZone])
  const [pvgisAnnualKwh, setPvgisAnnualKwh] = useState<number | null>(null)

  const annualProfile = useMemo(() => {
    return deriveAnnualDayProfile({
      year: selectedYear,
      timeZone,
      selectedRoofs,
      computationEnabled,
    })
  }, [computationEnabled, selectedRoofs, selectedYear, timeZone])

  const chartData = useMemo<ChartData<'line'> | null>(() => {
    if (!annualProfile) {
      return null
    }

    return {
      labels: annualProfile.points.map((point) => point.timeLabel),
      datasets: [
        {
          label: 'Annual aggregated estimated output (kW-sum)',
          data: annualProfile.points.map((point) => point.value),
          borderColor: '#8fe287',
          backgroundColor: 'rgba(143, 226, 135, 0.18)',
          pointRadius: 1,
          pointHoverRadius: 3,
          borderWidth: 1.5,
          fill: true,
          tension: 0.2,
        },
      ],
    }
  }, [annualProfile])

  const chartOptions = useMemo<ChartOptions<'line'>>(
    () => ({
      animation: false as const,
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          display: false,
        },
      },
      scales: {
        x: {
          ticks: {
            maxRotation: 0,
            autoSkip: true,
            maxTicksLimit: 8,
            color: '#cad8de',
          },
          grid: {
            color: 'rgba(90, 110, 120, 0.35)',
          },
        },
        y: {
          beginAtZero: true,
          ticks: {
            color: '#cad8de',
          },
          grid: {
            color: 'rgba(90, 110, 120, 0.35)',
          },
        },
      },
    }),
    [],
  )

  const annualPeak = useMemo(() => {
    if (!annualProfile || annualProfile.points.length === 0) {
      return null
    }
    return annualProfile.points.reduce((peak, point) => (point.value > peak.value ? point : peak), annualProfile.points[0])
  }, [annualProfile])

  useEffect(() => {
    const controller = new AbortController()
    queueMicrotask(() => {
      if (!controller.signal.aborted) setPvgisAnnualKwh(null)
    })
    if (!computationEnabled || selectedRoofs.length === 0 || selectedRoofs.some((roof) =>
      !Number.isFinite(roof.kwp) || roof.kwp <= 0 ||
      !Number.isFinite(roof.latDeg) || !Number.isFinite(roof.lonDeg) ||
      !Number.isFinite(roof.roofPitchDeg) || !Number.isFinite(roof.roofAzimuthDeg))) {
      return () => controller.abort()
    }

    Promise.all(selectedRoofs.map((roof) => fetchPvgisFixedAnnualYield({
      latDeg: roof.latDeg,
      lonDeg: roof.lonDeg,
      kwp: roof.kwp,
      roofPitchDeg: roof.roofPitchDeg,
      roofAzimuthDeg: roof.roofAzimuthDeg,
      signal: controller.signal,
    }))).then((results) => {
      if (!controller.signal.aborted && results.every((result) => result.annualYieldKwh !== null)) {
        setPvgisAnnualKwh(results.reduce((sum, result) => sum + result.annualYieldKwh!, 0))
      }
    }).catch(() => {
      if (!controller.signal.aborted) setPvgisAnnualKwh(null)
    })
    return () => controller.abort()
  }, [computationEnabled, selectedRoofs])

  return (
    <section className="panel-section">
      <h3>Annual Day Profile sum(kW)</h3>
      {!computationEnabled && <p>Production computation paused while editing geometry.</p>}
      {selectedRoofs.length === 0 && <p>Select one or more solved polygons to compute annual aggregation.</p>}
      {annualProfile && chartData && annualPeak && (
        <>
          <div className="sun-daily-chart" data-testid="sun-annual-chart">
            <Line data={chartData} options={chartOptions} />
          </div>
          <p data-testid="sun-annual-sampling-meta">
            Sampling: 1 day every {annualProfile.meta.sampleWindowDays} days, weighted to cover all {annualProfile.meta.dayCount}{' '}
            days ({annualProfile.meta.sampledDayCount} sampled days).
          </p>
          {pvgisAnnualKwh !== null && (
            <p data-testid="sun-annual-total">
              Overall PV GIS: {pvgisAnnualKwh.toFixed(1)} kWh
            </p>
          )}
        </>
      )}
    </section>
  )
}
