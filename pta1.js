/* PT-A1 tuning readings: parsing, graph score and graphs.
   Uses the same reference curve and scoring as Piano Tuning Graph Maker. */
(function () {
  const NAMES = ['A', 'A#', 'B', 'C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#'];
  const REF = [-12,-11,-10,-9,-8,-8,-7,-6,-6,-6,-5,-5,-4,-4,-4,-3,-3,-3,-3,-2,-2,-2,-2,-2,-2,-2,-2,-2,-2,-2,-2,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,0,0,0,0,0,0,0,0,0,0,0,1,1,1,1,1,2,2,2,2,3,3,3,4,4,4,5,5,6,7,8,9,10,11,12,13,15,16,18,20,22,24,27,29,32,35];
  const TM0 = 33, TM1 = 45, ANCHOR = 37;
  const RULES = { tol: 1, pts: 3, weight: 2, flag: 3 };
  const num = v => { const n = parseFloat(String(v).replace(',', '.')); return isFinite(n) ? n : null; };
  const kname = i => NAMES[(i - 1) % 12] + i;
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // QR or CSV text from the PT-A1 → { raw: [88 values or null], stamp }
  function parse(txt) {
    const toks = String(txt || '').trim().split(/[,\r\n\t;]+/).map(t => t.trim()).filter(Boolean);
    let stamp = null; const vals = [];
    for (const t of toks) {
      if (/^\d{4}[\/-]\d{1,2}[\/-]\d{1,2}/.test(t)) { stamp = t; continue; }
      if (/^n$/i.test(t)) { vals.push(null); continue; }
      const n = num(t); if (n != null) vals.push(n);
    }
    if (!vals.length) throw new Error('No readings found in that text.');
    const raw = Array.from({ length: 88 }, (_, i) => i < vals.length ? vals[i] : null);
    return { raw, stamp, count: vals.length, measured: raw.filter(v => v != null).length };
  }
  // compact storage: "-12,-10,N,..."
  const pack = raw => raw.map(v => v == null ? 'N' : String(Math.round(v * 10) / 10)).join(',');
  const unpack = s => { if (!s) return null; try { return parse(s).raw; } catch (e) { return null; } };

  function compute(raw) {
    const a = raw[ANCHOR - 1], sh = a == null ? 0 : -1 - a;
    const adj = raw.map(v => v == null ? null : Math.round((v + sh) * 10) / 10);
    const dev = adj.map((v, i) => v == null ? null : Math.round((v - REF[i]) * 10) / 10);
    let sw = 0, sd = 0, max = 0, maxK = 0, bad = 0, m = 0;
    dev.forEach((d, i) => {
      if (d == null) return; m++;
      const k = i + 1, wt = (k >= TM0 && k <= TM1) ? RULES.weight : 1;
      sw += wt; sd += wt * Math.abs(d);
      if (Math.abs(d) > max) { max = Math.abs(d); maxK = k; }
      if (Math.abs(d) > RULES.flag) bad++;
    });
    const avg = sw ? sd / sw : null;
    const score = avg == null ? null : Math.max(0, Math.min(15, Math.round((15 - RULES.pts * Math.max(0, avg - RULES.tol)) * 2) / 2));
    return { shift: sh, adj, dev, avg, max, maxK: maxK ? kname(maxK) : '', bad, measured: m, score };
  }

  // Graph of one or more sessions on the same axes, with the reference curve dashed.
  // series: [{ raw, label, color }]
  function svg(series, opts) {
    opts = opts || {};
    const W = 900, H = opts.height || 360, ml = 42, mr = 12, mt = 14, mb = 34, pw = W - ml - mr, ph = H - mt - mb;
    const comps = series.map(s => Object.assign({}, s, { c: compute(s.raw) }));
    let hi = 40, lo = -20;
    comps.forEach(s => s.c.adj.forEach(v => { if (v != null) { hi = Math.max(hi, v + 3); lo = Math.min(lo, v - 3); } }));
    hi = Math.ceil(hi / 10) * 10; lo = Math.floor(lo / 10) * 10;
    const x = k => ml + (k - 0.5) * (pw / 88), y = v => mt + (hi - v) * (ph / (hi - lo));
    let o = `<svg viewBox="0 0 ${W} ${H}" class="graph" role="img" aria-label="${esc(opts.title || 'Tuning graph')}" font-family="inherit">`;
    for (let v = lo; v <= hi; v += 5) {
      const major = v % 10 === 0;
      o += `<line x1="${ml}" x2="${W - mr}" y1="${y(v)}" y2="${y(v)}" stroke="${v === 0 ? '#7a8a96' : major ? '#d5dde3' : '#eef2f5'}" stroke-width="${v === 0 ? 1.2 : 1}"/>`;
      if (major) o += `<text x="${ml - 6}" y="${y(v) + 4}" text-anchor="end" font-size="11" fill="#6b7a86">${v > 0 ? '+' + v : v}</text>`;
    }
    for (let k = 4; k <= 88; k += 12) o += `<text x="${x(k)}" y="${H - 12}" text-anchor="middle" font-size="11" fill="#6b7a86">${kname(k)}</text>`;
    o += `<rect x="${x(TM0) - pw / 176}" y="${mt}" width="${(TM1 - TM0 + 1) * pw / 88}" height="${ph}" fill="#0f3d5c" opacity=".04"/>`;
    o += `<polyline points="${REF.map((v, i) => x(i + 1) + ',' + y(v)).join(' ')}" fill="none" stroke="#15201b" stroke-width="1.2" stroke-dasharray="5 4"/>`;
    comps.forEach(s => {
      const segs = []; let cur = [];
      s.c.adj.forEach((v, i) => { if (v == null) { if (cur.length) segs.push(cur); cur = []; } else cur.push(x(i + 1) + ',' + y(v)); });
      if (cur.length) segs.push(cur);
      segs.forEach(p => { o += `<polyline points="${p.join(' ')}" fill="none" stroke="${s.color}" stroke-width="1.8" stroke-linejoin="round"/>`; });
      if (series.length === 1) s.c.adj.forEach((v, i) => { if (v != null) o += `<circle cx="${x(i + 1)}" cy="${y(v)}" r="2" fill="${s.color}"><title>${kname(i + 1)}: ${v > 0 ? '+' : ''}${v} (ref ${REF[i]})</title></circle>`; });
    });
    o += '</svg>';
    return o;
  }

  window.PTA1 = { parse, pack, unpack, compute, svg, kname, REF };
})();
