# CRS System Calculation Methodology

How the CRS engine (`src/utils/logic.js`) sizes a backup system and compares it with a diesel generator.
The method follows common industry practice: Trojan/IEEE battery sizing, NREL PVWatts loss categories,
and HOMER's generator fuel curve. Every number below is an Admin setting; defaults are shown.
`npm test` checks the expected results.

## 0. Inputs

**Per appliance**

| Field | Meaning |
|---|---|
| `watts`, `quantity` | Rated running power and number of units |
| `hours` | **Daily** runtime on a normal day (drives solar size and bill savings) |
| `dutyCycle` | Share of that time it draws power (fridge compressor ≈ 0.3) |
| `surgeFactor` | Start-up multiplier. From the appliance catalog (`surge_factor`) or a field measurement; if blank, worked out from the name (see §2) |
| `backup` | `false` = not powered during outages |
| `backupHours` | Hours it runs during an outage. Default = min(daily hours, outage duration) |

**Per design**

| Field | Meaning |
|---|---|
| System type | **Solar + Battery** (panels, battery, inverter) or **Battery only** (battery + inverter charged from the grid, used when the grid fails) |
| Site | Any place in the world, chosen by search or "use my location". Monthly sun hours and daytime high temperature come from NASA POWER long-term averages (`/api/solar-resource`). No site → Ethiopian average 5.5 sun h/day and 23 °C |
| Outage duration | Hours per outage the backup must cover. Sizes the battery |
| Outage pattern (optional) | Only if outages follow a pattern: days per week (scales fuel, maintenance and grid-charging costs) and usual start time (shown on the 24-hour check). Without a pattern, savings assume one outage of the chosen length every day and the chart shows no outage window |
| Measured peak | From a field audit: overrides the estimated peak when higher |
| Phase | Single (5 kW inverter units) or three phase (10 kW units) |

## 1. Load and coincidence

- Daily energy = Σ watts × quantity × daily hours × duty cycle
- Outage energy = Σ watts × quantity × min(daily hours, outage hours) × duty cycle, for backed-up loads
- Peak = connected backed-up load × coincidence factor, never below the largest single appliance.
  Coincidence = max(0.60, 0.90 − 0.02 × (units − 1))

## 2. Inverter

- Continuous: peak × 1.25 (`INVERTER_OVERSIZE_FACTOR`)
- Motor start: (peak − largest motor + largest motor × its surge factor) ÷ 2.0 (`INVERTER_SURGE_RATING`)
- Surge factor when not set on the appliance: compressors and pumps (fridge, freezer, AC, borehole/water pump) **5×** (`COMPRESSOR_SURGE_FACTOR`); other motors (washing machine, blender, grinder, fan, drill) **3×** (`MOTOR_SURGE_FACTOR`); lights, kettles, heaters, electronics 1×
- Rating = the larger of the two, rounded up to whole inverter units

Example: one 2.2 kW borehole pump → continuous 2.75 kW, start (2.2 × 5) ÷ 2 = 5.5 kW → two 5 kW units.

## 3. Battery

```
battery kWh = outage energy ÷ (DoD 0.90 × inverter efficiency 0.93 × end-of-life capacity 0.80) × (1 + reserve 0%)
```

- At least peak kW ÷ 1.0 C-rate (`BATTERY_MAX_C_RATE`)
- Rounded up to whole 5 kWh modules
- End-of-life capacity (`BATTERY_EOL_CAPACITY`) sizes the bank so it still covers the outage when it has aged to 80% at the end of its warranty

Example (3-bed villa preset, 4 h): 3.65 kWh used → 3.65 ÷ (0.9 × 0.93 × 0.8) = 5.45 kWh → **two 5 kWh modules**.

## 4. Solar array (Solar + Battery only)

