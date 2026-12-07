/* Fills the official Yamaha Music Gulf certificate (a PDF form) without needing the font installed:
   the text is drawn with the GT America fonts already embedded in the template, then the form fields are removed. */
(function (root) {
  function winAnsi(s) {
    const map = { '‘': 145, '’': 146, '“': 147, '”': 148, '–': 150, '—': 151, '…': 133 };
    const out = [];
    for (const ch of String(s || '')) {
      const c = ch.codePointAt(0);
      if (map[ch]) out.push(map[ch]);
      else if (c >= 32 && c <= 255 && !(c >= 127 && c < 160)) out.push(c);
      else { const plain = ch.normalize('NFKD').replace(/[̀-ͯ]/g, ''); for (const p of plain) { const pc = p.charCodeAt(0); if (pc >= 32 && pc < 127) out.push(pc); } }
    }
    return out;
  }
  async function fillCertificate(templateBytes, values) {
    const { PDFDocument, PDFName, PDFHexString, PDFArray, PDFNumber } = root.PDFLib;
    const doc = await PDFDocument.load(templateBytes);
    const form = doc.getForm();
    const page = doc.getPage(0);
    const dr = form.acroForm.dict.lookup(PDFName.of('DR')).lookup(PDFName.of('Font'));
    const fonts = {};
    const font = name => {
      if (fonts[name]) return fonts[name];
      const ref = dr.get(PDFName.of(name));
      if (!ref) throw new Error('The certificate template is missing the font ' + name + '.');
      const dict = doc.context.lookup(ref);
      const first = dict.lookup(PDFName.of('FirstChar')).asNumber();
      const widths = dict.lookup(PDFName.of('Widths'), PDFArray).asArray().map(n => n.asNumber());
      const key = page.node.newFontDictionary(name.replace(/[^A-Za-z]/g, ''), ref);
      return (fonts[name] = { key: key.asString ? key.asString().replace(/^\//, '') : String(key).replace(/^\//, ''), keyName: key, first, widths });
    };
    const width = (f, codes, size) => codes.reduce((a, c) => a + (f.widths[c - f.first] || 500), 0) / 1000 * size;
    const ops = [];
    const fields = {};
    form.getFields().forEach(fl => { fields[fl.getName()] = fl; });
    Object.keys(values).forEach(name => {
      const fl = fields[name]; if (!fl) return;
      const w = fl.acroField.getWidgets()[0], r = w.getRectangle();
      const da = String(fl.acroField.dict.get(PDFName.of('DA')) || w.dict.get(PDFName.of('DA')) || '');
      const m = /\/([^\s]+)\s+([\d.]+)\s+Tf/.exec(da) || [null, 'GTAmericaY-Regular', '14'];
      const f = font(m[1]);
      const lines = String(values[name]).split('\n').filter(l => l !== '' || true);
      let size = Number(m[2]);
      const lineCodes = lines.map(winAnsi);
      while (size > 7 && Math.max(...lineCodes.map(c => width(f, c, size))) > r.width - 4) size -= 0.5;
      const lead = size * 1.15, total = lead * (lines.length - 1);
      lineCodes.forEach((codes, i) => {
        const tw = width(f, codes, size);
        const x = r.x + (r.width - tw) / 2;
        const y = r.y + r.height / 2 + total / 2 - i * lead - size * 0.35;
        const hex = codes.map(c => c.toString(16).padStart(2, '0')).join('');
        ops.push(`BT /${f.key} ${size} Tf 0 g ${x.toFixed(2)} ${y.toFixed(2)} Td <${hex}> Tj ET`);
      });
    });
    Object.values(fields).forEach(fl => { try { form.removeField(fl); } catch (e) {} });
    const stream = doc.context.flateStream('q ' + ops.join('\n') + ' Q');
    const ref = doc.context.register(stream);
    page.node.addContentStream(ref);
    doc.setTitle('Certificate of Achievement - ' + String(values.Name || ''));
    return doc.save();
  }
  root.fillCertificate = fillCertificate;
})(typeof window !== 'undefined' ? window : globalThis);
