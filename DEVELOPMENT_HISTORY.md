# Development History: Victron → Solis Modbus Proxy

*The story of how a simple Modbus interface evolved into an integrated Tibber-controlled Victron energy-management system.*

## From a data bridge to an energy controller

This project started with a relatively straightforward goal: make the live measurements from a Victron GX system available to equipment that expects to communicate with a Solis hybrid inverter. What began as a virtual inverter interface gradually grew into something much more ambitious. The flow first learned to accept remote control requests, then translated those requests into Victron ESS commands, and eventually gained the feedback, limits and safeguards needed to operate as an integrated control system.

The different releases reflect that evolution. Each major step addressed a practical limitation of the previous version and provided the foundation for the next one.

## V1.0 — Giving Victron a Solis interface

The first version was all about compatibility and visibility. A Node-RED flow collected measurements from the Victron GX system and presented them through a virtual Solis S6-EH1P / S6-EH3P Modbus TCP interface. To the connected equipment, the GX system could now look like a Solis inverter.

The proxy translated the Victron measurements into the corresponding Solis register values. It exposed the main energy flows — PV production, grid power, battery power and household consumption — together with battery information such as state of charge and state of health. A dashboard made those values visible, while request logging and stale-data monitoring helped make the interface easier to diagnose.

At this point the proxy was deliberately read-only. It could answer Modbus requests, but it did not yet emulate the Solis Remote Dispatch control area or act on commands from the other side. The first milestone was therefore a reliable data bridge: Victron measurements presented in a format that Solis-oriented software could understand.

## V2.0 — The proxy learns to listen

The next step changed the role of the project. Instead of only presenting measurements, the virtual inverter also needed to accept control requests. V2.0 introduced virtual storage for Modbus registers and coils and added emulation of the Solis Remote Dispatch register area, including the registers used by Tibber.

That distinction was important. Writes from the connected system were stored in the proxy's virtual register space; they were not forwarded directly to Victron. This allowed the flow to interpret the requested operating mode and battery power separately from the live telemetry.

Alongside the Modbus proxy, a dedicated Node-RED control layer began translating those requests into Victron ESS actions. The first PI-based battery-power controller was introduced, together with the initial handling of ESS and DESS operation and the Remote Dispatch `DisableCharge` setting. The flow was no longer just pretending to be an inverter: it had become an intermediary between an external energy-management instruction and the actual Victron system.

This was the first working version of the central idea behind the project: Tibber could communicate with a virtual Solis inverter, while Node-RED translated the resulting request into control of the Victron ESS.

## V2.2 — Making control configurable

Once the first control loop was in place, the next challenge was making it practical to operate and configure. V2.2 expanded the flow with central ESS Control and additional settings exposed through VRM. Manual setpoints, charge and discharge limits and phase selection became configurable rather than being fixed inside the control logic.

Settings were also made persistent so that the controller could recover its configuration after a Node-RED restart. The handling of PV-surplus charging was extended as well: the Remote Dispatch charge setting could influence how much of a positive battery-power request was actually allowed when charging from the grid was restricted.

This release marked an important transition. The flow was becoming a configurable energy-control application, rather than a collection of Modbus functions and a single experimental controller.

## V2.3 — Making the control visible

As the control layer grew, it became increasingly important to understand what it was doing. V2.3 continued the development of Tibber Battery Control and expanded the status information available through the dashboard.

One visible addition was the virtual Modbus Battery Power Ask indicator. It exposed the signed battery-power request in the Victron environment, making it easier to see what Tibber was asking the system to do. The flow also developed the Hub4 grid-setpoint override path, `/Overrides/Setpoint`. This provided a way to control the temporary ESS setpoint without continually changing the permanent ESS Grid Setpoint setting.

The Modbus interface, Tibber status information and Victron control were becoming more closely connected. The groundwork was now in place for a more autonomous controller — one that could determine its own operating limits from the connected Victron installation.

## V3.0 — Rebuilding the foundation

