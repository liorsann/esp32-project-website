#include <WiFi.h>
#include <HTTPClient.h>
#include <WebSocketsClient.h>
#include <ArduinoJson.h>
#include "DHTesp.h"

// --- Config ---
#define WIFI_SSID "Galaxy S25+ 5g"
#define WIFI_PASSWORD "123456789"

const char* SERVER_IP = "10.64.226.152";
const int SERVER_PORT = 5000;
#define SERVER_URL "http://10.64.226.152:5000/api/usage"

// --- Pins ---
#define DHTPIN 15
#define FANPIN 4
#define PINBLUE 21
#define PINRED 5
#define PINGREEN 16
#define LDRPIN 34
#define PIRPIN 13
#define MINLIGHT 2500
const float FAN_ON_TEMPERATURE = 24.0;
const float FAN_OFF_TEMPERATURE = 23.0;

// Objects
DHTesp dht;
WebSocketsClient webSocket;

// Globals
unsigned long lastMotionTime = 0;
const int MOTION_TIMEOUT = 5000;

unsigned long lastLoopTime = 0;
unsigned long lastUploadTime = 0;
unsigned long lastWSSendTime = 0;
const int UPLOAD_INTERVAL = 5000;
const int WS_INTERVAL = 1000;

// State (Actual Hardware Output)
bool isFanOn = false;
bool isLightOn = false;

// Manual Control State
bool isAutoMode = true;
bool manualFanOn = false;
bool manualLightOn = false;
int manualR = 255;
int manualG = 255;
int manualB = 255;

// Accumulators for Usage Tracking
double fanMinutesInterval = 0.0;
double lightMinutesInterval = 0.0;

// Helpers
void setColor(int r, int g, int b) {
  analogWrite(PINRED, r);
  analogWrite(PINGREEN, g);
  analogWrite(PINBLUE, b);
}

void webSocketEvent(WStype_t type, uint8_t * payload, size_t length) {
  switch(type) {
    case WStype_DISCONNECTED:
      Serial.println("[WS] Disconnected!");
      break;
    case WStype_CONNECTED:
      Serial.println("[WS] Connected to Server");
      break;
    case WStype_TEXT:
      {
        // Parse incoming JSON commands
        StaticJsonDocument<256> doc;
        DeserializationError error = deserializeJson(doc, payload);
        if (error) {
          Serial.print(F("deserializeJson() failed: "));
          Serial.println(error.f_str());
          return;
        }

        if (doc.containsKey("mode")) {
          String m = doc["mode"].as<String>();
          isAutoMode = (m == "auto");
          Serial.println(isAutoMode ? "Mode: AUTO" : "Mode: MANUAL");
        }
        if (doc.containsKey("fanOn")) {
          manualFanOn = doc["fanOn"].as<bool>();
        }
        if (doc.containsKey("lightOn")) {
          manualLightOn = doc["lightOn"].as<bool>();
        }
        if (doc.containsKey("r")) manualR = doc["r"].as<int>();
        if (doc.containsKey("g")) manualG = doc["g"].as<int>();
        if (doc.containsKey("b")) manualB = doc["b"].as<int>();

        // Force an immediate state broadcast to the UI to prevent rubber-banding lag
        lastWSSendTime = 0;
      }
      break;
  }
}

void setup() {
  Serial.begin(115200);
  Serial.println("System Starting...");

  // 1. Hardware Init
  dht.setup(DHTPIN, DHTesp::DHT22);
  pinMode(FANPIN, OUTPUT);
  pinMode(PINBLUE, OUTPUT);
  pinMode(PINGREEN, OUTPUT);
  pinMode(PINRED, OUTPUT);
  pinMode(LDRPIN, INPUT);
  pinMode(PIRPIN, INPUT);

  // 2. WiFi Connect
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  Serial.print("Connecting to Wi-Fi");
  while (WiFi.status() != WL_CONNECTED) {
    Serial.print(".");
    delay(300);
  }
  Serial.println();
  Serial.print("Connected with IP: ");
  Serial.println(WiFi.localIP());

  // 3. Setup WebSocket
  webSocket.begin(SERVER_IP, SERVER_PORT, "/esp32");
  webSocket.onEvent(webSocketEvent);
  webSocket.setReconnectInterval(5000);

  lastLoopTime = millis();
}

