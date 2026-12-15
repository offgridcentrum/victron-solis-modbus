# Victron to Solis Modbus TCP Proxy

A Node-RED based virtual Solis S6-EH1P / S6-EH3P Modbus TCP interface using live data from a Victron GX device running Venus OS.

This project converts live Victron system measurements into a selected set of Solis-compatible Modbus registers. It also emulates the Solis Remote Dispatch register area in virtual storage. Supported Modbus writes are handled locally by the proxy; **no write is forwarded to Victron, ESS settings, a battery, an inverter or other connected equipment.** This is a virtual interface, not a physical Solis inverter.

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

The inverter type can be changed through the dashboard.

The selected value is reported through Modbus register `35000`.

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

The proxy implements a selection of Solis-compatible registers.

| Register | Description |
|---|---|
| 33000 | Product model code |
| 33001 | DSP firmware major version |
| 33002 | HMI firmware major version |
| 33003 | Protocol version |
| 33004–33019 | Synthetic serial number |
| 33021 | DSP firmware subversion |
| 33029–33030 | Lifetime PV energy |
| 33035 | Daily energy (currently unavailable; returns zero) |
| 33057–33058 | PV power |
| 33067 | Rated apparent power (unavailable; returns 0) |
| 33069 | HMI firmware subversion |
| 33121 | Operating status |
| 33135 | Battery charge/discharge direction |
| 33139 | Battery state of charge (SOC) |
| 33140 | Battery state of health (SOH) |
| 33141 | Battery voltage |
| 33146–33147 | Home load |
| 33149–33150 | Battery power |
| 33263–33264 | Grid power |
| 34502 | Remote Dispatch capability signature (`0xAA55`, emulated) |
| 34503 | Remote Dispatch protocol version (`1`, emulated) |
| 34504 | Remote Dispatch status (default `0`, emulated) |
| 35000 | Inverter phase type |
| 44100–44104 | Virtual Remote Dispatch settings |
| 44105–44115 | Virtual Remote Dispatch real-time control area; some meanings provisional |
| 44116–44199 | TOU schedule placeholders (zero; no schedule implemented) |
| 43010 | Maximum SOC |
| 43011 | Minimum SOC |
| 43019 | Battery capacity (Ah) |

The register map is a selection of registers required by the current application. It is not a complete implementation of the Solis Modbus register specification.

Unsupported registers return zero.

The serial number is synthetic and is not the serial number of a physical Solis inverter.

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

The proxy is intended for monitoring and data integration. It must not be used as a replacement for inverter protection, battery management or other safety-critical control functions.

## License

This project is released under the MIT License.

## Acknowledgements

Developed to make live Victron GX measurements available to Solis-compatible Modbus TCP clients.
