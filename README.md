# Victron to Solis Modbus TCP Proxy

A Node-RED based, read-only virtual Solis S6-EH1P or S6-EH3P Modbus TCP server using live data from a Victron GX device.

This project converts live Victron system measurements into Solis-compatible Modbus registers. It allows systems and services that support Solis inverters to read Victron data as if it were coming from a Solis hybrid inverter.

## Features

- Emulates a Solis S6-EH1P or S6-EH3P inverter.
- Uses live measurements from a Victron GX device.
- Read-only Modbus TCP server.
- Supports Modbus function codes FC3 and FC4.
- Provides synthetic inverter identification and firmware information.
- Configurable single-phase or three-phase inverter model.
- Includes a dashboard for monitoring telemetry, register reads and Modbus requests.
- Rejects write requests; no commands are forwarded to the Victron system.
- Uses a cache with a 30-second stale-data timeout.

## Architecture

```text
Victron GX device
       |
       | Venus OS / Node-RED
       |
       v
  Cache and data mapping
       |
       v
Virtual Solis Modbus TCP server
       |
       | TCP port 1502
       | Optional port 502 forwarding
       |
       v
External Modbus TCP client
(e.g. Tibber or other compatible software)
```

## Requirements

- Victron GX device running Venus OS.
- Node-RED installed and enabled.
- Access to the Node-RED editor.
- Network access for the Modbus TCP client.
- SSH access to the GX device if port 502 forwarding is required.

## Installation

1. Open the Node-RED editor on your Victron GX device.
2. Import the flow JSON from this repository.
3. Deploy the flow.
4. Check that the required Victron data inputs are available.
5. Configure the inverter model if necessary.
6. Verify that the Modbus TCP server is listening on port 1502.

After deployment, check the dashboard and the incoming data. Some input measurements may not be available or may use different paths depending on the Victron installation. Adjust the relevant input nodes to match your system if measurements are missing or incorrect.

## Port 502 access

The Node-RED Modbus TCP server listens on TCP port **1502** by default.

On Venus OS, Node-RED runs without the privileges normally required to bind directly to ports below 1024. Therefore, the proxy uses port 1502 instead of the standard Modbus TCP port 502.

If your Modbus client requires port 502, you can configure persistent port forwarding on the Cerbo GX. Incoming connections to port 502 on the Cerbo GX are then redirected to the Node-RED server on port 1502.

### Example configuration

The following example assumes:

| Setting | Example |
|---|---|
| Cerbo GX IP address | `192.168.1.100` |
| Network interface | `eth0` |
| External Modbus port | `502` |
| Node-RED Modbus port | `1502` |

Replace the example IP address with the actual fixed IP address of your Cerbo GX.

### Add persistent port forwarding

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
#!/bin/bash

iptables -t nat -C PREROUTING -i eth0 -p tcp --dport 502 -j DNAT --to-destination 192.168.1.100:1502 2>/dev/null || \
iptables -t nat -A PREROUTING -i eth0 -p tcp --dport 502 -j DNAT --to-destination 192.168.1.100:1502
```

Replace `192.168.1.100` with the actual IP address of your Cerbo GX.

If `/data/rcS.local` already contains other commands, keep them. Add the forwarding rule without removing the existing configuration.

The `-C` check prevents duplicate rules from being added when the startup script runs more than once.

6. Save the file and make it executable:

```bash
chmod +x /data/rcS.local
```

7. Execute the script manually to activate the rule immediately:

```bash
/data/rcS.local
```

8. Check that the rule is present:

```bash
iptables -t nat -L PREROUTING -n -v
```

9. Reboot the Cerbo GX.

10. After reboot, check the rule again:

```bash
iptables -t nat -L PREROUTING -n -v
```

If the DNAT rule is present after reboot, the persistent configuration is working.

This configuration has been tested across reboots on a Cerbo GX MK1. It has not been independently verified on every Venus OS hardware version.

### Disable the built-in Victron Modbus TCP server

The built-in Victron Modbus TCP server listens on port 502 on the Cerbo GX itself. When using this port-forwarding configuration, disable the built-in server to avoid conflicts with the proxy setup.

On the Cerbo GX:

1. Open **Settings**.
2. Select **Integrations**.
3. Open **Modbus TCP server**.
4. Disable the Modbus TCP server.

This disables the Modbus server running on the Cerbo GX itself. It does **not** disable outgoing Modbus TCP client connections from the Cerbo GX or Node-RED to other devices.

For example, the Cerbo GX can still communicate with an external SolarEdge, Fronius or other Modbus device using that device's own IP address and port 502. Their Modbus servers and connections are not affected by this configuration.

The forwarding rule only applies to incoming TCP connections addressed to port 502 on the Cerbo GX.

### Home Assistant and MQTT

Home Assistant can continue to read Victron system data without using the built-in Modbus TCP server.

Venus OS provides Victron system data through its MQTT interface. Home Assistant can use this interface to retrieve measurements from the Cerbo GX.

Disabling the built-in Modbus TCP server therefore does not prevent Home Assistant from accessing Victron telemetry through MQTT.

## Verify the configuration

After installation and configuration, verify the following:

### Check the Node-RED server

On the Cerbo GX, check that Node-RED is listening on port 1502:

```bash
netstat -lnt | grep 1502
```

### Check port forwarding

Check that the forwarding rule is present:

```bash
iptables -t nat -L PREROUTING -n -v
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

