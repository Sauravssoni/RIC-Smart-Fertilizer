# Integration Truth Standard

- **LIVE_PUBLIC**: published non-sensitive Government evidence embedded as-is.
- **CONTRACT_READY**: adapter/schema is designed; production credentials/authorization are required.
- **DEMO_SANDBOX**: synthetic/local operating signal for evaluator interaction.

No Government connector is represented as live unless it actually is. Farmer PII, Aadhaar values and raw sensitive evidence are not included in this repository.

## SLIC simulation (`/dashboard/`)

All eight source adapters (iFMS/DBT, FFS, SHC/STCR, AgriStack/DCS, RajDharaa/LGD, IMD/DES, RajAgriQC, Sewa Dwaar/SSO) are `DEMO_SANDBOX` simulated adapters validating synthetic fixtures against *our assumed* schema. Every envelope carries `connection: NOT_CONNECTED`. Real contracts, credentials and authorization are pending. BHASHINI / approved Oracle voice is not configured.
