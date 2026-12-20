# Victron to Solis Modbus TCP Proxy

A Node-RED based virtual Solis S6-EH1P / S6-EH3P Modbus TCP interface using live data from a Victron GX device running Venus OS.

This project converts live Victron system measurements into Solis-compatible Modbus registers and emulates the Solis Remote Dispatch register area in virtual storage. In addition to the Modbus proxy, the Node-RED flow includes an active ESS control layer. It interprets Tibber Remote Dispatch commands and, when the central Modbus ESS Control switch is enabled, controls the Victron ESS through DESS mode and the ESS grid-setpoint override using PI regulation. The V3.3 flow has no manual grid-setpoint control path. DESS control follows the combination of the central ESS Control switch and Tibber Remote Dispatch: the required payload is 1 whenever central control is Off or Tibber is inactive, and 0 only when both are active. Payload 1 is sent once when entering that desired state; the actual DESS readback is not checked and no retries are made for this target. For payload 0, the controller checks the actual DESS readback and retries every 5 seconds while a valid readback still reports 1. When central control is Off or Tibber is inactive, the grid-setpoint override is cleared when required. In active Tibber mode, the Remote Dispatch grid-charge setting can limit positive battery charging to available PV surplus. The dashboard exposes both the Remote Dispatch registers and the internal control status, including the calculated and most recently offered grid setpoint. Modbus writes are handled locally by the proxy; the Modbus server itself never forwards writes to Victron. This project provides a virtual Solis-compatible interface combined with active Victron battery control. It does not communicate with a physical Solis inverter.

## Features

- Emulates a Solis S6-EH1P or S6-EH3P inverter.
- Uses live measurements from a Victron GX device running Venus OS.
- Modbus TCP server listening on port `1502` by default.
- FC3 and FC4 return the same mapped telemetry registers.
- Supports virtual register and coil storage for compatible write requests; writes are not forwarded to Victron.
- Supports additional identification and diagnostic function codes.
- Provides synthetic inverter identification and firmware information.
- Automatically detects single-phase or three-phase operation from the Victron VE.Bus service.
- Dashboard with live PV, grid, battery and household measurements.
- Separate dashboard panels for Tibber Remote Dispatch and the internal Tibber ESS controller status.
- Displays Tibber request, measured battery power, PV surplus, home load, calculated/offered grid setpoint, heartbeat, effective import/export limits, RatedPower and phase count.
- Uses the MultiPlus VE.Bus GridLimit as an independent fallback for import and/or export whenever the corresponding Peak Shaving current limit is `-1`.
- Refreshes the dashboard every 10 seconds; the register map is rebuilt every 5 seconds and the ESS controller runs every second.
- Displays battery SOC, SOH, voltage and capacity when the corresponding Victron data is available.
- Displays battery SOC limits.
- Shows the register values exposed to Solis-compatible clients.
- Logs requested Modbus register ranges and read activity.
- Logs Modbus write requests, including client, function code, address, values and whether a virtual write was applied.
- Protects live telemetry and identity registers from being overwritten by Modbus writes.
- Emulates Remote Dispatch registers 44100–44199 in virtual storage only.
- Includes a Node-RED control layer that interprets Tibber Remote Dispatch settings and can write DESS control and the ESS grid-setpoint override to Victron.
- Supports limiting Tibber charging requests to available PV surplus when the Remote Dispatch `DisableCharge` request is active.
- Uses cached measurements with a 30-second stale-data timeout.

## Architecture

```text
Victron GX device
       |
 Venus OS / Node-RED
       |
       v
  Cache and data mapping
       |
       v
Virtual Solis Modbus TCP server
       |
   TCP port 1502
       |
       v
Optional port 502 routing
       |
       v
External Modbus TCP client
(e.g. Tibber or other compatible software)
```

## Requirements

- Victron GX device running Venus OS with Node-RED installed and enabled.
- Access to the Node-RED editor.
- Victron Node-RED integration package `@victronenergy/node-red-contrib-victron` (flow export: `1.7.29`).
- FlowFuse Dashboard 2.0 package `@flowfuse/node-red-dashboard` (flow export: `1.32.0`).
- Network access for the Modbus TCP client.
- SSH access to the GX device if port 502 forwarding is required.

## Installation

1. Back up your existing Node-RED flows on the GX device.
2. Enable Node-RED on Venus OS and open the Node-RED editor.
3. Install or update the required Node-RED modules listed under **Requirements**. The flow uses FlowFuse Dashboard 2.0, not legacy Dashboard 1.x.
4. Download `victron-solis-modbus.json` from this repository.
5. In Node-RED, choose **Menu → Import**, select the downloaded JSON file and import the complete flow.
6. Check that the imported nodes have no missing-module warnings.
7. Deploy the flow.
8. Open the dashboard, normally at `http://<GX-IP>:1880/dashboard/proxy`.
9. Verify that the automatically detected phase count and virtual inverter type are correct.
10. Verify the input measurements and Modbus communication before connecting the intended client.

The proxy listens on TCP port `1502` by default. You can connect directly to this port if the Modbus client supports a custom port.

### Important: Check the input measurements after deployment

The proxy depends on the available Venus OS data and the configured Node-RED input paths.

Victron installations can differ in connected devices, services and available measurements. Some input nodes may therefore not work immediately after deployment.

After deploying the flow, check the dashboard and verify at least:

- PV power.
- Grid power.
- Battery power.
- Battery state of charge (SOC).
- Battery voltage.
- Battery capacity.
- Home consumption.
- Lifetime PV energy.

If a measurement is missing or incorrect, inspect the corresponding Node-RED input node. Adjust its Venus OS service, path or configuration to match the actual installation.

Do not assume that a missing measurement is zero. Check the source input before relying on the corresponding Modbus register.

### Input services and D-Bus paths in the supplied flow