- With port forwarding: connect to port `502`.
- Without port forwarding: connect to port `1502`.
- Use the appropriate register addresses from the register map.
- Test reading with FC3 or FC4.

The proxy is read-only. Write requests are rejected.

## Important notes

- The Cerbo GX should have a fixed IP address or DHCP reservation.
- The example forwarding rule uses network interface `eth0`. Check your network interface if your installation uses a different interface.
- Node-RED listens on port `1502`; port `502` is optional and requires forwarding.
- Do not expose the Modbus TCP server directly to the public internet. Use a trusted local network or a secure VPN connection.

## Verify input measurements

After deploying the flow, check the dashboard to confirm that the measurements are being received correctly.

The proxy depends on the available Venus OS data and the configured Node-RED input paths. Depending on the installation, some measurements may not be available immediately.

Check at least:

- PV power.
- Grid power.
- Battery power.
- Battery state of charge (SOC).
- Home consumption.
- Lifetime PV energy.

If a measurement is missing or incorrect, check the corresponding input node and adjust its Venus OS path or configuration to match the installation.

## Configuration

The proxy supports two inverter model selections:

| Model code | Inverter type |
|---|---|
| `2030` | Solis S6-EH1P – single-phase LV hybrid |
| `2050` | Solis S6-EH3P – three-phase LV hybrid |

The default selection is `2050`.

The inverter type can be changed through the dashboard.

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
| 33035 | Daily energy |
| 33057–33058 | PV power |
| 33067 | Rated apparent power |
| 33069 | HMI firmware subversion |
| 33121 | Operating status |
| 33135 | Battery charge/discharge direction |
| 33139 | Battery state of charge (SOC) |
| 33140 | Battery state of health (SOH) |
| 33146–33147 | Home load |
| 33149–33150 | Battery power |
| 33263–33264 | Grid power |
| 35000 | Inverter phase type |
| 43010 | Maximum SOC |
| 43011 | Minimum SOC |

Unsupported registers return zero.

The serial number is synthetic and is not the serial number of a physical Solis inverter.

## Power conventions

Victron and Solis use different sign conventions for some measurements. The proxy converts the values where required.

- Grid power: Victron positive values indicate import and negative values indicate export. The proxy converts this to the Solis convention.
- Battery power: Victron positive values indicate charging and negative values indicate discharging. The proxy provides the Solis battery direction and power representation.

## Data handling

The proxy uses cached Victron measurements.

- Cache timeout: 30 seconds.
- Measurements older than the timeout are considered stale.
- The dashboard indicates whether the data is currently live or stale.
- Unsupported registers return zero.
- Modbus write requests are rejected.

## Limitations

This project provides a virtual Modbus interface. It does not turn the Victron system into a physical Solis inverter.

- The proxy does not communicate with a physical Solis inverter.
- Inverter identification and firmware information are simulated.
- The synthetic serial number is not a real Solis serial number.
- The register map implements only the registers required by the current application.
- Unsupported registers return zero.
- No Modbus write commands are forwarded to Victron.
- Compatibility may vary between Solis models and software versions.

The simulated firmware identification values are an emulation profile and are not verified firmware versions from a physical inverter.

## License

This project is released under the MIT License.

## Acknowledgements

Developed to make live Victron GX measurements available to Solis-compatible Modbus TCP clients.
