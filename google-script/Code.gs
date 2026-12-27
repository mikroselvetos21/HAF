/**
 * Φόρμα επικοινωνίας – Κατασκήνωση «ΘΑΒΩΡ»
 *
 * ΑΛΛΑΞΤΕ ΜΟΝΟ ΤΗΝ ΕΠΟΜΕΝΗ ΓΡΑΜΜΗ: γράψτε μέσα στα εισαγωγικά έναν κωδικό
 * (τουλάχιστον 10 χαρακτήρες). Τον ίδιο κωδικό θα βάζετε στη Διαχείριση του site
 * όταν αλλάζετε τα email των Αρχηγείων.
 */
const ADMIN_PASSWORD = 'ΓΡΑΨΤΕ-ΕΔΩ-ΤΟΝ-ΚΩΔΙΚΟ';


/* =====================================================================
   Από εδώ και κάτω δεν χρειάζεται να αλλάξετε τίποτα.
   ===================================================================== */

const VERSION = '1.7';
const SENDER_NAME = 'Κατασκήνωση ΘΑΒΩΡ · Φόρμα επικοινωνίας';
const LIMIT_PER_HOUR = 30;     // το πολύ τόσα μηνύματα συνολικά μέσα σε μία ώρα
const LIMIT_PER_SENDER = 5;    // το πολύ τόσα μηνύματα από το ίδιο email μέσα σε μία ώρα
const PERIODS = { agoria: 'Περίοδος αγοριών', koritsia: 'Περίοδος κοριτσιών', geniko: 'Γενική ερώτηση' };
const COLORS = { agoria: '#0b6a8a', koritsia: '#b0336a', geniko: '#5a6b2a' };
const PLACEHOLDER = 'ΓΡΑΨΤΕ-ΕΔΩ-ΤΟΝ-ΚΩΔΙΚΟ';
const UNVERIFIED_NOMAIL = 'Τα στοιχεία του αποστολέα δεν έχουν επαληθευτεί. Πριν δώσετε προσωπικά στοιχεία παιδιού, βεβαιωθείτε ότι μιλάτε με τον γονέα. Μην ανοίγετε συνδέσμους που δεν περιμένατε.';
const UNVERIFIED = 'Το email του αποστολέα δεν έχει επαληθευτεί. Πριν στείλετε προσωπικά στοιχεία παιδιού, βεβαιωθείτε ότι μιλάτε με τον γονέα. Μην ανοίγετε συνδέσμους που δεν περιμένατε.';

/**
 * Πατήστε «Εκτέλεση» σε αυτή τη συνάρτηση μία φορά, μετά την επικόλληση.
 * Ζητά τις άδειες της Google και στέλνει ένα δοκιμαστικό email στον εαυτό σας.
 */
function dokimi() {
  if (!passwordIsSet()) {
    throw new Error('Δεν έχετε αλλάξει τον κωδικό στη γραμμή ADMIN_PASSWORD (τουλάχιστον 10 χαρακτήρες). Αλλάξτε τον, πατήστε Αποθήκευση και ξανά Εκτέλεση.');
  }
  const me = Session.getEffectiveUser().getEmail();
  MailApp.sendEmail({
    to: me,
    name: SENDER_NAME,
    subject: 'Φόρμα ΘΑΒΩΡ: το script λειτουργεί',
    body: 'Αν βλέπετε αυτό το μήνυμα, το script έχει τις άδειες που χρειάζεται.\n' +
          'Συνεχίστε με το βήμα «Deploy» των οδηγιών.'
  });
  console.log('ΟΚ: στάλθηκε δοκιμαστικό μήνυμα στο ' + me +
              '. Υπόλοιπο μηνυμάτων για σήμερα: ' + MailApp.getRemainingDailyQuota());
}

/* Το site και η Διαχείριση στέλνουν εδώ (POST). */
function doPost(e) {
  let d;
  try {
    d = JSON.parse((e && e.postData && e.postData.contents) || '{}');
  } catch (x) {
    return out({ ok: false, error: 'bad_request' });
  }
  if (!d || typeof d !== 'object') return out({ ok: false, error: 'bad_request' });
  const action = String(d.action || 'send');
  try {
    if (action === 'send') return out(sendMessage(d));
    if (action === 'status' || action === 'set' || action === 'test') {
      const denied = checkPassword(d.password);
      if (denied) return out(denied);
      if (action === 'status') return out(status());
      if (action === 'set') return out(setRecipients(d));
      return out(testMessage(d));
    }
    return out({ ok: false, error: 'bad_action' });
  } catch (err) {
    console.error(err);
    return out({ ok: false, error: 'server' });
  }
}

