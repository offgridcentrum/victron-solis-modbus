# Development History: Victron → Solis Modbus Proxy

*From basic Modbus emulation to integrated Tibber and Victron energy control.*

## Timeline

### V1.0 — The foundation: Victron as a virtual Solis inverter

The first version was primarily designed to make Victron GX measurements available to equipment that expects a Solis inverter.

- Virtual Solis S6-EH1P and S6-EH3P emulation.
- Modbus TCP server on port 1502.
- Support for FC3 and FC4.
- Translation of Victron measurements into Solis registers.
- Conversion of power directions between Victron and Solis conventions.
- Dashboard showing PV, grid power, battery power and household consumption.
- SOC, SOH, battery voltage and capacity.
- Logging of Modbus requests and rejected write operations.
- Monitoring of stale measurement data.

**Important:** V1.0 was read-only. Modbus write requests were rejected. There was no active ESS control yet.

### V2.0 — The first active control

This version brought a fundamental change: alongside the virtual Solis interface, a separate Node-RED control layer was introduced.

- Virtual storage for Modbus registers and coils.
- Emulation of Tibber Remote Dispatch registers 44100–44199.
- Protection of live measurement registers against virtual overwrites.
- Centralised control of the Victron ESS.
- Operating modes: OFF, Manual and Tibber.
- First PI controller for battery power based on Tibber requests.
- Control of the ESS mode and AC grid setpoint.
- Control of the minimum discharge SOC.
- Separate PV-surplus control through `DisableCharge`.

Reading of the Remote Dispatch control registers was also expanded. The Update alarm subsequently disappeared on the connected Solis installation. The README correctly notes that the exact cause of this behaviour has not been proven.

### V2.2 — Settings and control through VRM

The control layer was extended with configurable and persistent parameters.

- VRM control for ESS Control.
- Manual grid setpoint.
- Configurable maximum charge and discharge power.
- Manual phase selection.
- Persistent storage of settings so they survive a restart.
- More extensive PV-surplus limiting in Tibber mode.
- Further development of the central OFF, Manual and Tibber operating modes.

At this stage, the flow had evolved beyond translating Modbus registers: it had become a configurable control system.

### V2.3 — Refinement of control and monitoring

- Further development of Tibber Battery Control.
- Virtual Modbus Battery Power Ask indicator.
- More extensive dashboard and status information.
- Further development of the Remote Dispatch registers.
- Improved monitoring of ESS operating modes.
- Expanded documentation of the control logic.

This development phase also laid the groundwork for automatic RatedPower scaling, Peak Shaving limits and periodic setpoint updates, which were developed further in V3.1.

### V3.0 — Expanded Modbus and control architecture (18 December 2026)

- Further expansion of the virtual Solis register interface.
- Modbus diagnostics and logging.
- Centralised ESS control using Tibber Remote Dispatch.
- Improved monitoring of Tibber status and control registers.
- Publication of Remote Dispatch status through Node-RED context.
- Expanded Tibber indicator showing requested power and status.
- Better integration between the Modbus interface and Victron control layer.

V3.0 provided the foundation for the further automation introduced in V3.1.

### V3.1 — Automatic control and protective limits (19 December 2026)

- Automatic detection of single-phase or three-phase operation.
- Automatic retrieval of RatedPower from Victron.
- Automatic scaling of the PI controller and software limits.
- Grid setpoint control through the temporary Victron ESS override `/Overrides/Setpoint`.
- Automatic limiting based on Victron Peak Shaving.
- PI control with DC/AC power conversion and an assumed efficiency of 90%.
- Deadband, anti-windup and integrator reset when the Tibber request changes.
- Grid setpoint offered every 2 seconds.
- Heartbeat mechanism when the setpoint remains unchanged.
- Improved handling of missing or stale measurements.

An important change was that the flow no longer needed to modify the permanent ESS Grid Setpoint setting. Control uses a temporary override instead.

### V3.2 — Smarter grid limiting (20 December 2026)

- MultiPlus VE.Bus GridLimit added as a fallback value for Peak Shaving.
- Import and export limits are determined independently.
- A positive Peak Shaving limit remains authoritative.
- MultiGridLimit is used only when the corresponding Peak Shaving limit is `-1`.
- If both values are `-1`, the software-defined limit remains in effect.
- PI proportional gain KP increased to 0.50.
- Existing automatic phase detection and RatedPower scaling retained.

This allows the controller to take the MultiPlus current limits into account when Peak Shaving is not active.

### V3.3 — DESS control based on actual status (20 December 2026)

- DESS status is read directly from Victron.
- Each of the four combinations of ESS Control and Tibber has its own desired DESS state.
- DESS target value `1` is sent once when entering that target state.
- Target value `1` is not continuously checked or retransmitted.
- DESS target value `0` is checked against the actual status feedback.
- If the reported state does not match, a command is sent immediately and retried every 5 seconds.
- If feedback is missing or invalid, the controller waits.

This makes DESS control more targeted: actual DESS status feedback is used only in the active combination where ESS Control and Tibber are both ON.

## Development at a glance

| Feature | V1.0 | V2.x | V3.0 | V3.1 | V3.2 | V3.3 |
|---|---|---|---|---|---|---|
| Solis Modbus emulation | Read-only basis | Extended | Extended | Retained | Retained | Retained |
| Tibber Remote Dispatch | — | Added | Improved | Integrated | Retained | Retained |
| Victron ESS control | — | Added | Improved | Automated | Retained | Retained |
| PI controller | — | Initial | Retained | Automatically scaled | KP adjusted | Retained |
| VRM control | — | Added | Retained | Retained | Retained | Retained |
| Phase detection | — | Manual | Manual | Automatic | Automatic | Automatic |
| RatedPower | — | Manual/configurable | — | Automatic | Automatic | Automatic |
| Peak Shaving | — | Basic | — | Automatic limits | Extended with fallback | Retained |
| MultiGridLimit fallback | — | — | — | — | Added | Retained |
| DESS status feedback | — | Basic control | — | — | — | Status-based control |

## The development in perspective

The project has effectively gone through three development phases:

1. **V1.0 — Monitoring:** Making Victron data available through a Solis-compatible Modbus interface.
2. **V2.x — Control:** Translating Tibber Remote Dispatch requests into actual Victron ESS commands.
3. **V3.x — Automation:** Allowing the controller to scale, limit, monitor and correct its behaviour automatically.

The most important development is that the virtual Solis inverter no longer simply presents measurement data. It now acts as the link between Tibber's energy decisions and the actual Victron ESS control system.

## Source documentation — README files by branch

- [V1.0 README](https://github.com/pieterjanvz/victron-solis-modbus/blob/V1.0/README.md)
- [V2.0 README](https://github.com/pieterjanvz/victron-solis-modbus/blob/V2.0/README.md)
- [V2.2 README](https://github.com/pieterjanvz/victron-solis-modbus/blob/V2.2/README.md)
- [V2.3 README](https://github.com/pieterjanvz/victron-solis-modbus/blob/V2.3/README.md)
- [V3.0 README](https://github.com/pieterjanvz/victron-solis-modbus/blob/V3.0/README.md)
- [V3.1 README](https://github.com/pieterjanvz/victron-solis-modbus/blob/V3.1/README.md)
- [V3.2 README](https://github.com/pieterjanvz/victron-solis-modbus/blob/V3.2/README.md)
- [V3.3 README](https://github.com/pieterjanvz/victron-solis-modbus/blob/V3.3/README.md)

*Note: The version list follows the available development branches. There is no V2.1 branch in the documented sequence.*
