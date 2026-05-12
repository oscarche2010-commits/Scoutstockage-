import React from 'react';

interface LogoProps {
  className?: string;
  size?: number | string;
}

export const Logo: React.FC<LogoProps> = ({ className = "", size = 32 }) => {
  return (
    <svg 
      width={size} 
      height={size} 
      viewBox="0 0 100 100" 
      fill="none" 
      xmlns="http://www.w3.org/2000/svg"
      className={className}
    >
      {/* Trunk (Malle) Shape */}
      <rect 
        x="15" 
        y="45" 
        width="70" 
        height="40" 
        rx="4" 
        fill="currentColor" 
        fillOpacity="0.1" 
        stroke="currentColor" 
        strokeWidth="3"
      />
      {/* Lid Line */}
      <line x1="15" y1="58" x2="85" y2="58" stroke="currentColor" strokeWidth="2" />
      {/* Straps / Details */}
      <rect x="30" y="45" width="8" height="40" fill="currentColor" fillOpacity="0.2" />
      <rect x="62" y="45" width="8" height="40" fill="currentColor" fillOpacity="0.2" />
      {/* Lock */}
      <rect x="46" y="55" width="8" height="6" rx="1" fill="currentColor" />

      {/* Scout Cross (Jerusalem/Potent style) */}
      <g transform="translate(50, 30) scale(0.6)">
        {/* Main Cross */}
        <path 
          d="M-40 0H40 M0 -40V40" 
          stroke="currentColor" 
          strokeWidth="12" 
          strokeLinecap="round"
        />
        {/* Potent ends */}
        <path d="M-40 -15V15 M40 -15V15 M-15 -40H15 M-15 40H15" stroke="currentColor" strokeWidth="8" strokeLinecap="round" />
        
        {/* Small crosses in quadrants */}
        <g stroke="currentColor" strokeWidth="4" strokeLinecap="round">
          <path d="M-25-25 h10 M-20-30 v10" />
          <path d="M15-25 h10 M20-30 v10" />
          <path d="M-25 15 h10 M-20 10 v10" />
          <path d="M15 15 h10 M20 10 v10" />
        </g>
      </g>
    </svg>
  );
};
