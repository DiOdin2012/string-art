import type { Line } from '@/lib/stringart/engine';
import { layerSequence } from '@/lib/stringart/export';
import { hallmarkLines } from '@/lib/stringart/render';
import type { Hallmark, ProjectParams } from '@/lib/stringart/types';
import { ArtworkCanvas } from './ArtworkCanvas';

type PrintSheetProps = { lines: Line[]; params: ProjectParams; hallmark: Hallmark };

export function PrintSheet({ lines, params, hallmark }: PrintSheetProps) {
  const seal = hallmarkLines(hallmark, params.pins, lines.length);
  return (
    <section className="print-sheet">
      <div className="print-heading">
        <p>STRING ART</p>
        <h1>{hallmark.enabled && hallmark.title.trim() ? hallmark.title : 'Folha de montagem'}</h1>
        <p>{params.diameterMm} mm · {params.pins} pregos · {lines.length} linhas</p>
      </div>
      <ArtworkCanvas lines={lines} params={params} size={1200} className="print-artwork" />
      <p className="print-note">Os pregos começam em 0 e aumentam no sentido horário. No círculo, o prego 0 está no topo.</p>
      {hallmark.enabled && (
        <div className="print-hallmark">
          <strong>{seal[0]}</strong>
          <span>{seal[1]}</span>
        </div>
      )}
      <div className="print-guide">
        <h2>Sequência de pregos por cor</h2>
        {params.layers.map((layer) => (
          <div key={layer.name} className="print-layer">
            <h3>{layer.name} ({layer.hex})</h3>
            <p>{layerSequence(lines, layer.name)}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
