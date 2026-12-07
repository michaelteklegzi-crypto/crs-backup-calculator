# CRS System Calculation Methodology

This document outlines the core mathematical logic used by the CRS engine to size solar PV arrays, battery storage, and specifically the inverter sizing.

## 0. Inputs per appliance
| Field | Meaning |
|---|---|
| `watts`, `quantity` | Rated power and number of units |
| `hours` | **Daily** runtime on a normal day (drives solar sizing and bill savings) |
| `dutyCycle` | Share of that time it actually draws power (fridge compressor ≈ 0.3) |
| `surgeFactor` | Optional start-up multiplier. If not set, motor/compressor loads (pump, fridge, AC, washing machine, grinder…) default to `MOTOR_SURGE_FACTOR` (3), everything else 1 |
| `backup` | Optional. `false` = not powered during outages (excluded from battery and inverter) |
| `backupHours` | Optional. Hours it runs during an outage. Default = min(daily hours, outage duration) |

The system-level **outage duration** only affects the battery. It no longer overwrites appliance hours.

## 1. Load Profiling & Coincidence Factor
The system first adds up the rated power of all backed-up appliances. Since they rarely all run at the same moment, a **coincidence factor** is applied. It falls smoothly with the number of units:

`CF = max(0.60, 0.90 − 0.02 × (units − 1))` → 1 unit 0.90, 4 units 0.84, 10 units 0.72, 16+ units 0.60

The final `Peak Power` is the *greater* of the coincident peak and the single largest appliance.

## 2. Inverter Sizing
1. **Continuous:** `Peak Power × 1.25` (`INVERTER_OVERSIZE_FACTOR`)
2. **Motor start-up:** `(Peak Power − largest motor + largest motor × surge factor) ÷ INVERTER_SURGE_RATING (2.0)`. Inverters can deliver about 2× their rating for a few seconds.
3. Required rating = the larger of the two, rounded **up** to whole units: `SPEC_INVERTER_KW` (5 kW) single-phase, `SPEC_INVERTER_KW_3PH` (10 kW) three-phase.

Example: one 2.2 kW borehole pump → continuous 2.75 kW, surge (2.2 × 3) ÷ 2 = 3.3 kW → 5 kW inverter.

## 3. Battery Storage Sizing
1. **Outage energy:** `Σ watts × quantity × dutyCycle × min(daily hours, outage hours)` for backed-up loads
2. **Usable capacity:** divide by `DEPTH_OF_DISCHARGE (0.90) × INVERTER_EFFICIENCY (0.93)`
3. **Reserve:** add `BATTERY_RESERVE_PERCENT` (10 %) for ageing and unexpected use
4. **Power check:** the bank must also be at least `Peak kW ÷ BATTERY_MAX_C_RATE (1.0)`
5. Round **up** to whole `SPEC_BATTERY_KWH` (5 kWh) modules

Example (3-bed villa preset, 4 h outage): 3.65 kWh drawn → 3.65 ÷ (0.9 × 0.93) × 1.1 = 4.8 kWh → **5 kWh**. The previous peak × hours method gave 15 kWh for the same home.

## 4. Solar PV Sizing
1. **Daily energy:** `Σ watts × quantity × daily hours × dutyCycle`
2. **Raw PV:** `Daily kWh ÷ (PEAK_SUN_HOURS 5.5 × SYSTEM_EFFICIENCY 0.85)`
3. **Panels:** round up to whole `SPEC_PV_WATTAGE` (500 W) panels, minimum `MIN_PV_PANELS` (6)

## 5. Hourly simulation
The 24 h chart starts at 50 % state of charge and never discharges below the depth-of-discharge floor (10 % by default).

All constants above can be overridden from the Admin panel. Tests in `src/utils/logic.test.js` lock in the expected results for the presets (`npm test`).
