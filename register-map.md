# Modbus Register Map

This document describes the register mapping implemented by the V3.5 Node-RED flow. It emulates selected Solis S6-EH1P / S6-EH3P registers using Victron GX measurements. It is a virtual interface and does not communicate with a physical Solis inverter.

## General information

| Property | Implementation |
|---|---|
| Protocol | Modbus TCP |
| TCP port | 1502 |
| Register addressing | Decimal |
| Function codes | 1, 2, 3, 4, 5, 6, 8, 15, 16, 17, 22, 23, 43 |
| FC3 / FC4 | Same register values |
| 32-bit word order | High word first |
| Writes | Virtual register/coil storage only; never forwarded to Victron |
| Protected addresses | 33000–35999 and 43019 |

The server supports read/write function codes. Writes affect only virtual storage. Protected telemetry/identity registers and register 43019 cannot be overwritten. Writes are logged. Unsupported registers return zero unless stated otherwise.

## Telemetry and identification registers

| Register | Type | Description | Implementation |
|---|---|---|---|
| 33000 | UINT16 | Product model number | Fixed 0 |
| 33001 | UINT16 | DSP firmware major | Simulated 15 (0x0F) |
| 33002 | UINT16 | HMI firmware major | Simulated 79 (0x4F) |
| 33003 | UINT16 | Protocol version | Fixed 0 |
| 33004–33019 | ASCII | Serial number | eth0 MAC formatted as S2WLST + MAC without colons; fallback S2WLSTFAKE001 |
| 33021 | UINT16 | DSP firmware subversion | Simulated 162 (0xA2) |
| 33029–33030 | UINT32 | Lifetime PV energy | Not populated by the V3.5 register-map function; reads as 0 |
| 33057–33058 | UINT32 | Total PV power | Not populated by the V3.5 register-map function; reads as 0 |
| 33067 | UINT16 | Rated apparent power | Raw Victron nominal inverter power in watts divided by 10; one register count represents 10 W |
| 33069 | UINT16 | HMI firmware subversion | Simulated 3 |
| 33070 | UINT16 | Warning/fault | Fixed 0 |
| 33121 | UINT16 | Battery operating status | 1 when fresh battery power and SOC are both available; else 0 |
| 33135 | UINT16 | Battery direction | 0 = non-negative/charging; 1 = discharging |
| 33139 | UINT16 | Battery SOC | Victron SOC, percent |
| 33140 | UINT16 | Battery SOH | Configured value; default 100% |
| 33141 | UINT16 | Battery voltage | Victron voltage × 100; 0.01 V/count |
| 33146–33147 | UINT32 | Home load | Sum of available fresh L1/L2/L3 measurements, W |
| 33149–33150 | INT32 | Battery power | Victron sign: positive charging, negative discharging |
| 33263–33264 | INT32 | Grid power | Victron sign inverted: positive export, negative import |
| 34502 | UINT16 | Remote Dispatch capability | Fixed 0xAA55 |
| 34503 | UINT16 | Remote Dispatch version | Fixed 1 |
| 34504 | UINT16 | Remote Dispatch status | 2 when virtual register 44100 = 1; else 0 |
| 35000 | UINT16 | Inverter type | 2030 = single-phase; 2050 = three-phase |
| 43010 | UINT16 | Maximum battery SOC | Fixed 100% |
| 43011 | UINT16 | Minimum battery SOC | Cached Victron BatteryLife minimum SOC; default 10% |
| 43019 | UINT16 | Battery rated capacity | Victron capacity in Ah; protected from writes |

Firmware and identity fields are simulated, not read from a physical Solis inverter.

## Device identification

FC17 Report Slave ID returns Solis S6-EH1P when phase type is 2030 and Solis S6-EH3P otherwise.

FC43 / MEI 14 returns vendor Ginlong, the configured virtual model, and revision 1.0.

## Power sign conventions

| Measurement | Positive | Negative |
|---|---|---|
| Grid power in Solis registers | Export | Import |
| Battery power | Charging | Discharging |

The flow inverts the Victron grid-power sign when creating registers 33263–33264. Battery power is passed through with the Victron sign.

## Phase and inverter type

The flow reads VE.Bus /Ac/NumberOfPhases. One phase maps to 2030 (Solis S6-EH1P); three phases maps to 2050 (Solis S6-EH3P). Missing or invalid phase data defaults to three-phase.

## Measurement sources and freshness

Measurements are cached with timestamps and are considered fresh for 30 seconds. Stale values are not used by the register-map builder.

