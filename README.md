# Victron to Solis Modbus TCP Proxy

A Node-RED based virtual Solis S6-EH1P / S6-EH3P Modbus TCP interface using live data from a Victron GX device running Venus OS.

This project converts live Victron system measurements into Solis-compatible Modbus registers and emulates the Solis Remote Dispatch register area in virtual storage. In addition to the Modbus proxy, the Node-RED flow includes an active ESS control layer. It interprets Remote Dispatch commands and can control the Victron ESS system, including battery charging and discharging, through the Victron GX interface. The control layer currently applies Victron ESS control only during active Tibber Remote Dispatch, using PI regulation. A legacy manual grid-setpoint value is still stored by the VRM controls but is not applied to the Victron override. In active Tibber mode, the Remote Dispatch `DisableCharge` request can limit battery charging to available PV surplus. Modbus writes are handled locally by the proxy. The Node-RED control function uses the stored virtual register values to determine and issue the corresponding Victron ESS commands when central control is enabled. This project provides a virtual Solis-compatible interface combined with active Victron battery control. It does not communicate with a physical Solis inverter.

## Features

- Emulates a Solis S6-EH1P or S6-EH3P inverter.
- Uses live measurements from a Victron GX device running Venus OS.
- Modbus TCP server listening on port `1502` by default.
- FC3 and FC4 return the same mapped telemetry registers.
- Supports virtual register and coil storage for compatible write requests; writes are not forwarded to Victron.
- Supports additional identification and diagnostic function codes.
- Provides synthetic inverter identification and firmware information.
- Configurable single-phase or three-phase inverter model.
- Dashboard with live PV, grid, battery and household measurements.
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
- Victron Node-RED integration package `@victronenergy/node-red-contrib-victron` (flow export: `1.7.31`).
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
9. Select the correct virtual inverter type.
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
| Grid power | `com.victronenergy.grid/30` | `/Ac/Power` |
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

The dashboard includes two controls:

- **Solis inverter type:** selects `2030 - Single-phase LV (48V)` or `2050 - Three-phase LV (48V)`. This changes the model code reported in register `35000`.
- **Wis alle geschiedenis:** clears the displayed Modbus read-history data. It does not clear the Modbus write history or change inverter/control settings.

The dashboard is available at `http://<GX-IP>:1880/dashboard/proxy` by default.

### Inverter configuration

The inverter model can be selected directly through the dashboard.

The selected model is used for the inverter phase type reported through Modbus register `35000`.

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

The proxy supports two inverter model selections:

| Model code | Inverter type |
|---|---|
| `2030` | Solis S6-EH1P – single-phase LV hybrid |
| `2050` | Solis S6-EH3P – three-phase LV hybrid |

The default selection is `2050`.

The inverter type can be changed through the dashboard or the VRM selector **0. 1 Phase or 3 Phase system**. The VRM switch offers `3 Phase` and `1 Phase`; these map to model codes `2050` and `2030`, respectively. The selected value is reported through Modbus register `35000`.

The default model is `2050` (three-phase LV). The selected type is saved in `/data/home/nodered/.node-red/system_type.txt` and restored when Node-RED starts.

## VRM controls and persistent settings

The supplied flow exposes four `victron-virtual-switch` controls and one `victron-virtual-indicator` in the Victron VRM interface. All five are grouped under **Modbus**. The names below are the exact VRM custom names configured in the supplied Node-RED flow. These controls are separate from the FlowFuse dashboard controls described above.

| Exact VRM name | Type and range | Purpose |
|---|---|---|
| **0. 1 Phase or 3 Phase system** | Selector: `3 Phase` / `1 Phase` | Selects the virtual inverter model: `2050` / `2030`. |
| **1. Modbus ESS Control** | On / Off | Enables or disables the central Victron ESS control function. Initial value is Off. |
| **2. default Grid Setpoint in DESS mode (W)** | Slider: -10,000 to +10,000 W, 50 W steps | Legacy stored setting. The current V3.1 control function does not apply this value to the Victron grid-setpoint override. |
| **3. Modbus Battery Charge/Discharge power** | Slider: 3,000 to 60,000 W, 500 W steps | Sets the virtual Solis rated apparent power exposed in register `33067`. |
| **4. Modbus Battery Power Ask** | Virtual indicator | Displays the Tibber power request when local control and external Remote Dispatch are both active. Otherwise displays `0` and shows the applicable control states in its Unit text. |

