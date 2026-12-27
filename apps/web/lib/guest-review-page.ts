/**
 * The page behind the QR codes on cards, table tents and vouchers (prizebern.com/q/<code>).
 *
 * It is one small HTML document of its own instead of a React page: guests open it on the
 * phone, often with a weak connection, and must not load the staff app with all its languages.
 * The buttons are plain links and work without JavaScript and without our API; the script only
 * counts and takes over links that an admin has changed.
 *
 * Everyone sees the same page and is asked for an honest opinion. Do not filter by mood and do
 * not promise anything for a review: Booking.com and Google both forbid it.
 */
import { DEFAULT_REVIEW_QR_SETTINGS, REVIEW_QR_SLUG_PATTERN } from '@housekeeping/shared';

export const GUEST_LANGUAGES = ['de', 'en', 'fr', 'it'] as const;
export type GuestLanguage = (typeof GUEST_LANGUAGES)[number];

type Texts = {
  title: string;
  lead: string;
  reviewTitle: string;
  reviewBody: string;
  booking: string;
  bookingNote: string;
  google: string;
  helpTitle: string;
  helpBody: string;
  help: string;
  mailSubject: string;
  privacy: string;
  languages: string;
};

export const GUEST_TEXTS: Record<GuestLanguage, Texts> = {
  de: {
    title: 'Wie gefällt es Ihnen bei uns?',
    lead: 'Ihre ehrliche Meinung hilft uns und den Gästen nach Ihnen.',
    reviewTitle: 'Aufenthalt bewerten',
    reviewBody: 'Über Booking.com gebucht? Eine Bewertung dauert etwa zwei Minuten.',
    booking: 'Auf Booking.com bewerten',
    bookingNote: 'Das geht erst nach dem Check-out. Booking.com schickt Ihnen dann auch eine E-Mail mit dem Link.',
    google: 'Auf Google bewerten',
    helpTitle: 'Fehlt noch etwas?',
    helpBody: 'Sagen Sie es uns gleich, an der Rezeption oder per E-Mail. Dann können wir es noch lösen, solange Sie da sind.',
    help: 'E-Mail an die Rezeption',
    mailSubject: 'Rückmeldung zu meinem Aufenthalt',
    privacy: 'Wir zählen nur, wie oft dieser Code benutzt wird, ohne Namen und ohne Cookies.',
    languages: 'Sprache',
  },
  en: {
    title: 'How do you like it here?',
    lead: 'Your honest opinion helps us and the guests after you.',
    reviewTitle: 'Review your stay',
    reviewBody: 'Booked on Booking.com? A review takes about two minutes.',
    booking: 'Review on Booking.com',
    bookingNote: 'This works after check-out. Booking.com will also send you an email with the link.',
    google: 'Review on Google',
    helpTitle: 'Anything missing?',
    helpBody: 'Tell us right away, at reception or by email. Then we can still fix it while you are here.',
    help: 'Email reception',
    mailSubject: 'Feedback about my stay',
    privacy: 'We only count how often this code is used, without names and without cookies.',
    languages: 'Language',
  },
  fr: {
    title: 'Vous plaisez-vous chez nous ?',
    lead: 'Votre avis sincère nous aide, ainsi que les prochains clients.',
    reviewTitle: 'Évaluer votre séjour',
    reviewBody: 'Réservé sur Booking.com ? Un commentaire prend environ deux minutes.',
    booking: 'Donner un avis sur Booking.com',
    bookingNote: 'C’est possible après le départ. Booking.com vous enverra aussi un e-mail avec le lien.',
    google: 'Donner un avis sur Google',
    helpTitle: 'Il manque quelque chose ?',
    helpBody: 'Dites-le-nous tout de suite, à la réception ou par e-mail. Nous pourrons ainsi y remédier pendant votre séjour.',
    help: 'Écrire à la réception',
    mailSubject: 'Remarque sur mon séjour',
    privacy: 'Nous comptons seulement le nombre d’utilisations de ce code, sans noms ni cookies.',
    languages: 'Langue',
  },
  it: {
    title: 'Come si trova da noi?',
    lead: 'La Sua opinione sincera aiuta noi e i prossimi ospiti.',
    reviewTitle: 'Valutare il soggiorno',
    reviewBody: 'Ha prenotato su Booking.com? Una recensione richiede circa due minuti.',
    booking: 'Recensire su Booking.com',
    bookingNote: 'È possibile dopo il check-out. Booking.com Le invierà anche un’e-mail con il link.',
    google: 'Recensire su Google',
    helpTitle: 'Manca qualcosa?',
    helpBody: 'Ce lo dica subito, alla reception o per e-mail. Così possiamo ancora rimediare durante il Suo soggiorno.',
    help: 'Scrivere alla reception',
    mailSubject: 'Commento sul mio soggiorno',
    privacy: 'Contiamo solo quante volte viene usato questo codice, senza nomi e senza cookie.',
    languages: 'Lingua',
  },
};

