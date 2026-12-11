import JSZip from 'jszip';

export interface ExtractedDocumentResult {
  fileName: string;
  text: string;
  extracted: boolean;
  kind: 'text' | 'docx' | 'binary-attachment';
}

const MAX_EXTRACTED_CHARS = 45000;

function decodeXmlEntities(raw: string): string {
  return raw
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}

export function extractPlainTextFromDocxXml(xmlString: string): string {
  const withBreaks = xmlString
    .replace(/<w:tab\b[^>]*\/>/gi, '\t')
    .replace(/<w:br\b[^>]*\/>/gi, '\n')
    .replace(/<\/w:p>/gi, '\n')
    .replace(/<\/w:tr>/gi, '\n')
    .replace(/<\/w:tc>/gi, ' | ');

  const stripped = withBreaks.replace(/<[^>]+>/g, '');
  const decoded = decodeXmlEntities(stripped);
  return decoded
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function extractPlainTextFromHtml(htmlString: string): string {
  const noScripts = htmlString
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ');
  const withBreaks = noScripts
    .replace(/<(br|\/p|\/div|\/li|\/tr|\/h[1-6])\b[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, ' ');
  return decodeXmlEntities(withBreaks)
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/[ \t]*\n[ \t]*/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function clampExtractedText(text: string): string {
  if (text.length <= MAX_EXTRACTED_CHARS) return text;
  return `${text.slice(0, MAX_EXTRACTED_CHARS)}\n...[ខ្លឹមសារវែងពេក ត្រូវបានកាត់ត្រឹម ${MAX_EXTRACTED_CHARS} តួអក្សរ]`;
}

export async function extractTextFromDocumentFile(
  file: File
): Promise<ExtractedDocumentResult> {
  const fileName = file.name || 'document';
  const lower = fileName.toLowerCase();

  if (lower.endsWith('.docx')) {
    try {
      const buffer = await file.arrayBuffer();
      const zip = await JSZip.loadAsync(buffer);
      const docXmlFile = zip.file('word/document.xml');
      if (docXmlFile) {
        const xml = await docXmlFile.async('string');
        const text = clampExtractedText(extractPlainTextFromDocxXml(xml));
        if (text) {
          return { fileName, text, extracted: true, kind: 'docx' };
        }
      }
    } catch {
      return { fileName, text: '', extracted: false, kind: 'binary-attachment' };
    }
  }

  const isPlainTextExt =
    lower.endsWith('.txt') ||
    lower.endsWith('.md') ||
    lower.endsWith('.csv') ||
    lower.endsWith('.json') ||
    lower.endsWith('.tsv') ||
    file.type.startsWith('text/');

  if (lower.endsWith('.html') || lower.endsWith('.htm')) {
    const raw = await file.text();
    const text = clampExtractedText(extractPlainTextFromHtml(raw));
    return { fileName, text, extracted: Boolean(text), kind: 'text' };
  }

  if (isPlainTextExt) {
    const raw = await file.text();
    const text = clampExtractedText(raw.trim());
    return { fileName, text, extracted: Boolean(text), kind: 'text' };
  }

  // Binary files (PDF, images, .doc) are attached directly inside Gemini / ChatGPT
  return {
    fileName,
    text: '',
    extracted: false,
    kind: 'binary-attachment',
  };
}
