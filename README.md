# Victron to Solis Modbus TCP Proxy

A Node-RED based virtual Solis S6-EH1P / S6-EH3P Modbus TCP interface using live data from a Victron GX device running Venus OS.

This project converts live Victron system measurements into Solis-compatible Modbus registers and emulates the Solis Remote Dispatch register area in virtual storage. Alongside the Modbus proxy, the Node-RED flow provides an active ESS control layer. When the central ESS Control switch and Tibber Remote Dispatch are both active, the controller uses PI regulation to translate the signed Tibber battery-power request into a Victron ESS grid-setpoint override and manages DESS mode. The controller also applies the Remote Dispatch grid-charge setting, Victron Peak Shaving limits and the MultiPlus GridLimit fallback. Its PI loop uses fresh battery feedback, phase-aware household-load measurements, optional PV data, a RatedPower-scaled ramp and a 60-second timeout for missing required measurements. The dashboard exposes the Remote Dispatch registers and internal control status, including the calculated and most recently offered grid setpoint. Modbus writes are stored in the proxy's virtual register/coil area; the Modbus server itself never forwards those writes to Victron. The separate ESS control layer can issue Victron commands when enabled. This project provides a virtual Solis-compatible interface combined with active Victron battery control. It does not communicate with a physical Solis inverter.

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
- Treats PV as optional in the ESS controller; no fresh PV sources are interpreted as `0 W` and reported through `pvAvailable`.
- Requires fresh household-load data according to the detected phase count: L1 for single-phase systems, L1/L2/L3 for three-phase systems.
- Holds the last grid setpoint for up to 60 seconds when required household-load or battery-feedback data is missing, then clears the override and resets PI state.
- Includes four Victron Generic Temperature Sensor nodes in the main flow for Grid Setpoint, Grid Power, Tibber ASK and DC Battery Power.
- Uses a 30-second freshness limit for cached source measurements.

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
| Grid power | `com.victronenergy.grid/0` (grid meter; instance may differ per installation) | `/Ac/Power` |
| AC PV 1 / 2 power | `com.victronenergy.pvinverter/20` and `/21` | `/Ac/Power` |
| DC PV 1 / 2 power | `com.victronenergy.solarcharger/277` and `/278` | `/Yield/Power` |
| AC PV lifetime energy | `com.victronenergy.pvinverter/20` and `/21` | `/Ac/Energy/Forward` |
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

The service instance numbers shown above are examples from the exported flow, not universal identifiers. In V3.5 the grid-power input is configured for `com.victronenergy.grid/0` (grid meter; instance may differ per installation); installations using another grid meter must select the correct service instance. The Modbus register map combines whichever PV sources are fresh. The ESS controller treats PV as optional and uses `0 W` when none are fresh. For the controller's household-load calculation, a single-phase system requires fresh L1 data, while a three-phase system requires fresh L1, L2 and L3 data.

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

If required household-load or battery-feedback measurements are missing or stale, the panel reports Wacht op meetgegevens; PV is optional and its absence alone does not block a new grid-setpoint calculation.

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

## VRM virtual power sensors

V3.5 integrates the four Victron Generic Temperature Sensor devices directly into the main `victron-solis-modbus.json` flow. The separate `VirtualTempSensors.json` import used with V3.4 is no longer required and is not included in the V3.5 branch.

The four read-only monitoring sensors expose:

- **Grid Setpoint Override (W)** – intended to show the grid setpoint offered by the ESS controller.
- **Grid Power (W)** – measured grid power from `solis_raw.gridTotal`.
- **Tibber Ask (W)** – signed Tibber battery-power request decoded from Remote Dispatch registers `44106` and `44107`, converted from 10 W register steps to watts.
- **Battery Power (W)** – measured DC battery power from `solis_raw.batteryW`; positive means charging and negative means discharging.

All four sensors use TemperatureType `2` (Generic). Values are represented numerically in watts without additional scaling, apart from the Tibber ASK conversion. VRM may display them using temperature-oriented labels or units because the Victron virtual device type is a temperature sensor. The sensor function runs from the main flow and reads the flow context directly; no separate import, tab or manual wiring is required.

The Grid Setpoint sensor reads `solis_control_view.gridSetpoint`, which is the calculated grid setpoint from the controller. It deliberately does not use `outputSetpoint`, because that value can temporarily contain the `-1 W` heartbeat pulse sent to keep the Victron override alive. When the controller is disabled or Tibber Remote Dispatch is inactive, `gridSetpoint` is `null`; the Generic Temperature Sensor helper represents missing values as `0 W`.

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

RatedPower is read from com.victronenergy.vebus/276, path /Ac/Out/NominalInverterPower. The Cache function stores the incoming value in solis_rated_power as watts, without dividing it by 10. The Tibber Battery Control function also uses this raw watt value for its RatedPower-based limits and scaling. Only the Modbus representation is scaled: register 33067 is written as ratedPower / 10, giving one register count per 10 W. Register 33067 is not capped by the Peak Shaving or MultiPlus GridLimit values; those limits are applied separately by the real-time ESS controller to the grid setpoint.

The virtual inverter model code is exposed through Modbus register 35000.


