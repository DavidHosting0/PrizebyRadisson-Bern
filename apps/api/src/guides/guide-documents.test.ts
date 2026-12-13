import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import { GuideDocumentStore, guidePdfDisposition, guideRootCandidates, parseGuideIndex } from './guide-documents';

const root = path.resolve('/guides-root');

describe('parseGuideIndex', () => {
  it('keeps valid entries, sorted by code, without the text', () => {
    const raw = JSON.stringify({
      guides: [
        { code: 'GST-04', title: 'BernTicket', topic: 'gaeste', topicName: 'Gäste & Anreise', color: '#0e7490', keywords: ['Code', ' '], sections: ['In Kürze'], pages: 10, updated: '2026-12-12', pdf: 'pdf/02 Gäste & Anreise/GST-04 BernTicket.pdf', text: 'long text' },
        { code: 'GST-02', title: 'Arrival Check', pdf: 'pdf/02/GST-02.pdf', pages: 7 },
      ],
    });
    const list = parseGuideIndex(raw, root);
    assert.deepEqual(list.map((g) => g.code), ['GST-02', 'GST-04']);
    assert.equal(list[1].topicName, 'Gäste & Anreise');
    assert.deepEqual(list[1].keywords, ['Code']);
    assert.deepEqual(list[1].sections, ['In Kürze']);
    assert.equal('text' in list[1], false);
    assert.equal(list[0].topic, 'grundlagen');
  });

  it('drops entries with a bad code, no title or a PDF outside the pdf folder', () => {
    const raw = JSON.stringify({
      guides: [
        { code: 'gst-2', title: 'x', pdf: 'pdf/a.pdf' },
        { code: 'GST-01', pdf: 'pdf/a.pdf' },
        { code: 'GST-03', title: 'x', pdf: '../secret.pdf' },
        { code: 'GST-05', title: 'x', pdf: 'pdf/../../etc/passwd' },
        { code: 'GST-06', title: 'x', pdf: 'pdf/notes.txt' },
      ],
    });
    assert.deepEqual(parseGuideIndex(raw, root), []);
  });
});

describe('guidePdfDisposition', () => {
  it('gives an ASCII fallback and a UTF-8 name', () => {
    const value = guidePdfDisposition('KUE-03', 'Frühstück-Sonderwünsche');
    assert.match(value, /^inline; filename="KUE-03 Fruhstuck-Sonderwunsche\.pdf"; filename\*=UTF-8''/);
    assert.ok(value.includes(encodeURIComponent('KUE-03 Frühstück-Sonderwünsche.pdf')));
  });
});

describe('guideRootCandidates', () => {
  it('puts the environment folder first and finds the repo root from dist or src', () => {
    const list = guideRootCandidates(path.resolve('/repo/apps/api/dist/guides'), path.resolve('/repo/apps/api'), '/custom');
    assert.equal(list[0], '/custom');
    assert.equal(list[1], path.resolve('/repo/docs/guides'));
    assert.equal(list[3], path.resolve('/repo/docs/guides'));
  });
});

describe('GuideDocumentStore', () => {
  it('lists only guides whose PDF exists and finds them by code', () => {
    const dir = mkdtempSync(path.join(os.tmpdir(), 'guides-'));
    mkdirSync(path.join(dir, 'pdf', 'x'), { recursive: true });
    writeFileSync(path.join(dir, 'pdf', 'x', 'GST-02.pdf'), '%PDF-1.7');
    writeFileSync(
      path.join(dir, 'pdf', 'index.json'),
      JSON.stringify({ guides: [{ code: 'GST-02', title: 'A', pdf: 'pdf/x/GST-02.pdf' }, { code: 'GST-04', title: 'B', pdf: 'pdf/x/GST-04.pdf' }] }),
    );
    const store = new GuideDocumentStore([path.join(dir, 'missing'), dir]);
    assert.deepEqual(store.list().map((g) => g.code), ['GST-02']);
    assert.equal(store.find('GST-02')?.title, 'A');
    assert.equal(store.find('GST-04'), null);
    assert.equal(store.find('../x'), null);
  });

  it('returns an empty list when no index exists', () => {
    assert.deepEqual(new GuideDocumentStore([path.resolve('/nowhere')]).list(), []);
  });
});