/* Άνοιγμα της διεύθυνσης στον browser: απλώς δείχνει ότι το script λειτουργεί. */
function doGet() {
  return out({ ok: true, service: 'thavor-form', version: VERSION });
}

/* ---------- Μήνυμα από τη φόρμα του site ---------- */
function sendMessage(d) {
  // παγίδα για bots: το κρυφό πεδίο πρέπει να είναι κενό
  if ((d.botcheck && d.botcheck !== 'false') || d.website) return { ok: true };

  const f = {
    period: PERIODS[d.period] ? d.period : 'geniko',
    name: clean(d.name, 100),
    email: clean(d.email, 254).toLowerCase(),
    phone: clean(d.phone, 30),
    subject: clean(d.subject, 150),
    message: cleanText(d.message, 3000)
  };
  if (d.consent !== true) return { ok: false, error: 'consent' };
  if (f.name && f.name.length < 2) return { ok: false, error: 'name' };   // το ονοματεπώνυμο μπορεί να είναι προαιρετικό (ρύθμιση στη Διαχείριση)
  if (f.email && !emailOk(f.email)) return { ok: false, error: 'email' };   // το email μπορεί να είναι προαιρετικό ή κρυφό (ρύθμιση στη Διαχείριση)
  if (!f.email && /[\r\n]/.test(String(d.email || ''))) return { ok: false, error: 'email' };
  if (f.phone && !/^[+\d\s\-.()\/]{6,30}$/.test(f.phone)) return { ok: false, error: 'phone' };
  if (!f.message) return { ok: false, error: 'message' };

  const r = recipients();
  // «Όλα σε ένα email» (ρύθμιση στη Διαχείριση): to = 'b' ή 'g'· αλλιώς ανάλογα με την επιλογή του επισκέπτη
  let to = d.to === 'b' ? [r.b] : d.to === 'g' ? [r.g] :
           f.period === 'agoria' ? [r.b] : f.period === 'koritsia' ? [r.g] : [r.b, r.g];
  to = to.filter(function (x, i, a) { return x && a.indexOf(x) === i; });
  if (!to.length) return { ok: false, error: 'no_recipient' };

  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const c = CacheService.getScriptCache();
    const hourKey = 'h' + Math.floor(Date.now() / 3600000);
    const nHour = Number(c.get(hourKey) || 0);
    if (nHour >= LIMIT_PER_HOUR) return { ok: false, error: 'busy' };
    // όριο ανά αποστολέα: με το email του· αν δεν έδωσε email, με το τηλέφωνο ή το όνομα (αν δεν έδωσε τίποτα, ισχύει μόνο το ωριαίο όριο)
    const who = f.email || f.phone.replace(/[^\d]/g, '') || f.name.toLowerCase();
    const senderKey = 's' + hash(who || ('anon' + Date.now() + Math.random())).slice(0, 24);
    const nSender = Number(c.get(senderKey) || 0);
    if (nSender >= LIMIT_PER_SENDER) return { ok: false, error: 'too_many' };
    // ίδιο μήνυμα (ίδιο email, ίδια επιλογή, ίδιο θέμα και κείμενο) μέσα σε 10 λεπτά = διπλό πάτημα
    const dupKey = 'd' + hash([f.email, f.period, f.subject, f.message].join('|')).slice(0, 24);
    if (c.get(dupKey)) return { ok: true, duplicate: true };
    if (MailApp.getRemainingDailyQuota() < to.length) return { ok: false, error: 'quota' };

    const label = PERIODS[f.period];
    const rows = [['Αφορά', label], ['Ονοματεπώνυμο', f.name || '—'], ['Email', f.email || '—'],
                  ['Τηλέφωνο', f.phone || '—'], ['Θέμα', f.subject || '—']];
    const text = rows.map(function (x) { return x[0] + ': ' + x[1]; }).join('\n') +
                 '\n\nΜήνυμα:\n' + f.message +
                 '\n\n— Στάλθηκε από τη φόρμα επικοινωνίας του site. ' +
                 (f.email ? 'Πατήστε «Απάντηση» για να απαντήσετε στον αποστολέα.' : 'Ο αποστολέας δεν έδωσε email.') +
                 '\n⚠ ' + (f.email ? UNVERIFIED : UNVERIFIED_NOMAIL);
    const when = Utilities.formatDate(new Date(), 'Europe/Athens', 'dd/MM/yyyy, HH:mm');
    const subj = f.subject || 'Μήνυμα από τη φόρμα';
    const fields = [];
    if (f.name) fields.push(['Ονοματεπώνυμο', esc(f.name)]);
    if (f.email) fields.push(['Email', '<a href="mailto:' + esc(f.email) + '" style="color:#0b6a8a;text-decoration:none">' + esc(f.email) + '</a>']);
    if (f.phone) fields.push(['Τηλέφωνο', '<a href="tel:' + esc(f.phone.replace(/[^+\d]/g, '')) + '" style="color:#0b6a8a;text-decoration:none">' + esc(f.phone) + '</a>']);
    const html = emailShell({
      title: subj,
      badge: label, badgeColor: COLORS[f.period],
      body:
        fieldRows(fields) +
        '<div style="margin:18px 0 6px;font-size:13px;color:#5f777d;letter-spacing:.06em">ΜΗΝΥΜΑ</div>' +
        '<div style="font-size:15px;line-height:1.6;color:#16323a;white-space:pre-wrap;background:#f4f9fb;border-left:4px solid ' + COLORS[f.period] + ';border-radius:6px;padding:14px 16px">' + esc(f.message) + '</div>',
      warn: f.email ? UNVERIFIED : UNVERIFIED_NOMAIL,
      foot: 'Ελήφθη ' + when + ' από τη φόρμα επικοινωνίας του site. ' +
            (f.email ? 'Μπορείτε να απαντήσετε με το κουμπί «Απάντηση» του email σας.' : 'Ο αποστολέας δεν έδωσε email.')
    });

    const mail = {
      to: to.join(','),
      name: SENDER_NAME,
      subject: '[' + label + '] ' + (f.subject || 'Μήνυμα από τη φόρμα'),
      body: text,
      htmlBody: html
    };
    if (f.email) mail.replyTo = f.email;   // χωρίς email, το «Απάντηση» πηγαίνει στον λογαριασμό της Κατασκήνωσης
    MailApp.sendEmail(mail);
    c.put(hourKey, String(nHour + 1), 3700);
    c.put(senderKey, String(nSender + 1), 3600);
    c.put(dupKey, '1', 600);
  } finally {
    lock.releaseLock();
  }
  return { ok: true };
}

