import React from 'react';
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { Fan, Lightbulb, Activity, Calendar, Clock, Thermometer, Sun, PersonStanding } from 'lucide-react';
import { StatCard } from './components/StatCard';
import { useSmartHome } from './hooks/useSmartHome';
import './index.css';
import './controls.css';

function App() {
  const { data, loading, error, espState, desiredState, espConnected, sendCommand } = useSmartHome();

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
              {espState.temperature.toFixed(1)}°C
            </div>
            <div className="sensor-badge">
              <Sun size={16} color="#facc15" />
              {espState.lightValue}
            </div>
            <div className="sensor-badge">
              <PersonStanding size={16} color={espState.motion ? "#22c55e" : "#9ca3af"} />
              {espState.motion ? 'Motion' : 'Still'}
            </div>
            <div className="sensor-badge" style={{ marginLeft: '0.5rem' }}>
              <Fan size={16} color={espState.fanOn ? "#38bdf8" : "#9ca3af"} />
              {espState.fanOn ? 'Fan ON' : 'Fan OFF'}
            </div>
            <div className="sensor-badge">
              <Lightbulb size={16} color={espState.lightOn ? "#facc15" : "#9ca3af"} />
              {espState.lightOn ? 'Light ON' : 'Light OFF'}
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
                checked={desiredState.mode === 'manual'}
                onChange={(e) => sendCommand({ mode: e.target.checked ? 'manual' : 'auto' })}
              />
              <span className="toggle-slider"></span>
              <span>{desiredState.mode === 'manual' ? 'Manual Control' : 'Auto Pilot'}</span>
            </label>

            <h3 style={{ marginTop: '1rem' }}>Fan Override</h3>
            <label className="toggle-switch" style={{ opacity: desiredState.mode === 'auto' ? 0.5 : 1, pointerEvents: desiredState.mode === 'auto' ? 'none' : 'auto' }}>
              <input
                type="checkbox"
                style={{ display: 'none' }}
                checked={desiredState.fanOn}
                onChange={(e) => sendCommand({ fanOn: e.target.checked })}
              />
              <span className="toggle-slider"></span>
              <span>Fan {desiredState.fanOn ? 'ON' : 'OFF'}</span>
            </label>
          </div>

          {/* RGB Light Controls */}
          <div className="control-group" style={{ opacity: desiredState.mode === 'auto' ? 0.5 : 1, pointerEvents: desiredState.mode === 'auto' ? 'none' : 'auto' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3>RGB Lights</h3>
              <label className="toggle-switch">
                <input
                  type="checkbox"
                  style={{ display: 'none' }}
                  checked={desiredState.lightOn}
                  onChange={(e) => sendCommand({ lightOn: e.target.checked })}
                />
                <span className="toggle-slider"></span>
                <span style={{ fontSize: '0.875rem' }}>Light {desiredState.lightOn ? 'ON' : 'OFF'}</span>
              </label>
            </div>

            <div className="color-sliders">
              <div className="slider-row r">
                <label style={{ color: '#ef4444' }}>R</label>
                <input type="range" min="0" max="255" value={desiredState.r} onChange={(e) => sendCommand({ r: parseInt(e.target.value), g: desiredState.g, b: desiredState.b })} />
                <span>{desiredState.r}</span>
              </div>
              <div className="slider-row g">
                <label style={{ color: '#22c55e' }}>G</label>
                <input type="range" min="0" max="255" value={desiredState.g} onChange={(e) => sendCommand({ r: desiredState.r, g: parseInt(e.target.value), b: desiredState.b })} />
                <span>{desiredState.g}</span>
              </div>
              <div className="slider-row b">
                <label style={{ color: '#3b82f6' }}>B</label>
                <input type="range" min="0" max="255" value={desiredState.b} onChange={(e) => sendCommand({ r: desiredState.r, g: desiredState.g, b: parseInt(e.target.value) })} />
                <span>{desiredState.b}</span>
              </div>
            </div>

            {/* Color Preview */}
            <div style={{
              height: '8px',
              borderRadius: '4px',
              marginTop: '0.5rem',
              background: `rgb(${desiredState.r}, ${desiredState.g}, ${desiredState.b})`,
              boxShadow: `0 0 10px rgba(${desiredState.r}, ${desiredState.g}, ${desiredState.b}, 0.5)`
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
