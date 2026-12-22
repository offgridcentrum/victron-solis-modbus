# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/2.0.0/).

## [Unreleased]

## [V3.5] - 2026-12-22

### Added

- **Integrated VRM virtual power sensors**
  - Moved the four Generic Temperature Sensor devices for Grid Setpoint Override, Grid Power, Tibber Ask and Battery Power into the main Node-RED flow.
  - The separate `VirtualTempSensors.json` import is no longer required in V3.5.
- **Missing-measurement timeout**
  - Added a 60-second timeout for missing required household-load or battery-feedback measurements.
  - The controller holds the last normal grid setpoint during the timeout; after expiry it clears the Victron grid-setpoint override and resets PI state.
- **Phase-aware household-load validation**
  - Single-phase systems require fresh L1 consumption data.
  - Three-phase systems require fresh L1, L2 and L3 consumption data.
- **PV availability status**
  - PV is now optional for ESS control. If no PV source is fresh, the controller uses 0 W and exposes `pvAvailable = false`; missing PV alone does not start the missing-data timeout.

### Changed

- **RatedPower storage and register scaling**
  - The Cache function stores VE.Bus /Ac/Out/NominalInverterPower as raw watts in solis_rated_power.
  - The ESS controller uses that value directly in watts for RatedPower-based control limits.
  - Only Modbus register 33067 is scaled by dividing RatedPower by 10; Peak Shaving and MultiGridLimit do not cap this nominal-capacity register.

- **RatedPower-scaled ramp and zero-setpoint deadband**
  - Tuned `MAX_STEP` to a reference of 200 W/s at 13,500 W RatedPower, with a 100 W minimum. At 48,000 W RatedPower this is approximately 711 W/s.
  - Scaled `ZERO_DEADBAND` using the same 200/13,500 reference (±200 W at 13,500 W RatedPower; approximately ±711 W at 48,000 W).
  - The ramp starts from current net household demand (`home load − PV`) instead of starting from zero when no previous ramp value exists.
- **PI integral gain and response to Victron latency**
  - Reduced `KI` from `0.030` to `0.010`, retaining `KP = 0.50`.
  - Slows integral compensation because Victron may still be responding to the previous setpoint when Tibber issues its next request after approximately 10 seconds; this reduces the risk of accumulated correction and setpoint oscillation.
- **Controller measurement and setpoint handling**
  - Kept the proportional zero-setpoint deadband (13,500 W RatedPower = 200 W).
  - Removed the V3.4 directional ASK-based grid-setpoint boundary from the V3.5 control function.

- **Fixed Grid Setpoint virtual sensor source**
  - The sensor now reads `solis_control_view.gridSetpoint` instead of the obsolete `solis_pi.out` property.
  - It uses the calculated setpoint rather than `outputSetpoint`, avoiding the temporary `-1 W` heartbeat pulse.
  - When control is inactive, the source value is `null`; the sensor helper displays missing values as `0 W`.

## [V3.4] - 2026-12-21

### Added

- **Manual release of persistent Victron ESS overrides**
  - Added a one-shot Inject node that sends a JSON `null` to the Hub4 override paths for the grid setpoint, maximum charge power and maximum discharge power.
  - This explicitly releases overrides that may remain active after their former control nodes or logic have been removed.

### Changed

- **Victron grid-setpoint output**
  - Set the `Grid-setpoint override` output node to `onlyChanges = false`, allowing repeated identical setpoint messages to reach the output node.
- **ASK-based grid-setpoint boundary**
  - Added a directional boundary based on the Tibber request and net household demand:
    `ASK grid boundary = Tibber request + home load − PV power`.
  - For a positive request, the grid setpoint is not allowed below this boundary.
  - For a negative request, the grid setpoint is not allowed above this boundary.
  - A zero request does not apply this additional boundary.
