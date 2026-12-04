🔥 CampusPulse AI

AI-Powered Smart Classroom Fire Detection & Emergency Response System

Detect Early. Alert Instantly. Respond Smartly.

<p align="center">
  <strong>Smart Campus Safety | Real-Time Monitoring | Emergency Alerts</strong>
</p>---

🚨 Overview

CampusPulse AI is a smart classroom safety monitoring system designed to identify potential fire hazards and provide early warnings in educational institutions.

The system combines multiple sensors with an Arduino Uno, Python-based data processing, and an interactive Streamlit dashboard to monitor classroom conditions.

When abnormal conditions are detected, the system activates local warning indicators and displays the risk information on a digital dashboard.

Our mission is to make classroom environments safer through affordable sensor-based monitoring and intelligent emergency alert mechanisms.

🎯 Problem Statement

Fire hazards in educational institutions can arise from electrical faults, overheating equipment, and gas-related incidents.

Delayed identification of these hazards can put students, teachers, and campus infrastructure at risk.

Traditional safety arrangements may not provide a unified view of classroom sensor conditions and alert history.

CampusPulse AI addresses this challenge through continuous monitoring, automated warnings, and centralized digital visualization.

💡 Our Solution

CampusPulse AI integrates four sensors with an Arduino Uno to monitor important classroom conditions.

- Detects smoke and gas using the MQ-2 sensor.
- Detects flame using the flame sensor.
- Monitors temperature using the LM35 sensor.
- Measures object distance near the emergency exit using the HC-SR04 sensor.

The collected readings are processed using predefined risk-assessment rules and displayed through a Streamlit dashboard.

⚙️ System Architecture

       INPUT SENSORS
             |
    +--------+--------+
    |        |        |
   MQ-2    Flame    LM35
    |        |        |
    +--------+--------+
             |
         HC-SR04
             |
             v
       ARDUINO UNO
             |
       +-----+------+
       |            |
       v            v
    BUZZER       LED ALERTS
       |
       v
 USB SERIAL COMMUNICATION
       |
       v
  PYTHON PROCESSING
       |
       v
 STREAMLIT DASHBOARD
       |
  +----+-----+-------+
  |          |       |
Live Data  Risk    Alerts &
Monitoring Status  Reports

🧰 Hardware Components

Component| Purpose
Arduino Uno| Main controller
MQ-2 Sensor| Smoke and gas detection
Flame Sensor| Flame detection
LM35 Sensor| Temperature monitoring
HC-SR04 Sensor| Exit-area distance measurement
Buzzer| Audible warning
Red LEDs| Emergency indication
Green LED| Normal status indication
Push Button| User acknowledgement
Breadboard & Jumper Wires| Circuit connections

💻 Software Technologies

Technology| Purpose
Python| Data processing
Streamlit| Interactive dashboard
Pandas| Data handling
Plotly| Data visualization
PySerial| Arduino serial communication
Arduino IDE| Microcontroller programming
Visual Studio Code| Development environment

✨ Key Features

1. Multi-Sensor Monitoring

Collects readings from multiple sensors to monitor classroom safety conditions.

2. Fire Risk Assessment

Uses predefined rules to evaluate sensor readings and determine the fire risk level.

3. Instant Local Alerts

Activates buzzer and LED indicators when configured risk conditions are detected.

4. Live Monitoring Dashboard

Displays sensor readings and system status through a centralized interface.

5. Alert History

Maintains a record of detected events for monitoring and review.

6. Data Analytics

Visualizes sensor readings and changes over time using interactive graphs.

7. Report Generation

Allows users to download monitoring and alert records in CSV format.

8. Exit Distance Monitoring

Uses an ultrasonic sensor to demonstrate distance measurement near a miniature emergency exit.

🔄 Working Process

1. Sensors continuously collect classroom condition readings.
2. Arduino Uno receives and processes the sensor inputs.
3. Predefined rules evaluate the fire risk.
4. Buzzer and LED indicators provide local alerts when required.
5. Sensor information is transmitted to the computer through USB serial communication.
6. Python processes the received data.
7. Streamlit displays live readings, risk status, graphs, and alerts.

🖥️ Installation & Setup

Prerequisites

- Python installed on your computer.
- Visual Studio Code.
- Arduino IDE.
- Arduino Uno and required sensors.

Step 1: Clone the Repository

git clone YOUR_GITHUB_REPOSITORY_URL

Step 2: Open the Project

cd CampusPulse_AI

Step 3: Install Dependencies

py -m pip install -r requirements.txt

Step 4: Connect Arduino

Connect the Arduino Uno to your laptop using a USB cable.

Make sure the correct COM port is selected in the dashboard.

Note: Close the Arduino IDE Serial Monitor before connecting the dashboard to the same COM port.

Step 5: Run the Dashboard

py -m streamlit run app.py

Step 6: Open in Browser

http://localhost:8501

Your CampusPulse AI dashboard will open in your browser.

📊 Dashboard Modules

- Overview: Main system status and fire risk information.
- Live Monitoring: Real-time sensor readings and graphs.
- Alert Centre: Recent emergency events and alert history.
- Analytics: Sensor data visualization.
- Reports: Downloadable CSV reports.
- Settings: Dashboard configuration.
- About: Project information.

🌱 Future Enhancements

- Machine-learning-based fire risk prediction.
- Wireless monitoring across multiple classrooms.
- Mobile application for emergency notifications.
- Campus-wide centralized safety monitoring.
- Advanced emergency response and evacuation support.
- Historical data analysis and predictive insights.

👥 Team FUSION

Project: CampusPulse AI
Domain: Smart Campus Safety & Emergency Management
Project Type: Hardware + Software Prototype

Developed with teamwork, innovation, and a commitment to safer educational environments.

⚠️ Important Disclaimer

CampusPulse AI is an educational prototype intended to demonstrate sensor-based fire monitoring and alert mechanisms. It is not a certified fire detection or life-safety system and must not replace approved fire alarms, emergency procedures, or professional safety equipment.

The current prototype uses rule-based risk assessment; a trained machine-learning model is a future enhancement.

---

<p align="center">
  **CAMPUSPULSE AI**Detect Early. Alert Instantly. Respond Smartly.

🔥 Building Safer Campuses Through Technology 🔥

</p>
