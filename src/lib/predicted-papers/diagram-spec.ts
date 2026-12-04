/** Diagrams are drawn from code, never by the model, so measurements and labels are exact. */
export type DiagramSpec =
  | {
      type: 'polygon';
      /** Vertices in drawing units (any scale; the renderer fits them). */
      points: [number, number][];
      vertexLabels?: string[];
      /** Label for side i (from point i to point i+1), or null. */
      sideLabels?: (string | null)[];
      /** Label for the interior angle at vertex i, or null. */
      angleLabels?: (string | null)[];
      /** Vertices that get a right-angle mark. */
      rightAngles?: number[];
      /** Extra straight segments between vertex indices, e.g. a diagonal. */
      segments?: [number, number][];
      /** Circle through or around the shape: centre and radius in drawing units. */
      circle?: { centre: [number, number]; radius: number; centreLabel?: string };
      notToScale?: boolean;
    }
  | {
      type: 'axes';
      x: [number, number];
      y: [number, number];
      grid?: boolean;
      /** Each curve is a polyline through the given points (sample smooth curves densely). */
      curves?: { points: [number, number][]; label?: string }[];
      points?: { at: [number, number]; label: string }[];
      xLabel?: string;
      yLabel?: string;
    }
  | { type: 'venn'; sets: string[]; regions: Record<string, string>; universal?: string }
  | { type: 'bars'; kind: 'bar' | 'histogram'; categories: string[]; values: number[]; widths?: number[]; xLabel: string; yLabel: string };
