# Victron to Solis Modbus TCP Proxy

A Node-RED flow that exposes selected Victron GX measurements as a **read-only, virtual Solis S6-EH1P / S6-EH3P-style Modbus TCP endpoint**. It is an experimental integration, not a Solis inverter emulator certified by Solis and not a safety or battery-control system.

> **Important:** Modbus register compatibility, measurement scaling and sign conventions have not been verified against every Solis model, firmware or client. Test in a non-critical setup. Do not use the values as the sole basis for battery protection or other safety-critical control.

## Contents

- `victron-solis-modbus.json` — importable Node-RED flow.
- `register-map.md` — implemented registers, data representation and verification notes.
- `LICENSE` — MIT License.

## Features

- Reads Victron GX/Venus OS data through Victron Node-RED input nodes.
- Listens on TCP port `1502` by default.
- Supports Modbus TCP FC3 and FC4 for mapped registers; also provides limited identification/diagnostic responses.
- Rejects Modbus write requests; no writes are sent to Victron.
- Dashboard shows telemetry freshness and request/write logs.
- Expires telemetry after 30 seconds. A missing/stale measurement is currently returned as zero for its mapped Modbus registers; clients cannot distinguish that zero from a real zero using the register value alone.
- Bounds buffered TCP client state and expires idle client buffers.

## Requirements

- Victron GX device running Venus OS, with Node-RED enabled.
- The Victron Node-RED nodes and FlowFuse Dashboard nodes referenced by the flow. The exported flow records `@victronenergy/node-red-contrib-victron` 1.7.29 and `@flowfuse/node-red-dashboard` 1.30.2; confirm compatible versions in your installation.
- Network reachability from the Modbus TCP client.

## Installation

1. Back up your existing Node-RED flow.
2. Import `victron-solis-modbus.json` in the Node-RED editor.
3. Check every Victron input node's service/device ID and path against your own GX. The example uses specific PV devices and a battery service, which may not match your installation.
4. Set the virtual inverter type to `2030` (single-phase) or `2050` (three-phase) in the dashboard. The startup inject node also has a default of `2050`; edit it if needed.
5. Deploy and verify the dashboard measurements before connecting a client.
6. Connect to the Cerbo/GX address on TCP port `1502`, unless you have separately configured a port mapping.
7. Read mapped registers using FC3 or FC4 and verify values against the live Victron display and a trusted Modbus reference.

Do not assume an unavailable source is zero. The dashboard freshness indicator is diagnostic; the Modbus response itself currently returns zero for unavailable/stale telemetry.

## Network and security

The proxy uses plain Modbus TCP and has no authentication or transport encryption. Keep it on a trusted, segmented LAN and restrict access with firewall rules. Do not expose TCP `1502` or a forwarded TCP `502` endpoint directly to the internet.

Port `502` is privileged on many systems and the flow listens on `1502`. If a client requires `502`, configure a platform-appropriate forwarding/routing rule only after checking the Cerbo's existing firewall, native Modbus service, interface and Venus OS version. The exact persistent-routing setup is environment-specific; back up configuration and test after reboot. Do not disable the built-in Victron Modbus service unless your chosen design requires it.

## Battery-power correction

The flow reads `/Settings/DynamicEss/SystemEfficiency` and the BMS battery power. The correction currently assumes that this setting represents **round-trip efficiency** and applies the square root as a per-direction efficiency: for round-trip efficiency `E`, `eta = sqrt(E / 100)`. Positive power is charging and is divided by `eta`; negative power is discharging and multiplied by `eta`.

If no efficiency value has arrived, the function uses 100% (pass-through). It only emits corrected battery power while the most recent BMS power is no older than 30 seconds. This is an explicit modeling assumption; confirm the meaning of the Venus OS setting and the expected Tibber/Solis value before relying on this correction.

## Configuration and persistence

- Inverter type: `2030` or `2050`; chosen type and several settings are held in Node-RED flow context or set by inject nodes. Review startup inject values after importing or restarting.
- The sample flow has hard-coded Victron device service IDs. Adapt input nodes to the devices on your installation.
- SOC limits and SOH are proxy values/defaults, not necessarily live BMS measurements. The sample injects SOC max and SOH values; verify them before use.
- Context persistence depends on the Node-RED context-storage configuration. Do not assume all dashboard selections survive a restart.

## Testing checklist

- Confirm the grid sign at known import and export conditions.
- Confirm charge/discharge sign with known battery flows.
- Verify register addressing convention, scale, word order and data type using the exact Solis model/client documentation.
- Test missing/stale source behavior and reconnection after a client disconnect.
- Verify reads with FC3 and FC4; verify writes receive an exception and do not change Victron settings.
- Test any port mapping and startup persistence on the actual Venus OS version.

## Limitations

- Selected registers only; not a complete Solis protocol implementation.
- Some identification and firmware fields are simulated and are not physical inverter information.
- The register code returns zero for unmapped addresses as well as stale measurements.
- Grid sign can depend on meter setup and source convention; check it on the target system.
- Battery and home-load register data types/semantics must be checked against the intended Solis model. See `register-map.md` for implementation details and open verification items.
- Hardware behavior has not been validated by this repository's static review.

## License

MIT. See `LICENSE`.
