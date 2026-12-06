#!/usr/bin/env node
/**
 * Darts & Durstig Liga – Einrichtung auf Knopfdruck
 *
 *   node scripts/setup.mjs          komplette Einrichtung (kann gefahrlos erneut gestartet werden)
 *   node scripts/setup.mjs deploy   nur neue Version der Website hochladen
 *   node scripts/setup.mjs spieler  weitere Logins anlegen
 *
 * Was passiert:
 *   1. Supabase: Projekt anlegen (Frankfurt), Datenbank-Schema einspielen, Selbst-Registrierung sperren,
 *      Admin-PIN setzen, Logins für alle Spieler anlegen, Spieler in die Liga eintragen
 *   2. Netlify: Website anlegen, App bauen und hochladen, optional eigene Domain verbinden
 *   3. Zugangsdaten als Text zum Weiterschicken speichern (zugangsdaten.txt)
 *
 * Gebraucht werden nur zwei persönliche Zugangsschlüssel (Tokens), die nirgends gespeichert werden.
 * Alternativ als Umgebungsvariablen: SUPABASE_ACCESS_TOKEN, NETLIFY_AUTH_TOKEN
 */
import { spawnSync } from 'node:child_process';
import { createHash, randomInt } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const CONFIG_FILE = join(ROOT, '.liga-setup.json');
const ACCESS_FILE = join(ROOT, 'zugangsdaten.txt');
const LOGIN_DOMAIN = 'ddliga.local';
const DEFAULT_PLAYERS = 'Jesse, Rudi, Malte, Fabi, Marcel, Marc, Simon, Louis, Kai, Kev, Dome';

// für Tests überschreibbar
const SUPABASE_API = process.env.LIGA_SUPABASE_API || 'https://api.supabase.com';
const SUPABASE_PROJECT_URL = process.env.LIGA_SUPABASE_PROJECT_URL || 'https://{ref}.supabase.co';
const NETLIFY_API = process.env.LIGA_NETLIFY_API || 'https://api.netlify.com';
const POLL_MS = Number(process.env.LIGA_POLL_MS || 5000);

/* ------------------------------------------------------------------ */
/* Ausgabe & Eingabe                                                   */
/* ------------------------------------------------------------------ */

const c = (code) => (s) => (process.stdout.isTTY ? `\x1b[${code}m${s}\x1b[0m` : s);
const green = c(32), gold = c(33), red = c(31), dim = c(2), bold = c(1);
const step = (n, t) => console.log(`\n${gold(`━━ ${n} ━━`)} ${bold(t)}`);
const ok = (t) => console.log(`  ${green('✔')} ${t}`);
const info = (t) => console.log(`  ${dim(t)}`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: !!process.stdin.isTTY });
const lines = rl[Symbol.asyncIterator]();
let muted = false;
const origWrite = rl._writeToOutput?.bind(rl);
if (origWrite) rl._writeToOutput = (s) => { if (!muted) origWrite(s); };

async function ask(question, { def = '', hidden = false } = {}) {
  const hint = def ? dim(` [Enter = ${def}]`) : '';
  process.stdout.write(`  ${gold('?')} ${question}${hint}: `);
  muted = hidden && !!process.stdin.isTTY;
  const { value, done } = await lines.next();
  muted = false;
  if (hidden && process.stdin.isTTY) process.stdout.write('\n');
  if (done) throw new Error('Eingabe beendet');
  return (value ?? '').trim() || def;
}
async function yes(question, def = true) {
  const a = (await ask(`${question} (j/n)`, { def: def ? 'j' : 'n' })).toLowerCase();
  return a.startsWith('j') || a.startsWith('y');
}

/* ------------------------------------------------------------------ */
/* Hilfsfunktionen                                                     */
/* ------------------------------------------------------------------ */

