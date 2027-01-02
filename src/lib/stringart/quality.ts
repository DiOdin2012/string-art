/** Métricas locais da imagem simulada; não são uma avaliação de identidade facial. */
export type Quality = { tonalRmse: number; chromaticRmse: number; edgeRmse: number; ssim: number; objective: number; size: number };
export function colorError(r: number, g: number, b: number) {
  const y = .299*r + .587*g + .114*b;
  return y*y + 3*((r-g)*(r-g)+(b-g)*(b-g));
}
export function measureQuality(target: Float32Array, image: Float32Array, size: number, objective: number): Quality {
  let tone=0,chroma=0,edges=0,ssim=0,blocks=0;
  const n=size*size, a=new Float32Array(n), b=new Float32Array(n);
  for(let i=0;i<n;i++){
    a[i]=.299*target[i*3]!+.587*target[i*3+1]!+.114*target[i*3+2]!;
    b[i]=.299*image[i*3]!+.587*image[i*3+1]!+.114*image[i*3+2]!;
    tone+=(a[i]!-b[i]!)**2;
    const r=image[i*3]!-target[i*3]!,g=image[i*3+1]!-target[i*3+1]!,bl=image[i*3+2]!-target[i*3+2]!;
    chroma+=((r-g)**2+(bl-g)**2)/2;
    if(i%size>0)edges+=((a[i]!-a[i-1]!)-(b[i]!-b[i-1]!))**2;
    if(i>=size)edges+=((a[i]!-a[i-size]!)-(b[i]!-b[i-size]!))**2;
  }
  for(let y=0;y<size;y+=8)for(let x=0;x<size;x+=8){
    let ma=0,mb=0,aa=0,bb=0,ab=0,count=0;
    for(let yy=y;yy<Math.min(size,y+8);yy++)for(let xx=x;xx<Math.min(size,x+8);xx++){
      const i=yy*size+xx,u=a[i]!,v=b[i]!;ma+=u;mb+=v;aa+=u*u;bb+=v*v;ab+=u*v;count++;
    }
    ma/=count;mb/=count;
    ssim+=((2*ma*mb+.0001)*(2*(ab/count-ma*mb)+.0009))/((ma*ma+mb*mb+.0001)*(aa/count-ma*ma+bb/count-mb*mb+.0009));blocks++;
  }
  return {tonalRmse:Math.sqrt(tone/n),chromaticRmse:Math.sqrt(chroma/n),edgeRmse:Math.sqrt(edges/(2*size*(size-1))),ssim:ssim/blocks,objective,size};
}
