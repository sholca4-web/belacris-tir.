import {
  Document,
  Packer,
  Paragraph,
  TextRun,
  Table,
  TableRow,
  TableCell,
  WidthType,
  BorderStyle,
  AlignmentType,
  VerticalAlign,
  TextDirection,
  PageOrientation,
  ImageRun,
} from 'docx'

// Export DOCX from the Firestore payload. This file never writes to Firebase.
const border = { style: BorderStyle.SINGLE, size: 4, color: '555555' }
const borders = { top: border, bottom: border, left: border, right: border }
import { normalize, tables, dateLabel, routeRows, routeHeading } from './model'
const para = (text = '', opts = {}) =>
  new Paragraph({
    keepNext: opts.keepNext,
    spacing: { before: 0, after: 0 },
    alignment: opts.center ? AlignmentType.CENTER : AlignmentType.LEFT,
    children: [
      new TextRun({ text: String(text ?? ''), bold: !!opts.bold, size: opts.size || 13, font: 'Arial' }),
    ],
  })
function cell(value, opts = {}) {
  let children = [para(value, opts)]
  if (opts.signature && typeof value === 'string' && value.startsWith('data:image/png;base64,')) {
    try {
      const base64 = value.split(',')[1]
      const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))
      children = [
        new Paragraph({
          alignment: AlignmentType.CENTER,
          children: [new ImageRun({ data: bytes, transformation: { width: 43, height: 15 }, type: 'png' })],
        }),
      ]
    } catch {
      children = [para('[semnătură]', { center: true })]
    }
  }
  return new TableCell({
    borders,
    ...(opts.vertical ? { textDirection: TextDirection.BOTTOM_TO_TOP_LEFT_TO_RIGHT } : {}),
    children,
    ...(opts.width ? { width: { size: opts.width, type: WidthType.DXA } } : {}),
    verticalAlign: VerticalAlign.CENTER,
    margins: { top: 10, bottom: 10, left: 35, right: 35 },
    ...(opts.span ? { columnSpan: opts.span } : {}),
    ...(opts.rowSpan ? { rowSpan: opts.rowSpan } : {}),
  })
}
function sheetTable(data, { columns, widths, headers, length }) {
  const travel = columns[0].section === 'parcurs'
  const scale = 15600 / widths.reduce((a, b) => a + b)
  const columnWidths = widths.map((w) => Math.round(w * scale))
  const rows = headers.map(
    (line) =>
      new TableRow({
        tableHeader: true,
        cantSplit: true,
        children: line.map(([title, span, rowSpan]) =>
          cell(travel ? routeHeading(title) : title, {
            vertical: travel && title === 'SEMNĂTURĂ',
            span,
            rowSpan,
            bold: true,
            center: true,
            size: 11,
          }),
        ),
      }),
  )
  for (let i = 0; i < length; i++) {
    if (travel) {
      const row = data.parcurs[i]
      for (const [level, line] of routeRows(columns, row).entries()) {
        rows.push(
          new TableRow({
            cantSplit: true,
            height: { value: 210, rule: 'atLeast' },
            children: line.map(({ key, span, rowSpan, subtotal }) =>
              cell(span ? subtotal : key === 'data' ? dateLabel(row) : (row[key] ?? ''), {
                span,
                rowSpan,
                signature: key === 'semnatura',
                center: true,
                size: 12,
                bold: !!span,
                keepNext: level === 0,
              }),
            ),
          }),
        )
      }
      continue
    }
    rows.push(
      new TableRow({
        cantSplit: true,
        height: { value: 192, rule: 'atLeast' },
        children: columns.map(({ section, key }, j) =>
          cell(
            key === 'data'
              ? dateLabel(data[section][i])
              : section === 'parbrizol' && key === 'int' && data[section][i]?.data
                ? [data[section][i].data, data[section][i].int].filter(Boolean).join(' · ')
                : (data[section][i]?.[key] ?? ''),
            {
              width: columnWidths[j],
              signature: key === 'semnatura',
              center: true,
              size: 12,
            },
          ),
        ),
      }),
    )
  }
  return new Table({ columnWidths, layout: 'fixed', width: { size: 15600, type: WidthType.DXA }, rows })
}
function saveBlob(blob, filename) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
export async function exportFoaieWord(sheet, asBlob = false) {
  if (!sheet?.continut) throw new Error('Foaia nu conține date')
  const data = normalize(sheet.continut)
  const doc = new Document({
    sections: [
      {
        properties: {
          page: {
            size: { width: 11906, height: 16838, orientation: PageOrientation.LANDSCAPE },
            margin: { top: 450, bottom: 450, left: 350, right: 350 },
          },
        },
        children: [
          para('FOAIE DE PARCURS', { bold: true, center: true, size: 19 }),
          para(' '),
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            rows: [
              new TableRow({
                children: [
                  cell('SC BELACRIS SRL', { bold: true }),
                  cell('NUMĂR ÎNMATRICULARE: ' + (data.numar || '')),
                  cell('DATA EMITERII: ' + (data.data || '') + '\nCONDUCĂTOR AUTO: ' + (data.sofer || '')),
                ],
              }),
            ],
          }),
          para(' '),
          ...tables(data).flatMap((g) => [
            new Paragraph({
              pageBreakBefore: g.keys[0] === 'parcurs',
              spacing: { before: 0, after: 0, line: 45, lineRule: 'exact' },
            }),
            sheetTable(data, g),
          ]),
        ],
      },
    ],
  })
  const blob = await Packer.toBlob(doc)
  if (asBlob) return blob
  const clean = String(sheet.ownerName || 'sofer')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
  saveBlob(blob, `BELACRIS_Foaie_Parcurs_${clean}_${sheet.luna || 'luna'}.docx`)
}