By the time the project reached V3.0, the original flow had grown considerably. The proxy, register mapping, control logic and dashboard all depended on information moving between different parts of Node-RED. The next step was therefore not simply to add another feature, but to give the growing system a clearer structure.

V3.0 reorganised the flow around separate functions for collecting and caching data, building the Solis register map, serving Modbus requests and preparing dashboard information. Rather than rebuilding everything independently for every request, the register map could be refreshed from the cached Victron measurements. Modbus diagnostics and logging were expanded, and Tibber Remote Dispatch status was made available to the other parts of the flow through Node-RED context.

The result was a more structured foundation. The virtual inverter and the ESS controller could share information without becoming one large, tightly coupled function. That separation made it easier to extend the control system in the releases that followed.

## V3.1 — From fixed settings to installation-aware control

The next major development was making the controller adapt to the Victron installation it was connected to. Earlier versions relied more heavily on manually configured assumptions. V3.1 introduced automatic detection of the number of phases and the inverter's nominal AC power, which became the basis for the RatedPower value used throughout the controller.

That information allowed power limits and controller scaling to follow the size of the installation. The controller also began using Victron Peak Shaving limits to constrain the grid setpoint. Import and export limits could be translated from the configured current limits into power limits using the detected phase count.

The control loop itself was substantially developed. Tibber's battery-power request is expressed on the DC side, while the Victron grid setpoint acts on the AC side. The controller therefore compares equivalent power values by applying the configured conversion efficiency. PI correction, a deadband, anti-windup and integrator handling help the measured battery power follow the requested target without uncontrolled correction.

Another important architectural change was the move to the temporary Hub4 override at `/Overrides/Setpoint`. The controller no longer needed to change the permanent ESS Grid Setpoint setting to influence the system. The setpoint was refreshed periodically, and a heartbeat mechanism was added to keep the override alive even when its value did not change. Missing or stale measurements were also handled more carefully: the controller avoids calculating a new setpoint when essential PV or household measurements are unavailable, and it can hold the previous setpoint when BMS feedback is missing.

V3.1 was therefore a major step towards autonomous operation. The controller no longer depended only on fixed values; it could scale itself to the installation and respect limits reported by the Victron system.

## V3.2 — Using the MultiPlus limits as a fallback

The next refinement concerned the relationship between Peak Shaving and the MultiPlus current limits. A Peak Shaving value of `-1` means that no explicit limit is configured in that direction. V3.2 added the VE.Bus `/Ac/In/1/CurrentLimit` value as a fallback in that situation.

Import and export are considered independently. A configured Peak Shaving limit remains authoritative; the MultiPlus GridLimit is used only when the corresponding Peak Shaving value is `-1`. If neither provides a usable limit, the controller's software-defined limit remains the final fallback.

The proportional gain of the PI controller was also adjusted. These changes were not a redesign of the architecture, but a practical improvement to how the controller responds to the actual limits and characteristics of a MultiPlus installation.

## V3.3 — Making DESS control respond to feedback

As the controller became more autonomous, simply sending a DESS command was no longer enough. The flow needed to distinguish between the state it wanted and the state Victron actually reported.

V3.3 introduced feedback from the Victron DESS active-state path, `/DynamicEss/Active`. The desired DESS state is determined by the combination of the local ESS Control switch and Tibber Remote Dispatch. When both are active, the controller requests DESS state `0` and checks the actual readback. If Victron still reports state `1`, the controller retries the command every five seconds. If the readback is missing or invalid, it waits rather than assuming that the requested state has been reached.

When either ESS Control or Tibber is inactive, the desired state is `1`. In that case the command is sent once when entering that target state; the controller does not continuously poll and resend it.

This made the DESS logic more deliberate. Instead of treating a command as proof that the system had changed state, the flow used actual feedback where it mattered for active operation.

## V3.4 — Protecting the override and refining the grid boundary

By V3.4, the main control architecture was in place. The focus shifted to reliability at the Victron interface and to making the grid-setpoint behaviour more consistent with the Tibber request.

