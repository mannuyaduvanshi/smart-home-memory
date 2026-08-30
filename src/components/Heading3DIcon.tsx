import React from 'react';

export type Icon3DVariant = 
  | 'emerald' 
  | 'teal' 
  | 'blue' 
  | 'indigo' 
  | 'amber' 
  | 'purple' 
  | 'rose' 
  | 'violet' 
  | 'stone';

export type Icon3DSize = 'sm' | 'md' | 'lg' | 'xl';

interface Heading3DIconProps {
  icon: React.ReactNode;
  variant?: Icon3DVariant;
  size?: Icon3DSize;
  className?: string;
  badge?: React.ReactNode;
  id?: string;
}

const VARIANT_STYLES: Record<Icon3DVariant, {
  gradient: string;
  topHighlight: string;
  bevelShadow: string;
  textColor: string;
  glowShadow: string;
}> = {
  emerald: {
    gradient: 'bg-gradient-to-b from-[#3DA973] via-[#2D5A43] to-[#1B3E2C] dark:from-[#4DBA84] dark:via-[#2F6B4D] dark:to-[#173825]',
    topHighlight: 'border-t-2 border-emerald-200/50 dark:border-emerald-300/30',
    bevelShadow: 'border-b-[3.5px] border-[#132A1E] dark:border-[#0D1E14]',
    textColor: 'text-white',
    glowShadow: 'shadow-lg shadow-emerald-950/25',
  },
  teal: {
    gradient: 'bg-gradient-to-b from-[#2DD4BF] via-[#0F766E] to-[#115E59] dark:from-[#14B8A6] dark:via-[#0D9488] dark:to-[#134E4A]',
    topHighlight: 'border-t-2 border-teal-200/60 dark:border-teal-300/40',
    bevelShadow: 'border-b-[3.5px] border-[#042F2E] dark:border-[#021F1E]',
    textColor: 'text-white',
    glowShadow: 'shadow-lg shadow-teal-950/25',
  },
  blue: {
    gradient: 'bg-gradient-to-b from-[#60A5FA] via-[#2563EB] to-[#1E40AF] dark:from-[#3B82F6] dark:via-[#1D4ED8] dark:to-[#1E3A8A]',
    topHighlight: 'border-t-2 border-blue-200/60 dark:border-blue-300/40',
    bevelShadow: 'border-b-[3.5px] border-[#172554] dark:border-[#0F172A]',
    textColor: 'text-white',
    glowShadow: 'shadow-lg shadow-blue-950/25',
  },
  indigo: {
    gradient: 'bg-gradient-to-b from-[#818CF8] via-[#4F46E5] to-[#3730A3] dark:from-[#6366F1] dark:via-[#4338CA] dark:to-[#312E81]',
    topHighlight: 'border-t-2 border-indigo-200/60 dark:border-indigo-300/40',
    bevelShadow: 'border-b-[3.5px] border-[#1E1B4B] dark:border-[#131131]',
    textColor: 'text-white',
    glowShadow: 'shadow-lg shadow-indigo-950/25',
  },
  amber: {
    gradient: 'bg-gradient-to-b from-[#FBBF24] via-[#D97706] to-[#92400E] dark:from-[#F59E0B] dark:via-[#B45309] dark:to-[#78350F]',
    topHighlight: 'border-t-2 border-amber-100/70 dark:border-amber-200/40',
    bevelShadow: 'border-b-[3.5px] border-[#451A03] dark:border-[#2D1102]',
    textColor: 'text-white',
    glowShadow: 'shadow-lg shadow-amber-950/25',
  },
  purple: {
    gradient: 'bg-gradient-to-b from-[#C084FC] via-[#9333EA] to-[#6B21A8] dark:from-[#A855F7] dark:via-[#7E22CE] dark:to-[#581C87]',
    topHighlight: 'border-t-2 border-purple-200/60 dark:border-purple-300/40',
    bevelShadow: 'border-b-[3.5px] border-[#3B0764] dark:border-[#24043D]',
    textColor: 'text-white',
    glowShadow: 'shadow-lg shadow-purple-950/25',
  },
  rose: {
    gradient: 'bg-gradient-to-b from-[#FB7185] via-[#E11D48] to-[#9F1239] dark:from-[#F43F5E] dark:via-[#BE123C] dark:to-[#881337]',
    topHighlight: 'border-t-2 border-rose-200/60 dark:border-rose-300/40',
    bevelShadow: 'border-b-[3.5px] border-[#4C0519] dark:border-[#300310]',
    textColor: 'text-white',
    glowShadow: 'shadow-lg shadow-rose-950/25',
  },
  violet: {
    gradient: 'bg-gradient-to-b from-[#A78BFA] via-[#7C3AED] to-[#5B21B6] dark:from-[#8B5CF6] dark:via-[#6D28D9] dark:to-[#4C1D95]',
    topHighlight: 'border-t-2 border-violet-200/60 dark:border-violet-300/40',
    bevelShadow: 'border-b-[3.5px] border-[#2E1065] dark:border-[#1E0B42]',
    textColor: 'text-white',
    glowShadow: 'shadow-lg shadow-violet-950/25',
  },
  stone: {
    gradient: 'bg-gradient-to-b from-[#78716C] via-[#44403C] to-[#292524] dark:from-[#57534E] dark:via-[#292524] dark:to-[#1C1917]',
    topHighlight: 'border-t-2 border-stone-300/50 dark:border-stone-400/30',
    bevelShadow: 'border-b-[3.5px] border-[#0C0A09] dark:border-black',
    textColor: 'text-white',
    glowShadow: 'shadow-lg shadow-stone-950/25',
  },
};

