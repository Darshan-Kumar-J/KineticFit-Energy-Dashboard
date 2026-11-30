import { Award, Flame, Leaf, Shield, Zap } from 'lucide-react';
import type { BadgeCode, EquipmentType } from '../shared/energy';

export function EquipmentIcon({
  type,
  className = 'w-5 h-5',
}: {
  type: EquipmentType;
  className?: string;
}) {
  switch (type) {
    case 'treadmill':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={className} aria-hidden="true">
          <path d="M4 18h16l1-2H5l-1 2z" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M16 16l2.5-9.5M18.5 6.5L15 5" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M7 18v2M17 18v2" strokeLinecap="round" />
        </svg>
      );
    case 'bike':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={className} aria-hidden="true">
          <circle cx="6.5" cy="16.5" r="3.5" />
          <circle cx="17.5" cy="16.5" r="3.5" />
          <path d="M6.5 16.5L10.5 9h4l3 7.5M10.5 9l-2-3h3M15.5 6h2.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'elliptical':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={className} aria-hidden="true">
          <ellipse cx="12" cy="17.5" rx="7" ry="2.2" />
          <path d="M9 17.5L11 5M15 17.5L13 5" strokeLinecap="round" />
          <path d="M8 10h8" strokeLinecap="round" />
        </svg>
      );
    case 'rower':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={className} aria-hidden="true">
          <path d="M3 17h18" strokeLinecap="round" />
          <circle cx="6" cy="14" r="2.5" />
          <path d="M8.5 14h6l2.5-4.5M15 9.5h3" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M10 17v2M19 17v2" strokeLinecap="round" />
        </svg>
      );
    case 'stair_climber':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={className} aria-hidden="true">
          <path d="M5 19h4v-3.5h4V12h4V8.5h2" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M5 19V7M19 19V8.5" strokeLinecap="round" />
        </svg>
      );
    case 'cable':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={className} aria-hidden="true">
          <path d="M5 4v16M19 4v16M5 5h14" strokeLinecap="round" />
          <path d="M12 5v9M9 14h6l-1 4h-4l-1-4z" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'arm_ergometer':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={className} aria-hidden="true">
          <circle cx="12" cy="11" r="4" />
          <path d="M8 11H5M16 11h3M12 15v5M8 20h8" strokeLinecap="round" />
        </svg>
      );
  }
}

export function BadgeGlyph({
  code,
  className = 'w-4 h-4',
}: {
  code: BadgeCode;
  className?: string;
}) {
  switch (code) {
    case 'power_user':
      return <Award className={className} aria-hidden="true" />;
    case 'high_voltage':
      return <Zap className={className} aria-hidden="true" />;
    case 'on_fire':
      return <Flame className={className} aria-hidden="true" />;
    case 'eco_warrior':
      return <Leaf className={className} aria-hidden="true" />;
    case 'iron_generator':
      return <Shield className={className} aria-hidden="true" />;
  }
}