One practical issue was that a Victron override can remain active after the Node-RED node or logic that originally wrote it has been removed. Deleting a flow node does not itself guarantee that the value previously written to Victron is cleared. V3.4 therefore added a dedicated reset Inject node. It sends JSON `null` to the Hub4 override paths for the grid setpoint, maximum charge power and maximum discharge power, providing an explicit way to release persistent overrides when needed.

The grid-setpoint output node was also changed to `onlyChanges = false`. This allows repeated identical setpoint messages to reach the Victron output node instead of being suppressed merely because the numerical value has not changed.

Finally, V3.4 added a directional grid-setpoint boundary derived from the signed Tibber request and the net household demand:

`ASK grid boundary = Tibber request + home load − PV power`

For a positive request, the calculated grid setpoint is not allowed below that boundary. For a negative request, it is not allowed above it. A zero request does not apply this additional boundary. This gives the controller a request-dependent operating range while retaining the existing PI regulation and other protective limits.

A further refinement addressed the way the controller handles very small grid setpoints. Small residual values around zero can cause unnecessary grid import or export, so the controller neutralises a small range around zero and sends an exact `0 W` to Victron. Rather than keeping that range fixed for every installation, V3.4 makes the **zero-setpoint deadband proportional to RatedPower**. Its reference is `13,500 W RatedPower = ±200 W`; larger or smaller installations receive a proportionally larger or smaller deadband. If RatedPower is unavailable, the controller falls back to the original `±200 W` range. This keeps the neutral zone consistent relative to inverter size.

Making the deadband proportional exposed a related ramp-control issue. If the controller used the neutralised output as the starting point for the next ramp step, every value inside the zero zone became `0 W`. The ramp could then repeatedly restart from zero instead of progressing through that range. V3.4 therefore separates the **internal ramp value (`rampOut`)** from the **setpoint actually offered to Victron (`out`)**. The internal ramp keeps advancing using its own stored value, while only the offered setpoint is neutralised. This allows the controller to pass smoothly through the zero zone without getting stuck, while still sending zero to Victron when the requested output is sufficiently close to zero. The internal ramp setpoint is also exposed in the controller dashboard status, making the ramp's progress visible during monitoring and troubleshooting.

V3.4 is not a completely new controller. It is the result of the successive steps that came before it: a virtual Solis interface, a Tibber Remote Dispatch emulator, a Victron control layer, installation-aware PI regulation, grid-limit handling and feedback-based DESS management. The latest changes strengthen the way that control is delivered and bounded.

## V3.5 — Making measurement handling resilient and the ramp responsive

V3.5 focuses on making the ESS controller more tolerant of real-world measurement availability while improving how quickly it can reach a requested operating point. It also brings the VRM monitoring sensors into the main flow so the release is easier to install and maintain.

A key change is that **PV data is now optional for the ESS controller**. The controller combines whichever PV sources have fresh data. If none are available, it uses `0 W` and records `pvAvailable = false`. Missing PV no longer blocks regulation or starts the missing-data timeout. This distinction matters because a system without a currently reporting PV source must still be able to regulate its battery and grid power.

Household-load validation is now based on the detected phase count. A single-phase installation needs only fresh L1 consumption data; a three-phase installation needs fresh L1, L2 and L3 data. This avoids making a single-phase system wait for measurements on phases it does not use, while ensuring that a three-phase calculation is not based on an incomplete load sum.

Battery feedback and household load remain required for a valid PI calculation. When either is missing or stale, the controller holds the last normal grid setpoint and starts a 60-second timeout. If the required data does not return within that period, the controller clears the Victron grid-setpoint override and resets its PI state. When valid data returns, the missing-data timer is reset. PV availability is deliberately excluded from this timeout.

The controller ramp was initially made substantially faster, but live behaviour showed that the Victron system could not always follow the changing grid setpoint before Tibber issued its next request (typically after 10 seconds). A ramp that was too aggressive, combined with PI integral action, could therefore continue pushing the setpoint while the previous change was still taking effect. The ramp was consequently slowed and is now scaled proportionally to RatedPower using a reference of **13,500 W = 200 W per second**, with a minimum step of 100 W. At 48,000 W RatedPower this is approximately 711 W per second. When no prior ramp value is available, it starts from the current net household demand (`home load − PV`) rather than from zero.

