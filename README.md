# Victron to Solis Modbus TCP Proxy

A Node-RED based virtual Solis S6-EH1P / S6-EH3P Modbus TCP interface for Victron GX systems running Venus OS.

The flow collects live Victron measurements, maps them to a selected set of Solis-compatible registers and serves them over Modbus TCP. It also emulates the Solis Remote Dispatch register area in virtual storage. **Modbus writes never issue control commands to Victron or to connected equipment.**

This project is intended for monitoring, data integration and protocol testing. It is not a physical Solis inverter and must not be used for safety-critical control.

## Features

- Virtual Solis S6-EH1P single-phase or S6-EH3P three-phase low-voltage inverter profile.
- Modbus TCP server on port `1502`.
- FC3 and FC4 return the same mapped register values.
- Victron live telemetry for grid, PV, battery and household consumption.
- Combines up to two AC PV sources and two DC solar-charger sources.
- Combines the available L1, L2 and L3 household-consumption measurements.
- 30-second measurement freshness timeout.
- FlowFuse Dashboard 2.0 with live/stale indication and inverter-type selector.
- Register-read logging, including requested ranges and daily request counts.
- Modbus write-attempt logging.
- Virtual Remote Dispatch register storage (44100–44199); writes are not forwarded to Victron.
- Synthetic inverter serial number and simulated firmware identification.
- Optional port 502 access using persistent iptables DNAT forwarding.

## Architecture

```text
Victron GX / Venus OS
        |
        v
Victron Node-RED input nodes
        |
        v
Central telemetry cache
        |
        +------> Solis register mapping
        |                 |
        |                 v
        |          Modbus TCP server :1502
        |                 |
        |                 v
        |          Modbus TCP client
        |
        +------> FlowFuse Dashboard 2.0
        |
        +------> Read / write activity logs

Remote Dispatch writes
        |
        v
Virtual register storage only
(no Victron control commands)
```

## Requirements

- Victron GX device running Venus OS with Node-RED enabled.
- Victron Node-RED integration package: `@victronenergy/node-red-contrib-victron`.
- FlowFuse Dashboard 2.0: `@flowfuse/node-red-dashboard`.
- Network connectivity between the GX device and the Modbus TCP client.
- SSH access to the GX device only if port 502 forwarding is required.

The flow export currently specifies:

| Node-RED module | Version in flow export |
|---|---:|
| `@victronenergy/node-red-contrib-victron` | `1.7.31` |
| `@flowfuse/node-red-dashboard` | `1.32.0` |

The dashboard uses Dashboard 2.0 nodes. It is not built for the legacy Node-RED Dashboard 1.x package.

## Installation

1. Back up the existing Node-RED flows on the GX device.
2. Enable Node-RED on Venus OS.
3. Install or update the required Node-RED modules listed above.
4. Download `victron-solis-modbus.json` from this repository.
5. In the Node-RED editor, choose **Menu → Import** and import the JSON file.
6. Deploy the flow.
7. Open the dashboard at the GX device's Node-RED Dashboard URL, normally `http://<GX-IP>:1880/dashboard/proxy`.
8. Select the correct virtual inverter type.
9. Verify the input measurements and Modbus communication before connecting the intended client.

The Modbus server listens on TCP port `1502` by default. A client that supports a custom port can connect directly to that port.

## Important: verify the inputs after deployment

Venus OS service names and device instance numbers depend on the connected equipment. The input nodes in the example flow reflect one installation and may not match another GX system.

After deploying, check the dashboard and the Node-RED input nodes. **Do not assume that every input works immediately or that a missing value means zero.** Adjust the service instance, D-Bus path or node configuration where necessary.

### Inputs used by the flow