/** The chosen language, else the first one of the browser we speak, else English. */
export function pickGuestLanguage(chosen: string | null, acceptLanguage: string | null): GuestLanguage {
  const known = (code: string) => GUEST_LANGUAGES.find((l) => l === code.trim().slice(0, 2).toLowerCase());
  return (chosen && known(chosen)) || (acceptLanguage ?? '').split(',').map(known).find(Boolean) || 'en';
}

const escapeHtml = (s: string) =>
  s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** JSON that cannot close the script element it stands in. */
const scriptJson = (value: unknown) => JSON.stringify(value).replace(/</g, '\\u003c');

const mailto = (email: string, subject: string) => `mailto:${email}?subject=${encodeURIComponent(subject)}`;

export function renderGuestReviewPage(opts: { slug: string; language: GuestLanguage; apiBase: string }): string {
  const { language } = opts;
  const t = GUEST_TEXTS[language];
  const typed = opts.slug.toLowerCase();
  const slug = REVIEW_QR_SLUG_PATTERN.test(typed) ? typed : '';
  const defaults = DEFAULT_REVIEW_QR_SETTINGS;
  const e = escapeHtml;
  const languageLinks = GUEST_LANGUAGES.map(
    (l) => `<a href="?l=${l}" hreflang="${l}" lang="${l}"${l === language ? ' aria-current="true"' : ''}>${l.toUpperCase()}</a>`,
  ).join('');

  return `<!DOCTYPE html>
<html lang="${language}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<meta name="theme-color" content="#E62E8A">
<title>Prize by Radisson, Bern City</title>
<link rel="icon" href="/icons/icon-192.png">
<link rel="preload" href="/guest/outfit-semibold.woff2" as="font" type="font/woff2" crossorigin>
<style>
@font-face{font-family:Outfit;font-weight:400;font-display:swap;src:url(/guest/outfit-regular.woff2) format("woff2")}
@font-face{font-family:Outfit;font-weight:600;font-display:swap;src:url(/guest/outfit-semibold.woff2) format("woff2")}
*{box-sizing:border-box}
html{color-scheme:light;-webkit-text-size-adjust:100%}
body{margin:0;background:#fff;color:#161616;font:400 17px/1.5 Outfit,system-ui,sans-serif}
header{position:relative;overflow:hidden;background:#E62E8A;color:#fff}
header::after{content:"";position:absolute;right:-70px;top:24px;width:230px;aspect-ratio:1049/1795;background:url(/guest/prize-mark.svg) center/contain no-repeat}
.in{position:relative;z-index:1;max-width:560px;margin:0 auto;padding:0 24px}
header .in{padding-top:22px;padding-bottom:44px}
.top{display:flex;align-items:center;justify-content:space-between;gap:16px}
.top img{display:block;width:92px;height:auto}
nav{display:flex;gap:2px;margin-right:-10px}
nav a{padding:10px;color:#fff;font-size:15px;text-decoration:none}
nav a[aria-current]{font-weight:600;text-decoration:underline;text-underline-offset:5px;text-decoration-thickness:2px}
h1{max-width:9.5em;margin:48px 0 0;font-size:clamp(36px,10.5vw,52px);font-weight:600;line-height:1.05;letter-spacing:-.01em;text-wrap:balance}
header p{max-width:20em;margin:14px 0 0;font-size:19px;line-height:1.4}
section{padding:32px 0;border-bottom:1px solid #ececec}
section:last-of-type{border-bottom:0}
h2{margin:0;font-size:23px;font-weight:600;line-height:1.2}
section p{margin:8px 0 0}
.note{color:#5c5c5c;font-size:15px}
.btn{display:flex;align-items:center;justify-content:center;min-height:56px;margin-top:18px;padding:12px 20px;border:1.5px solid #161616;border-radius:14px;background:#161616;color:#fff;font-size:18px;font-weight:600;text-align:center;text-decoration:none}
.btn.second{background:#fff;color:#161616}
.btn:active{opacity:.85}
.btn[hidden]{display:none}
a:focus-visible{outline:3px solid #E62E8A;outline-offset:3px}
header a:focus-visible{outline-color:#fff}
footer{padding:20px 0 calc(28px + env(safe-area-inset-bottom));background:#fdedf5;color:#5c5c5c;font-size:14px}
</style>
</head>
<body>
<header><div class="in">
<div class="top"><img src="/guest/prize-logo-white.svg" width="92" height="58" alt="Prize by Radisson"><nav aria-label="${e(t.languages)}">${languageLinks}</nav></div>
<h1>${e(t.title)}</h1>
<p>${e(t.lead)}</p>
</div></header>
<main class="in">
<section>
<h2>${e(t.reviewTitle)}</h2>
<p>${e(t.reviewBody)}</p>
<a class="btn" id="booking" data-kind="BOOKING_CLICK" href="${e(defaults.bookingReviewUrl)}">${e(t.booking)}</a>
<p class="note">${e(t.bookingNote)}</p>
<a class="btn second" id="google" data-kind="GOOGLE_CLICK" href="${e(defaults.googleReviewUrl || '#')}"${defaults.googleReviewUrl ? '' : ' hidden'}>${e(t.google)}</a>
</section>
<section>
<h2>${e(t.helpTitle)}</h2>
<p>${e(t.helpBody)}</p>
<a class="btn second" id="contact" data-kind="CONTACT_CLICK" href="${e(mailto(defaults.contactEmail, t.mailSubject))}">${e(t.help)}</a>
</section>
</main>
<footer><div class="in">Prize by Radisson, Bern City<br>${e(t.privacy)}</div></footer>
<script>
(function(){
var c=${scriptJson({ api: opts.apiBase, slug, language, subject: t.mailSubject })};
var url=c.api+'/public/review-qr/'+(c.slug||'-');
var staff=false;
try{staff=!!localStorage.getItem('accessToken')}catch(e){}
// Once per visit and kind, so that reloading or changing the language does not count again.
function count(kind){
  if(staff||!c.slug)return;
  var key='q:'+c.slug+':'+kind;
  try{if(sessionStorage.getItem(key))return;sessionStorage.setItem(key,'1')}catch(e){}
  fetch(url+'/events',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({kind:kind,language:c.language}),keepalive:true}).catch(function(){});
}
count('SCAN');
document.querySelectorAll('[data-kind]').forEach(function(a){a.addEventListener('click',function(){count(a.getAttribute('data-kind'))})});
fetch(url).then(function(r){return r.ok?r.json():null}).then(function(i){
  if(!i)return;
  function link(id,href){if(/^https:\\/\\//.test(href||'')){var a=document.getElementById(id);a.href=href;a.hidden=false}}
  link('booking',i.bookingReviewUrl);
  link('google',i.googleReviewUrl);
  if(i.contactEmail)document.getElementById('contact').href='mailto:'+i.contactEmail+'?subject='+encodeURIComponent(c.subject);
}).catch(function(){});
})();
</script>
</body>
</html>
`;
}