### Phase selection

The **0. 1 Phase or 3 Phase system** VRM selector maps as follows:

| VRM selection | Internal value | Solis model code |
|---|---:|---:|
| 3 Phase | `0` | `2050` |
| 1 Phase | `1` | `2030` |

The selected model code is exposed in register `35000`. The setting is saved in `/data/home/nodered/.node-red/system_type.txt` and restored at startup. The dashboard selector controls the same inverter model setting.

### ESS Control

**1. Modbus ESS Control** is the master enable for the active Victron control layer. When Off, the current V3.1 control function sends DESS payload `1` and clears the grid-setpoint override with `null`. When On, the flow uses Tibber Remote Dispatch only if registers `44100 = 1` and `44105 = 2`; otherwise it also clears the grid-setpoint override. The stored legacy manual grid-setpoint value is not applied.

The flow also contains two Inject nodes named `control_enable (ON)` and `control_enable (OFF)`. These are Node-RED editor controls for setting the same central enable state; they are not additional VRM switches.

### Manual grid setpoint

The VRM slider **2. default Grid Setpoint in DESS mode (W)** sends the manual grid setpoint to the control function. It is used in both central-control Off mode and enabled manual mode; the Tibber PI controller is only used when Remote Dispatch is active.

The function validates manual setpoints to ±25,000 W. The VRM slider itself is narrower, from -10,000 to +10,000 W, in 50 W increments. The flow includes an Inject node named `SET YOUR default Gridsetpoint Here` with an initial payload of `0 W`.

### Maximum charge/discharge power

The **3. Modbus Battery Charge/Discharge power** slider is a virtual inverter configuration value, not a direct Victron power command. Its range is 3,000–60,000 W in 500 W increments. The value is mapped to Solis register `33067` in units of 10 W (for example, 15,000 W is represented by register value 1,500).

This setting is saved in `/data/home/nodered/.node-red/ratedpower_state.txt` and restored at startup.

### 4. Modbus Battery Power Ask — virtual indicator

A separate Function node updates the Victron `victron-virtual-indicator` for the Tibber power request. It reads the signed 32-bit target from virtual registers `44106` and `44107`, combines the words high-word first, converts two's-complement signed values, and multiplies the result by 10 to obtain watts.

The indicator combines two independent Boolean states:

- Local control: `solis_victron_control_enabled`.
- External Remote Dispatch: `solis_tibber_active` (derived from `44100 = 1` and `44105 = 2`).

The current output behavior is:

| Modbus control | External control | Indicator value | Unit text |
|---|---|---:|---|
| OFF | OFF | `0` | `Contr. OFF \| ext. Contr. OFF` |
| OFF | ON | `0` | `Contr. OFF \| ext. Contr. ON` |
| ON | ON | Decoded Tibber power request | `W Grid Charge ON` or `W Grid Charge OFF` (or `W Grid Charge unknown`) |
| ON | OFF | `0` | `Contr. ON \| ext. Contr. OFF` |

Thus the numerical Tibber request is exposed only when local control and external Remote Dispatch are both active. In each of the other three combinations, the indicator is explicitly updated to zero so that it does not retain a previous power value. When both are active, the Unit text retains the existing grid-charge indication derived from `44108_grid_charge`.

If registers `44106` or `44107` are invalid or unavailable, the indicator uses `0` rather than forwarding an invalid number. The Function node's own Node-RED status text also includes the selected Unit text, the displayed power value and the grid-charge state. The indicator message uses topic `tibber_power_request` and writes the Victron virtual-indicator properties `/GenericInput/0/Value`, `/GenericInput/0/Status` and `/GenericInput/0/Settings/Unit`.

The Unit text `external control ON/OFF` is a logical Remote Dispatch state derived from the two control registers. It is not a test of TCP connectivity to the Tibber client.


### Persistence after restart

The flow stores the following VRM settings on the GX device:

| Setting | File |
|---|---|
| ESS Control state and legacy stored manual grid-setpoint value (not applied by current V3.1 control function) | `/data/home/nodered/.node-red/control_state.txt` |
| Rated power | `/data/home/nodered/.node-red/ratedpower_state.txt` |
| Single-/three-phase selection | `/data/home/nodered/.node-red/system_type.txt` |

The control-state file stores two comma-separated values: `control_enable,grid_setpoint`. For example, `0,200` means central control Off and a legacy stored grid-setpoint value of 200 W. The current V3.1 Tibber control function does not apply this stored grid-setpoint value to Victron. At startup, the flow reads and restores both values. Therefore, if **1. Modbus ESS Control** was saved as On before a restart, it is restored as On after startup. Take this into account when commissioning or servicing the GX device.

The rated-power and system-type files are also read during startup. If a stored value is invalid, the corresponding validation node rejects it rather than forwarding it as a valid setting.

## Victron ESS control and energy management

The flow contains two control functions in addition to the virtual Modbus server. This distinction is important:

- **Modbus writes** are stored in the proxy's virtual register/coil context. The Modbus server itself never forwards a write command to Victron.
- **The Node-RED control layer** reads the virtual Remote Dispatch registers and, when its central enable is active, deliberately sends selected ESS settings to Victron through the Victron output nodes.

The control layer is therefore not read-only. Enabling it can change the Victron ESS operating mode and AC power setpoint. Keep the central control disabled until the input data, output nodes and desired operating mode have been checked.

### Central control enable and operating modes

The main function is **Tibber Battery Control – Victron ESS**. Its central enable is stored as `solis_victron_control_enabled` and defaults to `false`. The VRM switch **1. Modbus ESS Control** and the Inject nodes `control_enable (ON)` and `control_enable (OFF)` set this value.

Tibber control is active only when central control is enabled, register `44100 = 1`, and register `44105 = 2`. The signed 32-bit target is read from registers `44106` and `44107`, high word first, and multiplied by 10 W.

When central control is Off or Tibber Remote Dispatch is not active, the function resets its PI state and clears the grid-setpoint override by sending `null` to output 2. It sends DESS payload `1` to output 1 and updates the GenericInput indicator on output 3. It does not apply the stored manual grid-setpoint value.

The legacy VRM slider **2. default Grid Setpoint in DESS mode (W)** and the `setGridpoint` message still store a manual value for compatibility with the existing flow and persistence file. The current V3.1 control function does not send this value to Victron. The default stored value is 200 W when no value has been loaded; it is not an active manual control path.

The current function sends DESS payload `1` when control is Off or Tibber is inactive, and payload `0` while Tibber control is active. These are the values sent by this flow; verify their interpretation against the configured Victron DESS output node.

The dispatch failsafe timer is maintained by the Modbus server. When it expires, the server clears the Remote Dispatch enable state and the control function no longer treats Tibber dispatch as active.

### Tibber Remote Dispatch PI controller

The requested battery power is limited separately to the configured virtual RatedPower (in watts). RatedPower is a battery-power limit; it is not the grid connection limit and is not used to clip the PI-corrected grid setpoint.

The controller compares the battery-power target with measured Victron battery power: positive means charging, negative means discharging. The error is target battery power minus measured battery power. A 25 W deadband suppresses small errors. Proportional and integral terms correct the AC grid-power setpoint; the integral resets when the target or control source changes. Anti-windup limits integral accumulation when the PI correction is saturated.

The proportional and integral gains are fixed, while the power limits scale with RatedPower relative to a 60 kW reference:

| Parameter | Current implementation |
|---|---:|
| Proportional gain (`KP`) | 0.60 |
| Integral gain (`KI`) | 0.015 |
| Deadband | 25 W |
| Maximum integral | 7,000 × scale |
| Maximum PI correction | 120,000 W × scale |
| Maximum grid setpoint before Peak Shaving | 120,000 W × scale |
| Maximum setpoint step per PI calculation | 3,000 W × scale (minimum 100 W) |
| Battery feedback freshness limit | 30 seconds |
| PI calculation interval | Each function invocation (normally 1 second) |
| Grid-setpoint output interval | 2 seconds |

