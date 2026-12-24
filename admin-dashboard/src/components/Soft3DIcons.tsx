import React from 'react';

interface IconProps {
  size?: number;
  className?: string;
}

export const Soft3DIcon: React.FC<{
  name:
    | 'overview'
    | 'livemap'
    | 'attendance'
    | 'fieldvisits'
    | 'analytics'
    | 'locations'
    | 'users'
    | 'leaves'
    | 'audit'
    | 'present'
    | 'absent'
    | 'late'
    | 'pending'
    | 'rejected'
    | 'verified';
  size?: number;
  className?: string;
}> = ({ name, size = 22, className = '' }) => {
  const palettes: Record<string, [string, string]> = {
    overview: ['#6366F1', '#0EA5E9'],
    livemap: ['#0EA5E9', '#10B981'],
    attendance: ['#4F46E5', '#818CF8'],
    fieldvisits: ['#F59E0B', '#F97316'],
    analytics: ['#8B5CF6', '#EC4899'],
    locations: ['#06B6D4', '#3B82F6'],
    users: ['#4F46E5', '#0EA5E9'],
    leaves: ['#8B5CF6', '#6366F1'],
    audit: ['#64748B', '#334155'],
    present: ['#10B981', '#059669'],
    absent: ['#F43F5E', '#E11D48'],
    late: ['#F59E0B', '#D97706'],
    pending: ['#F59E0B', '#EA580C'],
    rejected: ['#F43F5E', '#BE123C'],
    verified: ['#10B981', '#0D9488'],
  };

  const [c1, c2] = palettes[name] || ['#4F46E5', '#0EA5E9'];
  const gradId = `s3d-${name}-${size}`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 44 44"
      fill="none"
      className={className}
      xmlns="http://www.w3.org/2000/svg"
    >
      <defs>
        <linearGradient id={gradId} x1="4" y1="4" x2="40" y2="40" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={c1} />
          <stop offset="100%" stopColor={c2} />
        </linearGradient>
      </defs>
      {/* Soft 3D squircle base */}
      <rect x="3" y="4" width="38" height="38" rx="12" fill={`url(#${gradId})`} />
      {/* Top-left specular highlight */}
      <rect x="4" y="5" width="36" height="18" rx="10" fill="white" fillOpacity="0.18" />
      {/* Crisp white symbol */}
      {name === 'overview' && (
        <g fill="white">
          <rect x="12" y="13" width="8" height="8" rx="2.5" />
          <rect x="24" y="13" width="8" height="8" rx="2.5" fillOpacity="0.85" />
          <rect x="12" y="25" width="8" height="8" rx="2.5" fillOpacity="0.85" />
          <rect x="24" y="25" width="8" height="8" rx="2.5" />
        </g>
      )}
      {(name === 'livemap' || name === 'locations') && (
        <path
          d="M22 11C17.58 11 14 14.58 14 19C14 25 22 33 22 33C22 33 30 25 30 19C30 14.58 26.42 11 22 11ZM22 22C20.34 22 19 20.66 19 19C19 17.34 20.34 16 22 16C23.66 16 25 17.34 25 19C25 20.66 23.66 22 22 22Z"
          fill="white"
        />
      )}
      {(name === 'attendance' || name === 'verified' || name === 'present') && (
        <path
          d="M15 22.5L19.5 27L29 17.5"
          stroke="white"
          strokeWidth="3.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
      {name === 'fieldvisits' && (
        <path
          d="M14 18H30C31.1 18 32 18.9 32 20V30C32 31.1 31.1 32 30 32H14C12.9 32 12 31.1 12 30V20C12 18.9 12.9 18 14 18ZM18 18V15C18 13.9 18.9 13 20 13H24C25.1 13 26 13.9 26 15V18"
          stroke="white"
          strokeWidth="2.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
      {name === 'analytics' && (
        <g fill="white">
          <rect x="13" y="24" width="4.5" height="9" rx="2" />
          <rect x="20" y="18" width="4.5" height="15" rx="2" />
          <rect x="27" y="13" width="4.5" height="20" rx="2" />
        </g>
      )}
      {name === 'users' && (
        <g fill="white">
          <circle cx="22" cy="17" r="4.5" />
          <path d="M13 31C13 26.5 17 24 22 24C27 24 31 26.5 31 31" stroke="white" strokeWidth="2.8" strokeLinecap="round" fill="none" />
        </g>
      )}
      {(name === 'leaves' || name === 'late' || name === 'pending') && (
        <g stroke="white" strokeWidth="2.8" strokeLinecap="round">
          <circle cx="22" cy="23" r="9" fill="none" />
          <path d="M22 18V23L25.5 25" />
        </g>
      )}
      {(name === 'absent' || name === 'rejected') && (
        <path
          d="M16 17L28 29M28 17L16 29"
          stroke="white"
          strokeWidth="3.2"
          strokeLinecap="round"
        />
      )}
      {name === 'audit' && (
        <g stroke="white" strokeWidth="2.6" strokeLinecap="round">
          <circle cx="20" cy="21" r="6" fill="none" />
          <path d="M24.5 25.5L30 31" />
        </g>
      )}
    </svg>
  );
};

export const HeroCityIllustration: React.FC<IconProps> = ({ className = '' }) => (
  <svg width="160" height="96" viewBox="0 0 160 96" fill="none" className={className}>
    <ellipse cx="80" cy="84" rx="68" ry="10" fill="white" fillOpacity="0.1" />
    <rect x="26" y="38" width="26" height="44" rx="5" fill="#4F46E5" />
    <rect x="60" y="22" width="36" height="60" rx="6" fill="#0EA5E9" />
    <rect x="104" y="42" width="28" height="40" rx="5" fill="#10B981" />
    <rect x="68" y="32" width="6" height="6" rx="1.5" fill="white" fillOpacity="0.85" />
    <rect x="82" y="32" width="6" height="6" rx="1.5" fill="white" fillOpacity="0.85" />
    <rect x="68" y="44" width="6" height="6" rx="1.5" fill="white" fillOpacity="0.85" />
    <rect x="82" y="44" width="6" height="6" rx="1.5" fill="white" fillOpacity="0.85" />
    <path
      d="M78 4C72.48 4 68 8.48 68 14C68 20.5 78 29 78 29C78 29 88 20.5 88 14C88 8.48 83.52 4 78 4Z"
      fill="#F59E0B"
    />
    <circle cx="78" cy="14" r="3.5" fill="#14123A" />
  </svg>
);