/* ---------- Ενέργειες της Διαχείρισης (με κωδικό) ---------- */
function status() {
  const r = recipients();
  return {
    ok: true, version: VERSION,
    b: mask(r.b), g: mask(r.g),
    owner: mask(Session.getEffectiveUser().getEmail()),
    quota: MailApp.getRemainingDailyQuota()
  };
}

function setRecipients(d) {
  const p = PropertiesService.getScriptProperties();
  const before = recipients();
  const next = {};
  ['b', 'g'].forEach(function (k) {
    if (d[k] === undefined || d[k] === null) return;
    next[k] = String(d[k]).trim().toLowerCase();
  });
  for (const k in next) {
    if (next[k] && !emailOk(next[k])) return { ok: false, error: 'bad_email', who: k };
  }
  for (const k in next) {
    if (next[k]) p.setProperty(k, next[k]); else p.deleteProperty(k);
  }
  for (const k in next) {
    if (next[k] !== before[k]) notifyChange(k, before[k], next[k]);
  }
  return status();
}

/* Ειδοποίηση ασφαλείας: κάθε αλλαγή email Αρχηγείου γνωστοποιείται στο παλιό email,
   στο νέο email και στον λογαριασμό του script, ώστε μια κρυφή αλλαγή να φανεί αμέσως. */
