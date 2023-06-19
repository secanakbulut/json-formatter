// json formatter, first pass.
// paste, parse, pretty print, count a few things.

(function () {
  var src = document.getElementById('src');
  var pretty = document.getElementById('pretty');
  var status = document.getElementById('status');

  var stKeys = document.getElementById('stKeys');
  var stDepth = document.getElementById('stDepth');
  var stItems = document.getElementById('stItems');
  var stBytesIn = document.getElementById('stBytesIn');

  function walk(value) {
    var s = { keys: 0, depth: 0, items: 0 };
    function rec(v, d) {
      if (d > s.depth) s.depth = d;
      if (v === null || typeof v !== 'object') return;
      if (Array.isArray(v)) {
        s.items += v.length;
        for (var i = 0; i < v.length; i++) rec(v[i], d + 1);
        return;
      }
      var ks = Object.keys(v);
      s.keys += ks.length;
      for (var j = 0; j < ks.length; j++) rec(v[ks[j]], d + 1);
    }
    rec(value, 1);
    return s;
  }

  function fmtBytes(n) {
    if (n < 1024) return n + ' B';
    if (n < 1024 * 1024) return (n / 1024).toFixed(1) + ' KB';
    return (n / 1024 / 1024).toFixed(2) + ' MB';
  }

  function reset() {
    stKeys.textContent = '-';
    stDepth.textContent = '-';
    stItems.textContent = '-';
    stBytesIn.textContent = '-';
  }

  function render() {
    var raw = src.value;
    if (!raw.trim()) {
      status.className = 'status idle';
      status.textContent = 'waiting for input';
      pretty.textContent = '';
      reset();
      return;
    }

    var value;
    try {
      value = JSON.parse(raw);
    } catch (e) {
      status.className = 'status err';
      status.textContent = e.message;
      pretty.textContent = '';
      reset();
      return;
    }

    pretty.textContent = JSON.stringify(value, null, 2);

    var s = walk(value);
    stKeys.textContent = s.keys;
    stDepth.textContent = s.depth;
    stItems.textContent = s.items;
    stBytesIn.textContent = fmtBytes(new Blob([raw]).size);

    status.className = 'status ok';
    status.textContent = 'valid json';
  }

  src.addEventListener('input', render);
  render();
})();