| Measurement | Victron service | D-Bus path |
|---|---|---|
| Grid power | `com.victronenergy.grid/30` | `/Ac/Power` |
| AC PV 1 power | `com.victronenergy.pvinverter/20` | `/Ac/Power` |
| AC PV 2 power | `com.victronenergy.pvinverter/21` | `/Ac/Power` |
| DC PV 1 power | `com.victronenergy.solarcharger/277` | `/Yield/Power` |
| DC PV 2 power | `com.victronenergy.solarcharger/278` | `/Yield/Power` |
| AC PV 1 lifetime energy | `com.victronenergy.pvinverter/20` | `/Ac/Energy/Forward` |
| AC PV 2 lifetime energy | `com.victronenergy.pvinverter/21` | `/Ac/Energy/Forward` |
| DC PV 1 lifetime energy | `com.victronenergy.solarcharger/277` | `/Yield/System` |
| DC PV 2 lifetime energy | `com.victronenergy.solarcharger/278` | `/Yield/System` |
| Battery SOC | `com.victronenergy.system` | `/Dc/Battery/Soc` |
| Battery DC power | `com.victronenergy.battery/512` | `/Dc/0/Power` |
| Home consumption L1 | `com.victronenergy.system` | `/Ac/Consumption/L1/Power` |
| Home consumption L2 | `com.victronenergy.system` | `/Ac/Consumption/L2/Power` |
| Home consumption L3 | `com.victronenergy.system` | `/Ac/Consumption/L3/Power` |
| Battery voltage | `com.victronenergy.system` | `/Dc/Battery/Voltage` |
| Battery capacity | `com.victronenergy.system` | `/Dc/Battery/Capacity` |
| Battery SOH | `com.victronenergy.battery/512` | `/Soh` |
| Minimum SOC | `com.victronenergy.settings` | `/Settings/CGwacs/BatteryLife/MinimumSocLimit` |
| System name | `com.victronenergy.settings` | `/Settings/SystemSetup/SystemName` |

The service instance numbers `20`, `21`, `30`, `277`, `278` and `512` are examples from the exported flow, not universal identifiers. Select the actual services available on the target GX device.

PV power and lifetime-energy sources are optional. The flow sums the available, fresh AC and DC PV sources. Household load is calculated from the available, fresh L1/L2/L3 consumption values. If an input is missing, verify the corresponding source before relying on its register value.

### Freshness and cache behaviour

- Telemetry is timestamped when received.
- A measurement is considered fresh for up to 30 seconds.
- The dashboard reports the overall status as LIVE or STALE DATA. The required dashboard inputs are grid power, battery power, battery SOC and home load.
- PV and lifetime-energy sources can be absent without invalidating the other available PV sources.
- Missing or stale measurements are not treated as verified live measurements. The dashboard displays unavailable values as such.
- A two-second tick refreshes the derived cache and dashboard.

## Inverter type

Select the virtual inverter type from the dashboard:

| Register 35000 | Virtual model | Description |
|---:|---|---|
| `2030` | Solis S6-EH1P | Single-phase low-voltage hybrid, 48 V |
| `2050` | Solis S6-EH3P | Three-phase low-voltage hybrid, 48 V |

The flow defaults to `2050`. The startup inject node sets this value after a Node-RED restart. To change the startup default, edit the inject node named **2030 for 1f, 2050 for 3f** and deploy again. The dashboard selector changes the reported model while Node-RED is running; change the startup inject as well if the selection must persist after a restart.

## Modbus TCP configuration

| Setting | Value |
|---|---|
| Protocol | Modbus TCP |
| Node-RED listening port | `1502` |
| Optional external port | `502` using iptables DNAT |
| Default virtual model | S6-EH3P (`2050`) |
| Telemetry access | FC3 and FC4 |
| Remote Dispatch area | Virtual register storage |
| Write forwarding to Victron | None |

### Direct connection on port 1502

If the Modbus client supports a custom port, connect to:

- Host: `<GX-IP>`
- Port: `1502`

### Optional standard port 502 forwarding

