# Modbus Register Map

This document describes the Modbus register mapping exposed by the Victron to Solis Modbus TCP Proxy.

The proxy emulates selected registers and identification responses of a Solis S6-EH1P or S6-EH3P inverter using live measurements from a Victron GX device.

The implementation is read-only. Modbus write requests are rejected and are never forwarded to the Victron system.

## General information

| Property | Value |
|---|---|
| Protocol | Modbus TCP |
| TCP port | 1502 |
| Device | Virtual Solis S6-EH1P / S6-EH3P |
| Function code 03 | Read Holding Registers |
| Function code 04 | Read Input Registers |
| Function code 17 | Report Slave ID |
| Function code 43 / MEI 14 | Read Device Identification |
| Register addressing | Decimal |
| 32-bit word order | High word first |
| Access | Read-only |

Function codes 03 and 04 expose the same register values for compatibility.

Function codes 17 and 43 provide simulated device identification information.

Unsupported registers return zero.

## Register overview

| Register | Data type | Description | Source / Value |
|---|---|---|---|
| 33000 | UINT16 | Product model code | Fixed value: 0 |
| 33001 | UINT16 | DSP firmware major version | Simulated value: 0x0F |
| 33002 | UINT16 | HMI firmware major version | Simulated value: 0x1B |
| 33003 | UINT16 | Protocol version | Fixed value: 0 |
| 33004–33019 | ASCII | Device serial number | Synthetic serial: `S2WLSTFAKE001` |
| 33021 | UINT16 | DSP firmware subversion | Simulated value: 0xA2 |
| 33029–33030 | UINT32 | Lifetime PV energy | Combined available PV energy counters |
| 33035 | UINT32 | Daily PV energy | Unavailable; always 0 |
| 33057–33058 | UINT32 | Total PV power | Combined AC and DC PV power |
| 33067 | UINT32 | Rated apparent power | Fixed value: 0 |
| 33069 | UINT16 | HMI firmware subversion | Simulated value: 0xB2 |
| 33121 | UINT16 | Operating status | Fixed value: 0 |
| 33135 | UINT16 | Battery direction | 0 = charging, 1 = discharging |
| 33139 | UINT16 | Battery state of charge (SOC) | Victron battery SOC |
| 33140 | UINT16 | Battery state of health (SOH) | Configured proxy value; default: 100% |
| 33146–33147 | UINT32 | Home load power | Combined available consumption phases |
| 33149–33150 | INT32 | Battery power | Victron battery power, sign converted |
| 33263–33264 | INT32 | Grid power | Victron grid power, sign converted |
| 35000 | UINT16 | Inverter type | 2030 or 2050 |
| 43010 | UINT16 | Maximum battery SOC | Configured maximum SOC |
| 43011 | UINT16 | Minimum battery SOC | Configured minimum SOC |

## Firmware identification

The proxy provides simulated firmware identification values.

| Firmware field | Register | Value | Hexadecimal |
|---|---:|---:|---|
| DSP major version | 33001 | 15 | 0x0F |
| DSP subversion | 33021 | 162 | 0xA2 |
| HMI major version | 33002 | 27 | 0x1B |
| HMI subversion | 33069 | 178 | 0xB2 |
| Protocol version | 33003 | 0 | 0x0000 |
| Product model code | 33000 | 0 | 0x0000 |

The displayed DSP and HMI firmware profile is simulated. It is an emulation profile and does not represent firmware read from a physical Solis inverter.

The values are not verified firmware versions for every S6-EH1P or S6-EH3P model.

## Device identification

The proxy provides simulated device identification responses.

### Function code 17 – Report Slave ID

The Report Slave ID response returns the configured inverter model string.

Possible values:

- `Solis S6-EH1P`
- `Solis S6-EH3P`

### Function code 43 – Read Device Identification

The proxy provides the following identification fields:

| Field | Value |
|---|---|
| Vendor name | Ginlong |
| Product code / model | Configured inverter model |
| Revision | 1.0 |

These identification fields are simulated and do not identify a physical inverter.

## Power sign conventions

The proxy converts Victron power values to the Solis-compatible sign convention.

| Measurement | Positive value | Negative value |
|---|---|---|
| Grid power | Export | Import |
| Battery power | Charging | Discharging |

### Battery direction register

Register 33135 indicates the battery operating direction:

- `0` = Charging
- `1` = Discharging

The direction is provided separately from the signed battery power value.

## Inverter type selection

Register 35000 identifies the configured inverter type.

| Value | Inverter model | Description |
|---|---|---|
| 2030 | Solis S6-EH1P | Single-phase LV hybrid |
| 2050 | Solis S6-EH3P | Three-phase LV hybrid |

The default configuration is `2050`.

The selected inverter model is also used in the device identification responses.

## Battery registers

### State of charge (SOC)

Register 33139 exposes the Victron battery state of charge as a percentage.

### State of health (SOH)

Register 33140 exposes the configured battery state of health as a percentage.

The proxy uses a default value of 100% when no SOH value has been configured.

This is a simulated/configured value and is not necessarily measured from the physical battery or its BMS.

### SOC limits

| Register | Description |
|---|---|
| 43010 | Maximum battery SOC |
| 43011 | Minimum battery SOC |

These registers expose the configured SOC limits provided to the proxy.

## Data handling

### PV power

Total PV power is calculated by adding all available, fresh PV sources:

- AC PV inverter 1
- AC PV inverter 2
- DC solar charger 1
- DC solar charger 2

Missing or stale sources are ignored. A valid measurement of 0 W is accepted.

### Lifetime PV energy

Lifetime PV energy is the sum of the available AC and DC PV energy counters.

### Daily PV energy

Daily PV energy is not available from the configured Victron measurement sources.

The proxy deliberately returns 0 instead of estimating daily energy from lifetime counters.

### Home load

Home load is calculated by adding all valid and fresh Victron consumption measurements:

- L1
- L2
- L3

Missing or stale phases are ignored.

### Measurement freshness

Measurements are considered fresh for a maximum of 30 seconds.

Unavailable measurements are not treated as valid measurements. Stale data is not used as a fresh measurement.

## Data representation

- `UINT16`: Unsigned 16-bit integer.
- `UINT32`: Unsigned 32-bit integer.
- `INT32`: Signed 32-bit integer.
- `ASCII`: ASCII character data.

32-bit values are transmitted high word first.

The serial number is synthetic and is not the serial number of a real Solis inverter.

## Limitations

This project provides a virtual Modbus interface. It does not turn the Victron system into a physical Solis inverter.

- The proxy does not communicate with a physical Solis inverter.
- Inverter identification and firmware information are simulated.
- The synthetic serial number is not a real Solis serial number.
- Battery SOH is a configured proxy value and may not represent the actual battery SOH.
- SOC limits are provided by the proxy configuration.
- The register map implements only the registers currently required by the application.
- Unsupported registers return zero.
- Modbus write requests are rejected.
- No Modbus write commands are forwarded to Victron.
- Compatibility may vary between Solis models, firmware versions and Modbus clients.

**Important:** Register scaling, units and identification behavior should be verified against the intended Solis client implementation. This document describes the values exposed by this proxy, not a guarantee of full Solis protocol compliance.
