import React, { useEffect, useRef, useState } from 'react';
import { formatNaira } from '../../utils/format';

interface AnimatedBalanceProps {
  value: number;
  hidden: boolean;
  className?: string;
}

export const AnimatedBalance: React.FC<AnimatedBalanceProps> = ({ value, hidden, className = '' }) => {
  const [displayValue, setDisplayValue] = useState(value);
  const prevRef = useRef(value);

  useEffect(() => {
    const start = prevRef.current;
    const end = value;
    if (start === end) {
      setDisplayValue(end);
      return;
    }

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced) {
      prevRef.current = end;
      setDisplayValue(end);
      return;
    }

    const duration = 380;
    const startTime = performance.now();
    let frameId = 0;

    const step = (now: number) => {
      const progress = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplayValue(Math.round(start + (end - start) * eased));
      if (progress < 1) {
        frameId = requestAnimationFrame(step);
      } else {
        prevRef.current = end;
      }
    };

    frameId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frameId);
  }, [value]);

  if (hidden) {
    return <span className={`tabular-nums tracking-wider ${className}`}>₦••••••••</span>;
  }

  return <span className={`tabular-nums ${className}`}>{formatNaira(displayValue, true)}</span>;
};