const SIZE_STYLES: Record<Icon3DSize, {
  container: string;
  iconWrap: string;
  badgeSize: string;
}> = {
  sm: {
    container: 'w-10 h-10 sm:w-11 sm:h-11 rounded-xl',
    iconWrap: '[&_svg]:w-5 [&_svg]:h-5',
    badgeSize: 'w-2.5 h-2.5',
  },
  md: {
    container: 'w-12 h-12 sm:w-14 sm:h-14 rounded-2xl',
    iconWrap: '[&_svg]:w-6 [&_svg]:h-6 sm:[&_svg]:w-7 sm:[&_svg]:h-7',
    badgeSize: 'w-3 h-3',
  },
  lg: {
    container: 'w-14 h-14 sm:w-16 sm:h-16 rounded-2xl sm:rounded-3xl',
    iconWrap: '[&_svg]:w-7 [&_svg]:h-7 sm:[&_svg]:w-8 sm:[&_svg]:h-8',
    badgeSize: 'w-3.5 h-3.5',
  },
  xl: {
    container: 'w-18 h-18 sm:w-20 sm:h-20 rounded-3xl',
    iconWrap: '[&_svg]:w-9 [&_svg]:h-9 sm:[&_svg]:w-10 sm:[&_svg]:h-10',
    badgeSize: 'w-4 h-4',
  },
};

export const Heading3DIcon: React.FC<Heading3DIconProps> = ({
  icon,
  variant = 'emerald',
  size = 'md',
  className = '',
  badge,
  id,
}) => {
  const v = VARIANT_STYLES[variant];
  const s = SIZE_STYLES[size];

  return (
    <div
      id={id}
      className={`relative inline-flex items-center justify-center shrink-0 border-x border-t border-black/10 dark:border-white/10 transition-transform duration-200 select-none ${s.container} ${v.gradient} ${v.topHighlight} ${v.bevelShadow} ${v.glowShadow} ${className}`}
      style={{
        boxShadow: '0 8px 16px -4px rgba(0,0,0,0.2), inset 0 1px 0 0 rgba(255,255,255,0.3)',
      }}
    >
      {/* Subtle 3D Top Corner Reflection Light */}
      <div className="absolute top-1 left-1.5 right-1.5 h-1/3 bg-gradient-to-b from-white/30 to-transparent rounded-t-xl pointer-events-none" />

      {/* Main Elevated Icon with 3D Drop Shadow */}
      <div className={`relative z-10 ${v.textColor} ${s.iconWrap} drop-shadow-[0_2px_3px_rgba(0,0,0,0.45)]`}>
        {icon}
      </div>

      {/* Optional Badge / Status Dot */}
      {badge && (
        <div className="absolute -top-1.5 -right-1.5 z-20">
          {badge}
        </div>
      )}
    </div>
  );
};