function notifyChange(k, oldEmail, newEmail) {
  try {
    const lbl = k === 'b' ? 'Αρχηγείου αγοριών' : 'Αρχηγείου κοριτσιών';
    const owner = Session.getEffectiveUser().getEmail();
    const when = Utilities.formatDate(new Date(), 'Europe/Athens', 'dd/MM/yyyy HH:mm');
    let to = [oldEmail, newEmail, owner].map(function (x) { return String(x || '').toLowerCase(); });
    to = to.filter(function (x, i, a) { return x && a.indexOf(x) === i; });
    if (!to.length || MailApp.getRemainingDailyQuota() < to.length) return;
    MailApp.sendEmail({
      to: to.join(','),
      name: SENDER_NAME,
      subject: '[Ειδοποίηση ασφαλείας] Άλλαξε το email του ' + lbl,
      body: 'Στις ' + when + ' άλλαξε, μέσω της Διαχείρισης του site, το email στο οποίο φτάνουν τα μηνύματα της φόρμας για το ' + lbl + '.\n\n' +
            'Παλιό email: ' + (oldEmail || '(κανένα)') + '\n' +
            'Νέο email: ' + (newEmail || '(κανένα, τα μηνύματα του ' + lbl + ' δεν φτάνουν πουθενά)') + '\n\n' +
            'Αν την αλλαγή την κάνατε εσείς ή κάποιος συνεργάτης σας, δεν χρειάζεται να κάνετε τίποτα.\n' +
            'Αν ΔΕΝ την έκανε κάποιος από εσάς: αλλάξτε αμέσως τον κωδικό του script (γραμμή ADMIN_PASSWORD, μετά Ανάπτυξη → Διαχείριση αναπτύξεων → Νέα έκδοση) ' +
            'και ξαναβάλτε το σωστό email από τη Διαχείριση.',
      htmlBody: emailShell({
        title: 'Άλλαξε το email του ' + lbl, badge: 'Ειδοποίηση ασφαλείας', badgeColor: '#b42318',
        body: fieldRows([['Πότε', esc(when)], ['Παλιό email', esc(oldEmail || '(κανένα)')],
                         ['Νέο email', esc(newEmail || '(κανένα: τα μηνύματα δεν φτάνουν πουθενά)')]]) +
              '<p style="font-size:15px;line-height:1.6;color:#16323a;margin:16px 0 0">Αν την αλλαγή την κάνατε εσείς ή κάποιος συνεργάτης σας, δεν χρειάζεται να κάνετε τίποτα.</p>',
        warn: 'Αν ΔΕΝ την έκανε κάποιος από εσάς: αλλάξτε αμέσως τον κωδικό του script (γραμμή ADMIN_PASSWORD, μετά Ανάπτυξη → Διαχείριση αναπτύξεων → Νέα έκδοση) και ξαναβάλτε το σωστό email από τη Διαχείριση.',
        foot: 'Αυτόματη ειδοποίηση από το script της φόρμας επικοινωνίας.'
      })
    });
  } catch (e) {
    console.error(e);
  }
}

function testMessage(d) {
  const k = d.who === 'g' ? 'g' : 'b';
  const to = recipients()[k];
  if (!to) return { ok: false, error: 'no_recipient', who: k };
  if (MailApp.getRemainingDailyQuota() < 1) return { ok: false, error: 'quota' };
  const lbl = k === 'b' ? 'Αρχηγείο αγοριών' : 'Αρχηγείο κοριτσιών';
  MailApp.sendEmail({
    to: to,
    name: SENDER_NAME,
    subject: '[Δοκιμή] Φόρμα επικοινωνίας · ' + lbl,
    body: 'Δοκιμαστικό μήνυμα από τη Διαχείριση του site.\nΑν το βλέπετε, τα μηνύματα της φόρμας για το ' +
          lbl + ' φτάνουν σε αυτό το email.',
    htmlBody: emailShell({
      title: 'Δοκιμαστικό μήνυμα', badge: lbl, badgeColor: k === 'b' ? COLORS.agoria : COLORS.koritsia,
      body: '<p style="font-size:15px;line-height:1.6;color:#16323a;margin:0">Αν βλέπετε αυτό το μήνυμα, τα μηνύματα της φόρμας για το <b>' + esc(lbl) +
            '</b> φτάνουν σωστά σε αυτό το email. ✓</p>',
      foot: 'Στάλθηκε από τη Διαχείριση του site.'
    })
  });
  return { ok: true, to: mask(to), quota: MailApp.getRemainingDailyQuota() };
}