On Venus OS, Node-RED normally runs without permission to bind directly to privileged TCP ports below 1024. The flow therefore listens on port 1502. If a client requires port 502, an iptables DNAT rule can redirect incoming TCP connections from port 502 to port 1502.

**For the simple all-clients-forwarded configuration, disable the built-in Victron Modbus TCP server first.** Otherwise the native server may occupy port 502 and interfere with the forwarding setup.

On the GX device:

1. Open **Settings → Integrations → Modbus TCP server**.
2. Disable the built-in Victron Modbus TCP server.
3. Confirm the GX device IP address and Ethernet interface. The example below uses `192.168.1.100` and `eth0`.

To make the rule persistent across normal reboots, use `/data/rcS.local`.

Check whether the file exists:

```bash
ls -l /data/rcS.local
```

Create it if necessary:

```bash
touch /data/rcS.local
```

Edit the file:

```bash
nano /data/rcS.local
```

Add the following lines, replacing the example IP address and interface with the actual values:

```sh
#!/bin/sh

CERBO_IP="192.168.1.100"
INTERFACE="eth0"

/usr/sbin/iptables -t nat -C PREROUTING \
    -i "$INTERFACE" -p tcp -d "$CERBO_IP/32" --dport 502 \
    -j DNAT --to-destination "$CERBO_IP:1502" 2>/dev/null || \
/usr/sbin/iptables -t nat -A PREROUTING \
    -i "$INTERFACE" -p tcp -d "$CERBO_IP/32" --dport 502 \
    -j DNAT --to-destination "$CERBO_IP:1502"
```

If `/data/rcS.local` already contains other commands, keep them and add the rule; do not replace unrelated startup configuration.

Make the script executable and run it once:

```bash
chmod +x /data/rcS.local
sh /data/rcS.local
```

Check the rule:

```bash
/usr/sbin/iptables -t nat -L PREROUTING -n -v
```

Then reboot the GX device and check again to verify that the startup script restores the rule.

**Important:** The all-clients-forwarded configuration requires the built-in Victron Modbus TCP server to be disabled. If you need the native Victron Modbus server and this virtual Solis proxy on the same IP and port 502, use a source-IP-based DNAT exclusion instead. In that arrangement, exclude the IP address of the client that must continue to reach the native Victron server; redirect the other clients to port 1502. Verify the actual source IP used by the client.

The example uses a fixed GX IP address and `eth0`; verify both on the target installation. Custom startup scripts and firewall rules should be tested after Venus OS updates. Do not expose Modbus TCP ports 502 or 1502 directly to the public internet.

## Modbus function codes

| Function code | Name | Behaviour |
|---:|---|---|
| FC1 | Read Coils | Reads virtual coil storage; unset coils return 0 |
| FC2 | Read Discrete Inputs | Reads the same virtual coil storage |
| FC3 | Read Holding Registers | Reads the mapped register cache |
| FC4 | Read Input Registers | Reads the same mapped register cache as FC3 |
| FC5 | Write Single Coil | Stores a virtual coil value |
| FC6 | Write Single Register | Stores a virtual register value unless the address is protected |
| FC8 | Diagnostics | Echoes the request |
| FC15 | Write Multiple Coils | Stores virtual coil values |
| FC16 | Write Multiple Registers | Stores virtual register values except protected addresses |
| FC17 | Report Slave ID | Returns the selected virtual inverter model |
| FC22 | Mask Write Register | Updates virtual register storage unless the address is protected |
| FC23 | Read/Write Multiple Registers | Writes virtual values and returns the requested register data |
| FC43 / MEI 14 | Read Device Identification | Returns emulated vendor, model and version identification |

Unsupported function codes return a Modbus exception response. FC3 and FC4 deliberately expose the same register values for client compatibility.

### Important write behaviour

This version is not strictly read-only at the Modbus protocol level: it accepts supported write requests for virtual registers and coils.

