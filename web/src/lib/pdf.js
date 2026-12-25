/**
 * Pull the text out of a PDF in the browser, so the teacher can turn a question paper
 * into rows. It is best-effort by nature: a scanned or two-column file comes out messy,
 * which is why everything lands in the preview table before saving.
 */
export async function pdfToText(file) {
  const pdfjs = await import('pdfjs-dist');
  const worker = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;

  const data = new Uint8Array(await file.arrayBuffer());
  const document = await pdfjs.getDocument({ data }).promise;
  const lines = [];

  for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
    const page = await document.getPage(pageNumber);
    const content = await page.getTextContent();
    let line = '';
    for (const item of content.items) {
      if (!('str' in item)) continue;
      line += item.str;
      if (item.hasEOL) {
        if (line.trim()) lines.push(line.trim());
        line = '';
      } else {
        line += ' ';
      }
    }
    if (line.trim()) lines.push(line.trim());
  }

  return lines.join('\n');
}
