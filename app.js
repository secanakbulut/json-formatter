// json formatter, validator, tree view, stats.
// no deps.

(function () {
  var src = document.getElementById('src');
  var pretty = document.getElementById('pretty');
  var tree = document.getElementById('tree');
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

  // ---- pretty print --------------------------------------------------------
  function indentString() {
    var v = indentSel.value;
    if (v === 'tab') return '\t';
    return ' '.repeat(parseInt(v, 10));
  }

  function highlightJSON(text) {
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
      status.className = 'status err';
      status.textContent = e.message;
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
  }

  // ---- ui wiring -----------------------------------------------------------
  src.addEventListener('input', render);
  indentSel.addEventListener('change', render);

  document.getElementById('clear').addEventListener('click', function () {
    src.value = '';
    render();
  });

  document.getElementById('sample').addEventListener('click', function () {
    src.value = JSON.stringify({
      name: "json-formatter",
      version: "0.2.0",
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
      ['pretty', 'tree'].forEach(function (n) {
        document.getElementById(n).classList.toggle('active', n === name);
      });
    });
  });

  render();
})();