bool uploadUsage(double fanMin, double lightMin) {
  if (WiFi.status() == WL_CONNECTED) {
    HTTPClient http;
    http.begin(SERVER_URL);
    http.addHeader("Content-Type", "application/json");

    String payload = "{\"fanMinutes\":" + String(fanMin, 4) + ",\"lightMinutes\":" + String(lightMin, 4) + "}";
    int httpResponseCode = http.POST(payload);
    http.end();

    if (httpResponseCode >= 200 && httpResponseCode < 300) {
      Serial.print("HTTP POST Success: ");
      Serial.println(httpResponseCode);
      return true;
    } else {
      Serial.print("Error code: ");
      Serial.println(httpResponseCode);
      return false;
    }
  } else {
    Serial.println("WiFi Disconnected");
    return false;
  }
}

void loop() {
  webSocket.loop();

  unsigned long currentMillis = millis();
  unsigned long delta = currentMillis - lastLoopTime;
  lastLoopTime = currentMillis;

  // --- Read Sensors ---
  TempAndHumidity data = dht.getTempAndHumidity();
  int lightValue = analogRead(LDRPIN);
  int motionValue = digitalRead(PIRPIN);

  if (motionValue == HIGH) {
    lastMotionTime = currentMillis;
  }
  bool hasRecentMotion = (currentMillis - lastMotionTime < MOTION_TIMEOUT);

  // --- Auto vs Manual Logic ---
  if (isAutoMode) {
    // AUTO MODE: Existing Sensor Logic
    bool isDark = (lightValue < MINLIGHT);
    
    // Light Logic
    if (!isLightOn || true) {
      if (isDark && hasRecentMotion) {
        float darknessPercent = (4095.0 - lightValue) / 4095.0;
        int brightness = (int)(255.0 * (darknessPercent * darknessPercent * darknessPercent));
        setColor(brightness, brightness, brightness);
        isLightOn = true;
      } else {
        setColor(0, 0, 0);
        isLightOn = false;
      }
    } else {
      if (!hasRecentMotion) {
        setColor(0, 0, 0);
        isLightOn = false;
      }
    }

    // Fan Logic
    if (!isnan(data.temperature)) {
      if (data.temperature > FAN_ON_TEMPERATURE && hasRecentMotion) {
        digitalWrite(FANPIN, HIGH);
        isFanOn = true;
      } else if (data.temperature < FAN_OFF_TEMPERATURE || !hasRecentMotion) {
        digitalWrite(FANPIN, LOW);
        isFanOn = false;
      }
    } else {
      isFanOn = false;
      digitalWrite(FANPIN, LOW);
    }

  } else {
    // MANUAL MODE: UI Overrides
    if (manualLightOn) {
      setColor(manualR, manualG, manualB);
      isLightOn = true;
    } else {
      setColor(0, 0, 0);
      isLightOn = false;
    }

    if (manualFanOn) {
      digitalWrite(FANPIN, HIGH);
      isFanOn = true;
    } else {
      digitalWrite(FANPIN, LOW);
      isFanOn = false;
    }
  }

  // --- Usage Calculation ---
  double minutesToAdd = (double)delta / 60000.0;
  if (isFanOn) fanMinutesInterval += minutesToAdd;
  if (isLightOn) lightMinutesInterval += minutesToAdd;

  // --- WebSocket Live Broadcast (Every 1s) ---
  if (currentMillis - lastWSSendTime > WS_INTERVAL) {
    StaticJsonDocument<256> doc;
    doc["temperature"] = isnan(data.temperature) ? 0 : data.temperature;
    doc["lightValue"] = lightValue;
    doc["motion"] = hasRecentMotion;
    // We also send back the current state so the UI stays perfectly synced
    // Removed doc["mode"] to prevent race conditions with the web client
    doc["fanOn"] = isFanOn;
    doc["lightOn"] = isLightOn;
    
    String output;
    serializeJson(doc, output);
    webSocket.sendTXT(output);
    
    lastWSSendTime = currentMillis;
  }

  // --- Cloud Upload (Every 5s) ---
  if (currentMillis - lastUploadTime > UPLOAD_INTERVAL) {
    if (uploadUsage(fanMinutesInterval, lightMinutesInterval)) {
      fanMinutesInterval = 0.0;
      lightMinutesInterval = 0.0;
    };
    lastUploadTime = currentMillis;
  }

  delay(50); // Keep small delay so webSocket.loop() runs frequently
}
