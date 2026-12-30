import { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { Line } from '@/lib/stringart/engine';
import type { ProjectParams } from '@/lib/stringart/types';

const PAGE_SIZE = 25;

type LineTableProps = { lines: Line[]; params: ProjectParams };

export function LineTable({ lines, params }: LineTableProps) {
  const [layer, setLayer] = useState('all');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);

  const filtered = useMemo(() => {
    const term = query.trim();
    return lines.filter((line) => {
      if (layer !== 'all' && line.layer !== layer) return false;
      if (!term) return true;
      return String(line.n).includes(term) || String(line.from).includes(term) || String(line.to).includes(term);
    });
  }, [lines, layer, query]);

  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  useEffect(() => {
    if (page > pages) setPage(pages);
  }, [page, pages]);
  const rows = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const normalized = (value: number) => value.toFixed(4);
  const millimeters = (value: number) => (value * params.diameterMm).toFixed(2);

  return (
    <section className="space-y-5" aria-labelledby="lines-title">
      <div>
        <h2 id="lines-title" className="text-2xl font-semibold tracking-tight">Todas as linhas</h2>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          Pesquise pelo número da linha ou por um prego de origem/destino. As coordenadas normalizadas vão de 0 a 1.
        </p>
      </div>
      <div className="flex flex-col gap-4">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-3.5 h-4 w-4 text-muted-foreground" aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(event) => { setQuery(event.target.value); setPage(1); }}
            placeholder="N.º de linha ou prego"
            aria-label="Pesquisar linhas"
            className="h-11 w-full rounded-full border border-input bg-card pl-10 pr-4 text-sm outline-hidden focus:ring-2 focus:ring-ring"
          />
        </div>
        <div className="flex flex-wrap gap-2" aria-label="Filtrar linhas por cor">
          {['all', ...params.layers.map((item) => item.name)].map((name) => (
            <button
              key={name}
              type="button"
              aria-pressed={layer === name}
              onClick={() => { setLayer(name); setPage(1); }}
              className={`rounded-full border px-3 py-1.5 text-xs font-medium ${layer === name ? 'border-primary bg-secondary' : 'border-border bg-card text-muted-foreground'}`}
            >
              {name === 'all' ? 'Todas as cores' : name}
            </button>
          ))}
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-border bg-card">
        <div className="max-w-full overflow-x-auto">
          <table className="w-full min-w-[1120px] border-collapse text-left text-xs">
            <caption className="sr-only">Linhas geradas, coordenadas normalizadas e em milímetros</caption>
            <thead className="bg-secondary text-muted-foreground">
              <tr>
                <th className="px-3 py-3 font-medium">N.º</th>
                <th className="px-3 py-3 font-medium">Cor + hex</th>
                <th className="px-3 py-3 font-medium">Origem → destino</th>
                <th className="px-3 py-3 font-medium">x1</th>
                <th className="px-3 py-3 font-medium">y1</th>
                <th className="px-3 py-3 font-medium">x2</th>
                <th className="px-3 py-3 font-medium">y2</th>
                <th className="px-3 py-3 font-medium">x1 mm</th>
                <th className="px-3 py-3 font-medium">y1 mm</th>
                <th className="px-3 py-3 font-medium">x2 mm</th>
                <th className="px-3 py-3 font-medium">y2 mm</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((line) => (
                <tr key={line.n} className="border-t border-border tabular-nums">
                  <td className="px-3 py-3 font-medium">{line.n}</td>
                  <td className="px-3 py-3">
                    <span className="flex items-center gap-2">
                      <span className="h-3 w-3 shrink-0 rounded-full border border-black/10" style={{ backgroundColor: line.hex }} />
                      <span>{line.layer} <span className="text-muted-foreground">{line.hex}</span></span>
                    </span>
                  </td>
                  <td className="px-3 py-3 font-medium">{line.from} → {line.to}</td>
                  <td className="px-3 py-3">{normalized(line.x1)}</td>
                  <td className="px-3 py-3">{normalized(line.y1)}</td>
                  <td className="px-3 py-3">{normalized(line.x2)}</td>
                  <td className="px-3 py-3">{normalized(line.y2)}</td>
                  <td className="px-3 py-3">{millimeters(line.x1)}</td>
                  <td className="px-3 py-3">{millimeters(line.y1)}</td>
                  <td className="px-3 py-3">{millimeters(line.x2)}</td>
                  <td className="px-3 py-3">{millimeters(line.y2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {rows.length === 0 && <p className="p-8 text-center text-sm text-muted-foreground">Nenhuma linha corresponde a esta pesquisa.</p>}
        <div className="flex flex-col gap-3 border-t border-border p-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-muted-foreground">{filtered.length} de {lines.length} linhas · Página {page} de {pages}</p>
          <div className="flex gap-2">
            <Button type="button" variant="outline" size="sm" className="rounded-full" disabled={page <= 1} onClick={() => setPage((value) => value - 1)}>
              <ChevronLeft aria-hidden="true" /> Anterior
            </Button>
            <Button type="button" variant="outline" size="sm" className="rounded-full" disabled={page >= pages} onClick={() => setPage((value) => value + 1)}>
              Próxima <ChevronRight aria-hidden="true" />
            </Button>
          </div>
        </div>
      </div>
    </section>
  );
}
