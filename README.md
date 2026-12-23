# Victron Solis Modbus · Multi RS and MultiPlus

**Multi RS warning** Use the current revision. Earlier revisions added household load to the RS setpoint. Leave control disabled until commissioned. Bidirectional power control has not been validated. Some installations need separate ESS direction control. These flows do not clear directional inhibits. A selected controller or setpoint does not establish physical power flow.

Experimental Node-RED flows for Venus OS Large. A GX device exposes selected Solis registers on TCP 1502. Choose the controller on the dashboard or through three linked Victron virtual switches. Monitoring is the default.

**Hardware validation is pending.** The automated tests simulate both profiles. They do not prove compatibility with a particular Bridge, inverter firmware, BMS, grid connection or installation. This independent project is unaffiliated with Victron, Solis and Tibber.

## Choose one profile

| Import | Inverter measurements | Control output |
| --- | --- | --- |
| [solis-RS.json](solis-RS.json) | Multi RS Solar, AC system 0, L1 nominal power | acsystem/0 · /Ess/AcPowerSetpoint |
| [solis-MultiPlus.json](solis-MultiPlus.json) | MultiPlus or MultiPlus-II on VE.Bus 276 | hub4/0 · /Overrides/Setpoint |

Both files bind the same TCP port. Import only one. The RS profile targets a single-phase inverter. The number of metered house phases can differ. The MultiPlus profile reads the inverter phase count. Both profiles sum available household phases. Neither profile changes BMS flags, ESS operating mode or feed-in protection.

## Commission in monitoring mode

1. Export your current flows and record the current ESS settings. Disable any other Solis listener on TCP 1502. Install the Victron palette and FlowFuse Dashboard 2. Import one JSON in Node-RED. If you have an existing dashboard, select its base in the imported page and remove the unused base.
2. Select the correct devices in the Victron inputs and outputs. The example uses grid/0, battery/512, system and settings. Select the physical grid meter, the active BMS and the correct inverter. Check each path in the editor. Verify that grid import and battery charging read positive. Check SOC, minimum SOC, voltage, BMS charge and discharge current limits, nominal power and AC source. The supplied PV inputs cover DC PV. Use additional tagged inputs pvAC1, pvAC2, energyAC1 and energyAC2 for AC PV. Avoid double counting.
3. Leave BRIDGE_IP blank and power limits at zero. Deploy changed nodes. Open /solis/tibber on the Node-RED host. Compare FC3 and FC4 reads with the GX, especially 35000, 33139, 33141, 33149–50 and 33263–64. Missing data can appear as zero in Modbus. The controller checks input timestamps separately.
4. Keep Modbus on a trusted LAN. Reserve the Bridge IP. If the Bridge requires TCP 502, arrange a source-specific redirect for that Bridge only. Keep other clients on native Victron Modbus. Never expose the editor, dashboard or Modbus to the internet. Restrict dashboard access to trusted operators. IP filtering alone does not authenticate a device.
5. In the flow tab environment settings enter BRIDGE_IP as the exact IPv4 address seen by Node-RED. Set a unique synthetic SOLIS_SERIAL if needed. Leave MAX_BATTERY_W at zero while verifying virtual dispatch. The server acknowledges supported virtual writes from the selected client, even while physical control is disabled. Readback of virtual registers is not evidence that an inverter acted.

## Mode selection

The dashboard and GX Remote Console use the same selection. In the console open the switches in **Accuregeling** and switch on the desired mode. Exactly one selection is indicated. Turning the selected switch off without picking another mode does not change policy. The indicators refresh every ten seconds. Allow fifteen seconds after startup for the virtual devices to initialise.

| Selection | Behaviour |
| --- | --- |
| Alleen Dynamic ESS | Ignore dispatch requests. Selecting this mode during a handover releases Tibber and requests Dynamic ESS Auto. |
| Hybride | Dynamic ESS handles zero power and expired requests. A valid nonzero dispatch can take over after release. After a normal return, a new complete dispatch can trigger the next handover. |
| Alleen Tibber | Exclusive Tibber. A valid zero is an idle target. This mode can disable Dynamic ESS even without a dispatch. When a request expires the flow releases the setpoint, keeps Dynamic ESS off and waits for a new valid dispatch. Select Alleen Dynamic ESS to return to Auto. |