- **Proportional zero-setpoint neutralisation**
  - Replaced the fixed `±200 W` neutralisation band with a deadband that scales proportionally to RatedPower.
  - The reference remains `13,500 W RatedPower = ±200 W`; installations with a different nominal inverter power receive a proportionally scaled deadband.
  - If RatedPower is unavailable, the controller falls back to the original `±200 W` band.
- **Ramp handling through the zero zone**
  - Separated the internal ramp value (`rampOut`) from the grid setpoint actually offered to Victron (`out`).
  - The internal ramp continues to progress even when the offered setpoint is neutralised to `0 W`, preventing the ramp from becoming stuck inside the zero zone.
  - Exposed the internal ramp setpoint in the controller dashboard status for monitoring.

## [V3.3] - 2026-12-20

### Added

- **DESS state feedback**
  - Added a Victron DESS active-state input from `com.victronenergy.system`, path `/DynamicEss/Active`.
  - The controller now uses the actual DESS readback when ESS Control and Tibber Remote Dispatch are both active.
  - For the active combination, it requests DESS state `0`; if the readback remains `1`, it retries every 5 seconds. If the readback is missing or invalid, it waits.
  - When either ESS Control or Tibber is inactive, it requests DESS state `1` once on entering that target state, without readback checks or retries.

### Changed

- **DESS operating-state handling**
  - Defined the desired DESS state from both the local ESS Control switch and the external Tibber Remote Dispatch state. The actual DESS readback is used only for the fully active combination.
- **Controller monitoring**
  - Extended the internal control status and dashboard information to expose the current DESS/control state and commissioning information.

## [V3.2] - 2026-12-20

### Added

- **MultiPlus GridLimit fallback**
  - Added the VE.Bus `/Ac/In/1/CurrentLimit` value as a fallback for Peak Shaving import and export limits when the corresponding Victron Peak Shaving limit is `-1`.
  - Import and export are evaluated independently. A positive Peak Shaving limit remains authoritative in its direction.
  - If both the corresponding Peak Shaving limit and MultiGridLimit are `-1`, the software setpoint limit remains the fallback.

### Changed

- **PI controller tuning**
  - Increased the proportional gain KP to `0.50`; the integral gain remains `0.015`.
  - Retained automatic phase detection and RatedPower-based scaling.

## [V3.1] - 2026-12-19

### Added

- **Automatic phase and RatedPower detection**
  - Detects single-phase or three-phase operation from Victron VE.Bus data and maps it to Solis model code `2030` or `2050`.
  - Reads nominal inverter power from VE.Bus and uses it as RatedPower.
  - Scales PI-related software limits and the battery request limit against RatedPower, using 60 kW as the reference power.
- **Victron Peak Shaving limits**
  - Reads the Victron AC input and export current limits and converts them to estimated power limits using nominal 230 V and the detected phase count.
- **Periodic setpoint refresh and heartbeat**
  - Offers the calculated grid setpoint every 2 seconds, including when unchanged.
  - After 30 seconds without a setpoint change, sends a temporary 1 W setpoint variation and restores the original value as a heartbeat. A genuine setpoint change cancels the heartbeat.

### Changed

- **Temporary ESS grid-setpoint override**
  - Replaced the previous permanent ESS Grid Setpoint write path with the temporary Hub4 override at `/Overrides/Setpoint`.
- **PI control and power conversion**
  - Uses the Tibber DC battery-power target and measured BMS battery power converted to AC with the configured 90% efficiency assumption.
  - Uses proportional and integral correction, anti-windup, a 25 W deadband and integrator reset when the Tibber target changes.
- **Measurement handling and setpoint limits**
  - Added RatedPower-scaled software limits, ramp limiting and Victron Peak Shaving-based import/export clamping.
  - Prevents a new setpoint calculation when required PV or home-load measurements are missing or stale; holds the previous setpoint when BMS feedback is unavailable.

## [V3.0] - 2026-12-18

### Added

- **Refactored proxy architecture**
  - Reorganised the flow into separate cache, register-map, Modbus-server and dashboard-data functions.
  - Rebuilt the Solis register map periodically from cached Victron measurements.
