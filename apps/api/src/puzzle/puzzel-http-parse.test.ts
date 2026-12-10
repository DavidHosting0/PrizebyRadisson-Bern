/**
 * Run: node --require ts-node/register/transpile-only --test src/puzzle/puzzel-http-parse.test.ts
 * (from apps/api). Fixtures are made up; they only copy Puzzel's markup structure.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { htmlToText, parseHtml, cleanText, findFirst, byTag } from './puzzel-html';
import {
  buildListSearch,
  buildTableRequest,
  encodeForm,
  listRowToScrapedRow,
  parseActivityResponse,
  parseEmailBody,
  parseListRow,
  parseTableResponse,
  parseTicketsPage,
  parseTimeline,
  timelineEmailToMessage,
} from './puzzel-http-parse';

const TICKETS_PAGE = `<!DOCTYPE html><html><head>
<meta name="csrf-token" content="tok+en/123==" />
<script>var x = "<li class='inbound'>not real</li>";</script>
</head><body>
<form data-autosubmit-default='false' data-current-saved-search-params='{&quot;team_id&quot;:[&quot;9931&quot;],&quot;status_id&quot;:[&quot;0&quot;,&quot;1&quot;],&quot;user_id&quot;:[]}'>
<ul>
  <li><a class='saved-search-trigger' data-filters='{&quot;user_id&quot;:[1]}'> My Allocated Tickets </a></li>
  <li><a class='saved-search-trigger' data-filters='{&quot;team_id&quot;:[2154,8249]}'> My Team&#39;s Tickets </a></li>
</ul>
<select id="ticket_search_team_id" multiple><option value=""></option>
<option value="2154">All Team</option><option value="8249">PZ | Billing Bern</option>
<option value="8255">PZ | Billing Hamburg-City</option><option value="9931">PZ | Billing Wroclaw</option></select>
<select id="ticket_search_status_id" multiple><option value="0">Open</option><option value="1">Pending</option>
<option value="6">On Hold</option><option value="2">Resolved</option><option value="3">Closed</option></select>
</form></body></html>`;

const LIST_ROW = {
  id: '117000001',
  ticket_ref_link: '<a href="/tickets/2900001">2900001</a>',
  ticket_ref: '2900001',
  status: "<div class='ticket-status'><span class='label label-open'>On Hold</span></div>",
  resolve_by: '<span data-toggle="tooltip" title="December 12, 2026 16:44">in 2 days</span>',
  respond_by: '<span data-toggle="tooltip" title="December 11, 2026 09:00">in 1 day</span>',
  priority: "<div class='ticket-priority'><span class='label label-priority-normal'>Normal</span></div>",
  jira_issue_key: 'null',
  subject: '<a href="/tickets/2900001">Invoice request &amp; stay 0123456789</a>',
  from: 'guest@example.com',
  from_to: 'guest@example.com',
  assigned:
    '<div class="avatar-container" data-username="Test Agent" data-id="4711"><img alt="Test Agent" src="/a.png" /></div>',
  team: 'PZ | Billing Bern',
  channel: 'billing.bern',
  tags: '2026, English',
  last_inbound_activity: '<span data-toggle="tooltip" title="December 10, 2026 16:44"> 4 hours ago</span>',
  last_activity: '<span data-toggle="tooltip" title="December 10, 2026 17:05"> 3 hours ago</span>',
  opened: '<span data-toggle="tooltip" title="December 05, 2026 09:49">5 days ago</span>',
  postit_note: '',
  last_open: '<span data-toggle="tooltip" title="December 10, 2026 16:44"> 4 hours ago</span>',
  DT_RowClass: 'sla-overdue non-read',
  organisation: '',
  category_1943: 'Prize',
  category_2649: '-',
  expired_tasks: '',
};

const TIMELINE = `
<li class="timeline-event timeline-event-level-administrative">
  <div class="smart-timeline-time copy-timestamp"><small>December 10, 2026 16:44</small></div>
  <div class="smart-timeline-content"><p class="event-description"><strong>Rule applied</strong></p></div>
</li>
<li class="inbound">
  <div class="smart-timeline-time copy-timestamp" title="x"><small>December 10, 2026 16:44</small></div>
  <div class="smart-timeline-content"><div class="panel panel-default">
    <div class="panel-heading" data-email-id="254000002" id="heading-email-254000002" role="tab">
      <div class="panel-top-actions"><a class="icon-action timeline-create-child-ticket" data-attachment-count="0" href="#"></a></div>
      <h4 class="panel-title"><a href="#collapse-email-254000002">
        <!-- EMAIL SUBJECT --><div class="email-row-subject"> Re: Invoice please </div>
        <div class="row"><div class="text-left col-md-6"><div class="">
          <dl class="dl-horizontal"><dt>From:</dt><dd> <strong></strong> <em class="copy-email-address text-primary">guest@example.com</em> </dd></dl>
          <dl class="dl-horizontal"><dt>To:</dt><dd><strong></strong> <em class="copy-email-address text-primary">billing@example.org</em></dd></dl>
          <dl class="dl-horizontal"><dt>Cc:</dt><dd><em class="copy-email-address">a@example.net</em> <em class="copy-email-address">b@example.net</em></dd></dl>
        </div></div>
        <div class="attachments col-md-12"><div class="btn btn-primary btn-download-eml" data-url="/emails/254000002/download">Download EML</div></div>
        </div>
      </a></h4>
    </div>
    <div class="panel-collapse collapse email-body"><div class="panel-body"><iframe id="email-254000002" src="/emails/254000002"></iframe></div></div>
  </div></div>
</li>
<li class="inbound email-headers">
  <div class="panel-heading" id="heading-email-headers-254000002"></div>
  <iframe id="email-headers-254000002" src="/emails/254000002/email_headers"></iframe>
</li>
<li class="outbound">
  <div class="smart-timeline-time copy-timestamp"><small>December 08, 2026 07:13</small></div>
  <div class="panel-heading" data-email-id="253000001" id="heading-email-253000001">
    <a class="icon-action timeline-create-child-ticket" data-attachment-count="2" href="#"></a>
    <div class="email-row-subject">Invoice please</div>
    <dl class="dl-horizontal"><dt>From:</dt><dd> <strong>Billing Team by Test Agent</strong> <em class="copy-email-address">billing@example.org</em> </dd></dl>
    <dl class="dl-horizontal"><dt>To:</dt><dd><em class="copy-email-address">guest@example.com</em></dd></dl>
  </div>
</li>`;

const EMAIL_DOC = `<!DOCTYPE html><html><head><style>p{color:red}</style><script>alert(1)</script><title>Mail</title></head>
<body><p>Dear team,</p><p>please send the invoice&nbsp;for <b>room 12</b>.<br>Thanks</p>
<table><tr><td>Total</td><td>CHF 120.00</td></tr></table><script>track()</script></body></html>`;

test('parseHtml handles attributes, entities, comments and raw text', () => {
  const root = parseHtml(`<div class="a b" data-x='{"k":"&quot;"}'>A &amp; B<!-- c --><br>C<script>if (a<b) {}</script></div>`);
  const div = findFirst(root, byTag('div'))!;
  assert.equal(div.attrs.class, 'a b');
  assert.equal(div.attrs['data-x'], '{"k":"""}');
  assert.equal(cleanText(div), 'A & BC');
});

test('htmlToText keeps paragraphs and line breaks, drops head and scripts', () => {
  const body = parseEmailBody(EMAIL_DOC);
  assert.equal(body.text, 'Dear team,\n\nplease send the invoice for room 12.\nThanks\n\nTotal CHF 120.00');
  assert.ok(!body.html.includes('track()'));
  assert.ok(!body.html.includes('<style'));
  assert.equal(htmlToText('<div>a</div><div>b</div>'), 'a\n\nb');
});

test('parseTicketsPage reads csrf token, stored search, options and saved searches', () => {
  const state = parseTicketsPage(TICKETS_PAGE);
  assert.equal(state.csrfToken, 'tok+en/123==');
  assert.deepEqual(state.currentSearch, { team_id: ['9931'], status_id: ['0', '1'], user_id: [] });
  assert.deepEqual(state.teams.map((t) => t.id), ['2154', '8249', '8255', '9931']);
  assert.equal(state.statuses.find((s) => s.name === 'On Hold')?.id, '6');
  assert.deepEqual(state.savedSearches.map((s) => s.name), ['My Allocated Tickets', "My Team's Tickets"]);
});

test('buildListSearch maps team and status names to ids', () => {
  const state = parseTicketsPage(TICKETS_PAGE);
  const r = buildListSearch(state, { teamName: 'PZ | Billing Bern', statusName: 'Open' });
  assert.deepEqual(r.teamIds, ['8249']);
  assert.deepEqual(r.statusIds, ['0']);
  const several = buildListSearch(state, { teamName: 'Billing Bern, Hamburg-City', statusName: '' });
  assert.deepEqual(several.teamIds, ['8249', '8255']);
  assert.deepEqual(several.statusIds, ['0', '1', '6']);
  const viaSaved = buildListSearch(state, { savedSearchName: "My Team's Tickets", teamName: '' });
  assert.deepEqual(viaSaved.teamIds, ['2154', '8249']);
  assert.throws(() => buildListSearch(state, { teamName: 'Billing Paris' }), /nicht gefunden/);
  assert.throws(() => buildListSearch(state, { teamName: '' }), /Kein Puzzel-Team/);
});

test('encodeForm uses Rails bracket keys and sends empty arrays as one empty value', () => {
  const body = encodeForm({ draw: 1, search: { team_id: ['8249'], user_id: [], q: 'a b', nested: { x: '1' } } });
  assert.equal(
    decodeURIComponent(body),
    'draw=1&search[team_id][]=8249&search[user_id][]=&search[q]=a b&search[nested][x]=1',
  );
  assert.match(decodeURIComponent(buildTableRequest({ team_id: ['1'] }, 2, 100, 7)), /^draw=7&order_dir=desc&order_key=respond_by&page=2&per_page=100&/);
});

test('parseTableResponse rejects unexpected payloads', () => {
  assert.throws(() => parseTableResponse({ error: 'x' }), /kein data-Array/);
  assert.equal(parseTableResponse({ recordsTotal: 5, recordsFiltered: '2', data: [LIST_ROW] }).recordsFiltered, 2);
});

test('parseListRow reads text, exact timestamps, assignee and flags', () => {
  const row = parseListRow(LIST_ROW)!;
  assert.equal(row.ref, '2900001');
  assert.equal(row.subject, 'Invoice request & stay 0123456789');
  assert.equal(row.status, 'ON HOLD');
  assert.equal(row.priority, 'Normal');
  assert.equal(row.assignedName, 'Test Agent');
  assert.equal(row.assignedUserId, '4711');
  assert.equal(row.lastActivity, 'December 10, 2026 17:05');
  assert.equal(row.respondBy, 'December 11, 2026 09:00');
  assert.deepEqual(row.tags, ['2026', 'English']);
  assert.equal(row.unread, true);
  assert.equal(row.slaOverdue, true);
  assert.deepEqual(row.categories, { '1943': 'Prize' });

  const unassigned = parseListRow({ ...LIST_ROW, assigned: '-' })!;
  assert.equal(unassigned.assignedName, null);
  assert.equal(parseListRow({ ...LIST_ROW, ticket_ref: '', ticket_ref_link: '', subject: 'x' }), null);
});

test('listRowToScrapedRow keeps the ticket key format and fills metadata', () => {
  const scraped = listRowToScrapedRow(parseListRow(LIST_ROW)!, 'https://tenant.example.com/');
  assert.equal(scraped.externalKey, 'href:/tickets/2900001');
  assert.equal(scraped.detailHref, 'https://tenant.example.com/tickets/2900001');
  assert.equal(scraped.status, 'ON HOLD');
  const meta = scraped.metadata as Record<string, unknown>;
  assert.equal(meta.team, 'PZ | Billing Bern');
  assert.equal(meta.lastActivity, 'December 10, 2026 17:05');
  assert.equal(typeof meta.syncFingerprint, 'string');
  const changed = listRowToScrapedRow(
    parseListRow({ ...LIST_ROW, last_activity: '<span title="December 11, 2026 08:00">now</span>' })!,
    'https://tenant.example.com',
  );
  assert.notEqual((changed.metadata as Record<string, unknown>).syncFingerprint, meta.syncFingerprint);
});

test('parseTimeline returns emails oldest first with direction and addresses', () => {
  const { timelineHtml, lastPage } = parseActivityResponse({ timeline: TIMELINE, last_page: true });
  const t = parseTimeline(timelineHtml, lastPage);
  assert.equal(t.eventCount, 1);
  assert.equal(t.lastPage, true);
  assert.deepEqual(t.emails.map((e) => e.emailId), ['253000001', '254000002']);
  const [out, inn] = t.emails;
  assert.equal(out.direction, 'outbound');
  assert.equal(out.fromName, 'Billing Team by Test Agent');
  assert.equal(out.fromAddress, 'billing@example.org');
  assert.equal(out.attachmentCount, 2);
  assert.equal(inn.direction, 'inbound');
  assert.equal(inn.sentAtText, 'December 10, 2026 16:44');
  assert.equal(inn.subject, 'Re: Invoice please');
  assert.equal(inn.fromName, null);
  assert.deepEqual(inn.to, ['billing@example.org']);
  assert.deepEqual(inn.cc, ['a@example.net', 'b@example.net']);
  assert.equal(parseActivityResponse({ timeline: '', last_page: false }).lastPage, false);
  assert.throws(() => parseActivityResponse({}), /kein timeline-HTML/);
});

test('timelineEmailToMessage builds the stored message shape', () => {
  const t = parseTimeline(TIMELINE);
  const msg = timelineEmailToMessage(t.emails[0], { text: 'Hello', html: '<p>Hello</p>' }, 0);
  assert.equal(msg.externalKey, 'email:253000001');
  assert.equal(msg.fromText, 'Billing Team by Test Agent <billing@example.org>');
  assert.equal(msg.toText, 'guest@example.com');
  assert.equal(msg.direction, 'outbound');
  const inbound = timelineEmailToMessage(t.emails[1], { text: 'Hi', html: null }, 1);
  assert.equal(inbound.fromText, 'guest@example.com');
});
