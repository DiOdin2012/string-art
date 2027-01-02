import { createFileRoute } from '@tanstack/react-router';
import { useEffect, useRef, useState } from 'react';
import { Download, GitBranch } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { HallmarkDialog } from '@/components/stringart/HallmarkDialog';
import { ImageStep } from '@/components/stringart/ImageStep';
import { SettingsStep } from '@/components/stringart/SettingsStep';
import { ResultStep } from '@/components/stringart/ResultStep';
import { WORK_SIZE } from '@/lib/stringart/model';
import type { Quality } from '@/lib/stringart/quality';
import { PALETTES } from '@/lib/stringart/engine';
import type { Line } from '@/lib/stringart/engine';
import { processImage } from '@/lib/stringart/image';
import { loadDraft, saveDraft } from '@/lib/stringart/storage';
import type {
  GenerationProgress,
  GenerationStatus,
  Hallmark,
  ImageSettings,
  ImageSource,
  ProcessedImage,
  ProjectParams,
  Step,
  WorkerResponse,
} from '@/lib/stringart/types';

export const Route = createFileRoute('/')({
  head: () => ({
    meta: [
      { title: 'String Art — Da imagem às linhas' },
      { name: 'description', content: 'Crie string art no navegador: recorte a imagem, ajuste as cores e exporte o guia de montagem.' },
      { property: 'og:title', content: 'String Art — Da imagem às linhas' },
      { property: 'og:description', content: 'Um estúdio de string art em português, privado e disponível offline.' },
      { property: 'og:type', content: 'website' },
      { name: 'twitter:card', content: 'summary_large_image' },
    ],
  }),
  component: Index,
});

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
};

const DEFAULT_IMAGE: ImageSettings = { zoom: 1, x: 0, y: 0, brightness: 0, contrast: 0, saturation: 0, sides: 0 };
const DEFAULT_PARAMS: ProjectParams = {
  pins: 240,
  totalLines: 6000,
  opacity: 0.2,
  sides: 0,
  layers: PALETTES['pb'] ?? [],
  diameterMm: 300,
  palette: 'pb',
};
const DEFAULT_HALLMARK: Hallmark = {
  enabled: false,
  creator: '',
  date: new Date().toISOString().slice(0, 10),
  title: 'String Art',
};