The zero-setpoint deadband uses the same proportional reference: **13,500 W RatedPower = ±200 W**, or approximately ±711 W at 48,000 W. This keeps the neutral zone proportional to installation size without using the earlier, wider 600/13,500 scaling.

The PI integral gain was first increased from `0.015` to `0.030`, but was subsequently reduced to `0.010`. The reason is the response delay of the Victron ESS: if the measured battery power has not yet caught up with a newly issued setpoint, a strong integrator can continue accumulating correction. When Tibber sends another target after about 10 seconds, this can contribute to overshoot and repeated up/down corrections (wip-wap behaviour). Reducing `KI` slows that integral compensation while retaining `KP = 0.50` for the immediate proportional response. The controller continues to compare the Tibber DC request and measured DC battery power after converting them to AC using the configured efficiency estimate. Peak Shaving and the MultiPlus GridLimit fallback continue to bound the grid setpoint. The V3.4 directional ASK-based grid-setpoint boundary is no longer used in V3.5.

V3.5 also changes the supplied grid-power input from `com.victronenergy.grid/0` to `com.victronenergy.grid/30` (EM540 Grid). This matches the meter service selected in the V3.5 export; installations with a different service instance must adjust that input node.

Finally, the four Generic Temperature Sensor devices for Grid Setpoint Override, Grid Power, Tibber Ask and Battery Power are now included in the main flow. This removes the need to import the separate `VirtualTempSensors.json` helper flow used with V3.4. The FlowFuse Dashboard dependency is updated to version `1.32.0`.

The first V3.5 export exposed a mismatch in the Grid Setpoint monitoring sensor: it still read `solis_pi.out`, although the controller stores its ramp state as `solis_pi.rampOut` and publishes the calculated setpoint through `solis_control_view.gridSetpoint`. The sensor was corrected to read that controller-status field. It intentionally uses `gridSetpoint`, not `outputSetpoint`, because the latter can temporarily reflect the `-1 W` heartbeat pulse sent to maintain the Victron override. When control is inactive, the status field is `null`; the Generic Temperature Sensor helper maps missing values to `0 W`.

## The evolution in perspective

Looking back, the development follows a clear progression.

The first phase was about **compatibility**: making Victron look like a Solis inverter to an external Modbus client. The second phase introduced **control**: accepting Tibber Remote Dispatch requests and translating them into Victron ESS commands. The third phase concentrated on **automation and reliability**: adapting to the connected installation, respecting its limits, checking actual system feedback and handling persistent overrides safely.

The most significant change is not any single register or controller parameter. It is the transformation of the flow's role. What started as a protocol bridge now connects an external energy-management system to the Victron ESS, while keeping the virtual Solis interface, the control logic and the operational monitoring in one Node-RED project.

## Release references

The following release branches preserve the project documentation as it evolved:

- [V1.0](https://github.com/pieterjanvz/victron-solis-modbus/tree/V1.0)
- [V2.0](https://github.com/pieterjanvz/victron-solis-modbus/tree/V2.0)
- [V2.2](https://github.com/pieterjanvz/victron-solis-modbus/tree/V2.2)
- [V2.3](https://github.com/pieterjanvz/victron-solis-modbus/tree/V2.3)
- [V3.0](https://github.com/pieterjanvz/victron-solis-modbus/tree/V3.0)
- [V3.1](https://github.com/pieterjanvz/victron-solis-modbus/tree/V3.1)
- [V3.2](https://github.com/pieterjanvz/victron-solis-modbus/tree/V3.2)
- [V3.3](https://github.com/pieterjanvz/victron-solis-modbus/tree/V3.3)
- [V3.4](https://github.com/pieterjanvz/victron-solis-modbus/tree/V3.4)
- [V3.5](https://github.com/pieterjanvz/victron-solis-modbus/tree/V3.5)

*The documented release sequence has no V2.1 branch.*
