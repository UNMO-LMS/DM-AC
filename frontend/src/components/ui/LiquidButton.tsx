import React, { useState } from 'react';
import { Loader2, Plus } from 'lucide-react';
import { Liquid, type Colors } from './button-1';

/** Original blue palette with R/B swapped -> Ampracore red theme (#A00000 family). */
export const AMPRA_LIQUID_COLORS: Colors = {
  color1: '#FFFFFF',
  color2: '#C5101E',
  color3: '#E28990',
  color4: '#FCFCFE',
  color5: '#FDF9F9',
  color6: '#E7B8B2',
  color7: '#CB2D0E',
  color8: '#E91700',
  color9: '#EF4347',
  color10: '#F47B7D',
  color11: '#FC060B',
  color12: '#EAC1C5',
  color13: '#DE0314',
  color14: '#F6BAB6',
  color15: '#EBBEC1',
  color16: '#CB0E29',
  color17: '#C04C3F',
};

interface LiquidButtonProps {
  children: React.ReactNode;
  type?: 'button' | 'submit' | 'reset';
  form?: string;
  disabled?: boolean;
  loading?: boolean;
  onClick?: React.MouseEventHandler<HTMLButtonElement>;
  className?: string;
  /** Label se pehle animated + icon dikhata ha. */
  plusIcon?: boolean;
}

export const LiquidButton: React.FC<LiquidButtonProps> = ({
  children,
  type = 'button',
  form,
  disabled = false,
  loading = false,
  onClick,
  className = '',
  plusIcon = false,
}) => {
  const [isHovered, setIsHovered] = useState(false);
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const off = disabled || loading;

  return (
    <div
      className={`relative inline-block h-[52px] min-w-[210px] border-2 border-[#A00000] bg-white rounded-lg ${
        off ? 'opacity-60' : 'transition-all duration-500 ease-out hover:-translate-y-0.5 hover:shadow-[0_10px_22px_-8px_rgba(160,0,0,0.55)]'
      } ${className}`}
    >
      <div className='absolute w-[112.81%] h-[128.57%] top-[8.57%] left-1/2 -translate-x-1/2 filter blur-[19px] opacity-20 pointer-events-none'>
        <span className='absolute inset-0 rounded-lg bg-[#d9d9d9] filter blur-[6.5px]'></span>
        <div className='relative w-full h-full overflow-hidden rounded-lg'>
          <Liquid isHovered={isHovered} colors={AMPRA_LIQUID_COLORS} />
        </div>
      </div>
      <div className='absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-[40%] w-[92.23%] h-[112.85%] rounded-lg bg-[#280101] filter blur-[7.3px] pointer-events-none'></div>
      <div className='relative w-full h-full overflow-hidden rounded-lg pointer-events-none'>
        <span className='absolute inset-0 rounded-lg bg-[#d9d9d9]'></span>
        <span className='absolute inset-0 rounded-lg bg-black'></span>
        <Liquid isHovered={isHovered} colors={AMPRA_LIQUID_COLORS} />
        {/* liquid-soften: effect ko bahut halka rakhta ha */}
        <span className={`absolute inset-0 rounded-lg bg-black/45 pointer-events-none transition-opacity duration-700 ${isHovered && !off ? 'opacity-40' : 'opacity-100'}`}></span>
        {[1, 2, 3, 4, 5].map((i) => (
          <span
            key={i}
            className={`absolute inset-0 rounded-lg border-solid border-[3px] mix-blend-overlay filter ${
              i <= 2 ? 'blur-[3px]' : i === 3 ? 'blur-[5px]' : 'blur-[4px]'
            }`}
          ></span>
        ))}
        <span className='absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-[40%] w-[70.8%] h-[42.85%] rounded-lg filter blur-[15px] bg-[#600]'></span>
        {/* liquid-hover: cursor ke sath chalne wali spotlight */}
        <span
          aria-hidden='true'
          className='absolute inset-0 rounded-lg pointer-events-none transition-opacity duration-500'
          style={{
            opacity: isHovered && !off ? 1 : 0,
            background: `radial-gradient(120px circle at ${pos.x}px ${pos.y}px, rgba(255,255,255,0.28), transparent 70%)`,
          }}
        ></span>
      </div>
      <button
        type={type}
        form={form}
        disabled={off}
        onClick={onClick}
        onMouseEnter={() => setIsHovered(true)}
        onMouseMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          setPos({ x: e.clientX - r.left, y: e.clientY - r.top });
        }}
        onMouseLeave={() => setIsHovered(false)}
        className={`absolute inset-0 z-10 rounded-lg bg-transparent flex items-center justify-center gap-2 px-6 text-white text-sm font-bold tracking-wide whitespace-nowrap ${
          off ? 'cursor-not-allowed' : 'cursor-pointer'
        }`}
      >
        {loading ? (
          <Loader2 className='w-4 h-4 animate-spin' />
        ) : plusIcon ? (
          <Plus
            aria-hidden='true'
            className='w-6 h-6 transition-transform duration-500 ease-out'
            strokeWidth={3}
            style={{ transform: isHovered && !off ? 'rotate(180deg) scale(1.15)' : 'rotate(0deg) scale(1)' }}
          />
        ) : null}
        <span>{children}</span>
      </button>
    </div>
  );
};
