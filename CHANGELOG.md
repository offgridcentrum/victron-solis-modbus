# Changelog

## V3.3 — 20 December 2026

### ESS grid-setpoint output and refresh behaviour

- The PI controller continues to run on every Function node invocation (normally once per second).
- The calculated ESS grid setpoint is offered to the Victron output every 2 seconds, even when the calculated value has not changed.
- This periodic output prevents the control path from depending exclusively on setpoint changes. It also provides a regular refresh while the system is holding a constant charge or discharge target.
- If the grid setpoint has remained unchanged for 30 seconds, the controller generates a heartbeat:
  1. It sends the current setpoint minus 1 W.
  2. It sends that same temporary value again 2 seconds later.
  3. It restores the original setpoint 4 seconds after the heartbeat starts.
- A genuine setpoint change cancels an active heartbeat sequence.
- The heartbeat is intended to make an unchanged setpoint visible to the downstream Victron output path. It is not confirmation that the ESS accepted or applied the value.
- The downstream output node may still suppress identical writes when its `onlyChanges` option is enabled. The Function node status therefore represents the most recently offered value, not verified D-Bus or ESS state.

### MultiPlus GridLimit fallback for Peak Shaving

- Import and export limits are evaluated independently.
- A positive Victron Peak Shaving input-current limit remains the active import limit.
- A positive Victron Peak Shaving export-current limit remains the active export limit.
- When the corresponding Peak Shaving value is `-1`, the controller uses the MultiPlus VE.Bus GridLimit as a fallback, provided that value is positive.
- The MultiGridLimit fallback for one direction does not override a positive Peak Shaving limit in the other direction.
- If both the corresponding Peak Shaving limit and MultiGridLimit are `-1`, the software `MAX_SETPOINT` limit remains the fallback.
- Current limits in amperes are converted to estimated power limits using nominal AC voltage and the detected phase count: `current × 230 V × phases`.
- The resulting import and export limits are applied to the requested grid setpoint after the normal ramp limiting.

### Automatic phase and RatedPower handling

- The phase count is detected from the Victron VE.Bus data. The virtual Solis phase type is set to `2030` for single-phase operation and `2050` for three-phase operation.
- If phase information is missing or invalid, the controller defaults to three phases.
- RatedPower is obtained automatically from the Victron VE.Bus nominal inverter power.
- The value supplied in 10 VA units is converted to watts for the control calculations.
- PI-related software limits and the battery request limit scale with RatedPower, using 60 kW as the reference power. Existing fallback limits are used when RatedPower is unavailable.
- The software limits constrain the requested setpoint; they do not replace Victron, inverter, BMS or electrical protections.

### Tibber battery control and setpoint calculation

- The Tibber Remote Dispatch request remains the source of the battery power target. The signed value in registers 44106–44107 is expressed in 10 W units.
- The PI controller uses the DC battery target and measured BMS battery power converted to the AC side using the configured 90% efficiency assumption.
- The PI calculation uses the target-versus-measured battery power error, proportional and integral correction, anti-windup and a 25 W deadband.
- The grid setpoint is calculated from home load, PV power and corrected AC battery power:

  `Grid setpoint = home load − PV power + corrected AC battery power`

- Positive setpoints request grid import; negative setpoints request export.
- When the Remote Dispatch `DisableCharge` setting is active, positive battery charging requests are limited to available PV surplus. This charging restriction does not block discharge requests.
- Missing or stale required measurements prevent a new setpoint calculation. If BMS battery feedback is unavailable, the controller holds the previous setpoint and skips the PI update.
- The controller retains its ramp limiting and effective import/export power limits before offering the setpoint to Victron.

### Control disable behaviour and outputs

- When central ESS control is disabled or Tibber Remote Dispatch is inactive, the PI state is reset and the temporary ESS grid-setpoint override is cleared with a `null` payload when a clear is required.
- The Function node retains three outputs:
  1. DESS control command.
  2. Victron ESS grid-setpoint override.
  3. GenericInput indicator.
- The dashboard status reports the calculated control values and the most recently offered grid setpoint. It should not be interpreted as confirmation of the actual ESS operating point.

### DESS mode control

- The desired DESS payload is `1` whenever central ESS control is Off or Tibber Remote Dispatch is inactive.
- Payload `1` is sent once when entering that desired state. The actual DESS readback is not checked and no retries are made for this target.
- Payload `0` is required only when central ESS control and Tibber Remote Dispatch are both active.
- For target `0`, the controller checks the cached DESS state. A valid readback of `0` requires no command; a valid readback of `1` causes an immediate command and retries every 5 seconds until the readback becomes `0`.
- If no valid DESS readback is available in the target-`0` state, the controller waits rather than issuing a command.
- DESS state is read from `com.victronenergy.system`, path `/DynamicEss/Active`. The command is written separately to `com.victronenergy.settings`, path `/Settings/DynamicEss/Mode`.