`scale = RatedPower / 60,000`. If RatedPower is unavailable or zero, fallback constants are used. The battery target is clamped to RatedPower. The PI correction and grid setpoint are not clamped to battery RatedPower because battery power and grid power are different quantities.

If battery feedback is missing or stale, the function skips the PI correction for that invocation and uses the limited target as the corrected battery-power request. The function still requires fresh PV and home-load measurements; if either is missing or stale, it does not issue a new grid-setpoint message during that cycle.

The Node-RED status displays the requested Tibber power, measured battery power or `GEEN FEEDBACK`, PV surplus, the last grid-setpoint value offered by the function, Peak Shaving limits, RatedPower, maximum PI correction and DisableCharge state. It does not display the numerical PI correction itself.

The main function has three outputs: (1) Victron DESS control; (2) Victron ESS grid-setpoint override (`/Overrides/Setpoint`); and (3) GenericInput indicator object, including the Tibber power request and control state.

The current function does not expose a separate output for `DisableCharge`. It derives the grid-charge state from bits 4–5 of register `44108` and applies the PV-surplus charging limitation internally. Register `44109` remains in the virtual Remote Dispatch register area but is not connected to a Victron minimum-SOC output.

### Remote Dispatch register 44108

The function **Solis 44108 – Remote Dispatch functie-decoder** splits register `44108` into four two-bit fields:

| Bits | Field | Meaning |
|---|---|---|
| 0–1 | PV | PV setting |
| 2–3 | DO | DO/output setting |
| 4–5 | Grid | Grid charging setting |
| 6–7 | Backup | Backup setting |

When Tibber is not active, the control function internally uses grid-charge value `1` as its default state. In active Tibber mode it reads bits 4–5 directly from register `44108`.

The current mapping used by the function is:

- `1`: Grid Charge ON; the function sets `solis_disable_charge` to `0`.
- `2`: Grid Charge OFF; the function sets `solis_disable_charge` to `1`.
- `0` or `3`: not yet observed in the Tibber traffic checked so far. The current function does not update `solis_disable_charge` for these values, so the previously stored state remains in effect.

The indicator Unit text displays value `1` as `Grid Charge ON`, values `0` and `2` as `Grid Charge OFF`, and other values as unknown. This display mapping is not a complete vendor enum specification. Values `0` and `3` should not be assigned a confirmed vendor meaning until they have been observed and verified.

### PV-surplus charging limitation in Tibber mode

The current flow applies the Remote Dispatch `DisableCharge` request inside the **Tibber Battery Control – Victron ESS** function. There is no separate PV-surplus PI controller in this export.

When Tibber mode is active and `DisableCharge` is `1`, charging from the grid is blocked by limiting a positive battery-power target to the available PV surplus:

`PV surplus = max(0, PV power − home load)`

The target is first limited to the available surplus and then constrained again after PI correction. This prevents the PI correction from raising the requested charging power above the available PV surplus. A negative battery-power target (discharging) is not blocked by this charging limitation.

When the effective `solis_disable_charge` value is `0`, the decoded Tibber battery-power target is not restricted by PV surplus. When it is `1`, positive battery charging is limited to the available PV surplus. In OFF/no-Tibber mode, the grid-setpoint override is cleared; the function does not send a separate `DisableCharge` output.

The PV and home-load measurements must be valid and no older than 30 seconds for the Tibber control cycle to proceed. If either measurement is missing or stale, the function does not issue a new ESS setpoint for that cycle.

### Control safety and commissioning

Before enabling control on a live installation:

1. Confirm that the Victron input nodes report the correct grid, PV, home-load and battery measurements.
2. Check the sign conventions and confirm that positive battery power means charging in the control inputs.
3. Verify that the DESS control and grid-setpoint override outputs are connected to the intended Victron settings. The current flow has no separate `DisableCharge` or minimum-discharge-SOC output.
4. Start with central control disabled and verify the manual setpoint path.
5. Enable control only after the values and behavior have been checked.

