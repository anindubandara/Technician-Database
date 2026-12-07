/* Download database: raw Excel file and a designed PDF directory */
(function () {
  const stamp = () => new Date().toISOString().slice(0, 10);
  function save(blob, name) {
    const url = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 5000);
  }

  // ---------------------------------------------------------------- Excel
  const xesc = v => String(v == null ? '' : v).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const col = i => { let s = ''; i++; while (i) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; };
  function sheetXml(headers, rows, widths) {
    const cell = (v, r, c, style) => {
      const ref = col(c) + r;
      if (typeof v === 'number' && isFinite(v)) return `<c r="${ref}"${style ? ` s="${style}"` : ''}><v>${v}</v></c>`;
      const s = String(v == null ? '' : v);
      if (!s) return style ? `<c r="${ref}" s="${style}"/>` : '';
      return `<c r="${ref}" t="inlineStr"${style ? ` s="${style}"` : ''}><is><t xml:space="preserve">${xesc(s.slice(0, 32000))}</t></is></c>`;
    };
    const head = `<row r="1">${headers.map((h, i) => cell(h, 1, i, 1)).join('')}</row>`;
    const body = rows.map((r, ri) => `<row r="${ri + 2}">${r.map((v, i) => cell(v, ri + 2, i, 2)).join('')}</row>`).join('');
    const last = col(headers.length - 1) + (rows.length + 1);
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
      '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" xSplit="2" topLeftCell="C2" activePane="bottomRight" state="frozen"/></sheetView></sheetViews>' +
      `<cols>${headers.map((h, i) => `<col min="${i + 1}" max="${i + 1}" width="${(widths && widths[i]) || 16}" customWidth="1"/>`).join('')}</cols>` +
      `<sheetData>${head}${body}</sheetData><autoFilter ref="A1:${last}"/></worksheet>`;
  }
  async function xlsx(list, o) {
    if (!window.JSZip) throw new Error('The Excel maker has not loaded yet.');
    const S = o.skills;
    const tH = ['ID', 'Name', 'Status', 'Company', 'Position', 'Employment', 'Country', 'Region', 'City']
      .concat(o.contact ? ['Phone', 'WhatsApp', 'Email'] : [])
      .concat(['Languages', 'Service From', 'Experience (years)', 'Age'], S, ['Last Training Date', 'Last Training', 'Trainings', 'Flags', 'Suggested Next Training', 'Service Reports App ID', 'Service Reports', 'Last Service Report', 'Notes']);
    const num = v => (v !== '' && v != null && isFinite(Number(v))) ? Number(v) : (v || '');
    const tRows = list.map(t => [t.id, t.name, t.status, t.company, t.position, t.employment, t.country, t.country ? t.region : '', t.city]
      .concat(o.contact ? [t.phone, t.whatsapp, t.email] : [])
      .concat([t.languages, num(t.serviceFrom), num(o.experienceYears(t)), num(o.ageNow(t))], S.map(s => t.skills[s] || ''),
        [t.last ? t.last.date : '', t.last ? t.last.course : '', t.trainings.length, t.flags.map(f => f.label).join('; '), t.next || '',
          t.repairId || '', t.stats ? t.stats.reports || 0 : '', t.stats && t.stats.last ? t.stats.last : '', t.notes]));
    const tW = [8, 26, 10, 24, 20, 12, 14, 16, 14].concat(o.contact ? [18, 18, 26] : []).concat([16, 12, 12, 8], S.map(() => 12), [14, 30, 10, 34, 20, 14, 10, 14, 50]);
    const sheets = [{ name: 'Technicians', headers: tH, rows: tRows, widths: tW }];
    if (o.trainings) {
      const rH = ['Training ID', 'Technician ID', 'Technician', 'Country', 'Company', 'Date', 'End Date', 'Date Approximate', 'Course', 'Type', 'Level', 'Location', 'Trainer', 'Result', 'Aural Score', 'Graph Score', 'Total Score', 'Piano Model', 'Certificate No', 'Report File', 'Graph File', 'Notes'];
      const rows = [];
      list.forEach(t => t.trainings.slice().reverse().forEach(x => rows.push([x.id, t.id, t.name, t.country, t.company, x.date, x.endDate || '', x.approx || '', x.course, x.type, x.level, x.location, x.trainer, x.result,
        num(x.aural), num(x.graph), num(x.total), x.model, x.certNo || '', x.reportFile ? 'Yes' : '', x.graphFile ? 'Yes' : '', x.notes])));
      sheets.push({ name: 'Trainings', headers: rH, rows, widths: [11, 12, 24, 14, 22, 12, 12, 12, 34, 11, 10, 20, 18, 11, 10, 10, 10, 12, 16, 10, 10, 50] });
    }
    sheets.push({ name: 'About', headers: ['Item', 'Value'], rows: [['Downloaded', stamp()], ['Included', o.filterText], ['Technicians', list.length], ['Contact details', o.contact ? 'Included' : 'Left out'], ['Source', 'Technician Database, ' + o.org]], widths: [18, 80] });

    const zip = new window.JSZip();
    const n = sheets.length;
    zip.file('[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
      sheets.map((s, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('') +
      '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>');
    zip.file('_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>');
    zip.file('xl/workbook.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>' +
      sheets.map((s, i) => `<sheet name="${s.name}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('') + '</sheets><definedNames>' +
      sheets.map((s, i) => `<definedName name="_xlnm._FilterDatabase" localSheetId="${i}" hidden="1">'${s.name}'!$A$1:$${col(s.headers.length - 1)}$${s.rows.length + 1}</definedName>`).join('') + '</definedNames></workbook>');
    zip.file('xl/_rels/workbook.xml.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      sheets.map((s, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('') +
      `<Relationship Id="rId${n + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`);
    zip.file('xl/styles.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
      '<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts>' +
      '<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF0F3D5C"/><bgColor indexed="64"/></patternFill></fill></fills>' +
      '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
      '<cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="top"/></xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>');
    sheets.forEach((s, i) => zip.file(`xl/worksheets/sheet${i + 1}.xml`, sheetXml(s.headers, s.rows, s.widths)));
    const blob = await zip.generateAsync({ type: 'blob', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    save(blob, `Technician Database ${stamp()}.xlsx`);
  }

  // ---------------------------------------------------------------- PDF
  const ascii = s => String(s == null ? '' : s).normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/[–—]/g, '-').replace(/[·•]/g, '|').replace(/[^\x20-\x7E]/g, '');
  async function pdf(list, o) {
    if (!window.PDFLib) throw new Error('The PDF maker has not loaded yet.');
    const { PDFDocument, StandardFonts, rgb } = window.PDFLib;
    const doc = await PDFDocument.create();
    doc.setTitle('Piano Technician Network'); doc.setAuthor(o.org);
    const F = await doc.embedFont(StandardFonts.Helvetica), B = await doc.embedFont(StandardFonts.HelveticaBold);
    const W = 841.89, H = 595.28, M = 36;
    const hex = h => rgb(parseInt(h.slice(0, 2), 16) / 255, parseInt(h.slice(2, 4), 16) / 255, parseInt(h.slice(4, 6), 16) / 255);
    const C = { ink: hex('16161c'), muted: hex('6b6b78'), line: hex('e3e3ea'), purple: hex('6e3fd1'), purpleSoft: hex('efe9fc'), black: hex('000000'), white: hex('ffffff'),
      l1: hex('ece8f6'), l2: hex('c9b8f2'), l3: hex('6e3fd1'), red: hex('fde8ea'), redInk: hex('b3261e'), bg: hex('f6f5fa') };
    let logo = null;
    try { const r = await fetch('assets/yamaha-logo-white.png'); logo = await doc.embedPng(new Uint8Array(await r.arrayBuffer())); } catch (e) { /* text instead */ }
    const fit = (text, font, size, w) => { let t = ascii(text); if (font.widthOfTextAtSize(t, size) <= w) return t; while (t && font.widthOfTextAtSize(t + '...', size) > w) t = t.slice(0, -1); return t + '...'; };
    const txt = (p, s, x, y, size, font, color, w) => p.drawText(w ? fit(s, font, size, w) : ascii(s), { x, y, size, font: font || F, color: color || C.ink });
    const date = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
    let pageNo = 0;
    const header = (p, title, sub) => {
      p.drawRectangle({ x: 0, y: H - 58, width: W, height: 58, color: C.black });
      if (logo) p.drawImage(logo, { x: W - M - 92, y: H - 38, width: 92, height: 92 * logo.height / logo.width });
      txt(p, title, M, H - 36, 18, B, C.white, W - 2 * M - 120);
      if (sub) txt(p, sub, M, H - 51, 8.5, F, hex('c9c9d6'), W - 2 * M - 120);
    };
    const footer = p => {
      pageNo++;
      txt(p, o.org + '  |  Piano Technician Network  |  ' + date, M, 18, 7.5, F, C.muted);
      const s = 'Confidential  |  Page ' + pageNo; p.drawText(s, { x: W - M - F.widthOfTextAtSize(s, 7.5), y: 18, size: 7.5, font: F, color: C.muted });
    };

    // ---- cover / overview page
    let p = doc.addPage([W, H]);
    header(p, 'PIANO TECHNICIAN NETWORK', o.filterText);
    const countries = Array.from(new Set(list.map(t => t.country || 'Unknown'))).sort();
    const companies = new Set(list.map(t => t.company).filter(Boolean));
    const cutoff = new Date(); cutoff.setMonth(cutoff.getMonth() - (o.dueMonths || 24)); const cut = cutoff.toISOString().slice(0, 10);
    const recent = list.filter(t => t.last && t.last.date >= cut).length;
    const tiles = [[list.length, 'technicians'], [countries.length, countries.length === 1 ? 'country' : 'countries'], [companies.size, 'companies'], [list.length ? Math.round(recent / list.length * 100) + '%' : '-', 'trained in the last ' + Math.round((o.dueMonths || 24) / 12) + ' years']];
    const tw = (W - 2 * M - 3 * 12) / 4;
    tiles.forEach((tl, i) => {
      const x = M + i * (tw + 12), y = H - 140;
      p.drawRectangle({ x, y, width: tw, height: 62, color: C.bg });
      p.drawRectangle({ x, y, width: 4, height: 62, color: C.purple });
      txt(p, String(tl[0]), x + 16, y + 30, 24, B, C.purple);
      txt(p, tl[1], x + 16, y + 13, 9, F, C.muted, tw - 24);
    });
    // skills by country table
    txt(p, 'Skills by country', M, H - 172, 12, B);
    txt(p, 'Number of technicians at Capable level or better. Light figures in brackets are at Basic level.', M, H - 186, 8, F, C.muted);
    const S = o.skills, cw0 = 150, cw1 = 54, cw = (W - 2 * M - cw0 - cw1) / S.length;
    let y = H - 212;
    const rowH = 19;
    const drawHead = () => {
      p.drawRectangle({ x: M, y: y - 5, width: W - 2 * M, height: rowH, color: C.black });
      txt(p, 'Country', M + 8, y + 1, 8, B, C.white);
      txt(p, 'Techs', M + cw0 + 8, y + 1, 8, B, C.white);
      S.forEach((s, i) => txt(p, s.replace(' Regulation', ' reg.').replace(' Tuning', ' tuning'), M + cw0 + cw1 + i * cw + 6, y + 1, 8, B, C.white, cw - 8));
      y -= rowH;
    };
    drawHead();
    countries.forEach((c, ci) => {
      if (y < 60) { footer(p); p = doc.addPage([W, H]); header(p, 'PIANO TECHNICIAN NETWORK', 'Skills by country (continued)'); y = H - 90; drawHead(); }
      const ts = list.filter(t => (t.country || 'Unknown') === c);
      if (ci % 2) p.drawRectangle({ x: M, y: y - 5, width: W - 2 * M, height: rowH, color: C.bg });
      txt(p, c, M + 8, y + 1, 8.5, B, C.ink, cw0 - 12);
      txt(p, String(ts.length), M + cw0 + 8, y + 1, 8.5, F);
      S.forEach((s, i) => {
        const good = ts.filter(t => o.rank[t.skills[s] || ''] >= 2).length, basic = ts.filter(t => o.rank[t.skills[s] || ''] === 1).length;
        const x = M + cw0 + cw1 + i * cw + 3;
        p.drawRectangle({ x, y: y - 3, width: cw - 6, height: rowH - 4, color: good ? (good >= 3 ? C.l3 : good === 2 ? C.l2 : C.l1) : C.red });
        txt(p, String(good) + (basic ? '  (' + basic + ')' : ''), x + 6, y + 1, 8.5, B, good >= 3 ? C.white : good ? C.ink : C.redInk);
      });
      y -= rowH;
    });
    footer(p);

    // ---- directory pages: 2 columns x 4 cards, grouped by country
    const cardW = (W - 2 * M - 16) / 2, cardH = 104, gapY = 8;
    const chips = (pg, t, x, yy, maxW) => {
      let cx = x;
      S.filter(s => t.skills[s]).forEach(s => {
        const lv = o.rank[t.skills[s]], label = ascii(s.replace(' Regulation', ' reg.').replace(' Tuning', '') + ' ' + t.skills[s][0]);
        const w = F.widthOfTextAtSize(label, 7) + 10;
        if (cx + w > x + maxW) return;
        pg.drawRectangle({ x: cx, y: yy - 3, width: w, height: 12, color: lv === 3 ? C.purple : lv === 2 ? C.l2 : C.l1 });
        pg.drawText(label, { x: cx + 5, y: yy, size: 7, font: lv === 3 ? B : F, color: lv === 3 ? C.white : C.ink });
        cx += w + 4;
      });
      if (cx === x) txt(pg, 'No skills recorded', x, yy, 7.5, F, C.muted);
    };
    const photoCache = new Map();
    const embedPhoto = async t => {
      if (!o.photos || !t.photo) return null;
      if (photoCache.has(t.id)) return photoCache.get(t.id);
      let img = null;
      try {
        const m = /^data:image\/(jpeg|png|webp);base64,(.+)$/.exec(t.photo);
        if (m) { const bytes = Uint8Array.from(atob(m[2]), c => c.charCodeAt(0)); img = m[1] === 'png' ? await doc.embedPng(bytes) : m[1] === 'jpeg' ? await doc.embedJpg(bytes) : null; }
      } catch (e) { img = null; }
      photoCache.set(t.id, img); return img;
    };
    async function card(t, x, yTop) {
      const y0 = yTop - cardH;
      p.drawRectangle({ x, y: y0, width: cardW, height: cardH, color: C.white, borderColor: C.line, borderWidth: 1 });
      p.drawRectangle({ x, y: y0, width: 3, height: cardH, color: C.purple });
      const img = await embedPhoto(t);
      const ph = 70, px = x + 14, py = yTop - 14 - ph;
      if (img) p.drawImage(img, { x: px, y: py, width: ph, height: ph });
      else {
        p.drawRectangle({ x: px, y: py, width: ph, height: ph, color: C.purpleSoft });
        const ini = ascii(t.name.replace(/^(mr|ms|mrs|dr)\.?\s+/i, '')).split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase();
        p.drawText(ini, { x: px + (ph - B.widthOfTextAtSize(ini, 22)) / 2, y: py + ph / 2 - 8, size: 22, font: B, color: C.purple });
      }
      const tx = px + ph + 14, tW = cardW - (tx - x) - 12;
      let ty = yTop - 26;
      txt(p, t.name, tx, ty, 11.5, B, C.ink, tW - (t.status !== 'Active' ? 60 : 0));
      if (t.status !== 'Active') { const st = ascii(t.status); p.drawText(st, { x: x + cardW - 12 - B.widthOfTextAtSize(st, 7), y: ty + 2, size: 7, font: B, color: C.purple }); }
      const l1 = [t.position, t.company].filter(Boolean).join(', ');
      if (l1) { ty -= 13; txt(p, l1, tx, ty, 8, F, C.muted, tW); }
      const exp = o.experienceYears(t), age = o.ageNow(t);
      const l2 = [t.city, exp ? exp + ' yrs experience' : '', age ? 'age ' + age : ''].filter(Boolean).join('  |  ');
      if (l2) { ty -= 11; txt(p, l2, tx, ty, 8, F, C.muted, tW); }
      ty -= 16; chips(p, t, tx, ty, tW);
      ty -= 15;
      if (o.trainings) txt(p, t.last ? 'Last training: ' + o.fmtDate(t.last.date, t.last.approx) + ', ' + t.last.course : 'No training on record', tx, ty, 7.5, F, t.last ? C.ink : C.redInk, tW);
      if (o.contact && (t.phone || t.email)) { ty -= 11; txt(p, [t.phone, t.email].filter(Boolean).join('  |  '), tx, ty, 7.5, F, C.ink, tW); }
    }
    // countries follow on from each other; a country heading never sits alone at the bottom of a page
    const newPage = () => { p = doc.addPage([W, H]); header(p, 'TECHNICIAN DIRECTORY', o.filterText); return H - 76; };
    let yy = newPage();
    const byCountry = {}; list.forEach(t => { (byCountry[t.country || 'Unknown'] = byCountry[t.country || 'Unknown'] || []).push(t); });
    for (const c of Object.keys(byCountry).sort()) {
      const ts = byCountry[c];
      if (yy - 26 - cardH < 40) { footer(p); yy = newPage(); }
      const bar = (cont) => {
        p.drawRectangle({ x: M, y: yy - 20, width: W - 2 * M, height: 22, color: C.purpleSoft });
        txt(p, c.toUpperCase() + (cont ? '  (continued)' : ''), M + 10, yy - 13, 10, B, C.purple);
        const n = ts.length + ' technician' + (ts.length === 1 ? '' : 's'); p.drawText(n, { x: W - M - 10 - F.widthOfTextAtSize(n, 8), y: yy - 13, size: 8, font: F, color: C.purple });
        yy -= 30;
      };
      bar(false);
      for (let i = 0; i < ts.length; i += 2) {
        if (yy - cardH < 40) { footer(p); yy = newPage(); bar(true); }
        for (let k = 0; k < 2 && i + k < ts.length; k++) await card(ts[i + k], M + k * (cardW + 16), yy);
        yy -= cardH + gapY;
      }
      yy -= 6;
    }
    footer(p);
    const bytes = await doc.save();
    save(new Blob([bytes], { type: 'application/pdf' }), `Piano Technician Network ${stamp()}.pdf`);
  }

  window.Exporter = { xlsx, pdf };
})();