The exported flow currently uses the following input services and paths. Device instance numbers vary between installations; inspect the available services on your GX device and adjust the Node-RED input nodes if required.

| Measurement | Service | D-Bus path |
|---|---|---|
| Grid power | `com.victronenergy.grid/0` | `/Ac/Power` |
| AC PV 1 / 2 power | `com.victronenergy.pvinverter/40` and `/21` | `/Ac/Power` |
| DC PV 1 / 2 power | `com.victronenergy.solarcharger/277` and `/278` | `/Yield/Power` |
| AC PV lifetime energy | `com.victronenergy.pvinverter/40` and `/21` | `/Ac/Energy/Forward` |
| DC PV lifetime energy | `com.victronenergy.solarcharger/277` and `/278` | `/Yield/System` |
| Battery SOC | `com.victronenergy.system` | `/Dc/Battery/Soc` |
| Battery DC power | `com.victronenergy.battery/512` | `/Dc/0/Power` |
| Home consumption L1/L2/L3 | `com.victronenergy.system` | `/Ac/Consumption/L1/Power`, `/L2/Power`, `/L3/Power` |
| Battery voltage | `com.victronenergy.system` | `/Dc/Battery/Voltage` |
| Battery capacity | `com.victronenergy.system` | `/Dc/Battery/Capacity` |
| Battery SOH | `com.victronenergy.battery/512` | `/Soh` |
| Minimum SOC | `com.victronenergy.settings` | `/Settings/CGwacs/BatteryLife/MinimumSocLimit` |
| System name | `com.victronenergy.settings` | `/Settings/SystemSetup/SystemName` |
| Number of AC phases | `com.victronenergy.vebus/276` | `/Ac/NumberOfPhases` |
| Nominal inverter power (RatedPower source) | `com.victronenergy.vebus/276` | `/Ac/Out/NominalInverterPower` |
| AC input current limit | `com.victronenergy.settings` | `/Settings/CGwacs/AcInputLimit` |
| AC export current limit (Peak Shaving) | `com.victronenergy.settings` | `/Settings/CGwacs/AcExportLimit` |
| MultiPlus GridLimit (AC input current limit) | `com.victronenergy.vebus/276` | `/Ac/In/1/CurrentLimit` |

The service instance numbers shown above are examples from the exported flow, not universal identifiers. The proxy combines the available fresh PV sources and the available fresh L1/L2/L3 consumption measurements. A missing optional PV source does not automatically invalidate the other PV sources.

## Port 502 access

The Node-RED Modbus TCP server listens on TCP port **1502** by default.

On Venus OS, Node-RED runs without the privileges normally required to bind directly to ports below 1024. Therefore, the proxy uses port 1502 instead of the standard Modbus TCP port 502.

If your Modbus client supports a custom port, connect directly to port `1502`.

If your client requires the standard Modbus TCP port `502`, you can use one of the following configurations:

1. **Standard port forwarding:** Redirect all incoming connections on port 502 to the Node-RED server on port 1502. The built-in Victron Modbus TCP server must be disabled.
2. **Source-IP-based routing:** Keep the built-in Victron Modbus TCP server enabled and distinguish clients by their source IP address. This allows Home Assistant to use the native Victron Modbus server while other clients, such as Tibber, are redirected to the Solis proxy.

The second method is useful when both the native Victron Modbus server and the virtual Solis server must be accessible on the same Cerbo GX IP address and TCP port 502.

### Option 1: Standard port forwarding

Use this configuration if you only need the Solis proxy on port 502 and do not need the built-in Victron Modbus TCP server.

#### Example configuration

| Setting | Example |
|---|---|
| Cerbo GX IP address | `192.168.1.100` |
| Network interface | `eth0` |
| External Modbus port | `502` |
| Node-RED Modbus port | `1502` |

Replace the example IP address with the actual IP address of your Cerbo GX.

#### Add persistent port forwarding

The following configuration uses `/data/rcS.local` to restore the forwarding rule automatically during startup.

1. Connect to the Cerbo GX using SSH.

2. Check whether the startup script already exists:

```bash
ls -l /data/rcS.local
```

3. If the file does not exist, create it:

```bash
touch /data/rcS.local
```

4. Open the file:

```bash
nano /data/rcS.local
```

5. Add the following lines:

```bash
#!/bin/sh

/usr/sbin/iptables -t nat -C PREROUTING \
    -i eth0 -p tcp --dport 502 \
    -j DNAT --to-destination 192.168.1.100:1502 2>/dev/null || \
/usr/sbin/iptables -t nat -A PREROUTING \
    -i eth0 -p tcp --dport 502 \
    -j DNAT --to-destination 192.168.1.100:1502
```

Replace `192.168.1.100` with the actual IP address of your Cerbo GX.

If `/data/rcS.local` already contains other commands, keep them. Add the forwarding rule without removing the existing configuration.

6. Save the file and make it executable:

```bash
chmod +x /data/rcS.local
```

7. Execute the script manually:

```bash
sh /data/rcS.local
```

8. Check that the rule is present:

```bash
/usr/sbin/iptables -t nat -L PREROUTING -n -v
```

9. Disable the built-in Victron Modbus TCP server as described below.

10. Reboot the Cerbo GX and verify that the forwarding rule is still present.

#### Disable the built-in Victron Modbus TCP server

When using this standard port-forwarding configuration, disable the built-in Victron Modbus TCP server.

On the Cerbo GX:

1. Open **Settings**.
2. Select **Integrations**.
3. Open **Modbus TCP server**.
4. Disable the Modbus TCP server.

This disables the Modbus server running on the Cerbo GX itself. It does not disable outgoing Modbus TCP client connections from the Cerbo GX or Node-RED to other devices.

For example, the Cerbo GX can still communicate with an external SolarEdge, Fronius or other Modbus device using that device's own IP address and port 502.

