/* Training report: builds an editable PowerPoint in the style of the Yamaha training report deck.
   Needs vendor/pptxgen.bundle.js (loaded on demand). */
(function () {
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const ord = n => n + (n % 10 === 1 && n % 100 !== 11 ? 'st' : n % 10 === 2 && n % 100 !== 12 ? 'nd' : n % 10 === 3 && n % 100 !== 13 ? 'rd' : 'th');

  // [{ text, sup }] parts so ordinals can be superscript on the cover; join(text) for plain use
  function dateParts(start, end, sep) {
    if (!start) return [];
    const p = s => { const [y, m, d] = s.split('-').map(Number); return { y, m, d }; };
    const a = p(start), b = end && end !== start ? p(end) : null;
    const day = x => [{ text: String(x.d) }, { text: ord(x.d).slice(-2), sup: true }];
    if (!b) return day(a).concat([{ text: ' ' + MONTHS[a.m - 1] + ' ' + a.y }]);
    const mid = [{ text: sep || ' – ' }];
    if (a.y === b.y && a.m === b.m) return day(a).concat(mid, day(b), [{ text: ' ' + MONTHS[b.m - 1] + ' ' + b.y }]);
    if (a.y === b.y) return day(a).concat([{ text: ' ' + MONTHS[a.m - 1] }], mid, day(b), [{ text: ' ' + MONTHS[b.m - 1] + ' ' + b.y }]);
    return day(a).concat([{ text: ' ' + MONTHS[a.m - 1] + ' ' + a.y }], mid, day(b), [{ text: ' ' + MONTHS[b.m - 1] + ' ' + b.y }]);
  }
  const dateText = (s, e, sep) => dateParts(s, e, sep).map(x => x.text).join('');
  const shortDate = s => { if (!s) return ''; const [, m, d] = s.split('-').map(Number); return d + ' ' + MONTHS[m - 1].slice(0, 3); };

  async function urlToData(url) {
    const r = await fetch(url); const b = await r.blob();
    return new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.onerror = rej; fr.readAsDataURL(b); });
  }
  const imgSize = src => new Promise(res => { const i = new Image(); i.onload = () => res({ w: i.naturalWidth, h: i.naturalHeight }); i.onerror = () => res({ w: 1, h: 1 }); i.src = src; });

  // Tuning graph picture for the final exam slide (white card, like the paper graph)
  async function graphImage(raw, info) {
    const svg = window.PTA1.svg([{ raw, color: '#d4202c' }], { height: 520, font: 'Arial' }).replace('font-family="inherit"', 'font-family="Arial, Helvetica, sans-serif"').replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ');
    const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('Could not draw the tuning graph.')); i.src = url; });
    const W = 1400, H = 1000, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const g = cv.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#1b8a6b'; g.font = 'bold 34px Arial'; g.textAlign = 'center'; g.fillText('TUNING GRAPH', W / 2, 56);
    g.textAlign = 'left'; g.font = '22px Arial';
    const cells = [['Name', info.name], ['Piano', info.model], ['Pitch', info.pitch], ['Date', info.date], ['Aural', info.aural ? info.aural + ' /85' : ''], ['Graph', info.graph ? info.graph + ' /15' : ''], ['Total', info.total ? info.total + ' /100' : '']];
    const cw = (W - 80) / 4;
    cells.forEach((c, i) => {
      const x = 40 + (i % 4) * cw, y = 90 + Math.floor(i / 4) * 52;
      g.strokeStyle = '#c9d6cf'; g.lineWidth = 1.5; g.strokeRect(x, y, cw - 10, 44);
      g.fillStyle = '#6b7a86'; g.fillText(c[0], x + 12, y + 30);
      g.fillStyle = i >= 4 ? '#c8102e' : '#111'; g.font = 'bold 22px Arial'; g.fillText(String(c[1] || ''), x + 110, y + 30); g.font = '22px Arial';
    });
    g.drawImage(img, 30, 210, W - 60, (W - 60) * img.height / img.width);
    URL.revokeObjectURL(url);
    return cv.toDataURL('image/png');
  }

  async function build(o) {
    if (!window.PptxGenJS) throw new Error('The PowerPoint maker has not loaded yet.');
    const C = Object.assign({ title: 'GT America Y Compressed', body: 'Calibri' }, o.fonts || {});
    const t = o.tech, tr = o.training, R = o.report || {}, ph = o.photos || {};
    const PURPLE = '9B6DFF', PURPLE_DARK = '4B2A8C', BORDER = '3C2E6B', GREY = '8A8A96', WHITE = 'FFFFFF';
    const bg = await urlToData('assets/report-bg.jpg'), logo = await urlToData('assets/yamaha-logo-white.png');
    const pptx = new window.PptxGenJS();
    pptx.layout = 'LAYOUT_16x9'; // 10 x 5.625 in
    pptx.author = tr.trainer || ''; pptx.company = o.org || 'Yamaha Music Gulf FZE';
    pptx.title = 'Training Report - ' + t.name;
    const blank = v => !String(v || '').trim();
    const ph_ = v => blank(v) ? null : String(v).trim();
    const todo = s => '[' + s + ']';

    const conf = s => s.addText('Confidential', { x: 7.9, y: 5.2, w: 1.9, h: 0.3, fontFace: C.body, fontSize: 10, color: GREY, align: 'right' });
    const base = title => {
      const s = pptx.addSlide(); s.background = { color: '000000' };
      s.addText(title, { x: 0.3, y: 0.18, w: 7.4, h: 0.55, fontFace: C.title, fontSize: 26, bold: true, color: WHITE, margin: 0 });
      s.addImage({ data: logo, x: 8.45, y: 0.27, w: 1.25, h: 1.25 * 82 / 370 });
      conf(s); return s;
    };
    const label = (s, text, x, y, w) => s.addText(text, { x, y, w: w || 3, h: 0.22, fontFace: C.body, fontSize: 8, bold: true, underline: { style: 'sng' }, color: WHITE, margin: 0 });
    const box = (s, x, y, w, h) => s.addShape(pptx.ShapeType.rect, { x, y, w, h, line: { color: BORDER, width: 1 }, fill: { color: '000000' } });
    const txt = (runs, opts) => Object.assign({ fontFace: C.body, fontSize: 9, color: WHITE, valign: 'top', margin: [6, 8, 6, 8], paraSpaceAfter: 4 }, opts || {});
    const kv = (k, v) => [{ text: k + ': ', options: { bold: true } }, { text: (v || '—') + '', options: { breakLine: true } }];
    const bullet = (k, v) => [{ text: k ? k + ': ' : '', options: { bold: true, bullet: { indent: 10 } } }, { text: (v || '') + '', options: { breakLine: true } }];
    const photo = async (s, src, x, y, w, h, caption) => {
      if (src) {
        const sz = await imgSize(src);
        s.addImage({ data: src, x, y, w, h, sizing: { type: 'cover', w, h } });
        void sz;
      } else {
        s.addShape(pptx.ShapeType.rect, { x, y, w, h, fill: { color: '1A1A22' }, line: { color: BORDER, width: 1, dashType: 'dash' } });
        s.addText('Add photo', { x, y, w, h, align: 'center', valign: 'middle', fontFace: C.body, fontSize: 10, color: GREY });
      }
      if (caption) s.addText(caption, { x, y: y + h + 0.05, w, h: 0.35, fontFace: C.body, fontSize: 7.5, color: WHITE, align: 'left', margin: 0, valign: 'top' });
    };
    const lines = v => String(v || '').split('\n').map(l => l.trim()).filter(Boolean);
    const titled = l => { const i = l.indexOf(':'); return i > 0 && i < 60 ? [l.slice(0, i).trim(), l.slice(i + 1).trim()] : ['', l]; };

    const dates = dateText(tr.date, tr.endDate);
    const subtitle = ph_(R.subtitle) || tr.course.replace(/^(piano|yamaha)\s+/i, '').replace(/\s+course$/i, '');
    const mr = (/^(mr|ms|mrs|dr)\.?\s/i.test(t.name) ? '' : (R.salutation || 'Mr.') + ' ') + t.name;
    const first = (R.salutation || 'Mr.') + ' ' + (t.name.replace(/^(mr|ms|mrs|dr)\.?\s+/i, '').split(/\s+/)[0]);

    // 1. Cover
    let s = pptx.addSlide();
    s.background = { data: bg };
    s.addText('TRAINING REPORT', { x: 0.55, y: 1.45, w: 9, h: 0.95, fontFace: C.title, fontSize: 50, bold: true, color: WHITE, margin: 0 });
    s.addText(subtitle, { x: 0.55, y: 2.35, w: 9, h: 0.6, fontFace: C.title, fontSize: 30, bold: true, color: WHITE, margin: 0 });
    s.addText([{ text: R.department || 'CS', options: { breakLine: true } }, { text: tr.trainer || '' }], { x: 0.55, y: 3.45, w: 6, h: 0.6, fontFace: C.title, fontSize: 15, bold: true, color: WHITE, margin: 0 });
    s.addText(dateParts(tr.date, tr.endDate).map(p => ({ text: p.text, options: p.sup ? { superscript: true } : {} })), { x: 0.55, y: 4.25, w: 7, h: 0.4, fontFace: C.title, fontSize: 15, bold: true, color: WHITE, margin: 0 });
    conf(s);

    // 2. Trainee profile
    s = base('TRAINEE PROFILE');
    await photo(s, ph.trainee || t.photo || null, 0.3, 0.85, 1.55, 2.05);
    s.addText([{ text: mr, options: { bold: true, breakLine: true } }, { text: t.company || '' }], { x: 0.2, y: 2.95, w: 1.75, h: 0.4, fontFace: C.body, fontSize: 7.5, color: WHITE, align: 'center', margin: 0, valign: 'top' });
    label(s, 'Trainee Profile', 2.2, 0.85); box(s, 2.2, 1.08, 3.3, 2.65);
    s.addText([].concat(kv('Name', t.name), kv('Company', t.company), kv('Location', [t.city, t.country].filter(Boolean).join(', ')), kv('Position', t.position),
      kv('Service from', R.serviceFrom), kv('Tuning technique', R.technique), kv('Other techniques', R.otherTech)), txt(null, { x: 2.2, y: 1.08, w: 3.3, h: 2.65, paraSpaceAfter: 2 }));
    label(s, 'Training Overview', 5.95, 0.85); box(s, 5.95, 1.08, 3.75, 2.65);
    s.addText([].concat(kv('Course', tr.course), kv('Dates', dates), kv('Venue', R.venue || tr.location), kv('Trainer', tr.trainer),
      kv('Initial assessment', [shortDate(R.initialDate), R.initialPiano].filter(Boolean).join(' – ')), kv('Final exam', [shortDate(R.finalDate), R.finalPiano].filter(Boolean).join(' – '))),
      txt(null, { x: 5.95, y: 1.08, w: 3.75, h: 2.65, paraSpaceAfter: 2 }));

    // 3. Initial assessment
    s = base('INITIAL ASSESSMENT');
    label(s, 'Skill level on day one', 0.3, 0.85); box(s, 0.3, 1.08, 5.0, 3.6);
    const intro = lines(R.assessment).map(p => ({ text: p, options: { breakLine: true, paraSpaceAfter: 6 } }));
    const d1 = R.dayOne || {};
    s.addText([].concat(
      intro.length ? intro : [{ text: todo('How did the trainee do on day one? Which piano did they tune, and how long did it take?'), options: { breakLine: true } }],
      bullet('Hammer control', [d1.hammer, R.hammerNote].filter(Boolean).join('. ') || todo('…')),
      bullet('Listening to waves between strings', [d1.listening, R.listeningNote].filter(Boolean).join('. ') || todo('…')),
      bullet('Tuning time', d1.time ? (/\d/.test(d1.time) && !/full/i.test(d1.time) ? 'Around ' + d1.time + ' for a full tuning.' : d1.time) : todo('…')),
      [{ text: 'Main goal for the week: ', options: { bold: true, color: PURPLE } }, { text: R.mainGoal || todo('…') }]
    ), txt(null, { x: 0.3, y: 1.08, w: 5.0, h: 3.6, fontSize: 9 }));
    await photo(s, ph.assessment, 5.75, 0.85, 2.15, 3.83);

    // 4. Training process
    s = base('TRAINING PROCESS');
    await photo(s, ph.process1, 0.3, 0.85, 3.55, 2.75);
    await photo(s, ph.process2, 4.0, 0.85, 1.6, 2.75);
    s.addText(R.processCaption || 'Practical training', { x: 0.3, y: 3.65, w: 5.3, h: 0.25, fontFace: C.body, fontSize: 7.5, color: WHITE, margin: 0 });
    label(s, 'Training covered', 5.95, 0.85); box(s, 5.95, 1.08, 3.75, 3.6);
    const cov = lines(R.covered).map(titled);
    s.addText([].concat(
      ...(cov.length ? cov : [['', todo('What was covered, one line each, e.g. "Unison tuning: daily practice on grand and upright pianos"')]]).map(([k, v]) => bullet(k, v)),
      R.result ? [{ text: 'Result: ', options: { bold: true, color: PURPLE } }, { text: R.result }] : []
    ), txt(null, { x: 5.95, y: 1.08, w: 3.75, h: 3.6 }));

    // 5. Final exam result
    s = base('FINAL EXAM RESULT');
    if (o.graphPng) s.addImage({ data: o.graphPng, x: 0.3, y: 0.85, w: 4.75, h: 3.39 });
    else await photo(s, null, 0.3, 0.85, 4.75, 3.39);
    s.addText((tr.total || '—') + ' / 100', { x: 5.35, y: 0.78, w: 4, h: 0.55, fontFace: C.title, fontSize: 30, bold: true, color: PURPLE, margin: 0 });
    s.addText('Final exam score' + (R.finalPiano ? ' – ' + R.finalPiano : '') + (R.pitch ? ', ' + R.pitch : ''), { x: 5.35, y: 1.3, w: 4.3, h: 0.25, fontFace: C.body, fontSize: 8, color: WHITE, margin: 0 });
    const hdr = { bold: true, color: WHITE, fill: { color: PURPLE_DARK } }, cell = { color: WHITE, fill: { color: '000000' } };
    const rows = [[{ text: 'Score', options: hdr }, { text: 'Result', options: hdr }]];
    if (tr.aural) rows.push([{ text: R.auralLabel || 'Unison tuning', options: Object.assign({ bold: true }, cell) }, { text: tr.aural + ' / 85', options: cell }]);
    if (tr.graph) rows.push([{ text: 'Graph', options: Object.assign({ bold: true }, cell) }, { text: tr.graph + ' / 15', options: cell }]);
    const ft = (R.final || {}).time;
    if (ft) rows.push([{ text: 'Time taken', options: Object.assign({ bold: true }, cell) }, { text: ft, options: cell }]);
    s.addTable(rows, { x: 5.35, y: 1.65, w: 3.4, colW: [1.7, 1.7], fontFace: C.body, fontSize: 8.5, border: { type: 'solid', color: BORDER, pt: 1 }, rowH: 0.27 });
    const cy = 1.75 + rows.length * 0.29;
    box(s, 5.35, cy, 3.4, 4.45 - cy);
    s.addText(lines(R.examComment).map(p => ({ text: p, options: { breakLine: true } })).concat(lines(R.examComment).length ? [] : [{ text: todo('How did the graph look? Any weak areas?') }]),
      txt(null, { x: 5.35, y: cy, w: 3.4, h: 4.45 - cy, fontSize: 8.5 }));

    // 6. Progress and practice tips
    s = base('PROGRESS AND PRACTICE TIPS');
    label(s, 'Progress during the week', 0.3, 0.85);
    const f1 = R.final || {};
    const prow = (k, a, b) => [{ text: k, options: Object.assign({ bold: true }, cell) }, { text: a || '', options: cell }, { text: b || '', options: cell }];
    s.addTable([[{ text: 'Skill', options: hdr }, { text: 'Day one', options: hdr }, { text: 'Final exam', options: hdr }],
      prow('Hammer control', d1.hammer, f1.hammer), prow('Listening to waves', d1.listening, f1.listening), prow('Tuning time', d1.time, f1.time)],
    { x: 0.3, y: 1.08, w: 5.0, colW: [1.8, 1.6, 1.6], fontFace: C.body, fontSize: 8.5, border: { type: 'solid', color: BORDER, pt: 1 }, rowH: 0.3 });
    label(s, 'Overall', 0.3, 2.45); box(s, 0.3, 2.68, 5.0, 2.0);
    s.addText([{ text: R.overallHeadline || todo('One-line summary, e.g. "' + first + ' did very well for his first level exam."'), options: { bold: true, breakLine: true } }]
      .concat(lines(R.overall).map(p => ({ text: p, options: { breakLine: true } }))), txt(null, { x: 0.3, y: 2.68, w: 5.0, h: 2.0 }));
    label(s, 'Practice tips', 5.6, 0.85); box(s, 5.6, 1.08, 4.1, 3.6);
    const tips = lines(R.tips).map(titled);
    s.addText([].concat(...(tips.length ? tips : [['Tip', todo('One per line, e.g. "Last octave: practise tuning the last octave and check it with the PT-A1 app."')]]).map(([k, v], i) => [
      { text: (i + 1) + '.  ' + (k || 'Tip ' + (i + 1)), options: { bold: true, color: PURPLE, breakLine: true } },
      { text: v, options: { breakLine: true, paraSpaceAfter: 8 } }])), txt(null, { x: 5.6, y: 1.08, w: 4.1, h: 3.6 }));

    // 7. Follow-up
    s = base('FOLLOW-UP');
    label(s, 'Follow-up training plan', 0.3, 0.85); box(s, 0.3, 1.08, 5.75, 3.6);
    const cert = R.certificate || (tr.result === 'Pass' ? 'awarded for completing the ' + tr.course + ' (' + dates + ').' : '');
    s.addText([].concat(
      bullet('Ready for', R.readyFor || todo('What can they now do on their own?')),
      bullet('Before the next training', R.beforeNext || todo('What should they practise?')),
      bullet('Next training', R.nextTraining || todo('When, and what it will start with')),
      cert ? bullet('Certificate', cert) : []
    ), txt(null, { x: 0.3, y: 1.08, w: 5.75, h: 3.6, paraSpaceAfter: 8 }));
    await photo(s, ph.followup, 6.4, 0.85, 2.0, 3.83);

    // 8. Closing
    s = pptx.addSlide(); s.background = { data: bg };
    s.addImage({ data: logo, x: 3.0, y: 2.25, w: 4.0, h: 4.0 * 82 / 370 });
    conf(s);

    const name = ('Training Report ' + t.name.replace(/^(mr|ms|mrs|dr)\.?\s+/i, '') + ' ' + (tr.endDate || tr.date).slice(0, 7)).replace(/[^\w\s-]+/g, '').replace(/\s+/g, '_');
    // PptxGenJS repeats paragraph settings inside a paragraph when it mixes bold and plain text,
    // which PowerPoint may call a damaged file. Keep only the first settings block of each paragraph.
    const zip = await window.JSZip.loadAsync(await pptx.write({ outputType: 'arraybuffer' }));
    const files = Object.keys(zip.files).filter(f => /^ppt\/slides\/slide\d+\.xml$/.test(f));
    for (const f of files) {
      const xml = await zip.file(f).async('string');
      zip.file(f, xml.replace(/<a:p>([\s\S]*?)<\/a:p>/g, (m, inner) => {
        let first = true;
        return '<a:p>' + inner.replace(/<a:pPr\b[^>]*?(?:\/>|>[\s\S]*?<\/a:pPr>)/g, (x, off) => { const keep = first && off === 0; first = false; return keep ? x : ''; }) + '</a:p>';
      }));
    }
    const blob = await zip.generateAsync({ type: 'blob', mimeType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' });
    const url = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = url; a.download = name + '.pptx'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000);
    return name + '.pptx';
  }

  window.TrainingReport = { build, graphImage, dateText, dateParts };
})();
