import assert from 'node:assert/strict';
import test from 'node:test';
import JSZip from 'jszip';
import {
  extractPlainTextFromDocxXml,
  extractPlainTextFromHtml,
  extractTextFromDocumentFile,
} from './documentTextExtractor';
import { buildAIPrompt } from './examLogic';

test('extractPlainTextFromDocxXml & extractPlainTextFromHtml extract readable Khmer text', () => {
  const xml = `
    <w:document><w:body>
      <w:p><w:r><w:t>មេរៀនទី ១៖ លីមីតនៃអនុគមន៍</w:t></w:r></w:p>
      <w:p><w:r><w:t>សំណួរ៖ គណនា lim(x-&gt;0) sin(x)/x</w:t></w:r></w:p>
    </w:body></w:document>
  `;
  const extracted = extractPlainTextFromDocxXml(xml);
  assert.match(extracted, /មេរៀនទី ១៖ លីមីតនៃអនុគមន៍/);
  assert.match(extracted, /lim\(x->0\) sin\(x\)\/x/);

  const html = '<h1>វិញ្ញាសា</h1><p>សំណួរ ១ &amp; ចម្លើយ</p>';
  assert.equal(extractPlainTextFromHtml(html), 'វិញ្ញាសា\nសំណួរ ១ & ចម្លើយ');
});

test('extractTextFromDocumentFile extracts docx zip content and falls back for PDF', async () => {
  const zip = new JSZip();
  zip.file(
    'word/document.xml',
    '<w:document><w:body><w:p><w:r><w:t>ខ្លឹមសារឯកសារ Word</w:t></w:r></w:p></w:body></w:document>'
  );
  const docxBytes = await zip.generateAsync({ type: 'arraybuffer' });
  const docxFile = new File([docxBytes], 'lesson.docx', {
    type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  });
  const resDocx = await extractTextFromDocumentFile(docxFile);
  assert.equal(resDocx.extracted, true);
  assert.equal(resDocx.kind, 'docx');
  assert.match(resDocx.text, /ខ្លឹមសារឯកសារ Word/);

  const pdfFile = new File([new Uint8Array([0x25, 0x50, 0x44, 0x46])], 'exam.pdf', {
    type: 'application/pdf',
  });
  const resPdf = await extractTextFromDocumentFile(pdfFile);
  assert.equal(resPdf.extracted, false);
  assert.equal(resPdf.kind, 'binary-attachment');
  assert.equal(resPdf.fileName, 'exam.pdf');
});

test('buildAIPrompt handles document mode, full-document scope, embedded text, and mixed question types', () => {
  const prompt = buildAIPrompt({
    subject: 'ប្រវត្តិវិទ្យា',
    topic: 'ឯករាជ្យជាតិ',
    count: 5,
    qtype: 'both',
    includeDocument: true,
    documentAllQuestions: true,
    documentStrategy: 'extract-all',
    documentName: 'history.docx',
    documentContent: 'ព្រះបាទនរោត្តម សីហនុ ទាមទារឯករាជ្យនៅឆ្នាំ ១៩៥៣។',
  });

  assert.match(prompt, /គ្របដណ្តប់ខ្លឹមសារ\/សំណួរទាំងអស់នៅក្នុងឯកសារទាំងស្រុង/);
  assert.match(prompt, /"type":"mcq"/);
  assert.match(prompt, /"type":"essay"/);
  assert.match(prompt, /history\.docx/);
  assert.match(prompt, /១៩៥៣/);
});
