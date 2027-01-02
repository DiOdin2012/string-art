import { useState } from 'react';
import { ArrowLeft, Download, FileJson, FileText, Image as ImageIcon, Pause, Play, Printer, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { createCsv, createGuide, createJson } from '@/lib/stringart/export';
import { deliverFile } from '@/lib/stringart/download';
import { createPngBlob } from '@/lib/stringart/render';
import type { Line } from '@/lib/stringart/engine';
import type { GenerationProgress, GenerationStatus, Hallmark, ProjectParams } from '@/lib/stringart/types';
import { ArtworkCanvas } from './ArtworkCanvas';
import { Assembly } from './Assembly';
import { LineTable } from './LineTable';
import { PrintSheet } from './PrintSheet';

type ResultStepProps = {
  quality: import('@/lib/stringart/quality').Quality | null;
  lines: Line[];
  params: ProjectParams;
  hallmark: Hallmark;
  status: GenerationStatus;
  progress: GenerationProgress;
  error: string;
  onPause: () => void;
  onResume: () => void;
  onCancel: () => void;
  onBack: () => void;
};

export function ResultStep({ quality, lines, params, hallmark, status, progress, error, onPause, onResume, onCancel, onBack }: ResultStepProps) {
  const [layer, setLayer] = useState('all');
  const [exportError, setExportError] = useState('');
  const activeLayer = layer === 'all' || params.layers.some((item) => item.name === layer) ? layer : 'all';
  const percentage = status === 'done' ? 100 : progress.total > 0 ? Math.min(100, Math.round((progress.done / progress.total) * 100)) : 0;

  const deliver = (blob: Blob, filename: string) => {
    setExportError('');
    void deliverFile(blob, filename).catch(() => setExportError('Não foi possível descarregar o ficheiro. Tente novamente.'));
  };
  const exportText = (content: string, filename: string, type: string) => deliver(new Blob([content], { type }), filename);
  const exportPng = () => {
    try {
      deliver(createPngBlob(lines, params, hallmark), 'string-art-2400.png');
    } catch {
      setExportError('Não foi possível criar o PNG. Tente novamente.');
    }
  };

  return (
    <div className="space-y-12">
      <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="mb-2 text-sm font-medium uppercase tracking-[0.16em] text-primary">Passo 3</p>
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">O seu desenho de linhas</h1>
          <p className="mt-3 max-w-2xl leading-relaxed text-muted-foreground">
            Veja as camadas, consulte todas as linhas e prepare os ficheiros para a montagem.
          </p>
        </div>
        <Button type="button" variant="outline" className="w-fit rounded-full" onClick={onBack}>
          <ArrowLeft aria-hidden="true" /> Alterar ajustes
        </Button>
      </div>

      <section className="rounded-2xl bg-card p-5 sm:p-6" aria-label="Estado da geração">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="font-medium">
              {status === 'running' && 'A gerar o desenho…'}
              {status === 'paused' && 'Geração em pausa'}
              {status === 'done' && 'Desenho concluído'}
              {status === 'cancelled' && 'Geração cancelada'}
              {status === 'error' && 'A geração encontrou um erro'}
              {status === 'idle' && 'Resultado guardado'}
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              {progress.generated} linhas geradas · objetivo de {progress.total || params.totalLines} · {percentage}%
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {status === 'running' && <Button type="button" variant="outline" className="rounded-full" onClick={onPause}><Pause aria-hidden="true" /> Pausar</Button>}
            {status === 'paused' && <Button type="button" variant="outline" className="rounded-full" onClick={onResume}><Play aria-hidden="true" /> Retomar</Button>}
            {(status === 'running' || status === 'paused') && <Button type="button" variant="outline" className="rounded-full" onClick={onCancel}><X aria-hidden="true" /> Cancelar</Button>}
          </div>
        </div>
        <div
          className="mt-5 h-2 overflow-hidden rounded-full bg-secondary"
          role="progressbar"
          aria-label="Progresso da geração"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percentage}
        >
          <div className="h-full rounded-full bg-primary transition-[width]" style={{ width: `${percentage}%` }} />
        </div>
        {status === 'cancelled' && <p className="mt-3 text-sm text-muted-foreground">As linhas parciais foram mantidas e continuam disponíveis para consulta e exportação.</p>}
        {error && <p role="alert" className="mt-4 rounded-xl bg-destructive/10 p-3 text-sm text-destructive">{error}</p>}
      </section>

      {quality && <section aria-label="Qualidade da simulação" className="rounded-2xl border border-border p-5 text-sm">
        <h2 className="font-semibold">Qualidade da simulação</h2>
        <p className="mt-2">SSIM em blocos: {quality.ssim.toFixed(3)} · Erro tonal: {(quality.tonalRmse*100).toFixed(1)}% · Erro cromático: {(quality.chromaticRmse*100).toFixed(1)}% · Erro de contornos: {(quality.edgeRmse*100).toFixed(1)}%</p>
        <p className="mt-2 text-xs text-muted-foreground">Comparação com os pixels preparados em {quality.size} × {quality.size}. SSIM maior e erros menores são melhores; não medem reconhecimento facial nem a peça física.</p>
      </section>}
      <section className="space-y-5" aria-labelledby="artwork-title">
        <div>
          <h2 id="artwork-title" className="text-2xl font-semibold tracking-tight">Camadas sobrepostas</h2>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            Os pregos começam em 0 e aumentam no sentido horário. No círculo, o prego 0 está no topo.
          </p>
        </div>
        <div className="flex flex-wrap gap-2" aria-label="Escolher camada visível">
          {['all', ...params.layers.map((item) => item.name)].map((name) => (
            <button
              key={name}
              type="button"
              aria-pressed={activeLayer === name}
              onClick={() => setLayer(name)}
              className={`rounded-full border px-4 py-2 text-sm font-medium ${activeLayer === name ? 'border-primary bg-secondary' : 'border-border bg-card text-muted-foreground'}`}
            >
              {name === 'all' ? 'Todas as cores' : name}
            </button>
          ))}
        </div>
        <div className="mx-auto max-w-3xl overflow-hidden rounded-2xl border border-border bg-white">
          <ArtworkCanvas lines={lines} params={params} layer={activeLayer === 'all' ? undefined : activeLayer} hallmark={hallmark} />
        </div>
      </section>

      <section className="space-y-4" aria-labelledby="export-title">
        <div>
          <h2 id="export-title" className="text-2xl font-semibold tracking-tight">Exportar e imprimir</h2>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            O CSV inclui coordenadas normalizadas, mm e px do PNG de 2400 px. No diálogo de impressão, escolha “Guardar como PDF”.
          </p>
        </div>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
          <Button type="button" variant="outline" className="h-auto min-h-11 whitespace-normal rounded-xl" onClick={() => exportText(createCsv(lines, params, hallmark), 'string-art.csv', 'text/csv;charset=utf-8')}>
            <Download aria-hidden="true" /> CSV
          </Button>
          <Button type="button" variant="outline" className="h-auto min-h-11 whitespace-normal rounded-xl" onClick={() => exportText(createJson(lines, params, hallmark), 'string-art.json', 'application/json;charset=utf-8')}>
            <FileJson aria-hidden="true" /> JSON
          </Button>
          <Button type="button" variant="outline" className="h-auto min-h-11 whitespace-normal rounded-xl" onClick={exportPng}>
            <ImageIcon aria-hidden="true" /> PNG 2400 px
          </Button>
          <Button type="button" variant="outline" className="h-auto min-h-11 whitespace-normal rounded-xl" onClick={() => exportText(createGuide(lines, params), 'guia-string-art.txt', 'text/plain;charset=utf-8')}>
            <FileText aria-hidden="true" /> Guia TXT
          </Button>
          <Button type="button" variant="outline" className="h-auto min-h-11 whitespace-normal rounded-xl" onClick={() => window.print()}>
            <Printer aria-hidden="true" /> Imprimir / PDF
          </Button>
        </div>
        {exportError && <p role="alert" className="text-sm text-destructive">{exportError}</p>}
      </section>

      <LineTable lines={lines} params={params} />
      <Assembly lines={lines} params={params} />
      <PrintSheet lines={lines} params={params} hallmark={hallmark} />
    </div>
  );
}