| Measurement | Service and D-Bus path in supplied flow |
|---|---|
| Grid power | com.victronenergy.grid/0 — /Ac/Power |
| AC PV 1 / 2 | com.victronenergy.pvinverter/20 and /21 — /Ac/Power |
| DC PV 1 / 2 | com.victronenergy.solarcharger/277 and /278 — /Yield/Power |
| AC PV lifetime energy | PV inverter services — /Ac/Energy/Forward |
| DC PV lifetime energy | Solar charger services — /Yield/System |
| Battery SOC | com.victronenergy.system — /Dc/Battery/Soc |
| Battery power | com.victronenergy.battery/512 — /Dc/0/Power |
| Home consumption | com.victronenergy.system — /Ac/Consumption/L1/Power, L2/Power, L3/Power |
| Battery voltage | com.victronenergy.system — /Dc/Battery/Voltage |
| Battery capacity | com.victronenergy.system — /Dc/Battery/Capacity |
| Battery SOH | com.victronenergy.battery/512 — /Soh |
| Minimum SOC | com.victronenergy.settings — /Settings/CGwacs/BatteryLife/MinimumSocLimit |
| Phase count | com.victronenergy.vebus/276 — /Ac/NumberOfPhases |
| RatedPower source | com.victronenergy.vebus/276 — /Ac/Out/NominalInverterPower |

Service instance numbers are those in the exported flow and can differ between installations. Check actual Venus OS services and paths when adapting the flow.

The builder calculates PV power (pv) and lifetime PV energy (kwh) from available fresh AC/DC sources for the internal solis_view data. In V3.5 these two calculated values are not assigned to Modbus registers 33057–33058 or 33029–33030; those register addresses therefore read as 0. Home load is written to 33146–33147 and sums whichever fresh L1/L2/L3 measurements are available. Missing individual sources are ignored; if no source for a total is available, the internal measurement is unavailable rather than a valid zero.

## Remote Dispatch registers (44100–44199)

The Remote Dispatch area is virtual storage. Modbus writes update Node-RED flow context and selected values are interpreted by the separate Tibber Battery Control function.

Initial defaults:
- Register 44101 = 5 (failsafe minutes).
- Register 44105 = 1 (control mode).
- Other unwritten virtual registers read as 0.

| Register | Description | Implementation |
|---|---|---|
| 44100 | Dispatch enable | 0 = disabled; 1 = enabled |
| 44101 | Failsafe timer | Minutes; starts at 5. While enabled, reads return remaining whole minutes. Writes to 44100/44101 start or refresh the timer. |
| 44102–44104 | Reserved parameters | Virtual storage only |
| 44105 | Control mode | Default 1; Tibber real-time control requires 2 |
| 44106–44107 | Power target | Signed INT32, high word first, in 10 W units |
| 44108 | Function bit field | 2-bit fields: PV bits 0–1, DO bits 2–3, Grid bits 4–5, Backup bits 6–7 |
| 44109–44116 | Reserved/additional control | Virtual storage only; not used as a Victron minimum-SOC output |
| 44117–44199 | Additional virtual registers | Virtual storage only; no TOU schedule execution |

The controller considers Remote Dispatch active only when 44100 = 1, 44105 = 2 and the failsafe has not expired. Register 34504 reflects 44100 only; it does not confirm that all controller-active conditions are met.

### Grid-charge field

The controller decodes bits 4–5 of 44108. Grid field value 1 stores DisableCharge = 0; value 2 stores DisableCharge = 1. Other values leave the previous stored state unchanged.

When DisableCharge is active, positive battery charging targets are limited to available PV surplus. Negative (discharging) targets remain permitted. The project does not assert vendor enum meanings beyond the behavior implemented in this flow.

## Virtual write behavior

- FC5 / FC15 write virtual coils.
- FC6 / FC16 / FC22 / FC23 write virtual holding registers.
- Writes to 33000–35999 and 43019 are blocked.
- No Modbus write is forwarded to Victron, DESS, ESS or connected equipment.
- The separate Tibber controller interprets selected virtual Remote Dispatch values and can send its own Victron control outputs when central control is enabled.

## Data types

UINT16 = unsigned 16-bit; UINT32 = unsigned 32-bit; INT32 = signed 32-bit; ASCII = ASCII characters. 32-bit values use high word first.

## Limitations

This is a partial Solis-compatible emulation, not a physical inverter. Identification and firmware values are simulated, the serial number is synthetic, SOH defaults to 100% when not configured, daily PV energy is not mapped, and unsupported addresses return zero. Available measurements and service instances vary by installation. Verify scaling, sign conventions and behavior with the intended Modbus client before operational use.
