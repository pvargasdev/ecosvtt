import React from 'react';

// Ícones de contorno de cada dado, usados na lista da janela de dados.

const D4Icon = ({ className }) => (
  <svg viewBox="0 0 100 100" className={className} fill="none" stroke="currentColor" strokeWidth="6" strokeLinejoin="round">
    <path d="M50 15 L85 80 L15 80 Z" />
  </svg>
);

const D6Icon = ({ className }) => (
  <svg viewBox="0 0 100 100" className={className} fill="none" stroke="currentColor" strokeWidth="6" strokeLinejoin="round">
    <rect x="15" y="15" width="70" height="70" rx="10" />
  </svg>
);

const D8Icon = ({ className }) => (
  <svg viewBox="0 0 100 100" className={className} fill="none" stroke="currentColor" strokeWidth="6" strokeLinejoin="round">
    <path d="M50 10 L85 50 L50 90 L15 50 Z" />
  </svg>
);

const D10Icon = ({ className }) => (
  <svg viewBox="0 0 100 100" className={className} fill="none" stroke="currentColor" strokeWidth="6" strokeLinejoin="round">
    <path d="M50 10 L90 37 L90 63 L50 90 L10 63 L10 37 Z" />
  </svg>
);

const D12Icon = ({ className }) => (
  <svg viewBox="0 0 100 100" className={className} fill="none" stroke="currentColor" strokeWidth="6" strokeLinejoin="round">
    <path d="M50 10 L90 38 L75 85 L25 85 L10 38 Z" />
  </svg>
);

const D20Icon = ({ className }) => (
  <svg viewBox="0 0 100 100" className={className} fill="none" stroke="currentColor" strokeWidth="6" strokeLinejoin="round">
    <path d="M50 10 L88 30 L88 70 L50 90 L13 70 L13 30 Z" />
  </svg>
);

const ICON_MAP = { d4: D4Icon, d6: D6Icon, d8: D8Icon, d10: D10Icon, d12: D12Icon, d20: D20Icon };

export const DieIcon = ({ type, className }) => {
  const Icon = ICON_MAP[type] || D6Icon;
  return <Icon className={className} />;
};