### Option 2: Source-IP-based routing

Use this configuration when both the native Victron Modbus TCP server and the Node-RED Solis proxy must be accessible through the same Cerbo GX IP address and TCP port 502.

It uses an iptables DNAT rule that excludes a specified client IP address. Connections from that client continue to the native Victron Modbus server. Connections from other clients are redirected to the Node-RED Solis proxy on port 1502.

#### How it works

Example network configuration:

| Setting | Example |
|---|---|
| Cerbo GX IP address | `192.168.1.100` |
| Home Assistant IP address | `192.168.1.20` |
| Network interface | `eth0` |
| External Modbus port | `502` |
| Node-RED Modbus port | `1502` |

The resulting connections are:

| Client | Destination | Result |
|---|---|---|
| Home Assistant (`192.168.1.20`) | Cerbo GX:502 | Native Victron Modbus server |
| Tibber Gateway | Cerbo GX:502 | Node-RED Solis proxy on port 1502 |
| Other LAN clients | Cerbo GX:502 | Node-RED Solis proxy on port 1502 |

The client applications do not need to know about the internal port 1502. They all connect to the Cerbo GX using the standard Modbus TCP port 502.

#### Requirements

- The built-in Victron Modbus TCP server must remain enabled.
- The Node-RED Solis proxy must listen on TCP port 1502.
- Home Assistant must have a fixed IP address or DHCP reservation.
- The Cerbo GX must have a stable IP address.
- The Ethernet interface name must be verified (usually `eth0`).

#### Configure source-IP-based routing

1. Connect to the Cerbo GX using SSH.

2. Check whether `/data/rcS.local` already exists:

```bash
ls -l /data/rcS.local
```

3. If it does not exist, create it:

```bash
touch /data/rcS.local
```

4. Open the file:

```bash
nano /data/rcS.local
```

5. Add the following configuration:

```bash
#!/bin/sh

# Network configuration
HA_IP="192.168.1.20"
CERBO_IP="192.168.1.100"
INTERFACE="eth0"
PROXY_PORT="1502"

# Redirect incoming Modbus TCP requests to the Solis proxy,
# except requests originating from Home Assistant.

set -- ! -s "$HA_IP/32" \
    -i "$INTERFACE" \
    -d "$CERBO_IP/32" \
    -p tcp \
    --dport 502 \
    -j DNAT \
    --to-destination "$CERBO_IP:$PROXY_PORT"

# Add the rule only if it does not already exist.
/usr/sbin/iptables -t nat -C PREROUTING "$@" 2>/dev/null ||
    /usr/sbin/iptables -t nat -I PREROUTING 1 "$@"
```

Replace the example IP addresses with the actual addresses of your Home Assistant and Cerbo GX.

If `/data/rcS.local` already contains other commands, keep them. Add this configuration without removing existing commands.

6. Save the file and make it executable:

```bash
chmod +x /data/rcS.local
```

7. Execute the script manually:

```bash
sh /data/rcS.local
```

8. Check the NAT rule:

```bash
/usr/sbin/iptables -t nat -L PREROUTING -n -v
```

9. Verify both Modbus connections:

- Home Assistant connects to the Cerbo GX IP address on TCP port `502` and receives native Victron registers.
- Tibber Gateway connects to the same Cerbo GX IP address on TCP port `502` and receives the emulated Solis registers.

10. Reboot the Cerbo GX and repeat the tests to verify that the configuration is restored automatically.

**Important:** Do not disable the built-in Victron Modbus TCP server when using this configuration.

#### Important considerations

- Reserve the Home Assistant IP address in your router. If its IP address changes, it may be redirected to the Solis proxy.
- All clients except the excluded source IP address are redirected to the Solis proxy.
- This configuration applies to traffic entering through the specified network interface.
- The example assumes that Home Assistant connects directly from its own IP address. If it uses another host, a proxy or a different network path, verify the actual source IP address.
- Existing firewall and NAT rules should be checked before applying this configuration.
- The rule is inserted at the beginning of the PREROUTING chain so it takes precedence over later rules.
- This configuration has been demonstrated on a Cerbo GX installation. It should be tested on the target Venus OS version and network configuration before being used in production.

#### Remove the source-IP-based routing rule

To remove the redirect rule, execute the following command using the same IP addresses and interface as in your configuration:

```bash
/usr/sbin/iptables -t nat -D PREROUTING \
    ! -s 192.168.1.20/32 \
    -i eth0 \
    -d 192.168.1.100/32 \
    -p tcp --dport 502 \
    -j DNAT \
    --to-destination 192.168.1.100:1502
```

Also remove the corresponding configuration from `/data/rcS.local` to prevent it from being restored after a reboot.

The built-in Victron Modbus TCP server can then continue to operate normally on TCP port 502.

## Verify the configuration

After installation and configuration, verify the following.

### Check the Node-RED server

On the Cerbo GX, check that Node-RED is listening on port 1502:

```bash
netstat -lnt | grep 1502
```

### Check port forwarding

Check that the forwarding rule is present:

```bash
/usr/sbin/iptables -t nat -L PREROUTING -n -v
```

### Test network connectivity

From another device on the same network, test port 502:

```bash
nc -zv 192.168.1.100 502
```

Replace the IP address with the address of your Cerbo GX.

If you connect directly to Node-RED without port forwarding, test port 1502 instead:

```bash
nc -zv 192.168.1.100 1502
```

### Test Modbus communication

Use a Modbus TCP client such as QModMaster to connect to the Cerbo GX.

- With standard port forwarding: connect to port `502`.
- With source-IP-based routing: connect to port `502`; the result depends on the client's source IP address.
- Without port forwarding: connect to port `1502`.
- Use the appropriate register addresses from the register map.
- Test reading with FC3 or FC4.

