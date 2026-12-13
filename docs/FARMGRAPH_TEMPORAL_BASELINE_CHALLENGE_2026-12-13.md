# FarmGraph V2 — independent temporal baseline challenge

Date: 2026-12-13. Source release: febb0505fb4e35a719a9b090188ab203ad26509d.

This is a historical, exploratory analysis using 33 district reporting names and four annual nutrient-consumption tables. Two held-out years only. Not a validated operational demand forecast. Publication lag and geographic boundary continuity are not independently resolved.

## WAPE, percent (lower is better)

| Method | 2022–23 | 2023–24 | Pooled 66 observations |
|---|---:|---:|---:|
| Last-year persistence | 13.1308 | 6.6594 | 9.8275 |
| Prior statewide proportional growth | 11.5816 | 11.6104 | 11.5963 |
| Median prior district growth | 10.7658 | 12.6645 | 11.7350 |
| District-specific prior growth | 12.9703 | 13.3135 | 13.1455 |
| Fixed-penalty log-change ridge | 11.3472 | 6.4082 | 8.8262 |

Pooled WAPE = total absolute error / total actual volume × 100. The median-growth baseline beats ridge in 2022–23; ridge beats all listed alternatives on the pooled sample. This is not statistically sufficient to declare future superiority or claim a 91% accuracy metric.

## Release scope

- Original URVARA remains a synthetic simulation on its existing deployment.
- Separate public FarmGraph site contains only nine explicitly selected static public-data and application source assets, plus simple navigation pages; no API or credential-bearing files.
- Public source release is frozen at the above commit; later QA/engineering commits do not change the published research assets.
- 2023–24 published state total is 1 tonne above the summed district published totals. N and P column differences are -3 tonnes each. Preserve original published values without silently normalizing.
- Next priority: multi-year crop-wise APY and seasonal weather/irrigation features with auditable publication timestamps, followed by genuinely prospective evaluation. Use calibrated uncertainty and abstention, then human-approved resource planning.

Sources: DES Rajasthan Agricultural Statistics 2020–21, 2021–22, 2022–23 and 2023–24, Table 11, printed page 79.
