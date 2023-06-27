// json formatter, validator, tree, diff, stats.
// no deps. parsing uses native JSON.parse, error position is recovered
// from the message because v8 and friends do not expose it directly.

(function () {
  var src = document.getElementById('src');
  var src2 = document.getElementById('src2');
  var pretty = document.getElementById('pretty');
  var tree = document.getElementById('tree');
  var diffOut = document.getElementById('diffOut');
  var status = document.getElementById('status');
  var indentSel = document.getElementById('indent');

  var stKeys = document.getElementById('stKeys');
  var stDepth = document.getElementById('stDepth');
  var stItems = document.getElementById('stItems');
  var stStrings = document.getElementById('stStrings');
  var stNumbers = document.getElementById('stNumbers');
  var stBytesIn = document.getElementById('stBytesIn');
  var stBytesMin = document.getElementById('stBytesMin');
  var stSaving = document.getElementById('stSaving');

  var lastValue = undefined;
  var lastValid = false;

  // ---- parse error location -----------------------------------------------
  // JSON.parse messages look like:
  //   Unexpected token } in JSON at position 42
  //   Unexpected end of JSON input
  //   Expected ',' or ']' after array element in JSON at position 17
  // we pull the offset and walk the raw text to find line/col.
  function locate(raw, err) {
    var msg = err && err.message ? err.message : String(err);
    var m = msg.match(/position\s+(\d+)/);
    if (!m) {
      // some engines: "at line X column Y"
      var ml = msg.match(/line\s+(\d+)\s+column\s+(\d+)/i);
      if (ml) return { line: +ml[1], col: +ml[2], pos: -1, msg: msg };
      return { line: 0, col: 0, pos: -1, msg: msg };
    }
    var pos = +m[1];
    var line = 1, col = 1;
    for (var i = 0; i < pos && i < raw.length; i++) {
      if (raw.charCodeAt(i) === 10) { line++; col = 1; }
      else col++;
    }
    return { line: line, col: col, pos: pos, msg: msg };
  }

  // ---- pretty print --------------------------------------------------------
  function indentString() {
    var v = indentSel.value;
    if (v === 'tab') return '\t';
    return ' '.repeat(parseInt(v, 10));
  }

  function highlightJSON(text) {
    // tokenize a JSON.stringify output. it is well formed so a regex walk works.
    return text.replace(
      /("(?:\\.|[^"\\])*"\s*:)|("(?:\\.|[^"\\])*")|\b(true|false)\b|\b(null)\b|(-?\d+(?:\.\d+)?(?:[eE][+\-]?\d+)?)|([{}\[\],])/g,
      function (_, key, str, bool, nul, num, p) {
        if (key) return '<span class="tok-key">' + escapeHTML(key) + '</span>';
        if (str) return '<span class="tok-str">' + escapeHTML(str) + '</span>';
        if (bool) return '<span class="tok-bool">' + bool + '</span>';
        if (nul) return '<span class="tok-null">' + nul + '</span>';
        if (num) return '<span class="tok-num">' + num + '</span>';
        if (p) return '<span class="tok-punct">' + p + '</span>';
        return '';
      }
    );
  }

  function escapeHTML(s) {
    return s.replace(/[&<>]/g, function (c) {
      return c === '&' ? '&amp;' : c === '<' ? '&lt;' : '&gt;';
    });
  }

  // ---- stats ---------------------------------------------------------------
  // walks the parsed value once, collecting everything we want to show.
  function walk(value) {
    var s = { keys: 0, depth: 0, items: 0, strings: 0, numbers: 0, bools: 0, nulls: 0 };
    function rec(v, d) {
      if (d > s.depth) s.depth = d;
      if (v === null) { s.nulls++; return; }
      var t = typeof v;
      if (t === 'string') { s.strings++; return; }
      if (t === 'number') { s.numbers++; return; }
      if (t === 'boolean') { s.bools++; return; }
      if (Array.isArray(v)) {
        s.items += v.length;
        for (var i = 0; i < v.length; i++) rec(v[i], d + 1);
        return;
      }
      if (t === 'object') {
        var ks = Object.keys(v);
        s.keys += ks.length;
        for (var j = 0; j < ks.length; j++) rec(v[ks[j]], d + 1);
      }
    }
    rec(value, 1);
    return s;
  }

  function fmtBytes(n) {
    if (n < 1024) return n + ' B';
    if (n < 1024 * 1024) return (n / 1024).toFixed(1) + ' KB';
    return (n / 1024 / 1024).toFixed(2) + ' MB';
  }

  // ---- tree view -----------------------------------------------------------
  function buildTree(value, key) {
    var row = document.createElement('div');
    row.className = 't-row';

    var head = document.createElement('div');
    var toggle = document.createElement('span');
    toggle.className = 't-toggle';

    var label = document.createElement('span');
    if (key !== undefined) {
      var k = document.createElement('span');
      k.className = 't-key';
      k.textContent = (typeof key === 'number') ? '[' + key + ']' : '"' + key + '"';
      label.appendChild(k);
      label.appendChild(document.createTextNode(': '));
    }

    var preview = document.createElement('span');
    var meta = document.createElement('span');
    meta.className = 't-meta';

    if (value === null) {
      toggle.textContent = ' ';
      preview.className = 'tok-null';
      preview.textContent = 'null';
    } else if (Array.isArray(value)) {
      toggle.textContent = value.length ? '▾' : ' ';
      preview.className = 'tok-punct';
      preview.textContent = '[' + (value.length ? '' : ']');
      meta.textContent = value.length ? value.length + ' items' : '';
    } else if (typeof value === 'object') {
      var ks = Object.keys(value);
      toggle.textContent = ks.length ? '▾' : ' ';
      preview.className = 'tok-punct';
      preview.textContent = '{' + (ks.length ? '' : '}');
      meta.textContent = ks.length ? ks.length + ' keys' : '';
    } else if (typeof value === 'string') {
      toggle.textContent = ' ';
      preview.className = 'tok-str';
      preview.textContent = JSON.stringify(value);
    } else if (typeof value === 'number') {
      toggle.textContent = ' ';
      preview.className = 'tok-num';
      preview.textContent = String(value);
    } else if (typeof value === 'boolean') {
      toggle.textContent = ' ';
      preview.className = 'tok-bool';
      preview.textContent = String(value);
    }

    head.appendChild(toggle);
    head.appendChild(label);
    head.appendChild(preview);
    head.appendChild(meta);
    row.appendChild(head);

    if (Array.isArray(value) && value.length) {
      var c = document.createElement('div');
      c.className = 't-children';
      for (var i = 0; i < value.length; i++) c.appendChild(buildTree(value[i], i));
      row.appendChild(c);
      toggle.addEventListener('click', function () {
        row.classList.toggle('t-collapsed');
        toggle.textContent = row.classList.contains('t-collapsed') ? '▸' : '▾';
      });
    } else if (value && typeof value === 'object' && Object.keys(value).length) {
      var c2 = document.createElement('div');
      c2.className = 't-children';
      var keys = Object.keys(value);
      for (var j = 0; j < keys.length; j++) c2.appendChild(buildTree(value[keys[j]], keys[j]));
      row.appendChild(c2);
      toggle.addEventListener('click', function () {
        row.classList.toggle('t-collapsed');
        toggle.textContent = row.classList.contains('t-collapsed') ? '▸' : '▾';
      });
    }

    return row;
  }

  // ---- diff ----------------------------------------------------------------
  // shallow recursive diff. returns lines describing add/remove/change.
  function diff(a, b, path) {
    var out = [];
    path = path || '$';

    if (sameType(a, b) === false) {
      out.push({ kind: 'chg', path: path, a: a, b: b });
      return out;
    }

    if (a && typeof a === 'object' && !Array.isArray(a)) {
      var ak = Object.keys(a), bk = Object.keys(b);
      var seen = {};
      for (var i = 0; i < ak.length; i++) {
        var k = ak[i]; seen[k] = 1;
        if (!(k in b)) out.push({ kind: 'del', path: path + '.' + k, a: a[k] });
        else out = out.concat(diff(a[k], b[k], path + '.' + k));
      }
      for (var j = 0; j < bk.length; j++) {
        if (!seen[bk[j]]) out.push({ kind: 'add', path: path + '.' + bk[j], b: b[bk[j]] });
      }
      return out;
    }

    if (Array.isArray(a)) {
      var n = Math.max(a.length, b.length);
      for (var x = 0; x < n; x++) {
        if (x >= a.length) out.push({ kind: 'add', path: path + '[' + x + ']', b: b[x] });
        else if (x >= b.length) out.push({ kind: 'del', path: path + '[' + x + ']', a: a[x] });
        else out = out.concat(diff(a[x], b[x], path + '[' + x + ']'));
      }
      return out;
    }

    if (a !== b) out.push({ kind: 'chg', path: path, a: a, b: b });
    return out;
  }

  function sameType(a, b) {
    if (a === null || b === null) return a === b ? true : (a === null && b === null);
    if (Array.isArray(a) !== Array.isArray(b)) return false;
    return typeof a === typeof b;
  }

  function renderDiff(rows) {
    if (!rows.length) {
      diffOut.innerHTML = '<span class="diff-same">no differences.</span>';
      return;
    }
    var html = rows.map(function (r) {
      if (r.kind === 'add') return '<span class="diff-add">+ ' + escapeHTML(r.path) + '  ' + escapeHTML(JSON.stringify(r.b)) + '</span>';
      if (r.kind === 'del') return '<span class="diff-del">- ' + escapeHTML(r.path) + '  ' + escapeHTML(JSON.stringify(r.a)) + '</span>';
      return '<span class="diff-chg">~ ' + escapeHTML(r.path) + '  ' + escapeHTML(JSON.stringify(r.a)) + ' -> ' + escapeHTML(JSON.stringify(r.b)) + '</span>';
    }).join('\n');
    diffOut.innerHTML = html;
  }

  // ---- main loop -----------------------------------------------------------
  function render() {
    var raw = src.value;
    if (!raw.trim()) {
      status.className = 'status idle';
      status.textContent = 'waiting for input';
      pretty.textContent = '';
      tree.innerHTML = '';
      resetStats();
      lastValid = false;
      return;
    }

    var value;
    try {
      value = JSON.parse(raw);
    } catch (e) {
      var info = locate(raw, e);
      status.className = 'status err';
      var where = info.line ? (' at line ' + info.line + ', column ' + info.col) : '';
      status.textContent = info.msg + where;
      pretty.textContent = '';
      tree.innerHTML = '';
      resetStats();
      lastValid = false;
      return;
    }

    lastValue = value;
    lastValid = true;

    var indent = indentString();
    var prettyText = JSON.stringify(value, null, indent);
    var minified = JSON.stringify(value);

    pretty.innerHTML = highlightJSON(prettyText);

    tree.innerHTML = '';
    tree.appendChild(buildTree(value));

    var s = walk(value);
    stKeys.textContent = s.keys;
    stDepth.textContent = s.depth;
    stItems.textContent = s.items;
    stStrings.textContent = s.strings;
    stNumbers.textContent = s.numbers;

    var bin = new Blob([raw]).size;
    var bmin = new Blob([minified]).size;
    stBytesIn.textContent = fmtBytes(bin);
    stBytesMin.textContent = fmtBytes(bmin);
    var saving = bin > 0 ? Math.max(0, Math.round(((bin - bmin) / bin) * 100)) : 0;
    stSaving.textContent = saving + '%';

    status.className = 'status ok';
    status.textContent = 'valid json';

    renderDiffPanel();
  }

  function renderDiffPanel() {
    if (!lastValid) { diffOut.textContent = ''; return; }
    var raw2 = src2.value.trim();
    if (!raw2) { diffOut.innerHTML = '<span class="diff-same">paste a second blob above.</span>'; return; }
    try {
      var b = JSON.parse(raw2);
      renderDiff(diff(lastValue, b));
    } catch (e) {
      diffOut.innerHTML = '<span class="diff-del">second blob is not valid json.</span>';
    }
  }

  function resetStats() {
    stKeys.textContent = '-';
    stDepth.textContent = '-';
    stItems.textContent = '-';
    stStrings.textContent = '-';
    stNumbers.textContent = '-';
    stBytesIn.textContent = '-';
    stBytesMin.textContent = '-';
    stSaving.textContent = '-';
    diffOut.textContent = '';
  }

  // ---- ui wiring -----------------------------------------------------------
  src.addEventListener('input', render);
  src2.addEventListener('input', renderDiffPanel);
  indentSel.addEventListener('change', render);

  document.getElementById('clear').addEventListener('click', function () {
    src.value = '';
    src2.value = '';
    render();
  });

  document.getElementById('sample').addEventListener('click', function () {
    src.value = JSON.stringify({
      name: "json-formatter",
      version: "1.0.0",
      tags: ["tools", "json", "format"],
      author: { name: "secan", contact: null, active: true },
      counts: { keys: 8, depth: 3 },
      notes: [
        { id: 1, text: "paste any json here" },
        { id: 2, text: "tree view collapses on click" }
      ]
    }, null, 2);
    render();
  });

  document.getElementById('minify').addEventListener('click', function () {
    if (!lastValid) return;
    src.value = JSON.stringify(lastValue);
    render();
  });

  document.getElementById('copy').addEventListener('click', function () {
    if (!lastValid) return;
    var t = JSON.stringify(lastValue, null, indentString());
    navigator.clipboard.writeText(t).then(function () {
      var prev = status.textContent, prevC = status.className;
      status.className = 'status ok';
      status.textContent = 'copied to clipboard';
      setTimeout(function () { status.textContent = prev; status.className = prevC; }, 1200);
    });
  });

  // tabs
  var tabs = document.querySelectorAll('.tab');
  tabs.forEach(function (t) {
    t.addEventListener('click', function () {
      tabs.forEach(function (x) { x.classList.remove('active'); });
      t.classList.add('active');
      var name = t.getAttribute('data-tab');
      ['pretty', 'tree', 'diff'].forEach(function (n) {
        document.getElementById(n).classList.toggle('active', n === name);
      });
    });
  });

  render();
})();
