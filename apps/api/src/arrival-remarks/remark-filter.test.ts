import test from 'node:test';
import assert from 'node:assert/strict';
import { findHrsBillingAddress, parseHrsAddressLine } from '@housekeeping/shared';
import { filterRemarks, splitRemarksText, type RemarkFindings } from './remark-filter';

// Every text here is invented; the wording of the automatic parts is the agencies' own.
function run(agencyText: string | null, extra: { remarks?: string; client?: string; names?: string[] } = {}): RemarkFindings {
  return filterRemarks({
    agencyText,
    remarksText: extra.remarks ?? null,
    clientName: extra.client ?? 'BOOKING.COM',
    guestNames: extra.names ?? ['Muster Anna'],
  });
}
const NOTHING: RemarkFindings = { lateArrival: null, roomsTogether: false, earlyCheckIn: false, guestText: null, hotelText: null };

test('automatic agency texts leave nothing', () => {
  const texts = [
    'Genius booking;Non-Smoking;ChildAges:7',
    'You have received a virtual credit card for this reservation.You may charge it as of 2026-05-01.;Genius booking',
    'You have received a virtual credit card for this reservation.You may cha',
    "I'm traveling for business and I might use a business credit card.;Non-Smo",
    'This guest has requested a receipt for their stay.;Genius booking;Non-Smoking',
    'EFR,20% - Limited Time Deal - May 2026',
    'EFR,HQ Mobile App Offer-Members',
    'P:Diamond member 5% off(CHF 9.50);VCC Amount: CHF 180.00, paid by Trip.com(EML: vcc@example.com);Please charge VCC between 2026-05-01 14:00 - 2026-05-03 12:00 (local time);Quiet room preferred,Away from elevator',
    'travel purpose=business|prizeotel ist ein bargeldloses Hotel.',
    'Check Connectivity comments',
    '1 King Bed',
    '1 cama king-size;Non-Smoking',
    'LargeBed, NonSmoke, QuietRoom AdditionalNotes: .',
    'need non-smoking roomLI/MEI,WANG/HAO',
    '- OAKY Remark: Early check-in has been booked by Oaky.',
  ];
  for (const text of texts) assert.deepEqual(run(text), NOTHING, text);
});

test('a guest wish survives between automatic texts', () => {
  assert.equal(run('Genius booking;Haben Sie ein Babybett?;Non-Smoking').guestText, 'Haben Sie ein Babybett?');
  assert.equal(run("Hello, we're bringing our small dog with us.;Genius booking").guestText, "Hello, we're bringing our small dog with us.");
  assert.equal(run('Fish &amp; nuts allergy').guestText, 'Fish & nuts allergy');
});

test('greetings, thanks and the own name are no wish', () => {
  for (const text of ['Guten Tag', 'Vielen herzlichen Dank.', 'Mit freundlichen Gr u ssen', 'Merci beaucoup et bonne soir e e !', 'Many thanks & Best regards', 'Anna Muster', 'Buenos d i as.'])
    assert.equal(run(text).guestText, null, text);
});

test('late arrival: from 22:00 and after midnight, not in the afternoon', () => {
  assert.equal(run('Approximate time of arrival: between 23:00 and 00:00 hours').lateArrival, '23:00–00:00');
  assert.equal(run('Approximate time of arrival: between 00:00 and 01:00 hours the next day;Genius booking').lateArrival, '00:00–01:00 (nach Mitternacht)');
  assert.equal(run('Approximate time of arrival: between 15:00 and 16:00').lateArrival, null);
  assert.equal(run('Approximate time of arrival: between 15:00 and 16:00').guestText, null);
  // Several rooms: the latest one counts.
  assert.equal(run('Approximate time of arrival: between 18:00 and 19:00;Approximate time of arrival: between 22:00 and 23:00').lateArrival, '22:00–23:00');
});

test('rooms together and early check-in need no AI', () => {
  assert.deepEqual(run('This guest would like the rooms in this booking to be close together if possible.;Genius booking'), { ...NOTHING, roomsTogether: true });
  assert.deepEqual(run('Please ensure early check-in if possible.'), { ...NOTHING, earlyCheckIn: true });
});

test('parking wishes go nowhere', () => {
  for (const text of [
    'Haben Sie Parkpl a tze?;Genius booking',
    'Guten Tag, kann ich einen Parkplatz reservieren?',
    'We need a parking spot for our car. Is it free?',
    'Falls Tiefgarage: mindest Hoehe 2m',
    'Is there a recharge station nearby?',
    'Viajo en coche y necesito parking.',
    'Wir kommen mit dem Auto und brauchen einen Parkplatz',
    'Est il possible de réserver une place de parking ?',
    'Kann ich mein Auto schon um 12 Uhr in die Garage stellen?',
  ])
    assert.equal(run(text).guestText, null, text);
});

