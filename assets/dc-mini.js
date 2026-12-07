/*
 * dc-mini.js — tiny runtime for the Nova Street mockup pages.
 *
 * Each page holds its markup in <template id="view"> (mobile, plus an
 * optional <template id="view-desktop">) and defines
 * `window.Component`, a subclass of DCLogic whose renderVals() returns the
 * values the template binds to. Supported template syntax:
 *   {{ path }}                    text / attribute interpolation (a.b.c, true, false)
 *   onClick="{{ fn }}"            event handler (any on* attribute)
 *   <sc-if value="{{ x }}">       renders children when x is truthy
 *   <sc-for list="{{ xs }}" as="x">  renders children once per item
 *   hint-* attributes             design-tool hints, ignored
 */
(function () {
  'use strict';

  var EXPR = /\{\{\s*([^}]*?)\s*\}\}/g;
  var WHOLE = /^\s*\{\{\s*([^}]*?)\s*\}\}\s*$/;

  function evaluate(expr, scope) {
    if (expr === 'true') return true;
    if (expr === 'false') return false;
    if (expr === 'null') return null;
    if (/^-?\d+(\.\d+)?$/.test(expr)) return Number(expr);
    var parts = expr.split('.');
    var v = scope;
    for (var i = 0; i < parts.length; i++) {
      if (v == null) return undefined;
      v = v[parts[i]];
    }
    return v;
  }

  function interpolate(str, scope) {
    return str.replace(EXPR, function (_, expr) {
      var v = evaluate(expr, scope);
      return v == null ? '' : String(v);
    });
  }

  function attrValue(el, name, scope) {
    var raw = el.getAttribute(name);
    if (raw == null) return undefined;
    var m = raw.match(WHOLE);
    return m ? evaluate(m[1], scope) : raw;
  }

  function processChildren(node, scope, out) {
    for (var c = node.firstChild; c; c = c.nextSibling) {
      var res = processNode(c, scope);
      for (var i = 0; i < res.length; i++) out.push(res[i]);
    }
    return out;
  }

  function processNode(node, scope) {
    if (node.nodeType === 3) {
      return [document.createTextNode(interpolate(node.nodeValue, scope))];
    }
    if (node.nodeType !== 1) return [node.cloneNode(true)];

    var tag = node.localName;
    if (tag === 'sc-if') {
      return attrValue(node, 'value', scope) ? processChildren(node, scope, []) : [];
    }
    if (tag === 'sc-for') {
      var list = attrValue(node, 'list', scope) || [];
      var as = node.getAttribute('as') || 'item';
      var out = [];
      for (var i = 0; i < list.length; i++) {
        var inner = Object.create(scope);
        inner[as] = list[i];
        inner.$index = i;
        processChildren(node, inner, out);
      }
      return out;
    }

    var el = node.cloneNode(false);
    var attrs = Array.prototype.slice.call(node.attributes);
    for (var a = 0; a < attrs.length; a++) {
      var name = attrs[a].name;
      var raw = attrs[a].value;
      if (name.indexOf('hint-') === 0) { el.removeAttribute(name); continue; }
      if (name.indexOf('on') === 0) {
        var m = raw.match(WHOLE);
        if (m) {
          el.removeAttribute(name);
          var fn = evaluate(m[1], scope);
          if (typeof fn === 'function') el.addEventListener(name.slice(2).toLowerCase(), fn);
        }
        continue;
      }
      if (raw.indexOf('{{') !== -1) el.setAttribute(name, interpolate(raw, scope));
    }
    var kids = processChildren(node, scope, []);
    for (var k = 0; k < kids.length; k++) el.appendChild(kids[k]);
    return [el];
  }

  function DCLogic(props) {
    this.props = props || {};
    this.state = {};
  }
  DCLogic.prototype.renderVals = function () { return {}; };
  DCLogic.prototype.setState = function (patch) {
    var next = typeof patch === 'function' ? patch(this.state) : patch;
    this.state = Object.assign({}, this.state, next);
    if (this._mount) this._mount();
  };
  window.DCLogic = DCLogic;

  // Pages may carry a second layout in <template id="view-desktop">; it is
  // used from this width up, and the page switches live when resized.
  var DESKTOP = window.matchMedia('(min-width: 1024px)');

  function boot() {
    var mobile = document.getElementById('view');
    var desktop = document.getElementById('view-desktop');
    var app = document.getElementById('app');
    if (!mobile || !app) return;
    var Comp = window.Component || DCLogic;
    var inst = new Comp({});
    inst._mount = function () {
      var tpl = desktop && DESKTOP.matches ? desktop : mobile;
      document.documentElement.classList.toggle('is-desktop', tpl === desktop);
      var x = window.scrollX, y = window.scrollY;
      var nodes = processChildren(tpl.content, inst.renderVals() || {}, []);
      app.replaceChildren.apply(app, nodes);
      window.scrollTo(x, y);
    };
    if (desktop) DESKTOP.addEventListener('change', function () { inst._mount(); });
    inst._mount();
  }

  // Scripts are at the end of <body>, but Component is defined in the script
  // after this one, so wait until the document is parsed.
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    setTimeout(boot, 0);
  }
})();
