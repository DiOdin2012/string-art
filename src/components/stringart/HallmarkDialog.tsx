import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { hallmarkLines } from '@/lib/stringart/render';
import type { Hallmark } from '@/lib/stringart/types';

type HallmarkDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  hallmark: Hallmark;
  onChange: (hallmark: Hallmark) => void;
  pins: number;
  lineCount: number;
};

export function HallmarkDialog({ open, onOpenChange, hallmark, onChange, pins, lineCount }: HallmarkDialogProps) {
  const update = (patch: Partial<Hallmark>) => onChange({ ...hallmark, ...patch });
  const preview = hallmarkLines(hallmark, pins, lineCount);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto rounded-2xl border-border bg-card sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Selo de autoria</DialogTitle>
          <DialogDescription>
            Quando ligado, o selo entra no PNG, na impressão/PDF, no JSON e no início do CSV.
          </DialogDescription>
        </DialogHeader>
        <label className="flex cursor-pointer items-center justify-between gap-4 rounded-xl bg-secondary p-4">
          <span className="text-sm font-medium">Mostrar selo nas exportações</span>
          <input
            type="checkbox"
            checked={hallmark.enabled}
            onChange={(event) => update({ enabled: event.target.checked })}
            className="h-5 w-5 accent-primary"
          />
        </label>
        <div className="space-y-4">
          <div className="space-y-2">
            <label htmlFor="hallmark-title" className="text-sm font-medium">Título</label>
            <input
              id="hallmark-title"
              value={hallmark.title}
              onChange={(event) => update({ title: event.target.value })}
              className="h-11 w-full rounded-lg border border-input bg-background px-3 text-sm outline-hidden focus:ring-2 focus:ring-ring"
              placeholder="String Art"
            />
          </div>
          <div className="space-y-2">
            <label htmlFor="hallmark-creator" className="text-sm font-medium">Criador</label>
            <input
              id="hallmark-creator"
              value={hallmark.creator}
              onChange={(event) => update({ creator: event.target.value })}
              className="h-11 w-full rounded-lg border border-input bg-background px-3 text-sm outline-hidden focus:ring-2 focus:ring-ring"
              placeholder="O seu nome"
            />
          </div>
          <div className="space-y-2">
            <label htmlFor="hallmark-date" className="text-sm font-medium">Data</label>
            <input
              id="hallmark-date"
              type="date"
              value={hallmark.date}
              onChange={(event) => update({ date: event.target.value })}
              className="h-11 w-full rounded-lg border border-input bg-background px-3 text-sm outline-hidden focus:ring-2 focus:ring-ring"
            />
          </div>
        </div>
        {hallmark.enabled && (
          <div className="rounded-xl border border-border bg-background p-4 text-center">
            <p className="font-medium">{preview[0]}</p>
            <p className="mt-1 text-xs text-muted-foreground">{preview[1]}</p>
          </div>
        )}
        <Button type="button" className="w-full rounded-full" onClick={() => onOpenChange(false)}>Concluído</Button>
      </DialogContent>
    </Dialog>
  );
}
