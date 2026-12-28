#!/usr/bin/env node
/**
 * Puts together the contents of the USB stick that sets up a print computer, in a folder.
 * schreiben.ps1 then copies that folder to the stick. This program touches no drive.
 *
 *   node bauen.mjs --debian <unpacked netinst image> --out <new folder> --locked <file> --password-file <file> [--connection <druck-pc.json>] [--server <address>]
 *
 * --locked: file with the numbers of the computers and disks the stick must never install
 *   on, one per line; the first one is the UUID of the computer it is made on.
 * --connection: the file with the code the computer connects with. Without it, it has to be
 *   downloaded from the page «Drucker» and copied onto the stick.
 * --password-file: gets the password for repairs at the print computer. Only its hash goes on the stick.
 */
import { spawnSync } from 'node:child_process';
import { randomInt } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const { values } = parseArgs({
  options: {
    debian: { type: 'string' },
    out: { type: 'string' },
    locked: { type: 'string' },
    'password-file': { type: 'string' },
    connection: { type: 'string' },
    server: { type: 'string', default: 'https://prizebern.com/api/v1' },
  },
});
const { debian, out, server } = values;
for (const name of ['debian', 'out', 'locked', 'password-file']) if (!values[name]) throw new Error(`--${name} is missing`);
if (existsSync(out)) throw new Error(`${out} is already there`);
if (!existsSync(path.join(debian, 'install.amd/vmlinuz'))) throw new Error(`${debian} is not an unpacked Debian image`);

const locked = readFileSync(values.locked, 'utf8').split(/\r?\n/).map((line) => line.trim().toLowerCase()).filter(Boolean);
if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(locked[0] ?? '')) throw new Error('The first locked number must be the UUID of this computer');
const connection = values.connection && JSON.parse(readFileSync(values.connection, 'utf8'));
if (connection && (connection.server !== server || !connection.code)) throw new Error('The connection file does not fit');
if (locked.length < 2) throw new Error('No disk of this computer in the locked list');

/** Unix line endings, whatever the checkout has. */
const text = (file) => readFileSync(path.join(HERE, file), 'utf8').replaceAll('\r\n', '\n');
const write = (file, content) => {
  mkdirSync(path.dirname(path.join(out, file)), { recursive: true });
  writeFileSync(path.join(out, file), content);
};

// Debian, without what only its other start ways, readers and a graphical installer need.
const LEAVE_OUT = /^(doc|pics|css|isolinux|install|README.*|md5sum\.txt|install\.amd\/(gtk|xen)|boot\/grub\/(efi\.img|theme))(\/|$)/;
cpSync(debian, out, { recursive: true, filter: (from) => !LEAVE_OUT.test(path.relative(debian, from).replaceAll('\\', '/')) });

const LETTERS = 'abcdefghjkmnpqrstuvwxyz23456789';
const password = Array.from({ length: 16 }, () => LETTERS[randomInt(LETTERS.length)]).join('');
const openssl = spawnSync('openssl', ['passwd', '-6', '-stdin'], { input: password, encoding: 'utf8' });
const hash = openssl.stdout?.trim();
if (!/^\$6\$/.test(hash ?? '')) throw new Error(`openssl: ${openssl.error?.message ?? openssl.stderr}`);
writeFileSync(
  values['password-file'],
  `Zugang zum Druck-PC, nur für Reparaturen direkt am Gerät\r\n\r\nBenutzer: druck\r\nPasswort: ${password}\r\n\r\nAm Druck-PC Ctrl+Alt+F2 drücken und anmelden. Ctrl+Alt+F1 geht zurück zur Anzeige.\r\n`,
);

write('boot/grub/grub.cfg', text('grub.cfg').replace('@SPERRE@', () => text('sperre.cfg').replace('@UUID@', locked[0])));
write('druck-pc/preseed.cfg', text('preseed.cfg').replace(/^(d-i passwd\/user-password-crypted password ).*$/m, (_, start) => start + hash));
write('druck-pc/gesperrt.txt', `${locked.join('\n')}\n`);
write('druck-pc/server.txt', `${server}\n`);
for (const file of ['sperre.sh', 'festplatte.sh', 'fertig.sh', 'meldung.sh', 'meldung.templates', 'setup.sh', 'prizebern-setup.service']) write(`druck-pc/${file}`, text(file));
for (const file of ['install.sh', 'agent.mjs', 'screen.mjs', 'screen.html', 'control.sh']) write(`druck-pc/${file}`, text(`../${file}`));
if (connection) write('druck-pc.json', `${JSON.stringify(connection, null, 2)}\n`);
const steps = [
  ...(connection ? [] : ['Auf prizebern.com unter Admin, Drucker, «Einrichten» die Verbindungsdatei herunterladen\r\n   und «druck-pc.json» hierher kopieren, neben diese Datei.']),
  'Netzwerkkabel und Drucker am Druck-PC anschliessen, Drucker einschalten.',
  'Stick einstecken, PC starten und im Startmenü (oft F12, F11, F9 oder Esc) den Stick wählen.',
  'Warten. Der PC startet am Schluss von selbst neu, richtet sich fertig ein und verbindet sich mit prizebern.com.',
];
write(
  'LIES MICH.txt',
  [
    'Dieser Stick richtet einen Druck-PC ein.',
    '',
    'ACHTUNG: Wer einen PC von diesem Stick startet, leert dessen Festplatte.',
    '',
    ...steps.map((step, i) => `${i + 1}. ${step}`),
    '',
    'Der Stick installiert nur einmal von selbst. Für einen weiteren PC im Startmenü «nochmals einrichten» wählen',
    'und vorher eine neue Verbindungsdatei auf den Stick kopieren.',
    '',
  ].join('\r\n'),
);
console.log(`Fertig: ${out}`);
