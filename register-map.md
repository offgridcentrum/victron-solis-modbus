# Modbus Register Map

This file documents what the current Node-RED flow returns. It is **not** a claim that each type, scale or semantic matches every Solis inverter. Confirm uncertain entries against the register documentation for the exact model/firmware and with read-only tests.

## General

| Property | Implemented behavior |
|---|---|
| Transport | Modbus TCP |
| Default TCP port | 1502 |
| FC3 / FC4 | Same mapped 16-bit register words |
| 32-bit word order | High word first |
| Unsupported addresses | Zero |
| Stale/missing telemetry | Zero fallback for mapped live registers |
| Writes | Rejected with Modbus exception; never forwarded |

The code accepts FC3/FC4 quantities from 1 through 125. FC1/FC2 return zero-filled bits. FC8 echoes the diagnostic PDU. FC17 and FC43 return simulated identification. Other function codes are rejected; recognized write attempts are logged.

## Register overview

`UINT16`, `UINT32`, and `INT32` below describe the **encoding in this implementation** where noted; validate the Solis/client interpretation.

| Register(s) | Flow implementation | Encoding/value in this flow | Verification status |
|---|---|---|---|
| 33000 | Product model code | UINT16, fixed 0 | Simulated |
| 33001 | DSP major | UINT16, `0x0F` | Simulated; current flow value |
| 33002 | HMI major | UINT16, `0x4F` | Simulated; current flow value |
| 33003 | Protocol version | UINT16, 0 | Simulated |
| 33004–33019 | Serial | 16 UINT16 registers holding ASCII bytes for `S2WLSTFAKE001`, padded with zero | Synthetic |
| 33021 | DSP subversion | UINT16, `0xA2` | Simulated |
| 33029–33030 | Lifetime PV energy | UINT32 high-word-first; sum of available AC/DC energy sources, passed through as an integer | Confirm source units and register scaling |
| 33035 | Daily PV energy | 0 | Unavailable |
| 33057–33058 | Total PV power | UINT32 high-word-first; sum of fresh available AC/DC PV power sources | Confirm Solis scaling |
| 33067 | Rated apparent power | 0 | Unavailable |
| 33069 | HMI subversion | UINT16, `0x03` | Simulated; current flow value |
| 33121 | Battery operating status | 1 if battery power and SOC timestamps are fresh, otherwise 0 | Proxy-derived; not a full inverter state |
| 33135 | Battery direction | UINT16; 0 when charging/idle, 1 when discharging | Confirm idle convention with client |
| 33139 | Battery SOC | UINT16 percent, clamped to 0–100 | Confirm scale |
| 33140 | Battery SOH | UINT16 proxy setting; defaults to 100 | Simulated/configured, not necessarily measured |
| 33141 | Battery voltage | UINT16, volts × 100 | Flow comment states 0.01 V resolution; verify |
| 33146–33147 | Home load | UINT32 high-word-first; sum of available fresh L1/L2/L3 powers, clamped non-negative | Confirm whether Solis expects 32-bit data and units |
| 33149–33150 | Battery power | INT32 two's complement, watts as passed from corrected BMS power | **Verify signed vs unsigned and direction conventions** |
| 33263–33264 | Grid power | INT32 two's complement; flow negates Victron grid power | **Verify sign for meter/firmware setup** |
| 35000 | Virtual inverter type | UINT16; `2030` or `2050` | Flow configuration, not confirmed as Solis register semantics |
| 43010 | Maximum SOC | UINT16 proxy setting; default 100 | Confirm applicability |
| 43011 | Minimum SOC | UINT16 proxy setting; default 10 | Confirm applicability |
| 43019 | Battery capacity | UINT16 Ah, clamped to 0–65535 | Confirm units/range |

## Identification responses

FC17 reports `Solis S6-EH1P` or `Solis S6-EH3P`. FC43/MEI 14 provides vendor `Ginlong`, the configured model string and revision `1.0`. These values are simulated, not read from a physical inverter.

## Sign conventions and correction

- Victron battery power is treated as positive = charging and negative = discharging.
- Register 33135 is separately derived from the sign: 1 for discharge, otherwise 0.
- The flow negates Victron grid power. The actual import/export direction must be checked on the target meter installation.
- The battery correction treats `/Settings/DynamicEss/SystemEfficiency` as round-trip efficiency. It uses its square root for each direction. If the value is missing, it passes power through at 100%; it suppresses output if BMS power is older than 30 seconds.

These conventions are implementation behavior, not a substitute for confirming Solis register definitions and the target client's expectations.

## Freshness behavior

The data cache treats source measurements older than 30 seconds as stale. PV, energy and household sums ignore sources that are missing or stale; if all sources for a sum are unavailable, the Modbus mapping falls back to zero. Grid, battery and other direct telemetry also use zero as the Modbus fallback. Dashboard status may show stale data, but Modbus clients receive no separate freshness flag.

## Items to verify before use

1. Confirm 33149–33150 signedness, word order, unit and whether direction is represented separately by 33135.
2. Confirm 33263–33264 sign with known import/export measurements.
3. Confirm whether 33146–33147 is a 32-bit home-load value.
4. Confirm scale/units for energy, PV power, SOC, voltage and capacity.
5. Confirm whether `SystemEfficiency` is indeed round-trip efficiency in the installed Venus OS/Dynamic ESS version.
6. Confirm identification values and model code requirements for the specific client.
