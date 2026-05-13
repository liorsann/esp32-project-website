import React, { useEffect, useState, useRef } from 'react';
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { Fan, Lightbulb, Activity, Calendar, Clock, Thermometer, Sun, PersonStanding } from 'lucide-react';
import './index.css';
import './controls.css';

const StatCard = ({ title, data, type, icon: Icon }) => {
  return (
    <div className={`stat-card ${type}`}>
      <div className="card-title">
        <Icon size={18} />
        {title}
      </div>
      <div className="device-stats">
        <div className="device-stat">
          <div className="device-label fan">
            <Fan size={14} /> Fan
          </div>
          <div className="device-value">{data?.fan?.toFixed(2) || '0.00'}m</div>
        </div>
        <div className="device-stat">
          <div className="device-label light">
            <Lightbulb size={14} /> Light
          </div>
          <div className="device-value">{data?.light?.toFixed(2) || '0.00'}m</div>
        </div>
      </div>
    </div>
  );
};

function App() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Real-time WebSocket State
  const [liveState, setLiveState] = useState({
    mode: 'auto',
    fanOn: false,
    lightOn: false,
    r: 255,
    g: 255,
    b: 255,
    temperature: 0,
    lightValue: 0,
    motion: false
  });

  const [espConnected, setEspConnected] = useState(false);
  const wsRef = useRef(null);
  const espTimeoutRef = useRef(null);

  useEffect(() => {
    // 1. Fetch historical stats
    const fetchData = async () => {
      try {
        const res = await fetch('http://localhost:5000/api/stats');
        if (!res.ok) throw new Error('Failed to fetch data');
        const json = await res.json();

        const formattedHistory = json.history.map(item => ({
          time: new Date(item.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          fan: item.fanMinutes,
          light: item.lightMinutes
        }));

        setData({ ...json, history: formattedHistory });
        setError(null);
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    };

    fetchData();
    const interval = setInterval(fetchData, 5000);

    // 2. Setup WebSocket for real-time control
    const connectWS = () => {
      const ws = new WebSocket('ws://localhost:5000');

      ws.onopen = () => console.log('Connected to WS server');

      ws.onmessage = (event) => {
        try {
          const stateUpdate = JSON.parse(event.data);
          setLiveState(prev => ({ ...prev, ...stateUpdate }));

          // If we receive state updates, the ESP32 is connected!
          setEspConnected(true);

          // Clear the previous timeout
          if (espTimeoutRef.current) clearTimeout(espTimeoutRef.current);

          // If we don't hear from ESP32 for 3 seconds, assume it disconnected
          // (The ESP32 broadcasts every 1 second)
          espTimeoutRef.current = setTimeout(() => {
            setEspConnected(false);
          }, 3000);

        } catch (e) {
          console.error("Failed to parse WS message", e);
        }
      };

      ws.onclose = () => {
        console.log('WS disconnected. Reconnecting in 3s...');
        setEspConnected(false);
        setTimeout(connectWS, 3000);
      };

      wsRef.current = ws;
    };

    connectWS();

    return () => {
      clearInterval(interval);
      if (espTimeoutRef.current) clearTimeout(espTimeoutRef.current);
      if (wsRef.current) wsRef.current.close();
    };
  }, []);

  const sendCommand = (payload) => {
    // Optimistically update UI
    setLiveState(prev => ({ ...prev, ...payload }));

    // Send to server
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(payload));
    }
  };

  if (loading && !data) {
    return (
      <div className="loading-state">
        <div className="spinner"></div>
        <p>Connecting to Smart Home Hub...</p>
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="error-state">
        <Activity size={48} color="#ef4444" />
        <h2>Connection Error</h2>
        <p>{error}</p>
        <p style={{ fontSize: '0.875rem', color: '#6b7280' }}>Make sure the Node.js backend is running on port 5000.</p>
      </div>
    );
  }

  return (
    <div className="dashboard">
      <div className="header">
        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
          <img src="/logo.png" alt="Smart Home Logo" style={{ height: '56px', borderRadius: '12px' }} />
          <h1>Smart Home Usage</h1>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: espConnected ? '#10b981' : '#ef4444', fontSize: '0.875rem', fontWeight: '500' }}>
          <div style={{
            width: '10px',
            height: '10px',
            borderRadius: '50%',
            background: espConnected ? '#10b981' : '#ef4444',
            boxShadow: `0 0 8px ${espConnected ? '#10b981' : '#ef4444'}`
          }}></div>
          {espConnected ? 'ESP32 Connected' : 'ESP32 Offline'}
        </div>
      </div>

      {/* --- REAL TIME CONTROL PANEL --- */}
      <div className="control-panel">
        <div className="panel-header">
          <div className="chart-title" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Activity size={20} /> Live Control & Sensors
          </div>
          <div className="live-sensors">
            <div className="sensor-badge">
              <Thermometer size={16} color="#ef4444" />
              {liveState.temperature.toFixed(1)}°C
            </div>
            <div className="sensor-badge">
              <Sun size={16} color="#facc15" />
              {liveState.lightValue}
            </div>
            <div className="sensor-badge">
              <PersonStanding size={16} color={liveState.motion ? "#22c55e" : "#9ca3af"} />
              {liveState.motion ? 'Motion' : 'Still'}
            </div>
            <div className="sensor-badge" style={{ marginLeft: '0.5rem' }}>
              <Fan size={16} color={liveState.fanOn ? "#38bdf8" : "#9ca3af"} />
              {liveState.fanOn ? 'Fan ON' : 'Fan OFF'}
            </div>
            <div className="sensor-badge">
              <Lightbulb size={16} color={liveState.lightOn ? "#facc15" : "#9ca3af"} />
              {liveState.lightOn ? 'Light ON' : 'Light OFF'}
            </div>
          </div>
        </div>

        <div className="controls-grid">
          {/* Mode & Fan Controls */}
          <div className="control-group">
            <h3>System Mode</h3>
            <label className="toggle-switch">
              <input
                type="checkbox"
                style={{ display: 'none' }}
                checked={liveState.mode === 'manual'}
                onChange={(e) => sendCommand({ mode: e.target.checked ? 'manual' : 'auto' })}
              />
              <span className="toggle-slider"></span>
              <span>{liveState.mode === 'manual' ? 'Manual Control' : 'Auto Pilot'}</span>
            </label>

            <h3 style={{ marginTop: '1rem' }}>Fan Override</h3>
            <label className="toggle-switch" style={{ opacity: liveState.mode === 'auto' ? 0.5 : 1, pointerEvents: liveState.mode === 'auto' ? 'none' : 'auto' }}>
              <input
                type="checkbox"
                style={{ display: 'none' }}
                checked={liveState.fanOn}
                onChange={(e) => sendCommand({ fanOn: e.target.checked })}
              />
              <span className="toggle-slider"></span>
              <span>Fan {liveState.fanOn ? 'ON' : 'OFF'}</span>
            </label>
          </div>

          {/* RGB Light Controls */}
          <div className="control-group" style={{ opacity: liveState.mode === 'auto' ? 0.5 : 1, pointerEvents: liveState.mode === 'auto' ? 'none' : 'auto' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3>RGB Lights</h3>
              <label className="toggle-switch">
                <input
                  type="checkbox"
                  style={{ display: 'none' }}
                  checked={liveState.lightOn}
                  onChange={(e) => sendCommand({ lightOn: e.target.checked })}
                />
                <span className="toggle-slider"></span>
                <span style={{ fontSize: '0.875rem' }}>Light {liveState.lightOn ? 'ON' : 'OFF'}</span>
              </label>
            </div>

            <div className="color-sliders">
              <div className="slider-row r">
                <label style={{ color: '#ef4444' }}>R</label>
                <input type="range" min="0" max="255" value={liveState.r} onChange={(e) => sendCommand({ r: parseInt(e.target.value) })} />
                <span>{liveState.r}</span>
              </div>
              <div className="slider-row g">
                <label style={{ color: '#22c55e' }}>G</label>
                <input type="range" min="0" max="255" value={liveState.g} onChange={(e) => sendCommand({ g: parseInt(e.target.value) })} />
                <span>{liveState.g}</span>
              </div>
              <div className="slider-row b">
                <label style={{ color: '#3b82f6' }}>B</label>
                <input type="range" min="0" max="255" value={liveState.b} onChange={(e) => sendCommand({ b: parseInt(e.target.value) })} />
                <span>{liveState.b}</span>
              </div>
            </div>

            {/* Color Preview */}
            <div style={{
              height: '8px',
              borderRadius: '4px',
              marginTop: '0.5rem',
              background: `rgb(${liveState.r}, ${liveState.g}, ${liveState.b})`,
              boxShadow: `0 0 10px rgba(${liveState.r}, ${liveState.g}, ${liveState.b}, 0.5)`
            }}></div>
          </div>
        </div>
      </div>

      <div className="cards-container">
        <StatCard title="Today's Usage" data={data?.summary?.today} type="today" icon={Clock} />
        <StatCard title="This Week" data={data?.summary?.thisWeek} type="week" icon={Calendar} />
        <StatCard title="This Month" data={data?.summary?.thisMonth} type="month" icon={Activity} />
      </div>

      <div className="chart-section">
        <div className="chart-header">
          <div className="chart-title">Live Activity (Last 100 entries)</div>
        </div>
        <div className="chart-container">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={data?.history} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
              <defs>
                <linearGradient id="colorFan" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#38bdf8" stopOpacity={0.8} />
                  <stop offset="95%" stopColor="#38bdf8" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="colorLight" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#facc15" stopOpacity={0.8} />
                  <stop offset="95%" stopColor="#facc15" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#374151" vertical={false} />
              <XAxis dataKey="time" stroke="#9ca3af" fontSize={12} tickMargin={10} />
              <YAxis stroke="#9ca3af" fontSize={12} tickFormatter={(val) => `${val}m`} />
              <Tooltip
                contentStyle={{ backgroundColor: '#1e2128', borderColor: '#374151', borderRadius: '8px' }}
                itemStyle={{ color: '#f3f4f6' }}
              />
              <Area type="monotone" dataKey="fan" name="Fan (min)" stroke="#38bdf8" fillOpacity={1} fill="url(#colorFan)" />
              <Area type="monotone" dataKey="light" name="Light (min)" stroke="#facc15" fillOpacity={1} fill="url(#colorLight)" />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}

export default App;
