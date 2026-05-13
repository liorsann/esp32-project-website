import express from 'express';
import mongoose from 'mongoose';
import cors from 'cors';
import { WebSocketServer } from 'ws';

const app = express();
app.use(cors());
app.use(express.json());

// MongoDB Connection
mongoose.connect('mongodb://127.0.0.1:27017/smarthome')
  .then(() => console.log('✅ Connected to MongoDB (smarthome)'))
  .catch(err => console.error('❌ MongoDB connection error:', err));

// Schema and Model
const UsageSchema = new mongoose.Schema({
  timestamp: { type: Date, default: Date.now },
  fanMinutes: { type: Number, default: 0 },
  lightMinutes: { type: Number, default: 0 }
});

UsageSchema.index({ timestamp: 1 }, { expireAfterSeconds: 2592000 * 12 });
const UsageLog = mongoose.model('UsageLog', UsageSchema);

// Endpoint for ESP32 to upload data
app.post('/api/usage', async (req, res) => {
  try {
    const { fanMinutes, lightMinutes } = req.body;

    // Save new record
    const newLog = new UsageLog({
      fanMinutes: fanMinutes || 0,
      lightMinutes: lightMinutes || 0
    });
    await newLog.save();
    console.log(`Received usage -> Fan: ${fanMinutes}m, Light: ${lightMinutes}m`);

    res.json({ success: true });
  } catch (err) {
    console.error('Error saving usage:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// Endpoint to get stats and recent logs
app.get('/api/stats', async (req, res) => {
  try {
    const now = new Date();

    // Helper to calculate total minutes over a time period
    const getStats = async (since) => {
      const result = await UsageLog.aggregate([
        { $match: { timestamp: { $gte: since } } },
        { $group: { _id: null, totalFan: { $sum: "$fanMinutes" }, totalLight: { $sum: "$lightMinutes" } } }
      ]);
      return result.length > 0 ? {
        fan: result[0].totalFan,
        light: result[0].totalLight
      } : { fan: 0, light: 0 };
    };

    // Calculate dates
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const startOfWeek = new Date(now.getFullYear(), now.getMonth(), now.getDate() - now.getDay());
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

    const [today, thisWeek, thisMonth, recentLogs] = await Promise.all([
      getStats(startOfToday),
      getStats(startOfWeek),
      getStats(startOfMonth),
      UsageLog.find().sort({ timestamp: -1 }).limit(100) // Get the latest 100 entries for charts
    ]);

    res.json({
      summary: {
        today,
        thisWeek,
        thisMonth
      },
      history: recentLogs.reverse() // Chronological order for frontend charts
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

const PORT = 5000;
const server = app.listen(PORT, '0.0.0.0', () => {
  console.log(`🚀 SmartHome API Server running on port ${PORT}`);
  console.log(`👉 ESP32 should POST to http://<YOUR_LOCAL_IP>:${PORT}/api/usage`);
});

// --- WebSocket Server ---
const wss = new WebSocketServer({ server });

let currentState = {
  mode: 'auto',
  fanOn: false,
  lightOn: false,
  r: 255,
  g: 255,
  b: 255,
  temperature: 0,
  lightValue: 0,
  motion: false
};

wss.on('connection', (ws) => {
  console.log('New WebSocket connection');
  
  // Send current state to new client
  ws.send(JSON.stringify(currentState));

  ws.on('message', (message) => {
    try {
      const data = JSON.parse(message);
      
      // Update our stored state
      currentState = { ...currentState, ...data };
      
      // Broadcast the update to all other connected clients
      wss.clients.forEach((client) => {
        if (client !== ws && client.readyState === 1) { // WebSocket.OPEN = 1
          client.send(JSON.stringify(data));
        }
      });
    } catch (err) {
      console.error('Error parsing WS message:', err);
    }
  });

  ws.on('close', () => {
    console.log('WebSocket connection closed');
  });
});