const loadConfig = () => (existsSync(CONFIG_FILE) ? JSON.parse(readFileSync(CONFIG_FILE, 'utf8')) : {});
const saveConfig = (cfg) => writeFileSync(CONFIG_FILE, JSON.stringify(cfg, null, 2) + '\n');

async function api(base, token, method, path, body, { raw = false, headers = {}, okStatus = [] } = {}) {
  let res;
  for (let attempt = 0; ; attempt++) {
    try {
      res = await fetch(base + path, {
        method,
        headers: {
          // neue Supabase-Schlüssel (sb_secret_…) nur im apikey-Header, alte JWT-Schlüssel auch als Bearer
          ...(token && !token.startsWith('sb_') ? { Authorization: `Bearer ${token}` } : {}),
          ...(body !== undefined && !raw ? { 'Content-Type': 'application/json' } : {}),
          ...headers,
        },
        body: body === undefined ? undefined : raw ? body : JSON.stringify(body),
      });
      break;
    } catch (e) {
      // Verbindung abgerissen (z. B. nach langem Build) -> kurz warten und nochmal
      if (attempt >= 3) throw e;
      await sleep(1000 * (attempt + 1));
    }
  }
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  if (!res.ok && !okStatus.includes(res.status)) {
    const msg = typeof data === 'object' && data ? data.message || data.msg || data.error_description || data.error || JSON.stringify(data) : text;
    const err = new Error(`${method} ${path} → ${res.status}: ${msg}`);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return { status: res.status, data };
}

/** Benutzername aus dem Anzeigenamen: klein, ohne Leerzeichen/Umlaute */
export function username(name) {
  return name
    .trim()
    .toLowerCase()
    .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
    .normalize('NFKD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9._-]+/g, '');
}

const WORDS = ['triple', 'bull', 'doppel', 'pfeil', 'oche', 'checkout', 'madhouse', 'tonne', 'shanghai', 'flight', 'barrel', 'treble', 'kneipe', 'durst', 'tresen', 'pils'];
const password = () => `${WORDS[randomInt(WORDS.length)]}-${WORDS[randomInt(WORDS.length)]}-${randomInt(10, 100)}`;
const randomSuffix = () => Math.random().toString(36).slice(2, 6);

function run(cmd, args, env = {}) {
  const r = spawnSync(cmd, args, { cwd: ROOT, stdio: 'inherit', shell: process.platform === 'win32', env: { ...process.env, ...env } });
  if (r.status !== 0) throw new Error(`"${cmd} ${args.join(' ')}" ist fehlgeschlagen`);
}

function listFiles(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...listFiles(p));
    else out.push(p);
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Supabase                                                            */
/* ------------------------------------------------------------------ */

async function setupSupabase(cfg, token) {
  const sb = (method, path, body, opts) => api(SUPABASE_API, token, method, path, body, opts);
  step('1/4', 'Supabase – Datenbank & Logins');

  // Projekt finden oder anlegen
  if (cfg.supabase?.ref) {
    try {
      await sb('GET', `/v1/projects/${cfg.supabase.ref}`);
      ok(`Projekt vorhanden: ${cfg.supabase.ref}`);
    } catch (e) {
      if (e.status !== 404) throw e;
      info('Gespeichertes Projekt existiert nicht mehr – lege ein neues an.');
      delete cfg.supabase;
    }
  }
  if (!cfg.supabase?.ref) {
    const { data: orgs } = await sb('GET', '/v1/organizations');
    if (!orgs?.length) throw new Error('Kein Supabase-Konto/Organisation gefunden. Bitte einmal auf supabase.com anmelden und eine Organisation anlegen.');
    let org = orgs[0];
    if (orgs.length > 1) {
      orgs.forEach((o, i) => info(`${i + 1}) ${o.name}`));
      org = orgs[Math.max(0, Math.min(orgs.length - 1, Number(await ask('Welche Organisation?', { def: '1' })) - 1))];
    }
    const name = await ask('Name des Supabase-Projekts', { def: 'darts-durstig-liga' });
    const body = { name, organization_id: org.id, region: 'eu-central-1', db_pass: `${password()}-${password()}` };
    let created;
    try {
      created = (await sb('POST', '/v1/projects', body)).data;
    } catch (e) {
      if (e.status === 400 && /slug/i.test(e.message) && org.slug) {
        created = (await sb('POST', '/v1/projects', { ...body, organization_id: undefined, organization_slug: org.slug })).data;
      } else if (/limit|maximum|free/i.test(e.message)) {
        throw new Error(`${e.message}\n    Im kostenlosen Tarif sind nur 2 aktive Projekte erlaubt. Bitte ein altes Projekt pausieren/löschen und erneut starten.`);
      } else throw e;
    }
    cfg.supabase = { ref: created.id || created.ref, name };
    saveConfig(cfg);
    ok(`Projekt angelegt: ${name} (Frankfurt)`);
  }
  const ref = cfg.supabase.ref;

  // warten, bis die Datenbank läuft
  process.stdout.write(`  ${dim('Warte, bis die Datenbank bereit ist (dauert beim ersten Mal 1–3 Minuten)')}`);
  for (let i = 0; ; i++) {
    const { data } = await sb('GET', `/v1/projects/${ref}`);
    if (data?.status === 'ACTIVE_HEALTHY') break;
    if (data?.status === 'INACTIVE' || data?.status === 'PAUSED') throw new Error('Das Supabase-Projekt ist pausiert. Bitte im Dashboard „Restore project“ klicken und erneut starten.');
    if (i > 120) throw new Error('Supabase-Projekt wurde nicht rechtzeitig bereit. Bitte später erneut starten.');
    process.stdout.write('.');
    await sleep(POLL_MS);
  }
  process.stdout.write('\n');
  ok('Datenbank läuft');

  const sql = async (query) => {
    for (let i = 0; ; i++) {
      try {
        return (await sb('POST', `/v1/projects/${ref}/database/query`, { query })).data;
      } catch (e) {
        if (i >= 5 || (e.status && e.status < 500 && e.status !== 404 && e.status !== 408)) throw e;
        await sleep(POLL_MS);
      }
    }
  };

  await sql(readFileSync(join(ROOT, 'supabase', 'schema.sql'), 'utf8'));
  ok('Datenbank-Schema eingespielt (Tabellen, Sicherheitsregeln, Echtzeit)');

  await sb('PATCH', `/v1/projects/${ref}/config/auth`, { disable_signup: true });
  ok('Selbst-Registrierung gesperrt – nur angelegte Logins kommen rein');

  // Schlüssel
  const { data: keys } = await sb('GET', `/v1/projects/${ref}/api-keys?reveal=true`);
  const pick = (names) => keys.find((k) => names.includes(k.name) || names.includes(k.type))?.api_key;
  const anonKey = pick(['anon', 'publishable']);
  const serviceKey = pick(['service_role', 'secret']);
  if (!anonKey || !serviceKey) throw new Error('API-Schlüssel des Projekts nicht gefunden.');
  const url = SUPABASE_PROJECT_URL.replace('{ref}', ref);
  cfg.supabase = { ...cfg.supabase, url, anonKey };
  saveConfig(cfg);

  // Admin-PIN
  if (!cfg.pinSet) {
    let pin = await ask('Admin-PIN (4 Ziffern) zum Eintragen der Ergebnisse', { def: '1800' });
    while (!/^\d{4}$/.test(pin)) pin = await ask('Bitte genau 4 Ziffern', { def: '1800' });
    await sql(`update public.league_admin set pin = '${pin}' where id = 1;`);
    cfg.pinSet = true;
    cfg.pin = pin;
    saveConfig(cfg);
    ok(`Admin-PIN gesetzt: ${pin}`);
  } else ok('Admin-PIN bereits gesetzt (ändern geht in der App unter Admin)');

  return { ref, url, anonKey, serviceKey, sql };
}

async function createLogins(cfg, sbx, names) {
  const auth = (method, path, body, opts) =>
    api(sbx.url, sbx.serviceKey, method, `/auth/v1${path}`, body, { ...opts, headers: { apikey: sbx.serviceKey } });
  const created = [];
  for (const name of names) {
    const user = username(name);
    if (!user) continue;
    const pw = password();
    const { status, data } = await auth('POST', '/admin/users', { email: `${user}@${LOGIN_DOMAIN}`, password: pw, email_confirm: true, user_metadata: { name } }, { okStatus: [400, 409, 422] });
    if (status >= 400) {
      const msg = JSON.stringify(data ?? '');
      if (/already|exists|registered/i.test(msg)) {
        info(`${name}: Login „${user}“ gibt es schon – Passwort bleibt unverändert`);
        created.push({ name, user, pw: null });
        continue;
      }
      throw new Error(`Login für ${name} konnte nicht angelegt werden: ${msg}`);
    }
    ok(`Login angelegt: ${name} → Benutzername „${user}“`);
    created.push({ name, user, pw });
  }
  return created;
}

async function seedPlayers(sbx, names) {
  const rows = await sbx.sql(`select count(*)::int as n from public.league_state where id = 'main';`);
  const exists = Array.isArray(rows) && rows[0] && Number(rows[0].n) > 0;
  if (exists) {
    info('Liga-Daten sind schon vorhanden – Spielerliste bleibt wie sie ist (neue Spieler in der App unter Admin anlegen).');
    return;
  }
  const now = new Date().toISOString();
  const state = {
    version: 1,
    players: names.map((name, i) => ({ id: `p${i + 1}-${randomSuffix()}`, name: name.trim(), createdAt: now })),
    seasonStarted: false,
    matchdays: [],
    updatedAt: Date.now(),
  };
  const json = JSON.stringify(state);
  if (json.includes('$liga$')) throw new Error('Ungültiger Spielername');
  await sbx.sql(`insert into public.league_state (id, data) values ('main', $liga$${json}$liga$::jsonb) on conflict (id) do nothing;`);
  ok(`${names.length} Spieler in die Liga eingetragen`);
}

/* ------------------------------------------------------------------ */
/* Netlify                                                             */
/* ------------------------------------------------------------------ */

const HEADERS_FILE = `/sw.js
  Cache-Control: no-cache
/index.html
  Cache-Control: no-cache
/*
  X-Frame-Options: DENY
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
`;

function build(cfg) {
  if (!existsSync(join(ROOT, 'node_modules'))) {
    info('Installiere Programmteile (einmalig, ca. 1 Minute) …');
    run('npm', ['install', '--no-audit', '--no-fund']);
  }
  info('Baue die App …');
  run('npm', ['run', 'build'], { VITE_SUPABASE_URL: cfg.supabase.url, VITE_SUPABASE_ANON_KEY: cfg.supabase.anonKey });
  writeFileSync(join(ROOT, 'dist', '_headers'), HEADERS_FILE);
  ok('App gebaut');
}

async function deploy(cfg, token) {
  const nf = (method, path, body, opts) => api(NETLIFY_API, token, method, path, body, opts);
  const dist = join(ROOT, 'dist');
  const files = {};
  const byHash = new Map();
  for (const f of listFiles(dist)) {
    const rel = '/' + relative(dist, f).split(sep).join('/');
    const hash = createHash('sha1').update(readFileSync(f)).digest('hex');
    files[rel] = hash;
    byHash.set(hash, [...(byHash.get(hash) ?? []), rel]);
  }
  const { data: d } = await nf('POST', `/api/v1/sites/${cfg.netlify.siteId}/deploys`, { files });
  const required = new Set(d.required ?? []);
  let n = 0;
  for (const hash of required) {
    for (const rel of byHash.get(hash) ?? []) {
      const path = rel.split('/').map(encodeURIComponent).join('/');
      await nf('PUT', `/api/v1/deploys/${d.id}/files${path}`, readFileSync(join(dist, ...rel.slice(1).split('/'))), {
        raw: true,
        headers: { 'Content-Type': 'application/octet-stream' },
      });
      n++;
    }
  }
  info(`${n} Dateien hochgeladen`);
  for (let i = 0; ; i++) {
    const { data } = await nf('GET', `/api/v1/deploys/${d.id}`);
    if (data.state === 'ready') break;
    if (data.state === 'error') throw new Error(`Netlify meldet einen Fehler: ${data.error_message || 'unbekannt'}`);
    if (i > 60) throw new Error('Upload wurde nicht rechtzeitig fertig.');
    await sleep(Math.min(POLL_MS, 2000));
  }
  ok('Website ist online');
}

async function setupNetlify(cfg, token) {
  const nf = (method, path, body, opts) => api(NETLIFY_API, token, method, path, body, opts);
  step('2/4', 'Netlify – Website');
  if (cfg.netlify?.siteId) {
    try {
      const { data } = await nf('GET', `/api/v1/sites/${cfg.netlify.siteId}`);
      cfg.netlify.url = data.ssl_url || data.url;
      ok(`Website vorhanden: ${cfg.netlify.url}`);
    } catch (e) {
      if (e.status !== 404) throw e;
      delete cfg.netlify;
    }
  }
  if (!cfg.netlify?.siteId) {
    const base = username(await ask('Wunsch-Adresse (wird zu NAME.netlify.app)', { def: 'darts-durstig-liga' })).replace(/[._]/g, '-') || 'darts-durstig-liga';
    let name = base;
    let site;
    for (let i = 0; i < 4 && !site; i++) {
      try {
        site = (await nf('POST', '/api/v1/sites', { name })).data;
      } catch (e) {
        if (e.status !== 422) throw e;
        info(`„${name}“ ist schon vergeben …`);
        name = `${base}-${randomSuffix()}`;
      }
    }
    if (!site) throw new Error('Konnte keine freie Netlify-Adresse finden.');
    cfg.netlify = { siteId: site.id, name: site.name, url: site.ssl_url || site.url };
    saveConfig(cfg);
    ok(`Website angelegt: ${cfg.netlify.url}`);
  }
  build(cfg);
  await deploy(cfg, token);
  await checkVisitorAccess(cfg, token);
}

/** Netlify schützt neue Seiten teils mit „Netlify team login“ – dann sehen Mitspieler nur die Netlify-Anmeldung */
async function checkVisitorAccess(cfg, token) {
  try {
    const { data } = await api(NETLIFY_API, token, 'GET', `/api/v1/sites/${cfg.netlify.siteId}`);
    if ((data?.sso_login && data?.sso_login_context === 'all') || data?.has_password) {
      console.log(`
  ${red('!')} ${bold('Netlify sperrt die Website gerade für alle, die nicht in deinem Netlify-Team sind.')}
    Bitte einmal abschalten: app.netlify.com → Website „${cfg.netlify.name}“ → Site configuration →
    Access & security → Visitor access → Site protection → „Netlify team login“ aus
    (oder nur für „Non-production deploys“). Der Liga-Login schützt die Daten weiterhin.`);
    }
  } catch {
    /* nur ein Hinweis */
  }
}

async function setupDomain(cfg, token) {
  const nf = (method, path, body, opts) => api(NETLIFY_API, token, method, path, body, opts);
  step('3/4', 'Eigene Domain (optional)');
  const def = cfg.domain || '';
  const domain = (await ask('Eigene Domain, z. B. darts-durstig.de (leer lassen = überspringen)', { def })).toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/.*$/, '');
  if (!domain) {
    info('Übersprungen – kann jederzeit durch erneutes Starten nachgeholt werden.');
    return;
  }
  await nf('PATCH', `/api/v1/sites/${cfg.netlify.siteId}`, { custom_domain: domain, domain_aliases: [`www.${domain}`] });
  cfg.domain = domain;
  saveConfig(cfg);
  ok(`Domain ${domain} mit der Website verbunden`);
  console.log(`
  ${bold('Jetzt beim Domain-Anbieter (IONOS, Strato, …) diese zwei DNS-Einträge setzen:')}
    Typ ${gold('A')}      Name ${gold('@')}     Wert ${gold('75.2.60.5')}
    Typ ${gold('CNAME')}  Name ${gold('www')}   Wert ${gold(`${cfg.netlify.name}.netlify.app`)}
  ${dim('Danach kümmert sich Netlify selbst um das HTTPS-Zertifikat (kann bis zu 1 Stunde dauern).')}`);
}

/* ------------------------------------------------------------------ */
/* Zugangsdaten                                                        */
/* ------------------------------------------------------------------ */

function writeAccess(cfg, logins) {
  step('4/4', 'Zugangsdaten');
  const site = cfg.domain ? `https://${cfg.domain}` : cfg.netlify.url;
  const L = [];
  L.push('🎯 *Darts & Durstig Liga* ist online!');
  L.push(`👉 ${site}`);
  L.push('');
  L.push('Einloggen mit Benutzername + Passwort (Passwort kann jeder oben rechts beim Personen-Symbol ändern):');
  for (const l of logins) L.push(`• ${l.name}: Benutzer *${l.user}* · Passwort ${l.pw ? `*${l.pw}*` : '(unverändert)'}`);
  L.push('');
  L.push('Tipp: Seite im Handy-Browser öffnen → „Zum Home-Bildschirm“ → läuft wie eine App.');
  const text = L.join('\n');
  const prev = existsSync(ACCESS_FILE) ? readFileSync(ACCESS_FILE, 'utf8') + '\n\n----------------------------------------\n\n' : '';
  writeFileSync(ACCESS_FILE, prev + text + '\n');
  console.log('\n' + text.split('\n').map((l) => '  ' + l).join('\n'));
  ok(`Gespeichert in ${relative(process.cwd(), ACCESS_FILE) || ACCESS_FILE} – einzeln oder in die Gruppe schicken, danach am besten löschen.`);
  if (cfg.pin) info(`Admin-PIN zum Eintragen der Ergebnisse: ${cfg.pin} (nur an Leute geben, die eintragen dürfen)`);
}

/* ------------------------------------------------------------------ */
/* Ablauf                                                              */
/* ------------------------------------------------------------------ */

async function getTokens(needSupabase, needNetlify) {
  let sbToken = process.env.SUPABASE_ACCESS_TOKEN || '';
  let nfToken = process.env.NETLIFY_AUTH_TOKEN || '';
  if (needSupabase && !sbToken) {
    console.log(`\n  ${bold('Supabase-Zugangsschlüssel')} – kostenloses Konto auf supabase.com, dann:`);
    info('https://supabase.com/dashboard/account/tokens → „Generate new token“ → kopieren');
    sbToken = await ask('Supabase-Token einfügen', { hidden: true });
  }
  if (needNetlify && !nfToken) {
    console.log(`\n  ${bold('Netlify-Zugangsschlüssel')} – kostenloses Konto auf netlify.com, dann:`);
    info('https://app.netlify.com/user/applications#personal-access-tokens → „New access token“ → kopieren');
    nfToken = await ask('Netlify-Token einfügen', { hidden: true });
  }
  if ((needSupabase && !sbToken) || (needNetlify && !nfToken)) throw new Error('Ohne Zugangsschlüssel geht es leider nicht.');
  return { sbToken, nfToken };
}

async function main() {
  const mode = (process.argv[2] || 'setup').toLowerCase();
  const major = Number(process.versions.node.split('.')[0]);
  if (major < 18) throw new Error(`Node.js ${process.versions.node} ist zu alt – bitte Node 20 (LTS) von nodejs.org installieren.`);
  console.log(`\n  ${gold('🎯 Darts & Durstig Liga')} ${bold('– Einrichtung')}\n`);
  const cfg = loadConfig();

  if (mode === 'deploy') {
    if (!cfg.netlify?.siteId || !cfg.supabase?.url) throw new Error('Noch nicht eingerichtet – bitte zuerst ohne „deploy“ starten.');
    const { nfToken } = await getTokens(false, true);
    step('1/1', 'Neue Version hochladen');
    build(cfg);
    await deploy(cfg, nfToken);
    console.log(`\n  ${green('Fertig!')} ${cfg.domain ? `https://${cfg.domain}` : cfg.netlify.url}\n`);
    return;
  }

  if (mode === 'spieler') {
    if (!cfg.supabase?.ref) throw new Error('Noch nicht eingerichtet – bitte zuerst ohne „spieler“ starten.');
    const { sbToken } = await getTokens(true, false);
    const sbx = await setupSupabase(cfg, sbToken);
    const names = (await ask('Neue Spieler (mit Komma getrennt)')).split(',').map((s) => s.trim()).filter(Boolean);
    const logins = await createLogins(cfg, sbx, names);
    info('Die Spieler selbst bitte in der App unter Admin → Spieler hinzufügen.');
    if (cfg.netlify) writeAccess(cfg, logins);
    return;
  }

  console.log('  Dieses Programm richtet alles ein: Datenbank, Logins für alle Spieler und die Website.');
  console.log('  Du brauchst ein kostenloses Konto bei supabase.com und bei netlify.com (Anmeldung z. B. mit GitHub).');
  console.log(dim('  Es kann jederzeit erneut gestartet werden – Vorhandenes wird erkannt und nicht doppelt angelegt.'));
  const { sbToken, nfToken } = await getTokens(true, true);

  const sbx = await setupSupabase(cfg, sbToken);
  const names = (cfg.players && !(await yes(`Spielerliste ändern? (aktuell: ${cfg.players.join(', ')})`, false))
    ? cfg.players
    : (await ask('Spieler (mit Komma getrennt)', { def: cfg.players?.join(', ') || DEFAULT_PLAYERS })).split(',').map((s) => s.trim()).filter(Boolean));
  const dup = names.map(username).find((u, i, a) => a.indexOf(u) !== i);
  if (dup) throw new Error(`Benutzername „${dup}“ kommt doppelt vor – bitte Namen unterscheidbar machen.`);
  cfg.players = names;
  saveConfig(cfg);
  const logins = await createLogins(cfg, sbx, names);
  await seedPlayers(sbx, names);

  writeFileSync(join(ROOT, '.env.local'), `VITE_SUPABASE_URL=${sbx.url}\nVITE_SUPABASE_ANON_KEY=${sbx.anonKey}\n`);
  await setupNetlify(cfg, nfToken);
  await setupDomain(cfg, nfToken);
  writeAccess(cfg, logins);
  console.log(`
  ${green(bold('Fertig! Die Liga ist online.'))}
  ${dim('Neue Version der App hochladen:')}  npm run deploy
  ${dim('Weitere Logins anlegen:')}         npm run spieler
`);
}

main()
  .catch((e) => {
    const cause = e.cause ? ` (${e.cause.code || e.cause.message || e.cause})` : '';
    console.error(`\n  ${red('✘ Abgebrochen:')} ${e.message}${cause}\n`);
    if (/fetch failed/.test(e.message)) console.error(dim('  Keine Verbindung – Internet prüfen und einfach erneut starten, Fertiges wird übersprungen.\n'));
    process.exitCode = 1;
  })
  .finally(() => rl.close());
