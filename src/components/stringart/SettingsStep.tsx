import { ArrowLeft, ArrowRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { PALETTES } from '@/lib/stringart/engine';
import type { PaletteKey, ProjectParams } from '@/lib/stringart/types';
import { RangeField } from './RangeField';

const paletteNames: Record<PaletteKey, string> = {
  pb: 'P&B',
  cmyk: 'CMYK',
  quente: 'Quente',
  custom: 'Personalizada',
};

const paletteDescriptions: Record<PaletteKey, string> = {
  pb: 'Uma camada de preto para um desenho monocromático.',
  cmyk: 'Amarelo, magenta, ciano e preto em camadas sobrepostas.',
  quente: 'Ocre, vermelho, azul e preto para uma paleta terrosa.',
  custom: 'Escolha até oito cores reais dos seus fios.',
};

type SettingsStepProps = {
  params: ProjectParams;
  onParams: (params: ProjectParams) => void;
  onBack: () => void;
  onGenerate: () => void;
  generating: boolean;
  complexity: number;
  portrait: boolean;
};

export function SettingsStep({ params, onParams, onBack, onGenerate, generating, complexity, portrait }: SettingsStepProps) {
  const update = (patch: Partial<ProjectParams>) => onParams({ ...params, ...patch });
  const selectPalette = (palette: PaletteKey) => {
    const layers = PALETTES[palette];
    if (palette === 'custom') update({palette, layers: params.layers.map((l,i)=>({...l,name:`Fio ${i+1}`}))});
    else if (layers) update({ palette, layers });
  };
  const recommendedLines = Math.min(85000, Math.max(1000, Math.round((2500 + complexity * 6500) * Math.sqrt(params.pins / 240) * Math.sqrt(params.layers.length) * (portrait ? 1.2 : 1) * (.2 / params.opacity))));

  return (
    <div className="mx-auto max-w-3xl space-y-8">
      <div>
        <p className="mb-2 text-sm font-medium uppercase tracking-[0.16em] text-primary">Passo 2</p>
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Ajuste o seu desenho</h1>
        <p className="mt-3 leading-relaxed text-muted-foreground">
          Defina as cores e a densidade. Pode pausar ou cancelar a geração a qualquer momento.
        </p>
      </div>

      <section className="space-y-4">
        <h2 className="text-lg font-semibold">Paleta</h2>
        <div className="grid gap-3 sm:grid-cols-3">
          {(Object.keys(paletteNames) as PaletteKey[]).map((key) => {
            const layers = key==='custom' && params.palette==='custom' ? params.layers : PALETTES[key] ?? [];
            const selected = params.palette === key;
            return (
              <button
                key={key}
                type="button"
                aria-pressed={selected}
                onClick={() => selectPalette(key)}
                className={`rounded-2xl border p-4 text-left transition-colors ${selected ? 'border-primary bg-secondary' : 'border-border bg-card hover:bg-secondary'}`}
              >
                <span className="mb-3 flex gap-1">
                  {layers.map((layer) => (
                    <span key={layer.name} className="h-4 w-4 rounded-full border border-black/10" style={{ backgroundColor: layer.hex }} title={layer.name} />
                  ))}
                </span>
                <span className="block font-medium">{paletteNames[key]}</span>
                <span className="mt-1 block text-xs leading-relaxed text-muted-foreground">{paletteDescriptions[key]}</span>
              </button>
            );
          })}
        </div>
      </section>

      {params.palette==='custom' && <section className="space-y-3 rounded-2xl bg-card p-5" aria-label="Cores dos fios">
        {params.layers.map((layer,index)=><div key={layer.name} className="flex items-center gap-3">
          <label htmlFor={`thread-${index}`} className="text-sm">{layer.name}</label>
          <input id={`thread-${index}`} type="color" value={layer.hex} onChange={event=>update({layers:params.layers.map((l,i)=>i===index?{...l,hex:event.target.value}:l)})} />
          <span className="text-xs">{layer.hex}</span>
        </div>)}
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" disabled={params.layers.length>=8} onClick={()=>update({layers:[...params.layers,{name:`Fio ${params.layers.length+1}`,hex:'#805238'}]})}>Adicionar fio</Button>
          <Button type="button" variant="outline" disabled={params.layers.length<=1} onClick={()=>update({layers:params.layers.slice(0,-1)})}>Remover último fio</Button>
        </div>
      </section>}
      <section className="space-y-7 rounded-2xl bg-card p-5 sm:p-7">
        <RangeField
          id="pins"
          label="Pregos"
          value={params.pins}
          min={120}
          max={500}
          step={1}
          onChange={(pins) => update({ pins })}
          hint="Até 500 pregos permitem percursos mais precisos à volta da moldura."
        />
        <div className="space-y-3">
          <RangeField
            id="total-lines"
            label="Linhas totais"
            value={params.totalLines}
            min={100}
            max={85000}
            step={1}
            onChange={(totalLines) => update({ totalLines })}
            hint="Limite global para todas as cores, ajustável até 85 000 linhas. Também pode escrever o valor no campo numérico."
          />
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" variant="outline" size="sm" className="rounded-full" onClick={() => update({ totalLines: recommendedLines })}>
              Usar recomendado: {recommendedLines.toLocaleString('pt-PT')} linhas
            </Button>
            <span className="text-xs text-muted-foreground">Estimativa pela complexidade dos pixels, retrato, pregos, cores e opacidade; a geração pode terminar antes se não houver melhoria.</span>
          </div>
        </div>
        <RangeField
          id="opacity"
          label="Opacidade"
          value={params.opacity}
          min={0.05}
          max={1}
          step={0.05}
          onChange={(opacity) => update({ opacity })}
          display={params.opacity.toFixed(2)}
          hint="Absorção do fio na simulação e no desenho. Valores baixos favorecem transições suaves."
        />
        <div className="space-y-2">
          <label htmlFor="diameter" className="text-sm font-medium">Diâmetro da peça</label>
          <div className="flex items-center gap-3">
            <input
              id="diameter"
              type="number"
              min={1}
              step={1}
              value={params.diameterMm}
              onChange={(event) => {
                const diameterMm = event.target.valueAsNumber;
                if (Number.isFinite(diameterMm) && diameterMm > 0) update({ diameterMm });
              }}
              className="h-11 w-32 rounded-lg border border-input bg-background px-3 text-sm outline-hidden focus:ring-2 focus:ring-ring"
            />
            <span className="text-sm text-muted-foreground">mm</span>
          </div>
        </div>
      </section>

      <div className="rounded-2xl border border-border p-5 text-sm leading-relaxed text-muted-foreground">
        <strong className="font-medium text-foreground">Resumo:</strong> {params.layers.length} {params.layers.length === 1 ? 'camada' : 'camadas'}, até {params.totalLines.toLocaleString('pt-PT')} linhas no total, {params.pins} pregos e {params.diameterMm} mm de diâmetro.
      </div>

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-between">
        <Button type="button" variant="outline" className="rounded-full" onClick={onBack}>
          <ArrowLeft aria-hidden="true" /> Voltar à imagem
        </Button>
        <Button type="button" size="lg" className="rounded-full" onClick={onGenerate} disabled={generating}>
          {generating ? 'A preparar a imagem…' : 'Gerar string art'}
          {!generating && <ArrowRight aria-hidden="true" />}
        </Button>
      </div>
    </div>
  );
}
