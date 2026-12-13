# FarmGraph V1 — public evidence foundation (13 Dec 2026)

## Isolation
This R&D branch starts from URVARA release 08219d5. It does not alter the release branch, existing simulation state, Oracle relay, DNS or public domain. The atlas is independent: /dashboard/src/farmgraph-v1.html. The existing Vercel allowlist already publishes dashboard/src; no configuration changes required. Preview only until browser acceptance and data governance review.

## Actual data
- Rajasthan DES Agricultural Statistics 2022–23, printed pages 11, 55, 74, 77, 78: 33 historical district records, 11 numeric observations per district, 9 additive published state totals reconciled. Rain is calendar year 2022. Nutrient tonnes are N/P/K as reported, not fertilizer product tonnes or predicted current demand.
- Guneet Narula / DataMeet historical TopoJSON (source blob ac064a11843f2b377b6325e717fb7d1b23257b0b, year tag 2011_c). 33 polygons, 7453 decoded vertices; 33/33 name matches, 71 shared-segment adjacency pairs. It is a historical visualization reference, not authoritative current district geometry. License and attribution embedded in geometry module.
- RGAVP district master: 41 current registry entries. IDs are RGAVP DISTRICT_ID, not LGD. No unapproved spatial crosswalk.
- Lok Sabha starred question 140 (9 Dec 2025), Annexure II, as of 4 Dec 2025: 47 reporting units, sum 323952; Annexure I lists 323878, difference 74. Published-text extraction is provisional because the page image could not be obtained for visual cross-check. Six legacy reporting labels remain. Never join these counts onto historical geography, treat them as unique farmers, or interpret card counts as nutrient measurements.
- Approximate geographic reference points for optional NASA POWER historical weather; sources documented per row. No NASA response has yet been verified. No current weather, farm identity, private parcel, soil test, or live stock is asserted.

## Application and graph
11 district map indicators, bilingual switching, clickable offline polygons, district selection/comparison, ranking, seasonal nutrient breakdown, source register, neighboring districts, graph JSON and historical CSV. Statewide evidence network has 705 typed nodes and 1746 edges; 363 official historical observations. NAME_MATCH_ONLY is not a boundary join. ADJACENT_HISTORICAL is a shared line segment, not road connectivity. SHC is separate.

## Acceptance
Independent JavaScript source/virtual-DOM harness ran 27 checks on committed application source fa153b2; no real browser layout or live NASA request was verified. All nine published aggregate checks pass. Source tests are in research/farmgraph-v1.test.cjs, separate from the existing evaluator suite; execute node --test research/farmgraph-v1.test.cjs from the repository root. Do not attach earlier URVARA suite numbers to this new atlas. A paired-device browser operation returned pending; no fresh browser pass claimed.

## Acquisition queue
1. Acquire LGD/Survey of India/RajDharaa versioned 41-district polygons and village/block codes, document licenses, canonical codes and changes; validate topology and explicit crosswalk before any join.
2. Import multi-year district/crop/season APY, irrigation and fertilizer consumption from Rajasthan DES and data.gov.in; preserve original rows, editions, units and source hashes. No interpolation across district splits without valid spatial weights.
3. Weather: NASA POWER/IMD historical/forecast, batch caching, source-grid resolution, observed vs modeled distinction, missing-value flags. Optional client adapter currently requests 2024 point weather with a 15 s timeout.
4. Satellite: licensed Sentinel-2/Landsat and ESA WorldCover 10 m, cloud mask, seasonal NDVI/EVI/NDWI, zonal statistics, provenance. Do not infer exact soil NPK or land ownership.
5. SoilGrids 250 m gridded priors via WCS/rasters (REST temporarily paused); uncertainty and depth. Validate against authorized SHC/lab data before any recommendation.
6. Public groundwater/irrigation, AGMARKNET arrivals and prices, roads, KVK locations and agro-climate zones; each as independent layers with coverage/period and license.
7. Production PostGIS + time-versioned observation store + typed graph, Parquet/COG/STAC; ingestion validation, dedupe, source lineage, local caches. Authorized AgriStack/DCS/SHC/iFMS/DBT data remains a separate access-gated layer.
8. Modeling: first historical baselines and temporal holdouts; drought/heat/vegetation anomaly detection, demand and yield forecasts with calibrated uncertainty only after sufficient independent time series. No ML accuracy claim from one historical snapshot.
9. Cluster pilots: verified site boundaries, consent, calibrated field sensors, soil lab sampling, imagery validation, crop outcomes. No private farm data in public release.

## Next acceptance gate
Real Chromium/WebKit desktop/mobile, visually inspect maps and Hindi, exercise all controls, download exports, verify actual optional NASA response or clean failure, test all current URVARA regression suites if integrating. Do not promote or edit urvara.syntheontech.com without explicit release decision.