/* ---------- Βοηθητικά ---------- */
/* Κοινή εμφάνιση όλων των email: κεφαλίδα, ετικέτα, περιεχόμενο, προειδοποίηση, υποσημείωση. */
// στοιχεία το ένα κάτω από το άλλο (μικρός τίτλος, από κάτω η τιμή): δεν κολλάνε σε στενές οθόνες
function fieldRows(list) {
  return '<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse">' +
    list.map(function (x) {
      return '<tr><td style="padding:8px 0 10px;border-bottom:1px solid #eef3f4">' +
             '<div style="font-size:12px;letter-spacing:.04em;color:#5f777d;margin:0 0 3px">' + x[0] + '</div>' +
             '<div style="font-size:16px;line-height:1.4;color:#16323a;font-weight:bold;word-break:break-word">' + x[1] + '</div></td></tr>';
    }).join('') + '</table>';
}

function emailShell(o) {
  return '<div style="background:#eef3f4;padding:24px 10px;font-family:Arial,Helvetica,sans-serif">' +
    '<table role="presentation" cellpadding="0" cellspacing="0" align="center" style="width:100%;max-width:600px;margin:0 auto;background:#ffffff;border:1px solid #dbe6e8;border-radius:14px;border-collapse:separate;overflow:hidden">' +
    '<tr><td style="background:#0b6a8a;border-bottom:4px solid #ffc531;padding:18px 24px">' +
      '<div style="font-size:12px;letter-spacing:.08em;color:#cfe9f1">ΚΑΤΑΣΚΗΝΩΣΗ «ΘΑΒΩΡ» · Ι. Μ. ΑΡΓΟΛΙΔΟΣ</div>' +
      '<div style="font-size:21px;line-height:1.3;font-weight:bold;color:#ffffff;margin-top:6px">' + esc(o.title) + '</div></td></tr>' +
    (o.badge ? '<tr><td style="padding:20px 24px 0"><span style="display:inline-block;background:' + o.badgeColor + ';color:#ffffff;font-size:13px;font-weight:bold;padding:6px 14px;border-radius:999px">' + esc(o.badge) + '</span></td></tr>' : '') +
    '<tr><td style="padding:16px 24px 22px">' + o.body + '</td></tr>' +
    (o.warn ? '<tr><td style="background:#fff6e0;border-top:1px solid #f3e2b5;padding:12px 24px;font-size:13px;line-height:1.5;color:#7a5600">⚠ ' + esc(o.warn) + '</td></tr>' : '') +
    '<tr><td style="padding:14px 24px;font-size:12px;line-height:1.5;color:#7d9197;border-top:1px solid #eef3f4">' + esc(o.foot || '') + '</td></tr>' +
    '</table></div>';
}

function checkPassword(p) {
  if (!passwordIsSet()) return { ok: false, error: 'no_password_set' };
  const c = CacheService.getScriptCache();
  const fails = Number(c.get('pw_fails') || 0);
  if (fails >= 5) return { ok: false, error: 'locked' };
  if (hash(String(p || '')) !== hash(ADMIN_PASSWORD)) {
    c.put('pw_fails', String(fails + 1), 900);
    return { ok: false, error: 'wrong_password' };
  }
  c.remove('pw_fails');   // σωστός κωδικός: μηδενίζεται ο μετρητής λαθών
  return null;
}

function passwordIsSet() {
  return typeof ADMIN_PASSWORD === 'string' && ADMIN_PASSWORD !== PLACEHOLDER && ADMIN_PASSWORD.length >= 10;
}

function recipients() {
  const p = PropertiesService.getScriptProperties();
  return { b: p.getProperty('b') || '', g: p.getProperty('g') || '' };
}

function out(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

function clean(s, max) {
  return String(s == null ? '' : s).replace(/[\u0000-\u001F\u007F]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
}

function cleanText(s, max) {
  return String(s == null ? '' : s).replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, '')
    .replace(/\n{4,}/g, '\n\n\n').trim().slice(0, max);
}

function emailOk(e) {
  return typeof e === 'string' && e.length <= 254 && /^[^\s@<>"',;:()\[\]\\]+@[^\s@<>"',;:()\[\]\\]+\.[a-z]{2,}$/i.test(e);
}

function mask(e) {
  const p = String(e || '').split('@');
  return p.length === 2 ? p[0].slice(0, 2) + '•••@' + p[1] : '';
}

function esc(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function hash(s) {
  return Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, s, Utilities.Charset.UTF_8));
}