The PI limits and data-age checks are software safeguards, not a substitute for Victron/BMS protections or supervised commissioning. Avoid wiring an ESS setting read node back into a write path without filtering or change detection; this can create rapid repeated writes and feedback-loop warnings.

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
| 33004–33019 | Synthetic serial number | ASCII bytes; `S2WLSTFAKE001`, not a physical inverter serial |
| 33021 | DSP firmware subversion | Emulated |
| 33029–33030 | Lifetime PV energy | Unsigned 32-bit value, high word first |
| 33035 | Daily PV energy | Not available; returns 0 |
| 33057–33058 | Total PV input power | Unsigned 32-bit watts, high word first |
| 33067 | Rated apparent power | Configurable virtual rated power from the VRM control; value in 10 VA units (W ÷ 10), e.g. 12,000 W = 1,200 |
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

## Changes documented on 18 December 2026

The following control and monitoring behavior was added or clarified in the Node-RED flow at that point in development (some details were superseded by the V3.1 control implementation below):

- The main ESS control function now publishes the Remote Dispatch register state as flow-context values: `solis_tibber_dispatch_enabled`, `solis_tibber_control_mode` and `solis_tibber_active`.
- The Remote Dispatch active flag is calculated from register `44100 = 1` and register `44105 = 2`, independently of the local `solis_victron_control_enabled` master switch.
- The earlier 44108 decoder design stored an effective grid-charge field in flow context. The current V3.1 Tibber control function reads bits 4–5 directly from the virtual register value.
- The Tibber power-request indicator combines local control and external Remote Dispatch state, explicitly writes zero in all states except local control ON plus external control ON, and retains the Grid Charge Unit text in that fully active state.
- The Tibber power request is decoded from registers `44106` and `44107` as signed 32-bit, high word first, with a scale factor of 10 W.
- The four indicator states and their Unit strings are documented in the section above.

These flow-context keys are Node-RED context values. They are not automatically equivalent to the file-backed persistence used for the central enable/manual grid setpoint, rated power or inverter phase selection. Configure persistent context storage separately if these additional values must survive a Node-RED restart.


## V3.1 changes — 19 December 2026

Version 3.1 extends the Victron ESS control layer with automatic Peak Shaving limits, RatedPower-based PI scaling, and a periodic grid-setpoint output/heartbeat. The existing proxy, register map, installation instructions, port-routing options, dashboard documentation and historical notes above are retained.

### Automatic RatedPower scaling

The Tibber Battery Control function reads the cached Solis RatedPower value from `solis_rated_power` and converts it to watts by multiplying the stored value by 10:

```javascript
const ratedRaw = Number(flow.get("solis_rated_power")) || 0;
const ratedW = ratedRaw > 0 ? ratedRaw * 10 : 0;
```

The PI limits scale relative to a 60 kW reference system. If RatedPower is unavailable or zero, the function uses its fallback constants.

| Parameter | Scaling at RatedPower | Purpose |
|---|---:|---|
| `MAX_INTEGRAL` | 7,000 × scale | Integral term limit |
| `MAX_CORRECTION` | 120,000 W × scale | Maximum PI correction |
| `MAX_SETPOINT` | 120,000 W × scale | Absolute software grid-setpoint limit |
| `MAX_STEP` | 3,000 W × scale | Maximum setpoint step per PI update |

`scale = RatedPower / 60,000`. The battery target is separately limited to the RatedPower value. The PI correction and grid setpoint are not clipped to battery RatedPower: battery power and grid power are different quantities.

These software limits are not the site's electrical connection protection. The active Victron ESS/grid limits and the installation's protective devices remain responsible for enforcing the actual connection limits.

### Victron Peak Shaving limits

The control function reads the Victron settings cached in Node-RED flow context:

| Flow context key | Victron setting | Unit |
|---|---|---|
| `solis_ac_input_limit` | `/Settings/CGwacs/AcInputLimit` | A per phase |
| `solis_ac_export_limit` | `/Settings/CGwacs/AcExportLimit` | A per phase |

The corresponding input nodes use service `com.victronenergy.settings`. Their message topics must be `AcInputLimit` and `AcExportLimit` so the cache function can store the values under the keys above.

The number of phases is determined from `solis_phase_type`:

- `2030`: single-phase.
- `2050`: three-phase.
- Missing or unrecognized phase type: defaults to three-phase.

