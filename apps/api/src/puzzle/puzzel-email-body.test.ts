/**
 * Run: node --require ts-node/register/transpile-only --test src/puzzle/puzzel-email-body.test.ts
 * (from apps/api). All mails here are made up.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { emailBody } from './puzzel-email-body';

const OUTLOOK = `
<html><head><style>p{margin:0}</style></head><body>
<p>CAUTION: This mail originated from outside the organization. Do not click links unless you know the sender.</p>
<p>Dear team,</p>
<p>please send the invoice for the stay below.</p>
<p><b>Booking details</b></p>
<table>
  <tr><td>Booking</td><td>Guest</td><td>Check-in</td><td></td></tr>
  <tr><td>100200</td><td>Alex Example</td><td>01.12.2026</td><td></td></tr>
</table>
<p>Kind regards<br>Sam Sender</p>
<div id="appendonsend"></div>
<hr>
<div id="divRplyFwdMsg"><b>From:</b> Hotel &lt;billing@example.org&gt;<br><b>Sent:</b> Monday<br><b>Subject:</b> Re: Invoice</div>
<div><p>Earlier reply from the hotel.</p></div>
</body></html>`;

test('splits banner, own text, a data table and the quoted Outlook part', () => {
  const body = emailBody(OUTLOOK, '');
  assert.equal(body.notices.length, 1);
  assert.match(body.notices[0], /originated from outside/);
  assert.deepEqual(body.blocks, [
    { kind: 'text', text: 'Dear team,' },
    { kind: 'text', text: 'please send the invoice for the stay below.' },
    { kind: 'heading', text: 'Booking details' },
    {
      kind: 'table',
      rows: [
        ['Booking', 'Guest', 'Check-in'],
        ['100200', 'Alex Example', '01.12.2026'],
      ],
    },
    { kind: 'text', text: 'Kind regards\nSam Sender' },
  ]);
  assert.ok(body.quoted.some((b) => b.kind === 'text' && b.text.includes('Earlier reply')));
});

test('a Gmail quote container starts the quoted part', () => {
  const html = `<div dir="ltr">Thanks, that works.</div><div class="gmail_quote"><div class="gmail_attr">On Mon, 1 Dec 2026 at 10:00 Hotel wrote:</div><blockquote>Old text</blockquote></div>`;
  const body = emailBody(html, '');
  assert.deepEqual(body.blocks, [{ kind: 'text', text: 'Thanks, that works.' }]);
  assert.equal(body.quoted[0].kind, 'text');
});

test('"On … wrote:" in plain text and "> " lines go to the quoted part', () => {
  const text = 'Hello,\n\nwhere is my invoice?\n\nOn Mon, 1 Dec 2026, Hotel <billing@example.org> wrote:\n> We will send it.\n> Regards';
  const body = emailBody(null, text);
  assert.deepEqual(body.blocks, [
    { kind: 'text', text: 'Hello,' },
    { kind: 'text', text: 'where is my invoice?' },
  ]);
  assert.ok(body.quoted.length >= 1);
});

test('layout tables are read as paragraphs, not shown as a table', () => {
  const html = `<table><tr><td><table><tr><td><p>Hello</p><p>Second paragraph.</p></td></tr></table></td></tr></table>`;
  const body = emailBody(html, '');
  assert.deepEqual(body.blocks, [
    { kind: 'text', text: 'Hello' },
    { kind: 'text', text: 'Second paragraph.' },
  ]);
});

test('lists keep their items; a mail in bold throughout gets no headings', () => {
  const list = emailBody('<p>Please include:</p><ul><li>VAT number</li><li>Invoice date</li></ul>', '');
  assert.deepEqual(list.blocks[1], { kind: 'list', ordered: false, items: ['VAT number', 'Invoice date'] });

  const bold = emailBody('<div style="font-weight:bold"><p>One</p><p>Two</p><p>Three</p><p>Four</p></div>', '');
  assert.ok(bold.blocks.every((b) => b.kind === 'text'));
});

test('a mail that is only a forward is kept whole', () => {
  const body = emailBody('<div id="divRplyFwdMsg">From: A<br>Sent: Monday</div><p>Forwarded text</p>', '');
  assert.equal(body.quoted.length, 0);
  assert.ok(body.blocks.length >= 2);
});

test('falls back to the plain text when the HTML has no text', () => {
  const body = emailBody('<img src="x.png">', 'Only text\n\nSecond');
  assert.deepEqual(body.blocks, [
    { kind: 'text', text: 'Only text' },
    { kind: 'text', text: 'Second' },
  ]);
});