The proxy accepts the implemented Modbus function codes. Writes affect only virtual coil/register storage; protected live telemetry and identification registers are not overridden. No write is forwarded to Victron.

## Dashboard

The Node-RED Dashboard provides an overview of the virtual Solis inverter and the Victron measurements used by the proxy.

### Live telemetry

The dashboard displays the main energy measurements:

- Solar PV power.
- Grid power and import/export direction.
- Battery power and charge/discharge direction.
- Battery state of charge (SOC).
- Battery state of health (SOH), when available.
- Battery voltage.
- Battery capacity.
- Home consumption.
- Lifetime PV energy.

The dashboard also indicates whether the incoming data is live or stale.


### Dashboard controls and history

The dashboard includes the Wis logboeken button. It clears the Modbus read/write log context used by the dashboard; it does not change Remote Dispatch registers, the central ESS enable state or Victron settings.

The dashboard is refreshed every 10 seconds. The underlying register map is rebuilt every 5 seconds and the Tibber ESS controller runs every second.

### Tibber Remote Dispatch panel

The Tibber Remote Dispatch panel displays the decoded external request and virtual register state:

- Signed Tibber power request.
- Remote Dispatch enable and control mode.
- Remaining failsafe time.
- DisableCharge state.
- Decoded PV, DO, Grid and Backup two-bit fields from register 44108.

The dispatch indicator is based on the virtual register state and failsafe timer. It does not independently confirm that the external Tibber client is connected.

### Tibber-regeling panel

The Tibber-regeling panel displays the internal state saved by the Tibber Battery Control – Victron ESS function:

- Control state (Actief, OFF, Geen Tibber or Wacht op meetgegevens).
- Tibber power request.
- Measured battery power, PV power/surplus and home load.
- Calculated grid setpoint and most recently offered output setpoint.
- Heartbeat state.
- Peak import and export limits.
- RatedPower, maximum PI correction and phase count.
- DisableCharge and Grid Charge mode.
- Timestamp of the last stored control status.

The calculated grid setpoint is the value produced by the control calculation. The offered grid setpoint is the value most recently offered by the Function node to the Victron output node. It is not an acknowledgement that Victron accepted or applied the value. Actual grid power remains visible separately in the live telemetry tiles.

If PV or home-load measurements are missing or stale, the panel reports Wacht op meetgegevens; the controller does not issue a new grid-setpoint message for that cycle.

### Inverter configuration

The dashboard displays the automatically detected inverter phase type. The phase count is read from the VE.Bus service and mapped to model code `2030` (single-phase) or `2050` (three-phase), which is reported through Modbus register `35000`.

### Inverter identification

The dashboard displays the emulated inverter identification and firmware information, including:

- DSP firmware version.
- HMI firmware version.
- Model code.
- Protocol version.

These values are simulated identification data. They do not represent verified firmware information from a physical Solis inverter.

### Battery SOC limits

The dashboard displays the configured battery SOC limits:

- Register `43011`: minimum SOC.
- Register `43010`: maximum SOC.

### Exposed Modbus registers

The dashboard shows the register values exposed to Solis-compatible clients. It also provides information about which registers are being requested using FC3 and FC4.

### Requested register ranges

The proxy keeps a log of requested register ranges. This helps identify which registers a client actually reads and how frequently it requests them.

The dashboard displays the recorded ranges and their request activity.

### Modbus write attempts

The dashboard includes a separate overview of Modbus write attempts.

It tracks the following function codes:

| Function code | Description |
|---|---|
| FC5 | Write Single Coil |
| FC6 | Write Single Register |
| FC15 | Write Multiple Coils |
| FC16 | Write Multiple Registers |
| FC22 | Mask Write Register |
| FC23 | Read/Write Multiple Registers |

The write log can display information such as:

- Timestamp.
- Client address.
- Function code and operation.
- Register address.
- Quantity.
- Values or additional request details.
- Request status.

**A successful Modbus write response does not mean that the Victron system changed state.** Writable virtual values are stored only in the proxy's Node-RED flow context. Writes to protected live telemetry and identity registers are acknowledged and logged but do not override the live values. No write command is forwarded to Victron or connected equipment.

## Home Assistant and MQTT

Home Assistant can read Victron system data without using the built-in Modbus TCP server.

Venus OS provides Victron system data through its MQTT interface. Home Assistant can use this interface to retrieve measurements from the Cerbo GX.

When using source-IP-based routing, Home Assistant can also continue to use the native Victron Modbus TCP server on port 502. The source-IP exclusion ensures that its Modbus requests are not redirected to the Solis proxy.


## Configuration

The inverter phase type is detected from the Victron VE.Bus service; it is not selected through a dashboard model selector.

| Victron value | Internal Solis model code | Virtual inverter |
|---|---:|---|
| /Ac/NumberOfPhases = 1 | 2030 | Solis S6-EH1P – single-phase LV |
| /Ac/NumberOfPhases = 3 | 2050 | Solis S6-EH3P – three-phase LV |

The phase count is read from com.victronenergy.vebus/276. The Cache function maps one phase to 2030 and three phases to 2050. If the phase type is missing or unrecognized, the ESS controller defaults to three phases; check the input service and path if the dashboard or Modbus model does not match the installation.

RatedPower is read from com.victronenergy.vebus/276, path /Ac/Out/NominalInverterPower. The Cache function stores the value in solis_rated_power in 10 W units; the Tibber controller converts it back to watts. This value drives the virtual Solis rated-power register and the automatic scaling of the PI controller limits.

The virtual inverter model code is exposed through Modbus register 35000.


## VRM controls and persistent settings

The supplied flow contains two Victron GUI virtual controls in the Modbus group:

| Exact VRM name | Type | Purpose |
|---|---|---|
| Modbus ESS Control | Virtual switch, On / Off | Master enable for the active Victron ESS control function. Defaults to Off when no saved On state is restored. |
| Modbus Power ask | Virtual indicator | Displays the signed Tibber power request when local control and external Remote Dispatch are both active; otherwise it displays zero with a status/unit message describing the control states. |

