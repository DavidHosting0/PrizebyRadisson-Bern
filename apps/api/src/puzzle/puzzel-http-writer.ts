/**
 * Writes to Puzzel: assign, status change, reply and forward (see docs/PUZZEL-API.md,
 * "Write endpoints"). Only PuzzelActionsService calls these, one action at a
 * time through PuzzelSessionService.run.
 *
 * Reads (the ticket page) may log in again and retry. The write requests
 * themselves are never retried here: the caller decides what an error means.
 */
import { PuzzelHttpReader } from './puzzel-http-client';
import {
  ATTACH_FILE_FIELD,
  draftLinks,
  forwardDraftUrls,
  parseAttachForm,
  parseAttachResponse,
  parseDraftResponse,
  parseTicketKeyForm,
  replyChannelIds,
  type PuzzelDraft,
  type PuzzelKeyForm,
} from './puzzel-write-parse';

export type PuzzelTicketPage = { form: PuzzelKeyForm; channelIds: string[]; forwardUrls: string[]; draftLinks: string[] };

const checkRef = (ref: string) => {
  if (!/^\d+$/.test(ref)) throw new Error(`Ungültige Puzzel-Ticketnummer: ${ref}`);
};

export class PuzzelHttpWriter extends PuzzelHttpReader {
  /** GET /tickets/{ref}: the key attributes form, the reply channels and where to forward. Read-only. */
  async loadTicketPage(ref: string): Promise<PuzzelTicketPage> {
    checkRef(ref);
    return this.withSession(async () => {
      const html = (await this.send('GET', `/tickets/${ref}`, 'html')) as string;
      const form = parseTicketKeyForm(html, ref);
      if (form.csrfToken) this.csrfToken = form.csrfToken;
      return { form, channelIds: replyChannelIds(html, ref), forwardUrls: forwardDraftUrls(html, ref), draftLinks: draftLinks(html) };
    });
  }

  /** POST /tickets/{ref} with `_method=patch`: the key attributes form. */
  async updateTicket(ref: string, body: string): Promise<unknown> {
    checkRef(ref);
    return this.send('POST', `/tickets/${ref}`, 'json', { form: body, xhr: true });
  }

  /** GET /tickets/{ref}/draft_emails/new: **creates a draft** in Puzzel and returns its form. */
  async openReplyDraft(ref: string, channelId: string): Promise<PuzzelDraft> {
    checkRef(ref);
    if (!/^\d+$/.test(channelId)) throw new Error(`Ungültige Kanal-ID: ${channelId}`);
    const json = await this.send('GET', `/tickets/${ref}/draft_emails/new?channel_id=${channelId}`, 'json', { xhr: true });
    return parseDraftResponse(json, ref);
  }

  /** GET a forward url of the ticket page (forwardDraftUrls): **creates a draft** in Puzzel and returns its form. */
  async openForwardDraft(ref: string, url: string): Promise<PuzzelDraft> {
    checkRef(ref);
    if (!url.startsWith(`/tickets/${ref}/draft_emails/new?`)) throw new Error('Ungültige Adresse zum Weiterleiten');
    return parseDraftResponse(await this.send('GET', url, 'json', { xhr: true }), ref);
  }

  /**
   * Add one file to an open draft, as Puzzel's attach dialog does: read the
   * attach form (for its token), then POST the file as multipart. Returns
   * Puzzel's id for the attachment. Nothing is sent by this.
   */
  async attachToDraft(draft: PuzzelDraft, file: { fileName: string; mimeType: string; data: Buffer }): Promise<string> {
    if (!draft.attachFormUrl || !draft.attachUrl) throw new Error('Der Entwurf bietet keine Anhänge an');
    const formHtml = (await this.send('GET', draft.attachFormUrl, 'html', { xhr: true })) as string;
    const fields: Record<string, string | { name: string; mimeType: string; buffer: Buffer }> = {};
    for (const [k, v] of parseAttachForm(formHtml, draft.attachUrl)) fields[k] = v;
    fields[ATTACH_FILE_FIELD] = { name: file.fileName, mimeType: file.mimeType, buffer: file.data };
    const answer = (await this.send('POST', draft.attachUrl, 'html', { multipart: fields, xhr: true })) as string;
    return parseAttachResponse(answer);
  }

  /**
   * PUT /emails/{id}: **sends the email** and sets the ticket status in one
   * request. Puzzel answers with text/javascript (seen live 2026-12-11), so
   * any 2xx means sent.
   */
  async sendReply(draft: PuzzelDraft, body: string): Promise<unknown> {
    return this.send('PUT', draft.sendUrl, 'any', { form: body, xhr: true });
  }
}
