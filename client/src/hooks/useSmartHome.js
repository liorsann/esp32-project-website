import { useState, useEffect, useRef } from 'react';

export const useSmartHome = () => {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [espState, setEspState] = useState({
    temperature: 0,
    lightValue: 0,
    motion: false,
    fanOn: false,
    lightOn: false
  });

  const espStateRef = useRef(espState);
  useEffect(() => {
    espStateRef.current = espState;
  }, [espState]);

  const [desiredState, setDesiredState] = useState({
    mode: 'auto',
    fanOn: false,
    lightOn: false,
    r: 255,
    g: 255,
    b: 255
  });

  const commandLocks = useRef({ mode: false, fanOn: false, lightOn: false, rgb: false });
  const lockTimeouts = useRef({});

  const [espConnected, setEspConnected] = useState(false);
  const wsRef = useRef(null);
  const espTimeoutRef = useRef(null);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const serverIp = import.meta.env.VITE_SERVER_IP || 'localhost';
        const res = await fetch(`http://${serverIp}:5000/api/stats`);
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

    const connectWS = () => {
      const serverIp = import.meta.env.VITE_SERVER_IP || 'localhost';
      const ws = new WebSocket(`ws://${serverIp}:5000/client`);

      ws.onopen = () => console.log('Connected to WS server');

      ws.onmessage = (event) => {
        try {
          const payload = JSON.parse(event.data);

          if (payload.type === 'init') {
            setEspState(payload.espState);
            setDesiredState(payload.clientState);
          } else if (payload.type === 'esp_update') {
            setEspState(payload.state);
            
            setDesiredState(prev => {
              const next = { ...prev };
              if (payload.state.fanOn !== undefined && !commandLocks.current.fanOn) next.fanOn = payload.state.fanOn;
              if (payload.state.lightOn !== undefined && !commandLocks.current.lightOn) next.lightOn = payload.state.lightOn;
              return next;
            });
            
            setEspConnected(true);
            if (espTimeoutRef.current) clearTimeout(espTimeoutRef.current);
            espTimeoutRef.current = setTimeout(() => {
              setEspConnected(false);
            }, 3000);
          }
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

  const setLock = (key) => {
    commandLocks.current[key] = true;
    if (lockTimeouts.current[key]) clearTimeout(lockTimeouts.current[key]);

    lockTimeouts.current[key] = setTimeout(() => {
      commandLocks.current[key] = false;

      setDesiredState(prev => {
        const next = { ...prev };
        if (key === 'fanOn') next.fanOn = espStateRef.current.fanOn;
        if (key === 'lightOn') next.lightOn = espStateRef.current.lightOn;
        return next;
      });
    }, 3000);
  };

  const sendCommand = (payload) => {
    setDesiredState(prev => ({ ...prev, ...payload }));

    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(payload));
    }

    if (payload.mode !== undefined) setLock('mode');
    if (payload.fanOn !== undefined) setLock('fanOn');
    if (payload.lightOn !== undefined) setLock('lightOn');
    if (payload.r !== undefined || payload.g !== undefined || payload.b !== undefined) setLock('rgb');
  };

  return { data, loading, error, espState, desiredState, espConnected, sendCommand };
};