test('another wish next to a parking wish stays', () => {
  assert.equal(run('Wir brauchen einen Parkplatz und ein Babybett.').guestText, 'ein Babybett.');
  assert.match(run('Parkplatz nahe am Eingang wegen Gehbehinderung').guestText ?? '', /Gehbehinderung/);
  assert.equal(run('Parkplatz ben o tigt. Ein ruhiges Zimmer bitte.').guestText, 'Ein ruhiges Zimmer bitte.');
});

test('who pays the parking is no parking wish', () => {
  const text = 'Besonderheit: Falls Parkgebühren oder Kurtaxe anfallen, werden auch diese Kosten übernommen';
  assert.equal(run(text).guestText, text);
});

test('hotel notes: GEN stays together, paid extras and member benefits go', () => {
  assert.equal(run(null, { remarks: 'MAIN: Get "Ignore" from the channel\nGEN: KU U+F\nNicht No-Show laufen lassen !!!' }).hotelText, 'KU U+F\nNicht No-Show laufen lassen !!!');
  assert.equal(run(null, { remarks: 'GEN: Premium member: free water\nVIP member: late check-out' }).hotelText, null);
  assert.equal(run(null, { remarks: 'MAIN: Purchased Early check-in for guest with reservation code AB12\nQuantity: 1, price: 20.00' }).hotelText, null);
});

test('the agency part of Remarks.Text is only used without TMS4CRemark', () => {
  assert.deepEqual(splitRemarksText('MAIN: a\nb\nTMS4C: c\nSZ: d\nGEN: e'), { main: 'a\nb\n', agency: 'c\nSZ: d\n', general: 'e\n' });
  assert.equal(run('Babybett bitte', { remarks: 'TMS4C: Babyb' }).guestText, 'Babybett bitte');
  assert.equal(run(null, { remarks: 'TMS4C: Babybett bitte;Genius booking' }).guestText, 'Babybett bitte');
});

test('HRS billing address: read into lines and kept away from the AI', () => {
  const line = 'Beispiel GmbH co Einkauf, Musterstrae 5, Bonn, Federal Republic of Germany, 53117';
  assert.deepEqual(parseHrsAddressLine(line)?.lines, ['Beispiel GmbH c/o Einkauf', 'Musterstraße 5', '53117 Bonn', 'Deutschland']);
  assert.equal(run(line, { client: 'HRS PAY GMBH' }).guestText, null);
  assert.deepEqual(parseHrsAddressLine('Beispiel AG, Musterweg 1, St. Gallen, Swiss Confederation Switzerland, 9000')?.lines, ['Beispiel AG', 'Musterweg 1', '9000 St. Gallen', 'Schweiz']);
  // Without a town, without a country, British postal code.
  assert.deepEqual(parseHrsAddressLine('Via Esempio 2, Swiss Confederation Switzerland, 6900')?.lines, ['Via Esempio 2', '6900', 'Schweiz']);
  assert.deepEqual(parseHrsAddressLine('Beispiel AG, Musterweg 1, Hamm, 59071', 'HRS PAY')?.lines, ['Beispiel AG', 'Musterweg 1', '59071 Hamm']);
  assert.deepEqual(parseHrsAddressLine('Sample Limited, Sample Lane, Sampleton, United Kingdom of Great Britain Northern Ireland, AB12CD')?.lines, ['Sample Limited', 'Sample Lane', 'AB12CD Sampleton', 'Grossbritannien']);
});

test('no address in normal remarks', () => {
  assert.equal(parseHrsAddressLine('Beispiel AG, Musterweg 1, Hamm, 59071', 'BOOKING.COM'), null);
  assert.equal(parseHrsAddressLine('Bitte ruhiges Zimmer, oberste Etage, Zimmer 512', 'HRS PAY'), null);
  assert.equal(findHrsBillingAddress('HRS Booking Process: 1\nCall HRS on 0800 123', 'HRS PAY'), null);
  assert.equal(findHrsBillingAddress(null), null);
  assert.equal(findHrsBillingAddress('HRS BookingProcess: 77\nBeispiel AG, Musterweg 1, Bern, Swiss Confederation Switzerland, 3011', 'HRS PAY')?.lines[2], '3011 Bern');
});