There is no manual grid-setpoint slider in the V3.3 JSON. The former manual grid-setpoint path and its persistence are not part of this flow. The controller uses the Tibber target in Remote Dispatch registers 44106 and 44107 when all enable conditions are met.

### ESS Control

Modbus ESS Control is the master enable stored as solis_victron_control_enabled. The switch state is saved in /data/home/nodered/.node-red/solis_state.json. The flow also contains Inject nodes control_enable (ON) and control_enable (OFF) for setting the same state from the Node-RED editor.

Central control being On does not by itself start Tibber control. Remote Dispatch must also be enabled (44100 = 1) and use real-time control mode (44105 = 2), with the failsafe still valid. Otherwise the controller clears the grid-setpoint override. DESS is set to payload 1 in that situation; the actual DESS readback is deliberately not checked.

### RatedPower and phase detection

RatedPower and phase count are read directly from the VE.Bus service com.victronenergy.vebus/276:

- /Ac/Out/NominalInverterPower supplies RatedPower.
- /Ac/NumberOfPhases supplies the phase count.

The Cache function stores the values in flow context. They are not configured with VRM sliders and are not restored from separate RatedPower or phase-selection files.

### Modbus Power ask indicator

The Modbus Power ask virtual indicator reads the signed 32-bit Tibber target from virtual registers 44106 and 44107, high word first, and multiplies it by 10 to obtain watts.

The indicator combines two states:

- Local control: solis_victron_control_enabled.
- External Remote Dispatch: registers 44100 = 1 and 44105 = 2, with the dispatch failsafe still valid.

The numerical Tibber request is displayed only when both local and external control are active. In the other combinations, the indicator is set to zero and its Unit/status text identifies the control state. The indicator is a status display; it is not the ESS setpoint output.

### Persistence after restart

The current flow persists only the central ESS control enable state in:

/data/home/nodered/.node-red/solis_state.json

The JSON property c stores 1 for control On and 0 for control Off. The file is written only when the value changes. At startup, the flow restores this value before allowing the control function to run. If the file is absent or invalid, the fallback state is Off.

RatedPower and phase count are read from VE.Bus at runtime. The current JSON does not contain separate persistence files for a manual grid setpoint, RatedPower or phase selection.


## Victron ESS control and energy management

The flow separates Modbus emulation from active Victron control:

- Modbus server: accepts supported Modbus requests and stores writable values in virtual register/coil context. It does not forward Modbus writes to Victron.
- Tibber Battery Control – Victron ESS: reads the virtual Remote Dispatch registers and, when the local master switch and external dispatch conditions are met, sends DESS and ESS grid-setpoint commands to Victron.

The control layer is not read-only. Enabling Modbus ESS Control allows the function to change the Victron DESS mode and the ESS grid-setpoint override. Verify the input data and output connections before enabling it.

### Central enable and Tibber activation

The central enable is stored as solis_victron_control_enabled. Tibber control is active only when all of the following are true:

1. The restored/local Modbus ESS Control switch is On.
2. Remote Dispatch register 44100 equals 1.
3. Remote Dispatch register 44105 equals 2.
4. The Remote Dispatch failsafe has not expired.

The signed 32-bit Tibber power request is read from registers 44106 and 44107, high word first, and multiplied by 10 W.

When central control is Off or Tibber Remote Dispatch is not active, the function resets its PI state, targets DESS payload 1, and clears the ESS grid-setpoint override by sending null when a clear is required. While Tibber control is active, it targets DESS payload 0 and controls the grid-setpoint override. The current flow does not apply a manual grid setpoint.

The Remote Dispatch failsafe timer is maintained by the Modbus server. When it expires, the server clears register 44100 and the controller no longer treats Tibber dispatch as active.

### PI controller and battery power

The controller compares the requested battery power with measured Victron battery power. Positive battery power means charging; negative battery power means discharging. The error is the requested battery power minus measured battery power. A 25 W deadband suppresses small errors. The proportional and integral terms correct the AC grid-power setpoint; the integral state is reset when the target or control source changes, and anti-windup limits integral accumulation when the correction saturates.

The PI function is triggered every second. It requires fresh PV and home-load measurements (maximum age 30 seconds) before calculating a new grid setpoint. Battery feedback is also checked for freshness; if it is unavailable or stale, the controller holds the previous grid setpoint and skips the PI calculation.

### Remote Dispatch register 44108 and DisableCharge

Register 44108 contains four two-bit fields:

| Bits | Field | Description |
|---|---|---|
| 0–1 | PV | PV setting |
| 2–3 | DO | DO/output setting |
| 4–5 | Grid | Grid charging setting |
| 6–7 | Backup | Backup setting |

The controller reads bits 4–5 directly to determine the grid-charge mode while Tibber is active. The observed mapping in the current implementation is:

- 1: Grid Charge ON; solis_disable_charge is set to 0.
- 2: Grid Charge OFF; solis_disable_charge is set to 1.
- 0 or 3: not assigned a confirmed vendor meaning; the previously stored solis_disable_charge state is retained.

When DisableCharge is active, positive battery charging targets are limited to available PV surplus:

PV surplus = max(0, PV power − home load)

The limitation applies to charging; a negative battery-power target (discharging) is not blocked. The flow does not expose a separate DisableCharge output or a minimum-discharge-SOC output. Register 44109 remains virtual and is not connected to a Victron minimum-SOC setting.

### Control safety and commissioning

Before enabling control on a live installation:

1. Confirm that the Victron input nodes report the correct grid, PV, home-load and battery measurements.
2. Check the sign conventions; positive battery power must represent charging in the controller input.
3. Verify that the DESS output is connected to /Settings/DynamicEss/Mode and the grid-setpoint output to com.victronenergy.hub4/0, path /Overrides/Setpoint.
4. Check the detected phase count and the VE.Bus nominal inverter power used as RatedPower.
5. Check the cached Victron AC input and export current limits and the resulting Peak Shaving limits.
6. Start with Modbus ESS Control Off. Enable it only after the input values and output connections have been checked.

The PI limits, stale-data checks and Peak Shaving calculations are software safeguards. They do not replace Victron, inverter, BMS or electrical protections.

## Modbus function codes

The proxy implements the following Modbus TCP function codes:

| Function code | Description | Behaviour |
|---|---|---|
| FC1 | Read Coils | Reads virtual coil storage; unset coils return 0 |
| FC2 | Read Discrete Inputs | Reads the same virtual coil storage |
| FC3 | Read Holding Registers | Returns mapped register values |
| FC4 | Read Input Registers | Returns the same mapped register values as FC3 |
| FC5 | Write Single Coil | Stores a virtual coil value and logs the request |
| FC6 | Write Single Register | Stores a virtual register value unless the address is protected; logs the request |
| FC8 | Diagnostics | Echo request supported |
| FC15 | Write Multiple Coils | Stores virtual coil values and logs the request |
| FC16 | Write Multiple Registers | Stores virtual register values except protected addresses; logs the request |
| FC17 | Report Slave ID | Supported |
| FC22 | Mask Write Register | Updates virtual register storage unless the address is protected |
| FC23 | Read/Write Multiple Registers | Writes virtual values and returns the requested register data |
| FC43 | Read Device Identification | Supported |

Unsupported function codes are rejected with a Modbus exception response.

FC3 and FC4 expose the same telemetry register values. This allows clients that expect either holding registers or input registers to retrieve the measurements.

## Modbus register map

The proxy implements the following selected Solis-compatible holding registers. Register addresses below are the logical register numbers used by the flow.

### Inverter identity and telemetry

| Register | Description | Representation |
|---|---|---|
| 33000 | Product model code | Emulated identity value |
| 33001 | DSP firmware major version | Emulated |
| 33002 | HMI firmware major version | Emulated |
| 33003 | Protocol version | Emulated |
| 33004–33019 | Emulated serial number | ASCII bytes; normally derived from the Cerbo GX `eth0` MAC address (`S2WLST` + MAC without separators). Uses `S2WLSTFAKE001` if no MAC-derived serial is available |
| 33021 | DSP firmware subversion | Emulated |
| 33029–33030 | Lifetime PV energy | Unsigned 32-bit value, high word first |
| 33035 | Daily PV energy | Not available; returns 0 |
| 33057–33058 | Total PV input power | Unsigned 32-bit watts, high word first |
| 33067 | Rated apparent power | Read from VE.Bus `/Ac/Out/NominalInverterPower`; value in 10 VA units (W ÷ 10), e.g. 12,000 W = 1,200 |
| 33069 | HMI firmware subversion | Emulated |
| 33121 | Battery operating status | Flow-provided status |
| 33135 | Battery charge/discharge direction | `0` = charging; `1` = discharging |
| 33139 | Battery state of charge (SOC) | Percent |
| 33140 | Battery state of health (SOH) | Percent; default 100 |
| 33141 | Battery voltage | 0.01 V per count |
| 33146–33147 | Home load | Unsigned 32-bit watts, high word first |
| 33149–33150 | Battery power | Signed 32-bit watts, high word first; positive = charging, negative = discharging |
| 33263–33264 | Grid power | Signed 32-bit watts, high word first; Solis sign convention (positive export, negative import) |
| 35000 | Inverter phase type | `2030` = single-phase LV; `2050` = three-phase LV |

### Remote Dispatch identification

| Register | Description | Representation |
|---|---|---|
| 34502 | Remote Dispatch capability signature | `0xAA55` (emulated) |
| 34503 | Remote Dispatch protocol version | `1` (emulated) |
| 34504 | Remote Dispatch status | `0` = inactive; `2` when register 44100 is enabled |

### Remote Dispatch settings and real-time control

Registers 44100–44115 are virtual registers stored by the Node-RED flow. Modbus writes update this virtual register area; the separate Node-RED control functions may then interpret selected values and issue Victron ESS commands when central control is enabled.

| Register | Description in this flow | Default / interpretation |
|---|---|---|
| 44100 | Remote Dispatch master enable | `0` = off; `1` = enabled |
| 44101 | Dispatch failsafe timer | Initialized to 5 minutes; read value is the live remaining countdown |
| 44102 | System limit switches | Default `0` (off) |
| 44103 | Import limit | Default `0` (off) |
| 44104 | Export limit | Default `0` (off) |
| 44105 | Real-time control mode | Default `1` (battery standby); this flow selects the Tibber control path when the value is `2` |
| 44106–44107 | Tibber power target | Signed 32-bit value, high word first; value is in 10 W steps and is multiplied by 10 to obtain watts |
| 44108 | Function bit field | Four 2-bit fields: bits 0–1 PV, 2–3 DO, 4–5 grid charging, 6–7 backup |
| 44109 | Minimum discharge SOC field | Retained in the virtual register area; not used as a Victron minimum-SOC output by the current control function |
| 44110–44115 | Reserved / additional real-time control area | Initialized to 0; exact meanings not implemented in this flow |
| 44116–44199 | TOU schedule area | Placeholder registers initialized to 0; no TOU schedule is implemented |

The 2-bit fields in register 44108 are decoded and exposed in the Node-RED status. The flow forces the grid-charging field to `1` outside active Tibber mode; in active Tibber mode it follows the value encoded in register 44108. The precise vendor enum meanings for all 2-bit field values are not defined by this project.

### Remote Dispatch control-register polling and Update alarm