- Writable values are stored in Node-RED flow context in the virtual cache.
- The Remote Dispatch register area `44100–44199` is virtual.
- Writes to protected live telemetry and inverter-identification registers are acknowledged and logged, but do not override the live values.
- Write requests are logged with the client address, function code, register range, values and application status.
- No write is forwarded to Victron D-Bus, ESS settings, a battery, an inverter or other connected equipment.
- A successful Modbus write response therefore confirms only that the virtual request was handled; it does not mean that the Victron system or a physical inverter changed state.

The virtual Remote Dispatch implementation is for compatibility and testing. Register semantics and control values must be validated against the applicable Solis protocol documentation and the intended client. Do not assume that a virtual write controls the Victron installation.

## Modbus register map

The flow implements a selected register set, not the complete Solis register specification. Multi-register values are transmitted high word first.

| Register(s) | Description | Format / notes |
|---|---|---|
| 33000 | Product model code | Simulated identification |
| 33001 | DSP firmware major | Simulated identification |
| 33002 | HMI firmware major | Simulated identification |
| 33003 | Protocol version | Simulated identification |
| 33004–33019 | Serial number | Synthetic ASCII serial: `S2WLSTFAKE001` |
| 33021 | DSP firmware subversion | Simulated identification |
| 33029–33030 | Lifetime PV energy | Unsigned 32-bit value, kWh |
| 33035 | Daily PV energy | Unavailable; returns 0 |
| 33057–33058 | Total PV power | Unsigned 32-bit, W |
| 33067 | Rated apparent power | Unavailable; returns 0 |
| 33069 | HMI firmware subversion | Simulated identification |
| 33121 | Battery operating status | 1 when battery power and SOC inputs are fresh; otherwise 0 |
| 33135 | Battery charge/discharge direction | 0 = charging or idle; 1 = discharging |
| 33139 | Battery SOC | Percent |
| 33140 | Battery SOH | Percent; defaults to 100 if no valid value is configured |
| 33141 | Battery voltage | 0.01 V resolution |
| 33146–33147 | Home consumption | Unsigned 32-bit, W |
| 33149–33150 | Battery power | Signed 32-bit, W |
| 33263–33264 | Grid power | Signed 32-bit, W; Solis sign convention |
| 34502 | Remote Dispatch capability | `0xAA55` (emulated) |
| 34503 | Remote Dispatch version | `1` (emulated) |
| 34504 | Remote Dispatch status | `0` default / inactive |
| 35000 | Virtual inverter type | `2030` or `2050` |
| 43010 | Maximum battery SOC | Percent; default 100 |
| 43011 | Minimum battery SOC | Percent; read from Venus setting |
| 43019 | Battery capacity | Ah |
| 44100–44104 | Remote Dispatch system settings | Virtual values; see below |
| 44105–44115 | Remote Dispatch real-time control area | Virtual values; meanings partly provisional |
| 44116–44199 | TOU control area | Zero placeholders; no TOU schedule is implemented |

Unsupported or unavailable registers return zero. The dashboard distinguishes requested registers from registers that have not been requested and identifies simulated or unavailable values.

### Remote Dispatch virtual register defaults

The flow initializes the following values only when a value is not already present in virtual storage:

| Register | Initial value | Description in this emulation |
|---:|---:|---|
| 44100 | 1 | Master-switch field; protocol meaning to verify |
| 44101 | 5 | Failsafe timeout field; provisional minutes |
| 44102 | 0 | System-limit field; provisional |
| 44103 | 0 | Import-limit field; provisional |
| 44104 | 0 | Export-limit field; provisional |
| 44105 | 1 | Real-time mode / standby field; provisional |
| 44106 | 0 | Power target high word |
| 44107 | 0 | Power target low word |
| 44108 | 0 | Function-switch field; provisional |
| 44109–44115 | 0 | Unverified parameters |
| 44116–44199 | 0 | TOU schedule placeholders |

These descriptions document the current emulation layout, not a confirmed implementation of every Solis control semantic. The values are virtual storage only and do not control Victron ESS or battery operation.

