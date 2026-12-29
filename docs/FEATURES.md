# Features

## Implemented (Stage 1)

- Satellite map editor with footprint drawing.
- Vertex and edge height constraints.
- Planar roof solve, mesh generation, pitch/azimuth metrics.
- Multi-footprint selection and aggregation.
- Obstacle drawing/editing with height/type inputs.
- Orbit/3D map view with roof/obstacle mesh overlay.
- Basemap switch (`Satellite` / `Streets`) via visibility toggle in a single style.
- Visible attribution control (OSM fixed wording; Esri + dynamic provider metadata).
- Draw workflow hints and keyboard shortcuts (`Backspace`/`Ctrl|Cmd+Z` undo, `Enter` finish).
- Sun projection and daily/annual production charts.
- The annual profile's Overall PV GIS kWh total uses the sum of PVGIS annual roof estimates and appears only when every selected roof has an estimate.
- Live roof-shading preview + annual sun-access simulation.
- Weather-forecast daily estimate (Open-Meteo), including the total kWh for all selected roof polygons.
- Browser export of selected solved roofs as `suncast-cli` forecast-input JSON.
- CLI `report` uses Open-Meteo for today and future dates in local time. It returns one day by default and supports up to three consecutive calendar days with `--days`.
- Past dates or an explicit `--year` select historical PVGIS reports. CLI `monthly` compares monthly and annual PVGIS estimates with the local clear-sky model.
- Address/place search (Photon).
- Shareable project payload in URL.
- Tutorial overlay and guided onboarding.

## Planned Next (P1)

- Per-footprint solve caching.
- Stronger provider resilience policy (retry/cache/backoff tuning per integration).
- Expanded observability and telemetry surfaces.
- Stronger schema migration/version enforcement.

## Out Of Scope (Current Stage)

- Multi-face roof solver.
- Terrain elevation correction.
- BIM/CAD export.
- Structural modeling.
- Multi-user backend collaboration.
