# json-formatter

![](docs/screenshot.png)

a small json tool i kept needing while doing api work. paste json, get a pretty version, a collapsible tree, and a few numbers about it. there is also a diff panel for when you want to see what changed between two blobs.

## what it does

- validates as you type, with line and column on parse failure
- pretty print with 2 spaces, 4 spaces, or tabs
- collapsible tree view with object and array sizes shown next to the node
- diff between two json blobs, path-keyed, with add/remove/change markers
- stats panel: total keys, max depth, total array items, string and number counts, bytes input vs minified, and the saving percent

## running it

three files, no build, no network.

```
git clone https://github.com/secanakbulut/json-formatter.git
cd json-formatter
open index.html
```

double clicking `index.html` works too.

## where to look in the code

- `index.html` is the layout. three panes: input, output (pretty/tree/diff tabs), stats sidebar.
- `style.css` is a dark theme, all colors are css variables at the top.
- `app.js` is the logic. the bits that were actually fun to write:
  - `walk()` does a single pass over the parsed value to collect everything for the stats panel. depth, keys, items, strings, numbers.
  - `locate()` recovers line and column from the parse error message. v8 only gives you the byte offset, so we walk the raw text counting newlines until we hit it. firefox already includes line/column so we read those if present.
  - `diff()` is a recursive structural diff keyed by json path. it does not try to be clever about array reordering, it compares index by index.
  - `buildTree()` builds the dom for the tree view and wires up click-to-collapse.

## stack

vanilla html, css, js. no dependencies. nothing leaves the page.

## license

PolyForm Noncommercial 1.0.0. free for personal use, learning, hobby work. not for resale or commercial use without a separate arrangement.