## Power conventions and calculations

### Grid power

Victron grid power uses positive values for import and negative values for export. The proxy inverts the sign for the Solis grid register:

- Positive Solis register value = export.
- Negative Solis register value = import.

### Battery power

The battery input uses the Victron battery service. The mapped signed battery-power value follows the input sign:

- Positive = charging.
- Negative = discharging.

Register 33135 reports direction separately: `0` for charging or idle and `1` for discharging.

### PV power

The proxy adds the available, fresh values from AC PV 1, AC PV 2, DC PV 1 and DC PV 2. The result is exposed as total PV power in registers 33057–33058.

### Home consumption

The proxy adds the available, fresh L1, L2 and L3 consumption measurements. The total is exposed in registers 33146–33147.

### Lifetime energy

Available AC and DC lifetime-energy counters are combined and exposed in registers 33029–33030. Daily PV energy is not implemented and register 33035 returns zero.

## Dashboard and diagnostics

The FlowFuse Dashboard 2.0 page provides:

- GX system name and selected virtual inverter type.
- LIVE / STALE DATA status.
- PV, grid, battery and home-consumption measurements.
- Battery SOC, SOH, voltage, capacity and SOC limits.
- Simulated firmware and inverter identification.
- Virtual Remote Dispatch capability, version, status and register values.
- Register values exposed to Modbus clients.
- FC3 / FC4 request counts and last-request information.
- Requested register ranges, daily totals and a reset-counters action.
- Modbus write-attempt history, including client, function code, target registers, values and whether a write was applied to virtual storage or protected.

The dashboard is a monitoring interface. It does not provide direct Victron control through the Modbus proxy.

## Verification and troubleshooting

### Check the Node-RED listener

On the GX device:

```bash
netstat -lnt | grep 1502
```

The Node-RED Modbus TCP server should be listening on port 1502.

### Check port 502 forwarding

If DNAT is configured:

```bash
/usr/sbin/iptables -t nat -L PREROUTING -n -v
```

### Test network connectivity

From another device on the same LAN:

```bash
nc -zv <GX-IP> 1502
```

If port 502 forwarding is configured, test:

```bash
nc -zv <GX-IP> 502
```

### Test Modbus reads

Use a Modbus TCP client such as QModMaster:

- Host: GX device IP address.
- Port: 1502, or 502 if forwarding is configured.
- Read using FC3 or FC4.
- Read register 35000 to verify the selected model code.
- Read 33057–33058 to inspect total PV power.
- Read 33139 for battery SOC.
- Read 33146–33147 for home consumption.
- Read 33263–33264 for grid power.
- Read 34502–34504 and 44100–44116 to inspect the virtual Remote Dispatch area.

Check the dashboard and input nodes if values are missing, stale or implausible. Confirm the actual D-Bus service instance and path on the target GX device.

## Limitations and safety

- This is a virtual Modbus interface, not a physical Solis inverter.
- The register map is partial and is not a complete Solis protocol implementation.
- Firmware, model identification and serial number are simulated.
- The synthetic serial number is not a real inverter serial number.
- Daily PV energy and rated apparent power are unavailable and return zero.
- Some telemetry depends on the connected Victron equipment and correct local input-node configuration.
- Remote Dispatch registers are emulated in virtual storage. Their control semantics are not fully verified.
- Modbus writes are never forwarded to Victron or connected equipment.
- Compatibility can vary between Solis models, firmware versions and client implementations.
- The proxy must not replace inverter protection, battery management, grid protection or other safety-critical functions.

Do not expose Modbus TCP ports 502 or 1502 directly to the public internet. Restrict access to trusted local network clients.

## License

This project is released under the MIT License.

## Acknowledgements

Developed to make selected live Victron GX measurements available to Solis-compatible Modbus TCP clients and to provide a virtual Remote Dispatch register interface for integration testing.
