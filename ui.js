/* Presentation helpers shared by the match centre and the predictor. */
(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const { names, sum } = Lab;
  const esc = (x) =>
    String(x ?? '').replace(
      /[&<>"']/g,
      (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
    );
  const icons = {
    brand:
      '<circle cx="12" cy="12" r="10.75" fill="currentColor" stroke="none"/><path fill="#10151d" stroke="none" d="M12 6.8l4.9 3.6-1.9 5.7H9l-1.9-5.7zM10 2h4l-2 3zm11 6 1 4-3-2zm-1 11-3 2-.2-4zM4 19l3 2 .2-4zM3 8l-1 4 3-2z"/>',
    table: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M3 15h18M9 10v10"/>',
    pitch:
      '<rect x="1.5" y="4" width="21" height="16" rx="2"/><circle cx="12" cy="12" r="3"/><path d="M12 4v16M2 9h3v6H2m20-6h-3v6h3"/>',
    chart: '<path d="M3 20h18M5 16v-4m5 4V5m5 11V8m5 8v-6" stroke-width="2.5"/>',
    target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><path d="m12 12 9-9"/>',
    download: '<path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4"/>',
    refresh: '<path d="M20 10a8 8 0 1 0-1.1 6M20 4v6h-6"/>',
    left: '<path d="m15 5-7 7 7 7"/>',
    right: '<path d="m9 5 7 7-7 7"/>',
    down: '<path d="m6 9 6 6 6-6"/>',
    tune: '<path d="M3 7h5m4 0h9M3 17h10m4 0h4"/><circle cx="10" cy="7" r="2.25"/><circle cx="15" cy="17" r="2.25"/>',
    play: '<path d="m7 4 12 8-12 8Z" fill="currentColor"/>',
  };
  const icon = (name) =>
    '<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' +
    icons[name] +
    '</svg>';
  document.querySelectorAll('[data-icon]').forEach((i) => (i.innerHTML = icon(i.dataset.icon)));
  const kits = {
    ARS: ['#eb3346', '#fafafa', 1],
    MCI: ['#86cdf5', '#eefaff', 0],
    LIV: ['#e3223e', '#ffdf90', 0],
    MUN: ['#ed3744', '#201d21', 0],
    CHE: ['#235de2', '#fff', 0],
    BHA: ['#2877ec', '#fff', 2],
    BRE: ['#ec3541', '#fff', 2],
    LEE: ['#f2f3f5', '#edc234', 0],
    AVL: ['#9b345b', '#98dafb', 1],
    NEW: ['#272d37', '#eee', 2],
    BOU: ['#e33643', '#161f2b', 2],
    TOT: ['#f8f9fc', '#26335e', 0],
    HUL: ['#ffae27', '#242026', 2],
    EVE: ['#2763e4', '#f7f7ff', 0],
    NFO: ['#fa4355', '#fff', 0],
    FUL: ['#f5f5f2', '#21242e', 1],
    CRY: ['#2174ed', '#fc414e', 2],
    SUN: ['#f04b4e', '#fff', 2],
    COV: ['#6dd3fd', '#15345c', 0],
    IPS: ['#4478ea', '#f8fdff', 0],
    WHU: ['#8b3050', '#97dfff', 1],
    BUR: ['#802d50', '#bcdfff', 1],
    WOL: ['#f7b220', '#171926', 0],
  };
  function shirt(k, big = false) {
    const [main, trim, style] = kits[k] || ['#9caec7', '#f5f7ff', 0];
    const stripes =
      style === 2 ? '<path d="M33 18v70m17-68v68m17-70v70" stroke="' + trim + '" stroke-width="8"/>' : '';
    const sleeve = style === 1 ? trim : main;
    return (
      '<svg class="kit' +
      (big ? ' kitBig' : '') +
      '" aria-hidden="true" viewBox="0 0 100 100">' +
      '<path d="M25 12 8 23 1 45l19 9 6-13v49q24 4 48 0V41l6 13 19-9-7-22-17-11-13-5Q51 22 38 7Z" fill="' +
      main +
      '" stroke="#fff" stroke-opacity=".17" stroke-width="2"/>' +
      '<path d="M25 12 8 23 1 45l19 9 6-13 4-18ZM75 12l17 11 7 22-19 9-6-13-4-18Z" fill="' +
      sleeve +
      '"/>' +
      stripes +
      '<path d="m3 41 19 9m75-9-19 9M36 8Q49 29 64 8" stroke="' +
      trim +
      '" stroke-width="5" fill="none"/>' +
      '<path d="m26 40 5-16 1 57 13 6h24l5-47v50q-24 4-48 0Z" opacity=".14"/><path d="m39 7q11 15 22 0" fill="#132334"/>' +
      (big
        ? '<path d="M60 29h8v7l-4 3-4-3Z" fill="' +
          trim +
          '"/><path d="M33 31h7m-7 3h4M18 17l11 6m53-6-11 6M28 84h44" stroke="#fff" opacity=".48" stroke-width="1.8"/><text x="50" y="57" fill="' +
          (main.startsWith('#f') ? '#121721' : '#fff') +
          '" text-anchor="middle" font-size="14" font-weight="800">' +
          esc(k) +
          '</text>'
        : '') +
      '</svg>'
    );
  }
  const short = (k) =>
    ({
      MCI: 'Man City',
      MUN: 'Man United',
      BHA: 'Brighton',
      BOU: 'Bournemouth',
      TOT: 'Spurs',
      EVE: 'Everton',
      LEE: 'Leeds',
      NFO: 'Nottm Forest',
      NEW: 'Newcastle',
      COV: 'Coventry',
      IPS: 'Ipswich',
      WOL: 'Wolves',
      WHU: 'West Ham',
    })[k] ||
    names[k] ||
    k;
  const club = (k) =>
    shirt(k) +
    '<span class="fullName">' +
    esc(names[k]) +
    '</span><span class="shortName">' +
    esc(short(k)) +
    '</span>';
  const ordinal = (n) =>
    n + ([11, 12, 13].includes(n % 100) ? 'th' : { 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] || 'th');
  const percent = (v, d = 1) =>
    v == null
      ? '–'
      : (v > 0 && v < 0.001 && d === 1
          ? '&lt;0.1'
          : v < 1 && v > 0.999 && d === 1
            ? '&gt;99.9'
            : (100 * v).toFixed(d)) + '%';
  const signed = (v, dp = 0) => (v > 0 ? '+' : '') + v.toFixed(dp);
  const date = (s, time = false) =>
    new Date(s).toLocaleString('en-GB', {
      timeZone: 'Europe/London',
      day: 'numeric',
      month: 'short',
      ...(time ? { hour: '2-digit', minute: '2-digit' } : {}),
    });
  const day = (d) => new Date(d).toLocaleDateString('sv-SE', { timeZone: 'Europe/London' });
  const gameTime = (g) =>
    g.pending ? 'Postponed' : g.rearranged ? 'Date pending' : date(g.d, g.d.length > 10);
  const options = (keys, k) =>
    [...keys]
      .sort((x, y) => names[x].localeCompare(names[y]))
      .map(
        (x) =>
          '<option value="' + x + '" ' + (x === k ? 'selected' : '') + '>' + esc(names[x]) + '</option>'
      )
      .join('');
  function split(p) {
    const parts = p.probs.map((x) => Math.floor(x * 100));
    const order = p.probs.map((v, i) => ({ i, r: v * 100 - parts[i] })).sort((a, b) => b.r - a.r);
    for (let j = 0; j < 100 - sum(parts); j++) parts[order[j].i]++;
    return parts;
  }
  function probabilities(p, h, a) {
    const v = split(p);
    return (
      '<div class="probRow">' +
      v
        .map(
          (x, i) =>
            '<span class="' +
            (p.pick === i ? 'favourite' : '') +
            '">' +
            esc([h, 'Draw', a][i]) +
            ' <b>' +
            x +
            '%</b></span>'
        )
        .join('') +
      '</div><div class="probBar">' +
      v.map((x, i) => '<i style="width:' + x + '%"></i>').join('') +
      '</div>'
    );
  }
  function csv(file, rows) {
    const body = rows
      .map((r) =>
        r
          .map(
            (t) =>
              '"' +
              String(typeof t === 'string' && /^[=+@-]/.test(t) ? "'" + t : (t ?? '')).replace(/"/g, '""') +
              '"'
          )
          .join(',')
      )
      .join('\r\n');
    const url = URL.createObjectURL(new Blob(['\ufeff', body], { type: 'text/csv;charset=utf-8;' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = file;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }
  globalThis.UI = {
    $,
    esc,
    icon,
    shirt,
    short,
    kit: (k) => kits[k]?.[0] || '#b9dcfc',
    club,
    ordinal,
    percent,
    signed,
    date,
    day,
    gameTime,
    options,
    probabilities,
    csv,
  };
})();
