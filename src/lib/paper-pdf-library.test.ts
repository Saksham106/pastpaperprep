// @vitest-environment node
import { readdirSync, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { expect, it } from 'vitest';
import { PDFJS_ASSETS_HASH, PDFJS_LIBRARY_URL, PDFJS_WORKER_URL } from './pdfjs-assets';
it('serves the installed PDF.js legacy build (polyfilled for Safari < 18.2) and matching worker outside the application bundler',()=>{
  for(const [url,source] of [[PDFJS_LIBRARY_URL,'node_modules/pdfjs-dist/legacy/build/pdf.min.mjs'],[PDFJS_WORKER_URL,'node_modules/pdfjs-dist/legacy/build/pdf.worker.min.mjs']]){
    const hash=(file:string)=>createHash('sha256').update(readFileSync(file)).digest('hex');
    expect(hash(`public${url}`)).toBe(hash(source));
  }
  const loader=readFileSync('src/lib/paper-pdf-library.ts','utf8');
  expect(loader).toContain('import(/* webpackIgnore: true */ PDFJS_LIBRARY_URL)');
  for(const user of ['src/components/PastPaperReader.tsx','src/components/ExamStylePdfViewer.tsx','src/lib/helper/client.ts']){
    const code=readFileSync(user,'utf8');
    expect(code).toContain('await loadPaperPdfLibrary()');
    expect(code).toContain('GlobalWorkerOptions.workerSrc = PDFJS_WORKER_URL');
  }
});
it('names the PDF.js folder after the bytes in it, since browsers keep both files for a year',()=>{
  const bytes=createHash('sha256');
  for(const url of [PDFJS_LIBRARY_URL,PDFJS_WORKER_URL]) bytes.update(readFileSync(`public${url}`));
  const actual=bytes.digest('hex').slice(0,16);
  expect(PDFJS_ASSETS_HASH,`PDF.js files changed: rename the folder to public/pdfjs/${actual} and set PDFJS_ASSETS_HASH to match`).toBe(actual);
  expect([PDFJS_LIBRARY_URL,PDFJS_WORKER_URL]).toEqual([`/pdfjs/${actual}/pdf.min.mjs`,`/pdfjs/${actual}/pdf.worker.min.mjs`]);
  expect(readdirSync('public/pdfjs')).toEqual([actual]);
});