The function estimates the total active-power limit using nominal phase voltage:

```javascript
limitW = currentLimitA * 230 * phaseCount;
```

The import and export limits are calculated independently. A missing, zero or invalid current limit falls back to `MAX_SETPOINT`. The effective limits are never wider than `MAX_SETPOINT`.

For example, at 20 A per phase on a three-phase 230 V system:

`20 A × 230 V × 3 = 13,800 W`

The final grid setpoint is clamped after the PI calculation and the normal maximum-step limiter:

- Positive setpoint: grid import, limited to the calculated import limit.
- Negative setpoint: grid export, limited to the calculated export limit.

This is a software limit on the setpoint sent to the Victron ESS override. It is not a direct measurement or guarantee of actual grid power. Actual grid power remains subject to the Victron ESS control behavior, configured limits, measurement accuracy and installation conditions. The calculation assumes balanced phases and nominal 230 V; it is an approximation of total three-phase power.

### Grid-setpoint output interval and heartbeat

The PI controller continues to calculate once per function invocation (normally once per second). The grid-setpoint output is offered to the second function output at most once every 2 seconds, including when the calculated value is unchanged.

If the desired setpoint remains unchanged for 30 seconds, the function sends a small heartbeat sequence:

| Time | Output 2 payload |
|---|---:|
| Normal operation | Current setpoint |
| Heartbeat start | Current setpoint − 1 W |
| 2 seconds after heartbeat start | Current setpoint − 1 W |
| 4 seconds after heartbeat start | Restore original setpoint |

A real setpoint change cancels an active heartbeat and restarts the unchanged-setpoint timer. The heartbeat is intended as a minimal change-and-restore event; it does not change the configured Peak Shaving limit.

**Important Node-RED output-node behavior:** the supplied Victron output node is configured with `onlyChanges: true` and a 2-second debounce. The Function node can therefore offer a message every 2 seconds, but the downstream output node may suppress repeated identical values. The two heartbeat pulse messages have the same value; do not assume that identical messages necessarily cause separate D-Bus writes.

The node status reports the most recently offered setpoint value held by the Function node. It is not an acknowledgement that the Victron D-Bus setting has accepted or applied that value.

### Central control OFF behavior

When central Victron control is Off, or Tibber Remote Dispatch is not active, the current V3.1 control function:

- Resets the stored PI state.
- Clears the grid-setpoint override by sending a `null` payload to output 2 (when a clear is required).
- Sends DESS payload `1` to the configured output node.
- Publishes the control indicator on output 3.

This V3.1 OFF behavior supersedes older descriptions above that describe passing the stored manual grid setpoint through while central control is Off. The legacy manual grid-setpoint value remains stored by the VRM control/persistence flow, but this current function does not apply it in the OFF/no-Tibber branch. It clears the override instead. The manual setpoint is therefore not an active control path in V3.1.

### Current function outputs

The V3.1 Tibber Battery Control function has three outputs:

1. Victron DESS control.
2. Victron ESS grid-setpoint override (`/Overrides/Setpoint`).
3. GenericInput indicator object, including the Tibber power request and control state.

The current function does not expose a separate output for `DisableCharge`; it applies the decoded grid-charge setting internally and uses it to constrain positive battery charging targets to PV surplus when charging is disabled from the grid.

### Commissioning checks for V3.1

Before enabling the controller, verify the following on the target GX device:

1. `solis_rated_power` is populated and the status shows the expected RatedPower in watts.
2. The phase type is correct (`2030` for one phase or `2050` for three phases).
3. The cached input and export current limits match the Victron settings and are expressed in amperes per phase.
4. The calculated Peak import/export limits match the expected values. For example, 20 A and three phases should show approximately 13,800 W in each direction.
5. The second function output is connected to the intended Victron `/Overrides/Setpoint` output node.
6. Verify OFF/clear behavior and the heartbeat on the live installation while monitoring both the offered setpoint and actual grid power.

The V3.1 control changes are software behavior and should be validated on the target installation. They do not replace Victron, inverter, BMS or electrical protection.

## License

This project is released under the MIT License.

## Acknowledgements

Developed to make live Victron GX measurements available to Solis-compatible Modbus TCP clients.
