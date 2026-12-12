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

When using this standard port-forwarding configuration, disable the built-in Victron Modbus TCP server to avoid conflicts with the intended port 502 configuration.

On the Cerbo GX:

1. Open **Settings**.
2. Select **Integrations**.
3. Open **Modbus TCP server**.
4. Disable the Modbus TCP server.

This disables the Modbus server running on the Cerbo GX itself. It does not disable outgoing Modbus TCP client connections from the Cerbo GX or Node-RED to other devices.

For example, the Cerbo GX can still communicate with an external SolarEdge, Fronius or other Modbus device using that device's own IP address and port 502.

### Option 2: Source-IP-based routing (recommended when both servers are needed)

This configuration allows the built-in Victron Modbus TCP server and the Node-RED Solis proxy to be accessed using the same Cerbo GX IP address and TCP port 502.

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

The proxy is read-only. Write requests are rejected.

## Home Assistant and MQTT

Home Assistant can read Victron system data without using the built-in Modbus TCP server.

Venus OS provides Victron system data through its MQTT interface. Home Assistant can use this interface to retrieve measurements from the Cerbo GX.

When using source-IP-based routing, Home Assistant can also continue to use the native Victron Modbus TCP server on port 502. The source-IP exclusion ensures that its Modbus requests are not redirected to the Solis proxy.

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