Since the Remote Dispatch control-register area was added to the polling/readout, the **Update alarm has no longer been observed** on the connected Solis system. This is a field observation from the current installation: it suggests that reading the control registers may help the Solis system recognize the Remote Dispatch interface as present and up to date.

The exact reason for the alarm disappearing has not been independently established, so this should not be treated as a confirmed Solis requirement or a guaranteed alarm fix. Keep the control-register readout enabled and monitor the inverter after deployment, including after a restart. If the alarm returns, check that the Remote Dispatch registers are being polled successfully and that the Modbus client is receiving valid responses.

### Battery configuration

| Register | Description | Representation |
|---|---|---|
| 43010 | Maximum SOC | Percent |
| 43011 | Minimum SOC | Percent |
| 43019 | Battery rated capacity | Ah |

The register map is a selection of registers required by the current application. It is not a complete implementation of the Solis Modbus register specification. Some identification values are emulated, some values depend on the connected Victron equipment, and unsupported registers return zero.


## Power conventions

Victron and Solis use different sign conventions for some measurements. The proxy converts the values where required.

### Grid power

Victron positive values indicate grid import and negative values indicate grid export.

The proxy converts the grid power sign to the Solis convention.

### Battery power

Victron positive values indicate battery charging and negative values indicate battery discharging.

The proxy provides the corresponding Solis battery power representation and charge/discharge direction.

### PV power and home consumption

PV power and home consumption are mapped from the available Victron measurements. The availability and accuracy of these values depend on the connected equipment and the configured Node-RED input paths.

## Data handling

The proxy uses cached Victron measurements.

- Cache timeout: 30 seconds.
- Measurements older than the timeout are considered stale.
- The dashboard indicates whether the data is currently live or stale.
- FC3 and FC4 return the same mapped telemetry.
- Unsupported registers return zero.
- Supported Modbus write requests are stored in virtual register/coil context only.
- Protected live telemetry and identity registers cannot be overridden.
- Write requests are logged for monitoring and troubleshooting.
- No write is forwarded to Victron, ESS or connected equipment.

The proxy does not generate new measurements when the Victron source data is unavailable. The stale-data indication helps identify missing or outdated source measurements.

## Limitations

This project provides a virtual Modbus interface. It does not turn the Victron system into a physical Solis inverter.

- The proxy does not communicate with a physical Solis inverter.
- Inverter identification and firmware information are simulated.
- The synthetic serial number is not a real Solis serial number.
- The register map implements only the registers required by the current application.
- Unsupported registers return zero.
- Daily energy is currently unavailable and returns zero.
- Some measurements depend on the connected Victron equipment and the configured input paths.
- Modbus writes may update virtual storage only; they never command Victron or connected equipment.
- Live telemetry and identity registers are protected from virtual write overrides.
- Compatibility may vary between Solis models and software versions.

The simulated firmware identification values are an emulation profile and are not verified firmware versions from a physical inverter.

The virtual Modbus interface is intended for monitoring and data integration. The separate Node-RED ESS/PV control functions can actively change Victron settings, but they must not be used as a replacement for inverter protection, battery management or other safety-critical control functions.

## V3.3 implementation details — 20 December 2026

This section describes the implementation in the current V3.3 branch JSON. The DESS logic distinguishes between a one-shot target of 1 and an actively monitored target of 0. The actual DESS state is used only while both central ESS control and Tibber Remote Dispatch are active. The MultiPlus VE.Bus GridLimit fallback, PI settings and the remaining ESS control logic are retained.

### Control enable and operating modes

The central control switch is stored as `solis_victron_control_enabled` and persisted in `solis_state.json`. Tibber control is active only when central control is enabled, register 44100 = 1, register 44105 = 2, and the Remote Dispatch failsafe has not expired.

The desired DESS payload is determined by both control states:

| ESS Control | Tibber Remote Dispatch | Desired DESS payload | DESS handling |
|---|---|---:|---|
| OFF | OFF | `1` | Send once when entering target 1; do not read or check the actual DESS state. |
| OFF | ON | `1` | Same one-shot behavior; no readback check. |
| ON | OFF | `1` | Same one-shot behavior; no readback check. |
| ON | ON | `0` | Check the actual DESS state and retry every 5 seconds while it reports `1`. |

The one-shot target-1 command is sent when the desired target changes to 1 (including initial startup when no previous target is stored). It is not resent just because the actual DESS state differs, and there is no retry for target 1. The three combinations that require target 1 are treated identically; moving between those combinations does not create another write while the target remains 1.

For target 0, the controller reads `solis_dess_state`. A valid readback of `0` means no command is needed. A valid readback of `1` causes an immediate command on entry to target 0, followed by retries at 5-second intervals until the readback becomes `0`. If no valid readback (`0` or `1`) is available, the controller waits and does not send a target-0 command. This is the only operating state in which DESS readback is used for control.

Whenever central control is Off or Tibber Remote Dispatch is inactive, the function also resets its PI state and clears the temporary ESS grid-setpoint override with a null payload when a clear is required.

### DESS state input and cache

The Victron DESS active-state readback comes from `com.victronenergy.system`, path `/DynamicEss/Active`, and is tagged with topic `DESSState` before reaching the Cache function. The cache accepts numeric values `0` and `1`, stores the current value in `solis_dess_state`, and records the timestamped raw value in `solis_raw`. Invalid values are rejected and reported with a Node-RED warning.

The ESS controller uses `solis_dess_state` only for the ON/ON target-0 case described above. The command output is connected separately to the Victron settings write node for `com.victronenergy.settings`, path `/Settings/DynamicEss/Mode`.

### Remote Dispatch and DisableCharge

Register 44108 bits 4–5 select the Grid mode. Values 1 and 2 update the stored DisableCharge state: 1 means DisableCharge off; 2 means DisableCharge on. Other values leave the previously stored state unchanged.

