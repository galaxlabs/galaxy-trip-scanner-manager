import test from 'node:test';
import assert from 'node:assert/strict';
import { findDailyInspection } from '../services/inspection.js';
import { injectPrintCleanupCss } from '../api/print.js';

test('daily reuse only matches the same driver, vehicle and inspection date', () => {
  const rows = [
    { name: 'other-driver', driver: 'Other', vehicle: 'A', inspection_date: '2026-11-01' },
    { name: 'other-vehicle', driver: 'Driver', vehicle: 'B', inspection_date: '2026-11-01' },
    { name: 'yesterday', driver: 'Driver', vehicle: 'A', inspection_date: '2026-10-31' },
    { name: 'today', driver: 'Driver', vehicle: 'A', inspection_date: '2026-11-01' },
  ];
  assert.equal(findDailyInspection(rows, 'Driver', 'A', '2026-11-01')?.name, 'today');
  assert.equal(findDailyInspection(rows, '', 'A', '2026-11-01'), undefined);
  assert.equal(findDailyInspection(rows, 'Driver', 'C', '2026-11-01'), undefined);
});

test('print page adds an explicit printable toolbar outside the document content', () => {
  const html = injectPrintCleanupCss('<html><head></head><body><main>Inspection</main></body></html>');
  assert.ok(html.includes('<body><div id="tms-print-toolbar">'));
  assert.ok(html.includes('onclick="window.print()"'));
  assert.ok(html.includes('#tms-print-toolbar button { display: inline-block !important;'));
  assert.ok(html.includes('@media print'));
  assert.ok(html.includes('#tms-print-toolbar, #tms-print-toolbar button,'));
});