```
PV efficiency = (1 − soiling 2% − wiring 2% − connections 0.5% − mismatch 2% − LID 1.5%)
                × (1 + temperature coefficient −0.35%/°C × (cell temp − 25 °C))
                × solar inverter 96%
cell temp     = site daytime high + 20 °C
PV kWp        = daily energy ÷ (design sun hours × PV efficiency)
```

- Design sun hours = the site's annual average, or its cloudiest month when `PV_SIZE_TO_WORST_MONTH` = 1
- Rounded up to whole 500 W panels, minimum 6
- Addis Ababa (≈23 °C highs) gives ≈0.83, close to the old flat 0.85; hot lowland sites (≈35 °C) ≈0.79
- Set `PV_USE_ITEMISED_LOSSES` = 0 to use a single `SYSTEM_EFFICIENCY` instead

Battery-only systems have no panels. The design check reports grid recharge time:
outage energy ÷ 0.90 charge efficiency ÷ charger power (battery kWh × 0.5, capped at the inverter rating).

## 5. Diesel generator comparison

- Base generator: 10 kVA, 650,000 ETB, 3.5 L/h. This is the **minimum** for every customer
- Larger loads: kVA = peak ÷ (0.8 power factor × 0.8 max loading), rounded up to a standard size; cost and the 3.5 L/h scale up in proportion
- Fuel is never below the HOMER-style fuel curve: no-load 0.08 L/h per kVA + 0.27 L per kWh delivered. Take both from the genset datasheet

## 6. Lifetime cost (15 years)

Only solar the home can use saves money. The share used (self-consumption) comes from the 24-hour check:
solar used directly or stored ÷ solar produced. Surplus that spills or exports is not counted.

Each year, both paths pay grid energy (inflating 12%/yr) and maintenance:

- **Diesel path:** grid outside outages + fuel (inflating 15%/yr) + generator maintenance per running hour
- **CRS path:** grid not covered by solar, with panels losing 0.5%/yr, + maintenance + **one battery replacement in year 12**. Battery-only systems buy their outage energy from the grid, plus 10% charging losses

Results: payback in months, year-1 monthly savings, 5-year and 15-year totals, NPV of savings at a 15% discount rate,
and IRR on the extra up-front cost (shown only when the CRS system costs more than the generator up front).
The results page also compares three packages: half, the chosen, and 1.5× the backup hours.
Each quote gets a number, a validity date (14 days, as prices follow the exchange rate) and a snapshot of all settings used.

## 7. 24-hour check

Solar follows a bell curve centred on 13:00, scaled so the day's total = kWp × site sun hours × PV efficiency.
A warm-up day runs first so the battery's state of charge is realistic. The grid is off during the outage window
(shaded on the chart); load the battery cannot carry is reported as "not covered".
Outside outages the battery only cycles down to a backup reserve (what the outage needs), and is topped up from the grid
if solar falls short, as hybrid inverters do. Battery-only systems refill fully from the grid. The battery never goes below
the depth-of-discharge floor.

## 8. Currency

Sites in Ethiopia (or no site chosen) are quoted in **ETB**. Everywhere else is quoted in **USD**:

- Equipment, installation, maintenance and the comparison generator are converted from the ETB price list at the
  live Commercial Bank of Ethiopia selling rate plus the exchange-rate hedge (the same rate the ETB prices were built with).
  If the live rate is unavailable, `ETB_PER_USD` is used.
- Diesel price and electricity tariff are the customer's local prices in USD, pre-filled with
  `INTL_FUEL_PRICE_USD_PER_LITER` (1.20) and `INTL_GRID_PRICE_USD_PER_KWH` (0.15); international price inflation is 5%/yr.
- The quote records the currency and conversion rate used.

## Data sources

- Sun and temperature: [NASA POWER](https://power.larc.nasa.gov/) climatology API (free, no key)
- Place search: [OpenStreetMap Nominatim](https://nominatim.org/) (data © OpenStreetMap contributors)
- Exchange rate: Commercial Bank of Ethiopia website (`/api/exchange-rate`)
