import React from 'react';

interface BKCodeLogoProps {
  size?: number;
  className?: string;
}

export const BKCodeLogo: React.FC<BKCodeLogoProps> = ({ size = 44, className = '' }) => {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="BKCode logo"
    >
      {/* Scalloped / organic hex-cloud outline inspired by desktop coding assistant badge */}
      <path
        d="M24 4.5C26.9 4.5 29.5 6.1 30.9 8.5C33.7 8.4 36.4 9.8 37.9 12.3C39.4 14.8 39.3 17.8 37.9 20.3C39.8 22.3 40.5 25.3 39.4 28C38.3 30.7 35.8 32.5 32.9 32.8C31.9 35.6 29.4 37.6 26.4 38.1C24.8 40.5 22.1 42 19.1 42C16.1 42 13.4 40.4 11.9 37.9C9.1 38 6.4 36.6 4.9 34.1C3.4 31.6 3.5 28.6 4.9 26.1C3 24.1 2.3 21.1 3.4 18.4C4.5 15.7 7 13.9 9.9 13.6C10.9 10.8 13.4 8.8 16.4 8.3C18 5.9 20.8 4.5 24 4.5Z"
        stroke="currentColor"
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
        transform="translate(2.5, 0.8)"
      />
      {/* Terminal chevron > */}
      <path
        d="M17.5 19.5L22.5 24L17.5 28.5"
        stroke="currentColor"
        strokeWidth="2.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Terminal underscore _ */}
      <path
        d="M25.5 28.5H31.5"
        stroke="currentColor"
        strokeWidth="2.75"
        strokeLinecap="round"
      />
    </svg>
  );
};
