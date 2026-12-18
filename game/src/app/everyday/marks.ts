import type { EverydayTopic } from '@content/everydayTopics';

/** A small two-colour drawing for each document, repeated on its sheet. */
const marks: Record<EverydayTopic, readonly [string, string]> = {
  'everyday.bill': [
    'M12 8h22v26l-4-2-3 2-4-2-4 2-3-2-4 2Z',
    'M8 5h22v29l-4-2-3 2-4-2-4 2-3-2-4 2ZM13 12h8m4 0h1m-13 5h8m4 0h1m-13 5h13m-5 5h5',
  ],
  'everyday.discount': [
    'M7 21 20 8l12 1 1 12-13 13Z',
    'M5 20 20 5h14v14L19 34ZM28 10a1.5 1.5 0 1 1-.01 3A1.5 1.5 0 0 1 28 10M15 24l9-9m-9 1.5a1.4 1.4 0 1 1-.01 2.8A1.4 1.4 0 0 1 15 16.5M24 22a1.4 1.4 0 1 1-.01 2.8A1.4 1.4 0 0 1 24 22',
  ],
  'everyday.proportion': [
    'M6 21h28c0 8-6 13-14 13S6 29 6 21M17 13C8 14 9 7 9 5q9 0 8 8',
    'M4 18h32c0 7-5 12-10 13v3H14v-3C9 30 4 25 4 18ZM19 18C19 11 12 6 8 6c1 6 5 9 11 9m5 3 7-12q3-3 5 0l-8 12M8 24h8',
  ],
  'everyday.rate': [
    'M6 12 20 5l14 7v15l-14 8V20L6 12',
    'M5 12 20 4l15 8v15l-15 9-15-9ZM5 12l15 8 15-8M20 20v16M13 8l15 8v6m-18 0 5 3',
  ],
  'everyday.pay-hours': [
    'M21 6a15 15 0 0 1 14 20L21 20ZM7 26a15 15 0 0 0 17 9L21 20Z',
    'M20 4a16 16 0 1 1-.01 32A16 16 0 0 1 20 4ZM20 11v9l8 4M9 20h.5M20 31v-.5M31 20h-.5',
  ],
  'everyday.payslip': [
    'M6 14h28v16H6ZM12 6h16v8H12Z',
    'M4 14h6m20 0h6v18H4V14Zm0 0 16 11 16-11M10 18V6h20v12M15 11h10m-10 4h7M4 32l12-10m8 0 12 10',
  ],
};

export function mark(topic: EverydayTopic) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 40 40');
  svg.setAttribute('aria-hidden', 'true');
  svg.classList.add('desk-mark');
  for (const d of marks[topic]) {
    const p = document.createElementNS(ns, 'path');
    p.setAttribute('d', d);
    svg.append(p);
  }
  return svg;
}
