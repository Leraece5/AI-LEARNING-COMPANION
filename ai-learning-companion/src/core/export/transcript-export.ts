import {
  Document,
  HeadingLevel,
  Packer,
  Paragraph,
  TextRun,
} from 'docx'
import { jsPDF } from 'jspdf'
import type { BilingualSegment } from '@/core/domain/transcript'

export interface TranscriptExportInput {
  title: string
  createdAt: number
  sourceUrl?: string
  originalLanguage: string
  targetLanguage: string
  includeTranslation: boolean
  segments: BilingualSegment[]
}

function pad(value: number): string {
  return String(value).padStart(2, '0')
}

export function formatTimestamp(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000))
  const hours = Math.floor(totalSeconds / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  const seconds = totalSeconds % 60
  return hours > 0
    ? `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`
    : `${pad(minutes)}:${pad(seconds)}`
}

function exportDate(createdAt: number): string {
  return `Exporté le ${new Date(createdAt).toLocaleString('fr-FR')}`
}

function languageLine(input: TranscriptExportInput): string {
  return input.includeTranslation
    ? `${input.originalLanguage} → ${input.targetLanguage}`
    : `Langue : ${input.originalLanguage}`
}

export function toPlainText(input: TranscriptExportInput): string {
  const lines = [
    input.title,
    exportDate(input.createdAt),
    languageLine(input),
  ]
  if (input.sourceUrl) {
    lines.push(input.sourceUrl)
  }
  lines.push('')

  input.segments.forEach((segment, index) => {
    if (index > 0) {
      lines.push('')
    }
    lines.push(segment.original)
    if (input.includeTranslation && segment.translation) {
      lines.push(segment.translation)
    }
  })

  return lines.join('\n')
}

export function toPdfBlob(input: TranscriptExportInput): Blob {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' })
  const margin = 48
  const pageWidth = doc.internal.pageSize.getWidth()
  const pageHeight = doc.internal.pageSize.getHeight()
  const maxWidth = pageWidth - margin * 2
  let y = margin

  const write = (
    text: string,
    size: number,
    options: {
      style?: 'normal' | 'bold'
      color?: [number, number, number]
      indent?: number
    } = {}
  ): void => {
    const { style = 'normal', color = [23, 26, 46], indent = 0 } = options
    doc.setFont('helvetica', style)
    doc.setFontSize(size)
    doc.setTextColor(color[0], color[1], color[2])
    const lines = doc.splitTextToSize(text, maxWidth - indent) as string[]
    for (const line of lines) {
      if (y > pageHeight - margin) {
        doc.addPage()
        y = margin
      }
      doc.text(line, margin + indent, y)
      y += size * 1.4
    }
  }

  write(input.title, 18, { style: 'bold' })
  write(exportDate(input.createdAt), 10)
  write(languageLine(input), 10)
  if (input.sourceUrl) {
    write(input.sourceUrl, 9)
  }
  y += 8

  input.segments.forEach((segment, index) => {
    if (index > 0) {
      y += 8
    }
    write(segment.original, 11)
    if (input.includeTranslation && segment.translation) {
      write(segment.translation, 10.5, {
        color: [91, 97, 120],
        indent: 14,
      })
    }
  })

  return doc.output('blob')
}

export async function toDocxBlob(
  input: TranscriptExportInput
): Promise<Blob> {
  const children: Paragraph[] = [
    new Paragraph({
      heading: HeadingLevel.HEADING_1,
      children: [new TextRun(input.title)],
    }),
    new Paragraph({
      children: [new TextRun({ text: exportDate(input.createdAt), italics: true })],
    }),
    new Paragraph({
      children: [new TextRun(languageLine(input))],
    }),
  ]

  if (input.sourceUrl) {
    children.push(
      new Paragraph({
        children: [new TextRun({ text: input.sourceUrl, size: 18 })],
      })
    )
  }

  for (const segment of input.segments) {
    children.push(
      new Paragraph({
        spacing: { after: 120 },
        children: [new TextRun(segment.original)],
      })
    )

    if (input.includeTranslation && segment.translation) {
      children.push(
        new Paragraph({
          indent: { left: 240 },
          spacing: { after: 120 },
          children: [
            new TextRun({
              text: segment.translation,
              italics: true,
              color: '5B6178',
            }),
          ],
        })
      )
    }
  }

  const document = new Document({ sections: [{ children }] })
  return Packer.toBlob(document)
}

export function buildExportFileName(
  title: string,
  extension: 'txt' | 'pdf' | 'docx',
  suffix?: string
): string {
  const base = title
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase()
  const suffixPart = suffix ? `-${suffix}` : ''
  return `${base || 'transcription'}${suffixPart}.${extension}`
}
