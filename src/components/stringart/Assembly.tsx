import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Pause, Play, Volume2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { Line } from '@/lib/stringart/engine';
import type { ProjectParams } from '@/lib/stringart/types';
import { ArtworkCanvas } from './ArtworkCanvas';

type AssemblyProps = { lines: Line[]; params: ProjectParams };

export function Assembly({ lines, params }: AssemblyProps) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [voice, setVoice] = useState(false);
  const [voiceSupported, setVoiceSupported] = useState(true);
  const current = lines[currentIndex];

  useEffect(() => {
    setVoiceSupported('speechSynthesis' in window && 'SpeechSynthesisUtterance' in window);
  }, []);

  useEffect(() => {
    if (currentIndex >= lines.length) setCurrentIndex(Math.max(0, lines.length - 1));
  }, [currentIndex, lines.length]);

  useEffect(() => {
    if (!playing || !lines.length) return;
    if (currentIndex >= lines.length - 1) {
      setPlaying(false);
      return;
    }
    const timer = setTimeout(() => setCurrentIndex((index) => Math.min(index + 1, lines.length - 1)), 1200);
    return () => clearTimeout(timer);
  }, [playing, currentIndex, lines.length]);

  useEffect(() => {
    if (!voice || !voiceSupported || !current) return;
    window.speechSynthesis.cancel();
    const instruction = new SpeechSynthesisUtterance(
      `Linha ${current.n}. ${current.layer}. Do prego ${current.from} para o prego ${current.to}.`,
    );
    instruction.lang = 'pt-PT';
    instruction.rate = 0.95;
    window.speechSynthesis.speak(instruction);
    return () => window.speechSynthesis.cancel();
  }, [voice, voiceSupported, current]);

  return (
    <section className="space-y-5" aria-labelledby="assembly-title">
      <div>
        <h2 id="assembly-title" className="text-2xl font-semibold tracking-tight">Montagem guiada</h2>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          A linha atual aparece a vermelho. Avance ao seu ritmo ou reproduza a sequência.
        </p>
      </div>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(260px,0.7fr)]">
        <div className="overflow-hidden rounded-2xl border border-border bg-white">
          <ArtworkCanvas lines={lines} params={params} currentN={current?.n} label="Montagem com a linha atual destacada" />
        </div>
        <div className="flex flex-col justify-center gap-5 rounded-2xl bg-card p-5 sm:p-6">
          <div aria-live="polite" className="min-h-28">
            {current ? (
              <>
                <p className="text-sm text-muted-foreground">Linha {currentIndex + 1} de {lines.length}</p>
                <p className="mt-2 text-xl font-semibold">{current.from} → {current.to}</p>
                <p className="mt-2 flex items-center gap-2 text-sm">
                  <span className="h-3 w-3 rounded-full border border-black/10" style={{ backgroundColor: current.hex }} />
                  {current.layer} · linha n.º {current.n}
                </p>
              </>
            ) : <p className="text-sm text-muted-foreground">Ainda não há linhas para montar.</p>}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Button type="button" variant="outline" className="rounded-full" disabled={!current || currentIndex === 0} onClick={() => { setPlaying(false); setCurrentIndex((index) => Math.max(0, index - 1)); }}>
              <ChevronLeft aria-hidden="true" /> Anterior
            </Button>
            <Button type="button" variant="outline" className="rounded-full" disabled={!current || currentIndex >= lines.length - 1} onClick={() => { setPlaying(false); setCurrentIndex((index) => Math.min(lines.length - 1, index + 1)); }}>
              Próxima <ChevronRight aria-hidden="true" />
            </Button>
          </div>
          <Button
            type="button"
            className="rounded-full"
            disabled={!current}
            onClick={() => {
              if (!playing && currentIndex >= lines.length - 1) setCurrentIndex(0);
              setPlaying((value) => !value);
            }}
          >
            {playing ? <Pause aria-hidden="true" /> : <Play aria-hidden="true" />}
            {playing ? 'Pausar' : 'Reproduzir'}
          </Button>
          <label className={`flex items-start gap-3 rounded-xl bg-secondary p-4 text-sm ${voiceSupported ? 'cursor-pointer' : 'opacity-60'}`}>
            <Volume2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="min-w-0 flex-1">
              Ler instruções em voz alta
              <span className="mt-1 block text-xs text-muted-foreground">
                {voiceSupported ? 'Voz do navegador em português de Portugal (pt-PT).' : 'Voz não disponível neste navegador.'}
              </span>
            </span>
            <input type="checkbox" className="mt-0.5 h-4 w-4 accent-primary" checked={voice} disabled={!voiceSupported} onChange={(event) => setVoice(event.target.checked)} />
          </label>
        </div>
      </div>
    </section>
  );
}
