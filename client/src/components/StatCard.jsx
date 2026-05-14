import React from 'react';
import { Fan, Lightbulb } from 'lucide-react';

export const StatCard = ({ title, data, type, icon: Icon }) => {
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
