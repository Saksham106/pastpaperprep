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
