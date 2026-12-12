# Victron to Solis Modbus TCP Proxy

A Node-RED based, read-only virtual Solis S6-EH1P or S6-EH3P Modbus TCP server using live data from a Victron GX device.

This project converts live Victron system measurements into Solis-compatible Modbus registers. It allows external systems that expect a Solis inverter to read selected energy data from a Victron installation.

## Features

- Emulates a virtual Solis S6-EH1P or S6-EH3P inverter, depending on the selected phase configuration.
- Runs directly on a Victron GX device using Node-RED.
- Modbus TCP server on port `1502`.
- Optional access through the standard Modbus TCP port `502` using an iptables DNAT rule.
- Persistent port forwarding across reboots using the Venus OS `/data/rcS.local` startup script.
- Read-only implementation: write requests are rejected.
- Supports single-phase and three-phase low-voltage configurations.
- Selectable inverter type:
  - `2030` – Solis S6-EH1P, single-phase LV hybrid.
  - `2050` – Solis S6-EH3P, three-phase LV hybrid.
- Provides battery power, battery state of charge, grid power, PV power and home consumption.
- Supports multiple AC and DC PV sources.
- Combines available home-consumption phase measurements.
- Handles missing or outdated measurements.
- Uses a synthetic device serial number.
- Daily PV energy is explicitly reported as unavailable.
- Includes a live monitoring dashboard.

## Architecture

Victron GX measurements are collected through Node-RED input nodes and stored in a time-limited cache.

The Modbus server makes the cached measurements available through a virtual Solis register map.

```text
Victron GX services
       |
       v
Node-RED input nodes
       |
       v
Measurement cache
       |
       v
Solis register mapping
       |
       v
Modbus TCP server :1502
       |
       v
External Modbus client
```

## Requirements

- Victron GX device (Cerbo GX or compatible device).
- Venus OS with Node-RED support.
- Node-RED enabled.
- Node-RED Dashboard 2.0 (FlowFuse Dashboard).
- Modbus TCP client.
- Network connection between the GX device and the Modbus client.

### Node-RED Dashboard 2.0

The dashboard interface requires **FlowFuse Dashboard (Node-RED Dashboard 2.0)**.

Required Node-RED package:

`@flowfuse/node-red-dashboard`

Installation instructions:

[FlowFuse Dashboard 2.0 – Getting Started](https://dashboard.flowfuse.com/getting-started)

The flow uses Dashboard 2.0 nodes and is not compatible with the legacy Node-RED Dashboard 1.x nodes.

## Installation

1. Enable Node-RED on your Victron GX device.
2. Open the Node-RED editor.
3. Install FlowFuse Dashboard 2.0 if it is not already installed.
4. Download `victron-solis-modbus.json` from this repository.
5. Import the JSON file into Node-RED.
6. Deploy the flow.
7. Select the inverter type:
   - `2030` for single-phase LV (S6-EH1P).
   - `2050` for three-phase LV (S6-EH3P).
8. Allow the measurement cache to populate.
9. Verify the input nodes before connecting an external Modbus client.

**Important:** The Node-RED Modbus TCP server listens on port `1502`. Ensure that this port is available and reachable from the client network. Do not expose the Modbus TCP server directly to the public internet.

## Port 502 access

The Node-RED Modbus TCP server listens on port `1502`.

On Venus OS, Node-RED runs under an unprivileged user. Binding directly to TCP port `502` is therefore not available by default because ports below `1024` require elevated privileges or additional capabilities.

To provide access through the standard Modbus TCP port `502`, an iptables DNAT rule forwards incoming TCP connections on port `502` to the existing Node-RED server on port `1502`.

### Disable the built-in Victron Modbus TCP server

The Cerbo GX has its own built-in Modbus TCP server, which normally uses TCP port `502`.

When using the optional port forwarding configuration, this built-in server must be disabled so that incoming Modbus TCP connections to the Cerbo GX on port `502` can be forwarded to the Node-RED Modbus TCP server on port `1502`.

**Important: Disabling the built-in Victron Modbus TCP server does NOT disable Modbus TCP client functionality.**

There is an important distinction between a Modbus TCP server and a Modbus TCP client:

- **Modbus TCP server:** The Cerbo GX provides its own Modbus registers that external devices can read. This built-in server must be disabled for the port `502` forwarding configuration.
- **Modbus TCP client:** The Cerbo GX and Node-RED can still initiate Modbus TCP connections to other devices, such as SolarEdge, Fronius or other PV inverters.
- **Other Modbus devices:** Modbus TCP servers running on other devices and their own IP addresses are not affected.

For example, the following communication remains possible:

| Connection | Status |
|---|---|
| External client → Cerbo GX port `502` → Node-RED port `1502` | Enabled through DNAT |
| Cerbo GX / Node-RED → SolarEdge inverter port `502` | Unaffected |
| Cerbo GX / Node-RED → Fronius inverter port `502` | Unaffected |
| Cerbo GX / Node-RED → Other external Modbus TCP devices | Unaffected |
| External client → Built-in Victron Modbus TCP server | Disabled |

The DNAT rule only matches incoming TCP connections addressed to the Cerbo GX IP address on port `502`. It does not redirect connections to other devices on the network.

**You do not need to change the IP address, port or Modbus configuration of your existing PV inverters.**

**Home Assistant users: MQTT remains available**

Disabling the built-in Victron Modbus TCP server does **not** disable MQTT communication with the Cerbo GX.

Home Assistant can continue to monitor the Victron system through the Venus OS MQTT interface. MQTT provides access to Victron D-Bus measurements and is generally the preferred approach for reading Victron system data.

| Connection | Effect |
|---|---|
| Home Assistant → Cerbo GX via MQTT | Unaffected |
| Node-RED → Cerbo GX via MQTT | Unaffected |
| Home Assistant → Cerbo GX via built-in Modbus TCP | Disabled |
| External Modbus client → Cerbo GX port 502 → Node-RED port 1502 | Available through DNAT |

If you already use MQTT to integrate your Victron system with Home Assistant, no changes to that connection are required.

Only applications that specifically rely on the Cerbo GX's built-in Modbus TCP server need an alternative. They can use MQTT where supported, or connect to another Modbus TCP server.
#### Disable the built-in server

On the Cerbo GX:

1. Open the GX device menu.
2. Navigate to **Settings → Integrations → Modbus TCP server**.
3. Disable the built-in Modbus TCP server.
4. Verify that the service is disabled before continuing.

Your existing Modbus TCP connections from the Cerbo GX or Node-RED to external PV inverters do not need to be changed.

### Example configuration

The following example uses:

| Setting | Value |
|---|---|
| Cerbo GX IP address | `192.168.1.100` |
| Network interface | `eth0` |
| External Modbus TCP port | `502` |
| Node-RED Modbus TCP port | `1502` |

Adjust the IP address and network interface to match your own installation.

### Add persistent port forwarding

A manually added iptables rule is temporary and disappears after a Cerbo GX reboot.

Venus OS provides a startup mechanism using `/data/rcS.local`. The startup mechanism executes this script during system startup when the file exists and has executable permissions.

**The file `/data/rcS.local` does not necessarily exist by default.** It may already be present, for example when SetupHelper has been installed. The instructions below work whether the file already exists or needs to be created.

The `/data` partition is intended for persistent user data and is preserved across normal reboots.

#### 1. Connect to the Cerbo GX

Connect to the Cerbo GX using SSH as `root`.

For example:

```bash
ssh root@192.168.1.100
```

#### 2. Create the startup script if it does not exist

Run:

```bash
if [ ! -e /data/rcS.local ]; then
    printf '#!/bin/bash\n' > /data/rcS.local
fi
```

This creates `/data/rcS.local` with a Bash interpreter line only if the file does not already exist.

**Important:** If `/data/rcS.local` already exists, its contents are left untouched. Do not overwrite the file or remove existing startup commands. In particular, preserve any existing SetupHelper startup commands.

#### 3. Edit the startup script

Open the file:

```bash
nano /data/rcS.local
```

Add the following commands at the end of the existing script:

```bash
# Redirect Modbus TCP port 502 to Node-RED port 1502
iptables -t nat -C PREROUTING -i eth0 -p tcp -d 192.168.1.100 --dport 502 -j DNAT --to-destination 192.168.1.100:1502 2>/dev/null || \
iptables -t nat -A PREROUTING -i eth0 -p tcp -d 192.168.1.100 --dport 502 -j DNAT --to-destination 192.168.1.100:1502
```

**Important:** Replace `192.168.1.100` with the actual IP address of your Cerbo GX.

The example assumes that the Cerbo GX is connected through network interface `eth0`. Adjust this if your installation uses a different interface.

If the file already contains other commands, keep them in place. Only add the forwarding commands.

Save the file.

#### 4. Make the startup script executable

Execute:

```bash
chmod +x /data/rcS.local
```

This ensures that the startup script has executable permissions. Running this command is safe even if the file is already executable.

#### 5. How the rule works

The startup script first checks whether the forwarding rule already exists:

```bash
iptables -t nat -C PREROUTING ...
```

If the rule does not exist, it is added:

```bash
iptables -t nat -A PREROUTING ...
```

This prevents duplicate rules when the startup script is executed again.

The forwarding performs the following translation:

```text
Incoming TCP connection
192.168.1.100:502
       |
       v
iptables DNAT
       |
       v
192.168.1.100:1502
       |
       v
Node-RED Modbus TCP server
```

The Node-RED flow itself remains unchanged and continues listening on port `1502`.

#### 6. Test the startup script

You can execute the startup script manually to check whether the forwarding rule is installed:

```bash
/data/rcS.local
```

Then check the installed rule:

```bash
iptables -t nat -L PREROUTING -n -v
```

The output should contain a rule forwarding TCP port `502` to `192.168.1.100:1502`.

### Verify the configuration

Check that the DNAT rule is installed:

```bash
iptables -t nat -L PREROUTING -n -v
```

Check that Node-RED is listening on port `1502`:

```bash
netstat -lnt
```

Test connectivity from another device on the network:

```bash
nc -zv 192.168.1.100 502
```

A successful connection indicates that port `502` is reachable.

You can also test the connection using a Modbus TCP client such as QModMaster:

- Host: `192.168.1.100`
- Port: `502`
- Function code: `03` or `04`

### Verify persistence after reboot

Restart the Cerbo GX.

After it has fully booted, check the forwarding rule again:

```bash
iptables -t nat -L PREROUTING -n -v
```

The rule should have been installed automatically by `/data/rcS.local`.

Test the connection from another device:

```bash
nc -zv 192.168.1.100 502
```

If the rule is missing after reboot, check the following:

- `/data/rcS.local` exists.
- `/data/rcS.local` has executable permissions.
- The forwarding commands are present in the script.
- The IP address in the script matches the current Cerbo GX address.
- The network interface is correct.
- The built-in Victron Modbus TCP server is disabled.

The port-forwarding procedure has been tested successfully across a reboot on a Cerbo GX MK1. It has not yet been independently verified on a Cerbo GX MK2.

### Important notes

- The Cerbo GX IP address should remain fixed, preferably through a DHCP reservation or static IP configuration.
- The forwarding rule applies to incoming connections through `eth0`. It does not automatically redirect connections originating locally on the Cerbo GX.
- The Node-RED Modbus TCP server must be running on port `1502`.
- Disabling the built-in Victron Modbus TCP server does not disable outgoing Modbus TCP client connections to external PV inverters.
- Do not expose Modbus TCP port `502` or `1502` directly to the public internet.

This configuration allows external Modbus clients to connect to the virtual Solis inverter using the standard TCP port `502`, while Node-RED continues to listen on port `1502`.

## Verify input measurements

After importing and deploying the flow, verify that the required Victron input nodes are receiving valid measurements.

PV power and lifetime energy inputs are optional. Missing or unavailable optional inputs do not prevent the proxy from operating with the remaining available sources.

### Verification steps

1. Open the Node-RED editor.
2. Check the status of the Victron input nodes.
3. Open the Node-RED Debug sidebar and inspect incoming messages.
4. Verify that the expected measurements are received.
5. Check the dashboard to confirm that values are displayed and updated.
6. If an input does not receive data, verify its service, device instance and measurement path.
7. Check that the dashboard does not report outdated data for required measurements.

### Inputs that may require adjustment

Depending on the installation, check the following sources:

- Grid meter power.
- AC PV inverter power.
- DC solar charger power.
- Lifetime PV energy counters.
- Battery state of charge.
- Battery power.
- Home consumption phases (L1, L2 and L3).
- Victron system name.

Victron installations may differ in device instances, service identifiers and available measurement paths. Some input nodes may therefore need to be adjusted to match the local installation.

Use the available services and paths on your own GX device to select the correct input configuration.

**Important:** Do not assume that device instance numbers are identical on every Victron installation.

Optional PV and lifetime energy inputs can be unavailable without invalidating the other available PV measurements. Missing or outdated home-consumption phases are ignored when calculating total home load.

After making changes, deploy the flow again and verify that the dashboard displays current measurements.

Once the inputs have been verified, test Modbus communication using a Modbus TCP client before connecting the intended external system.

## Configuration

### Inverter type

The inverter type can be selected through the dashboard.

| Value | Virtual inverter model | Description |
|---|---|---|
| `2030` | Solis S6-EH1P | Single-phase LV hybrid |
| `2050` | Solis S6-EH3P | Three-phase LV hybrid |

The default configuration is `2050`.

The startup configuration resets the inverter type to `2050` after a Node-RED restart. Change the startup inject node if a different default is required.

The selected inverter model is used to identify the virtual device configuration.

### Measurement sources

The proxy uses the following Victron measurements:

- Grid power.
- AC PV inverter power.
- DC solar charger power.
- Lifetime PV energy counters.
- Battery state of charge.
- Battery power.
- Home consumption on L1, L2 and L3.
- Victron system name for dashboard identification.

PV and lifetime energy sources are optional. Available and current measurements are combined.

## Modbus configuration

| Setting | Value |
|---|---|
| Protocol | Modbus TCP |
| TCP port | 1502 |
| Optional external port | 502 (iptables DNAT) |
| Device emulation | Solis S6-EH1P or S6-EH3P |
| Access | Read-only |
| Holding registers | Function code 03 |
| Input registers | Function code 04 |

Function codes 03 and 04 expose the same measurements for compatibility.

The device identification should correspond to the selected inverter model:

- `2030`: Solis S6-EH1P.
- `2050`: Solis S6-EH3P.

## Register map

| Register | Description |
|---|---|
| 33000 | Product model code |
| 33004–33019 | Device serial number |
| 33029–33030 | Lifetime PV energy |
| 33035 | Daily PV energy (unavailable, returns 0) |
| 33057–33058 | Total PV power |
| 33067 | Rated apparent power |
| 33121 | Operating status |
| 33135 | Battery direction |
| 33139 | Battery state of charge |
| 33146–33147 | Home load power |
| 33149–33150 | Battery power |
| 33263–33264 | Grid power |
| 35000 | Inverter type (2030 or 2050) |

For detailed register information, data types and measurement handling, see [register-map.md](register-map.md).

## Power conventions

The proxy converts Victron power signs to the expected Solis conventions:

| Measurement | Positive | Negative |
|---|---|---|
| Grid power | Export | Import |
| Battery power | Charging | Discharging |

Battery direction register:

- `0` = Charging.
- `1` = Discharging.

## Data handling

Measurements are considered valid only while current.

The measurement cache uses a maximum age of 30 seconds.

### PV power

Total PV power is calculated by adding all available and current PV sources:

- AC PV inverter 1.
- AC PV inverter 2.
- DC solar charger 1.
- DC solar charger 2.

Missing or outdated sources are ignored. A valid measurement of `0 W` is accepted.

### Lifetime PV energy

Lifetime PV energy is calculated by adding the available AC and DC PV energy counters.

### Daily PV energy

Daily PV energy is not available from the configured Victron measurement sources.

The proxy deliberately returns `0` instead of estimating daily energy from lifetime counters.

### Home load

Home load is calculated by adding all valid and current Victron consumption measurements:

- L1.
- L2.
- L3.

Missing or outdated phases are ignored.

### Measurement availability

Missing or outdated measurements are not treated as valid measurements. Optional PV sources do not invalidate the total PV measurement when other sources are available.

## Data representation

- `UINT16`: Unsigned 16-bit integer.
- `UINT32`: Unsigned 32-bit integer.
- `INT32`: Signed 32-bit integer.
- `ASCII`: ASCII character data.

32-bit values use high-word-first register order.

Register scaling and units should be verified against the intended Solis client implementation.

## Limitations

This project is a compatibility proxy, not a physical Solis inverter.

- Only selected Solis registers are implemented.
- Function codes 03 and 04 expose the same measurements for compatibility.
- Daily PV energy is unavailable.
- Some identification and status registers contain fixed or synthetic values.
- Register scaling and client compatibility should be validated against the intended Modbus client and Solis documentation.
- The implementation does not provide full Solis inverter functionality.

Always test the implementation in a non-critical environment before relying on its measurements.

## Project status

Experimental.

Developed for Victron GX / Venus OS using Node-RED. Compatibility with different Modbus clients and Solis integrations may vary.

## License

This project is released under the MIT License. See [LICENSE](LICENSE) for details.

## Acknowledgements

Developed by Pieterjanvz, with assistance from OpenAI ChatGPT for technical research, development, troubleshooting and documentation.