When DisableCharge is active, a positive battery charging target is limited to available PV surplus. The AC charging limit is also applied after PI correction. Discharging requests are not blocked by this charging limit.

### PI controller and power conversion

The Function node is invoked once per second in the supplied flow. Its settings are:

| Parameter | Value |
|---|---:|
| KP | 0.50 |
| KI | 0.015 |
| Deadband | 25 W |
| Assumed battery/inverter efficiency | 90% |
| Maximum measurement age | 30 seconds |
| Grid-setpoint output interval | 2 seconds |

The Tibber target in registers 44106–44107 is a signed 32-bit value in 10 W units. The request is limited to ±RatedPower when RatedPower is available.

The Tibber request is a DC battery-power target. Both the effective DC target and measured BMS battery power are converted to AC using the 90% efficiency assumption. The PI error is target AC minus measured battery AC. The proportional and integral terms are combined with anti-windup and a 25 W deadband. A changed Tibber target resets the integrator.

The corrected AC battery power is used in the Victron grid-setpoint calculation:

**Grid setpoint = home load − PV power + corrected AC battery power**

Positive grid setpoints mean import; negative values mean export. The corrected DC value shown for status is converted back from AC for information; the grid-setpoint calculation uses the AC value.

PV power and home load are each calculated by summing their available fresh source measurements. BMS battery power is used directly, without averaging. If PV or home-load data is unavailable, the controller waits and does not calculate a new setpoint. If BMS feedback is unavailable, it holds the previous setpoint and skips the PI calculation.

### RatedPower scaling and software limits

RatedPower is stored in 10 W units and converted back to watts. Scaling uses a 60 kW reference: scale = RatedPower / 60,000.

| Parameter | When RatedPower is available | Fallback |
|---|---:|---:|
| MAX_INTEGRAL | 10,000 × scale | 10,000 |
| MAX_CORRECTION | 10,000 W × scale | 10,000 W |
| MAX_SETPOINT | 120,000 W × scale | 120,000 W |
| MAX_STEP | max(100 W, 500 W × scale) | 500 W |

The battery target is separately limited to ±RatedPower. These software limits do not replace Victron ESS limits or electrical protection.

### Victron Peak Shaving limits

The controller reads the Peak Shaving values into `solis_ac_input_limit` from `/Settings/CGwacs/AcInputLimit` and `solis_ac_export_limit` from `/Settings/CGwacs/AcExportLimit`. It also reads the MultiPlus GridLimit into `solis_multi_grid_limit` from the VE.Bus service `com.victronenergy.vebus/276`, path `/Ac/In/1/CurrentLimit`. All three values are in amperes per phase.

The limits are selected independently for import and export:

- If AcInputLimit is positive, it remains the import limit. If it is `-1`, MultiGridLimit is used for import when MultiGridLimit is positive.
- If AcExportLimit is positive, it remains the export limit. If it is `-1`, MultiGridLimit is used for export when MultiGridLimit is positive.
- MultiGridLimit does not override a positive Peak Shaving value in the other direction.
- If the applicable Peak Shaving value and MultiGridLimit are both `-1`, that direction falls back to MAX_SETPOINT, as before.

Phase type 2030 means single-phase; 2050 means three-phase. Missing or invalid phase information defaults to three-phase. The controller estimates total power limits using current × 230 V × phase count. The final setpoint is clamped to the effective import/export limits after the normal ramp limiter.

This is a software limit on the requested ESS setpoint, not a guarantee of actual grid power. The estimate assumes nominal 230 V and balanced phases.

### Setpoint output and heartbeat

The PI calculation runs on each Function node invocation. Output 2 offers the calculated grid setpoint at most once every 2 seconds, including when unchanged.

After 30 seconds without a setpoint change, the controller sends a heartbeat: current setpoint minus 1 W, repeats that value 2 seconds later, and restores the original setpoint 4 seconds after the heartbeat starts. A real setpoint change cancels the heartbeat.

The downstream Victron output node uses onlyChanges = true and a 2-second debounce. Repeated identical messages offered by the Function node are therefore not necessarily separate D-Bus writes. The Function node status reports the most recently offered value; it is not confirmation that Victron accepted or applied it.

### Function outputs and dashboard

The Tibber Battery Control function has three outputs:
1. DESS control.
2. Victron ESS grid-setpoint override.
3. GenericInput indicator object.

The indicator writes the Tibber power request to `/GenericInput/0/Value` and updates `/GenericInput/0/Settings/Unit`. The function stores monitoring data in `solis_control_view`. Dashboarddata publishes it to the dashboard; this status data is not fed back into the PI calculation.

### Commissioning checks

Before enabling control, verify RatedPower, phase detection, the cached AC input/export limits, the calculated Peak Shaving limits, and the wiring of all three function outputs. Also verify that the `DESSState` readback reaches the Cache function and that the DESS command output is connected to the intended Victron settings path.

Test all four ESS Control / Tibber combinations in the DESS matrix. Confirm that target 1 is sent once on entry and is not readback-checked or retried. Confirm that target 0 is checked against the actual DESS state and retried every 5 seconds until the readback is 0. Also test DisableCharge limiting, missing-data behavior and heartbeat behavior while monitoring both the offered setpoint and actual grid power.

### Check the ESS Grid Setpoint after upgrading

After deploying this version over a previous release, verify that the ESS Grid Setpoint is still configured to the expected value.

Previous versions may have changed the ESS Grid Setpoint configuration directly. This version no longer changes that configuration; it uses a temporary Grid Setpoint override instead.

Make sure the configured ESS Grid Setpoint has not retained an unintended value from a previous version.

The V3.3 control functions must be validated on the target installation. They do not replace Victron, inverter, BMS or electrical protection.

## License

This project is released under the MIT License.

## Acknowledgements

Developed to make live Victron GX measurements available to Solis-compatible Modbus TCP clients.