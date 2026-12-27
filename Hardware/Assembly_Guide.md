# Hardware assembly and pin connections

## Components
- ESP32 development board
- Three-pin DHT11 sensor module
- Three jumper wires
- USB data cable and computer or regulated USB power supply

## Wiring

| DHT11 signal | ESP32 | Purpose |
| --- | --- | --- |
| VCC | 3V3 | Sensor power |
| DATA | GPIO16 | Digital sensor signal |
| GND | GND | Common ground |

![Supplied circuit illustration](Circuit_Diagram.webp)

The diagram is a conceptual wiring reference showing a Feather ESP32-C6 rather than the actual development board pictured below. Verify the labeled 3.3 V, ground and GPIO16 pins on the actual board. The module's pin ordering may differ from other modules. A three-pin module typically includes a data pull-up; a bare sensor may require a pull-up resistor. Consult the actual module documentation rather than inferring pin order from wire colours.

## Assembly procedure
1. Disconnect USB power.
2. Identify the DHT11 VCC, DATA and GND labels and the matching ESP32 pins.
3. Connect the three jumper wires according to the table; check that no pins are shorted.
4. Place the sensor away from the ESP32 regulator and computer exhaust to reduce self-heating effects.
5. Connect USB and upload the configured sketch using Arduino IDE.
6. Open Serial Monitor at 115200 baud; verify valid readings and NTP synchronization.
7. Confirm a sensor record reaches Google Sheets before conducting the offline buffering test.

The LEDs visible on the powered modules indicate power; the firmware does not implement a dedicated LED status indicator. Diagnostics are shown in Serial Monitor and on the dashboard.

## Hardware photographs

| Photograph | Description |
| --- | --- |
| ![Hardware 1](Photos/Hardware_01.webp) | ESP32 and DHT11 |
| ![Hardware 2](Photos/Hardware_02.webp) | Assembled sensor and controller |
| ![Hardware 3](Photos/Hardware_03.webp) | USB-powered prototype |
| ![Hardware 4](Photos/Hardware_04.webp) | Prototype and Google Sheets data logging |
| ![Hardware 5](Photos/Hardware_05.webp) | Jumper wiring connections |

## Sensor checking
Compare the sensor against a reference thermometer/hygrometer under stable conditions, using the actual DHT11 module specifications. Record the reference and measured values and their differences; an independent calibration result is not supplied here.
