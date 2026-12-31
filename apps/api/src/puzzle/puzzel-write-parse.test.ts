/**
 * Run: node --require ts-node/register/transpile-only --test src/puzzle/puzzel-write-parse.test.ts
 * (from apps/api). Fixtures are made up; they only copy Puzzel's markup structure.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  BODY_FIELD,
  buildKeyFormUpdate,
  buildReplySend,
  draftLinks,
  parseAttachForm,
  parseAttachResponse,
  parseDraftResponse,
  signWithName,
  parseTicketKeyForm,
  replyChannelIds,
  replyTextToHtml,
  sameAddresses,
  PuzzelFormError,
} from './puzzel-write-parse';

const TICKET_PAGE = `<!DOCTYPE html><html><head><meta name="csrf-token" content="page-csrf" /></head><body>
<input type="hidden" id="avatar_user_id" value="501" />
<form id="ticket-key-attributes-form" action="/tickets/4100228" method="post">
  <input type="hidden" name="_method" value="patch" />
  <input type="hidden" name="authenticity_token" value="tok+en/1==" />
  <select name="ticket[team_id]" id="team-select">
    <option value="2154">All Team</option>
    <option value="8249" selected="selected">PZ | Billing Bern</option>
  </select>
  <select name="ticket[user_id]" id="user-select">
    <option value="">Unassigned</option>
    <option value="501">Shared Account</option>
    <option value="777">Someone Else</option>
  </select>
  <select name="ticket[priority]" id="ticket_priority">
    <option value="low">Low</option>
    <option value="normal" selected="selected">Normal</option>
  </select>
  <select name="ticket[status]" id="ticket_status" data-status="open">
    <option value="open" selected="selected">Open</option>
    <option value="pending">Pending</option>
    <option value="on_hold">On Hold</option>
    <option value="resolved">Resolved</option>
  </select>
  <button type="button" name="button" id="key-attributes-submit-btn"></button>
</form>
<form id="ticket-attributes-form" action="/tickets/4100228" method="post"><input name="ticket[subject]" value="x"></form>
<a data-url="/tickets/4100228/draft_emails/new?channel_id=6387&amp;forward=true">Forward</a>
<a data-url="/tickets/4100228/draft_emails/new?channel_id=6387">Reply</a>
<a data-url="/tickets/999/draft_emails/new?channel_id=1">Other ticket</a>
</body></html>`;

test('parseTicketKeyForm reads the current values and options', () => {
  const form = parseTicketKeyForm(TICKET_PAGE, '4100228');
  assert.equal(form.action, '/tickets/4100228');
  assert.equal(form.authenticityToken, 'tok+en/1==');
  assert.equal(form.teamId, '8249');
  assert.equal(form.userId, '', 'no selected user means the first option (unassigned)');
  assert.equal(form.priority, 'normal');
  assert.equal(form.status, 'open');
  assert.deepEqual(form.statusOptions, ['open', 'pending', 'on_hold', 'resolved']);
  assert.deepEqual(form.userOptions, ['', '501', '777']);
  assert.equal(form.ownUserId, '501');
  assert.equal(form.csrfToken, 'page-csrf');
  assert.deepEqual(form.userLabels, { '501': 'Shared Account', '777': 'Someone Else' });
});

test('nobody has a ticket unless the page marks a user as selected', () => {
  const user = (options: string) => parseTicketKeyForm(TICKET_PAGE.replace(/(<select name="ticket\[user_id\]"[^>]*>)[\s\S]*?<\/select>/, `$1${options}</select>`), '4100228').userId;
  assert.equal(user('<option value="501">Shared Account</option><option value="777">Someone Else</option>'), '', 'not the first one of the list');
  assert.equal(user('<option value="" selected disabled>n/a</option><option value="777">Someone Else</option>'), '');
  assert.equal(user('<option value="0" selected>n/a</option><option value="777">Someone Else</option>'), '');
  assert.equal(user('<option value="">n/a</option><option value="777" selected="selected">Someone Else</option>'), '777');
});

test('parseTicketKeyForm refuses a form of another ticket', () => {
  assert.throws(() => parseTicketKeyForm(TICKET_PAGE, '4100229'), PuzzelFormError);
  assert.throws(() => parseTicketKeyForm('<html><body>login</body></html>', '4100228'), PuzzelFormError);
});

test('buildKeyFormUpdate changes only the asked field', () => {
  const form = parseTicketKeyForm(TICKET_PAGE, '4100228');
  const assign = new URLSearchParams(buildKeyFormUpdate(form, { userId: '501' }));
  assert.equal(assign.get('_method'), 'patch');
  assert.equal(assign.get('authenticity_token'), 'tok+en/1==');
  assert.equal(assign.get('ticket[team_id]'), '8249');
  assert.equal(assign.get('ticket[user_id]'), '501');
  assert.equal(assign.get('ticket[priority]'), 'normal');
  assert.equal(assign.get('ticket[status]'), 'open');

  const resolve = new URLSearchParams(buildKeyFormUpdate(form, { status: 'resolved' }));
  assert.equal(resolve.get('ticket[status]'), 'resolved');
  assert.equal(resolve.get('ticket[user_id]'), '', 'user stays unassigned');
});

test('buildKeyFormUpdate refuses values Puzzel does not offer', () => {
  const form = parseTicketKeyForm(TICKET_PAGE, '4100228');
  assert.throws(() => buildKeyFormUpdate(form, { userId: '12345' }), PuzzelFormError);
  assert.throws(() => buildKeyFormUpdate({ ...form, statusOptions: ['open'] }, { status: 'resolved' }), PuzzelFormError);
});

test('the own account can be taken also when the page does not list it, as Puzzel\'s own button does', () => {
  const form = { ...parseTicketKeyForm(TICKET_PAGE, '4100228'), userOptions: [''] };
  assert.equal(new URLSearchParams(buildKeyFormUpdate(form, { userId: '501' })).get('ticket[user_id]'), '501');
  assert.throws(() => buildKeyFormUpdate(form, { userId: '777' }), PuzzelFormError);
});

test('replyChannelIds reads the reply buttons of this ticket only, without forward', () => {
  assert.deepEqual(replyChannelIds(TICKET_PAGE, '4100228'), ['6387']);
  assert.deepEqual(replyChannelIds('<a href="/tickets/7/draft_emails/new?channel_id=6387&amp;forward=false">Reply</a>', '7'), ['6387'], 'a plain link counts too');
  assert.deepEqual(replyChannelIds('<a href="/tickets/7/draft_emails/new?forward=true&amp;channel_id=6387">Forward</a>', '7'), []);
});

test('draftLinks says what the page offers, without numbers or addresses of people', () => {
  const page = `<a data-url="/draft_emails/9001/edit" title="guest@example.org">Anna</a>
<a data-url="/tickets/41/draft_emails/new?channel_id=6387&amp;forward=true&amp;email_id=700">x</a><a href="mailto:guest@example.org">x</a>
<select data-x="channel_id"></select>`;
  assert.deepEqual(draftLinks(page), ['a data-url=/draft_emails/N/edit', 'a data-url=/tickets/N/draft_emails/new?channel_id=6387&forward=true&email_id=…', 'select data-x=channel_id']);
  assert.deepEqual(draftLinks('<p>nothing</p>'), []);
  const guest = `<a href="/tickets/41/draft_emails/new?channel_id=41791234567&amp;to=anna.muster@example.org&amp;subject=Rechnung-Muster_Anna%20B">x</a>`;
  assert.deepEqual(draftLinks(guest), ['a href=/tickets/N/draft_emails/new?channel_id=…&to=…&subject=…']);
});

const DRAFT = {
  draft: `<form class="draft-form" action="/emails/9001" method="post" data-update-url="/draft_emails/9001" data-send-url="/emails/9001">
    <input type="hidden" name="_method" value="patch">
    <input type="hidden" name="authenticity_token" value="tok2">
    <input type="hidden" name="ticket_id" value="4100228">
    <input type="hidden" name="channel_id" value="6387">
    <input type="hidden" name="new_status" value="">
    <input type="checkbox" name="included_activity[]" value="880101" checked>
    <input type="checkbox" name="included_activity[]" value="880100">
    <select name="from"><option value="Billing Bern &lt;billing.bern@example.com&gt;" selected>Billing Bern</option></select>
    <select name="to[]" multiple><option value="guest@example.org" selected>guest@example.org</option></select>
    <select name="cc[]" multiple></select>
    <input type="hidden" name="content_email[mime_part_attributes][id]" value="77">
    <textarea name="content_email[mime_part_attributes][body]"></textarea>
    <input type="submit" name="commit" value="Send">
  </form>`,
};

test('parseDraftResponse reads the send URL, fields and recipients', () => {
  const d = parseDraftResponse(DRAFT, '4100228');
  assert.equal(d.sendUrl, '/emails/9001');
  assert.deepEqual(d.to, ['guest@example.org']);
  assert.deepEqual(d.cc, []);
  assert.ok(d.pairs.some(([k, v]) => k === 'included_activity[]' && v === '880101'));
  assert.ok(!d.pairs.some(([k, v]) => k === 'included_activity[]' && v === '880100'), 'unchecked box is not sent');
  assert.ok(!d.pairs.some(([k]) => k === 'commit'), 'submit buttons are not sent');
});

test('parseDraftResponse refuses a draft of another ticket or without send URL', () => {
  assert.throws(() => parseDraftResponse(DRAFT, '4100229'), PuzzelFormError);
  assert.throws(() => parseDraftResponse({ draft: DRAFT.draft.replace('data-send-url="/emails/9001"', '') }, '4100228'), PuzzelFormError);
  assert.throws(() => parseDraftResponse({ other: 1 }, '4100228'), PuzzelFormError);
});

test('buildReplySend keeps the draft fields, sets the body and one new_status', () => {
  const d = parseDraftResponse(DRAFT, '4100228');
  const body = new URLSearchParams(buildReplySend(d, '<p>Hallo</p>', 'resolved'));
  assert.equal(body.get(BODY_FIELD), '<p>Hallo</p>');
  assert.deepEqual(body.getAll('new_status'), ['resolved']);
  assert.equal(body.get('channel_id'), '6387');
  assert.equal(body.get('ticket_id'), '4100228');
  assert.equal(body.get('content_email[mime_part_attributes][id]'), '77');
  assert.deepEqual(body.getAll('to[]'), ['guest@example.org']);
});

test('buildReplySend keeps a prefilled body (e.g. signature) below the text', () => {
  const withSig = { draft: DRAFT.draft.replace('<textarea name="content_email[mime_part_attributes][body]"></textarea>', '<textarea name="content_email[mime_part_attributes][body]">&lt;div class="sig"&gt;Team&lt;/div&gt;</textarea>') };
  const d = parseDraftResponse(withSig, '4100228');
  const body = new URLSearchParams(buildReplySend(d, '<p>Hallo</p>', 'pending'));
  assert.equal(body.get(BODY_FIELD), '<p>Hallo</p><div class="sig">Team</div>');
});

test('replyTextToHtml escapes and keeps paragraphs and line breaks', () => {
  assert.equal(replyTextToHtml('Hallo <Gast>\n\nZeile 1\nZeile 2\n'), '<p>Hallo &lt;Gast&gt;</p><p>Zeile 1<br>Zeile 2</p>');
  assert.equal(replyTextToHtml('A & B\r\n\r\n\r\nC'), '<p>A &amp; B</p><p>C</p>');
});

test('sameAddresses ignores case, order and duplicates', () => {
  assert.ok(sameAddresses(['A@x.org', 'b@x.org'], ['b@x.org', 'a@x.org', 'a@x.org']));
  assert.ok(!sameAddresses(['a@x.org'], ['a@x.org', 'c@x.org']));
  assert.ok(sameAddresses([], []));
});

// ---------------------------------------------------------------------------
// Attachments
// ---------------------------------------------------------------------------

const BODY_EDITOR = '<textarea name="content_email[mime_part_attributes][body]"></textarea>';
const DRAFT_WITH_ATTACH = {
  draft: DRAFT.draft.replace(
    BODY_EDITOR,
    '<textarea name="content_email[mime_part_attributes][body]" data-url-get="/draft_emails/9001/attach/new" data-url-post="/draft_emails/9001/attach" data-attachments="true"></textarea>' +
      '<textarea name="custom_signature">&lt;p&gt;Front Office&lt;/p&gt;</textarea>',
  ),
};

test('parseDraftResponse reads the attach URLs from the body editor', () => {
  const d = parseDraftResponse(DRAFT_WITH_ATTACH, '4100228');
  assert.equal(d.attachFormUrl, '/draft_emails/9001/attach/new');
  assert.equal(d.attachUrl, '/draft_emails/9001/attach');
  const none = parseDraftResponse(DRAFT, '4100228');
  assert.equal(none.attachUrl, null);
  const mixed = parseDraftResponse(
    { draft: DRAFT_WITH_ATTACH.draft.replace('data-url-post="/draft_emails/9001/attach"', 'data-url-post="/draft_emails/9002/attach"') },
    '4100228',
  );
  assert.equal(mixed.attachUrl, null, 'URLs of two different drafts are not trusted');
});

const ATTACH_FORM = `<div class="lwcx-draft-attachment-dialog modal">
  <form id="new_attachment" action="/draft_emails/9001/attach" method="post" enctype="multipart/form-data">
    <input type="hidden" name="authenticity_token" value="tok3">
    <input type="hidden" name="attachment[payload]" value="">
    <input type="file" name="attachment[payload]" id="attachment_payload" multiple>
  </form>
  <table><tbody class="files"></tbody></table>
</div>`;

test('parseAttachForm returns the token fields without the file field', () => {
  assert.deepEqual(parseAttachForm(ATTACH_FORM, '/draft_emails/9001/attach'), [['authenticity_token', 'tok3']]);
  assert.throws(() => parseAttachForm(ATTACH_FORM, '/draft_emails/9002/attach'), PuzzelFormError);
  assert.throws(() => parseAttachForm(ATTACH_FORM.replace('type="file"', 'type="text"'), '/draft_emails/9001/attach'), PuzzelFormError);
});

test('parseAttachResponse reads the new attachment id', () => {
  const ok = `<li class="draft-attachment no-padding attach-5550123"><a class="attachment-link" data-url="/secure_attachments/x/preview">
    <div class="attachments-title" data-title="Rechnung.pdf">Rechnung.pdf</div></a></li>`;
  assert.equal(parseAttachResponse(ok), '5550123');
  assert.throws(() => parseAttachResponse('<td class="attachments-errors">Datei zu groß</td>'), PuzzelFormError);
  assert.throws(() => parseAttachResponse('<li class="draft-attachment"></li>'), PuzzelFormError);
});

// ---------------------------------------------------------------------------
// The sender's name in the signature
// ---------------------------------------------------------------------------

test('signWithName puts the name on the first line, in its formatting', () => {
  assert.equal(
    signWithName('<div style="font-family:Arial"><p><span style="color:#333">Front Office</span><br>Hotel Bern</p></div>', 'Rita Muster'),
    '<div style="font-family:Arial"><p><span style="color:#333">Rita Muster<br>Front Office</span><br>Hotel Bern</p></div>',
  );
  assert.equal(signWithName('\n  Front Office', 'Rita Muster'), '\n  Rita Muster<br>Front Office');
});

test('signWithName goes below a closing line at the top of the signature', () => {
  assert.equal(
    signWithName('<p>Freundliche Grüsse</p><p>Front Office</p>', 'Rita Muster'),
    '<p>Freundliche Grüsse<br>Rita Muster</p><p>Front Office</p>',
  );
  assert.equal(
    signWithName('<div>Kind regards,&nbsp;</div><div>Front Office</div>', 'Rita Muster'),
    '<div>Kind regards,&nbsp;<br>Rita Muster</div><div>Front Office</div>',
  );
});

test('signWithName does not put the name inside a link, escapes it and copes with empty signatures', () => {
  assert.equal(
    signWithName('<p><a href="https://example.com">Hotel Bern</a></p>', 'Rita Muster'),
    '<p>Rita Muster<br><a href="https://example.com">Hotel Bern</a></p>',
  );
  assert.equal(signWithName('', 'A <b> & B'), '<p>A &lt;b&gt; &amp; B</p>');
  assert.equal(signWithName('<p><img src="logo.png" alt=""></p>', 'Rita'), '<p>Rita</p><p><img src="logo.png" alt=""></p>');
  assert.equal(signWithName('<p>Front Office</p>', '   '), '<p>Front Office</p>');
  assert.equal(
    signWithName('<style>p { color: red }</style><p>Front Office</p>', 'Rita'),
    '<style>p { color: red }</style><p>Rita<br>Front Office</p>',
    'text inside <style> is not a line',
  );
});

test('buildReplySend signs in the signature field, or below the text without one', () => {
  const withSig = parseDraftResponse(DRAFT_WITH_ATTACH, '4100228');
  const a = new URLSearchParams(buildReplySend(withSig, '<p>Hallo</p>', 'pending', 'Rita Muster'));
  assert.equal(a.get('custom_signature'), '<p>Rita Muster<br>Front Office</p>');
  assert.equal(a.get(BODY_FIELD), '<p>Hallo</p>');
  const noSig = parseDraftResponse(DRAFT, '4100228');
  const b = new URLSearchParams(buildReplySend(noSig, '<p>Hallo</p>', 'pending', 'Rita Muster'));
  assert.equal(b.get(BODY_FIELD), '<p>Hallo</p><p>Rita Muster</p>');
  assert.equal(b.get('custom_signature'), null);
});
