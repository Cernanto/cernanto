// Copyright (c) 2026 Cernanto. All rights reserved.
// SPDX-License-Identifier: BUSL-1.1
import { getDocument, GlobalWorkerOptions, TextLayer } from 'pdfjs-dist';
import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist';
import pdfWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?worker&url';
import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';

import { wordsOf } from '../../api/plane.js';
import { ErrorLine, Quiet } from '../ui.js';

GlobalWorkerOptions.workerSrc = pdfWorker;

function aspectOf(page: PDFPageProxy): number {
  const viewport = page.getViewport({ scale: 1 });
  return viewport.width / viewport.height;
}

/** Keep the page in the notebook's flow. Only allocate bitmaps near the visible area. */
function Page({
  pdf,
  number,
  initialAspect,
  onOpen,
}: {
  pdf: PDFDocumentProxy;
  number: number;
  initialAspect: number;
  /** Where the page stands for its document: a press asks for the whole of it. */
  onOpen?: (() => void) | undefined;
}): ReactNode {
  const box = useRef<HTMLDivElement>(null);
  const pressed = onOpen !== undefined;
  const [wide, setWide] = useState(false);
  const [page, setPage] = useState<PDFPageProxy>();
  const [near, setNear] = useState(false);
  const [error, setError] = useState<string>();
  useEffect(() => {
    const node = box.current;
    if (!node) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        setNear(entry?.isIntersecting === true);
      },
      { rootMargin: '600px 0px' },
    );
    observer.observe(node);
    return () => {
      observer.disconnect();
    };
  }, []);

  useEffect(() => {
    if (!near || page) return;
    let active = true;
    void pdf.getPage(number).then(
      (p) => {
        if (active) setPage(p);
      },
      (err: unknown) => {
        if (active) setError(wordsOf(err));
      },
    );
    return () => {
      active = false;
    };
  }, [pdf, number, near, page]);

  useEffect(() => {
    const node = box.current;
    if (!node || !page || !near) return;
    let release: (() => void) | undefined;
    let lastWidth = 0;
    const resize = new ResizeObserver(([entry]) => {
      const width = entry?.contentRect.width;
      if (!width || lastWidth === width) return;
      lastWidth = width;
      release?.();
      const viewport = page.getViewport({ scale: width / page.getViewport({ scale: 1 }).width });
      // Bound the backing store independently of CSS dimensions and display density.
      const density = Math.min(
        Math.max(1.5, window.devicePixelRatio),
        Math.sqrt(8_000_000 / (width * viewport.height)),
        8192 / Math.max(width, viewport.height),
      );
      const canvas = document.createElement('canvas');
      canvas.width = Math.ceil(width * density);
      canvas.height = Math.ceil(viewport.height * density);
      canvas.className = 'absolute inset-0 size-full';
      canvas.setAttribute('aria-hidden', 'true');
      // A page that stands for its document is pressed and never read: it carries no text to select,
      // which would take the press.
      const text = pressed ? undefined : document.createElement('div');
      if (text) {
        text.className = 'nb-pdf-text';
        text.style.setProperty('--total-scale-factor', String(viewport.scale * page.userUnit));
      }
      node.replaceChildren(...(text ? [canvas, text] : [canvas]));
      const render = page.render({ canvas, viewport, transform: [density, 0, 0, density, 0, 0] });
      const layer = text
        ? new TextLayer({
            container: text,
            viewport,
            textContentSource: page.streamTextContent(),
          })
        : undefined;
      let active = true;
      void render.promise.catch((err: unknown) => {
        if (active) setError(wordsOf(err));
      });
      // A document can render successfully even when it has no usable text layer.
      void layer?.render().catch(() => {
        text?.remove();
      });
      release = () => {
        active = false;
        layer?.cancel();
        render.cancel();
        node.replaceChildren();
        canvas.width = canvas.height = 0;
      };
    });
    resize.observe(node);
    return () => {
      resize.disconnect();
      release?.();
      page.cleanup();
    };
  }, [page, near, pressed]);
  const aspect = page ? aspectOf(page) : initialAspect;
  const label = `Page ${String(number)} of ${String(pdf.numPages)}`;
  return (
    <div className="relative w-full min-w-0">
      <div
        className="relative max-w-full rounded-sm bg-white shadow-sm ring-1 ring-line"
        style={{
          aspectRatio: aspect,
          width: wide
            ? '100%'
            : `min(100%, max(9rem, var(--call-page-height, 100dvh - 13rem)) * ${String(aspect)})`,
        }}
      >
        <button
          type="button"
          aria-label={
            onOpen ? `${label}, show the document` : `${label}, ${wide ? 'fit page' : 'fit width'}`
          }
          className={`absolute inset-0 size-full ${wide ? 'cursor-zoom-out' : 'cursor-zoom-in'}`}
          onClick={() => {
            if (onOpen) onOpen();
            else setWide((value) => !value);
          }}
        />
        <div
          ref={box}
          className="pointer-events-none absolute inset-0 scroll-mt-10 scroll-mb-3 overflow-clip"
          role="group"
          aria-label={label}
        />
        {error && (
          <div className="absolute inset-0 bg-surface p-3">
            <ErrorLine>{error}</ErrorLine>
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * PDF.js only renders the supplied bytes. No document scripts, plugins or external viewer.
 * Given `onOpen`, the document is drawn by its first page alone, and a press on it asks for the rest.
 */
export default function PdfView({
  bytes,
  name,
  onOpen,
}: {
  bytes: Uint8Array;
  name: string;
  onOpen?: () => void;
}): ReactNode {
  const [loaded, setLoaded] = useState<{
    bytes: Uint8Array;
    pdf: PDFDocumentProxy;
    aspect: number;
  }>();
  const [failure, setFailure] = useState<{ bytes: Uint8Array; message: string }>();
  useEffect(() => {
    let active = true;
    // PDF.js transfers ownership of its buffer. The original remains usable by the call.
    const task = getDocument({
      data: new Uint8Array(bytes),
      useWasm: false,
      useSystemFonts: true,
      disableWorkerRendering: true,
    });
    void task.promise
      .then(async (pdf) => {
        const first = await pdf.getPage(1);
        if (active) setLoaded({ bytes, pdf, aspect: aspectOf(first) });
      })
      .catch((error: unknown) => {
        if (active) setFailure({ bytes, message: wordsOf(error) });
      });
    return () => {
      active = false;
      void task.destroy();
    };
  }, [bytes]);
  if (failure?.bytes === bytes) return <ErrorLine>{failure.message}</ErrorLine>;
  if (loaded?.bytes !== bytes) return <Quiet>Reading PDF…</Quiet>;
  return (
    <div role="region" aria-label={name} className="flex w-full min-w-0 flex-col gap-3">
      {Array.from({ length: onOpen ? 1 : loaded.pdf.numPages }, (_, i) => (
        <Page
          key={i}
          pdf={loaded.pdf}
          number={i + 1}
          initialAspect={loaded.aspect}
          onOpen={onOpen}
        />
      ))}
    </div>
  );
}