function Index() {
  const [quality, setQuality] = useState<Quality | null>(null);
  const [step, setStep] = useState<Step>(1);
  const [source, setSource] = useState<ImageSource | null>(null);
  const [imageSettings, setImageSettings] = useState<ImageSettings>(DEFAULT_IMAGE);
  const [params, setParams] = useState<ProjectParams>(DEFAULT_PARAMS);
  const [processed, setProcessed] = useState<ProcessedImage | null>(null);
  const [processing, setProcessing] = useState(false);
  const [lines, setLines] = useState<Line[]>([]);
  const [status, setStatus] = useState<GenerationStatus>('idle');
  const [progress, setProgress] = useState<GenerationProgress>({ done: 0, total: 0, generated: 0 });
  const [error, setError] = useState('');
  const [imageError, setImageError] = useState('');
  const [hallmark, setHallmark] = useState<Hallmark>(DEFAULT_HALLMARK);
  const [hallmarkOpen, setHallmarkOpen] = useState(false);
  const [command, setCommand] = useState('');
  const [hydrated, setHydrated] = useState(false);
  const [draftError, setDraftError] = useState('');
  const [generating, setGenerating] = useState(false);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const workerRef = useRef<Worker | null>(null);

  useEffect(() => {
    let active = true;
    loadDraft().then((draft) => {
      if (!active || !draft) return;
      setStep(draft.step);
      setSource(draft.source);
      setImageSettings({ ...DEFAULT_IMAGE, ...draft.image });
      setParams({ ...draft.params, pins: Math.min(500, draft.params.pins), totalLines: Math.min(85000, draft.params.totalLines ?? ((draft.params.linesPerLayer ?? 1) * draft.params.layers.length)) });
      setLines(draft.lines);
      setHallmark(draft.hallmark);
      if (draft.lines.length > 0) {
        const total = draft.params.totalLines ?? ((draft.params.linesPerLayer ?? 1) * draft.params.layers.length);
        setProgress({ done: draft.lines.length, total, generated: draft.lines.length });
      }
    }).catch(() => {
      if (active) setDraftError('Não foi possível recuperar o rascunho anterior.');
    }).finally(() => {
      if (active) setHydrated(true);
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    const timer = setTimeout(() => {
      void saveDraft({ version: 1, step, source, image: imageSettings, params, lines, hallmark })
        .then(() => setDraftError(''))
        .catch(() => setDraftError('O rascunho não pôde ser guardado neste navegador.'));
    }, 450);
    return () => clearTimeout(timer);
  }, [hydrated, step, source, imageSettings, params, lines, hallmark]);

  useEffect(() => {
    if (!source) {
      setProcessed(null);
      setProcessing(false);
      return;
    }
    let active = true;
    setProcessing(true);
    const timer = setTimeout(() => {
      processImage(source, imageSettings).then((result) => {
        if (!active) return;
        setProcessed(result);
        setProcessing(false);
        setImageError('');
      }).catch((cause) => {
        if (!active) return;
        setProcessing(false);
        setImageError(cause instanceof Error ? cause.message : 'Não foi possível processar a imagem.');
      });
    }, 120);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [source, imageSettings]);

  useEffect(() => {
    const beforeInstall = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as BeforeInstallPromptEvent);
    };
    const installed = () => setInstallPrompt(null);
    window.addEventListener('beforeinstallprompt', beforeInstall);
    window.addEventListener('appinstalled', installed);
    return () => {
      window.removeEventListener('beforeinstallprompt', beforeInstall);
      window.removeEventListener('appinstalled', installed);
    };
  }, []);

  useEffect(() => () => workerRef.current?.terminate(), []);

  const handleSource = (next: ImageSource) => {
    workerRef.current?.terminate();
    workerRef.current = null;
    setSource(next);
    setLines([]);
    setStatus('idle');
    setError('');
  };

  const handleParams = (next: ProjectParams) => {
    workerRef.current?.terminate(); workerRef.current = null;
    setQuality(null);
    setParams(next);
    setLines([]);
    setStatus('idle');
    setError('');
  };

  const handleImageSettings = (next: ImageSettings) => {
    workerRef.current?.terminate(); workerRef.current=null;
    setImageSettings(next);setParams(current=>({...current,sides:next.sides}));setLines([]);setStatus('idle');setError('');
  };

  const startGeneration = async () => {
    if (!source) return;
    setGenerating(true);
    setError('');
    try {
      const image = await processImage(source, imageSettings);
      setProcessed(image);
      workerRef.current?.terminate();
      const worker = new Worker(new URL('../lib/stringart/worker.ts', import.meta.url), { type: 'module' });
      workerRef.current = worker;
      const {region: _oldRegion,...baseParams}=params;
      const generationParams = {...baseParams,sides:imageSettings.sides,opticalVersion:2,rasterSize:Math.min(WORK_SIZE,image.size),priority:imageSettings.priority ?? 1,...(imageSettings.region ? {region:imageSettings.region} : {})};
      setQuality(null);
      setParams(generationParams);
      const total = generationParams.totalLines;
      setLines([]);
      setProgress({ done: 0, total, generated: 0 });
      setStatus('running');
      setStep(3);

      worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
        const message = event.data;
        if(message.type === 'quality'){setQuality(message.quality);return;}
        if (message.type === 'lines') {
          setLines((current) => [...current, ...message.lines]);
          return;
        }
        if (message.type === 'error') {
          setError(message.message);
          setStatus('error');
          worker.terminate();
          workerRef.current = null;
          return;
        }
        setProgress({ done: message.done, total: message.total, generated: message.generated });
        if (message.complete) {
          setStatus('done');
          worker.terminate();
          workerRef.current = null;
        }
      };
      worker.onerror = (event) => {
        event.preventDefault();
        setError(event.message || 'O worker não conseguiu processar a imagem.');
        setStatus('error');
        worker.terminate();
        workerRef.current = null;
      };
      const data = new Uint8ClampedArray(image.data);
      worker.postMessage({ type: 'start', data, size: image.size, params: generationParams }, [data.buffer as ArrayBuffer]);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível iniciar a geração.');
      setStatus('error');
    } finally {
      setGenerating(false);
    }
  };

  const pauseGeneration = () => {
    workerRef.current?.postMessage({ type: 'pause' });
    setStatus('paused');
  };
  const resumeGeneration = () => {
    workerRef.current?.postMessage({ type: 'resume' });
    setStatus('running');
  };
  const cancelGeneration = () => {
    workerRef.current?.terminate();
    workerRef.current = null;
    setStatus('cancelled');
  };

  const changeCommand = (value: string) => {
    setCommand(value);
    if (value.trim() === '/hallmark') {
      setCommand('');
      setHallmarkOpen(true);
    }
  };

  const install = async () => {
    if (!installPrompt) return;
    try {
      await installPrompt.prompt();
      await installPrompt.userChoice;
      setInstallPrompt(null);
    } catch {
      setInstallPrompt(null);
    }
  };

  return (
    <div className="app-shell min-h-screen">
      <header className="border-b border-border/70">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-4 px-4 py-5 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-secondary text-primary">
              <GitBranch className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="font-semibold tracking-tight">String Art</p>
              <p className="text-xs text-muted-foreground">Estúdio local de linhas</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {installPrompt && (
              <Button type="button" variant="outline" size="sm" className="rounded-full" onClick={() => void install()}>
                <Download aria-hidden="true" /> Instalar
              </Button>
            )}
            <input
              value={command}
              onChange={(event) => changeCommand(event.target.value)}
              aria-label="Campo de comando"
              placeholder="/hallmark"
              className="h-9 w-32 rounded-full border border-transparent bg-transparent px-3 text-xs text-muted-foreground outline-hidden placeholder:text-muted-foreground/60 focus:border-input focus:bg-card focus:ring-2 focus:ring-ring"
            />
          </div>
        </div>
      </header>

      <div className="border-b border-border/70 bg-card/50">
        <ol className="mx-auto grid w-full max-w-6xl grid-cols-3 px-4 sm:px-6 lg:px-8" aria-label="Passos do projeto">
          {([1, 2, 3] as Step[]).map((number) => {
            const labels = ['Imagem', 'Ajustes', 'Resultado'];
            const available = number === 1 || (number === 2 && Boolean(source)) || (number === 3 && (lines.length > 0 || status !== 'idle'));
            return (
              <li key={number} className="min-w-0">
                <button
                  type="button"
                  disabled={!available}
                  onClick={() => setStep(number)}
                  aria-current={step === number ? 'step' : undefined}
                  className={`flex w-full items-center justify-center gap-2 border-b-2 px-1 py-4 text-xs font-medium sm:text-sm ${step === number ? 'border-primary text-foreground' : 'border-transparent text-muted-foreground'}`}
                >
                  <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] ${step === number ? 'bg-primary text-primary-foreground' : 'bg-secondary'}`}>{number}</span>
                  <span className="truncate">{labels[number - 1]}</span>
                </button>
              </li>
            );
          })}
        </ol>
      </div>

      <main className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
        {imageError && <p role="alert" className="mb-6 rounded-xl bg-destructive/10 p-3 text-sm text-destructive">{imageError}</p>}
        {step === 1 && (
          <ImageStep
            source={source}
            onSource={handleSource}
            settings={imageSettings}
            onSettings={handleImageSettings}
            processed={processed}
            processing={processing}
            onNext={() => setStep(2)}
          />
        )}
        {step === 2 && (
          <SettingsStep
            params={params}
            complexity={processed?.complexity ?? 0.5}
            portrait={imageSettings.mode === 'portrait'}
            onParams={handleParams}
            onBack={() => setStep(1)}
            onGenerate={() => void startGeneration()}
            generating={generating}
          />
        )}
        {step === 3 && (
          <ResultStep
            quality={quality}
            lines={lines}
            params={params}
            hallmark={hallmark}
            status={status}
            progress={progress}
            error={error}
            onPause={pauseGeneration}
            onResume={resumeGeneration}
            onCancel={cancelGeneration}
            onBack={() => setStep(2)}
          />
        )}
      </main>

      <footer className="mx-auto flex w-full max-w-6xl flex-col gap-2 px-4 pb-8 text-xs text-muted-foreground sm:px-6 lg:px-8">
        <p>100% no navegador · Sem contas · Sem uploads · O rascunho fica neste dispositivo.</p>
        {draftError && <p role="alert" className="text-destructive">{draftError}</p>}
      </footer>

      <HallmarkDialog
        open={hallmarkOpen}
        onOpenChange={setHallmarkOpen}
        hallmark={hallmark}
        onChange={setHallmark}
        pins={params.pins}
        lineCount={lines.length}
      />
    </div>
  );
}