- **Expanded Modbus interface and diagnostics**
  - Consolidated support for the implemented Modbus function codes, virtual register handling and request logging.
  - Added/expanded dashboard visibility for Modbus activity and Tibber control status.
- **Tibber status integration**
  - Published Remote Dispatch enable, control-mode and active-state information through Node-RED context for use by the control and dashboard functions.
  - Improved the virtual power-request indicator and its status reporting.
- **Device-derived serial number**
  - Added a serial value derived from the Cerbo GX `eth0` MAC address, with a fallback value when the MAC address is unavailable.

## [V2.3] - 2026-12-18

### Added

- **Virtual Modbus Battery Power Ask indicator**
  - Added a Victron GenericInput indicator for the signed Tibber power request and its control status.
- **ESS override output**
  - Added the custom Victron Hub4 grid-setpoint override path `/Overrides/Setpoint`, separating the temporary control setpoint from the permanent ESS Grid Setpoint setting.
- **Expanded monitoring**
  - Added further Tibber status and dashboard information and refined Remote Dispatch register handling.

## [V2.2] - 2026-12-18

### Added

- **VRM-based control settings**
  - Added the central ESS Control virtual switch and configurable VRM controls for the manual grid setpoint, charge/discharge power limits and phase selection.
  - Added persistence for control settings so they can be restored after a Node-RED restart.
- **Tibber status and power-request display**
  - Added a dedicated Tibber status/control indicator and expanded dashboard information.

### Changed

- **PV-surplus charging control**
  - Extended the DisableCharge handling so positive Tibber charging requests can be constrained to available PV surplus.

## [V2.0] - 2026-12-16

### Added

- **Virtual Modbus writes and Remote Dispatch emulation**
  - Added virtual register and coil storage and emulated the Solis Remote Dispatch register area `44100–44199`.
  - Added logging and protection for writes to live telemetry and identity registers.
- **First active Victron ESS control layer**
  - Added Node-RED control functions for manual and Tibber-driven ESS operation.
  - Added the first PI-based battery-power control using Tibber Remote Dispatch requests.
  - Added DESS/ESS control and PV-surplus charging control through the `DisableCharge` setting.

## [V1.0] - 2026-12-13

### Added

- **Initial read-only Solis Modbus proxy**
  - Emulated a Solis S6-EH1P / S6-EH3P interface using live Victron GX measurements.
  - Added Modbus TCP service on port `1502`, with FC3 and FC4 register reads and additional identification/diagnostic support.
  - Added a dashboard for PV, grid, battery and household measurements, including battery SOC/SOH and stale-data indication.
  - Added Modbus request logging; write attempts were rejected because the initial proxy was read-only.

[Unreleased]: https://github.com/pieterjanvz/victron-solis-modbus/compare/V3.5...HEAD
[V3.5]: https://github.com/pieterjanvz/victron-solis-modbus/compare/V3.4...V3.5
[V3.4]: https://github.com/pieterjanvz/victron-solis-modbus/compare/V3.3...V3.4
[V3.3]: https://github.com/pieterjanvz/victron-solis-modbus/compare/V3.2...V3.3
[V3.2]: https://github.com/pieterjanvz/victron-solis-modbus/compare/V3.1...V3.2
[V3.1]: https://github.com/pieterjanvz/victron-solis-modbus/compare/V3.0...V3.1
[V3.0]: https://github.com/pieterjanvz/victron-solis-modbus/compare/V2.3...V3.0
[V2.3]: https://github.com/pieterjanvz/victron-solis-modbus/compare/V2.2...V2.3
[V2.2]: https://github.com/pieterjanvz/victron-solis-modbus/compare/V2.0...V2.2
[V2.0]: https://github.com/pieterjanvz/victron-solis-modbus/compare/V1.0...V2.0
[V1.0]: https://github.com/pieterjanvz/victron-solis-modbus/tree/V1.0
