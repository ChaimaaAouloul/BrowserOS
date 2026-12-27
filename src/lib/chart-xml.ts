import type { ChartData } from './chart';
import { cellId } from './sheet';

const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
/** A chart in the words of PowerPoint. The numbers are also in "Sheet1" of the workbook next to it. */
export function chartXml(c: ChartData, ink: string, face: string | undefined, height: number): string {
  const count = Math.max(0, ...c.series.map((s) => s.values.length));
  const solid = (x: string) => `<a:solidFill><a:srgbClr val="${x.slice(1).toUpperCase()}"/></a:solidFill>`;
  const tone = (n: number) => c.colors[n % c.colors.length];
  // The same size as in our own drawing, in hundredths of a point.
  const size = Math.round(Math.max(9, Math.min(26, height / 20)) * 75);
  const look = (tag: string, k = 1) =>
    `<a:${tag} sz="${Math.round(size * k)}" b="0">${solid(ink)}${face ? `<a:latin typeface="${face}"/>` : ''}</a:${tag}>`;
  const words = (k = 1) =>
    `<c:txPr><a:bodyPr/><a:lstStyle/><a:p><a:pPr>${look('defRPr', k)}</a:pPr><a:endParaRPr lang="en-US"/></a:p></c:txPr>`;
  const ref = (col: number, from: number, to: number) => {
    const at = (r: number) => cellId(col, r).replace(/^([A-Z]+)(\d+)$/, '$$$1$$$2');
    return `<c:f>Sheet1!${at(from)}${to > from ? `:${at(to)}` : ''}</c:f>`;
  };
  const points = (list: (string | number)[]) =>
    `<c:ptCount val="${list.length}"/>${list.map((v, i) => `<c:pt idx="${i}"><c:v>${esc(`${v}`)}</c:v></c:pt>`).join('')}`;
  const round = c.kind === 'pie' || c.kind === 'ring';
  const how = (s: ChartData['series'][number]) =>
    round ? 'pie' : (s.as ?? (c.kind === 'lines' ? 'line' : 'bar'));
  const names = Array.from({ length: count }, (_, i) => c.names[i] ?? '');
  const ser = (n: number) => {
    const s = c.series[n];
    const kind = how(s);
    const paint =
      kind === 'line'
        ? `<a:ln w="28575" cap="rnd">${solid(tone(n))}<a:round/></a:ln>`
        : `${solid(tone(n))}<a:ln><a:noFill/></a:ln>`;
    return `<c:ser><c:idx val="${n}"/><c:order val="${n}"/>${s.name ? `<c:tx><c:strRef>${ref(n + 1, 0, 0)}<c:strCache>${points([s.name])}</c:strCache></c:strRef></c:tx>` : ''}${
      kind === 'pie'
        ? s.values
            .map(
              (_, i) =>
                `<c:dPt><c:idx val="${i}"/><c:bubble3D val="0"/><c:spPr>${solid(tone(i))}<a:ln><a:noFill/></a:ln></c:spPr></c:dPt>`,
            )
            .join('')
        : `<c:spPr>${paint}</c:spPr>${kind === 'bar' ? '<c:invertIfNegative val="0"/>' : kind === 'line' ? '<c:marker><c:symbol val="none"/></c:marker>' : ''}`
    }<c:cat><c:strRef>${ref(0, 1, count)}<c:strCache>${points(names)}</c:strCache></c:strRef></c:cat><c:val><c:numRef>${ref(n + 1, 1, count)}<c:numCache><c:formatCode>General</c:formatCode>${points(s.values)}</c:numCache></c:numRef></c:val>${kind === 'line' ? '<c:smooth val="0"/>' : ''}</c:ser>`;
  };
  const axes = '<c:axId val="111"/><c:axId val="222"/>';
  const VARY = '<c:varyColors val="0"/>';
  const lying = c.kind === 'bars';
  const group = (kind: string) => {
    const own = c.series.map((s, n) => (how(s) === kind ? ser(n) : '')).join('');
    if (!own) return '';
    if (kind === 'line')
      return `<c:lineChart><c:grouping val="standard"/>${VARY}${own}<c:marker val="1"/>${axes}</c:lineChart>`;
    if (kind === 'area') return `<c:areaChart><c:grouping val="standard"/>${VARY}${own}${axes}</c:areaChart>`;
    return `<c:barChart><c:barDir val="${lying ? 'bar' : 'col'}"/><c:grouping val="${c.stacked ? 'stacked' : 'clustered'}"/>${VARY}${own}<c:gapWidth val="43"/>${c.stacked ? '<c:overlap val="100"/>' : ''}${axes}</c:barChart>`;
  };
  const tag = c.kind === 'ring' ? 'doughnutChart' : 'pieChart';
  const grid = `<c:majorGridlines><c:spPr><a:ln w="9525">${solid('#aab3b7')}</a:ln></c:spPr></c:majorGridlines>`;
  const axis = (kind: 'cat' | 'val') =>
    `<c:${kind}Ax><c:axId val="${kind === 'cat' ? 111 : 222}"/><c:scaling><c:orientation val="minMax"/></c:scaling><c:delete val="0"/><c:axPos val="${(kind === 'cat') === lying ? 'l' : 'b'}"/>${kind === 'val' ? grid : ''}<c:numFmt formatCode="General" sourceLinked="0"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="low"/><c:spPr><a:ln><a:noFill/></a:ln></c:spPr>${words(0.9)}<c:crossAx val="${kind === 'cat' ? 222 : 111}"/><c:crosses val="autoZero"/>${kind === 'val' ? '<c:crossBetween val="between"/>' : ''}</c:${kind}Ax>`;
  const plot = round
    ? `<c:${tag}><c:varyColors val="1"/>${c.series.length ? ser(0) : ''}<c:firstSliceAng val="0"/>${c.kind === 'ring' ? '<c:holeSize val="55"/>' : ''}</c:${tag}>`
    : `${group('area')}${group('bar')}${group('line')}${axis('cat')}${axis('val')}`;
  const title = c.title
    ? `<c:title><c:tx><c:rich><a:bodyPr/><a:lstStyle/><a:p><a:pPr>${look('defRPr', 1.2)}</a:pPr><a:r>${look('rPr', 1.2)}<a:t>${esc(c.title)}</a:t></a:r></a:p></c:rich></c:tx><c:overlay val="0"/></c:title>`
    : '';
  const legend = round ? names.some(Boolean) : c.series.length > 1 && c.series.some((s) => s.name);
  return `<c:chartSpace xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><c:roundedCorners val="0"/><c:chart>${title}<c:autoTitleDeleted val="${title ? 0 : 1}"/><c:plotArea><c:layout/>${plot}</c:plotArea>${legend ? '<c:legend><c:legendPos val="b"/><c:overlay val="0"/></c:legend>' : ''}<c:plotVisOnly val="1"/><c:dispBlanksAs val="gap"/></c:chart><c:spPr><a:noFill/><a:ln><a:noFill/></a:ln></c:spPr>${words()}<c:externalData r:id="r1"><c:autoUpdate val="0"/></c:externalData></c:chartSpace>`;
}
