import { describe, expect, test } from 'vitest';
import { renderDiagram } from './diagram';

const wellFormed = (svg: string) => {
  expect(svg.startsWith('<svg')).toBe(true);
  expect(svg.trim().endsWith('</svg>')).toBe(true);
  expect(svg).toContain('viewBox=');
};

describe('renderDiagram', () => {
  test('polygon with labels, right angle, circle and NOT TO SCALE', () => {
    const svg = renderDiagram({
      type: 'polygon', points: [[0, 0], [6, 0], [6, 6], [0, 6]], vertexLabels: ['A', 'B', 'C', 'D'], sideLabels: ['6 cm', null, null, null],
      angleLabels: [null, null, '62°', null], rightAngles: [0], segments: [[0, 2]], circle: { centre: [3, 3], radius: 4.24, centreLabel: 'O' }, notToScale: true,
    });
    wellFormed(svg);
    for (const text of ['>A<', '>B<', '>C<', '>D<', '>O<', '>6 cm<', '>62°<', 'NOT TO SCALE', '<circle']) expect(svg).toContain(text);
  });

  test('an angle split by a segment gets an arc across the whole angle; others do not', () => {
    const split = renderDiagram({ type: 'polygon', points: [[0, 0], [10, 0], [5, 4], [1, 4]], angleLabels: [null, null, 'x°', null], segments: [[2, 0]] });
    expect(split).toContain('class="arc"');
    const arc = /class="arc" points="([^"]+)"/.exec(split)![1].split(' ').map(p => p.split(',').map(Number));
    expect(arc.length).toBeGreaterThan(8);
    expect(renderDiagram({ type: 'polygon', points: [[0, 0], [10, 0], [5, 4]], angleLabels: [null, null, 'x°'] })).not.toContain('class="arc"');
  });

  test('NOT TO SCALE only when asked', () => {
    expect(renderDiagram({ type: 'polygon', points: [[0, 0], [3, 0], [0, 4]] })).not.toContain('NOT TO SCALE');
  });

  test('axes with grid, closed shape and labelled point', () => {
    const svg = renderDiagram({ type: 'axes', x: [-4, 6], y: [-3, 5], grid: true, curves: [{ points: [[1, 1], [3, 1], [3, 2], [1, 1]], label: 'A' }], points: [{ at: [0, 4], label: 'P' }], xLabel: 'x', yLabel: 'y' });
    wellFormed(svg);
    for (const text of ['>A<', '>P<', '>x<', '>y<', '<polyline', '>6<', '>-3<']) expect(svg).toContain(text);
  });

  test('graph paper: minor grid lines between the unit lines, so 1 d.p. values can be plotted and read', () => {
    const svg = renderDiagram({ type: 'axes', x: [0, 2], y: [0, 1], grid: true, minorGrid: 10 });
    // x: 0..2 in 0.1 steps = 21 lines, 3 of them on whole units; y: 0..1 = 11 lines, 2 on whole units.
    expect(svg.match(/class="minor"/g)).toHaveLength(18 + 9);
    expect(svg.match(/class="major"/g)).toHaveLength(3 + 2);
    expect(renderDiagram({ type: 'axes', x: [0, 2], y: [0, 1], grid: true })).not.toContain('class="minor"');
  });

  test('tick labels never touch the origin 0 or the other axis (−2 beside 0 read as −20)', () => {
    // Narrow box: x −8..6 with y −15..10 draws one unit of x in ~9 px, so −2 sits ~18 px from the origin.
    const svg = renderDiagram({ type: 'axes', x: [-8, 6], y: [-15, 10], grid: true });
    const labels = [...svg.matchAll(/<text x="([\d.]+)" y="([\d.]+)"[^>]*>([^<]+)<\/text>/g)].map(m => ({ x: +m[1], y: +m[2], t: m[3] }));
    const zero = labels.find(l => l.t === '0')!;
    for (const l of labels.filter(l => l.t !== '0')) expect(Math.hypot(l.x - zero.x, l.y - zero.y), l.t).toBeGreaterThan(16);
    // y labels end left of the y-axis instead of straddling it.
    expect(svg).toMatch(/text-anchor="end"[^>]*>10</);
  });

  test('a transformation grid labels every unit, including −1 beside the origin', () => {
    const svg = renderDiagram({ type: 'axes', x: [-6, 8], y: [-4, 8], grid: true });
    const labels = [...svg.matchAll(/>(-?\d+)<\/text>/g)].map(m => m[1]);
    for (const t of ['-6', '-1', '0', '1', '8', '-4']) expect(labels, t).toContain(t);
    expect(labels.filter(t => t === '-1')).toHaveLength(2);
  });

  test('hidden edges and asymptotes are dashed; regions can be shaded under the curves', () => {
    const solid = renderDiagram({ type: 'polygon', points: [[0, 0], [4, 0], [4, 3], [0, 3]], hiddenSegments: [[0, 2]] });
    expect(solid.match(/stroke-dasharray/g)).toHaveLength(1);
    const graph = renderDiagram({ type: 'axes', x: [0, 4], y: [0, 4], curves: [{ points: [[0, 0], [2, 4]] }, { points: [[3, 0], [3, 4]], dashed: true }], shaded: [[[0, 0], [2, 4], [2, 0]]] });
    expect(graph.match(/stroke-dasharray/g)).toHaveLength(1);
    expect(graph).toContain('class="shaded"');
    expect(graph.indexOf('class="shaded"')).toBeLessThan(graph.indexOf('<polyline'));
  });

  test('venn with region labels', () => {
    const svg = renderDiagram({ type: 'venn', sets: ['A', 'B'], regions: { A: '5', AB: '3', B: '7', outside: '2' }, universal: 'ℰ' });
    wellFormed(svg);
    for (const text of ['>A<', '>B<', '>5<', '>3<', '>7<', '>2<', '>ℰ<']) expect(svg).toContain(text);
  });

  test('bar chart and histogram', () => {
    wellFormed(renderDiagram({ type: 'bars', kind: 'bar', categories: ['Red', 'Blue'], values: [4, 7], xLabel: 'Colour', yLabel: 'Frequency' }));
    const hist = renderDiagram({ type: 'bars', kind: 'histogram', categories: ['0', '10', '30'], widths: [10, 20, 10], values: [1.2, 0.8, 2], xLabel: 'Time (minutes)', yLabel: 'Frequency density' });
    wellFormed(hist);
    for (const text of ['>Time (minutes)<', '>Frequency density<', '>40<']) expect(hist).toContain(text);
  });

  test('labels are XML-escaped', () => {
    expect(renderDiagram({ type: 'polygon', points: [[0, 0], [3, 0], [0, 4]], sideLabels: ['x < 5 & y', null, null] })).toContain('x &lt; 5 &amp; y');
  });
});