Selection and actual ownership are separate. Check the dashboard for the active controller. After restart the selection defaults to Alleen Dynamic ESS without writing settings on boot. Select Hybride or Alleen Tibber again if required. If Dynamic ESS is re-enabled externally while Tibber controls power, the flow yields and selects Alleen Dynamic ESS.

The optional LOW_POWER_TRIAL setting of 1 restricts transfer to idle battery power below 75 W, grid import between 200 and 1850 W, and zero PV on pvDC1. Control stops above 300 W measured battery power, above 2000 W grid import or when pvDC1 is no longer zero. Configure the power limits separately. No mode clears the inverter's charge or discharge inhibits.

## Optional control

Verify the site's electrical limits and the device-specific setpoint and release behaviour before enabling. Confirm that the inverter accepts the selected output and releases it on loss of communication. Do not enable if there is another setpoint writer or no independent timeout. Keep the hardware protections active.

Set MAX_BATTERY_W and MAX_IMPORT_W to positive watt limits and MAX_EXPORT_W to a nonnegative export allowance. Zero export requests no export. These are aggregate software targets. They cannot guarantee per-phase limits or prevent brief overshoot. The battery limit must be at most the reported nominal power. Leave PROFILE unchanged.

- A valid request needs 44100 = 1, 44105 = 2, the signed pair 44106–7 in 10 W units, and 44108. Only charge mode 1 in bits 4–5 permits grid charging. Dispatch expires at the earlier of the virtual timer and five minutes without refreshing required fields.
- Switching on from Dynamic ESS Auto requests mode 0 once. The controller waits up to 20 seconds for fresh confirmation of both mode 0 and inactive status. Enabling Dynamic ESS externally cancels Tibber. When a request of at least 100 W continuously produces less than 25 W in the requested direction for five minutes, the controller stops the request. Only Hybride automatically restores Dynamic ESS. In Alleen Tibber, the controller waits for a new complete dispatch with no automatic return to Auto. Missing telemetry and violated bounds can stop it sooner. Other DESS modes are unsupported.
- Every two seconds the MultiPlus controller estimates the net target from measured grid power minus battery power plus requested battery power. Multi RS uses a signed AC input target capped by request magnitude and estimated grid headroom. It requires fresh ChargeControlAcquired = 0 and DESS mode 0 before sending a setpoint. On this firmware Active can become unavailable after release. It limits the change to 200 W per tick unless the clamps take priority. Conversion losses, metering lag and firmware-specific restrictions affect actual battery power.
- Off, expired commands, missing measurements or a limit violation stop control. MultiPlus releases its override with null. RS requests zero inverter AC input power when DESS is confirmed off. Zero AC input power can still involve battery current. Only the hybrid handover automatically requests Auto. A deliberate selection of Alleen Dynamic ESS also requests Auto. Check actual mode and power after a handover.
- A GX crash, power loss or redeploy can interrupt restoration. Select Alleen Dynamic ESS and verify the release before deploying or removing a flow. If interrupted, check the setpoint and manually restore the previous Dynamic ESS mode. No boot-time writes are issued.

## Build and test

Run `node build.cjs` and `node --test tests/control.test.cjs` with Node.js 22 or later. No npm dependencies are required. The tests execute the generated function nodes with simulated measurements and Modbus packets.

Derived from [pieterjanvz/victron-solis-modbus V3.5](https://github.com/pieterjanvz/victron-solis-modbus/tree/5a61264b543dbb89997549d788dd26f043e660f3) under the [MIT license](LICENSE). The original [upstream instructions](UPSTREAM.md), register map and history describe the original controller. This fork replaces its PI controller, persistence and dashboard. Follow this README for these two profiles.
