import { useEffect, useRef } from 'react';
import type { Line } from '@/lib/stringart/engine';
import { drawArtwork } from '@/lib/stringart/render';
import type { Hallmark, ProjectParams } from '@/lib/stringart/types';
import { cn } from '@/lib/utils';

type ArtworkCanvasProps = {
  lines: Line[];
  params: ProjectParams;
  layer?: string | undefined;
  currentN?: number | undefined;
  size?: number;
  padding?: number | undefined;
  showNumbers?: boolean;
  hallmark?: Hallmark | undefined;
  className?: string;
  label?: string;
};

export function ArtworkCanvas({
  lines,
  params,
  layer,
  currentN,
  size = 900,
  padding,
  showNumbers = false,
  hallmark,
  className,
  label = 'Desenho de string art com pregos numerados',
}: ArtworkCanvasProps) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas=ref.current;if(!canvas)return;
    const observer=new IntersectionObserver(entries=>{if(entries.some(entry=>entry.isIntersecting))drawArtwork(canvas,lines,params,{size,padding,layer,currentN,showNumbers,hallmark});});
    observer.observe(canvas);
    const print=()=>drawArtwork(canvas,lines,params,{size,padding,layer,currentN,showNumbers,hallmark});
    window.addEventListener('beforeprint',print);
    return ()=>{observer.disconnect();window.removeEventListener('beforeprint',print);};
  }, [lines, params, size, padding, layer, currentN, showNumbers, hallmark]);

  return (
    <canvas
      ref={ref}
      width={size}
      height={size}
      role="img"
      aria-label={label}
      className={cn('block h-auto w-full', className)}
    />
  );
}