## VRM controls and persistent settings

The supplied flow contains two Victron GUI virtual controls in the Modbus group:

| Exact VRM name | Type | Purpose |
|---|---|---|
| Modbus ESS Control | Virtual switch, On / Off | Master enable for the active Victron ESS control function. Defaults to Off when no saved On state is restored. |
| Modbus Power ask | Virtual indicator | Displays the signed Tibber power request when local control and external Remote Dispatch are both active; otherwise it displays zero with a status/unit message describing the control states. |

There is no manual grid-setpoint slider in the V3.5 JSON. The former manual grid-setpoint path and its persistence are not part of this flow. The controller uses the Tibber target in Remote Dispatch registers 44106 and 44107 when all enable conditions are met.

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

When central control is Off or Tibber Remote Dispatch is not active, the function resets its PI state, targets DESS payload 1, and clears the ESS grid-setpoint override by sending null when a clear is required. While Tibber control is active, it targets DESS payload 0 and controls the grid-setpoint override. The current flow does not apply a manual grid setpoint. V3.5 starts its grid-setpoint ramp from the current net household demand (`home load − PV`) rather than assuming a zero starting point. The ramp step is scaled proportionally to RatedPower using a reference of **13,500 W = 200 W per second**, with a minimum step of 100 W. For example, a 48,000 W system uses approximately 711 W per second. Small final grid setpoints are neutralised to zero using the same proportional reference (13,500 W RatedPower corresponds to a ±200 W deadband; a 48,000 W system uses approximately ±711 W).

The Remote Dispatch failsafe timer is maintained by the Modbus server. When it expires, the server clears register 44100 and the controller no longer treats Tibber dispatch as active.

### PI controller and battery power

The controller compares the requested battery power with measured Victron battery power. Positive battery power means charging; negative battery power means discharging. The error is the requested battery power minus measured battery power, with both values converted to AC using the configured 90% efficiency estimate. A 25 W deadband suppresses small errors. The proportional gain is `KP = 0.50` and the integral gain is `KI = 0.010`. The integral gain was reduced from `0.030` because Victron's physical response can lag behind the controller's setpoint changes, while Tibber may issue a new request after 10 seconds. Slower integral accumulation reduces the risk that the PI controller keeps increasing its correction before the previous setpoint has taken effect. Anti-windup limits integral accumulation when the correction or an active charging/grid limit saturates. A new Tibber target resets the integrator while retaining the current ramp position.

The PI correction limit is scaled from RatedPower: `MAX_PI = round(10,000 × RatedPower / 60,000)`. The dashboard's **MAX Correction** field displays this limit in watts; for example, 13,500 W RatedPower gives 2,250 W, while 48,900 W gives 8,150 W. This is a controller correction limit, not the net-connection import/export limit.

The PI function is triggered every second. Source measurements are considered fresh for up to 30 seconds. PV is optional: if no PV source is fresh, the controller uses `0 W` and sets `pvAvailable` to `false`; missing PV does not start the missing-data timeout. Household load is mandatory and phase-aware: single-phase operation requires fresh L1 data, while three-phase operation requires fresh L1, L2 and L3 data. Battery DC feedback is also mandatory for PI calculation. If household-load or battery-feedback data is missing, the controller holds the last normal grid setpoint for up to 60 seconds. Once the timeout expires, it clears the grid-setpoint override and resets PI state. When valid required data returns, the missing-data timer is reset.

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
| 33029–33030 | Lifetime PV energy | Not populated by the V3.5 register-map function; reads as 0 |
| 33035 | Daily PV energy | Not available; returns 0 |
| 33057–33058 | Total PV input power | Not populated by the V3.5 register-map function; reads as 0 |
| 33067 | Rated apparent power | Read from VE.Bus `/Ac/Out/NominalInverterPower`; value in 10 W steps (W ÷ 10), e.g. 48,900 W = 4,890 |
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

## Upgrade note

The current flow controls the ESS through the temporary Hub4 override at `/Overrides/Setpoint`; it does not change the permanent ESS Grid Setpoint setting. When upgrading from an older flow, verify that the permanent setting still has the intended value.

A previous flow may also have left a Hub4 override active. V3.5 retains a reset Inject node that sends JSON `null` to the grid-setpoint, maximum-charge-power and maximum-discharge-power override paths to release those overrides when required. The V3.5 controller also clears the grid-setpoint override after its 60-second timeout for missing required household-load or battery-feedback data. The V3.4 directional ASK-based grid-setpoint boundary is no longer part of the V3.5 controller.

### Recovery procedure

If the system does not respond correctly to the controller, or ESS behaviour remains abnormal:

1. Open **VRM** and set **Modbus ESS Control** to **OFF**.
2. Restart the **Cerbo GX**.
3. Allow the Cerbo GX and Node-RED flow to restart completely.
4. Once the system is running normally again, set **Modbus ESS Control** back to **ON**.

This procedure releases any potentially stuck Modbus ESS control state and allows the V3.5 controller to initialise again from a clean start.
## License

This project is released under the MIT License.

## Acknowledgements

Developed to make live Victron GX measurements available to Solis-compatible Modbus TCP clients.
