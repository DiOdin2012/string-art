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
    if (ref.current) drawArtwork(ref.current, lines, params, { size, padding, layer, currentN, showNumbers, hallmark });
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
