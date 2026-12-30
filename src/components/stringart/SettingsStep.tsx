import { ArrowLeft, ArrowRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { PALETTES } from '@/lib/stringart/engine';
import type { PaletteKey, ProjectParams } from '@/lib/stringart/types';
import { RangeField } from './RangeField';

const paletteNames: Record<PaletteKey, string> = {
  pb: 'P&B',
  cmyk: 'CMYK',
  quente: 'Quente',
};

const paletteDescriptions: Record<PaletteKey, string> = {
  pb: 'Uma camada de preto para um desenho monocromático.',
  cmyk: 'Amarelo, magenta, ciano e preto em camadas sobrepostas.',
  quente: 'Ocre, vermelho, azul e preto para uma paleta terrosa.',
};

type SettingsStepProps = {
  params: ProjectParams;
  onParams: (params: ProjectParams) => void;
  onBack: () => void;
  onGenerate: () => void;
  generating: boolean;
};

export function SettingsStep({ params, onParams, onBack, onGenerate, generating }: SettingsStepProps) {
  const update = (patch: Partial<ProjectParams>) => onParams({ ...params, ...patch });
  const selectPalette = (palette: PaletteKey) => {
    const layers = PALETTES[palette];
    if (layers) update({ palette, layers });
  };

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
            const layers = PALETTES[key] ?? [];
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

      <section className="space-y-7 rounded-2xl bg-card p-5 sm:p-7">
        <RangeField
          id="pins"
          label="Pinos"
          value={params.pins}
          min={120}
          max={360}
          step={1}
          onChange={(pins) => update({ pins })}
          hint="Mais pinos permitem percursos mais precisos à volta da moldura."
        />
        <RangeField
          id="lines-per-layer"
          label="Linhas por cor"
          value={params.linesPerLayer}
          min={100}
          max={3000}
          step={1}
          onChange={(linesPerLayer) => update({ linesPerLayer })}
          hint="É o máximo por camada; uma camada pode terminar mais cedo quando já estiver coberta."
        />
        <RangeField
          id="opacity"
          label="Opacidade"
          value={params.opacity}
          min={0.05}
          max={1}
          step={0.05}
          onChange={(opacity) => update({ opacity })}
          display={params.opacity.toFixed(2)}
          hint="Controla quanto cada linha reduz a densidade da imagem durante o cálculo."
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
        <strong className="font-medium text-foreground">Resumo:</strong> {params.layers.length} {params.layers.length === 1 ? 'camada' : 'camadas'}, até {params.layers.length * params.linesPerLayer} linhas, {params.pins} pinos e {params.diameterMm} mm de diâmetro.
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
