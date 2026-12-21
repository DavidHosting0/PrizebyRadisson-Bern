import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import { guideLanguageFor } from '@housekeeping/shared';
import {
  GuideDocumentStore,
  guidePdfDisposition,
  guideRootCandidates,
  mergeGuideTranslations,
  parseGuideIndex,
  parseGuideTopicNames,
} from './guide-documents';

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
    assert.equal(list[0].lang, 'de');
  });

  it('marks entries with the language of their index', () => {
    const raw = JSON.stringify({ guides: [{ code: 'ZIM-03', title: 'Cleaning rooms', pdf: 'pdf/en/03/ZIM-03.pdf' }] });
    assert.equal(parseGuideIndex(raw, root, 'en')[0].lang, 'en');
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
    assert.deepEqual(new GuideDocumentStore([path.resolve('/nowhere')]).list('en'), []);
  });

  function storeWithEnglish(withEnglishIndex = true) {
    const dir = mkdtempSync(path.join(os.tmpdir(), 'guides-'));
    mkdirSync(path.join(dir, 'pdf', 'de'), { recursive: true });
    mkdirSync(path.join(dir, 'pdf', 'en', 'rooms'), { recursive: true });
    for (const f of ['de/ZIM-03.pdf', 'de/ZIM-09.pdf', 'de/GST-02.pdf', 'en/rooms/ZIM-03.pdf', 'en/rooms/ZIM-77.pdf']) {
      writeFileSync(path.join(dir, 'pdf', f), '%PDF-1.7');
    }
    writeFileSync(
      path.join(dir, 'pdf', 'index.json'),
      JSON.stringify({
        lang: 'de',
        guides: [
          { code: 'GST-02', title: 'Arrival Check', topic: 'gaeste', topicName: 'Gäste & Anreise', pdf: 'pdf/de/GST-02.pdf' },
          { code: 'ZIM-03', title: 'Zimmer reinigen', topic: 'zimmer', topicName: 'Zimmer & Reinigung', pdf: 'pdf/de/ZIM-03.pdf' },
          { code: 'ZIM-09', title: 'Zimmerverwaltung', topic: 'zimmer', topicName: 'Zimmer & Reinigung', pdf: 'pdf/de/ZIM-09.pdf' },
        ],
      }),
    );
    if (withEnglishIndex) {
      writeFileSync(
        path.join(dir, 'pdf', 'en', 'index.json'),
        JSON.stringify({
          lang: 'en',
          topics: { gaeste: 'Guests & Arrivals', zimmer: 'Rooms & Cleaning' },
          guides: [
            { code: 'ZIM-03', title: 'Cleaning rooms', topic: 'zimmer', topicName: 'Rooms & Cleaning', pdf: 'pdf/en/rooms/ZIM-03.pdf' },
            // No German guide with this code: not listed.
            { code: 'ZIM-77', title: 'Only English', topic: 'zimmer', topicName: 'Rooms & Cleaning', pdf: 'pdf/en/rooms/ZIM-77.pdf' },
            // PDF missing: the German version stays.
            { code: 'GST-02', title: 'Arrival check', topic: 'gaeste', topicName: 'Guests & Arrivals', pdf: 'pdf/en/missing.pdf' },
          ],
        }),
      );
    }
    return { dir, store: new GuideDocumentStore([dir]) };
  }

  it('gives English readers the English version and German for the rest, with English topic names', () => {
    const { store } = storeWithEnglish();
    const en = store.list('en');
    assert.deepEqual(
      en.map((g) => [g.code, g.lang, g.title, g.topicName]),
      [
        ['GST-02', 'de', 'Arrival Check', 'Guests & Arrivals'],
        ['ZIM-03', 'en', 'Cleaning rooms', 'Rooms & Cleaning'],
        ['ZIM-09', 'de', 'Zimmerverwaltung', 'Rooms & Cleaning'],
      ],
    );
    assert.ok(store.find('ZIM-03', 'en')?.pdfPath.endsWith(path.join('en', 'rooms', 'ZIM-03.pdf')));
    assert.equal(store.find('ZIM-09', 'en')?.lang, 'de');
    assert.equal(store.find('ZIM-77', 'en'), null);
  });

  it('leaves German readers and the German list untouched', () => {
    const { store } = storeWithEnglish();
    assert.deepEqual(store.list().map((g) => [g.code, g.lang, g.title]), [
      ['GST-02', 'de', 'Arrival Check'],
      ['ZIM-03', 'de', 'Zimmer reinigen'],
      ['ZIM-09', 'de', 'Zimmerverwaltung'],
    ]);
    assert.equal(store.find('ZIM-03', 'de')?.title, 'Zimmer reinigen');
    assert.equal(store.list('de')[1].topicName, 'Zimmer & Reinigung');
  });

  it('falls back to German when there is no English index', () => {
    const { store } = storeWithEnglish(false);
    assert.deepEqual(store.list('en').map((g) => [g.code, g.lang]), [
      ['GST-02', 'de'],
      ['ZIM-03', 'de'],
      ['ZIM-09', 'de'],
    ]);
  });
});

describe('mergeGuideTranslations and parseGuideTopicNames', () => {
  it('reads topic names and ignores bad ones', () => {
    const names = parseGuideTopicNames(JSON.stringify({ topics: { zimmer: 'Rooms & Cleaning', gaeste: '', x: 3 } }));
    assert.deepEqual([...names], [['zimmer', 'Rooms & Cleaning']]);
    assert.equal(parseGuideTopicNames('{}').size, 0);
  });

  it('keeps the German topic name when the translation does not name the topic', () => {
    const base = parseGuideIndex(JSON.stringify({ guides: [{ code: 'PUZ-01', title: 'Ticketliste', topic: 'puzzel', topicName: 'Puzzel', pdf: 'pdf/p.pdf' }] }), root);
    assert.equal(mergeGuideTranslations(base, [], new Map())[0].topicName, 'Puzzel');
  });
});

describe('guideLanguageFor', () => {
  it('gives English only to the English app language', () => {
    assert.equal(guideLanguageFor('en'), 'en');
    for (const locale of ['de', 'pt', 'es', 'tr', 'uk', 'pl', '', null, undefined, 'EN', 'en-GB']) {
      assert.equal(guideLanguageFor(locale), 'de');
    }
  });
});
