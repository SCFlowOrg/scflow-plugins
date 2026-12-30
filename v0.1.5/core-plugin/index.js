var __create = Object.create;
var __getProtoOf = Object.getPrototypeOf;
var __defProp = Object.defineProperty;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
function __accessProp(key) {
  return this[key];
}
var __toESMCache_node;
var __toESMCache_esm;
var __toESM = (mod, isNodeMode, target) => {
  var canCache = mod != null && typeof mod === "object";
  if (canCache) {
    var cache = isNodeMode ? __toESMCache_node ??= new WeakMap : __toESMCache_esm ??= new WeakMap;
    var cached = cache.get(mod);
    if (cached)
      return cached;
  }
  target = mod != null ? __create(__getProtoOf(mod)) : {};
  const to = isNodeMode || !mod || !mod.__esModule || !__hasOwnProp.call(mod, "default") ? __defProp(target, "default", { value: mod, enumerable: true }) : target;
  if (mod && typeof mod === "object" || typeof mod === "function") {
    for (let key of __getOwnPropNames(mod))
      if (!__hasOwnProp.call(to, key))
        __defProp(to, key, {
          get: __accessProp.bind(mod, key),
          enumerable: true
        });
  }
  if (canCache)
    cache.set(mod, to);
  return to;
};
var __commonJS = (cb, mod) => () => (mod || cb((mod = { exports: {} }).exports, mod), mod.exports);
var __returnValue = (v) => v;
function __exportSetter(name, newValue) {
  this[name] = __returnValue.bind(null, newValue);
}
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, {
      get: all[name],
      enumerable: true,
      configurable: true,
      set: __exportSetter.bind(all, name)
    });
};
var __esm = (fn, res, err) => () => {
  if (fn)
    try {
      res = fn(fn = 0);
    } catch (e) {
      err = [e];
    }
  if (err)
    throw err[0];
  return res;
};

// ../../../node_modules/ajv/dist/compile/codegen/code.js
var require_code = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  exports.regexpCode = exports.getEsmExportName = exports.getProperty = exports.safeStringify = exports.stringify = exports.strConcat = exports.addCodeArg = exports.str = exports._ = exports.nil = exports._Code = exports.Name = exports.IDENTIFIER = exports._CodeOrName = undefined;

  class _CodeOrName {
  }
  exports._CodeOrName = _CodeOrName;
  exports.IDENTIFIER = /^[a-z$_][a-z$_0-9]*$/i;

  class Name extends _CodeOrName {
    constructor(s) {
      super();
      if (!exports.IDENTIFIER.test(s))
        throw new Error("CodeGen: name must be a valid identifier");
      this.str = s;
    }
    toString() {
      return this.str;
    }
    emptyStr() {
      return false;
    }
    get names() {
      return { [this.str]: 1 };
    }
  }
  exports.Name = Name;

  class _Code extends _CodeOrName {
    constructor(code) {
      super();
      this._items = typeof code === "string" ? [code] : code;
    }
    toString() {
      return this.str;
    }
    emptyStr() {
      if (this._items.length > 1)
        return false;
      const item = this._items[0];
      return item === "" || item === '""';
    }
    get str() {
      var _a;
      return (_a = this._str) !== null && _a !== undefined ? _a : this._str = this._items.reduce((s, c) => `${s}${c}`, "");
    }
    get names() {
      var _a;
      return (_a = this._names) !== null && _a !== undefined ? _a : this._names = this._items.reduce((names, c) => {
        if (c instanceof Name)
          names[c.str] = (names[c.str] || 0) + 1;
        return names;
      }, {});
    }
  }
  exports._Code = _Code;
  exports.nil = new _Code("");
  function _(strs, ...args) {
    const code = [strs[0]];
    let i = 0;
    while (i < args.length) {
      addCodeArg(code, args[i]);
      code.push(strs[++i]);
    }
    return new _Code(code);
  }
  exports._ = _;
  var plus = new _Code("+");
  function str(strs, ...args) {
    const expr = [safeStringify(strs[0])];
    let i = 0;
    while (i < args.length) {
      expr.push(plus);
      addCodeArg(expr, args[i]);
      expr.push(plus, safeStringify(strs[++i]));
    }
    optimize(expr);
    return new _Code(expr);
  }
  exports.str = str;
  function addCodeArg(code, arg) {
    if (arg instanceof _Code)
      code.push(...arg._items);
    else if (arg instanceof Name)
      code.push(arg);
    else
      code.push(interpolate(arg));
  }
  exports.addCodeArg = addCodeArg;
  function optimize(expr) {
    let i = 1;
    while (i < expr.length - 1) {
      if (expr[i] === plus) {
        const res = mergeExprItems(expr[i - 1], expr[i + 1]);
        if (res !== undefined) {
          expr.splice(i - 1, 3, res);
          continue;
        }
        expr[i++] = "+";
      }
      i++;
    }
  }
  function mergeExprItems(a, b) {
    if (b === '""')
      return a;
    if (a === '""')
      return b;
    if (typeof a == "string") {
      if (b instanceof Name || a[a.length - 1] !== '"')
        return;
      if (typeof b != "string")
        return `${a.slice(0, -1)}${b}"`;
      if (b[0] === '"')
        return a.slice(0, -1) + b.slice(1);
      return;
    }
    if (typeof b == "string" && b[0] === '"' && !(a instanceof Name))
      return `"${a}${b.slice(1)}`;
    return;
  }
  function strConcat(c1, c2) {
    return c2.emptyStr() ? c1 : c1.emptyStr() ? c2 : str`${c1}${c2}`;
  }
  exports.strConcat = strConcat;
  function interpolate(x) {
    return typeof x == "number" || typeof x == "boolean" || x === null ? x : safeStringify(Array.isArray(x) ? x.join(",") : x);
  }
  function stringify(x) {
    return new _Code(safeStringify(x));
  }
  exports.stringify = stringify;
  function safeStringify(x) {
    return JSON.stringify(x).replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
  }
  exports.safeStringify = safeStringify;
  function getProperty(key) {
    return typeof key == "string" && exports.IDENTIFIER.test(key) ? new _Code(`.${key}`) : _`[${key}]`;
  }
  exports.getProperty = getProperty;
  function getEsmExportName(key) {
    if (typeof key == "string" && exports.IDENTIFIER.test(key)) {
      return new _Code(`${key}`);
    }
    throw new Error(`CodeGen: invalid export name: ${key}, use explicit $id name mapping`);
  }
  exports.getEsmExportName = getEsmExportName;
  function regexpCode(rx) {
    return new _Code(rx.toString());
  }
  exports.regexpCode = regexpCode;
});

// ../../../node_modules/ajv/dist/compile/codegen/scope.js
var require_scope = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  exports.ValueScope = exports.ValueScopeName = exports.Scope = exports.varKinds = exports.UsedValueState = undefined;
  var code_1 = require_code();

  class ValueError extends Error {
    constructor(name) {
      super(`CodeGen: "code" for ${name} not defined`);
      this.value = name.value;
    }
  }
  var UsedValueState;
  (function(UsedValueState) {
    UsedValueState[UsedValueState["Started"] = 0] = "Started";
    UsedValueState[UsedValueState["Completed"] = 1] = "Completed";
  })(UsedValueState || (exports.UsedValueState = UsedValueState = {}));
  exports.varKinds = {
    const: new code_1.Name("const"),
    let: new code_1.Name("let"),
    var: new code_1.Name("var")
  };

  class Scope {
    constructor({ prefixes, parent } = {}) {
      this._names = {};
      this._prefixes = prefixes;
      this._parent = parent;
    }
    toName(nameOrPrefix) {
      return nameOrPrefix instanceof code_1.Name ? nameOrPrefix : this.name(nameOrPrefix);
    }
    name(prefix) {
      return new code_1.Name(this._newName(prefix));
    }
    _newName(prefix) {
      const ng = this._names[prefix] || this._nameGroup(prefix);
      return `${prefix}${ng.index++}`;
    }
    _nameGroup(prefix) {
      var _a, _b;
      if (((_b = (_a = this._parent) === null || _a === undefined ? undefined : _a._prefixes) === null || _b === undefined ? undefined : _b.has(prefix)) || this._prefixes && !this._prefixes.has(prefix)) {
        throw new Error(`CodeGen: prefix "${prefix}" is not allowed in this scope`);
      }
      return this._names[prefix] = { prefix, index: 0 };
    }
  }
  exports.Scope = Scope;

  class ValueScopeName extends code_1.Name {
    constructor(prefix, nameStr) {
      super(nameStr);
      this.prefix = prefix;
    }
    setValue(value, { property, itemIndex }) {
      this.value = value;
      this.scopePath = (0, code_1._)`.${new code_1.Name(property)}[${itemIndex}]`;
    }
  }
  exports.ValueScopeName = ValueScopeName;
  var line = (0, code_1._)`\n`;

  class ValueScope extends Scope {
    constructor(opts) {
      super(opts);
      this._values = {};
      this._scope = opts.scope;
      this.opts = { ...opts, _n: opts.lines ? line : code_1.nil };
    }
    get() {
      return this._scope;
    }
    name(prefix) {
      return new ValueScopeName(prefix, this._newName(prefix));
    }
    value(nameOrPrefix, value) {
      var _a;
      if (value.ref === undefined)
        throw new Error("CodeGen: ref must be passed in value");
      const name = this.toName(nameOrPrefix);
      const { prefix } = name;
      const valueKey = (_a = value.key) !== null && _a !== undefined ? _a : value.ref;
      let vs = this._values[prefix];
      if (vs) {
        const _name = vs.get(valueKey);
        if (_name)
          return _name;
      } else {
        vs = this._values[prefix] = new Map;
      }
      vs.set(valueKey, name);
      const s = this._scope[prefix] || (this._scope[prefix] = []);
      const itemIndex = s.length;
      s[itemIndex] = value.ref;
      name.setValue(value, { property: prefix, itemIndex });
      return name;
    }
    getValue(prefix, keyOrRef) {
      const vs = this._values[prefix];
      if (!vs)
        return;
      return vs.get(keyOrRef);
    }
    scopeRefs(scopeName, values = this._values) {
      return this._reduceValues(values, (name) => {
        if (name.scopePath === undefined)
          throw new Error(`CodeGen: name "${name}" has no value`);
        return (0, code_1._)`${scopeName}${name.scopePath}`;
      });
    }
    scopeCode(values = this._values, usedValues, getCode) {
      return this._reduceValues(values, (name) => {
        if (name.value === undefined)
          throw new Error(`CodeGen: name "${name}" has no value`);
        return name.value.code;
      }, usedValues, getCode);
    }
    _reduceValues(values, valueCode, usedValues = {}, getCode) {
      let code = code_1.nil;
      for (const prefix in values) {
        const vs = values[prefix];
        if (!vs)
          continue;
        const nameSet = usedValues[prefix] = usedValues[prefix] || new Map;
        vs.forEach((name) => {
          if (nameSet.has(name))
            return;
          nameSet.set(name, UsedValueState.Started);
          let c = valueCode(name);
          if (c) {
            const def = this.opts.es5 ? exports.varKinds.var : exports.varKinds.const;
            code = (0, code_1._)`${code}${def} ${name} = ${c};${this.opts._n}`;
          } else if (c = getCode === null || getCode === undefined ? undefined : getCode(name)) {
            code = (0, code_1._)`${code}${c}${this.opts._n}`;
          } else {
            throw new ValueError(name);
          }
          nameSet.set(name, UsedValueState.Completed);
        });
      }
      return code;
    }
  }
  exports.ValueScope = ValueScope;
});

// ../../../node_modules/ajv/dist/compile/codegen/index.js
var require_codegen = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  exports.or = exports.and = exports.not = exports.CodeGen = exports.operators = exports.varKinds = exports.ValueScopeName = exports.ValueScope = exports.Scope = exports.Name = exports.regexpCode = exports.stringify = exports.getProperty = exports.nil = exports.strConcat = exports.str = exports._ = undefined;
  var code_1 = require_code();
  var scope_1 = require_scope();
  var code_2 = require_code();
  Object.defineProperty(exports, "_", { enumerable: true, get: function() {
    return code_2._;
  } });
  Object.defineProperty(exports, "str", { enumerable: true, get: function() {
    return code_2.str;
  } });
  Object.defineProperty(exports, "strConcat", { enumerable: true, get: function() {
    return code_2.strConcat;
  } });
  Object.defineProperty(exports, "nil", { enumerable: true, get: function() {
    return code_2.nil;
  } });
  Object.defineProperty(exports, "getProperty", { enumerable: true, get: function() {
    return code_2.getProperty;
  } });
  Object.defineProperty(exports, "stringify", { enumerable: true, get: function() {
    return code_2.stringify;
  } });
  Object.defineProperty(exports, "regexpCode", { enumerable: true, get: function() {
    return code_2.regexpCode;
  } });
  Object.defineProperty(exports, "Name", { enumerable: true, get: function() {
    return code_2.Name;
  } });
  var scope_2 = require_scope();
  Object.defineProperty(exports, "Scope", { enumerable: true, get: function() {
    return scope_2.Scope;
  } });
  Object.defineProperty(exports, "ValueScope", { enumerable: true, get: function() {
    return scope_2.ValueScope;
  } });
  Object.defineProperty(exports, "ValueScopeName", { enumerable: true, get: function() {
    return scope_2.ValueScopeName;
  } });
  Object.defineProperty(exports, "varKinds", { enumerable: true, get: function() {
    return scope_2.varKinds;
  } });
  exports.operators = {
    GT: new code_1._Code(">"),
    GTE: new code_1._Code(">="),
    LT: new code_1._Code("<"),
    LTE: new code_1._Code("<="),
    EQ: new code_1._Code("==="),
    NEQ: new code_1._Code("!=="),
    NOT: new code_1._Code("!"),
    OR: new code_1._Code("||"),
    AND: new code_1._Code("&&"),
    ADD: new code_1._Code("+")
  };

  class Node {
    optimizeNodes() {
      return this;
    }
    optimizeNames(_names, _constants) {
      return this;
    }
  }

  class Def extends Node {
    constructor(varKind, name, rhs) {
      super();
      this.varKind = varKind;
      this.name = name;
      this.rhs = rhs;
    }
    render({ es5, _n }) {
      const varKind = es5 ? scope_1.varKinds.var : this.varKind;
      const rhs = this.rhs === undefined ? "" : ` = ${this.rhs}`;
      return `${varKind} ${this.name}${rhs};` + _n;
    }
    optimizeNames(names, constants) {
      if (!names[this.name.str])
        return;
      if (this.rhs)
        this.rhs = optimizeExpr(this.rhs, names, constants);
      return this;
    }
    get names() {
      return this.rhs instanceof code_1._CodeOrName ? this.rhs.names : {};
    }
  }

  class Assign extends Node {
    constructor(lhs, rhs, sideEffects) {
      super();
      this.lhs = lhs;
      this.rhs = rhs;
      this.sideEffects = sideEffects;
    }
    render({ _n }) {
      return `${this.lhs} = ${this.rhs};` + _n;
    }
    optimizeNames(names, constants) {
      if (this.lhs instanceof code_1.Name && !names[this.lhs.str] && !this.sideEffects)
        return;
      this.rhs = optimizeExpr(this.rhs, names, constants);
      return this;
    }
    get names() {
      const names = this.lhs instanceof code_1.Name ? {} : { ...this.lhs.names };
      return addExprNames(names, this.rhs);
    }
  }

  class AssignOp extends Assign {
    constructor(lhs, op, rhs, sideEffects) {
      super(lhs, rhs, sideEffects);
      this.op = op;
    }
    render({ _n }) {
      return `${this.lhs} ${this.op}= ${this.rhs};` + _n;
    }
  }

  class Label extends Node {
    constructor(label) {
      super();
      this.label = label;
      this.names = {};
    }
    render({ _n }) {
      return `${this.label}:` + _n;
    }
  }

  class Break extends Node {
    constructor(label) {
      super();
      this.label = label;
      this.names = {};
    }
    render({ _n }) {
      const label = this.label ? ` ${this.label}` : "";
      return `break${label};` + _n;
    }
  }

  class Throw extends Node {
    constructor(error) {
      super();
      this.error = error;
    }
    render({ _n }) {
      return `throw ${this.error};` + _n;
    }
    get names() {
      return this.error.names;
    }
  }

  class AnyCode extends Node {
    constructor(code) {
      super();
      this.code = code;
    }
    render({ _n }) {
      return `${this.code};` + _n;
    }
    optimizeNodes() {
      return `${this.code}` ? this : undefined;
    }
    optimizeNames(names, constants) {
      this.code = optimizeExpr(this.code, names, constants);
      return this;
    }
    get names() {
      return this.code instanceof code_1._CodeOrName ? this.code.names : {};
    }
  }

  class ParentNode extends Node {
    constructor(nodes = []) {
      super();
      this.nodes = nodes;
    }
    render(opts) {
      return this.nodes.reduce((code, n) => code + n.render(opts), "");
    }
    optimizeNodes() {
      const { nodes } = this;
      let i = nodes.length;
      while (i--) {
        const n = nodes[i].optimizeNodes();
        if (Array.isArray(n))
          nodes.splice(i, 1, ...n);
        else if (n)
          nodes[i] = n;
        else
          nodes.splice(i, 1);
      }
      return nodes.length > 0 ? this : undefined;
    }
    optimizeNames(names, constants) {
      const { nodes } = this;
      let i = nodes.length;
      while (i--) {
        const n = nodes[i];
        if (n.optimizeNames(names, constants))
          continue;
        subtractNames(names, n.names);
        nodes.splice(i, 1);
      }
      return nodes.length > 0 ? this : undefined;
    }
    get names() {
      return this.nodes.reduce((names, n) => addNames(names, n.names), {});
    }
  }

  class BlockNode extends ParentNode {
    render(opts) {
      return "{" + opts._n + super.render(opts) + "}" + opts._n;
    }
  }

  class Root extends ParentNode {
  }

  class Else extends BlockNode {
  }
  Else.kind = "else";

  class If extends BlockNode {
    constructor(condition, nodes) {
      super(nodes);
      this.condition = condition;
    }
    render(opts) {
      let code = `if(${this.condition})` + super.render(opts);
      if (this.else)
        code += "else " + this.else.render(opts);
      return code;
    }
    optimizeNodes() {
      super.optimizeNodes();
      const cond = this.condition;
      if (cond === true)
        return this.nodes;
      let e = this.else;
      if (e) {
        const ns = e.optimizeNodes();
        e = this.else = Array.isArray(ns) ? new Else(ns) : ns;
      }
      if (e) {
        if (cond === false)
          return e instanceof If ? e : e.nodes;
        if (this.nodes.length)
          return this;
        return new If(not(cond), e instanceof If ? [e] : e.nodes);
      }
      if (cond === false || !this.nodes.length)
        return;
      return this;
    }
    optimizeNames(names, constants) {
      var _a;
      this.else = (_a = this.else) === null || _a === undefined ? undefined : _a.optimizeNames(names, constants);
      if (!(super.optimizeNames(names, constants) || this.else))
        return;
      this.condition = optimizeExpr(this.condition, names, constants);
      return this;
    }
    get names() {
      const names = super.names;
      addExprNames(names, this.condition);
      if (this.else)
        addNames(names, this.else.names);
      return names;
    }
  }
  If.kind = "if";

  class For extends BlockNode {
  }
  For.kind = "for";

  class ForLoop extends For {
    constructor(iteration) {
      super();
      this.iteration = iteration;
    }
    render(opts) {
      return `for(${this.iteration})` + super.render(opts);
    }
    optimizeNames(names, constants) {
      if (!super.optimizeNames(names, constants))
        return;
      this.iteration = optimizeExpr(this.iteration, names, constants);
      return this;
    }
    get names() {
      return addNames(super.names, this.iteration.names);
    }
  }

  class ForRange extends For {
    constructor(varKind, name, from, to) {
      super();
      this.varKind = varKind;
      this.name = name;
      this.from = from;
      this.to = to;
    }
    render(opts) {
      const varKind = opts.es5 ? scope_1.varKinds.var : this.varKind;
      const { name, from, to } = this;
      return `for(${varKind} ${name}=${from}; ${name}<${to}; ${name}++)` + super.render(opts);
    }
    get names() {
      const names = addExprNames(super.names, this.from);
      return addExprNames(names, this.to);
    }
  }

  class ForIter extends For {
    constructor(loop, varKind, name, iterable) {
      super();
      this.loop = loop;
      this.varKind = varKind;
      this.name = name;
      this.iterable = iterable;
    }
    render(opts) {
      return `for(${this.varKind} ${this.name} ${this.loop} ${this.iterable})` + super.render(opts);
    }
    optimizeNames(names, constants) {
      if (!super.optimizeNames(names, constants))
        return;
      this.iterable = optimizeExpr(this.iterable, names, constants);
      return this;
    }
    get names() {
      return addNames(super.names, this.iterable.names);
    }
  }

  class Func extends BlockNode {
    constructor(name, args, async) {
      super();
      this.name = name;
      this.args = args;
      this.async = async;
    }
    render(opts) {
      const _async = this.async ? "async " : "";
      return `${_async}function ${this.name}(${this.args})` + super.render(opts);
    }
  }
  Func.kind = "func";

  class Return extends ParentNode {
    render(opts) {
      return "return " + super.render(opts);
    }
  }
  Return.kind = "return";

  class Try extends BlockNode {
    render(opts) {
      let code = "try" + super.render(opts);
      if (this.catch)
        code += this.catch.render(opts);
      if (this.finally)
        code += this.finally.render(opts);
      return code;
    }
    optimizeNodes() {
      var _a, _b;
      super.optimizeNodes();
      (_a = this.catch) === null || _a === undefined || _a.optimizeNodes();
      (_b = this.finally) === null || _b === undefined || _b.optimizeNodes();
      return this;
    }
    optimizeNames(names, constants) {
      var _a, _b;
      super.optimizeNames(names, constants);
      (_a = this.catch) === null || _a === undefined || _a.optimizeNames(names, constants);
      (_b = this.finally) === null || _b === undefined || _b.optimizeNames(names, constants);
      return this;
    }
    get names() {
      const names = super.names;
      if (this.catch)
        addNames(names, this.catch.names);
      if (this.finally)
        addNames(names, this.finally.names);
      return names;
    }
  }

  class Catch extends BlockNode {
    constructor(error) {
      super();
      this.error = error;
    }
    render(opts) {
      return `catch(${this.error})` + super.render(opts);
    }
  }
  Catch.kind = "catch";

  class Finally extends BlockNode {
    render(opts) {
      return "finally" + super.render(opts);
    }
  }
  Finally.kind = "finally";

  class CodeGen {
    constructor(extScope, opts = {}) {
      this._values = {};
      this._blockStarts = [];
      this._constants = {};
      this.opts = { ...opts, _n: opts.lines ? `
` : "" };
      this._extScope = extScope;
      this._scope = new scope_1.Scope({ parent: extScope });
      this._nodes = [new Root];
    }
    toString() {
      return this._root.render(this.opts);
    }
    name(prefix) {
      return this._scope.name(prefix);
    }
    scopeName(prefix) {
      return this._extScope.name(prefix);
    }
    scopeValue(prefixOrName, value) {
      const name = this._extScope.value(prefixOrName, value);
      const vs = this._values[name.prefix] || (this._values[name.prefix] = new Set);
      vs.add(name);
      return name;
    }
    getScopeValue(prefix, keyOrRef) {
      return this._extScope.getValue(prefix, keyOrRef);
    }
    scopeRefs(scopeName) {
      return this._extScope.scopeRefs(scopeName, this._values);
    }
    scopeCode() {
      return this._extScope.scopeCode(this._values);
    }
    _def(varKind, nameOrPrefix, rhs, constant) {
      const name = this._scope.toName(nameOrPrefix);
      if (rhs !== undefined && constant)
        this._constants[name.str] = rhs;
      this._leafNode(new Def(varKind, name, rhs));
      return name;
    }
    const(nameOrPrefix, rhs, _constant) {
      return this._def(scope_1.varKinds.const, nameOrPrefix, rhs, _constant);
    }
    let(nameOrPrefix, rhs, _constant) {
      return this._def(scope_1.varKinds.let, nameOrPrefix, rhs, _constant);
    }
    var(nameOrPrefix, rhs, _constant) {
      return this._def(scope_1.varKinds.var, nameOrPrefix, rhs, _constant);
    }
    assign(lhs, rhs, sideEffects) {
      return this._leafNode(new Assign(lhs, rhs, sideEffects));
    }
    add(lhs, rhs) {
      return this._leafNode(new AssignOp(lhs, exports.operators.ADD, rhs));
    }
    code(c) {
      if (typeof c == "function")
        c();
      else if (c !== code_1.nil)
        this._leafNode(new AnyCode(c));
      return this;
    }
    object(...keyValues) {
      const code = ["{"];
      for (const [key, value] of keyValues) {
        if (code.length > 1)
          code.push(",");
        code.push(key);
        if (key !== value || this.opts.es5) {
          code.push(":");
          (0, code_1.addCodeArg)(code, value);
        }
      }
      code.push("}");
      return new code_1._Code(code);
    }
    if(condition, thenBody, elseBody) {
      this._blockNode(new If(condition));
      if (thenBody && elseBody) {
        this.code(thenBody).else().code(elseBody).endIf();
      } else if (thenBody) {
        this.code(thenBody).endIf();
      } else if (elseBody) {
        throw new Error('CodeGen: "else" body without "then" body');
      }
      return this;
    }
    elseIf(condition) {
      return this._elseNode(new If(condition));
    }
    else() {
      return this._elseNode(new Else);
    }
    endIf() {
      return this._endBlockNode(If, Else);
    }
    _for(node, forBody) {
      this._blockNode(node);
      if (forBody)
        this.code(forBody).endFor();
      return this;
    }
    for(iteration, forBody) {
      return this._for(new ForLoop(iteration), forBody);
    }
    forRange(nameOrPrefix, from, to, forBody, varKind = this.opts.es5 ? scope_1.varKinds.var : scope_1.varKinds.let) {
      const name = this._scope.toName(nameOrPrefix);
      return this._for(new ForRange(varKind, name, from, to), () => forBody(name));
    }
    forOf(nameOrPrefix, iterable, forBody, varKind = scope_1.varKinds.const) {
      const name = this._scope.toName(nameOrPrefix);
      if (this.opts.es5) {
        const arr = iterable instanceof code_1.Name ? iterable : this.var("_arr", iterable);
        return this.forRange("_i", 0, (0, code_1._)`${arr}.length`, (i) => {
          this.var(name, (0, code_1._)`${arr}[${i}]`);
          forBody(name);
        });
      }
      return this._for(new ForIter("of", varKind, name, iterable), () => forBody(name));
    }
    forIn(nameOrPrefix, obj, forBody, varKind = this.opts.es5 ? scope_1.varKinds.var : scope_1.varKinds.const) {
      if (this.opts.ownProperties) {
        return this.forOf(nameOrPrefix, (0, code_1._)`Object.keys(${obj})`, forBody);
      }
      const name = this._scope.toName(nameOrPrefix);
      return this._for(new ForIter("in", varKind, name, obj), () => forBody(name));
    }
    endFor() {
      return this._endBlockNode(For);
    }
    label(label) {
      return this._leafNode(new Label(label));
    }
    break(label) {
      return this._leafNode(new Break(label));
    }
    return(value) {
      const node = new Return;
      this._blockNode(node);
      this.code(value);
      if (node.nodes.length !== 1)
        throw new Error('CodeGen: "return" should have one node');
      return this._endBlockNode(Return);
    }
    try(tryBody, catchCode, finallyCode) {
      if (!catchCode && !finallyCode)
        throw new Error('CodeGen: "try" without "catch" and "finally"');
      const node = new Try;
      this._blockNode(node);
      this.code(tryBody);
      if (catchCode) {
        const error = this.name("e");
        this._currNode = node.catch = new Catch(error);
        catchCode(error);
      }
      if (finallyCode) {
        this._currNode = node.finally = new Finally;
        this.code(finallyCode);
      }
      return this._endBlockNode(Catch, Finally);
    }
    throw(error) {
      return this._leafNode(new Throw(error));
    }
    block(body, nodeCount) {
      this._blockStarts.push(this._nodes.length);
      if (body)
        this.code(body).endBlock(nodeCount);
      return this;
    }
    endBlock(nodeCount) {
      const len = this._blockStarts.pop();
      if (len === undefined)
        throw new Error("CodeGen: not in self-balancing block");
      const toClose = this._nodes.length - len;
      if (toClose < 0 || nodeCount !== undefined && toClose !== nodeCount) {
        throw new Error(`CodeGen: wrong number of nodes: ${toClose} vs ${nodeCount} expected`);
      }
      this._nodes.length = len;
      return this;
    }
    func(name, args = code_1.nil, async, funcBody) {
      this._blockNode(new Func(name, args, async));
      if (funcBody)
        this.code(funcBody).endFunc();
      return this;
    }
    endFunc() {
      return this._endBlockNode(Func);
    }
    optimize(n = 1) {
      while (n-- > 0) {
        this._root.optimizeNodes();
        this._root.optimizeNames(this._root.names, this._constants);
      }
    }
    _leafNode(node) {
      this._currNode.nodes.push(node);
      return this;
    }
    _blockNode(node) {
      this._currNode.nodes.push(node);
      this._nodes.push(node);
    }
    _endBlockNode(N1, N2) {
      const n = this._currNode;
      if (n instanceof N1 || N2 && n instanceof N2) {
        this._nodes.pop();
        return this;
      }
      throw new Error(`CodeGen: not in block "${N2 ? `${N1.kind}/${N2.kind}` : N1.kind}"`);
    }
    _elseNode(node) {
      const n = this._currNode;
      if (!(n instanceof If)) {
        throw new Error('CodeGen: "else" without "if"');
      }
      this._currNode = n.else = node;
      return this;
    }
    get _root() {
      return this._nodes[0];
    }
    get _currNode() {
      const ns = this._nodes;
      return ns[ns.length - 1];
    }
    set _currNode(node) {
      const ns = this._nodes;
      ns[ns.length - 1] = node;
    }
  }
  exports.CodeGen = CodeGen;
  function addNames(names, from) {
    for (const n in from)
      names[n] = (names[n] || 0) + (from[n] || 0);
    return names;
  }
  function addExprNames(names, from) {
    return from instanceof code_1._CodeOrName ? addNames(names, from.names) : names;
  }
  function optimizeExpr(expr, names, constants) {
    if (expr instanceof code_1.Name)
      return replaceName(expr);
    if (!canOptimize(expr))
      return expr;
    return new code_1._Code(expr._items.reduce((items, c) => {
      if (c instanceof code_1.Name)
        c = replaceName(c);
      if (c instanceof code_1._Code)
        items.push(...c._items);
      else
        items.push(c);
      return items;
    }, []));
    function replaceName(n) {
      const c = constants[n.str];
      if (c === undefined || names[n.str] !== 1)
        return n;
      delete names[n.str];
      return c;
    }
    function canOptimize(e) {
      return e instanceof code_1._Code && e._items.some((c) => c instanceof code_1.Name && names[c.str] === 1 && constants[c.str] !== undefined);
    }
  }
  function subtractNames(names, from) {
    for (const n in from)
      names[n] = (names[n] || 0) - (from[n] || 0);
  }
  function not(x) {
    return typeof x == "boolean" || typeof x == "number" || x === null ? !x : (0, code_1._)`!${par(x)}`;
  }
  exports.not = not;
  var andCode = mappend(exports.operators.AND);
  function and(...args) {
    return args.reduce(andCode);
  }
  exports.and = and;
  var orCode = mappend(exports.operators.OR);
  function or(...args) {
    return args.reduce(orCode);
  }
  exports.or = or;
  function mappend(op) {
    return (x, y) => x === code_1.nil ? y : y === code_1.nil ? x : (0, code_1._)`${par(x)} ${op} ${par(y)}`;
  }
  function par(x) {
    return x instanceof code_1.Name ? x : (0, code_1._)`(${x})`;
  }
});

// ../../../node_modules/ajv/dist/compile/util.js
var require_util = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  exports.checkStrictMode = exports.getErrorPath = exports.Type = exports.useFunc = exports.setEvaluated = exports.evaluatedPropsToName = exports.mergeEvaluated = exports.eachItem = exports.unescapeJsonPointer = exports.escapeJsonPointer = exports.escapeFragment = exports.unescapeFragment = exports.schemaRefOrVal = exports.schemaHasRulesButRef = exports.schemaHasRules = exports.checkUnknownRules = exports.alwaysValidSchema = exports.toHash = undefined;
  var codegen_1 = require_codegen();
  var code_1 = require_code();
  function toHash(arr) {
    const hash = {};
    for (const item of arr)
      hash[item] = true;
    return hash;
  }
  exports.toHash = toHash;
  function alwaysValidSchema(it, schema) {
    if (typeof schema == "boolean")
      return schema;
    if (Object.keys(schema).length === 0)
      return true;
    checkUnknownRules(it, schema);
    return !schemaHasRules(schema, it.self.RULES.all);
  }
  exports.alwaysValidSchema = alwaysValidSchema;
  function checkUnknownRules(it, schema = it.schema) {
    const { opts, self } = it;
    if (!opts.strictSchema)
      return;
    if (typeof schema === "boolean")
      return;
    const rules = self.RULES.keywords;
    for (const key in schema) {
      if (!rules[key])
        checkStrictMode(it, `unknown keyword: "${key}"`);
    }
  }
  exports.checkUnknownRules = checkUnknownRules;
  function schemaHasRules(schema, rules) {
    if (typeof schema == "boolean")
      return !schema;
    for (const key in schema)
      if (rules[key])
        return true;
    return false;
  }
  exports.schemaHasRules = schemaHasRules;
  function schemaHasRulesButRef(schema, RULES) {
    if (typeof schema == "boolean")
      return !schema;
    for (const key in schema)
      if (key !== "$ref" && RULES.all[key])
        return true;
    return false;
  }
  exports.schemaHasRulesButRef = schemaHasRulesButRef;
  function schemaRefOrVal({ topSchemaRef, schemaPath }, schema, keyword, $data) {
    if (!$data) {
      if (typeof schema == "number" || typeof schema == "boolean")
        return schema;
      if (typeof schema == "string")
        return (0, codegen_1._)`${schema}`;
    }
    return (0, codegen_1._)`${topSchemaRef}${schemaPath}${(0, codegen_1.getProperty)(keyword)}`;
  }
  exports.schemaRefOrVal = schemaRefOrVal;
  function unescapeFragment(str) {
    return unescapeJsonPointer(decodeURIComponent(str));
  }
  exports.unescapeFragment = unescapeFragment;
  function escapeFragment(str) {
    return encodeURIComponent(escapeJsonPointer(str));
  }
  exports.escapeFragment = escapeFragment;
  function escapeJsonPointer(str) {
    if (typeof str == "number")
      return `${str}`;
    return str.replace(/~/g, "~0").replace(/\//g, "~1");
  }
  exports.escapeJsonPointer = escapeJsonPointer;
  function unescapeJsonPointer(str) {
    return str.replace(/~1/g, "/").replace(/~0/g, "~");
  }
  exports.unescapeJsonPointer = unescapeJsonPointer;
  function eachItem(xs, f) {
    if (Array.isArray(xs)) {
      for (const x of xs)
        f(x);
    } else {
      f(xs);
    }
  }
  exports.eachItem = eachItem;
  function makeMergeEvaluated({ mergeNames, mergeToName, mergeValues, resultToName }) {
    return (gen, from, to, toName) => {
      const res = to === undefined ? from : to instanceof codegen_1.Name ? (from instanceof codegen_1.Name ? mergeNames(gen, from, to) : mergeToName(gen, from, to), to) : from instanceof codegen_1.Name ? (mergeToName(gen, to, from), from) : mergeValues(from, to);
      return toName === codegen_1.Name && !(res instanceof codegen_1.Name) ? resultToName(gen, res) : res;
    };
  }
  exports.mergeEvaluated = {
    props: makeMergeEvaluated({
      mergeNames: (gen, from, to) => gen.if((0, codegen_1._)`${to} !== true && ${from} !== undefined`, () => {
        gen.if((0, codegen_1._)`${from} === true`, () => gen.assign(to, true), () => gen.assign(to, (0, codegen_1._)`${to} || {}`).code((0, codegen_1._)`Object.assign(${to}, ${from})`));
      }),
      mergeToName: (gen, from, to) => gen.if((0, codegen_1._)`${to} !== true`, () => {
        if (from === true) {
          gen.assign(to, true);
        } else {
          gen.assign(to, (0, codegen_1._)`${to} || {}`);
          setEvaluated(gen, to, from);
        }
      }),
      mergeValues: (from, to) => from === true ? true : { ...from, ...to },
      resultToName: evaluatedPropsToName
    }),
    items: makeMergeEvaluated({
      mergeNames: (gen, from, to) => gen.if((0, codegen_1._)`${to} !== true && ${from} !== undefined`, () => gen.assign(to, (0, codegen_1._)`${from} === true ? true : ${to} > ${from} ? ${to} : ${from}`)),
      mergeToName: (gen, from, to) => gen.if((0, codegen_1._)`${to} !== true`, () => gen.assign(to, from === true ? true : (0, codegen_1._)`${to} > ${from} ? ${to} : ${from}`)),
      mergeValues: (from, to) => from === true ? true : Math.max(from, to),
      resultToName: (gen, items) => gen.var("items", items)
    })
  };
  function evaluatedPropsToName(gen, ps) {
    if (ps === true)
      return gen.var("props", true);
    const props = gen.var("props", (0, codegen_1._)`{}`);
    if (ps !== undefined)
      setEvaluated(gen, props, ps);
    return props;
  }
  exports.evaluatedPropsToName = evaluatedPropsToName;
  function setEvaluated(gen, props, ps) {
    Object.keys(ps).forEach((p) => gen.assign((0, codegen_1._)`${props}${(0, codegen_1.getProperty)(p)}`, true));
  }
  exports.setEvaluated = setEvaluated;
  var snippets = {};
  function useFunc(gen, f) {
    return gen.scopeValue("func", {
      ref: f,
      code: snippets[f.code] || (snippets[f.code] = new code_1._Code(f.code))
    });
  }
  exports.useFunc = useFunc;
  var Type;
  (function(Type) {
    Type[Type["Num"] = 0] = "Num";
    Type[Type["Str"] = 1] = "Str";
  })(Type || (exports.Type = Type = {}));
  function getErrorPath(dataProp, dataPropType, jsPropertySyntax) {
    if (dataProp instanceof codegen_1.Name) {
      const isNumber = dataPropType === Type.Num;
      return jsPropertySyntax ? isNumber ? (0, codegen_1._)`"[" + ${dataProp} + "]"` : (0, codegen_1._)`"['" + ${dataProp} + "']"` : isNumber ? (0, codegen_1._)`"/" + ${dataProp}` : (0, codegen_1._)`"/" + ${dataProp}.replace(/~/g, "~0").replace(/\\//g, "~1")`;
    }
    return jsPropertySyntax ? (0, codegen_1.getProperty)(dataProp).toString() : "/" + escapeJsonPointer(dataProp);
  }
  exports.getErrorPath = getErrorPath;
  function checkStrictMode(it, msg, mode = it.opts.strictSchema) {
    if (!mode)
      return;
    msg = `strict mode: ${msg}`;
    if (mode === true)
      throw new Error(msg);
    it.self.logger.warn(msg);
  }
  exports.checkStrictMode = checkStrictMode;
});

// ../../../node_modules/ajv/dist/compile/names.js
var require_names = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  var codegen_1 = require_codegen();
  var names = {
    data: new codegen_1.Name("data"),
    valCxt: new codegen_1.Name("valCxt"),
    instancePath: new codegen_1.Name("instancePath"),
    parentData: new codegen_1.Name("parentData"),
    parentDataProperty: new codegen_1.Name("parentDataProperty"),
    rootData: new codegen_1.Name("rootData"),
    dynamicAnchors: new codegen_1.Name("dynamicAnchors"),
    vErrors: new codegen_1.Name("vErrors"),
    errors: new codegen_1.Name("errors"),
    this: new codegen_1.Name("this"),
    self: new codegen_1.Name("self"),
    scope: new codegen_1.Name("scope"),
    json: new codegen_1.Name("json"),
    jsonPos: new codegen_1.Name("jsonPos"),
    jsonLen: new codegen_1.Name("jsonLen"),
    jsonPart: new codegen_1.Name("jsonPart")
  };
  exports.default = names;
});

// ../../../node_modules/ajv/dist/compile/errors.js
var require_errors = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  exports.extendErrors = exports.resetErrorsCount = exports.reportExtraError = exports.reportError = exports.keyword$DataError = exports.keywordError = undefined;
  var codegen_1 = require_codegen();
  var util_1 = require_util();
  var names_1 = require_names();
  exports.keywordError = {
    message: ({ keyword }) => (0, codegen_1.str)`must pass "${keyword}" keyword validation`
  };
  exports.keyword$DataError = {
    message: ({ keyword, schemaType }) => schemaType ? (0, codegen_1.str)`"${keyword}" keyword must be ${schemaType} ($data)` : (0, codegen_1.str)`"${keyword}" keyword is invalid ($data)`
  };
  function reportError(cxt, error = exports.keywordError, errorPaths, overrideAllErrors) {
    const { it } = cxt;
    const { gen, compositeRule, allErrors } = it;
    const errObj = errorObjectCode(cxt, error, errorPaths);
    if (overrideAllErrors !== null && overrideAllErrors !== undefined ? overrideAllErrors : compositeRule || allErrors) {
      addError(gen, errObj);
    } else {
      returnErrors(it, (0, codegen_1._)`[${errObj}]`);
    }
  }
  exports.reportError = reportError;
  function reportExtraError(cxt, error = exports.keywordError, errorPaths) {
    const { it } = cxt;
    const { gen, compositeRule, allErrors } = it;
    const errObj = errorObjectCode(cxt, error, errorPaths);
    addError(gen, errObj);
    if (!(compositeRule || allErrors)) {
      returnErrors(it, names_1.default.vErrors);
    }
  }
  exports.reportExtraError = reportExtraError;
  function resetErrorsCount(gen, errsCount) {
    gen.assign(names_1.default.errors, errsCount);
    gen.if((0, codegen_1._)`${names_1.default.vErrors} !== null`, () => gen.if(errsCount, () => gen.assign((0, codegen_1._)`${names_1.default.vErrors}.length`, errsCount), () => gen.assign(names_1.default.vErrors, null)));
  }
  exports.resetErrorsCount = resetErrorsCount;
  function extendErrors({ gen, keyword, schemaValue, data, errsCount, it }) {
    if (errsCount === undefined)
      throw new Error("ajv implementation error");
    const err = gen.name("err");
    gen.forRange("i", errsCount, names_1.default.errors, (i) => {
      gen.const(err, (0, codegen_1._)`${names_1.default.vErrors}[${i}]`);
      gen.if((0, codegen_1._)`${err}.instancePath === undefined`, () => gen.assign((0, codegen_1._)`${err}.instancePath`, (0, codegen_1.strConcat)(names_1.default.instancePath, it.errorPath)));
      gen.assign((0, codegen_1._)`${err}.schemaPath`, (0, codegen_1.str)`${it.errSchemaPath}/${keyword}`);
      if (it.opts.verbose) {
        gen.assign((0, codegen_1._)`${err}.schema`, schemaValue);
        gen.assign((0, codegen_1._)`${err}.data`, data);
      }
    });
  }
  exports.extendErrors = extendErrors;
  function addError(gen, errObj) {
    const err = gen.const("err", errObj);
    gen.if((0, codegen_1._)`${names_1.default.vErrors} === null`, () => gen.assign(names_1.default.vErrors, (0, codegen_1._)`[${err}]`), (0, codegen_1._)`${names_1.default.vErrors}.push(${err})`);
    gen.code((0, codegen_1._)`${names_1.default.errors}++`);
  }
  function returnErrors(it, errs) {
    const { gen, validateName, schemaEnv } = it;
    if (schemaEnv.$async) {
      gen.throw((0, codegen_1._)`new ${it.ValidationError}(${errs})`);
    } else {
      gen.assign((0, codegen_1._)`${validateName}.errors`, errs);
      gen.return(false);
    }
  }
  var E = {
    keyword: new codegen_1.Name("keyword"),
    schemaPath: new codegen_1.Name("schemaPath"),
    params: new codegen_1.Name("params"),
    propertyName: new codegen_1.Name("propertyName"),
    message: new codegen_1.Name("message"),
    schema: new codegen_1.Name("schema"),
    parentSchema: new codegen_1.Name("parentSchema")
  };
  function errorObjectCode(cxt, error, errorPaths) {
    const { createErrors } = cxt.it;
    if (createErrors === false)
      return (0, codegen_1._)`{}`;
    return errorObject(cxt, error, errorPaths);
  }
  function errorObject(cxt, error, errorPaths = {}) {
    const { gen, it } = cxt;
    const keyValues = [
      errorInstancePath(it, errorPaths),
      errorSchemaPath(cxt, errorPaths)
    ];
    extraErrorProps(cxt, error, keyValues);
    return gen.object(...keyValues);
  }
  function errorInstancePath({ errorPath }, { instancePath }) {
    const instPath = instancePath ? (0, codegen_1.str)`${errorPath}${(0, util_1.getErrorPath)(instancePath, util_1.Type.Str)}` : errorPath;
    return [names_1.default.instancePath, (0, codegen_1.strConcat)(names_1.default.instancePath, instPath)];
  }
  function errorSchemaPath({ keyword, it: { errSchemaPath } }, { schemaPath, parentSchema }) {
    let schPath = parentSchema ? errSchemaPath : (0, codegen_1.str)`${errSchemaPath}/${keyword}`;
    if (schemaPath) {
      schPath = (0, codegen_1.str)`${schPath}${(0, util_1.getErrorPath)(schemaPath, util_1.Type.Str)}`;
    }
    return [E.schemaPath, schPath];
  }
  function extraErrorProps(cxt, { params, message }, keyValues) {
    const { keyword, data, schemaValue, it } = cxt;
    const { opts, propertyName, topSchemaRef, schemaPath } = it;
    keyValues.push([E.keyword, keyword], [E.params, typeof params == "function" ? params(cxt) : params || (0, codegen_1._)`{}`]);
    if (opts.messages) {
      keyValues.push([E.message, typeof message == "function" ? message(cxt) : message]);
    }
    if (opts.verbose) {
      keyValues.push([E.schema, schemaValue], [E.parentSchema, (0, codegen_1._)`${topSchemaRef}${schemaPath}`], [names_1.default.data, data]);
    }
    if (propertyName)
      keyValues.push([E.propertyName, propertyName]);
  }
});

// ../../../node_modules/ajv/dist/compile/validate/boolSchema.js
var require_boolSchema = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  exports.boolOrEmptySchema = exports.topBoolOrEmptySchema = undefined;
  var errors_1 = require_errors();
  var codegen_1 = require_codegen();
  var names_1 = require_names();
  var boolError = {
    message: "boolean schema is false"
  };
  function topBoolOrEmptySchema(it) {
    const { gen, schema, validateName } = it;
    if (schema === false) {
      falseSchemaError(it, false);
    } else if (typeof schema == "object" && schema.$async === true) {
      gen.return(names_1.default.data);
    } else {
      gen.assign((0, codegen_1._)`${validateName}.errors`, null);
      gen.return(true);
    }
  }
  exports.topBoolOrEmptySchema = topBoolOrEmptySchema;
  function boolOrEmptySchema(it, valid) {
    const { gen, schema } = it;
    if (schema === false) {
      gen.var(valid, false);
      falseSchemaError(it);
    } else {
      gen.var(valid, true);
    }
  }
  exports.boolOrEmptySchema = boolOrEmptySchema;
  function falseSchemaError(it, overrideAllErrors) {
    const { gen, data } = it;
    const cxt = {
      gen,
      keyword: "false schema",
      data,
      schema: false,
      schemaCode: false,
      schemaValue: false,
      params: {},
      it
    };
    (0, errors_1.reportError)(cxt, boolError, undefined, overrideAllErrors);
  }
});

// ../../../node_modules/ajv/dist/compile/rules.js
var require_rules = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  exports.getRules = exports.isJSONType = undefined;
  var _jsonTypes = ["string", "number", "integer", "boolean", "null", "object", "array"];
  var jsonTypes = new Set(_jsonTypes);
  function isJSONType(x) {
    return typeof x == "string" && jsonTypes.has(x);
  }
  exports.isJSONType = isJSONType;
  function getRules() {
    const groups = {
      number: { type: "number", rules: [] },
      string: { type: "string", rules: [] },
      array: { type: "array", rules: [] },
      object: { type: "object", rules: [] }
    };
    return {
      types: { ...groups, integer: true, boolean: true, null: true },
      rules: [{ rules: [] }, groups.number, groups.string, groups.array, groups.object],
      post: { rules: [] },
      all: {},
      keywords: {}
    };
  }
  exports.getRules = getRules;
});

// ../../../node_modules/ajv/dist/compile/validate/applicability.js
var require_applicability = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  exports.shouldUseRule = exports.shouldUseGroup = exports.schemaHasRulesForType = undefined;
  function schemaHasRulesForType({ schema, self }, type) {
    const group = self.RULES.types[type];
    return group && group !== true && shouldUseGroup(schema, group);
  }
  exports.schemaHasRulesForType = schemaHasRulesForType;
  function shouldUseGroup(schema, group) {
    return group.rules.some((rule) => shouldUseRule(schema, rule));
  }
  exports.shouldUseGroup = shouldUseGroup;
  function shouldUseRule(schema, rule) {
    var _a;
    return schema[rule.keyword] !== undefined || ((_a = rule.definition.implements) === null || _a === undefined ? undefined : _a.some((kwd) => schema[kwd] !== undefined));
  }
  exports.shouldUseRule = shouldUseRule;
});

// ../../../node_modules/ajv/dist/compile/validate/dataType.js
var require_dataType = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  exports.reportTypeError = exports.checkDataTypes = exports.checkDataType = exports.coerceAndCheckDataType = exports.getJSONTypes = exports.getSchemaTypes = exports.DataType = undefined;
  var rules_1 = require_rules();
  var applicability_1 = require_applicability();
  var errors_1 = require_errors();
  var codegen_1 = require_codegen();
  var util_1 = require_util();
  var DataType;
  (function(DataType) {
    DataType[DataType["Correct"] = 0] = "Correct";
    DataType[DataType["Wrong"] = 1] = "Wrong";
  })(DataType || (exports.DataType = DataType = {}));
  function getSchemaTypes(schema) {
    const types = getJSONTypes(schema.type);
    const hasNull = types.includes("null");
    if (hasNull) {
      if (schema.nullable === false)
        throw new Error("type: null contradicts nullable: false");
    } else {
      if (!types.length && schema.nullable !== undefined) {
        throw new Error('"nullable" cannot be used without "type"');
      }
      if (schema.nullable === true)
        types.push("null");
    }
    return types;
  }
  exports.getSchemaTypes = getSchemaTypes;
  function getJSONTypes(ts) {
    const types = Array.isArray(ts) ? ts : ts ? [ts] : [];
    if (types.every(rules_1.isJSONType))
      return types;
    throw new Error("type must be JSONType or JSONType[]: " + types.join(","));
  }
  exports.getJSONTypes = getJSONTypes;
  function coerceAndCheckDataType(it, types) {
    const { gen, data, opts } = it;
    const coerceTo = coerceToTypes(types, opts.coerceTypes);
    const checkTypes = types.length > 0 && !(coerceTo.length === 0 && types.length === 1 && (0, applicability_1.schemaHasRulesForType)(it, types[0]));
    if (checkTypes) {
      const wrongType = checkDataTypes(types, data, opts.strictNumbers, DataType.Wrong);
      gen.if(wrongType, () => {
        if (coerceTo.length)
          coerceData(it, types, coerceTo);
        else
          reportTypeError(it);
      });
    }
    return checkTypes;
  }
  exports.coerceAndCheckDataType = coerceAndCheckDataType;
  var COERCIBLE = new Set(["string", "number", "integer", "boolean", "null"]);
  function coerceToTypes(types, coerceTypes) {
    return coerceTypes ? types.filter((t) => COERCIBLE.has(t) || coerceTypes === "array" && t === "array") : [];
  }
  function coerceData(it, types, coerceTo) {
    const { gen, data, opts } = it;
    const dataType = gen.let("dataType", (0, codegen_1._)`typeof ${data}`);
    const coerced = gen.let("coerced", (0, codegen_1._)`undefined`);
    if (opts.coerceTypes === "array") {
      gen.if((0, codegen_1._)`${dataType} == 'object' && Array.isArray(${data}) && ${data}.length == 1`, () => gen.assign(data, (0, codegen_1._)`${data}[0]`).assign(dataType, (0, codegen_1._)`typeof ${data}`).if(checkDataTypes(types, data, opts.strictNumbers), () => gen.assign(coerced, data)));
    }
    gen.if((0, codegen_1._)`${coerced} !== undefined`);
    for (const t of coerceTo) {
      if (COERCIBLE.has(t) || t === "array" && opts.coerceTypes === "array") {
        coerceSpecificType(t);
      }
    }
    gen.else();
    reportTypeError(it);
    gen.endIf();
    gen.if((0, codegen_1._)`${coerced} !== undefined`, () => {
      gen.assign(data, coerced);
      assignParentData(it, coerced);
    });
    function coerceSpecificType(t) {
      switch (t) {
        case "string":
          gen.elseIf((0, codegen_1._)`${dataType} == "number" || ${dataType} == "boolean"`).assign(coerced, (0, codegen_1._)`"" + ${data}`).elseIf((0, codegen_1._)`${data} === null`).assign(coerced, (0, codegen_1._)`""`);
          return;
        case "number":
          gen.elseIf((0, codegen_1._)`${dataType} == "boolean" || ${data} === null
              || (${dataType} == "string" && ${data} && ${data} == +${data})`).assign(coerced, (0, codegen_1._)`+${data}`);
          return;
        case "integer":
          gen.elseIf((0, codegen_1._)`${dataType} === "boolean" || ${data} === null
              || (${dataType} === "string" && ${data} && ${data} == +${data} && !(${data} % 1))`).assign(coerced, (0, codegen_1._)`+${data}`);
          return;
        case "boolean":
          gen.elseIf((0, codegen_1._)`${data} === "false" || ${data} === 0 || ${data} === null`).assign(coerced, false).elseIf((0, codegen_1._)`${data} === "true" || ${data} === 1`).assign(coerced, true);
          return;
        case "null":
          gen.elseIf((0, codegen_1._)`${data} === "" || ${data} === 0 || ${data} === false`);
          gen.assign(coerced, null);
          return;
        case "array":
          gen.elseIf((0, codegen_1._)`${dataType} === "string" || ${dataType} === "number"
              || ${dataType} === "boolean" || ${data} === null`).assign(coerced, (0, codegen_1._)`[${data}]`);
      }
    }
  }
  function assignParentData({ gen, parentData, parentDataProperty }, expr) {
    gen.if((0, codegen_1._)`${parentData} !== undefined`, () => gen.assign((0, codegen_1._)`${parentData}[${parentDataProperty}]`, expr));
  }
  function checkDataType(dataType, data, strictNums, correct = DataType.Correct) {
    const EQ = correct === DataType.Correct ? codegen_1.operators.EQ : codegen_1.operators.NEQ;
    let cond;
    switch (dataType) {
      case "null":
        return (0, codegen_1._)`${data} ${EQ} null`;
      case "array":
        cond = (0, codegen_1._)`Array.isArray(${data})`;
        break;
      case "object":
        cond = (0, codegen_1._)`${data} && typeof ${data} == "object" && !Array.isArray(${data})`;
        break;
      case "integer":
        cond = numCond((0, codegen_1._)`!(${data} % 1) && !isNaN(${data})`);
        break;
      case "number":
        cond = numCond();
        break;
      default:
        return (0, codegen_1._)`typeof ${data} ${EQ} ${dataType}`;
    }
    return correct === DataType.Correct ? cond : (0, codegen_1.not)(cond);
    function numCond(_cond = codegen_1.nil) {
      return (0, codegen_1.and)((0, codegen_1._)`typeof ${data} == "number"`, _cond, strictNums ? (0, codegen_1._)`isFinite(${data})` : codegen_1.nil);
    }
  }
  exports.checkDataType = checkDataType;
  function checkDataTypes(dataTypes, data, strictNums, correct) {
    if (dataTypes.length === 1) {
      return checkDataType(dataTypes[0], data, strictNums, correct);
    }
    let cond;
    const types = (0, util_1.toHash)(dataTypes);
    if (types.array && types.object) {
      const notObj = (0, codegen_1._)`typeof ${data} != "object"`;
      cond = types.null ? notObj : (0, codegen_1._)`!${data} || ${notObj}`;
      delete types.null;
      delete types.array;
      delete types.object;
    } else {
      cond = codegen_1.nil;
    }
    if (types.number)
      delete types.integer;
    for (const t in types)
      cond = (0, codegen_1.and)(cond, checkDataType(t, data, strictNums, correct));
    return cond;
  }
  exports.checkDataTypes = checkDataTypes;
  var typeError = {
    message: ({ schema }) => `must be ${schema}`,
    params: ({ schema, schemaValue }) => typeof schema == "string" ? (0, codegen_1._)`{type: ${schema}}` : (0, codegen_1._)`{type: ${schemaValue}}`
  };
  function reportTypeError(it) {
    const cxt = getTypeErrorContext(it);
    (0, errors_1.reportError)(cxt, typeError);
  }
  exports.reportTypeError = reportTypeError;
  function getTypeErrorContext(it) {
    const { gen, data, schema } = it;
    const schemaCode = (0, util_1.schemaRefOrVal)(it, schema, "type");
    return {
      gen,
      keyword: "type",
      data,
      schema: schema.type,
      schemaCode,
      schemaValue: schemaCode,
      parentSchema: schema,
      params: {},
      it
    };
  }
});

// ../../../node_modules/ajv/dist/compile/validate/defaults.js
var require_defaults = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  exports.assignDefaults = undefined;
  var codegen_1 = require_codegen();
  var util_1 = require_util();
  function assignDefaults(it, ty) {
    const { properties, items } = it.schema;
    if (ty === "object" && properties) {
      for (const key in properties) {
        assignDefault(it, key, properties[key].default);
      }
    } else if (ty === "array" && Array.isArray(items)) {
      items.forEach((sch, i) => assignDefault(it, i, sch.default));
    }
  }
  exports.assignDefaults = assignDefaults;
  function assignDefault(it, prop, defaultValue) {
    const { gen, compositeRule, data, opts } = it;
    if (defaultValue === undefined)
      return;
    const childData = (0, codegen_1._)`${data}${(0, codegen_1.getProperty)(prop)}`;
    if (compositeRule) {
      (0, util_1.checkStrictMode)(it, `default is ignored for: ${childData}`);
      return;
    }
    let condition = (0, codegen_1._)`${childData} === undefined`;
    if (opts.useDefaults === "empty") {
      condition = (0, codegen_1._)`${condition} || ${childData} === null || ${childData} === ""`;
    }
    gen.if(condition, (0, codegen_1._)`${childData} = ${(0, codegen_1.stringify)(defaultValue)}`);
  }
});

// ../../../node_modules/ajv/dist/vocabularies/code.js
var require_code2 = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  exports.validateUnion = exports.validateArray = exports.usePattern = exports.callValidateCode = exports.schemaProperties = exports.allSchemaProperties = exports.noPropertyInData = exports.propertyInData = exports.isOwnProperty = exports.hasPropFunc = exports.reportMissingProp = exports.checkMissingProp = exports.checkReportMissingProp = undefined;
  var codegen_1 = require_codegen();
  var util_1 = require_util();
  var names_1 = require_names();
  var util_2 = require_util();
  function checkReportMissingProp(cxt, prop) {
    const { gen, data, it } = cxt;
    gen.if(noPropertyInData(gen, data, prop, it.opts.ownProperties), () => {
      cxt.setParams({ missingProperty: (0, codegen_1._)`${prop}` }, true);
      cxt.error();
    });
  }
  exports.checkReportMissingProp = checkReportMissingProp;
  function checkMissingProp({ gen, data, it: { opts } }, properties, missing) {
    return (0, codegen_1.or)(...properties.map((prop) => (0, codegen_1.and)(noPropertyInData(gen, data, prop, opts.ownProperties), (0, codegen_1._)`${missing} = ${prop}`)));
  }
  exports.checkMissingProp = checkMissingProp;
  function reportMissingProp(cxt, missing) {
    cxt.setParams({ missingProperty: missing }, true);
    cxt.error();
  }
  exports.reportMissingProp = reportMissingProp;
  function hasPropFunc(gen) {
    return gen.scopeValue("func", {
      ref: Object.prototype.hasOwnProperty,
      code: (0, codegen_1._)`Object.prototype.hasOwnProperty`
    });
  }
  exports.hasPropFunc = hasPropFunc;
  function isOwnProperty(gen, data, property) {
    return (0, codegen_1._)`${hasPropFunc(gen)}.call(${data}, ${property})`;
  }
  exports.isOwnProperty = isOwnProperty;
  function propertyInData(gen, data, property, ownProperties) {
    const cond = (0, codegen_1._)`${data}${(0, codegen_1.getProperty)(property)} !== undefined`;
    return ownProperties ? (0, codegen_1._)`${cond} && ${isOwnProperty(gen, data, property)}` : cond;
  }
  exports.propertyInData = propertyInData;
  function noPropertyInData(gen, data, property, ownProperties) {
    const cond = (0, codegen_1._)`${data}${(0, codegen_1.getProperty)(property)} === undefined`;
    return ownProperties ? (0, codegen_1.or)(cond, (0, codegen_1.not)(isOwnProperty(gen, data, property))) : cond;
  }
  exports.noPropertyInData = noPropertyInData;
  function allSchemaProperties(schemaMap) {
    return schemaMap ? Object.keys(schemaMap).filter((p) => p !== "__proto__") : [];
  }
  exports.allSchemaProperties = allSchemaProperties;
  function schemaProperties(it, schemaMap) {
    return allSchemaProperties(schemaMap).filter((p) => !(0, util_1.alwaysValidSchema)(it, schemaMap[p]));
  }
  exports.schemaProperties = schemaProperties;
  function callValidateCode({ schemaCode, data, it: { gen, topSchemaRef, schemaPath, errorPath }, it }, func, context, passSchema) {
    const dataAndSchema = passSchema ? (0, codegen_1._)`${schemaCode}, ${data}, ${topSchemaRef}${schemaPath}` : data;
    const valCxt = [
      [names_1.default.instancePath, (0, codegen_1.strConcat)(names_1.default.instancePath, errorPath)],
      [names_1.default.parentData, it.parentData],
      [names_1.default.parentDataProperty, it.parentDataProperty],
      [names_1.default.rootData, names_1.default.rootData]
    ];
    if (it.opts.dynamicRef)
      valCxt.push([names_1.default.dynamicAnchors, names_1.default.dynamicAnchors]);
    const args = (0, codegen_1._)`${dataAndSchema}, ${gen.object(...valCxt)}`;
    return context !== codegen_1.nil ? (0, codegen_1._)`${func}.call(${context}, ${args})` : (0, codegen_1._)`${func}(${args})`;
  }
  exports.callValidateCode = callValidateCode;
  var newRegExp = (0, codegen_1._)`new RegExp`;
  function usePattern({ gen, it: { opts } }, pattern) {
    const u = opts.unicodeRegExp ? "u" : "";
    const { regExp } = opts.code;
    const rx = regExp(pattern, u);
    return gen.scopeValue("pattern", {
      key: rx.toString(),
      ref: rx,
      code: (0, codegen_1._)`${regExp.code === "new RegExp" ? newRegExp : (0, util_2.useFunc)(gen, regExp)}(${pattern}, ${u})`
    });
  }
  exports.usePattern = usePattern;
  function validateArray(cxt) {
    const { gen, data, keyword, it } = cxt;
    const valid = gen.name("valid");
    if (it.allErrors) {
      const validArr = gen.let("valid", true);
      validateItems(() => gen.assign(validArr, false));
      return validArr;
    }
    gen.var(valid, true);
    validateItems(() => gen.break());
    return valid;
    function validateItems(notValid) {
      const len = gen.const("len", (0, codegen_1._)`${data}.length`);
      gen.forRange("i", 0, len, (i) => {
        cxt.subschema({
          keyword,
          dataProp: i,
          dataPropType: util_1.Type.Num
        }, valid);
        gen.if((0, codegen_1.not)(valid), notValid);
      });
    }
  }
  exports.validateArray = validateArray;
  function validateUnion(cxt) {
    const { gen, schema, keyword, it } = cxt;
    if (!Array.isArray(schema))
      throw new Error("ajv implementation error");
    const alwaysValid = schema.some((sch) => (0, util_1.alwaysValidSchema)(it, sch));
    if (alwaysValid && !it.opts.unevaluated)
      return;
    const valid = gen.let("valid", false);
    const schValid = gen.name("_valid");
    gen.block(() => schema.forEach((_sch, i) => {
      const schCxt = cxt.subschema({
        keyword,
        schemaProp: i,
        compositeRule: true
      }, schValid);
      gen.assign(valid, (0, codegen_1._)`${valid} || ${schValid}`);
      const merged = cxt.mergeValidEvaluated(schCxt, schValid);
      if (!merged)
        gen.if((0, codegen_1.not)(valid));
    }));
    cxt.result(valid, () => cxt.reset(), () => cxt.error(true));
  }
  exports.validateUnion = validateUnion;
});

// ../../../node_modules/ajv/dist/compile/validate/keyword.js
var require_keyword = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  exports.validateKeywordUsage = exports.validSchemaType = exports.funcKeywordCode = exports.macroKeywordCode = undefined;
  var codegen_1 = require_codegen();
  var names_1 = require_names();
  var code_1 = require_code2();
  var errors_1 = require_errors();
  function macroKeywordCode(cxt, def) {
    const { gen, keyword, schema, parentSchema, it } = cxt;
    const macroSchema = def.macro.call(it.self, schema, parentSchema, it);
    const schemaRef = useKeyword(gen, keyword, macroSchema);
    if (it.opts.validateSchema !== false)
      it.self.validateSchema(macroSchema, true);
    const valid = gen.name("valid");
    cxt.subschema({
      schema: macroSchema,
      schemaPath: codegen_1.nil,
      errSchemaPath: `${it.errSchemaPath}/${keyword}`,
      topSchemaRef: schemaRef,
      compositeRule: true
    }, valid);
    cxt.pass(valid, () => cxt.error(true));
  }
  exports.macroKeywordCode = macroKeywordCode;
  function funcKeywordCode(cxt, def) {
    var _a;
    const { gen, keyword, schema, parentSchema, $data, it } = cxt;
    checkAsyncKeyword(it, def);
    const validate = !$data && def.compile ? def.compile.call(it.self, schema, parentSchema, it) : def.validate;
    const validateRef = useKeyword(gen, keyword, validate);
    const valid = gen.let("valid");
    cxt.block$data(valid, validateKeyword);
    cxt.ok((_a = def.valid) !== null && _a !== undefined ? _a : valid);
    function validateKeyword() {
      if (def.errors === false) {
        assignValid();
        if (def.modifying)
          modifyData(cxt);
        reportErrs(() => cxt.error());
      } else {
        const ruleErrs = def.async ? validateAsync() : validateSync();
        if (def.modifying)
          modifyData(cxt);
        reportErrs(() => addErrs(cxt, ruleErrs));
      }
    }
    function validateAsync() {
      const ruleErrs = gen.let("ruleErrs", null);
      gen.try(() => assignValid((0, codegen_1._)`await `), (e) => gen.assign(valid, false).if((0, codegen_1._)`${e} instanceof ${it.ValidationError}`, () => gen.assign(ruleErrs, (0, codegen_1._)`${e}.errors`), () => gen.throw(e)));
      return ruleErrs;
    }
    function validateSync() {
      const validateErrs = (0, codegen_1._)`${validateRef}.errors`;
      gen.assign(validateErrs, null);
      assignValid(codegen_1.nil);
      return validateErrs;
    }
    function assignValid(_await = def.async ? (0, codegen_1._)`await ` : codegen_1.nil) {
      const passCxt = it.opts.passContext ? names_1.default.this : names_1.default.self;
      const passSchema = !(("compile" in def) && !$data || def.schema === false);
      gen.assign(valid, (0, codegen_1._)`${_await}${(0, code_1.callValidateCode)(cxt, validateRef, passCxt, passSchema)}`, def.modifying);
    }
    function reportErrs(errors) {
      var _a;
      gen.if((0, codegen_1.not)((_a = def.valid) !== null && _a !== undefined ? _a : valid), errors);
    }
  }
  exports.funcKeywordCode = funcKeywordCode;
  function modifyData(cxt) {
    const { gen, data, it } = cxt;
    gen.if(it.parentData, () => gen.assign(data, (0, codegen_1._)`${it.parentData}[${it.parentDataProperty}]`));
  }
  function addErrs(cxt, errs) {
    const { gen } = cxt;
    gen.if((0, codegen_1._)`Array.isArray(${errs})`, () => {
      gen.assign(names_1.default.vErrors, (0, codegen_1._)`${names_1.default.vErrors} === null ? ${errs} : ${names_1.default.vErrors}.concat(${errs})`).assign(names_1.default.errors, (0, codegen_1._)`${names_1.default.vErrors}.length`);
      (0, errors_1.extendErrors)(cxt);
    }, () => cxt.error());
  }
  function checkAsyncKeyword({ schemaEnv }, def) {
    if (def.async && !schemaEnv.$async)
      throw new Error("async keyword in sync schema");
  }
  function useKeyword(gen, keyword, result) {
    if (result === undefined)
      throw new Error(`keyword "${keyword}" failed to compile`);
    return gen.scopeValue("keyword", typeof result == "function" ? { ref: result } : { ref: result, code: (0, codegen_1.stringify)(result) });
  }
  function validSchemaType(schema, schemaType, allowUndefined = false) {
    return !schemaType.length || schemaType.some((st) => st === "array" ? Array.isArray(schema) : st === "object" ? schema && typeof schema == "object" && !Array.isArray(schema) : typeof schema == st || allowUndefined && typeof schema == "undefined");
  }
  exports.validSchemaType = validSchemaType;
  function validateKeywordUsage({ schema, opts, self, errSchemaPath }, def, keyword) {
    if (Array.isArray(def.keyword) ? !def.keyword.includes(keyword) : def.keyword !== keyword) {
      throw new Error("ajv implementation error");
    }
    const deps = def.dependencies;
    if (deps === null || deps === undefined ? undefined : deps.some((kwd) => !Object.prototype.hasOwnProperty.call(schema, kwd))) {
      throw new Error(`parent schema must have dependencies of ${keyword}: ${deps.join(",")}`);
    }
    if (def.validateSchema) {
      const valid = def.validateSchema(schema[keyword]);
      if (!valid) {
        const msg = `keyword "${keyword}" value is invalid at path "${errSchemaPath}": ` + self.errorsText(def.validateSchema.errors);
        if (opts.validateSchema === "log")
          self.logger.error(msg);
        else
          throw new Error(msg);
      }
    }
  }
  exports.validateKeywordUsage = validateKeywordUsage;
});

// ../../../node_modules/ajv/dist/compile/validate/subschema.js
var require_subschema = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  exports.extendSubschemaMode = exports.extendSubschemaData = exports.getSubschema = undefined;
  var codegen_1 = require_codegen();
  var util_1 = require_util();
  function getSubschema(it, { keyword, schemaProp, schema, schemaPath, errSchemaPath, topSchemaRef }) {
    if (keyword !== undefined && schema !== undefined) {
      throw new Error('both "keyword" and "schema" passed, only one allowed');
    }
    if (keyword !== undefined) {
      const sch = it.schema[keyword];
      return schemaProp === undefined ? {
        schema: sch,
        schemaPath: (0, codegen_1._)`${it.schemaPath}${(0, codegen_1.getProperty)(keyword)}`,
        errSchemaPath: `${it.errSchemaPath}/${keyword}`
      } : {
        schema: sch[schemaProp],
        schemaPath: (0, codegen_1._)`${it.schemaPath}${(0, codegen_1.getProperty)(keyword)}${(0, codegen_1.getProperty)(schemaProp)}`,
        errSchemaPath: `${it.errSchemaPath}/${keyword}/${(0, util_1.escapeFragment)(schemaProp)}`
      };
    }
    if (schema !== undefined) {
      if (schemaPath === undefined || errSchemaPath === undefined || topSchemaRef === undefined) {
        throw new Error('"schemaPath", "errSchemaPath" and "topSchemaRef" are required with "schema"');
      }
      return {
        schema,
        schemaPath,
        topSchemaRef,
        errSchemaPath
      };
    }
    throw new Error('either "keyword" or "schema" must be passed');
  }
  exports.getSubschema = getSubschema;
  function extendSubschemaData(subschema, it, { dataProp, dataPropType: dpType, data, dataTypes, propertyName }) {
    if (data !== undefined && dataProp !== undefined) {
      throw new Error('both "data" and "dataProp" passed, only one allowed');
    }
    const { gen } = it;
    if (dataProp !== undefined) {
      const { errorPath, dataPathArr, opts } = it;
      const nextData = gen.let("data", (0, codegen_1._)`${it.data}${(0, codegen_1.getProperty)(dataProp)}`, true);
      dataContextProps(nextData);
      subschema.errorPath = (0, codegen_1.str)`${errorPath}${(0, util_1.getErrorPath)(dataProp, dpType, opts.jsPropertySyntax)}`;
      subschema.parentDataProperty = (0, codegen_1._)`${dataProp}`;
      subschema.dataPathArr = [...dataPathArr, subschema.parentDataProperty];
    }
    if (data !== undefined) {
      const nextData = data instanceof codegen_1.Name ? data : gen.let("data", data, true);
      dataContextProps(nextData);
      if (propertyName !== undefined)
        subschema.propertyName = propertyName;
    }
    if (dataTypes)
      subschema.dataTypes = dataTypes;
    function dataContextProps(_nextData) {
      subschema.data = _nextData;
      subschema.dataLevel = it.dataLevel + 1;
      subschema.dataTypes = [];
      it.definedProperties = new Set;
      subschema.parentData = it.data;
      subschema.dataNames = [...it.dataNames, _nextData];
    }
  }
  exports.extendSubschemaData = extendSubschemaData;
  function extendSubschemaMode(subschema, { jtdDiscriminator, jtdMetadata, compositeRule, createErrors, allErrors }) {
    if (compositeRule !== undefined)
      subschema.compositeRule = compositeRule;
    if (createErrors !== undefined)
      subschema.createErrors = createErrors;
    if (allErrors !== undefined)
      subschema.allErrors = allErrors;
    subschema.jtdDiscriminator = jtdDiscriminator;
    subschema.jtdMetadata = jtdMetadata;
  }
  exports.extendSubschemaMode = extendSubschemaMode;
});

// ../../../node_modules/fast-deep-equal/index.js
var require_fast_deep_equal = __commonJS(function(exports, module) {
  module.exports = function equal(a, b) {
    if (a === b)
      return true;
    if (a && b && typeof a == "object" && typeof b == "object") {
      if (a.constructor !== b.constructor)
        return false;
      var length, i, keys;
      if (Array.isArray(a)) {
        length = a.length;
        if (length != b.length)
          return false;
        for (i = length;i-- !== 0; )
          if (!equal(a[i], b[i]))
            return false;
        return true;
      }
      if (a.constructor === RegExp)
        return a.source === b.source && a.flags === b.flags;
      if (a.valueOf !== Object.prototype.valueOf)
        return a.valueOf() === b.valueOf();
      if (a.toString !== Object.prototype.toString)
        return a.toString() === b.toString();
      keys = Object.keys(a);
      length = keys.length;
      if (length !== Object.keys(b).length)
        return false;
      for (i = length;i-- !== 0; )
        if (!Object.prototype.hasOwnProperty.call(b, keys[i]))
          return false;
      for (i = length;i-- !== 0; ) {
        var key = keys[i];
        if (!equal(a[key], b[key]))
          return false;
      }
      return true;
    }
    return a !== a && b !== b;
  };
});

// ../../../node_modules/json-schema-traverse/index.js
var require_json_schema_traverse = __commonJS(function(exports, module) {
  var traverse = module.exports = function(schema, opts, cb) {
    if (typeof opts == "function") {
      cb = opts;
      opts = {};
    }
    cb = opts.cb || cb;
    var pre = typeof cb == "function" ? cb : cb.pre || function() {};
    var post = cb.post || function() {};
    _traverse(opts, pre, post, schema, "", schema);
  };
  traverse.keywords = {
    additionalItems: true,
    items: true,
    contains: true,
    additionalProperties: true,
    propertyNames: true,
    not: true,
    if: true,
    then: true,
    else: true
  };
  traverse.arrayKeywords = {
    items: true,
    allOf: true,
    anyOf: true,
    oneOf: true
  };
  traverse.propsKeywords = {
    $defs: true,
    definitions: true,
    properties: true,
    patternProperties: true,
    dependencies: true
  };
  traverse.skipKeywords = {
    default: true,
    enum: true,
    const: true,
    required: true,
    maximum: true,
    minimum: true,
    exclusiveMaximum: true,
    exclusiveMinimum: true,
    multipleOf: true,
    maxLength: true,
    minLength: true,
    pattern: true,
    format: true,
    maxItems: true,
    minItems: true,
    uniqueItems: true,
    maxProperties: true,
    minProperties: true
  };
  function _traverse(opts, pre, post, schema, jsonPtr, rootSchema, parentJsonPtr, parentKeyword, parentSchema, keyIndex) {
    if (schema && typeof schema == "object" && !Array.isArray(schema)) {
      pre(schema, jsonPtr, rootSchema, parentJsonPtr, parentKeyword, parentSchema, keyIndex);
      for (var key in schema) {
        var sch = schema[key];
        if (Array.isArray(sch)) {
          if (key in traverse.arrayKeywords) {
            for (var i = 0;i < sch.length; i++)
              _traverse(opts, pre, post, sch[i], jsonPtr + "/" + key + "/" + i, rootSchema, jsonPtr, key, schema, i);
          }
        } else if (key in traverse.propsKeywords) {
          if (sch && typeof sch == "object") {
            for (var prop in sch)
              _traverse(opts, pre, post, sch[prop], jsonPtr + "/" + key + "/" + escapeJsonPtr(prop), rootSchema, jsonPtr, key, schema, prop);
          }
        } else if (key in traverse.keywords || opts.allKeys && !(key in traverse.skipKeywords)) {
          _traverse(opts, pre, post, sch, jsonPtr + "/" + key, rootSchema, jsonPtr, key, schema);
        }
      }
      post(schema, jsonPtr, rootSchema, parentJsonPtr, parentKeyword, parentSchema, keyIndex);
    }
  }
  function escapeJsonPtr(str) {
    return str.replace(/~/g, "~0").replace(/\//g, "~1");
  }
});

// ../../../node_modules/ajv/dist/compile/resolve.js
var require_resolve = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  exports.getSchemaRefs = exports.resolveUrl = exports.normalizeId = exports._getFullPath = exports.getFullPath = exports.inlineRef = undefined;
  var util_1 = require_util();
  var equal = require_fast_deep_equal();
  var traverse = require_json_schema_traverse();
  var SIMPLE_INLINED = new Set([
    "type",
    "format",
    "pattern",
    "maxLength",
    "minLength",
    "maxProperties",
    "minProperties",
    "maxItems",
    "minItems",
    "maximum",
    "minimum",
    "uniqueItems",
    "multipleOf",
    "required",
    "enum",
    "const"
  ]);
  function inlineRef(schema, limit = true) {
    if (typeof schema == "boolean")
      return true;
    if (limit === true)
      return !hasRef(schema);
    if (!limit)
      return false;
    return countKeys(schema) <= limit;
  }
  exports.inlineRef = inlineRef;
  var REF_KEYWORDS = new Set([
    "$ref",
    "$recursiveRef",
    "$recursiveAnchor",
    "$dynamicRef",
    "$dynamicAnchor"
  ]);
  function hasRef(schema) {
    for (const key in schema) {
      if (REF_KEYWORDS.has(key))
        return true;
      const sch = schema[key];
      if (Array.isArray(sch) && sch.some(hasRef))
        return true;
      if (typeof sch == "object" && hasRef(sch))
        return true;
    }
    return false;
  }
  function countKeys(schema) {
    let count = 0;
    for (const key in schema) {
      if (key === "$ref")
        return Infinity;
      count++;
      if (SIMPLE_INLINED.has(key))
        continue;
      if (typeof schema[key] == "object") {
        (0, util_1.eachItem)(schema[key], (sch) => count += countKeys(sch));
      }
      if (count === Infinity)
        return Infinity;
    }
    return count;
  }
  function getFullPath(resolver, id = "", normalize) {
    if (normalize !== false)
      id = normalizeId(id);
    const p = resolver.parse(id);
    return _getFullPath(resolver, p);
  }
  exports.getFullPath = getFullPath;
  function _getFullPath(resolver, p) {
    const serialized = resolver.serialize(p);
    return serialized.split("#")[0] + "#";
  }
  exports._getFullPath = _getFullPath;
  var TRAILING_SLASH_HASH = /#\/?$/;
  function normalizeId(id) {
    return id ? id.replace(TRAILING_SLASH_HASH, "") : "";
  }
  exports.normalizeId = normalizeId;
  function resolveUrl(resolver, baseId, id) {
    id = normalizeId(id);
    return resolver.resolve(baseId, id);
  }
  exports.resolveUrl = resolveUrl;
  var ANCHOR = /^[a-z_][-a-z0-9._]*$/i;
  function getSchemaRefs(schema, baseId) {
    if (typeof schema == "boolean")
      return {};
    const { schemaId, uriResolver } = this.opts;
    const schId = normalizeId(schema[schemaId] || baseId);
    const baseIds = { "": schId };
    const pathPrefix = getFullPath(uriResolver, schId, false);
    const localRefs = {};
    const schemaRefs = new Set;
    traverse(schema, { allKeys: true }, (sch, jsonPtr, _, parentJsonPtr) => {
      if (parentJsonPtr === undefined)
        return;
      const fullPath = pathPrefix + jsonPtr;
      let innerBaseId = baseIds[parentJsonPtr];
      if (typeof sch[schemaId] == "string")
        innerBaseId = addRef.call(this, sch[schemaId]);
      addAnchor.call(this, sch.$anchor);
      addAnchor.call(this, sch.$dynamicAnchor);
      baseIds[jsonPtr] = innerBaseId;
      function addRef(ref) {
        const _resolve = this.opts.uriResolver.resolve;
        ref = normalizeId(innerBaseId ? _resolve(innerBaseId, ref) : ref);
        if (schemaRefs.has(ref))
          throw ambiguos(ref);
        schemaRefs.add(ref);
        let schOrRef = this.refs[ref];
        if (typeof schOrRef == "string")
          schOrRef = this.refs[schOrRef];
        if (typeof schOrRef == "object") {
          checkAmbiguosRef(sch, schOrRef.schema, ref);
        } else if (ref !== normalizeId(fullPath)) {
          if (ref[0] === "#") {
            checkAmbiguosRef(sch, localRefs[ref], ref);
            localRefs[ref] = sch;
          } else {
            this.refs[ref] = fullPath;
          }
        }
        return ref;
      }
      function addAnchor(anchor) {
        if (typeof anchor == "string") {
          if (!ANCHOR.test(anchor))
            throw new Error(`invalid anchor "${anchor}"`);
          addRef.call(this, `#${anchor}`);
        }
      }
    });
    return localRefs;
    function checkAmbiguosRef(sch1, sch2, ref) {
      if (sch2 !== undefined && !equal(sch1, sch2))
        throw ambiguos(ref);
    }
    function ambiguos(ref) {
      return new Error(`reference "${ref}" resolves to more than one schema`);
    }
  }
  exports.getSchemaRefs = getSchemaRefs;
});

// ../../../node_modules/ajv/dist/compile/validate/index.js
var require_validate = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  exports.getData = exports.KeywordCxt = exports.validateFunctionCode = undefined;
  var boolSchema_1 = require_boolSchema();
  var dataType_1 = require_dataType();
  var applicability_1 = require_applicability();
  var dataType_2 = require_dataType();
  var defaults_1 = require_defaults();
  var keyword_1 = require_keyword();
  var subschema_1 = require_subschema();
  var codegen_1 = require_codegen();
  var names_1 = require_names();
  var resolve_1 = require_resolve();
  var util_1 = require_util();
  var errors_1 = require_errors();
  function validateFunctionCode(it) {
    if (isSchemaObj(it)) {
      checkKeywords(it);
      if (schemaCxtHasRules(it)) {
        topSchemaObjCode(it);
        return;
      }
    }
    validateFunction(it, () => (0, boolSchema_1.topBoolOrEmptySchema)(it));
  }
  exports.validateFunctionCode = validateFunctionCode;
  function validateFunction({ gen, validateName, schema, schemaEnv, opts }, body) {
    if (opts.code.es5) {
      gen.func(validateName, (0, codegen_1._)`${names_1.default.data}, ${names_1.default.valCxt}`, schemaEnv.$async, () => {
        gen.code((0, codegen_1._)`"use strict"; ${funcSourceUrl(schema, opts)}`);
        destructureValCxtES5(gen, opts);
        gen.code(body);
      });
    } else {
      gen.func(validateName, (0, codegen_1._)`${names_1.default.data}, ${destructureValCxt(opts)}`, schemaEnv.$async, () => gen.code(funcSourceUrl(schema, opts)).code(body));
    }
  }
  function destructureValCxt(opts) {
    return (0, codegen_1._)`{${names_1.default.instancePath}="", ${names_1.default.parentData}, ${names_1.default.parentDataProperty}, ${names_1.default.rootData}=${names_1.default.data}${opts.dynamicRef ? (0, codegen_1._)`, ${names_1.default.dynamicAnchors}={}` : codegen_1.nil}}={}`;
  }
  function destructureValCxtES5(gen, opts) {
    gen.if(names_1.default.valCxt, () => {
      gen.var(names_1.default.instancePath, (0, codegen_1._)`${names_1.default.valCxt}.${names_1.default.instancePath}`);
      gen.var(names_1.default.parentData, (0, codegen_1._)`${names_1.default.valCxt}.${names_1.default.parentData}`);
      gen.var(names_1.default.parentDataProperty, (0, codegen_1._)`${names_1.default.valCxt}.${names_1.default.parentDataProperty}`);
      gen.var(names_1.default.rootData, (0, codegen_1._)`${names_1.default.valCxt}.${names_1.default.rootData}`);
      if (opts.dynamicRef)
        gen.var(names_1.default.dynamicAnchors, (0, codegen_1._)`${names_1.default.valCxt}.${names_1.default.dynamicAnchors}`);
    }, () => {
      gen.var(names_1.default.instancePath, (0, codegen_1._)`""`);
      gen.var(names_1.default.parentData, (0, codegen_1._)`undefined`);
      gen.var(names_1.default.parentDataProperty, (0, codegen_1._)`undefined`);
      gen.var(names_1.default.rootData, names_1.default.data);
      if (opts.dynamicRef)
        gen.var(names_1.default.dynamicAnchors, (0, codegen_1._)`{}`);
    });
  }
  function topSchemaObjCode(it) {
    const { schema, opts, gen } = it;
    validateFunction(it, () => {
      if (opts.$comment && schema.$comment)
        commentKeyword(it);
      checkNoDefault(it);
      gen.let(names_1.default.vErrors, null);
      gen.let(names_1.default.errors, 0);
      if (opts.unevaluated)
        resetEvaluated(it);
      typeAndKeywords(it);
      returnResults(it);
    });
    return;
  }
  function resetEvaluated(it) {
    const { gen, validateName } = it;
    it.evaluated = gen.const("evaluated", (0, codegen_1._)`${validateName}.evaluated`);
    gen.if((0, codegen_1._)`${it.evaluated}.dynamicProps`, () => gen.assign((0, codegen_1._)`${it.evaluated}.props`, (0, codegen_1._)`undefined`));
    gen.if((0, codegen_1._)`${it.evaluated}.dynamicItems`, () => gen.assign((0, codegen_1._)`${it.evaluated}.items`, (0, codegen_1._)`undefined`));
  }
  function funcSourceUrl(schema, opts) {
    const schId = typeof schema == "object" && schema[opts.schemaId];
    return schId && (opts.code.source || opts.code.process) ? (0, codegen_1._)`/*# sourceURL=${schId} */` : codegen_1.nil;
  }
  function subschemaCode(it, valid) {
    if (isSchemaObj(it)) {
      checkKeywords(it);
      if (schemaCxtHasRules(it)) {
        subSchemaObjCode(it, valid);
        return;
      }
    }
    (0, boolSchema_1.boolOrEmptySchema)(it, valid);
  }
  function schemaCxtHasRules({ schema, self }) {
    if (typeof schema == "boolean")
      return !schema;
    for (const key in schema)
      if (self.RULES.all[key])
        return true;
    return false;
  }
  function isSchemaObj(it) {
    return typeof it.schema != "boolean";
  }
  function subSchemaObjCode(it, valid) {
    const { schema, gen, opts } = it;
    if (opts.$comment && schema.$comment)
      commentKeyword(it);
    updateContext(it);
    checkAsyncSchema(it);
    const errsCount = gen.const("_errs", names_1.default.errors);
    typeAndKeywords(it, errsCount);
    gen.var(valid, (0, codegen_1._)`${errsCount} === ${names_1.default.errors}`);
  }
  function checkKeywords(it) {
    (0, util_1.checkUnknownRules)(it);
    checkRefsAndKeywords(it);
  }
  function typeAndKeywords(it, errsCount) {
    if (it.opts.jtd)
      return schemaKeywords(it, [], false, errsCount);
    const types = (0, dataType_1.getSchemaTypes)(it.schema);
    const checkedTypes = (0, dataType_1.coerceAndCheckDataType)(it, types);
    schemaKeywords(it, types, !checkedTypes, errsCount);
  }
  function checkRefsAndKeywords(it) {
    const { schema, errSchemaPath, opts, self } = it;
    if (schema.$ref && opts.ignoreKeywordsWithRef && (0, util_1.schemaHasRulesButRef)(schema, self.RULES)) {
      self.logger.warn(`$ref: keywords ignored in schema at path "${errSchemaPath}"`);
    }
  }
  function checkNoDefault(it) {
    const { schema, opts } = it;
    if (schema.default !== undefined && opts.useDefaults && opts.strictSchema) {
      (0, util_1.checkStrictMode)(it, "default is ignored in the schema root");
    }
  }
  function updateContext(it) {
    const schId = it.schema[it.opts.schemaId];
    if (schId)
      it.baseId = (0, resolve_1.resolveUrl)(it.opts.uriResolver, it.baseId, schId);
  }
  function checkAsyncSchema(it) {
    if (it.schema.$async && !it.schemaEnv.$async)
      throw new Error("async schema in sync schema");
  }
  function commentKeyword({ gen, schemaEnv, schema, errSchemaPath, opts }) {
    const msg = schema.$comment;
    if (opts.$comment === true) {
      gen.code((0, codegen_1._)`${names_1.default.self}.logger.log(${msg})`);
    } else if (typeof opts.$comment == "function") {
      const schemaPath = (0, codegen_1.str)`${errSchemaPath}/$comment`;
      const rootName = gen.scopeValue("root", { ref: schemaEnv.root });
      gen.code((0, codegen_1._)`${names_1.default.self}.opts.$comment(${msg}, ${schemaPath}, ${rootName}.schema)`);
    }
  }
  function returnResults(it) {
    const { gen, schemaEnv, validateName, ValidationError, opts } = it;
    if (schemaEnv.$async) {
      gen.if((0, codegen_1._)`${names_1.default.errors} === 0`, () => gen.return(names_1.default.data), () => gen.throw((0, codegen_1._)`new ${ValidationError}(${names_1.default.vErrors})`));
    } else {
      gen.assign((0, codegen_1._)`${validateName}.errors`, names_1.default.vErrors);
      if (opts.unevaluated)
        assignEvaluated(it);
      gen.return((0, codegen_1._)`${names_1.default.errors} === 0`);
    }
  }
  function assignEvaluated({ gen, evaluated, props, items }) {
    if (props instanceof codegen_1.Name)
      gen.assign((0, codegen_1._)`${evaluated}.props`, props);
    if (items instanceof codegen_1.Name)
      gen.assign((0, codegen_1._)`${evaluated}.items`, items);
  }
  function schemaKeywords(it, types, typeErrors, errsCount) {
    const { gen, schema, data, allErrors, opts, self } = it;
    const { RULES } = self;
    if (schema.$ref && (opts.ignoreKeywordsWithRef || !(0, util_1.schemaHasRulesButRef)(schema, RULES))) {
      gen.block(() => keywordCode(it, "$ref", RULES.all.$ref.definition));
      return;
    }
    if (!opts.jtd)
      checkStrictTypes(it, types);
    gen.block(() => {
      for (const group of RULES.rules)
        groupKeywords(group);
      groupKeywords(RULES.post);
    });
    function groupKeywords(group) {
      if (!(0, applicability_1.shouldUseGroup)(schema, group))
        return;
      if (group.type) {
        gen.if((0, dataType_2.checkDataType)(group.type, data, opts.strictNumbers));
        iterateKeywords(it, group);
        if (types.length === 1 && types[0] === group.type && typeErrors) {
          gen.else();
          (0, dataType_2.reportTypeError)(it);
        }
        gen.endIf();
      } else {
        iterateKeywords(it, group);
      }
      if (!allErrors)
        gen.if((0, codegen_1._)`${names_1.default.errors} === ${errsCount || 0}`);
    }
  }
  function iterateKeywords(it, group) {
    const { gen, schema, opts: { useDefaults } } = it;
    if (useDefaults)
      (0, defaults_1.assignDefaults)(it, group.type);
    gen.block(() => {
      for (const rule of group.rules) {
        if ((0, applicability_1.shouldUseRule)(schema, rule)) {
          keywordCode(it, rule.keyword, rule.definition, group.type);
        }
      }
    });
  }
  function checkStrictTypes(it, types) {
    if (it.schemaEnv.meta || !it.opts.strictTypes)
      return;
    checkContextTypes(it, types);
    if (!it.opts.allowUnionTypes)
      checkMultipleTypes(it, types);
    checkKeywordTypes(it, it.dataTypes);
  }
  function checkContextTypes(it, types) {
    if (!types.length)
      return;
    if (!it.dataTypes.length) {
      it.dataTypes = types;
      return;
    }
    types.forEach((t) => {
      if (!includesType(it.dataTypes, t)) {
        strictTypesError(it, `type "${t}" not allowed by context "${it.dataTypes.join(",")}"`);
      }
    });
    narrowSchemaTypes(it, types);
  }
  function checkMultipleTypes(it, ts) {
    if (ts.length > 1 && !(ts.length === 2 && ts.includes("null"))) {
      strictTypesError(it, "use allowUnionTypes to allow union type keyword");
    }
  }
  function checkKeywordTypes(it, ts) {
    const rules = it.self.RULES.all;
    for (const keyword in rules) {
      const rule = rules[keyword];
      if (typeof rule == "object" && (0, applicability_1.shouldUseRule)(it.schema, rule)) {
        const { type } = rule.definition;
        if (type.length && !type.some((t) => hasApplicableType(ts, t))) {
          strictTypesError(it, `missing type "${type.join(",")}" for keyword "${keyword}"`);
        }
      }
    }
  }
  function hasApplicableType(schTs, kwdT) {
    return schTs.includes(kwdT) || kwdT === "number" && schTs.includes("integer");
  }
  function includesType(ts, t) {
    return ts.includes(t) || t === "integer" && ts.includes("number");
  }
  function narrowSchemaTypes(it, withTypes) {
    const ts = [];
    for (const t of it.dataTypes) {
      if (includesType(withTypes, t))
        ts.push(t);
      else if (withTypes.includes("integer") && t === "number")
        ts.push("integer");
    }
    it.dataTypes = ts;
  }
  function strictTypesError(it, msg) {
    const schemaPath = it.schemaEnv.baseId + it.errSchemaPath;
    msg += ` at "${schemaPath}" (strictTypes)`;
    (0, util_1.checkStrictMode)(it, msg, it.opts.strictTypes);
  }

  class KeywordCxt {
    constructor(it, def, keyword) {
      (0, keyword_1.validateKeywordUsage)(it, def, keyword);
      this.gen = it.gen;
      this.allErrors = it.allErrors;
      this.keyword = keyword;
      this.data = it.data;
      this.schema = it.schema[keyword];
      this.$data = def.$data && it.opts.$data && this.schema && this.schema.$data;
      this.schemaValue = (0, util_1.schemaRefOrVal)(it, this.schema, keyword, this.$data);
      this.schemaType = def.schemaType;
      this.parentSchema = it.schema;
      this.params = {};
      this.it = it;
      this.def = def;
      if (this.$data) {
        this.schemaCode = it.gen.const("vSchema", getData(this.$data, it));
      } else {
        this.schemaCode = this.schemaValue;
        if (!(0, keyword_1.validSchemaType)(this.schema, def.schemaType, def.allowUndefined)) {
          throw new Error(`${keyword} value must be ${JSON.stringify(def.schemaType)}`);
        }
      }
      if ("code" in def ? def.trackErrors : def.errors !== false) {
        this.errsCount = it.gen.const("_errs", names_1.default.errors);
      }
    }
    result(condition, successAction, failAction) {
      this.failResult((0, codegen_1.not)(condition), successAction, failAction);
    }
    failResult(condition, successAction, failAction) {
      this.gen.if(condition);
      if (failAction)
        failAction();
      else
        this.error();
      if (successAction) {
        this.gen.else();
        successAction();
        if (this.allErrors)
          this.gen.endIf();
      } else {
        if (this.allErrors)
          this.gen.endIf();
        else
          this.gen.else();
      }
    }
    pass(condition, failAction) {
      this.failResult((0, codegen_1.not)(condition), undefined, failAction);
    }
    fail(condition) {
      if (condition === undefined) {
        this.error();
        if (!this.allErrors)
          this.gen.if(false);
        return;
      }
      this.gen.if(condition);
      this.error();
      if (this.allErrors)
        this.gen.endIf();
      else
        this.gen.else();
    }
    fail$data(condition) {
      if (!this.$data)
        return this.fail(condition);
      const { schemaCode } = this;
      this.fail((0, codegen_1._)`${schemaCode} !== undefined && (${(0, codegen_1.or)(this.invalid$data(), condition)})`);
    }
    error(append, errorParams, errorPaths) {
      if (errorParams) {
        this.setParams(errorParams);
        this._error(append, errorPaths);
        this.setParams({});
        return;
      }
      this._error(append, errorPaths);
    }
    _error(append, errorPaths) {
      (append ? errors_1.reportExtraError : errors_1.reportError)(this, this.def.error, errorPaths);
    }
    $dataError() {
      (0, errors_1.reportError)(this, this.def.$dataError || errors_1.keyword$DataError);
    }
    reset() {
      if (this.errsCount === undefined)
        throw new Error('add "trackErrors" to keyword definition');
      (0, errors_1.resetErrorsCount)(this.gen, this.errsCount);
    }
    ok(cond) {
      if (!this.allErrors)
        this.gen.if(cond);
    }
    setParams(obj, assign) {
      if (assign)
        Object.assign(this.params, obj);
      else
        this.params = obj;
    }
    block$data(valid, codeBlock, $dataValid = codegen_1.nil) {
      this.gen.block(() => {
        this.check$data(valid, $dataValid);
        codeBlock();
      });
    }
    check$data(valid = codegen_1.nil, $dataValid = codegen_1.nil) {
      if (!this.$data)
        return;
      const { gen, schemaCode, schemaType, def } = this;
      gen.if((0, codegen_1.or)((0, codegen_1._)`${schemaCode} === undefined`, $dataValid));
      if (valid !== codegen_1.nil)
        gen.assign(valid, true);
      if (schemaType.length || def.validateSchema) {
        gen.elseIf(this.invalid$data());
        this.$dataError();
        if (valid !== codegen_1.nil)
          gen.assign(valid, false);
      }
      gen.else();
    }
    invalid$data() {
      const { gen, schemaCode, schemaType, def, it } = this;
      return (0, codegen_1.or)(wrong$DataType(), invalid$DataSchema());
      function wrong$DataType() {
        if (schemaType.length) {
          if (!(schemaCode instanceof codegen_1.Name))
            throw new Error("ajv implementation error");
          const st = Array.isArray(schemaType) ? schemaType : [schemaType];
          return (0, codegen_1._)`${(0, dataType_2.checkDataTypes)(st, schemaCode, it.opts.strictNumbers, dataType_2.DataType.Wrong)}`;
        }
        return codegen_1.nil;
      }
      function invalid$DataSchema() {
        if (def.validateSchema) {
          const validateSchemaRef = gen.scopeValue("validate$data", { ref: def.validateSchema });
          return (0, codegen_1._)`!${validateSchemaRef}(${schemaCode})`;
        }
        return codegen_1.nil;
      }
    }
    subschema(appl, valid) {
      const subschema = (0, subschema_1.getSubschema)(this.it, appl);
      (0, subschema_1.extendSubschemaData)(subschema, this.it, appl);
      (0, subschema_1.extendSubschemaMode)(subschema, appl);
      const nextContext = { ...this.it, ...subschema, items: undefined, props: undefined };
      subschemaCode(nextContext, valid);
      return nextContext;
    }
    mergeEvaluated(schemaCxt, toName) {
      const { it, gen } = this;
      if (!it.opts.unevaluated)
        return;
      if (it.props !== true && schemaCxt.props !== undefined) {
        it.props = util_1.mergeEvaluated.props(gen, schemaCxt.props, it.props, toName);
      }
      if (it.items !== true && schemaCxt.items !== undefined) {
        it.items = util_1.mergeEvaluated.items(gen, schemaCxt.items, it.items, toName);
      }
    }
    mergeValidEvaluated(schemaCxt, valid) {
      const { it, gen } = this;
      if (it.opts.unevaluated && (it.props !== true || it.items !== true)) {
        gen.if(valid, () => this.mergeEvaluated(schemaCxt, codegen_1.Name));
        return true;
      }
    }
  }
  exports.KeywordCxt = KeywordCxt;
  function keywordCode(it, keyword, def, ruleType) {
    const cxt = new KeywordCxt(it, def, keyword);
    if ("code" in def) {
      def.code(cxt, ruleType);
    } else if (cxt.$data && def.validate) {
      (0, keyword_1.funcKeywordCode)(cxt, def);
    } else if ("macro" in def) {
      (0, keyword_1.macroKeywordCode)(cxt, def);
    } else if (def.compile || def.validate) {
      (0, keyword_1.funcKeywordCode)(cxt, def);
    }
  }
  var JSON_POINTER = /^\/(?:[^~]|~0|~1)*$/;
  var RELATIVE_JSON_POINTER = /^([0-9]+)(#|\/(?:[^~]|~0|~1)*)?$/;
  function getData($data, { dataLevel, dataNames, dataPathArr }) {
    let jsonPointer;
    let data;
    if ($data === "")
      return names_1.default.rootData;
    if ($data[0] === "/") {
      if (!JSON_POINTER.test($data))
        throw new Error(`Invalid JSON-pointer: ${$data}`);
      jsonPointer = $data;
      data = names_1.default.rootData;
    } else {
      const matches = RELATIVE_JSON_POINTER.exec($data);
      if (!matches)
        throw new Error(`Invalid JSON-pointer: ${$data}`);
      const up = +matches[1];
      jsonPointer = matches[2];
      if (jsonPointer === "#") {
        if (up >= dataLevel)
          throw new Error(errorMsg("property/index", up));
        return dataPathArr[dataLevel - up];
      }
      if (up > dataLevel)
        throw new Error(errorMsg("data", up));
      data = dataNames[dataLevel - up];
      if (!jsonPointer)
        return data;
    }
    let expr = data;
    const segments = jsonPointer.split("/");
    for (const segment of segments) {
      if (segment) {
        data = (0, codegen_1._)`${data}${(0, codegen_1.getProperty)((0, util_1.unescapeJsonPointer)(segment))}`;
        expr = (0, codegen_1._)`${expr} && ${data}`;
      }
    }
    return expr;
    function errorMsg(pointerType, up) {
      return `Cannot access ${pointerType} ${up} levels up, current level is ${dataLevel}`;
    }
  }
  exports.getData = getData;
});

// ../../../node_modules/ajv/dist/runtime/validation_error.js
var require_validation_error = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });

  class ValidationError extends Error {
    constructor(errors) {
      super("validation failed");
      this.errors = errors;
      this.ajv = this.validation = true;
    }
  }
  exports.default = ValidationError;
});

// ../../../node_modules/ajv/dist/compile/ref_error.js
var require_ref_error = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  var resolve_1 = require_resolve();

  class MissingRefError extends Error {
    constructor(resolver, baseId, ref, msg) {
      super(msg || `can't resolve reference ${ref} from id ${baseId}`);
      this.missingRef = (0, resolve_1.resolveUrl)(resolver, baseId, ref);
      this.missingSchema = (0, resolve_1.normalizeId)((0, resolve_1.getFullPath)(resolver, this.missingRef));
    }
  }
  exports.default = MissingRefError;
});

// ../../../node_modules/ajv/dist/compile/index.js
var require_compile = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  exports.resolveSchema = exports.getCompilingSchema = exports.resolveRef = exports.compileSchema = exports.SchemaEnv = undefined;
  var codegen_1 = require_codegen();
  var validation_error_1 = require_validation_error();
  var names_1 = require_names();
  var resolve_1 = require_resolve();
  var util_1 = require_util();
  var validate_1 = require_validate();

  class SchemaEnv {
    constructor(env) {
      var _a;
      this.refs = {};
      this.dynamicAnchors = {};
      let schema;
      if (typeof env.schema == "object")
        schema = env.schema;
      this.schema = env.schema;
      this.schemaId = env.schemaId;
      this.root = env.root || this;
      this.baseId = (_a = env.baseId) !== null && _a !== undefined ? _a : (0, resolve_1.normalizeId)(schema === null || schema === undefined ? undefined : schema[env.schemaId || "$id"]);
      this.schemaPath = env.schemaPath;
      this.localRefs = env.localRefs;
      this.meta = env.meta;
      this.$async = schema === null || schema === undefined ? undefined : schema.$async;
      this.refs = {};
    }
  }
  exports.SchemaEnv = SchemaEnv;
  function compileSchema(sch) {
    const _sch = getCompilingSchema.call(this, sch);
    if (_sch)
      return _sch;
    const rootId = (0, resolve_1.getFullPath)(this.opts.uriResolver, sch.root.baseId);
    const { es5, lines } = this.opts.code;
    const { ownProperties } = this.opts;
    const gen = new codegen_1.CodeGen(this.scope, { es5, lines, ownProperties });
    let _ValidationError;
    if (sch.$async) {
      _ValidationError = gen.scopeValue("Error", {
        ref: validation_error_1.default,
        code: (0, codegen_1._)`require("ajv/dist/runtime/validation_error").default`
      });
    }
    const validateName = gen.scopeName("validate");
    sch.validateName = validateName;
    const schemaCxt = {
      gen,
      allErrors: this.opts.allErrors,
      data: names_1.default.data,
      parentData: names_1.default.parentData,
      parentDataProperty: names_1.default.parentDataProperty,
      dataNames: [names_1.default.data],
      dataPathArr: [codegen_1.nil],
      dataLevel: 0,
      dataTypes: [],
      definedProperties: new Set,
      topSchemaRef: gen.scopeValue("schema", this.opts.code.source === true ? { ref: sch.schema, code: (0, codegen_1.stringify)(sch.schema) } : { ref: sch.schema }),
      validateName,
      ValidationError: _ValidationError,
      schema: sch.schema,
      schemaEnv: sch,
      rootId,
      baseId: sch.baseId || rootId,
      schemaPath: codegen_1.nil,
      errSchemaPath: sch.schemaPath || (this.opts.jtd ? "" : "#"),
      errorPath: (0, codegen_1._)`""`,
      opts: this.opts,
      self: this
    };
    let sourceCode;
    try {
      this._compilations.add(sch);
      (0, validate_1.validateFunctionCode)(schemaCxt);
      gen.optimize(this.opts.code.optimize);
      const validateCode = gen.toString();
      sourceCode = `${gen.scopeRefs(names_1.default.scope)}return ${validateCode}`;
      if (this.opts.code.process)
        sourceCode = this.opts.code.process(sourceCode, sch);
      const makeValidate = new Function(`${names_1.default.self}`, `${names_1.default.scope}`, sourceCode);
      const validate = makeValidate(this, this.scope.get());
      this.scope.value(validateName, { ref: validate });
      validate.errors = null;
      validate.schema = sch.schema;
      validate.schemaEnv = sch;
      if (sch.$async)
        validate.$async = true;
      if (this.opts.code.source === true) {
        validate.source = { validateName, validateCode, scopeValues: gen._values };
      }
      if (this.opts.unevaluated) {
        const { props, items } = schemaCxt;
        validate.evaluated = {
          props: props instanceof codegen_1.Name ? undefined : props,
          items: items instanceof codegen_1.Name ? undefined : items,
          dynamicProps: props instanceof codegen_1.Name,
          dynamicItems: items instanceof codegen_1.Name
        };
        if (validate.source)
          validate.source.evaluated = (0, codegen_1.stringify)(validate.evaluated);
      }
      sch.validate = validate;
      return sch;
    } catch (e) {
      delete sch.validate;
      delete sch.validateName;
      if (sourceCode)
        this.logger.error("Error compiling schema, function code:", sourceCode);
      throw e;
    } finally {
      this._compilations.delete(sch);
    }
  }
  exports.compileSchema = compileSchema;
  function resolveRef(root, baseId, ref) {
    var _a;
    ref = (0, resolve_1.resolveUrl)(this.opts.uriResolver, baseId, ref);
    const schOrFunc = root.refs[ref];
    if (schOrFunc)
      return schOrFunc;
    let _sch = resolve.call(this, root, ref);
    if (_sch === undefined) {
      const schema = (_a = root.localRefs) === null || _a === undefined ? undefined : _a[ref];
      const { schemaId } = this.opts;
      if (schema)
        _sch = new SchemaEnv({ schema, schemaId, root, baseId });
    }
    if (_sch === undefined)
      return;
    return root.refs[ref] = inlineOrCompile.call(this, _sch);
  }
  exports.resolveRef = resolveRef;
  function inlineOrCompile(sch) {
    if ((0, resolve_1.inlineRef)(sch.schema, this.opts.inlineRefs))
      return sch.schema;
    return sch.validate ? sch : compileSchema.call(this, sch);
  }
  function getCompilingSchema(schEnv) {
    for (const sch of this._compilations) {
      if (sameSchemaEnv(sch, schEnv))
        return sch;
    }
  }
  exports.getCompilingSchema = getCompilingSchema;
  function sameSchemaEnv(s1, s2) {
    return s1.schema === s2.schema && s1.root === s2.root && s1.baseId === s2.baseId;
  }
  function resolve(root, ref) {
    let sch;
    while (typeof (sch = this.refs[ref]) == "string")
      ref = sch;
    return sch || this.schemas[ref] || resolveSchema.call(this, root, ref);
  }
  function resolveSchema(root, ref) {
    const p = this.opts.uriResolver.parse(ref);
    const refPath = (0, resolve_1._getFullPath)(this.opts.uriResolver, p);
    let baseId = (0, resolve_1.getFullPath)(this.opts.uriResolver, root.baseId, undefined);
    if (Object.keys(root.schema).length > 0 && refPath === baseId) {
      return getJsonPointer.call(this, p, root);
    }
    const id = (0, resolve_1.normalizeId)(refPath);
    const schOrRef = this.refs[id] || this.schemas[id];
    if (typeof schOrRef == "string") {
      const sch = resolveSchema.call(this, root, schOrRef);
      if (typeof (sch === null || sch === undefined ? undefined : sch.schema) !== "object")
        return;
      return getJsonPointer.call(this, p, sch);
    }
    if (typeof (schOrRef === null || schOrRef === undefined ? undefined : schOrRef.schema) !== "object")
      return;
    if (!schOrRef.validate)
      compileSchema.call(this, schOrRef);
    if (id === (0, resolve_1.normalizeId)(ref)) {
      const { schema } = schOrRef;
      const { schemaId } = this.opts;
      const schId = schema[schemaId];
      if (schId)
        baseId = (0, resolve_1.resolveUrl)(this.opts.uriResolver, baseId, schId);
      return new SchemaEnv({ schema, schemaId, root, baseId });
    }
    return getJsonPointer.call(this, p, schOrRef);
  }
  exports.resolveSchema = resolveSchema;
  var PREVENT_SCOPE_CHANGE = new Set([
    "properties",
    "patternProperties",
    "enum",
    "dependencies",
    "definitions"
  ]);
  function getJsonPointer(parsedRef, { baseId, schema, root }) {
    var _a;
    if (((_a = parsedRef.fragment) === null || _a === undefined ? undefined : _a[0]) !== "/")
      return;
    for (const part of parsedRef.fragment.slice(1).split("/")) {
      if (typeof schema === "boolean")
        return;
      const partSchema = schema[(0, util_1.unescapeFragment)(part)];
      if (partSchema === undefined)
        return;
      schema = partSchema;
      const schId = typeof schema === "object" && schema[this.opts.schemaId];
      if (!PREVENT_SCOPE_CHANGE.has(part) && schId) {
        baseId = (0, resolve_1.resolveUrl)(this.opts.uriResolver, baseId, schId);
      }
    }
    let env;
    if (typeof schema != "boolean" && schema.$ref && !(0, util_1.schemaHasRulesButRef)(schema, this.RULES)) {
      const $ref = (0, resolve_1.resolveUrl)(this.opts.uriResolver, baseId, schema.$ref);
      env = resolveSchema.call(this, root, $ref);
    }
    const { schemaId } = this.opts;
    env = env || new SchemaEnv({ schema, schemaId, root, baseId });
    if (env.schema !== env.root.schema)
      return env;
    return;
  }
});

// ../../../node_modules/ajv/dist/refs/data.json
var require_data = __commonJS(function(exports, module) {
  module.exports = {
    $id: "https://raw.githubusercontent.com/ajv-validator/ajv/master/lib/refs/data.json#",
    description: "Meta-schema for $data reference (JSON AnySchema extension proposal)",
    type: "object",
    required: ["$data"],
    properties: {
      $data: {
        type: "string",
        anyOf: [{ format: "relative-json-pointer" }, { format: "json-pointer" }]
      }
    },
    additionalProperties: false
  };
});

// ../../../node_modules/fast-uri/lib/utils.js
var require_utils = __commonJS(function(exports, module) {
  var isUUID = RegExp.prototype.test.bind(/^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/iu);
  var isIPv4 = RegExp.prototype.test.bind(/^(?:(?:25[0-5]|2[0-4]\d|1\d{2}|[1-9]\d|\d)\.){3}(?:25[0-5]|2[0-4]\d|1\d{2}|[1-9]\d|\d)$/u);
  var isPort = RegExp.prototype.test.bind(/^\d*$/u);
  var isHexPair = RegExp.prototype.test.bind(/^[\da-f]{2}$/iu);
  var isUnreserved = RegExp.prototype.test.bind(/^[\da-z\-._~]$/iu);
  var isPathCharacter = RegExp.prototype.test.bind(/^[A-Za-z0-9\-._~!$&'()*+,;=:@/]$/u);
  var isQueryFragmentCharacter = RegExp.prototype.test.bind(/^[A-Za-z0-9\-._~!$&'()*+,;=:@/?]$/u);
  var isUserinfoCharacter = RegExp.prototype.test.bind(/^[A-Za-z0-9\-._~!$&'()*+,;=:]$/u);
  var BYTE_HEX = new Array(256);
  {
    const HEX_DIGITS = "0123456789ABCDEF";
    for (let i = 0;i < 256; i++) {
      BYTE_HEX[i] = "%" + HEX_DIGITS[i >> 4] + HEX_DIGITS[i & 15];
    }
  }
  function percentEncodeNonAscii(cp) {
    if (cp < 2048) {
      return BYTE_HEX[192 | cp >> 6] + BYTE_HEX[128 | cp & 63];
    }
    if (cp < 65536) {
      return BYTE_HEX[224 | cp >> 12] + BYTE_HEX[128 | cp >> 6 & 63] + BYTE_HEX[128 | cp & 63];
    }
    return BYTE_HEX[240 | cp >> 18] + BYTE_HEX[128 | cp >> 12 & 63] + BYTE_HEX[128 | cp >> 6 & 63] + BYTE_HEX[128 | cp & 63];
  }
  function stringArrayToHexStripped(input) {
    let acc = "";
    let code = 0;
    let i = 0;
    for (i = 0;i < input.length; i++) {
      code = input[i].charCodeAt(0);
      if (code === 48) {
        continue;
      }
      if (!(code >= 48 && code <= 57 || code >= 65 && code <= 70 || code >= 97 && code <= 102)) {
        return "";
      }
      acc += input[i];
      break;
    }
    for (i += 1;i < input.length; i++) {
      code = input[i].charCodeAt(0);
      if (!(code >= 48 && code <= 57 || code >= 65 && code <= 70 || code >= 97 && code <= 102)) {
        return "";
      }
      acc += input[i];
    }
    return acc;
  }
  var isHextet = RegExp.prototype.test.bind(/^[\dA-Fa-f]{1,4}$/);
  var isIPvFuture = RegExp.prototype.test.bind(/^[vV][\dA-Fa-f]+\.[A-Za-z\d\-._~!$&'()*+,;=:]+$/);
  var isZoneCharacter = RegExp.prototype.test.bind(/^[A-Za-z\d\-._~]$/);
  var nonSimpleDomain = RegExp.prototype.test.bind(/[^!"$&'()*+,\-.;=_`a-z{}~]/u);
  function isZoneIdentifier(zone) {
    if (zone.length === 0)
      return false;
    for (let i = 0;i < zone.length; i++) {
      if (isZoneCharacter(zone[i]))
        continue;
      if (zone[i] === "%" && i + 2 < zone.length && isHexPair(zone.slice(i + 1, i + 3))) {
        i += 2;
        continue;
      }
      return false;
    }
    return true;
  }
  function compressIPv6ZeroRun(hextets) {
    let bestStart = -1;
    let bestLength = 0;
    let runStart = -1;
    let runLength = 0;
    for (let i = 0;i < hextets.length; i++) {
      if (hextets[i] === "0") {
        if (runStart === -1)
          runStart = i;
        runLength++;
        if (runLength > bestLength) {
          bestLength = runLength;
          bestStart = runStart;
        }
      } else {
        runStart = -1;
        runLength = 0;
      }
    }
    if (bestLength < 2)
      return hextets.join(":");
    const head = hextets.slice(0, bestStart).join(":");
    const tail = hextets.slice(bestStart + bestLength).join(":");
    return head + "::" + tail;
  }
  function normalizeIPv6Address(input) {
    const compression = input.indexOf("::");
    if (compression !== -1 && input.indexOf("::", compression + 1) !== -1)
      return;
    const left = compression === -1 ? input.split(":") : input.slice(0, compression).split(":");
    const right = compression === -1 ? [] : input.slice(compression + 2).split(":");
    if (compression !== -1) {
      if (left.length === 1 && left[0] === "")
        left.length = 0;
      if (right.length === 1 && right[0] === "")
        right.length = 0;
    }
    const parts = left.concat(right);
    let hextetCount = 0;
    for (let i = 0;i < parts.length; i++) {
      const part = parts[i];
      if (part === "")
        return;
      if (part.indexOf(".") !== -1) {
        if (i !== parts.length - 1 || compression !== -1 && right.length === 0 || !isIPv4(part))
          return;
        hextetCount += 2;
        continue;
      }
      if (!isHextet(part))
        return;
      parts[i] = parseInt(part, 16).toString(16);
      hextetCount++;
    }
    if (compression === -1) {
      if (hextetCount !== 8)
        return;
      return compressIPv6ZeroRun(parts);
    }
    if (hextetCount >= 8)
      return;
    const expanded = parts.slice(0, left.length);
    for (let i = hextetCount;i < 8; i++)
      expanded.push("0");
    for (let i = left.length;i < parts.length; i++)
      expanded.push(parts[i]);
    return compressIPv6ZeroRun(expanded);
  }
  function normalizeIPv6(host) {
    const bracketed = host[0] === "[" && host[host.length - 1] === "]";
    const hasBracket = host[0] === "[" || host[host.length - 1] === "]";
    if (hasBracket && !bracketed)
      return { host, isIPV6: false, error: true };
    let input = bracketed ? host.slice(1, -1) : host;
    if (bracketed && isIPvFuture(input)) {
      input = input.toLowerCase();
      return { host: `[${input}]`, escapedHost: input, isIPV6: false, isIPVFuture: true };
    }
    if (findToken(input, ":") < 2) {
      return { host, isIPV6: false, error: bracketed };
    }
    let zoneIdentifier = "";
    const zoneSeparator = input.indexOf("%");
    if (zoneSeparator !== -1) {
      const separatorLength = input.slice(zoneSeparator, zoneSeparator + 3).toLowerCase() === "%25" ? 3 : 1;
      zoneIdentifier = input.slice(zoneSeparator + separatorLength);
      if (!isZoneIdentifier(zoneIdentifier))
        return { host, isIPV6: false, error: true };
      input = input.slice(0, zoneSeparator);
    }
    const address = normalizeIPv6Address(input);
    if (address === undefined)
      return { host, isIPV6: false, error: true };
    return {
      host: address + (zoneIdentifier ? "%" + zoneIdentifier : ""),
      escapedHost: address + (zoneIdentifier ? "%25" + zoneIdentifier : ""),
      isIPV6: true
    };
  }
  function findToken(str, token) {
    let ind = 0;
    for (let i = 0;i < str.length; i++) {
      if (str[i] === token)
        ind++;
    }
    return ind;
  }
  function removeDotSegments(path) {
    let input = path;
    const output = [];
    let nextSlash = -1;
    let len = 0;
    while (len = input.length) {
      if (len === 1) {
        if (input === ".") {
          break;
        } else if (input === "/") {
          output.push("/");
          break;
        } else {
          output.push(input);
          break;
        }
      } else if (len === 2) {
        if (input[0] === ".") {
          if (input[1] === ".") {
            break;
          } else if (input[1] === "/") {
            input = input.slice(2);
            continue;
          }
        } else if (input[0] === "/") {
          if (input[1] === "." || input[1] === "/") {
            output.push("/");
            break;
          }
        }
      } else if (len === 3) {
        if (input === "/..") {
          if (output.length !== 0) {
            output.pop();
          }
          output.push("/");
          break;
        }
      }
      if (input[0] === ".") {
        if (input[1] === ".") {
          if (input[2] === "/") {
            input = input.slice(3);
            continue;
          }
        } else if (input[1] === "/") {
          input = input.slice(2);
          continue;
        }
      } else if (input[0] === "/") {
        if (input[1] === ".") {
          if (input[2] === "/") {
            input = input.slice(2);
            continue;
          } else if (input[2] === ".") {
            if (input[3] === "/") {
              input = input.slice(3);
              if (output.length !== 0) {
                output.pop();
              }
              continue;
            }
          }
        }
      }
      if ((nextSlash = input.indexOf("/", 1)) === -1) {
        output.push(input);
        break;
      } else {
        output.push(input.slice(0, nextSlash));
        input = input.slice(nextSlash);
      }
    }
    return output.join("");
  }
  function removeDotSegmentsRelative(path) {
    if (path === "" || path[0] === "/") {
      return removeDotSegments(path);
    }
    const segments = path.split("/");
    const last = segments.length - 1;
    const output = [];
    let trailingDirectory = false;
    for (let i = 0;i <= last; i++) {
      const segment = segments[i];
      if (segment === "." || segment === "..") {
        if (segment === "..") {
          if (output.length !== 0 && output[output.length - 1] !== "..") {
            output.pop();
          } else {
            output.push("..");
          }
        }
        trailingDirectory = i === last;
      } else {
        output.push(segment);
      }
    }
    if (trailingDirectory && output[output.length - 1] !== "..") {
      output.push("");
    }
    if (output.length === 0 || output[0] === "" || output[0].includes(":")) {
      output.unshift(".");
    }
    return output.join("/");
  }
  var HOST_DELIMS = { "@": "%40", "/": "%2F", "?": "%3F", "#": "%23", ":": "%3A" };
  var HOST_DELIM_RE = /[@/?#:]/g;
  var HOST_DELIM_NO_COLON_RE = /[@/?#]/g;
  function reescapeHostDelimiters(host, isIP) {
    const re = isIP ? HOST_DELIM_NO_COLON_RE : HOST_DELIM_RE;
    re.lastIndex = 0;
    return host.replace(re, (ch) => HOST_DELIMS[ch]);
  }
  function normalizePercentEncoding(input, decodeUnreserved = false) {
    if (input.indexOf("%") === -1) {
      return input;
    }
    let output = "";
    for (let i = 0;i < input.length; i++) {
      if (input[i] === "%" && i + 2 < input.length) {
        const hex = input.slice(i + 1, i + 3);
        if (isHexPair(hex)) {
          const normalizedHex = hex.toUpperCase();
          const decoded = String.fromCharCode(parseInt(normalizedHex, 16));
          if (decodeUnreserved && isUnreserved(decoded)) {
            output += decoded;
          } else {
            output += "%" + normalizedHex;
          }
          i += 2;
          continue;
        }
      }
      output += input[i];
    }
    return output;
  }
  function normalizePathEncoding(input) {
    let output = "";
    for (let i = 0;i < input.length; i++) {
      const ch = input[i];
      if (ch === "%" && i + 2 < input.length) {
        const hex = input.slice(i + 1, i + 3);
        if (isHexPair(hex)) {
          const normalizedHex = hex.toUpperCase();
          const decoded = String.fromCharCode(parseInt(normalizedHex, 16));
          if (decoded !== "." && isUnreserved(decoded)) {
            output += decoded;
          } else {
            output += "%" + normalizedHex;
          }
          i += 2;
          continue;
        }
      }
      if (isPathCharacter(ch)) {
        output += ch;
      } else {
        const code = input.charCodeAt(i);
        if (code < 128) {
          output += isEscapeSafe(code) ? ch : BYTE_HEX[code];
        } else if (code < 55296 || code > 57343) {
          output += percentEncodeNonAscii(code);
        } else if (code <= 56319 && i + 1 < input.length) {
          const low = input.charCodeAt(i + 1);
          if (low >= 56320 && low <= 57343) {
            output += percentEncodeNonAscii(65536 + (code - 55296 << 10) + (low - 56320));
            i++;
          } else {
            output += percentEncodeNonAscii(65533);
          }
        } else {
          output += percentEncodeNonAscii(65533);
        }
      }
    }
    return output;
  }
  function serializePathEncoding(input, pathNoScheme = false) {
    let output = "";
    let firstSegment = pathNoScheme && input[0] !== "/";
    for (let i = 0;i < input.length; i++) {
      const ch = input[i];
      if (ch === "%" && i + 2 < input.length) {
        const hex = input.slice(i + 1, i + 3);
        if (isHexPair(hex)) {
          output += "%" + hex.toUpperCase();
          i += 2;
          continue;
        }
      }
      if (ch === "/") {
        firstSegment = false;
      }
      if (isPathCharacter(ch) && (ch !== ":" || !firstSegment)) {
        output += ch;
      } else {
        const code = input.charCodeAt(i);
        if (code < 128) {
          output += BYTE_HEX[code];
        } else if (code < 55296 || code > 57343) {
          output += percentEncodeNonAscii(code);
        } else if (code <= 56319 && i + 1 < input.length) {
          const low = input.charCodeAt(i + 1);
          if (low >= 56320 && low <= 57343) {
            output += percentEncodeNonAscii(65536 + (code - 55296 << 10) + (low - 56320));
            i++;
          } else {
            output += percentEncodeNonAscii(65533);
          }
        } else {
          output += percentEncodeNonAscii(65533);
        }
      }
    }
    return output;
  }
  function encodeComponent(input, isAllowed) {
    let output = "";
    for (let i = 0;i < input.length; i++) {
      const ch = input[i];
      if (ch === "%" && i + 2 < input.length) {
        const hex = input.slice(i + 1, i + 3);
        if (isHexPair(hex)) {
          output += "%" + hex.toUpperCase();
          i += 2;
          continue;
        }
      }
      if (isAllowed(ch)) {
        output += ch;
      } else {
        const code = input.charCodeAt(i);
        if (code < 128) {
          output += BYTE_HEX[code];
        } else if (code < 55296 || code > 57343) {
          output += percentEncodeNonAscii(code);
        } else if (code <= 56319 && i + 1 < input.length) {
          const low = input.charCodeAt(i + 1);
          if (low >= 56320 && low <= 57343) {
            output += percentEncodeNonAscii(65536 + (code - 55296 << 10) + (low - 56320));
            i++;
          } else {
            output += percentEncodeNonAscii(65533);
          }
        } else {
          output += percentEncodeNonAscii(65533);
        }
      }
    }
    return output;
  }
  function encodeUserinfo(input) {
    return encodeComponent(input, isUserinfoCharacter);
  }
  function encodeQuery(input) {
    return encodeComponent(input, isQueryFragmentCharacter);
  }
  function encodeFragment(input) {
    return encodeComponent(input, isQueryFragmentCharacter);
  }
  function isEscapeSafe(cp) {
    return cp >= 48 && cp <= 57 || cp >= 65 && cp <= 90 || cp >= 97 && cp <= 122 || cp === 42 || cp === 43 || cp === 45 || cp === 46 || cp === 47 || cp === 64 || cp === 95;
  }
  function normalizeQueryFragmentEncoding(input) {
    let output = "";
    for (let i = 0;i < input.length; i++) {
      const ch = input[i];
      if (ch === "%" && i + 2 < input.length) {
        const hex = input.slice(i + 1, i + 3);
        if (isHexPair(hex)) {
          const normalizedHex = hex.toUpperCase();
          const decoded = String.fromCharCode(parseInt(normalizedHex, 16));
          if (isUnreserved(decoded)) {
            output += decoded;
          } else {
            output += "%" + normalizedHex;
          }
          i += 2;
          continue;
        }
      }
      if (isQueryFragmentCharacter(ch)) {
        output += ch;
      } else {
        const code = input.charCodeAt(i);
        if (code < 128) {
          output += isEscapeSafe(code) ? ch : BYTE_HEX[code];
        } else if (code < 55296 || code > 57343) {
          output += percentEncodeNonAscii(code);
        } else if (code <= 56319 && i + 1 < input.length) {
          const low = input.charCodeAt(i + 1);
          if (low >= 56320 && low <= 57343) {
            output += percentEncodeNonAscii(65536 + (code - 55296 << 10) + (low - 56320));
            i++;
          } else {
            output += percentEncodeNonAscii(65533);
          }
        } else {
          output += percentEncodeNonAscii(65533);
        }
      }
    }
    return output;
  }
  function escapePreservingEscapes(input) {
    let output = "";
    for (let i = 0;i < input.length; i++) {
      if (input[i] === "%" && i + 2 < input.length) {
        const hex = input.slice(i + 1, i + 3);
        if (isHexPair(hex)) {
          output += "%" + hex.toUpperCase();
          i += 2;
          continue;
        }
      }
      output += escape(input[i]);
    }
    return output;
  }
  function recomposeAuthority(component) {
    const uriTokens = [];
    if (component.userinfo !== undefined) {
      uriTokens.push(encodeUserinfo(component.userinfo));
      uriTokens.push("@");
    }
    if (component.host !== undefined) {
      let host = component.host;
      if (!isIPv4(host)) {
        let ipV6res = normalizeIPv6(host);
        if (ipV6res.isIPV6 !== true && ipV6res.isIPVFuture !== true) {
          host = normalizePercentEncoding(host, true);
          ipV6res = normalizeIPv6(host);
        }
        if (ipV6res.isIPV6 === true || ipV6res.isIPVFuture === true) {
          host = `[${ipV6res.escapedHost}]`;
        } else {
          host = reescapeHostDelimiters(host, false);
        }
      }
      uriTokens.push(host);
    }
    if (typeof component.port === "number" || typeof component.port === "string") {
      const port = String(component.port);
      if (!isPort(port)) {
        throw new TypeError("URI port is malformed.");
      }
      uriTokens.push(":");
      uriTokens.push(port);
    }
    return uriTokens.length ? uriTokens.join("") : undefined;
  }
  module.exports = {
    nonSimpleDomain,
    recomposeAuthority,
    reescapeHostDelimiters,
    normalizePercentEncoding,
    normalizePathEncoding,
    serializePathEncoding,
    normalizeQueryFragmentEncoding,
    encodeUserinfo,
    encodeQuery,
    encodeFragment,
    escapePreservingEscapes,
    removeDotSegments,
    removeDotSegmentsRelative,
    isIPv4,
    isUUID,
    normalizeIPv6,
    stringArrayToHexStripped
  };
});

// ../../../node_modules/fast-uri/lib/schemes.js
var require_schemes = __commonJS(function(exports, module) {
  var { isUUID } = require_utils();
  var URN_REG = /^([\da-z][\d\-a-z]{0,31}):((?:[\w!$'()*+,\-./:;=@]|%[\da-f]{2})+)$/iu;
  var supportedSchemeNames = [
    "http",
    "https",
    "ws",
    "wss",
    "urn",
    "urn:uuid"
  ];
  function isValidSchemeName(name) {
    return supportedSchemeNames.indexOf(name) !== -1;
  }
  function wsIsSecure(wsComponent) {
    if (wsComponent.secure === true) {
      return true;
    } else if (wsComponent.secure === false) {
      return false;
    } else if (wsComponent.scheme) {
      return wsComponent.scheme.length === 3 && (wsComponent.scheme[0] === "w" || wsComponent.scheme[0] === "W") && (wsComponent.scheme[1] === "s" || wsComponent.scheme[1] === "S") && (wsComponent.scheme[2] === "s" || wsComponent.scheme[2] === "S");
    } else {
      return false;
    }
  }
  function httpParse(component) {
    if (!component.host) {
      component.error = component.error || "HTTP URIs must have a host.";
    }
    return component;
  }
  function httpSerialize(component) {
    const secure = String(component.scheme).toLowerCase() === "https";
    if (component.port === (secure ? 443 : 80) || component.port === "") {
      component.port = undefined;
    }
    if (!component.path) {
      component.path = "/";
    }
    return component;
  }
  function wsParse(wsComponent) {
    wsComponent.secure = wsIsSecure(wsComponent);
    wsComponent.resourceName = (wsComponent.path || "/") + (wsComponent.query ? "?" + wsComponent.query : "");
    wsComponent.path = undefined;
    wsComponent.query = undefined;
    return wsComponent;
  }
  function wsSerialize(wsComponent) {
    if (wsComponent.port === (wsIsSecure(wsComponent) ? 443 : 80) || wsComponent.port === "") {
      wsComponent.port = undefined;
    }
    if (typeof wsComponent.secure === "boolean") {
      wsComponent.scheme = wsComponent.secure ? "wss" : "ws";
      wsComponent.secure = undefined;
    }
    if (wsComponent.resourceName) {
      const queryIndex = wsComponent.resourceName.indexOf("?");
      const path = queryIndex === -1 ? wsComponent.resourceName : wsComponent.resourceName.slice(0, queryIndex);
      wsComponent.path = path && path !== "/" ? path : undefined;
      wsComponent.query = queryIndex === -1 ? undefined : wsComponent.resourceName.slice(queryIndex + 1);
      wsComponent.resourceName = undefined;
    }
    wsComponent.fragment = undefined;
    return wsComponent;
  }
  function urnParse(urnComponent, options) {
    if (!urnComponent.path) {
      urnComponent.error = "URN can not be parsed";
      return urnComponent;
    }
    const matches = urnComponent.path.match(URN_REG);
    if (matches && matches[0] === urnComponent.path) {
      const scheme = options.scheme || urnComponent.scheme || "urn";
      urnComponent.nid = matches[1].toLowerCase();
      urnComponent.nss = matches[2];
      const urnScheme = `${scheme}:${options.nid || urnComponent.nid}`;
      const schemeHandler = getSchemeHandler(urnScheme);
      urnComponent.path = undefined;
      if (schemeHandler) {
        urnComponent = schemeHandler.parse(urnComponent, options);
      }
    } else {
      urnComponent.error = urnComponent.error || "URN can not be parsed.";
    }
    return urnComponent;
  }
  function urnSerialize(urnComponent, options) {
    if (urnComponent.nid === undefined) {
      throw new Error("URN without nid cannot be serialized");
    }
    const scheme = options.scheme || urnComponent.scheme || "urn";
    const nid = urnComponent.nid.toLowerCase();
    const urnScheme = `${scheme}:${options.nid || nid}`;
    const schemeHandler = getSchemeHandler(urnScheme);
    if (schemeHandler) {
      urnComponent = schemeHandler.serialize(urnComponent, options);
    }
    const uriComponent = urnComponent;
    const nss = urnComponent.nss;
    uriComponent.path = `${nid || options.nid}:${nss}`;
    options.skipEscape = true;
    return uriComponent;
  }
  function urnuuidParse(urnComponent, options) {
    const uuidComponent = urnComponent;
    uuidComponent.uuid = uuidComponent.nss;
    uuidComponent.nss = undefined;
    if (!options.tolerant && (!uuidComponent.uuid || !isUUID(uuidComponent.uuid))) {
      uuidComponent.error = uuidComponent.error || "UUID is not valid.";
    }
    return uuidComponent;
  }
  function urnuuidSerialize(uuidComponent) {
    const urnComponent = uuidComponent;
    urnComponent.nss = (uuidComponent.uuid || "").toLowerCase();
    return urnComponent;
  }
  var http = {
    scheme: "http",
    domainHost: true,
    parse: httpParse,
    serialize: httpSerialize
  };
  var https = {
    scheme: "https",
    domainHost: http.domainHost,
    parse: httpParse,
    serialize: httpSerialize
  };
  var ws = {
    scheme: "ws",
    domainHost: true,
    parse: wsParse,
    serialize: wsSerialize
  };
  var wss = {
    scheme: "wss",
    domainHost: ws.domainHost,
    parse: ws.parse,
    serialize: ws.serialize
  };
  var urn = {
    scheme: "urn",
    parse: urnParse,
    serialize: urnSerialize,
    skipNormalize: true
  };
  var urnuuid = {
    scheme: "urn:uuid",
    parse: urnuuidParse,
    serialize: urnuuidSerialize,
    skipNormalize: true
  };
  var SCHEMES = {
    http,
    https,
    ws,
    wss,
    urn,
    "urn:uuid": urnuuid
  };
  Object.setPrototypeOf(SCHEMES, null);
  function getSchemeHandler(scheme) {
    return scheme && (SCHEMES[scheme] || SCHEMES[scheme.toLowerCase()]) || undefined;
  }
  module.exports = {
    wsIsSecure,
    SCHEMES,
    isValidSchemeName,
    getSchemeHandler
  };
});

// ../../../node_modules/fast-uri/index.js
var require_fast_uri = __commonJS(function(exports, module) {
  var { normalizeIPv6, removeDotSegments, removeDotSegmentsRelative, recomposeAuthority, normalizePercentEncoding, normalizePathEncoding, serializePathEncoding, normalizeQueryFragmentEncoding, encodeQuery, encodeFragment, reescapeHostDelimiters, isIPv4, nonSimpleDomain } = require_utils();
  var { SCHEMES, getSchemeHandler } = require_schemes();
  var VALID_SCHEME = /^[A-Za-z][A-Za-z0-9+.-]*$/u;
  var MALFORMED_SCHEME_ERROR = "URI scheme is malformed.";
  var MALFORMED_HOST_ERROR = "URI host is malformed.";
  var FORBIDDEN_DOMAIN_HOST_CHARACTER = /[\0-\x20"#/:<>?@[\\\]^`{|}\x7F]/u;
  function validateScheme(scheme) {
    const stringScheme = String(scheme);
    if (!VALID_SCHEME.test(stringScheme)) {
      throw new TypeError(MALFORMED_SCHEME_ERROR);
    }
    return stringScheme;
  }
  function normalize(uri, options) {
    if (typeof uri === "string") {
      uri = normalizeString(uri, options);
    } else if (typeof uri === "object") {
      uri = parse(serialize(uri, options), options);
    }
    return uri;
  }
  function resolve(baseURI, relativeURI, options) {
    const schemelessOptions = options ? Object.assign({ scheme: "null" }, options) : { scheme: "null" };
    const {
      parsed: baseParsed,
      malformedAuthorityOrPort: baseMalformed,
      malformedPercentEncoding: baseMalformedPercentEncoding,
      malformedSchemeSpecific: baseMalformedSchemeSpecific,
      malformedHost: baseMalformedHost,
      malformedScheme: baseMalformedScheme
    } = parseWithStatus(baseURI, schemelessOptions);
    const {
      parsed: relativeParsed,
      malformedAuthorityOrPort: relativeMalformed,
      malformedPercentEncoding: relativeMalformedPercentEncoding,
      malformedSchemeSpecific: relativeMalformedSchemeSpecific,
      malformedHost: relativeMalformedHost,
      malformedScheme: relativeMalformedScheme
    } = parseWithStatus(relativeURI, schemelessOptions);
    if (baseMalformed || relativeMalformed || baseMalformedPercentEncoding || relativeMalformedPercentEncoding || baseMalformedSchemeSpecific || relativeMalformedSchemeSpecific || baseMalformedHost || relativeMalformedHost || baseMalformedScheme || relativeMalformedScheme) {
      throw new Error(baseParsed.error || relativeParsed.error || "URI is malformed.");
    }
    const resolved = resolveComponent(baseParsed, relativeParsed, schemelessOptions, true);
    const resolvedSchemeHandler = getSchemeHandler(options && options.scheme || resolved.scheme);
    const resolvedHost = resolved.host;
    const resolvedHostIsIP = resolvedHost !== undefined && resolvedHost !== "" && (isIPv4(resolvedHost) || normalizeIPv6(resolvedHost).isIPV6);
    if (hasForbiddenDomainHost(resolved, options || {}, resolvedSchemeHandler, resolvedHostIsIP)) {
      throw new Error(MALFORMED_HOST_ERROR);
    }
    canonicalizeHost(resolved, options || {}, resolvedSchemeHandler, resolvedHostIsIP);
    const encodedASCIIHost = resolvedHost && resolvedHost.indexOf("%") !== -1 && !/\P{ASCII}/u.test(resolvedHost);
    if (resolved.error && !encodedASCIIHost) {
      throw new Error(resolved.error);
    }
    schemelessOptions.skipEscape = true;
    return serialize(resolved, schemelessOptions);
  }
  function resolveComponent(base, relative, options, skipNormalization) {
    const target = {};
    if (!skipNormalization) {
      base = parse(serialize(base, options), options);
      relative = parse(serialize(relative, options), options);
    }
    options = options || {};
    if (!options.tolerant && relative.scheme) {
      target.scheme = relative.scheme;
      target.userinfo = relative.userinfo;
      target.host = relative.host;
      target.port = relative.port;
      target.path = removeDotSegments(relative.path || "");
      target.query = relative.query;
    } else {
      if (relative.userinfo !== undefined || relative.host !== undefined || relative.port !== undefined) {
        target.userinfo = relative.userinfo;
        target.host = relative.host;
        target.port = relative.port;
        target.path = removeDotSegments(relative.path || "");
        target.query = relative.query;
      } else {
        if (!relative.path) {
          target.path = base.path;
          if (relative.query !== undefined) {
            target.query = relative.query;
          } else {
            target.query = base.query;
          }
        } else {
          if (relative.path[0] === "/") {
            target.path = removeDotSegments(relative.path);
          } else {
            const baseHasAuthority = base.userinfo !== undefined || base.host !== undefined || base.port !== undefined;
            if (baseHasAuthority && !base.path) {
              target.path = "/" + relative.path;
            } else if (!base.path) {
              target.path = relative.path;
            } else {
              target.path = base.path.slice(0, base.path.lastIndexOf("/") + 1) + relative.path;
            }
            target.path = base.scheme === undefined && !baseHasAuthority && target.path[0] !== "/" ? removeDotSegmentsRelative(target.path) : removeDotSegments(target.path);
          }
          target.query = relative.query;
        }
        target.userinfo = base.userinfo;
        target.host = base.host;
        target.port = base.port;
      }
      target.scheme = base.scheme;
    }
    target.fragment = relative.fragment;
    return target;
  }
  function equal(uriA, uriB, options) {
    const normalizedA = normalizeComparableURI(uriA, options);
    const normalizedB = normalizeComparableURI(uriB, options);
    return normalizedA !== undefined && normalizedB !== undefined && normalizedA === normalizedB;
  }
  function serialize(cmpts, opts) {
    const component = {
      host: cmpts.host,
      scheme: cmpts.scheme,
      userinfo: cmpts.userinfo,
      port: cmpts.port,
      path: cmpts.path,
      query: cmpts.query,
      nid: cmpts.nid,
      nss: cmpts.nss,
      uuid: cmpts.uuid,
      fragment: cmpts.fragment,
      reference: cmpts.reference,
      resourceName: cmpts.resourceName,
      secure: cmpts.secure,
      error: ""
    };
    const options = Object.assign({}, opts);
    const uriTokens = [];
    if (component.scheme) {
      component.scheme = validateScheme(component.scheme);
    }
    const schemeHandler = getSchemeHandler(options.scheme || component.scheme);
    if (schemeHandler && schemeHandler.serialize)
      schemeHandler.serialize(component, options);
    const hasAuthority = component.userinfo !== undefined || component.host !== undefined || component.port !== undefined;
    const schemelessReference = (component.scheme === undefined || options.reference === "suffix") && !hasAuthority;
    const pathNoScheme = !options.skipEscape && schemelessReference;
    if (component.path !== undefined) {
      if (!options.skipEscape) {
        component.path = serializePathEncoding(component.path, pathNoScheme);
      } else {
        component.path = normalizePercentEncoding(component.path);
      }
    }
    if (options.reference !== "suffix" && component.scheme) {
      component.scheme = validateScheme(component.scheme);
      uriTokens.push(component.scheme, ":");
    }
    const authority = recomposeAuthority(component);
    if (authority !== undefined) {
      if (options.reference !== "suffix") {
        uriTokens.push("//");
      }
      uriTokens.push(authority);
      if (component.path && component.path[0] !== "/") {
        uriTokens.push("/");
      }
    }
    if (component.path !== undefined) {
      let s = component.path;
      if (!options.absolutePath && (!schemeHandler || !schemeHandler.absolutePath)) {
        s = schemelessReference && s[0] !== "/" ? removeDotSegmentsRelative(s) : removeDotSegments(s);
      }
      if (schemelessReference) {
        s = serializePathEncoding(s, true);
      }
      if (authority === undefined && s[0] === "/" && s[1] === "/") {
        s = "/%2F" + s.slice(2);
      }
      uriTokens.push(s);
    }
    if (component.query !== undefined) {
      uriTokens.push("?", encodeQuery(component.query));
    }
    if (component.fragment !== undefined) {
      uriTokens.push("#", encodeFragment(component.fragment));
    }
    return uriTokens.join("");
  }
  var URI_PARSE = /^(?:([^#/:?]+):)?(?:\/\/((?:([^#/?@]*)@)?(\[[^#/?\]]+\]|[^#/:?]*)(?::(\d*))?))?([^#?]*)(?:\?([^#]*))?(?:#((?:.|[\n\r])*))?/u;
  var AUTHORITY_PREFIX = /^(?:[^#/:?]+:)?\/\/([^/?#]*)/;
  var AUTHORITY_INTRODUCER_REGION = /^(?:[^#/:?]+:)?([/\\\t\n\r]*)/;
  function getParseError(parsed, matches) {
    if (matches[2] !== undefined && parsed.path && parsed.path[0] !== "/") {
      return 'URI path must start with "/" when authority is present.';
    }
    if (typeof parsed.port === "number" && (parsed.port < 0 || parsed.port > 65535)) {
      return "URI port is malformed.";
    }
    return;
  }
  function hasMalformedPercentEncoding(component) {
    if (component === undefined)
      return false;
    let percent = component.indexOf("%");
    while (percent !== -1) {
      if (percent + 2 >= component.length || !/^[\da-f]{2}$/iu.test(component.slice(percent + 1, percent + 3))) {
        return true;
      }
      percent = component.indexOf("%", percent + 3);
    }
    return false;
  }
  function isIPLiteral(host) {
    return host[0] === "[" && host[host.length - 1] === "]";
  }
  function hasMalformedComponentPercentEncoding(matches) {
    const host = matches[4];
    return hasMalformedPercentEncoding(matches[3]) || host !== undefined && !isIPLiteral(host) && hasMalformedPercentEncoding(host) || hasMalformedPercentEncoding(matches[6]) || hasMalformedPercentEncoding(matches[7]) || hasMalformedPercentEncoding(matches[8]);
  }
  function canonicalizeHost(parsed, options, schemeHandler, isIP) {
    if (hasForbiddenDomainHost(parsed, options, schemeHandler, isIP)) {
      parsed.error = parsed.error || MALFORMED_HOST_ERROR;
      return true;
    }
    if (!options.unicodeSupport && (!schemeHandler || !schemeHandler.unicodeSupport) && parsed.host && !isIPLiteral(parsed.host) && (options.domainHost || schemeHandler && schemeHandler.domainHost) && isIP === false && nonSimpleDomain(parsed.host)) {
      let url;
      try {
        url = new URL("http://" + parsed.host);
      } catch (e) {
        parsed.error = parsed.error || "Host's domain name can not be converted to ASCII: " + e;
        return true;
      }
      if (!isHostOnlyURL(url)) {
        parsed.error = parsed.error || MALFORMED_HOST_ERROR;
        return true;
      }
      parsed.host = url.hostname;
    }
    return false;
  }
  function hasForbiddenDomainHost(parsed, options, schemeHandler, isIP) {
    return Boolean(parsed.host && isIP === false && !isIPLiteral(parsed.host) && (options.domainHost || schemeHandler && schemeHandler.domainHost) && FORBIDDEN_DOMAIN_HOST_CHARACTER.test(parsed.host));
  }
  function isHostOnlyURL(url) {
    return url.username === "" && url.password === "" && url.port === "" && url.pathname === "/" && url.search === "" && url.hash === "" && url.hostname !== "";
  }
  function parseWithStatus(uri, opts) {
    const options = Object.assign({}, opts);
    const parsed = {
      scheme: undefined,
      userinfo: undefined,
      host: "",
      port: undefined,
      path: "",
      query: undefined,
      fragment: undefined
    };
    let malformedAuthorityOrPort = false;
    let malformedPercentEncoding = false;
    let malformedSchemeSpecific = false;
    let malformedHost = false;
    let malformedIPLiteral = false;
    let malformedScheme = false;
    let isIP = false;
    if (options.reference === "suffix") {
      if (options.scheme) {
        uri = options.scheme + ":" + uri;
      } else {
        uri = "//" + uri;
      }
    }
    const authorityMatch = uri.match(AUTHORITY_PREFIX);
    if (authorityMatch !== null && authorityMatch[1].indexOf("\\") !== -1) {
      parsed.error = "URI authority must not contain a literal backslash.";
      malformedAuthorityOrPort = true;
    }
    const introducerMatch = uri.match(AUTHORITY_INTRODUCER_REGION);
    if (introducerMatch !== null) {
      const region = introducerMatch[1];
      const normalizedRegion = region.replace(/[\t\n\r]/g, "");
      if (normalizedRegion.length >= 2) {
        if (normalizedRegion.slice(0, 2) !== "//") {
          parsed.error = parsed.error || "URI authority must not contain a literal backslash.";
          malformedAuthorityOrPort = true;
        } else if (region.length !== normalizedRegion.length) {
          parsed.error = parsed.error || "URI authority introducer must not contain whitespace.";
          malformedAuthorityOrPort = true;
        }
      }
    }
    const matches = uri.match(URI_PARSE);
    if (matches) {
      parsed.scheme = matches[1];
      parsed.userinfo = matches[3];
      parsed.host = matches[4];
      parsed.port = parseInt(matches[5], 10);
      parsed.path = matches[6] || "";
      parsed.query = matches[7];
      parsed.fragment = matches[8];
      if (parsed.scheme !== undefined) {
        if (VALID_SCHEME.test(parsed.scheme)) {
          parsed.scheme = parsed.scheme.toLowerCase();
        } else {
          parsed.error = parsed.error || MALFORMED_SCHEME_ERROR;
          malformedScheme = true;
        }
      }
      malformedPercentEncoding = hasMalformedComponentPercentEncoding(matches);
      if (malformedPercentEncoding) {
        parsed.error = parsed.error || "URI contains malformed percent-encoding.";
      }
      if (isNaN(parsed.port)) {
        parsed.port = matches[5];
      }
      const parseError = getParseError(parsed, matches);
      if (parseError !== undefined) {
        parsed.error = parsed.error || parseError;
        malformedAuthorityOrPort = true;
      }
      if (parsed.host) {
        const ipv4result = isIPv4(parsed.host);
        if (ipv4result === false) {
          const bracketedIPLiteral = isIPLiteral(parsed.host);
          const hasIPLiteralBracket = parsed.host.indexOf("[") !== -1 || parsed.host.indexOf("]") !== -1;
          const ipv6result = normalizeIPv6(parsed.host);
          isIP = ipv6result.isIPV6 || ipv6result.isIPVFuture === true;
          malformedIPLiteral = hasIPLiteralBracket && (!bracketedIPLiteral || ipv6result.error === true);
          parsed.host = isIP ? ipv6result.host : ipv6result.host.toLowerCase();
          if (malformedIPLiteral) {
            parsed.error = parsed.error || MALFORMED_HOST_ERROR;
            malformedAuthorityOrPort = true;
          }
        } else {
          isIP = true;
        }
      }
      if (parsed.scheme === undefined && parsed.userinfo === undefined && parsed.host === undefined && parsed.port === undefined && parsed.query === undefined && !parsed.path) {
        parsed.reference = "same-document";
      } else if (parsed.scheme === undefined) {
        parsed.reference = "relative";
      } else if (parsed.fragment === undefined) {
        parsed.reference = "absolute";
      } else {
        parsed.reference = "uri";
      }
      if (options.reference && options.reference !== "suffix" && options.reference !== parsed.reference) {
        parsed.error = parsed.error || "URI is not a " + options.reference + " reference.";
      }
      const schemeHandler = getSchemeHandler(options.scheme || parsed.scheme);
      if (!malformedIPLiteral) {
        malformedHost = canonicalizeHost(parsed, options, schemeHandler, isIP);
      }
      if (uri.indexOf("%") !== -1 && parsed.host !== undefined && !malformedIPLiteral) {
        let host = isIP ? parsed.host : normalizePercentEncoding(parsed.host, true);
        if (!isIP) {
          host = normalizePercentEncoding(host.toLowerCase());
        }
        parsed.host = isIP || options.scheme !== "null" ? reescapeHostDelimiters(host, isIP) : host;
      }
      if (!schemeHandler || schemeHandler && !schemeHandler.skipNormalize) {
        if (parsed.path) {
          parsed.path = normalizePathEncoding(parsed.path);
        }
        if (parsed.query) {
          parsed.query = normalizeQueryFragmentEncoding(parsed.query);
        }
        if (parsed.fragment) {
          parsed.fragment = normalizeQueryFragmentEncoding(parsed.fragment);
        }
      }
      if (schemeHandler && schemeHandler.parse) {
        schemeHandler.parse(parsed, options);
        if (schemeHandler === SCHEMES.urn && parsed.nid === undefined) {
          malformedSchemeSpecific = true;
        }
      }
    } else {
      parsed.error = parsed.error || "URI can not be parsed.";
    }
    return { parsed, malformedAuthorityOrPort, malformedPercentEncoding, malformedSchemeSpecific, malformedHost, malformedScheme };
  }
  function parse(uri, opts) {
    return parseWithStatus(uri, opts).parsed;
  }
  function normalizeString(uri, opts) {
    return normalizeStringWithStatus(uri, opts).normalized;
  }
  function normalizeStringWithStatus(uri, opts) {
    const { parsed, malformedAuthorityOrPort, malformedPercentEncoding, malformedSchemeSpecific, malformedHost, malformedScheme } = parseWithStatus(uri, opts);
    return {
      normalized: malformedAuthorityOrPort || malformedPercentEncoding || malformedSchemeSpecific || malformedHost || malformedScheme ? uri : serialize(parsed, opts),
      malformedAuthorityOrPort,
      malformedPercentEncoding,
      malformedSchemeSpecific,
      malformedHost,
      malformedScheme
    };
  }
  function normalizeComparableURI(uri, opts) {
    if (typeof uri !== "string" && typeof uri !== "object") {
      return;
    }
    let value;
    try {
      value = typeof uri === "string" ? uri : serialize(uri, opts);
    } catch {
      return;
    }
    const { normalized, malformedAuthorityOrPort, malformedPercentEncoding, malformedSchemeSpecific, malformedHost, malformedScheme } = normalizeStringWithStatus(value, opts);
    return malformedAuthorityOrPort || malformedPercentEncoding || malformedSchemeSpecific || malformedHost || malformedScheme ? undefined : normalized;
  }
  var fastUri = {
    SCHEMES,
    normalize,
    resolve,
    resolveComponent,
    equal,
    serialize,
    parse
  };
  module.exports = fastUri;
  module.exports.default = fastUri;
  module.exports.fastUri = fastUri;
});

// ../../../node_modules/ajv/dist/runtime/uri.js
var require_uri = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  var uri = require_fast_uri();
  uri.code = 'require("ajv/dist/runtime/uri").default';
  exports.default = uri;
});

// ../../../node_modules/ajv/dist/core.js
var require_core = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  exports.CodeGen = exports.Name = exports.nil = exports.stringify = exports.str = exports._ = exports.KeywordCxt = undefined;
  var validate_1 = require_validate();
  Object.defineProperty(exports, "KeywordCxt", { enumerable: true, get: function() {
    return validate_1.KeywordCxt;
  } });
  var codegen_1 = require_codegen();
  Object.defineProperty(exports, "_", { enumerable: true, get: function() {
    return codegen_1._;
  } });
  Object.defineProperty(exports, "str", { enumerable: true, get: function() {
    return codegen_1.str;
  } });
  Object.defineProperty(exports, "stringify", { enumerable: true, get: function() {
    return codegen_1.stringify;
  } });
  Object.defineProperty(exports, "nil", { enumerable: true, get: function() {
    return codegen_1.nil;
  } });
  Object.defineProperty(exports, "Name", { enumerable: true, get: function() {
    return codegen_1.Name;
  } });
  Object.defineProperty(exports, "CodeGen", { enumerable: true, get: function() {
    return codegen_1.CodeGen;
  } });
  var validation_error_1 = require_validation_error();
  var ref_error_1 = require_ref_error();
  var rules_1 = require_rules();
  var compile_1 = require_compile();
  var codegen_2 = require_codegen();
  var resolve_1 = require_resolve();
  var dataType_1 = require_dataType();
  var util_1 = require_util();
  var $dataRefSchema = require_data();
  var uri_1 = require_uri();
  var defaultRegExp = (str, flags) => new RegExp(str, flags);
  defaultRegExp.code = "new RegExp";
  var META_IGNORE_OPTIONS = ["removeAdditional", "useDefaults", "coerceTypes"];
  var EXT_SCOPE_NAMES = new Set([
    "validate",
    "serialize",
    "parse",
    "wrapper",
    "root",
    "schema",
    "keyword",
    "pattern",
    "formats",
    "validate$data",
    "func",
    "obj",
    "Error"
  ]);
  var removedOptions = {
    errorDataPath: "",
    format: "`validateFormats: false` can be used instead.",
    nullable: '"nullable" keyword is supported by default.',
    jsonPointers: "Deprecated jsPropertySyntax can be used instead.",
    extendRefs: "Deprecated ignoreKeywordsWithRef can be used instead.",
    missingRefs: "Pass empty schema with $id that should be ignored to ajv.addSchema.",
    processCode: "Use option `code: {process: (code, schemaEnv: object) => string}`",
    sourceCode: "Use option `code: {source: true}`",
    strictDefaults: "It is default now, see option `strict`.",
    strictKeywords: "It is default now, see option `strict`.",
    uniqueItems: '"uniqueItems" keyword is always validated.',
    unknownFormats: "Disable strict mode or pass `true` to `ajv.addFormat` (or `formats` option).",
    cache: "Map is used as cache, schema object as key.",
    serialize: "Map is used as cache, schema object as key.",
    ajvErrors: "It is default now."
  };
  var deprecatedOptions = {
    ignoreKeywordsWithRef: "",
    jsPropertySyntax: "",
    unicode: '"minLength"/"maxLength" account for unicode characters by default.'
  };
  var MAX_EXPRESSION = 200;
  function requiredOptions(o) {
    var _a, _b, _c, _d, _e, _f, _g, _h, _j, _k, _l, _m, _o, _p, _q, _r, _s, _t, _u, _v, _w, _x, _y, _z, _0;
    const s = o.strict;
    const _optz = (_a = o.code) === null || _a === undefined ? undefined : _a.optimize;
    const optimize = _optz === true || _optz === undefined ? 1 : _optz || 0;
    const regExp = (_c = (_b = o.code) === null || _b === undefined ? undefined : _b.regExp) !== null && _c !== undefined ? _c : defaultRegExp;
    const uriResolver = (_d = o.uriResolver) !== null && _d !== undefined ? _d : uri_1.default;
    return {
      strictSchema: (_f = (_e = o.strictSchema) !== null && _e !== undefined ? _e : s) !== null && _f !== undefined ? _f : true,
      strictNumbers: (_h = (_g = o.strictNumbers) !== null && _g !== undefined ? _g : s) !== null && _h !== undefined ? _h : true,
      strictTypes: (_k = (_j = o.strictTypes) !== null && _j !== undefined ? _j : s) !== null && _k !== undefined ? _k : "log",
      strictTuples: (_m = (_l = o.strictTuples) !== null && _l !== undefined ? _l : s) !== null && _m !== undefined ? _m : "log",
      strictRequired: (_p = (_o = o.strictRequired) !== null && _o !== undefined ? _o : s) !== null && _p !== undefined ? _p : false,
      code: o.code ? { ...o.code, optimize, regExp } : { optimize, regExp },
      loopRequired: (_q = o.loopRequired) !== null && _q !== undefined ? _q : MAX_EXPRESSION,
      loopEnum: (_r = o.loopEnum) !== null && _r !== undefined ? _r : MAX_EXPRESSION,
      meta: (_s = o.meta) !== null && _s !== undefined ? _s : true,
      messages: (_t = o.messages) !== null && _t !== undefined ? _t : true,
      inlineRefs: (_u = o.inlineRefs) !== null && _u !== undefined ? _u : true,
      schemaId: (_v = o.schemaId) !== null && _v !== undefined ? _v : "$id",
      addUsedSchema: (_w = o.addUsedSchema) !== null && _w !== undefined ? _w : true,
      validateSchema: (_x = o.validateSchema) !== null && _x !== undefined ? _x : true,
      validateFormats: (_y = o.validateFormats) !== null && _y !== undefined ? _y : true,
      unicodeRegExp: (_z = o.unicodeRegExp) !== null && _z !== undefined ? _z : true,
      int32range: (_0 = o.int32range) !== null && _0 !== undefined ? _0 : true,
      uriResolver
    };
  }

  class Ajv {
    constructor(opts = {}) {
      this.schemas = {};
      this.refs = {};
      this.formats = Object.create(null);
      this._compilations = new Set;
      this._loading = {};
      this._cache = new Map;
      opts = this.opts = { ...opts, ...requiredOptions(opts) };
      const { es5, lines } = this.opts.code;
      this.scope = new codegen_2.ValueScope({ scope: {}, prefixes: EXT_SCOPE_NAMES, es5, lines });
      this.logger = getLogger(opts.logger);
      const formatOpt = opts.validateFormats;
      opts.validateFormats = false;
      this.RULES = (0, rules_1.getRules)();
      checkOptions.call(this, removedOptions, opts, "NOT SUPPORTED");
      checkOptions.call(this, deprecatedOptions, opts, "DEPRECATED", "warn");
      this._metaOpts = getMetaSchemaOptions.call(this);
      if (opts.formats)
        addInitialFormats.call(this);
      this._addVocabularies();
      this._addDefaultMetaSchema();
      if (opts.keywords)
        addInitialKeywords.call(this, opts.keywords);
      if (typeof opts.meta == "object")
        this.addMetaSchema(opts.meta);
      addInitialSchemas.call(this);
      opts.validateFormats = formatOpt;
    }
    _addVocabularies() {
      this.addKeyword("$async");
    }
    _addDefaultMetaSchema() {
      const { $data, meta, schemaId } = this.opts;
      let _dataRefSchema = $dataRefSchema;
      if (schemaId === "id") {
        _dataRefSchema = { ...$dataRefSchema };
        _dataRefSchema.id = _dataRefSchema.$id;
        delete _dataRefSchema.$id;
      }
      if (meta && $data)
        this.addMetaSchema(_dataRefSchema, _dataRefSchema[schemaId], false);
    }
    defaultMeta() {
      const { meta, schemaId } = this.opts;
      return this.opts.defaultMeta = typeof meta == "object" ? meta[schemaId] || meta : undefined;
    }
    validate(schemaKeyRef, data) {
      let v;
      if (typeof schemaKeyRef == "string") {
        v = this.getSchema(schemaKeyRef);
        if (!v)
          throw new Error(`no schema with key or ref "${schemaKeyRef}"`);
      } else {
        v = this.compile(schemaKeyRef);
      }
      const valid = v(data);
      if (!("$async" in v))
        this.errors = v.errors;
      return valid;
    }
    compile(schema, _meta) {
      const sch = this._addSchema(schema, _meta);
      return sch.validate || this._compileSchemaEnv(sch);
    }
    compileAsync(schema, meta) {
      if (typeof this.opts.loadSchema != "function") {
        throw new Error("options.loadSchema should be a function");
      }
      const { loadSchema } = this.opts;
      return runCompileAsync.call(this, schema, meta);
      async function runCompileAsync(_schema, _meta) {
        await loadMetaSchema.call(this, _schema.$schema);
        const sch = this._addSchema(_schema, _meta);
        return sch.validate || _compileAsync.call(this, sch);
      }
      async function loadMetaSchema($ref) {
        if ($ref && !this.getSchema($ref)) {
          await runCompileAsync.call(this, { $ref }, true);
        }
      }
      async function _compileAsync(sch) {
        try {
          return this._compileSchemaEnv(sch);
        } catch (e) {
          if (!(e instanceof ref_error_1.default))
            throw e;
          checkLoaded.call(this, e);
          await loadMissingSchema.call(this, e.missingSchema);
          return _compileAsync.call(this, sch);
        }
      }
      function checkLoaded({ missingSchema: ref, missingRef }) {
        if (this.refs[ref]) {
          throw new Error(`AnySchema ${ref} is loaded but ${missingRef} cannot be resolved`);
        }
      }
      async function loadMissingSchema(ref) {
        const _schema = await _loadSchema.call(this, ref);
        if (!this.refs[ref])
          await loadMetaSchema.call(this, _schema.$schema);
        if (!this.refs[ref])
          this.addSchema(_schema, ref, meta);
      }
      async function _loadSchema(ref) {
        const p = this._loading[ref];
        if (p)
          return p;
        try {
          return await (this._loading[ref] = loadSchema(ref));
        } finally {
          delete this._loading[ref];
        }
      }
    }
    addSchema(schema, key, _meta, _validateSchema = this.opts.validateSchema) {
      if (Array.isArray(schema)) {
        for (const sch of schema)
          this.addSchema(sch, undefined, _meta, _validateSchema);
        return this;
      }
      let id;
      if (typeof schema === "object") {
        const { schemaId } = this.opts;
        id = schema[schemaId];
        if (id !== undefined && typeof id != "string") {
          throw new Error(`schema ${schemaId} must be string`);
        }
      }
      key = (0, resolve_1.normalizeId)(key || id);
      this._checkUnique(key);
      this.schemas[key] = this._addSchema(schema, _meta, key, _validateSchema, true);
      return this;
    }
    addMetaSchema(schema, key, _validateSchema = this.opts.validateSchema) {
      this.addSchema(schema, key, true, _validateSchema);
      return this;
    }
    validateSchema(schema, throwOrLogError) {
      if (typeof schema == "boolean")
        return true;
      let $schema;
      $schema = schema.$schema;
      if ($schema !== undefined && typeof $schema != "string") {
        throw new Error("$schema must be a string");
      }
      $schema = $schema || this.opts.defaultMeta || this.defaultMeta();
      if (!$schema) {
        this.logger.warn("meta-schema not available");
        this.errors = null;
        return true;
      }
      const valid = this.validate($schema, schema);
      if (!valid && throwOrLogError) {
        const message = "schema is invalid: " + this.errorsText();
        if (this.opts.validateSchema === "log")
          this.logger.error(message);
        else
          throw new Error(message);
      }
      return valid;
    }
    getSchema(keyRef) {
      let sch;
      while (typeof (sch = getSchEnv.call(this, keyRef)) == "string")
        keyRef = sch;
      if (sch === undefined) {
        const { schemaId } = this.opts;
        const root = new compile_1.SchemaEnv({ schema: {}, schemaId });
        sch = compile_1.resolveSchema.call(this, root, keyRef);
        if (!sch)
          return;
        this.refs[keyRef] = sch;
      }
      return sch.validate || this._compileSchemaEnv(sch);
    }
    removeSchema(schemaKeyRef) {
      if (schemaKeyRef instanceof RegExp) {
        this._removeAllSchemas(this.schemas, schemaKeyRef);
        this._removeAllSchemas(this.refs, schemaKeyRef);
        return this;
      }
      switch (typeof schemaKeyRef) {
        case "undefined":
          this._removeAllSchemas(this.schemas);
          this._removeAllSchemas(this.refs);
          this._cache.clear();
          return this;
        case "string": {
          const sch = getSchEnv.call(this, schemaKeyRef);
          if (typeof sch == "object")
            this._cache.delete(sch.schema);
          delete this.schemas[schemaKeyRef];
          delete this.refs[schemaKeyRef];
          return this;
        }
        case "object": {
          const cacheKey = schemaKeyRef;
          this._cache.delete(cacheKey);
          let id = schemaKeyRef[this.opts.schemaId];
          if (id) {
            id = (0, resolve_1.normalizeId)(id);
            delete this.schemas[id];
            delete this.refs[id];
          }
          return this;
        }
        default:
          throw new Error("ajv.removeSchema: invalid parameter");
      }
    }
    addVocabulary(definitions) {
      for (const def of definitions)
        this.addKeyword(def);
      return this;
    }
    addKeyword(kwdOrDef, def) {
      let keyword;
      if (typeof kwdOrDef == "string") {
        keyword = kwdOrDef;
        if (typeof def == "object") {
          this.logger.warn("these parameters are deprecated, see docs for addKeyword");
          def.keyword = keyword;
        }
      } else if (typeof kwdOrDef == "object" && def === undefined) {
        def = kwdOrDef;
        keyword = def.keyword;
        if (Array.isArray(keyword) && !keyword.length) {
          throw new Error("addKeywords: keyword must be string or non-empty array");
        }
      } else {
        throw new Error("invalid addKeywords parameters");
      }
      checkKeyword.call(this, keyword, def);
      if (!def) {
        (0, util_1.eachItem)(keyword, (kwd) => addRule.call(this, kwd));
        return this;
      }
      keywordMetaschema.call(this, def);
      const definition = {
        ...def,
        type: (0, dataType_1.getJSONTypes)(def.type),
        schemaType: (0, dataType_1.getJSONTypes)(def.schemaType)
      };
      (0, util_1.eachItem)(keyword, definition.type.length === 0 ? (k) => addRule.call(this, k, definition) : (k) => definition.type.forEach((t) => addRule.call(this, k, definition, t)));
      return this;
    }
    getKeyword(keyword) {
      const rule = this.RULES.all[keyword];
      return typeof rule == "object" ? rule.definition : !!rule;
    }
    removeKeyword(keyword) {
      const { RULES } = this;
      delete RULES.keywords[keyword];
      delete RULES.all[keyword];
      for (const group of RULES.rules) {
        const i = group.rules.findIndex((rule) => rule.keyword === keyword);
        if (i >= 0)
          group.rules.splice(i, 1);
      }
      return this;
    }
    addFormat(name, format) {
      if (typeof format == "string")
        format = new RegExp(format);
      this.formats[name] = format;
      return this;
    }
    errorsText(errors = this.errors, { separator = ", ", dataVar = "data" } = {}) {
      if (!errors || errors.length === 0)
        return "No errors";
      return errors.map((e) => `${dataVar}${e.instancePath} ${e.message}`).reduce((text, msg) => text + separator + msg);
    }
    $dataMetaSchema(metaSchema, keywordsJsonPointers) {
      const rules = this.RULES.all;
      metaSchema = JSON.parse(JSON.stringify(metaSchema));
      for (const jsonPointer of keywordsJsonPointers) {
        const segments = jsonPointer.split("/").slice(1);
        let keywords = metaSchema;
        for (const seg of segments)
          keywords = keywords[seg];
        for (const key in rules) {
          const rule = rules[key];
          if (typeof rule != "object")
            continue;
          const { $data } = rule.definition;
          const schema = keywords[key];
          if ($data && schema)
            keywords[key] = schemaOrData(schema);
        }
      }
      return metaSchema;
    }
    _removeAllSchemas(schemas, regex) {
      for (const keyRef in schemas) {
        const sch = schemas[keyRef];
        if (!regex || regex.test(keyRef)) {
          if (typeof sch == "string") {
            delete schemas[keyRef];
          } else if (sch && !sch.meta) {
            this._cache.delete(sch.schema);
            delete schemas[keyRef];
          }
        }
      }
    }
    _addSchema(schema, meta, baseId, validateSchema = this.opts.validateSchema, addSchema = this.opts.addUsedSchema) {
      let id;
      const { schemaId } = this.opts;
      if (typeof schema == "object") {
        id = schema[schemaId];
      } else {
        if (this.opts.jtd)
          throw new Error("schema must be object");
        else if (typeof schema != "boolean")
          throw new Error("schema must be object or boolean");
      }
      let sch = this._cache.get(schema);
      if (sch !== undefined)
        return sch;
      baseId = (0, resolve_1.normalizeId)(id || baseId);
      const localRefs = resolve_1.getSchemaRefs.call(this, schema, baseId);
      sch = new compile_1.SchemaEnv({ schema, schemaId, meta, baseId, localRefs });
      this._cache.set(sch.schema, sch);
      if (addSchema && !baseId.startsWith("#")) {
        if (baseId)
          this._checkUnique(baseId);
        this.refs[baseId] = sch;
      }
      if (validateSchema)
        this.validateSchema(schema, true);
      return sch;
    }
    _checkUnique(id) {
      if (this.schemas[id] || this.refs[id]) {
        throw new Error(`schema with key or id "${id}" already exists`);
      }
    }
    _compileSchemaEnv(sch) {
      if (sch.meta)
        this._compileMetaSchema(sch);
      else
        compile_1.compileSchema.call(this, sch);
      if (!sch.validate)
        throw new Error("ajv implementation error");
      return sch.validate;
    }
    _compileMetaSchema(sch) {
      const currentOpts = this.opts;
      this.opts = this._metaOpts;
      try {
        compile_1.compileSchema.call(this, sch);
      } finally {
        this.opts = currentOpts;
      }
    }
  }
  Ajv.ValidationError = validation_error_1.default;
  Ajv.MissingRefError = ref_error_1.default;
  exports.default = Ajv;
  function checkOptions(checkOpts, options, msg, log = "error") {
    for (const key in checkOpts) {
      const opt = key;
      if (opt in options)
        this.logger[log](`${msg}: option ${key}. ${checkOpts[opt]}`);
    }
  }
  function getSchEnv(keyRef) {
    keyRef = (0, resolve_1.normalizeId)(keyRef);
    return this.schemas[keyRef] || this.refs[keyRef];
  }
  function addInitialSchemas() {
    const optsSchemas = this.opts.schemas;
    if (!optsSchemas)
      return;
    if (Array.isArray(optsSchemas))
      this.addSchema(optsSchemas);
    else
      for (const key in optsSchemas)
        this.addSchema(optsSchemas[key], key);
  }
  function addInitialFormats() {
    for (const name in this.opts.formats) {
      const format = this.opts.formats[name];
      if (format)
        this.addFormat(name, format);
    }
  }
  function addInitialKeywords(defs) {
    if (Array.isArray(defs)) {
      this.addVocabulary(defs);
      return;
    }
    this.logger.warn("keywords option as map is deprecated, pass array");
    for (const keyword in defs) {
      const def = defs[keyword];
      if (!def.keyword)
        def.keyword = keyword;
      this.addKeyword(def);
    }
  }
  function getMetaSchemaOptions() {
    const metaOpts = { ...this.opts };
    for (const opt of META_IGNORE_OPTIONS)
      delete metaOpts[opt];
    return metaOpts;
  }
  var noLogs = { log() {}, warn() {}, error() {} };
  function getLogger(logger) {
    if (logger === false)
      return noLogs;
    if (logger === undefined)
      return console;
    if (logger.log && logger.warn && logger.error)
      return logger;
    throw new Error("logger must implement log, warn and error methods");
  }
  var KEYWORD_NAME = /^[a-z_$][a-z0-9_$:-]*$/i;
  function checkKeyword(keyword, def) {
    const { RULES } = this;
    (0, util_1.eachItem)(keyword, (kwd) => {
      if (RULES.keywords[kwd])
        throw new Error(`Keyword ${kwd} is already defined`);
      if (!KEYWORD_NAME.test(kwd))
        throw new Error(`Keyword ${kwd} has invalid name`);
    });
    if (!def)
      return;
    if (def.$data && !(("code" in def) || ("validate" in def))) {
      throw new Error('$data keyword must have "code" or "validate" function');
    }
  }
  function addRule(keyword, definition, dataType) {
    var _a;
    const post = definition === null || definition === undefined ? undefined : definition.post;
    if (dataType && post)
      throw new Error('keyword with "post" flag cannot have "type"');
    const { RULES } = this;
    let ruleGroup = post ? RULES.post : RULES.rules.find(({ type: t }) => t === dataType);
    if (!ruleGroup) {
      ruleGroup = { type: dataType, rules: [] };
      RULES.rules.push(ruleGroup);
    }
    RULES.keywords[keyword] = true;
    if (!definition)
      return;
    const rule = {
      keyword,
      definition: {
        ...definition,
        type: (0, dataType_1.getJSONTypes)(definition.type),
        schemaType: (0, dataType_1.getJSONTypes)(definition.schemaType)
      }
    };
    if (definition.before)
      addBeforeRule.call(this, ruleGroup, rule, definition.before);
    else
      ruleGroup.rules.push(rule);
    RULES.all[keyword] = rule;
    (_a = definition.implements) === null || _a === undefined || _a.forEach((kwd) => this.addKeyword(kwd));
  }
  function addBeforeRule(ruleGroup, rule, before) {
    const i = ruleGroup.rules.findIndex((_rule) => _rule.keyword === before);
    if (i >= 0) {
      ruleGroup.rules.splice(i, 0, rule);
    } else {
      ruleGroup.rules.push(rule);
      this.logger.warn(`rule ${before} is not defined`);
    }
  }
  function keywordMetaschema(def) {
    let { metaSchema } = def;
    if (metaSchema === undefined)
      return;
    if (def.$data && this.opts.$data)
      metaSchema = schemaOrData(metaSchema);
    def.validateSchema = this.compile(metaSchema, true);
  }
  var $dataRef = {
    $ref: "https://raw.githubusercontent.com/ajv-validator/ajv/master/lib/refs/data.json#"
  };
  function schemaOrData(schema) {
    return { anyOf: [schema, $dataRef] };
  }
});

// ../../../node_modules/ajv/dist/vocabularies/core/id.js
var require_id = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  var def = {
    keyword: "id",
    code() {
      throw new Error('NOT SUPPORTED: keyword "id", use "$id" for schema ID');
    }
  };
  exports.default = def;
});

// ../../../node_modules/ajv/dist/vocabularies/core/ref.js
var require_ref = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  exports.callRef = exports.getValidate = undefined;
  var ref_error_1 = require_ref_error();
  var code_1 = require_code2();
  var codegen_1 = require_codegen();
  var names_1 = require_names();
  var compile_1 = require_compile();
  var util_1 = require_util();
  var def = {
    keyword: "$ref",
    schemaType: "string",
    code(cxt) {
      const { gen, schema: $ref, it } = cxt;
      const { baseId, schemaEnv: env, validateName, opts, self } = it;
      const { root } = env;
      if (($ref === "#" || $ref === "#/") && baseId === root.baseId)
        return callRootRef();
      const schOrEnv = compile_1.resolveRef.call(self, root, baseId, $ref);
      if (schOrEnv === undefined)
        throw new ref_error_1.default(it.opts.uriResolver, baseId, $ref);
      if (schOrEnv instanceof compile_1.SchemaEnv)
        return callValidate(schOrEnv);
      return inlineRefSchema(schOrEnv);
      function callRootRef() {
        if (env === root)
          return callRef(cxt, validateName, env, env.$async);
        const rootName = gen.scopeValue("root", { ref: root });
        return callRef(cxt, (0, codegen_1._)`${rootName}.validate`, root, root.$async);
      }
      function callValidate(sch) {
        const v = getValidate(cxt, sch);
        callRef(cxt, v, sch, sch.$async);
      }
      function inlineRefSchema(sch) {
        const schName = gen.scopeValue("schema", opts.code.source === true ? { ref: sch, code: (0, codegen_1.stringify)(sch) } : { ref: sch });
        const valid = gen.name("valid");
        const schCxt = cxt.subschema({
          schema: sch,
          dataTypes: [],
          schemaPath: codegen_1.nil,
          topSchemaRef: schName,
          errSchemaPath: $ref
        }, valid);
        cxt.mergeEvaluated(schCxt);
        cxt.ok(valid);
      }
    }
  };
  function getValidate(cxt, sch) {
    const { gen } = cxt;
    return sch.validate ? gen.scopeValue("validate", { ref: sch.validate }) : (0, codegen_1._)`${gen.scopeValue("wrapper", { ref: sch })}.validate`;
  }
  exports.getValidate = getValidate;
  function callRef(cxt, v, sch, $async) {
    const { gen, it } = cxt;
    const { allErrors, schemaEnv: env, opts } = it;
    const passCxt = opts.passContext ? names_1.default.this : codegen_1.nil;
    if ($async)
      callAsyncRef();
    else
      callSyncRef();
    function callAsyncRef() {
      if (!env.$async)
        throw new Error("async schema referenced by sync schema");
      const valid = gen.let("valid");
      gen.try(() => {
        gen.code((0, codegen_1._)`await ${(0, code_1.callValidateCode)(cxt, v, passCxt)}`);
        addEvaluatedFrom(v);
        if (!allErrors)
          gen.assign(valid, true);
      }, (e) => {
        gen.if((0, codegen_1._)`!(${e} instanceof ${it.ValidationError})`, () => gen.throw(e));
        addErrorsFrom(e);
        if (!allErrors)
          gen.assign(valid, false);
      });
      cxt.ok(valid);
    }
    function callSyncRef() {
      cxt.result((0, code_1.callValidateCode)(cxt, v, passCxt), () => addEvaluatedFrom(v), () => addErrorsFrom(v));
    }
    function addErrorsFrom(source) {
      const errs = (0, codegen_1._)`${source}.errors`;
      gen.assign(names_1.default.vErrors, (0, codegen_1._)`${names_1.default.vErrors} === null ? ${errs} : ${names_1.default.vErrors}.concat(${errs})`);
      gen.assign(names_1.default.errors, (0, codegen_1._)`${names_1.default.vErrors}.length`);
    }
    function addEvaluatedFrom(source) {
      var _a;
      if (!it.opts.unevaluated)
        return;
      const schEvaluated = (_a = sch === null || sch === undefined ? undefined : sch.validate) === null || _a === undefined ? undefined : _a.evaluated;
      if (it.props !== true) {
        if (schEvaluated && !schEvaluated.dynamicProps) {
          if (schEvaluated.props !== undefined) {
            it.props = util_1.mergeEvaluated.props(gen, schEvaluated.props, it.props);
          }
        } else {
          const props = gen.var("props", (0, codegen_1._)`${source}.evaluated.props`);
          it.props = util_1.mergeEvaluated.props(gen, props, it.props, codegen_1.Name);
        }
      }
      if (it.items !== true) {
        if (schEvaluated && !schEvaluated.dynamicItems) {
          if (schEvaluated.items !== undefined) {
            it.items = util_1.mergeEvaluated.items(gen, schEvaluated.items, it.items);
          }
        } else {
          const items = gen.var("items", (0, codegen_1._)`${source}.evaluated.items`);
          it.items = util_1.mergeEvaluated.items(gen, items, it.items, codegen_1.Name);
        }
      }
    }
  }
  exports.callRef = callRef;
  exports.default = def;
});

// ../../../node_modules/ajv/dist/vocabularies/core/index.js
var require_core2 = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  var id_1 = require_id();
  var ref_1 = require_ref();
  var core = [
    "$schema",
    "$id",
    "$defs",
    "$vocabulary",
    { keyword: "$comment" },
    "definitions",
    id_1.default,
    ref_1.default
  ];
  exports.default = core;
});

// ../../../node_modules/ajv/dist/vocabularies/validation/limitNumber.js
var require_limitNumber = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  var codegen_1 = require_codegen();
  var ops = codegen_1.operators;
  var KWDs = {
    maximum: { okStr: "<=", ok: ops.LTE, fail: ops.GT },
    minimum: { okStr: ">=", ok: ops.GTE, fail: ops.LT },
    exclusiveMaximum: { okStr: "<", ok: ops.LT, fail: ops.GTE },
    exclusiveMinimum: { okStr: ">", ok: ops.GT, fail: ops.LTE }
  };
  var error = {
    message: ({ keyword, schemaCode }) => (0, codegen_1.str)`must be ${KWDs[keyword].okStr} ${schemaCode}`,
    params: ({ keyword, schemaCode }) => (0, codegen_1._)`{comparison: ${KWDs[keyword].okStr}, limit: ${schemaCode}}`
  };
  var def = {
    keyword: Object.keys(KWDs),
    type: "number",
    schemaType: "number",
    $data: true,
    error,
    code(cxt) {
      const { keyword, data, schemaCode } = cxt;
      cxt.fail$data((0, codegen_1._)`${data} ${KWDs[keyword].fail} ${schemaCode} || isNaN(${data})`);
    }
  };
  exports.default = def;
});

// ../../../node_modules/ajv/dist/vocabularies/validation/multipleOf.js
var require_multipleOf = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  var codegen_1 = require_codegen();
  var error = {
    message: ({ schemaCode }) => (0, codegen_1.str)`must be multiple of ${schemaCode}`,
    params: ({ schemaCode }) => (0, codegen_1._)`{multipleOf: ${schemaCode}}`
  };
  var def = {
    keyword: "multipleOf",
    type: "number",
    schemaType: "number",
    $data: true,
    error,
    code(cxt) {
      const { gen, data, schemaCode, it } = cxt;
      const prec = it.opts.multipleOfPrecision;
      const res = gen.let("res");
      const invalid = prec ? (0, codegen_1._)`Math.abs(Math.round(${res}) - ${res}) > 1e-${prec}` : (0, codegen_1._)`${res} !== parseInt(${res})`;
      cxt.fail$data((0, codegen_1._)`(${schemaCode} === 0 || (${res} = ${data}/${schemaCode}, ${invalid}))`);
    }
  };
  exports.default = def;
});

// ../../../node_modules/ajv/dist/runtime/ucs2length.js
var require_ucs2length = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  function ucs2length(str) {
    const len = str.length;
    let length = 0;
    let pos = 0;
    let value;
    while (pos < len) {
      length++;
      value = str.charCodeAt(pos++);
      if (value >= 55296 && value <= 56319 && pos < len) {
        value = str.charCodeAt(pos);
        if ((value & 64512) === 56320)
          pos++;
      }
    }
    return length;
  }
  exports.default = ucs2length;
  ucs2length.code = 'require("ajv/dist/runtime/ucs2length").default';
});

// ../../../node_modules/ajv/dist/vocabularies/validation/limitLength.js
var require_limitLength = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  var codegen_1 = require_codegen();
  var util_1 = require_util();
  var ucs2length_1 = require_ucs2length();
  var error = {
    message({ keyword, schemaCode }) {
      const comp = keyword === "maxLength" ? "more" : "fewer";
      return (0, codegen_1.str)`must NOT have ${comp} than ${schemaCode} characters`;
    },
    params: ({ schemaCode }) => (0, codegen_1._)`{limit: ${schemaCode}}`
  };
  var def = {
    keyword: ["maxLength", "minLength"],
    type: "string",
    schemaType: "number",
    $data: true,
    error,
    code(cxt) {
      const { keyword, data, schemaCode, it } = cxt;
      const op = keyword === "maxLength" ? codegen_1.operators.GT : codegen_1.operators.LT;
      const len = it.opts.unicode === false ? (0, codegen_1._)`${data}.length` : (0, codegen_1._)`${(0, util_1.useFunc)(cxt.gen, ucs2length_1.default)}(${data})`;
      cxt.fail$data((0, codegen_1._)`${len} ${op} ${schemaCode}`);
    }
  };
  exports.default = def;
});

// ../../../node_modules/ajv/dist/vocabularies/validation/pattern.js
var require_pattern = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  var code_1 = require_code2();
  var util_1 = require_util();
  var codegen_1 = require_codegen();
  var error = {
    message: ({ schemaCode }) => (0, codegen_1.str)`must match pattern "${schemaCode}"`,
    params: ({ schemaCode }) => (0, codegen_1._)`{pattern: ${schemaCode}}`
  };
  var def = {
    keyword: "pattern",
    type: "string",
    schemaType: "string",
    $data: true,
    error,
    code(cxt) {
      const { gen, data, $data, schema, schemaCode, it } = cxt;
      const u = it.opts.unicodeRegExp ? "u" : "";
      if ($data) {
        const { regExp } = it.opts.code;
        const regExpCode = regExp.code === "new RegExp" ? (0, codegen_1._)`new RegExp` : (0, util_1.useFunc)(gen, regExp);
        const valid = gen.let("valid");
        gen.try(() => gen.assign(valid, (0, codegen_1._)`${regExpCode}(${schemaCode}, ${u}).test(${data})`), () => gen.assign(valid, false));
        cxt.fail$data((0, codegen_1._)`!${valid}`);
      } else {
        const regExp = (0, code_1.usePattern)(cxt, schema);
        cxt.fail$data((0, codegen_1._)`!${regExp}.test(${data})`);
      }
    }
  };
  exports.default = def;
});

// ../../../node_modules/ajv/dist/vocabularies/validation/limitProperties.js
var require_limitProperties = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  var codegen_1 = require_codegen();
  var error = {
    message({ keyword, schemaCode }) {
      const comp = keyword === "maxProperties" ? "more" : "fewer";
      return (0, codegen_1.str)`must NOT have ${comp} than ${schemaCode} properties`;
    },
    params: ({ schemaCode }) => (0, codegen_1._)`{limit: ${schemaCode}}`
  };
  var def = {
    keyword: ["maxProperties", "minProperties"],
    type: "object",
    schemaType: "number",
    $data: true,
    error,
    code(cxt) {
      const { keyword, data, schemaCode } = cxt;
      const op = keyword === "maxProperties" ? codegen_1.operators.GT : codegen_1.operators.LT;
      cxt.fail$data((0, codegen_1._)`Object.keys(${data}).length ${op} ${schemaCode}`);
    }
  };
  exports.default = def;
});

// ../../../node_modules/ajv/dist/vocabularies/validation/required.js
var require_required = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  var code_1 = require_code2();
  var codegen_1 = require_codegen();
  var util_1 = require_util();
  var error = {
    message: ({ params: { missingProperty } }) => (0, codegen_1.str)`must have required property '${missingProperty}'`,
    params: ({ params: { missingProperty } }) => (0, codegen_1._)`{missingProperty: ${missingProperty}}`
  };
  var def = {
    keyword: "required",
    type: "object",
    schemaType: "array",
    $data: true,
    error,
    code(cxt) {
      const { gen, schema, schemaCode, data, $data, it } = cxt;
      const { opts } = it;
      if (!$data && schema.length === 0)
        return;
      const useLoop = schema.length >= opts.loopRequired;
      if (it.allErrors)
        allErrorsMode();
      else
        exitOnErrorMode();
      if (opts.strictRequired) {
        const props = cxt.parentSchema.properties;
        const { definedProperties } = cxt.it;
        for (const requiredKey of schema) {
          if ((props === null || props === undefined ? undefined : props[requiredKey]) === undefined && !definedProperties.has(requiredKey)) {
            const schemaPath = it.schemaEnv.baseId + it.errSchemaPath;
            const msg = `required property "${requiredKey}" is not defined at "${schemaPath}" (strictRequired)`;
            (0, util_1.checkStrictMode)(it, msg, it.opts.strictRequired);
          }
        }
      }
      function allErrorsMode() {
        if (useLoop || $data) {
          cxt.block$data(codegen_1.nil, loopAllRequired);
        } else {
          for (const prop of schema) {
            (0, code_1.checkReportMissingProp)(cxt, prop);
          }
        }
      }
      function exitOnErrorMode() {
        const missing = gen.let("missing");
        if (useLoop || $data) {
          const valid = gen.let("valid", true);
          cxt.block$data(valid, () => loopUntilMissing(missing, valid));
          cxt.ok(valid);
        } else {
          gen.if((0, code_1.checkMissingProp)(cxt, schema, missing));
          (0, code_1.reportMissingProp)(cxt, missing);
          gen.else();
        }
      }
      function loopAllRequired() {
        gen.forOf("prop", schemaCode, (prop) => {
          cxt.setParams({ missingProperty: prop });
          gen.if((0, code_1.noPropertyInData)(gen, data, prop, opts.ownProperties), () => cxt.error());
        });
      }
      function loopUntilMissing(missing, valid) {
        cxt.setParams({ missingProperty: missing });
        gen.forOf(missing, schemaCode, () => {
          gen.assign(valid, (0, code_1.propertyInData)(gen, data, missing, opts.ownProperties));
          gen.if((0, codegen_1.not)(valid), () => {
            cxt.error();
            gen.break();
          });
        }, codegen_1.nil);
      }
    }
  };
  exports.default = def;
});

// ../../../node_modules/ajv/dist/vocabularies/validation/limitItems.js
var require_limitItems = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  var codegen_1 = require_codegen();
  var error = {
    message({ keyword, schemaCode }) {
      const comp = keyword === "maxItems" ? "more" : "fewer";
      return (0, codegen_1.str)`must NOT have ${comp} than ${schemaCode} items`;
    },
    params: ({ schemaCode }) => (0, codegen_1._)`{limit: ${schemaCode}}`
  };
  var def = {
    keyword: ["maxItems", "minItems"],
    type: "array",
    schemaType: "number",
    $data: true,
    error,
    code(cxt) {
      const { keyword, data, schemaCode } = cxt;
      const op = keyword === "maxItems" ? codegen_1.operators.GT : codegen_1.operators.LT;
      cxt.fail$data((0, codegen_1._)`${data}.length ${op} ${schemaCode}`);
    }
  };
  exports.default = def;
});

// ../../../node_modules/ajv/dist/runtime/equal.js
var require_equal = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  var equal = require_fast_deep_equal();
  equal.code = 'require("ajv/dist/runtime/equal").default';
  exports.default = equal;
});

// ../../../node_modules/ajv/dist/vocabularies/validation/uniqueItems.js
var require_uniqueItems = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  var dataType_1 = require_dataType();
  var codegen_1 = require_codegen();
  var util_1 = require_util();
  var equal_1 = require_equal();
  var error = {
    message: ({ params: { i, j } }) => (0, codegen_1.str)`must NOT have duplicate items (items ## ${j} and ${i} are identical)`,
    params: ({ params: { i, j } }) => (0, codegen_1._)`{i: ${i}, j: ${j}}`
  };
  var def = {
    keyword: "uniqueItems",
    type: "array",
    schemaType: "boolean",
    $data: true,
    error,
    code(cxt) {
      const { gen, data, $data, schema, parentSchema, schemaCode, it } = cxt;
      if (!$data && !schema)
        return;
      const valid = gen.let("valid");
      const itemTypes = parentSchema.items ? (0, dataType_1.getSchemaTypes)(parentSchema.items) : [];
      cxt.block$data(valid, validateUniqueItems, (0, codegen_1._)`${schemaCode} === false`);
      cxt.ok(valid);
      function validateUniqueItems() {
        const i = gen.let("i", (0, codegen_1._)`${data}.length`);
        const j = gen.let("j");
        cxt.setParams({ i, j });
        gen.assign(valid, true);
        gen.if((0, codegen_1._)`${i} > 1`, () => (canOptimize() ? loopN : loopN2)(i, j));
      }
      function canOptimize() {
        return itemTypes.length > 0 && !itemTypes.some((t) => t === "object" || t === "array");
      }
      function loopN(i, j) {
        const item = gen.name("item");
        const wrongType = (0, dataType_1.checkDataTypes)(itemTypes, item, it.opts.strictNumbers, dataType_1.DataType.Wrong);
        const indices = gen.const("indices", (0, codegen_1._)`{}`);
        gen.for((0, codegen_1._)`;${i}--;`, () => {
          gen.let(item, (0, codegen_1._)`${data}[${i}]`);
          gen.if(wrongType, (0, codegen_1._)`continue`);
          if (itemTypes.length > 1)
            gen.if((0, codegen_1._)`typeof ${item} == "string"`, (0, codegen_1._)`${item} += "_"`);
          gen.if((0, codegen_1._)`typeof ${indices}[${item}] == "number"`, () => {
            gen.assign(j, (0, codegen_1._)`${indices}[${item}]`);
            cxt.error();
            gen.assign(valid, false).break();
          }).code((0, codegen_1._)`${indices}[${item}] = ${i}`);
        });
      }
      function loopN2(i, j) {
        const eql = (0, util_1.useFunc)(gen, equal_1.default);
        const outer = gen.name("outer");
        gen.label(outer).for((0, codegen_1._)`;${i}--;`, () => gen.for((0, codegen_1._)`${j} = ${i}; ${j}--;`, () => gen.if((0, codegen_1._)`${eql}(${data}[${i}], ${data}[${j}])`, () => {
          cxt.error();
          gen.assign(valid, false).break(outer);
        })));
      }
    }
  };
  exports.default = def;
});

// ../../../node_modules/ajv/dist/vocabularies/validation/const.js
var require_const = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  var codegen_1 = require_codegen();
  var util_1 = require_util();
  var equal_1 = require_equal();
  var error = {
    message: "must be equal to constant",
    params: ({ schemaCode }) => (0, codegen_1._)`{allowedValue: ${schemaCode}}`
  };
  var def = {
    keyword: "const",
    $data: true,
    error,
    code(cxt) {
      const { gen, data, $data, schemaCode, schema } = cxt;
      if ($data || schema && typeof schema == "object") {
        cxt.fail$data((0, codegen_1._)`!${(0, util_1.useFunc)(gen, equal_1.default)}(${data}, ${schemaCode})`);
      } else {
        cxt.fail((0, codegen_1._)`${schema} !== ${data}`);
      }
    }
  };
  exports.default = def;
});

// ../../../node_modules/ajv/dist/vocabularies/validation/enum.js
var require_enum = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  var codegen_1 = require_codegen();
  var util_1 = require_util();
  var equal_1 = require_equal();
  var error = {
    message: "must be equal to one of the allowed values",
    params: ({ schemaCode }) => (0, codegen_1._)`{allowedValues: ${schemaCode}}`
  };
  var def = {
    keyword: "enum",
    schemaType: "array",
    $data: true,
    error,
    code(cxt) {
      const { gen, data, $data, schema, schemaCode, it } = cxt;
      if (!$data && schema.length === 0)
        throw new Error("enum must have non-empty array");
      const useLoop = schema.length >= it.opts.loopEnum;
      let eql;
      const getEql = () => eql !== null && eql !== undefined ? eql : eql = (0, util_1.useFunc)(gen, equal_1.default);
      let valid;
      if (useLoop || $data) {
        valid = gen.let("valid");
        cxt.block$data(valid, loopEnum);
      } else {
        if (!Array.isArray(schema))
          throw new Error("ajv implementation error");
        const vSchema = gen.const("vSchema", schemaCode);
        valid = (0, codegen_1.or)(...schema.map((_x, i) => equalCode(vSchema, i)));
      }
      cxt.pass(valid);
      function loopEnum() {
        gen.assign(valid, false);
        gen.forOf("v", schemaCode, (v) => gen.if((0, codegen_1._)`${getEql()}(${data}, ${v})`, () => gen.assign(valid, true).break()));
      }
      function equalCode(vSchema, i) {
        const sch = schema[i];
        return typeof sch === "object" && sch !== null ? (0, codegen_1._)`${getEql()}(${data}, ${vSchema}[${i}])` : (0, codegen_1._)`${data} === ${sch}`;
      }
    }
  };
  exports.default = def;
});

// ../../../node_modules/ajv/dist/vocabularies/validation/index.js
var require_validation = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  var limitNumber_1 = require_limitNumber();
  var multipleOf_1 = require_multipleOf();
  var limitLength_1 = require_limitLength();
  var pattern_1 = require_pattern();
  var limitProperties_1 = require_limitProperties();
  var required_1 = require_required();
  var limitItems_1 = require_limitItems();
  var uniqueItems_1 = require_uniqueItems();
  var const_1 = require_const();
  var enum_1 = require_enum();
  var validation = [
    limitNumber_1.default,
    multipleOf_1.default,
    limitLength_1.default,
    pattern_1.default,
    limitProperties_1.default,
    required_1.default,
    limitItems_1.default,
    uniqueItems_1.default,
    { keyword: "type", schemaType: ["string", "array"] },
    { keyword: "nullable", schemaType: "boolean" },
    const_1.default,
    enum_1.default
  ];
  exports.default = validation;
});

// ../../../node_modules/ajv/dist/vocabularies/applicator/additionalItems.js
var require_additionalItems = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  exports.validateAdditionalItems = undefined;
  var codegen_1 = require_codegen();
  var util_1 = require_util();
  var error = {
    message: ({ params: { len } }) => (0, codegen_1.str)`must NOT have more than ${len} items`,
    params: ({ params: { len } }) => (0, codegen_1._)`{limit: ${len}}`
  };
  var def = {
    keyword: "additionalItems",
    type: "array",
    schemaType: ["boolean", "object"],
    before: "uniqueItems",
    error,
    code(cxt) {
      const { parentSchema, it } = cxt;
      const { items } = parentSchema;
      if (!Array.isArray(items)) {
        (0, util_1.checkStrictMode)(it, '"additionalItems" is ignored when "items" is not an array of schemas');
        return;
      }
      validateAdditionalItems(cxt, items);
    }
  };
  function validateAdditionalItems(cxt, items) {
    const { gen, schema, data, keyword, it } = cxt;
    it.items = true;
    const len = gen.const("len", (0, codegen_1._)`${data}.length`);
    if (schema === false) {
      cxt.setParams({ len: items.length });
      cxt.pass((0, codegen_1._)`${len} <= ${items.length}`);
    } else if (typeof schema == "object" && !(0, util_1.alwaysValidSchema)(it, schema)) {
      const valid = gen.var("valid", (0, codegen_1._)`${len} <= ${items.length}`);
      gen.if((0, codegen_1.not)(valid), () => validateItems(valid));
      cxt.ok(valid);
    }
    function validateItems(valid) {
      gen.forRange("i", items.length, len, (i) => {
        cxt.subschema({ keyword, dataProp: i, dataPropType: util_1.Type.Num }, valid);
        if (!it.allErrors)
          gen.if((0, codegen_1.not)(valid), () => gen.break());
      });
    }
  }
  exports.validateAdditionalItems = validateAdditionalItems;
  exports.default = def;
});

// ../../../node_modules/ajv/dist/vocabularies/applicator/items.js
var require_items = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  exports.validateTuple = undefined;
  var codegen_1 = require_codegen();
  var util_1 = require_util();
  var code_1 = require_code2();
  var def = {
    keyword: "items",
    type: "array",
    schemaType: ["object", "array", "boolean"],
    before: "uniqueItems",
    code(cxt) {
      const { schema, it } = cxt;
      if (Array.isArray(schema))
        return validateTuple(cxt, "additionalItems", schema);
      it.items = true;
      if ((0, util_1.alwaysValidSchema)(it, schema))
        return;
      cxt.ok((0, code_1.validateArray)(cxt));
    }
  };
  function validateTuple(cxt, extraItems, schArr = cxt.schema) {
    const { gen, parentSchema, data, keyword, it } = cxt;
    checkStrictTuple(parentSchema);
    if (it.opts.unevaluated && schArr.length && it.items !== true) {
      it.items = util_1.mergeEvaluated.items(gen, schArr.length, it.items);
    }
    const valid = gen.name("valid");
    const len = gen.const("len", (0, codegen_1._)`${data}.length`);
    schArr.forEach((sch, i) => {
      if ((0, util_1.alwaysValidSchema)(it, sch))
        return;
      gen.if((0, codegen_1._)`${len} > ${i}`, () => cxt.subschema({
        keyword,
        schemaProp: i,
        dataProp: i
      }, valid));
      cxt.ok(valid);
    });
    function checkStrictTuple(sch) {
      const { opts, errSchemaPath } = it;
      const l = schArr.length;
      const fullTuple = l === sch.minItems && (l === sch.maxItems || sch[extraItems] === false);
      if (opts.strictTuples && !fullTuple) {
        const msg = `"${keyword}" is ${l}-tuple, but minItems or maxItems/${extraItems} are not specified or different at path "${errSchemaPath}"`;
        (0, util_1.checkStrictMode)(it, msg, opts.strictTuples);
      }
    }
  }
  exports.validateTuple = validateTuple;
  exports.default = def;
});

// ../../../node_modules/ajv/dist/vocabularies/applicator/prefixItems.js
var require_prefixItems = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  var items_1 = require_items();
  var def = {
    keyword: "prefixItems",
    type: "array",
    schemaType: ["array"],
    before: "uniqueItems",
    code: (cxt) => (0, items_1.validateTuple)(cxt, "items")
  };
  exports.default = def;
});

// ../../../node_modules/ajv/dist/vocabularies/applicator/items2020.js
var require_items2020 = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  var codegen_1 = require_codegen();
  var util_1 = require_util();
  var code_1 = require_code2();
  var additionalItems_1 = require_additionalItems();
  var error = {
    message: ({ params: { len } }) => (0, codegen_1.str)`must NOT have more than ${len} items`,
    params: ({ params: { len } }) => (0, codegen_1._)`{limit: ${len}}`
  };
  var def = {
    keyword: "items",
    type: "array",
    schemaType: ["object", "boolean"],
    before: "uniqueItems",
    error,
    code(cxt) {
      const { schema, parentSchema, it } = cxt;
      const { prefixItems } = parentSchema;
      it.items = true;
      if ((0, util_1.alwaysValidSchema)(it, schema))
        return;
      if (prefixItems)
        (0, additionalItems_1.validateAdditionalItems)(cxt, prefixItems);
      else
        cxt.ok((0, code_1.validateArray)(cxt));
    }
  };
  exports.default = def;
});

// ../../../node_modules/ajv/dist/vocabularies/applicator/contains.js
var require_contains = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  var codegen_1 = require_codegen();
  var util_1 = require_util();
  var error = {
    message: ({ params: { min, max } }) => max === undefined ? (0, codegen_1.str)`must contain at least ${min} valid item(s)` : (0, codegen_1.str)`must contain at least ${min} and no more than ${max} valid item(s)`,
    params: ({ params: { min, max } }) => max === undefined ? (0, codegen_1._)`{minContains: ${min}}` : (0, codegen_1._)`{minContains: ${min}, maxContains: ${max}}`
  };
  var def = {
    keyword: "contains",
    type: "array",
    schemaType: ["object", "boolean"],
    before: "uniqueItems",
    trackErrors: true,
    error,
    code(cxt) {
      const { gen, schema, parentSchema, data, it } = cxt;
      let min;
      let max;
      const { minContains, maxContains } = parentSchema;
      if (it.opts.next) {
        min = minContains === undefined ? 1 : minContains;
        max = maxContains;
      } else {
        min = 1;
      }
      const len = gen.const("len", (0, codegen_1._)`${data}.length`);
      cxt.setParams({ min, max });
      if (max === undefined && min === 0) {
        (0, util_1.checkStrictMode)(it, `"minContains" == 0 without "maxContains": "contains" keyword ignored`);
        return;
      }
      if (max !== undefined && min > max) {
        (0, util_1.checkStrictMode)(it, `"minContains" > "maxContains" is always invalid`);
        cxt.fail();
        return;
      }
      if ((0, util_1.alwaysValidSchema)(it, schema)) {
        let cond = (0, codegen_1._)`${len} >= ${min}`;
        if (max !== undefined)
          cond = (0, codegen_1._)`${cond} && ${len} <= ${max}`;
        cxt.pass(cond);
        return;
      }
      it.items = true;
      const valid = gen.name("valid");
      if (max === undefined && min === 1) {
        validateItems(valid, () => gen.if(valid, () => gen.break()));
      } else if (min === 0) {
        gen.let(valid, true);
        if (max !== undefined)
          gen.if((0, codegen_1._)`${data}.length > 0`, validateItemsWithCount);
      } else {
        gen.let(valid, false);
        validateItemsWithCount();
      }
      cxt.result(valid, () => cxt.reset());
      function validateItemsWithCount() {
        const schValid = gen.name("_valid");
        const count = gen.let("count", 0);
        validateItems(schValid, () => gen.if(schValid, () => checkLimits(count)));
      }
      function validateItems(_valid, block) {
        gen.forRange("i", 0, len, (i) => {
          cxt.subschema({
            keyword: "contains",
            dataProp: i,
            dataPropType: util_1.Type.Num,
            compositeRule: true
          }, _valid);
          block();
        });
      }
      function checkLimits(count) {
        gen.code((0, codegen_1._)`${count}++`);
        if (max === undefined) {
          gen.if((0, codegen_1._)`${count} >= ${min}`, () => gen.assign(valid, true).break());
        } else {
          gen.if((0, codegen_1._)`${count} > ${max}`, () => gen.assign(valid, false).break());
          if (min === 1)
            gen.assign(valid, true);
          else
            gen.if((0, codegen_1._)`${count} >= ${min}`, () => gen.assign(valid, true));
        }
      }
    }
  };
  exports.default = def;
});

// ../../../node_modules/ajv/dist/vocabularies/applicator/dependencies.js
var require_dependencies = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  exports.validateSchemaDeps = exports.validatePropertyDeps = exports.error = undefined;
  var codegen_1 = require_codegen();
  var util_1 = require_util();
  var code_1 = require_code2();
  exports.error = {
    message: ({ params: { property, depsCount, deps } }) => {
      const property_ies = depsCount === 1 ? "property" : "properties";
      return (0, codegen_1.str)`must have ${property_ies} ${deps} when property ${property} is present`;
    },
    params: ({ params: { property, depsCount, deps, missingProperty } }) => (0, codegen_1._)`{property: ${property},
    missingProperty: ${missingProperty},
    depsCount: ${depsCount},
    deps: ${deps}}`
  };
  var def = {
    keyword: "dependencies",
    type: "object",
    schemaType: "object",
    error: exports.error,
    code(cxt) {
      const [propDeps, schDeps] = splitDependencies(cxt);
      validatePropertyDeps(cxt, propDeps);
      validateSchemaDeps(cxt, schDeps);
    }
  };
  function splitDependencies({ schema }) {
    const propertyDeps = {};
    const schemaDeps = {};
    for (const key in schema) {
      if (key === "__proto__")
        continue;
      const deps = Array.isArray(schema[key]) ? propertyDeps : schemaDeps;
      deps[key] = schema[key];
    }
    return [propertyDeps, schemaDeps];
  }
  function validatePropertyDeps(cxt, propertyDeps = cxt.schema) {
    const { gen, data, it } = cxt;
    if (Object.keys(propertyDeps).length === 0)
      return;
    const missing = gen.let("missing");
    for (const prop in propertyDeps) {
      const deps = propertyDeps[prop];
      if (deps.length === 0)
        continue;
      const hasProperty = (0, code_1.propertyInData)(gen, data, prop, it.opts.ownProperties);
      cxt.setParams({
        property: prop,
        depsCount: deps.length,
        deps: deps.join(", ")
      });
      if (it.allErrors) {
        gen.if(hasProperty, () => {
          for (const depProp of deps) {
            (0, code_1.checkReportMissingProp)(cxt, depProp);
          }
        });
      } else {
        gen.if((0, codegen_1._)`${hasProperty} && (${(0, code_1.checkMissingProp)(cxt, deps, missing)})`);
        (0, code_1.reportMissingProp)(cxt, missing);
        gen.else();
      }
    }
  }
  exports.validatePropertyDeps = validatePropertyDeps;
  function validateSchemaDeps(cxt, schemaDeps = cxt.schema) {
    const { gen, data, keyword, it } = cxt;
    const valid = gen.name("valid");
    for (const prop in schemaDeps) {
      if ((0, util_1.alwaysValidSchema)(it, schemaDeps[prop]))
        continue;
      gen.if((0, code_1.propertyInData)(gen, data, prop, it.opts.ownProperties), () => {
        const schCxt = cxt.subschema({ keyword, schemaProp: prop }, valid);
        cxt.mergeValidEvaluated(schCxt, valid);
      }, () => gen.var(valid, true));
      cxt.ok(valid);
    }
  }
  exports.validateSchemaDeps = validateSchemaDeps;
  exports.default = def;
});

// ../../../node_modules/ajv/dist/vocabularies/applicator/propertyNames.js
var require_propertyNames = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  var codegen_1 = require_codegen();
  var util_1 = require_util();
  var error = {
    message: "property name must be valid",
    params: ({ params }) => (0, codegen_1._)`{propertyName: ${params.propertyName}}`
  };
  var def = {
    keyword: "propertyNames",
    type: "object",
    schemaType: ["object", "boolean"],
    error,
    code(cxt) {
      const { gen, schema, data, it } = cxt;
      if ((0, util_1.alwaysValidSchema)(it, schema))
        return;
      const valid = gen.name("valid");
      gen.forIn("key", data, (key) => {
        cxt.setParams({ propertyName: key });
        cxt.subschema({
          keyword: "propertyNames",
          data: key,
          dataTypes: ["string"],
          propertyName: key,
          compositeRule: true
        }, valid);
        gen.if((0, codegen_1.not)(valid), () => {
          cxt.error(true);
          if (!it.allErrors)
            gen.break();
        });
      });
      cxt.ok(valid);
    }
  };
  exports.default = def;
});

// ../../../node_modules/ajv/dist/vocabularies/applicator/additionalProperties.js
var require_additionalProperties = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  var code_1 = require_code2();
  var codegen_1 = require_codegen();
  var names_1 = require_names();
  var util_1 = require_util();
  var error = {
    message: "must NOT have additional properties",
    params: ({ params }) => (0, codegen_1._)`{additionalProperty: ${params.additionalProperty}}`
  };
  var def = {
    keyword: "additionalProperties",
    type: ["object"],
    schemaType: ["boolean", "object"],
    allowUndefined: true,
    trackErrors: true,
    error,
    code(cxt) {
      const { gen, schema, parentSchema, data, errsCount, it } = cxt;
      if (!errsCount)
        throw new Error("ajv implementation error");
      const { allErrors, opts } = it;
      it.props = true;
      if (opts.removeAdditional !== "all" && (0, util_1.alwaysValidSchema)(it, schema))
        return;
      const props = (0, code_1.allSchemaProperties)(parentSchema.properties);
      const patProps = (0, code_1.allSchemaProperties)(parentSchema.patternProperties);
      checkAdditionalProperties();
      cxt.ok((0, codegen_1._)`${errsCount} === ${names_1.default.errors}`);
      function checkAdditionalProperties() {
        gen.forIn("key", data, (key) => {
          if (!props.length && !patProps.length)
            additionalPropertyCode(key);
          else
            gen.if(isAdditional(key), () => additionalPropertyCode(key));
        });
      }
      function isAdditional(key) {
        let definedProp;
        if (props.length > 8) {
          const propsSchema = (0, util_1.schemaRefOrVal)(it, parentSchema.properties, "properties");
          definedProp = (0, code_1.isOwnProperty)(gen, propsSchema, key);
        } else if (props.length) {
          definedProp = (0, codegen_1.or)(...props.map((p) => (0, codegen_1._)`${key} === ${p}`));
        } else {
          definedProp = codegen_1.nil;
        }
        if (patProps.length) {
          definedProp = (0, codegen_1.or)(definedProp, ...patProps.map((p) => (0, codegen_1._)`${(0, code_1.usePattern)(cxt, p)}.test(${key})`));
        }
        return (0, codegen_1.not)(definedProp);
      }
      function deleteAdditional(key) {
        gen.code((0, codegen_1._)`delete ${data}[${key}]`);
      }
      function additionalPropertyCode(key) {
        if (opts.removeAdditional === "all" || opts.removeAdditional && schema === false) {
          deleteAdditional(key);
          return;
        }
        if (schema === false) {
          cxt.setParams({ additionalProperty: key });
          cxt.error();
          if (!allErrors)
            gen.break();
          return;
        }
        if (typeof schema == "object" && !(0, util_1.alwaysValidSchema)(it, schema)) {
          const valid = gen.name("valid");
          if (opts.removeAdditional === "failing") {
            applyAdditionalSchema(key, valid, false);
            gen.if((0, codegen_1.not)(valid), () => {
              cxt.reset();
              deleteAdditional(key);
            });
          } else {
            applyAdditionalSchema(key, valid);
            if (!allErrors)
              gen.if((0, codegen_1.not)(valid), () => gen.break());
          }
        }
      }
      function applyAdditionalSchema(key, valid, errors) {
        const subschema = {
          keyword: "additionalProperties",
          dataProp: key,
          dataPropType: util_1.Type.Str
        };
        if (errors === false) {
          Object.assign(subschema, {
            compositeRule: true,
            createErrors: false,
            allErrors: false
          });
        }
        cxt.subschema(subschema, valid);
      }
    }
  };
  exports.default = def;
});

// ../../../node_modules/ajv/dist/vocabularies/applicator/properties.js
var require_properties = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  var validate_1 = require_validate();
  var code_1 = require_code2();
  var util_1 = require_util();
  var additionalProperties_1 = require_additionalProperties();
  var def = {
    keyword: "properties",
    type: "object",
    schemaType: "object",
    code(cxt) {
      const { gen, schema, parentSchema, data, it } = cxt;
      if (it.opts.removeAdditional === "all" && parentSchema.additionalProperties === undefined) {
        additionalProperties_1.default.code(new validate_1.KeywordCxt(it, additionalProperties_1.default, "additionalProperties"));
      }
      const allProps = (0, code_1.allSchemaProperties)(schema);
      for (const prop of allProps) {
        it.definedProperties.add(prop);
      }
      if (it.opts.unevaluated && allProps.length && it.props !== true) {
        it.props = util_1.mergeEvaluated.props(gen, (0, util_1.toHash)(allProps), it.props);
      }
      const properties = allProps.filter((p) => !(0, util_1.alwaysValidSchema)(it, schema[p]));
      if (properties.length === 0)
        return;
      const valid = gen.name("valid");
      for (const prop of properties) {
        if (hasDefault(prop)) {
          applyPropertySchema(prop);
        } else {
          gen.if((0, code_1.propertyInData)(gen, data, prop, it.opts.ownProperties));
          applyPropertySchema(prop);
          if (!it.allErrors)
            gen.else().var(valid, true);
          gen.endIf();
        }
        cxt.it.definedProperties.add(prop);
        cxt.ok(valid);
      }
      function hasDefault(prop) {
        return it.opts.useDefaults && !it.compositeRule && schema[prop].default !== undefined;
      }
      function applyPropertySchema(prop) {
        cxt.subschema({
          keyword: "properties",
          schemaProp: prop,
          dataProp: prop
        }, valid);
      }
    }
  };
  exports.default = def;
});

// ../../../node_modules/ajv/dist/vocabularies/applicator/patternProperties.js
var require_patternProperties = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  var code_1 = require_code2();
  var codegen_1 = require_codegen();
  var util_1 = require_util();
  var util_2 = require_util();
  var def = {
    keyword: "patternProperties",
    type: "object",
    schemaType: "object",
    code(cxt) {
      const { gen, schema, data, parentSchema, it } = cxt;
      const { opts } = it;
      const patterns = (0, code_1.allSchemaProperties)(schema);
      const alwaysValidPatterns = patterns.filter((p) => (0, util_1.alwaysValidSchema)(it, schema[p]));
      if (patterns.length === 0 || alwaysValidPatterns.length === patterns.length && (!it.opts.unevaluated || it.props === true)) {
        return;
      }
      const checkProperties = opts.strictSchema && !opts.allowMatchingProperties && parentSchema.properties;
      const valid = gen.name("valid");
      if (it.props !== true && !(it.props instanceof codegen_1.Name)) {
        it.props = (0, util_2.evaluatedPropsToName)(gen, it.props);
      }
      const { props } = it;
      validatePatternProperties();
      function validatePatternProperties() {
        for (const pat of patterns) {
          if (checkProperties)
            checkMatchingProperties(pat);
          if (it.allErrors) {
            validateProperties(pat);
          } else {
            gen.var(valid, true);
            validateProperties(pat);
            gen.if(valid);
          }
        }
      }
      function checkMatchingProperties(pat) {
        for (const prop in checkProperties) {
          if (new RegExp(pat).test(prop)) {
            (0, util_1.checkStrictMode)(it, `property ${prop} matches pattern ${pat} (use allowMatchingProperties)`);
          }
        }
      }
      function validateProperties(pat) {
        gen.forIn("key", data, (key) => {
          gen.if((0, codegen_1._)`${(0, code_1.usePattern)(cxt, pat)}.test(${key})`, () => {
            const alwaysValid = alwaysValidPatterns.includes(pat);
            if (!alwaysValid) {
              cxt.subschema({
                keyword: "patternProperties",
                schemaProp: pat,
                dataProp: key,
                dataPropType: util_2.Type.Str
              }, valid);
            }
            if (it.opts.unevaluated && props !== true) {
              gen.assign((0, codegen_1._)`${props}[${key}]`, true);
            } else if (!alwaysValid && !it.allErrors) {
              gen.if((0, codegen_1.not)(valid), () => gen.break());
            }
          });
        });
      }
    }
  };
  exports.default = def;
});

// ../../../node_modules/ajv/dist/vocabularies/applicator/not.js
var require_not = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  var util_1 = require_util();
  var def = {
    keyword: "not",
    schemaType: ["object", "boolean"],
    trackErrors: true,
    code(cxt) {
      const { gen, schema, it } = cxt;
      if ((0, util_1.alwaysValidSchema)(it, schema)) {
        cxt.fail();
        return;
      }
      const valid = gen.name("valid");
      cxt.subschema({
        keyword: "not",
        compositeRule: true,
        createErrors: false,
        allErrors: false
      }, valid);
      cxt.failResult(valid, () => cxt.reset(), () => cxt.error());
    },
    error: { message: "must NOT be valid" }
  };
  exports.default = def;
});

// ../../../node_modules/ajv/dist/vocabularies/applicator/anyOf.js
var require_anyOf = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  var code_1 = require_code2();
  var def = {
    keyword: "anyOf",
    schemaType: "array",
    trackErrors: true,
    code: code_1.validateUnion,
    error: { message: "must match a schema in anyOf" }
  };
  exports.default = def;
});

// ../../../node_modules/ajv/dist/vocabularies/applicator/oneOf.js
var require_oneOf = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  var codegen_1 = require_codegen();
  var util_1 = require_util();
  var error = {
    message: "must match exactly one schema in oneOf",
    params: ({ params }) => (0, codegen_1._)`{passingSchemas: ${params.passing}}`
  };
  var def = {
    keyword: "oneOf",
    schemaType: "array",
    trackErrors: true,
    error,
    code(cxt) {
      const { gen, schema, parentSchema, it } = cxt;
      if (!Array.isArray(schema))
        throw new Error("ajv implementation error");
      if (it.opts.discriminator && parentSchema.discriminator)
        return;
      const schArr = schema;
      const valid = gen.let("valid", false);
      const passing = gen.let("passing", null);
      const schValid = gen.name("_valid");
      cxt.setParams({ passing });
      gen.block(validateOneOf);
      cxt.result(valid, () => cxt.reset(), () => cxt.error(true));
      function validateOneOf() {
        schArr.forEach((sch, i) => {
          let schCxt;
          if ((0, util_1.alwaysValidSchema)(it, sch)) {
            gen.var(schValid, true);
          } else {
            schCxt = cxt.subschema({
              keyword: "oneOf",
              schemaProp: i,
              compositeRule: true
            }, schValid);
          }
          if (i > 0) {
            gen.if((0, codegen_1._)`${schValid} && ${valid}`).assign(valid, false).assign(passing, (0, codegen_1._)`[${passing}, ${i}]`).else();
          }
          gen.if(schValid, () => {
            gen.assign(valid, true);
            gen.assign(passing, i);
            if (schCxt)
              cxt.mergeEvaluated(schCxt, codegen_1.Name);
          });
        });
      }
    }
  };
  exports.default = def;
});

// ../../../node_modules/ajv/dist/vocabularies/applicator/allOf.js
var require_allOf = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  var util_1 = require_util();
  var def = {
    keyword: "allOf",
    schemaType: "array",
    code(cxt) {
      const { gen, schema, it } = cxt;
      if (!Array.isArray(schema))
        throw new Error("ajv implementation error");
      const valid = gen.name("valid");
      schema.forEach((sch, i) => {
        if ((0, util_1.alwaysValidSchema)(it, sch))
          return;
        const schCxt = cxt.subschema({ keyword: "allOf", schemaProp: i }, valid);
        cxt.ok(valid);
        cxt.mergeEvaluated(schCxt);
      });
    }
  };
  exports.default = def;
});

// ../../../node_modules/ajv/dist/vocabularies/applicator/if.js
var require_if = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  var codegen_1 = require_codegen();
  var util_1 = require_util();
  var error = {
    message: ({ params }) => (0, codegen_1.str)`must match "${params.ifClause}" schema`,
    params: ({ params }) => (0, codegen_1._)`{failingKeyword: ${params.ifClause}}`
  };
  var def = {
    keyword: "if",
    schemaType: ["object", "boolean"],
    trackErrors: true,
    error,
    code(cxt) {
      const { gen, parentSchema, it } = cxt;
      if (parentSchema.then === undefined && parentSchema.else === undefined) {
        (0, util_1.checkStrictMode)(it, '"if" without "then" and "else" is ignored');
      }
      const hasThen = hasSchema(it, "then");
      const hasElse = hasSchema(it, "else");
      if (!hasThen && !hasElse)
        return;
      const valid = gen.let("valid", true);
      const schValid = gen.name("_valid");
      validateIf();
      cxt.reset();
      if (hasThen && hasElse) {
        const ifClause = gen.let("ifClause");
        cxt.setParams({ ifClause });
        gen.if(schValid, validateClause("then", ifClause), validateClause("else", ifClause));
      } else if (hasThen) {
        gen.if(schValid, validateClause("then"));
      } else {
        gen.if((0, codegen_1.not)(schValid), validateClause("else"));
      }
      cxt.pass(valid, () => cxt.error(true));
      function validateIf() {
        const schCxt = cxt.subschema({
          keyword: "if",
          compositeRule: true,
          createErrors: false,
          allErrors: false
        }, schValid);
        cxt.mergeEvaluated(schCxt);
      }
      function validateClause(keyword, ifClause) {
        return () => {
          const schCxt = cxt.subschema({ keyword }, schValid);
          gen.assign(valid, schValid);
          cxt.mergeValidEvaluated(schCxt, valid);
          if (ifClause)
            gen.assign(ifClause, (0, codegen_1._)`${keyword}`);
          else
            cxt.setParams({ ifClause: keyword });
        };
      }
    }
  };
  function hasSchema(it, keyword) {
    const schema = it.schema[keyword];
    return schema !== undefined && !(0, util_1.alwaysValidSchema)(it, schema);
  }
  exports.default = def;
});

// ../../../node_modules/ajv/dist/vocabularies/applicator/thenElse.js
var require_thenElse = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  var util_1 = require_util();
  var def = {
    keyword: ["then", "else"],
    schemaType: ["object", "boolean"],
    code({ keyword, parentSchema, it }) {
      if (parentSchema.if === undefined)
        (0, util_1.checkStrictMode)(it, `"${keyword}" without "if" is ignored`);
    }
  };
  exports.default = def;
});

// ../../../node_modules/ajv/dist/vocabularies/applicator/index.js
var require_applicator = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  var additionalItems_1 = require_additionalItems();
  var prefixItems_1 = require_prefixItems();
  var items_1 = require_items();
  var items2020_1 = require_items2020();
  var contains_1 = require_contains();
  var dependencies_1 = require_dependencies();
  var propertyNames_1 = require_propertyNames();
  var additionalProperties_1 = require_additionalProperties();
  var properties_1 = require_properties();
  var patternProperties_1 = require_patternProperties();
  var not_1 = require_not();
  var anyOf_1 = require_anyOf();
  var oneOf_1 = require_oneOf();
  var allOf_1 = require_allOf();
  var if_1 = require_if();
  var thenElse_1 = require_thenElse();
  function getApplicator(draft2020 = false) {
    const applicator = [
      not_1.default,
      anyOf_1.default,
      oneOf_1.default,
      allOf_1.default,
      if_1.default,
      thenElse_1.default,
      propertyNames_1.default,
      additionalProperties_1.default,
      dependencies_1.default,
      properties_1.default,
      patternProperties_1.default
    ];
    if (draft2020)
      applicator.push(prefixItems_1.default, items2020_1.default);
    else
      applicator.push(additionalItems_1.default, items_1.default);
    applicator.push(contains_1.default);
    return applicator;
  }
  exports.default = getApplicator;
});

// ../../../node_modules/ajv/dist/vocabularies/dynamic/dynamicAnchor.js
var require_dynamicAnchor = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  exports.dynamicAnchor = undefined;
  var codegen_1 = require_codegen();
  var names_1 = require_names();
  var compile_1 = require_compile();
  var ref_1 = require_ref();
  var def = {
    keyword: "$dynamicAnchor",
    schemaType: "string",
    code: (cxt) => dynamicAnchor(cxt, cxt.schema)
  };
  function dynamicAnchor(cxt, anchor) {
    const { gen, it } = cxt;
    it.schemaEnv.root.dynamicAnchors[anchor] = true;
    const v = (0, codegen_1._)`${names_1.default.dynamicAnchors}${(0, codegen_1.getProperty)(anchor)}`;
    const validate = it.errSchemaPath === "#" ? it.validateName : _getValidate(cxt);
    gen.if((0, codegen_1._)`!${v}`, () => gen.assign(v, validate));
  }
  exports.dynamicAnchor = dynamicAnchor;
  function _getValidate(cxt) {
    const { schemaEnv, schema, self } = cxt.it;
    const { root, baseId, localRefs, meta } = schemaEnv.root;
    const { schemaId } = self.opts;
    const sch = new compile_1.SchemaEnv({ schema, schemaId, root, baseId, localRefs, meta });
    compile_1.compileSchema.call(self, sch);
    return (0, ref_1.getValidate)(cxt, sch);
  }
  exports.default = def;
});

// ../../../node_modules/ajv/dist/vocabularies/dynamic/dynamicRef.js
var require_dynamicRef = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  exports.dynamicRef = undefined;
  var codegen_1 = require_codegen();
  var names_1 = require_names();
  var ref_1 = require_ref();
  var def = {
    keyword: "$dynamicRef",
    schemaType: "string",
    code: (cxt) => dynamicRef(cxt, cxt.schema)
  };
  function dynamicRef(cxt, ref) {
    const { gen, keyword, it } = cxt;
    if (ref[0] !== "#")
      throw new Error(`"${keyword}" only supports hash fragment reference`);
    const anchor = ref.slice(1);
    if (it.allErrors) {
      _dynamicRef();
    } else {
      const valid = gen.let("valid", false);
      _dynamicRef(valid);
      cxt.ok(valid);
    }
    function _dynamicRef(valid) {
      if (it.schemaEnv.root.dynamicAnchors[anchor]) {
        const v = gen.let("_v", (0, codegen_1._)`${names_1.default.dynamicAnchors}${(0, codegen_1.getProperty)(anchor)}`);
        gen.if(v, _callRef(v, valid), _callRef(it.validateName, valid));
      } else {
        _callRef(it.validateName, valid)();
      }
    }
    function _callRef(validate, valid) {
      return valid ? () => gen.block(() => {
        (0, ref_1.callRef)(cxt, validate);
        gen.let(valid, true);
      }) : () => (0, ref_1.callRef)(cxt, validate);
    }
  }
  exports.dynamicRef = dynamicRef;
  exports.default = def;
});

// ../../../node_modules/ajv/dist/vocabularies/dynamic/recursiveAnchor.js
var require_recursiveAnchor = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  var dynamicAnchor_1 = require_dynamicAnchor();
  var util_1 = require_util();
  var def = {
    keyword: "$recursiveAnchor",
    schemaType: "boolean",
    code(cxt) {
      if (cxt.schema)
        (0, dynamicAnchor_1.dynamicAnchor)(cxt, "");
      else
        (0, util_1.checkStrictMode)(cxt.it, "$recursiveAnchor: false is ignored");
    }
  };
  exports.default = def;
});

// ../../../node_modules/ajv/dist/vocabularies/dynamic/recursiveRef.js
var require_recursiveRef = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  var dynamicRef_1 = require_dynamicRef();
  var def = {
    keyword: "$recursiveRef",
    schemaType: "string",
    code: (cxt) => (0, dynamicRef_1.dynamicRef)(cxt, cxt.schema)
  };
  exports.default = def;
});

// ../../../node_modules/ajv/dist/vocabularies/dynamic/index.js
var require_dynamic = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  var dynamicAnchor_1 = require_dynamicAnchor();
  var dynamicRef_1 = require_dynamicRef();
  var recursiveAnchor_1 = require_recursiveAnchor();
  var recursiveRef_1 = require_recursiveRef();
  var dynamic = [dynamicAnchor_1.default, dynamicRef_1.default, recursiveAnchor_1.default, recursiveRef_1.default];
  exports.default = dynamic;
});

// ../../../node_modules/ajv/dist/vocabularies/validation/dependentRequired.js
var require_dependentRequired = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  var dependencies_1 = require_dependencies();
  var def = {
    keyword: "dependentRequired",
    type: "object",
    schemaType: "object",
    error: dependencies_1.error,
    code: (cxt) => (0, dependencies_1.validatePropertyDeps)(cxt)
  };
  exports.default = def;
});

// ../../../node_modules/ajv/dist/vocabularies/applicator/dependentSchemas.js
var require_dependentSchemas = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  var dependencies_1 = require_dependencies();
  var def = {
    keyword: "dependentSchemas",
    type: "object",
    schemaType: "object",
    code: (cxt) => (0, dependencies_1.validateSchemaDeps)(cxt)
  };
  exports.default = def;
});

// ../../../node_modules/ajv/dist/vocabularies/validation/limitContains.js
var require_limitContains = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  var util_1 = require_util();
  var def = {
    keyword: ["maxContains", "minContains"],
    type: "array",
    schemaType: "number",
    code({ keyword, parentSchema, it }) {
      if (parentSchema.contains === undefined) {
        (0, util_1.checkStrictMode)(it, `"${keyword}" without "contains" is ignored`);
      }
    }
  };
  exports.default = def;
});

// ../../../node_modules/ajv/dist/vocabularies/next.js
var require_next = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  var dependentRequired_1 = require_dependentRequired();
  var dependentSchemas_1 = require_dependentSchemas();
  var limitContains_1 = require_limitContains();
  var next = [dependentRequired_1.default, dependentSchemas_1.default, limitContains_1.default];
  exports.default = next;
});

// ../../../node_modules/ajv/dist/vocabularies/unevaluated/unevaluatedProperties.js
var require_unevaluatedProperties = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  var codegen_1 = require_codegen();
  var util_1 = require_util();
  var names_1 = require_names();
  var error = {
    message: "must NOT have unevaluated properties",
    params: ({ params }) => (0, codegen_1._)`{unevaluatedProperty: ${params.unevaluatedProperty}}`
  };
  var def = {
    keyword: "unevaluatedProperties",
    type: "object",
    schemaType: ["boolean", "object"],
    trackErrors: true,
    error,
    code(cxt) {
      const { gen, schema, data, errsCount, it } = cxt;
      if (!errsCount)
        throw new Error("ajv implementation error");
      const { allErrors, props } = it;
      if (props instanceof codegen_1.Name) {
        gen.if((0, codegen_1._)`${props} !== true`, () => gen.forIn("key", data, (key) => gen.if(unevaluatedDynamic(props, key), () => unevaluatedPropCode(key))));
      } else if (props !== true) {
        gen.forIn("key", data, (key) => props === undefined ? unevaluatedPropCode(key) : gen.if(unevaluatedStatic(props, key), () => unevaluatedPropCode(key)));
      }
      it.props = true;
      cxt.ok((0, codegen_1._)`${errsCount} === ${names_1.default.errors}`);
      function unevaluatedPropCode(key) {
        if (schema === false) {
          cxt.setParams({ unevaluatedProperty: key });
          cxt.error();
          if (!allErrors)
            gen.break();
          return;
        }
        if (!(0, util_1.alwaysValidSchema)(it, schema)) {
          const valid = gen.name("valid");
          cxt.subschema({
            keyword: "unevaluatedProperties",
            dataProp: key,
            dataPropType: util_1.Type.Str
          }, valid);
          if (!allErrors)
            gen.if((0, codegen_1.not)(valid), () => gen.break());
        }
      }
      function unevaluatedDynamic(evaluatedProps, key) {
        return (0, codegen_1._)`!${evaluatedProps} || !${evaluatedProps}[${key}]`;
      }
      function unevaluatedStatic(evaluatedProps, key) {
        const ps = [];
        for (const p in evaluatedProps) {
          if (evaluatedProps[p] === true)
            ps.push((0, codegen_1._)`${key} !== ${p}`);
        }
        return (0, codegen_1.and)(...ps);
      }
    }
  };
  exports.default = def;
});

// ../../../node_modules/ajv/dist/vocabularies/unevaluated/unevaluatedItems.js
var require_unevaluatedItems = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  var codegen_1 = require_codegen();
  var util_1 = require_util();
  var error = {
    message: ({ params: { len } }) => (0, codegen_1.str)`must NOT have more than ${len} items`,
    params: ({ params: { len } }) => (0, codegen_1._)`{limit: ${len}}`
  };
  var def = {
    keyword: "unevaluatedItems",
    type: "array",
    schemaType: ["boolean", "object"],
    error,
    code(cxt) {
      const { gen, schema, data, it } = cxt;
      const items = it.items || 0;
      if (items === true)
        return;
      const len = gen.const("len", (0, codegen_1._)`${data}.length`);
      if (schema === false) {
        cxt.setParams({ len: items });
        cxt.fail((0, codegen_1._)`${len} > ${items}`);
      } else if (typeof schema == "object" && !(0, util_1.alwaysValidSchema)(it, schema)) {
        const valid = gen.var("valid", (0, codegen_1._)`${len} <= ${items}`);
        gen.if((0, codegen_1.not)(valid), () => validateItems(valid, items));
        cxt.ok(valid);
      }
      it.items = true;
      function validateItems(valid, from) {
        gen.forRange("i", from, len, (i) => {
          cxt.subschema({ keyword: "unevaluatedItems", dataProp: i, dataPropType: util_1.Type.Num }, valid);
          if (!it.allErrors)
            gen.if((0, codegen_1.not)(valid), () => gen.break());
        });
      }
    }
  };
  exports.default = def;
});

// ../../../node_modules/ajv/dist/vocabularies/unevaluated/index.js
var require_unevaluated = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  var unevaluatedProperties_1 = require_unevaluatedProperties();
  var unevaluatedItems_1 = require_unevaluatedItems();
  var unevaluated = [unevaluatedProperties_1.default, unevaluatedItems_1.default];
  exports.default = unevaluated;
});

// ../../../node_modules/ajv/dist/vocabularies/format/format.js
var require_format = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  var codegen_1 = require_codegen();
  var error = {
    message: ({ schemaCode }) => (0, codegen_1.str)`must match format "${schemaCode}"`,
    params: ({ schemaCode }) => (0, codegen_1._)`{format: ${schemaCode}}`
  };
  var def = {
    keyword: "format",
    type: ["number", "string"],
    schemaType: "string",
    $data: true,
    error,
    code(cxt, ruleType) {
      const { gen, data, $data, schema, schemaCode, it } = cxt;
      const { opts, errSchemaPath, schemaEnv, self } = it;
      if (!opts.validateFormats)
        return;
      if ($data)
        validate$DataFormat();
      else
        validateFormat();
      function validate$DataFormat() {
        const fmts = gen.scopeValue("formats", {
          ref: self.formats,
          code: opts.code.formats
        });
        const fDef = gen.const("fDef", (0, codegen_1._)`${fmts}[${schemaCode}]`);
        const fType = gen.let("fType");
        const format = gen.let("format");
        gen.if((0, codegen_1._)`typeof ${fDef} == "object" && !(${fDef} instanceof RegExp)`, () => gen.assign(fType, (0, codegen_1._)`${fDef}.type || "string"`).assign(format, (0, codegen_1._)`${fDef}.validate`), () => gen.assign(fType, (0, codegen_1._)`"string"`).assign(format, fDef));
        cxt.fail$data((0, codegen_1.or)(unknownFmt(), invalidFmt()));
        function unknownFmt() {
          if (opts.strictSchema === false)
            return codegen_1.nil;
          return (0, codegen_1._)`${schemaCode} && !${format}`;
        }
        function invalidFmt() {
          const callFormat = schemaEnv.$async ? (0, codegen_1._)`(${fDef}.async ? await ${format}(${data}) : ${format}(${data}))` : (0, codegen_1._)`${format}(${data})`;
          const validData = (0, codegen_1._)`(typeof ${format} == "function" ? ${callFormat} : ${format}.test(${data}))`;
          return (0, codegen_1._)`${format} && ${format} !== true && ${fType} === ${ruleType} && !${validData}`;
        }
      }
      function validateFormat() {
        const formatDef = self.formats[schema];
        if (!formatDef) {
          unknownFormat();
          return;
        }
        if (formatDef === true)
          return;
        const [fmtType, format, fmtRef] = getFormat(formatDef);
        if (fmtType === ruleType)
          cxt.pass(validCondition());
        function unknownFormat() {
          if (opts.strictSchema === false) {
            self.logger.warn(unknownMsg());
            return;
          }
          throw new Error(unknownMsg());
          function unknownMsg() {
            return `unknown format "${schema}" ignored in schema at path "${errSchemaPath}"`;
          }
        }
        function getFormat(fmtDef) {
          const code = fmtDef instanceof RegExp ? (0, codegen_1.regexpCode)(fmtDef) : opts.code.formats ? (0, codegen_1._)`${opts.code.formats}${(0, codegen_1.getProperty)(schema)}` : undefined;
          const fmt = gen.scopeValue("formats", { key: schema, ref: fmtDef, code });
          if (typeof fmtDef == "object" && !(fmtDef instanceof RegExp)) {
            return [fmtDef.type || "string", fmtDef.validate, (0, codegen_1._)`${fmt}.validate`];
          }
          return ["string", fmtDef, fmt];
        }
        function validCondition() {
          if (typeof formatDef == "object" && !(formatDef instanceof RegExp) && formatDef.async) {
            if (!schemaEnv.$async)
              throw new Error("async format in sync schema");
            return (0, codegen_1._)`await ${fmtRef}(${data})`;
          }
          return typeof format == "function" ? (0, codegen_1._)`${fmtRef}(${data})` : (0, codegen_1._)`${fmtRef}.test(${data})`;
        }
      }
    }
  };
  exports.default = def;
});

// ../../../node_modules/ajv/dist/vocabularies/format/index.js
var require_format2 = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  var format_1 = require_format();
  var format = [format_1.default];
  exports.default = format;
});

// ../../../node_modules/ajv/dist/vocabularies/metadata.js
var require_metadata = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  exports.contentVocabulary = exports.metadataVocabulary = undefined;
  exports.metadataVocabulary = [
    "title",
    "description",
    "default",
    "deprecated",
    "readOnly",
    "writeOnly",
    "examples"
  ];
  exports.contentVocabulary = [
    "contentMediaType",
    "contentEncoding",
    "contentSchema"
  ];
});

// ../../../node_modules/ajv/dist/vocabularies/draft2020.js
var require_draft2020 = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  var core_1 = require_core2();
  var validation_1 = require_validation();
  var applicator_1 = require_applicator();
  var dynamic_1 = require_dynamic();
  var next_1 = require_next();
  var unevaluated_1 = require_unevaluated();
  var format_1 = require_format2();
  var metadata_1 = require_metadata();
  var draft2020Vocabularies = [
    dynamic_1.default,
    core_1.default,
    validation_1.default,
    (0, applicator_1.default)(true),
    format_1.default,
    metadata_1.metadataVocabulary,
    metadata_1.contentVocabulary,
    next_1.default,
    unevaluated_1.default
  ];
  exports.default = draft2020Vocabularies;
});

// ../../../node_modules/ajv/dist/vocabularies/discriminator/types.js
var require_types = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  exports.DiscrError = undefined;
  var DiscrError;
  (function(DiscrError) {
    DiscrError["Tag"] = "tag";
    DiscrError["Mapping"] = "mapping";
  })(DiscrError || (exports.DiscrError = DiscrError = {}));
});

// ../../../node_modules/ajv/dist/vocabularies/discriminator/index.js
var require_discriminator = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  var codegen_1 = require_codegen();
  var types_1 = require_types();
  var compile_1 = require_compile();
  var ref_error_1 = require_ref_error();
  var util_1 = require_util();
  var error = {
    message: ({ params: { discrError, tagName } }) => discrError === types_1.DiscrError.Tag ? `tag "${tagName}" must be string` : `value of tag "${tagName}" must be in oneOf`,
    params: ({ params: { discrError, tag, tagName } }) => (0, codegen_1._)`{error: ${discrError}, tag: ${tagName}, tagValue: ${tag}}`
  };
  var def = {
    keyword: "discriminator",
    type: "object",
    schemaType: "object",
    error,
    code(cxt) {
      const { gen, data, schema, parentSchema, it } = cxt;
      const { oneOf } = parentSchema;
      if (!it.opts.discriminator) {
        throw new Error("discriminator: requires discriminator option");
      }
      const tagName = schema.propertyName;
      if (typeof tagName != "string")
        throw new Error("discriminator: requires propertyName");
      if (schema.mapping)
        throw new Error("discriminator: mapping is not supported");
      if (!oneOf)
        throw new Error("discriminator: requires oneOf keyword");
      const valid = gen.let("valid", false);
      const tag = gen.const("tag", (0, codegen_1._)`${data}${(0, codegen_1.getProperty)(tagName)}`);
      gen.if((0, codegen_1._)`typeof ${tag} == "string"`, () => validateMapping(), () => cxt.error(false, { discrError: types_1.DiscrError.Tag, tag, tagName }));
      cxt.ok(valid);
      function validateMapping() {
        const mapping = getMapping();
        gen.if(false);
        for (const tagValue in mapping) {
          gen.elseIf((0, codegen_1._)`${tag} === ${tagValue}`);
          gen.assign(valid, applyTagSchema(mapping[tagValue]));
        }
        gen.else();
        cxt.error(false, { discrError: types_1.DiscrError.Mapping, tag, tagName });
        gen.endIf();
      }
      function applyTagSchema(schemaProp) {
        const _valid = gen.name("valid");
        const schCxt = cxt.subschema({ keyword: "oneOf", schemaProp }, _valid);
        cxt.mergeEvaluated(schCxt, codegen_1.Name);
        return _valid;
      }
      function getMapping() {
        var _a;
        const oneOfMapping = {};
        const topRequired = hasRequired(parentSchema);
        let tagRequired = true;
        for (let i = 0;i < oneOf.length; i++) {
          let sch = oneOf[i];
          if ((sch === null || sch === undefined ? undefined : sch.$ref) && !(0, util_1.schemaHasRulesButRef)(sch, it.self.RULES)) {
            const ref = sch.$ref;
            sch = compile_1.resolveRef.call(it.self, it.schemaEnv.root, it.baseId, ref);
            if (sch instanceof compile_1.SchemaEnv)
              sch = sch.schema;
            if (sch === undefined)
              throw new ref_error_1.default(it.opts.uriResolver, it.baseId, ref);
          }
          const propSch = (_a = sch === null || sch === undefined ? undefined : sch.properties) === null || _a === undefined ? undefined : _a[tagName];
          if (typeof propSch != "object") {
            throw new Error(`discriminator: oneOf subschemas (or referenced schemas) must have "properties/${tagName}"`);
          }
          tagRequired = tagRequired && (topRequired || hasRequired(sch));
          addMappings(propSch, i);
        }
        if (!tagRequired)
          throw new Error(`discriminator: "${tagName}" must be required`);
        return oneOfMapping;
        function hasRequired({ required }) {
          return Array.isArray(required) && required.includes(tagName);
        }
        function addMappings(sch, i) {
          if (sch.const) {
            addMapping(sch.const, i);
          } else if (sch.enum) {
            for (const tagValue of sch.enum) {
              addMapping(tagValue, i);
            }
          } else {
            throw new Error(`discriminator: "properties/${tagName}" must have "const" or "enum"`);
          }
        }
        function addMapping(tagValue, i) {
          if (typeof tagValue != "string" || tagValue in oneOfMapping) {
            throw new Error(`discriminator: "${tagName}" values must be unique strings`);
          }
          oneOfMapping[tagValue] = i;
        }
      }
    }
  };
  exports.default = def;
});

// ../../../node_modules/ajv/dist/refs/json-schema-2020-12/schema.json
var require_schema = __commonJS(function(exports, module) {
  module.exports = {
    $schema: "https://json-schema.org/draft/2020-12/schema",
    $id: "https://json-schema.org/draft/2020-12/schema",
    $vocabulary: {
      "https://json-schema.org/draft/2020-12/vocab/core": true,
      "https://json-schema.org/draft/2020-12/vocab/applicator": true,
      "https://json-schema.org/draft/2020-12/vocab/unevaluated": true,
      "https://json-schema.org/draft/2020-12/vocab/validation": true,
      "https://json-schema.org/draft/2020-12/vocab/meta-data": true,
      "https://json-schema.org/draft/2020-12/vocab/format-annotation": true,
      "https://json-schema.org/draft/2020-12/vocab/content": true
    },
    $dynamicAnchor: "meta",
    title: "Core and Validation specifications meta-schema",
    allOf: [
      { $ref: "meta/core" },
      { $ref: "meta/applicator" },
      { $ref: "meta/unevaluated" },
      { $ref: "meta/validation" },
      { $ref: "meta/meta-data" },
      { $ref: "meta/format-annotation" },
      { $ref: "meta/content" }
    ],
    type: ["object", "boolean"],
    $comment: "This meta-schema also defines keywords that have appeared in previous drafts in order to prevent incompatible extensions as they remain in common use.",
    properties: {
      definitions: {
        $comment: '"definitions" has been replaced by "$defs".',
        type: "object",
        additionalProperties: { $dynamicRef: "#meta" },
        deprecated: true,
        default: {}
      },
      dependencies: {
        $comment: '"dependencies" has been split and replaced by "dependentSchemas" and "dependentRequired" in order to serve their differing semantics.',
        type: "object",
        additionalProperties: {
          anyOf: [{ $dynamicRef: "#meta" }, { $ref: "meta/validation#/$defs/stringArray" }]
        },
        deprecated: true,
        default: {}
      },
      $recursiveAnchor: {
        $comment: '"$recursiveAnchor" has been replaced by "$dynamicAnchor".',
        $ref: "meta/core#/$defs/anchorString",
        deprecated: true
      },
      $recursiveRef: {
        $comment: '"$recursiveRef" has been replaced by "$dynamicRef".',
        $ref: "meta/core#/$defs/uriReferenceString",
        deprecated: true
      }
    }
  };
});

// ../../../node_modules/ajv/dist/refs/json-schema-2020-12/meta/applicator.json
var require_applicator2 = __commonJS(function(exports, module) {
  module.exports = {
    $schema: "https://json-schema.org/draft/2020-12/schema",
    $id: "https://json-schema.org/draft/2020-12/meta/applicator",
    $vocabulary: {
      "https://json-schema.org/draft/2020-12/vocab/applicator": true
    },
    $dynamicAnchor: "meta",
    title: "Applicator vocabulary meta-schema",
    type: ["object", "boolean"],
    properties: {
      prefixItems: { $ref: "#/$defs/schemaArray" },
      items: { $dynamicRef: "#meta" },
      contains: { $dynamicRef: "#meta" },
      additionalProperties: { $dynamicRef: "#meta" },
      properties: {
        type: "object",
        additionalProperties: { $dynamicRef: "#meta" },
        default: {}
      },
      patternProperties: {
        type: "object",
        additionalProperties: { $dynamicRef: "#meta" },
        propertyNames: { format: "regex" },
        default: {}
      },
      dependentSchemas: {
        type: "object",
        additionalProperties: { $dynamicRef: "#meta" },
        default: {}
      },
      propertyNames: { $dynamicRef: "#meta" },
      if: { $dynamicRef: "#meta" },
      then: { $dynamicRef: "#meta" },
      else: { $dynamicRef: "#meta" },
      allOf: { $ref: "#/$defs/schemaArray" },
      anyOf: { $ref: "#/$defs/schemaArray" },
      oneOf: { $ref: "#/$defs/schemaArray" },
      not: { $dynamicRef: "#meta" }
    },
    $defs: {
      schemaArray: {
        type: "array",
        minItems: 1,
        items: { $dynamicRef: "#meta" }
      }
    }
  };
});

// ../../../node_modules/ajv/dist/refs/json-schema-2020-12/meta/unevaluated.json
var require_unevaluated2 = __commonJS(function(exports, module) {
  module.exports = {
    $schema: "https://json-schema.org/draft/2020-12/schema",
    $id: "https://json-schema.org/draft/2020-12/meta/unevaluated",
    $vocabulary: {
      "https://json-schema.org/draft/2020-12/vocab/unevaluated": true
    },
    $dynamicAnchor: "meta",
    title: "Unevaluated applicator vocabulary meta-schema",
    type: ["object", "boolean"],
    properties: {
      unevaluatedItems: { $dynamicRef: "#meta" },
      unevaluatedProperties: { $dynamicRef: "#meta" }
    }
  };
});

// ../../../node_modules/ajv/dist/refs/json-schema-2020-12/meta/content.json
var require_content = __commonJS(function(exports, module) {
  module.exports = {
    $schema: "https://json-schema.org/draft/2020-12/schema",
    $id: "https://json-schema.org/draft/2020-12/meta/content",
    $vocabulary: {
      "https://json-schema.org/draft/2020-12/vocab/content": true
    },
    $dynamicAnchor: "meta",
    title: "Content vocabulary meta-schema",
    type: ["object", "boolean"],
    properties: {
      contentEncoding: { type: "string" },
      contentMediaType: { type: "string" },
      contentSchema: { $dynamicRef: "#meta" }
    }
  };
});

// ../../../node_modules/ajv/dist/refs/json-schema-2020-12/meta/core.json
var require_core3 = __commonJS(function(exports, module) {
  module.exports = {
    $schema: "https://json-schema.org/draft/2020-12/schema",
    $id: "https://json-schema.org/draft/2020-12/meta/core",
    $vocabulary: {
      "https://json-schema.org/draft/2020-12/vocab/core": true
    },
    $dynamicAnchor: "meta",
    title: "Core vocabulary meta-schema",
    type: ["object", "boolean"],
    properties: {
      $id: {
        $ref: "#/$defs/uriReferenceString",
        $comment: "Non-empty fragments not allowed.",
        pattern: "^[^#]*#?$"
      },
      $schema: { $ref: "#/$defs/uriString" },
      $ref: { $ref: "#/$defs/uriReferenceString" },
      $anchor: { $ref: "#/$defs/anchorString" },
      $dynamicRef: { $ref: "#/$defs/uriReferenceString" },
      $dynamicAnchor: { $ref: "#/$defs/anchorString" },
      $vocabulary: {
        type: "object",
        propertyNames: { $ref: "#/$defs/uriString" },
        additionalProperties: {
          type: "boolean"
        }
      },
      $comment: {
        type: "string"
      },
      $defs: {
        type: "object",
        additionalProperties: { $dynamicRef: "#meta" }
      }
    },
    $defs: {
      anchorString: {
        type: "string",
        pattern: "^[A-Za-z_][-A-Za-z0-9._]*$"
      },
      uriString: {
        type: "string",
        format: "uri"
      },
      uriReferenceString: {
        type: "string",
        format: "uri-reference"
      }
    }
  };
});

// ../../../node_modules/ajv/dist/refs/json-schema-2020-12/meta/format-annotation.json
var require_format_annotation = __commonJS(function(exports, module) {
  module.exports = {
    $schema: "https://json-schema.org/draft/2020-12/schema",
    $id: "https://json-schema.org/draft/2020-12/meta/format-annotation",
    $vocabulary: {
      "https://json-schema.org/draft/2020-12/vocab/format-annotation": true
    },
    $dynamicAnchor: "meta",
    title: "Format vocabulary meta-schema for annotation results",
    type: ["object", "boolean"],
    properties: {
      format: { type: "string" }
    }
  };
});

// ../../../node_modules/ajv/dist/refs/json-schema-2020-12/meta/meta-data.json
var require_meta_data = __commonJS(function(exports, module) {
  module.exports = {
    $schema: "https://json-schema.org/draft/2020-12/schema",
    $id: "https://json-schema.org/draft/2020-12/meta/meta-data",
    $vocabulary: {
      "https://json-schema.org/draft/2020-12/vocab/meta-data": true
    },
    $dynamicAnchor: "meta",
    title: "Meta-data vocabulary meta-schema",
    type: ["object", "boolean"],
    properties: {
      title: {
        type: "string"
      },
      description: {
        type: "string"
      },
      default: true,
      deprecated: {
        type: "boolean",
        default: false
      },
      readOnly: {
        type: "boolean",
        default: false
      },
      writeOnly: {
        type: "boolean",
        default: false
      },
      examples: {
        type: "array",
        items: true
      }
    }
  };
});

// ../../../node_modules/ajv/dist/refs/json-schema-2020-12/meta/validation.json
var require_validation2 = __commonJS(function(exports, module) {
  module.exports = {
    $schema: "https://json-schema.org/draft/2020-12/schema",
    $id: "https://json-schema.org/draft/2020-12/meta/validation",
    $vocabulary: {
      "https://json-schema.org/draft/2020-12/vocab/validation": true
    },
    $dynamicAnchor: "meta",
    title: "Validation vocabulary meta-schema",
    type: ["object", "boolean"],
    properties: {
      type: {
        anyOf: [
          { $ref: "#/$defs/simpleTypes" },
          {
            type: "array",
            items: { $ref: "#/$defs/simpleTypes" },
            minItems: 1,
            uniqueItems: true
          }
        ]
      },
      const: true,
      enum: {
        type: "array",
        items: true
      },
      multipleOf: {
        type: "number",
        exclusiveMinimum: 0
      },
      maximum: {
        type: "number"
      },
      exclusiveMaximum: {
        type: "number"
      },
      minimum: {
        type: "number"
      },
      exclusiveMinimum: {
        type: "number"
      },
      maxLength: { $ref: "#/$defs/nonNegativeInteger" },
      minLength: { $ref: "#/$defs/nonNegativeIntegerDefault0" },
      pattern: {
        type: "string",
        format: "regex"
      },
      maxItems: { $ref: "#/$defs/nonNegativeInteger" },
      minItems: { $ref: "#/$defs/nonNegativeIntegerDefault0" },
      uniqueItems: {
        type: "boolean",
        default: false
      },
      maxContains: { $ref: "#/$defs/nonNegativeInteger" },
      minContains: {
        $ref: "#/$defs/nonNegativeInteger",
        default: 1
      },
      maxProperties: { $ref: "#/$defs/nonNegativeInteger" },
      minProperties: { $ref: "#/$defs/nonNegativeIntegerDefault0" },
      required: { $ref: "#/$defs/stringArray" },
      dependentRequired: {
        type: "object",
        additionalProperties: {
          $ref: "#/$defs/stringArray"
        }
      }
    },
    $defs: {
      nonNegativeInteger: {
        type: "integer",
        minimum: 0
      },
      nonNegativeIntegerDefault0: {
        $ref: "#/$defs/nonNegativeInteger",
        default: 0
      },
      simpleTypes: {
        enum: ["array", "boolean", "integer", "null", "number", "object", "string"]
      },
      stringArray: {
        type: "array",
        items: { type: "string" },
        uniqueItems: true,
        default: []
      }
    }
  };
});

// ../../../node_modules/ajv/dist/refs/json-schema-2020-12/index.js
var require_json_schema_2020_12 = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  var metaSchema = require_schema();
  var applicator = require_applicator2();
  var unevaluated = require_unevaluated2();
  var content = require_content();
  var core = require_core3();
  var format = require_format_annotation();
  var metadata = require_meta_data();
  var validation = require_validation2();
  var META_SUPPORT_DATA = ["/properties"];
  function addMetaSchema2020($data) {
    [
      metaSchema,
      applicator,
      unevaluated,
      content,
      core,
      with$data(this, format),
      metadata,
      with$data(this, validation)
    ].forEach((sch) => this.addMetaSchema(sch, undefined, false));
    return this;
    function with$data(ajv, sch) {
      return $data ? ajv.$dataMetaSchema(sch, META_SUPPORT_DATA) : sch;
    }
  }
  exports.default = addMetaSchema2020;
});

// ../../../node_modules/ajv/dist/2020.js
var require__2020 = __commonJS(function(exports, module) {
  Object.defineProperty(exports, "__esModule", { value: true });
  exports.MissingRefError = exports.ValidationError = exports.CodeGen = exports.Name = exports.nil = exports.stringify = exports.str = exports._ = exports.KeywordCxt = exports.Ajv2020 = undefined;
  var core_1 = require_core();
  var draft2020_1 = require_draft2020();
  var discriminator_1 = require_discriminator();
  var json_schema_2020_12_1 = require_json_schema_2020_12();
  var META_SCHEMA_ID = "https://json-schema.org/draft/2020-12/schema";

  class Ajv2020 extends core_1.default {
    constructor(opts = {}) {
      super({
        ...opts,
        dynamicRef: true,
        next: true,
        unevaluated: true
      });
    }
    _addVocabularies() {
      super._addVocabularies();
      draft2020_1.default.forEach((v) => this.addVocabulary(v));
      if (this.opts.discriminator)
        this.addKeyword(discriminator_1.default);
    }
    _addDefaultMetaSchema() {
      super._addDefaultMetaSchema();
      const { $data, meta } = this.opts;
      if (!meta)
        return;
      json_schema_2020_12_1.default.call(this, $data);
      this.refs["http://json-schema.org/schema"] = META_SCHEMA_ID;
    }
    defaultMeta() {
      return this.opts.defaultMeta = super.defaultMeta() || (this.getSchema(META_SCHEMA_ID) ? META_SCHEMA_ID : undefined);
    }
  }
  exports.Ajv2020 = Ajv2020;
  module.exports = exports = Ajv2020;
  module.exports.Ajv2020 = Ajv2020;
  Object.defineProperty(exports, "__esModule", { value: true });
  exports.default = Ajv2020;
  var validate_1 = require_validate();
  Object.defineProperty(exports, "KeywordCxt", { enumerable: true, get: function() {
    return validate_1.KeywordCxt;
  } });
  var codegen_1 = require_codegen();
  Object.defineProperty(exports, "_", { enumerable: true, get: function() {
    return codegen_1._;
  } });
  Object.defineProperty(exports, "str", { enumerable: true, get: function() {
    return codegen_1.str;
  } });
  Object.defineProperty(exports, "stringify", { enumerable: true, get: function() {
    return codegen_1.stringify;
  } });
  Object.defineProperty(exports, "nil", { enumerable: true, get: function() {
    return codegen_1.nil;
  } });
  Object.defineProperty(exports, "Name", { enumerable: true, get: function() {
    return codegen_1.Name;
  } });
  Object.defineProperty(exports, "CodeGen", { enumerable: true, get: function() {
    return codegen_1.CodeGen;
  } });
  var validation_error_1 = require_validation_error();
  Object.defineProperty(exports, "ValidationError", { enumerable: true, get: function() {
    return validation_error_1.default;
  } });
  var ref_error_1 = require_ref_error();
  Object.defineProperty(exports, "MissingRefError", { enumerable: true, get: function() {
    return ref_error_1.default;
  } });
});

// ../../../packages/spreadsheet-files-core/rows.ts
function rowsToSheet(name, grid) {
  let end = grid.length;
  while (end > 0 && (grid[end - 1] ?? []).every(isEmpty))
    end -= 1;
  const [header = [], ...body] = grid.slice(0, end);
  const columns = header.map((cell) => isEmpty(cell) ? "" : String(cell).trim());
  const kept = columns.map((column, index) => ({ column, index })).filter((entry) => entry.column !== "");
  const rows = body.map((cells) => {
    const row = {};
    for (const { column, index } of kept) {
      const cell = cells[index];
      row[column] = isEmpty(cell) ? null : cell;
    }
    return row;
  });
  return { name, columns: kept.map((entry) => entry.column), rows };
}
var isEmpty = (cell) => cell === null || cell === undefined || cell === "";

// ../../../packages/spreadsheet-files-core/csv.ts
function detectDelimiter(text) {
  let quoted = false;
  const counts = new Map(DELIMITERS.map((d) => [d, 0]));
  for (const char of text) {
    if (char === '"')
      quoted = !quoted;
    else if (!quoted && (char === `
` || char === "\r"))
      break;
    else if (!quoted && counts.has(char))
      counts.set(char, (counts.get(char) ?? 0) + 1);
  }
  let best = ",";
  for (const delimiter of DELIMITERS)
    if ((counts.get(delimiter) ?? 0) > (counts.get(best) ?? 0))
      best = delimiter;
  return best;
}
function parseCsv(input, delimiter) {
  const text = input.startsWith(BOM) ? input.slice(1) : input;
  const sep = delimiter ?? detectDelimiter(text);
  const grid = [];
  let row = [];
  let field = "";
  let quoted = false;
  let started = false;
  for (let i = 0;i < text.length; i += 1) {
    const char = text[i];
    if (quoted) {
      if (char === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else
          quoted = false;
      } else
        field += char;
    } else if (char === '"' && field === "") {
      quoted = true;
      started = true;
    } else if (char === sep) {
      row.push(field);
      field = "";
      started = true;
    } else if (char === `
` || char === "\r") {
      if (char === "\r" && text[i + 1] === `
`)
        i += 1;
      if (started || field !== "") {
        row.push(field);
        grid.push(row);
      } else
        grid.push([]);
      row = [];
      field = "";
      started = false;
    } else
      field += char;
  }
  if (started || field !== "" || row.length > 0) {
    row.push(field);
    grid.push(row);
  }
  return grid;
}
function writeCsv(grid, options = {}) {
  const sep = options.delimiter ?? ",";
  const cell = (value) => {
    if (value === null || value === undefined)
      return "";
    const text = typeof value === "boolean" ? value ? "true" : "false" : String(value);
    return needsQuotes(text, sep) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  const body = grid.map((row) => row.map(cell).join(sep)).join(`\r
`) + `\r
`;
  return (options.bom === false ? "" : BOM) + body;
}
function sheetToCsv(sheet, options = {}) {
  return writeCsv([sheet.columns, ...sheet.rows.map((row) => sheet.columns.map((column) => row[column] ?? null))], options);
}
function csvToSheet(name, text, delimiter) {
  return rowsToSheet(name, parseCsv(text, delimiter));
}
var BOM = "\uFEFF", DELIMITERS, needsQuotes = (value, sep) => value.includes(sep) || /["\r\n]/.test(value) || /^\s|\s$/.test(value);
var init_csv = __esm(() => {
  DELIMITERS = [",", ";", "\t", "|"];
});

// ../../../node_modules/fflate/esm/browser.js
function deflateSync(data, opts) {
  return dopt(data, opts || {}, 0, 0);
}
function inflateSync(data, opts) {
  return inflt(data, { i: 2 }, opts && opts.out, opts && opts.dictionary);
}
function strToU8(str, latin1) {
  if (latin1) {
    var ar_1 = new u8(str.length);
    for (var i = 0;i < str.length; ++i)
      ar_1[i] = str.charCodeAt(i);
    return ar_1;
  }
  if (te)
    return te.encode(str);
  var l = str.length;
  var ar = new u8(str.length + (str.length >> 1));
  var ai = 0;
  var w = function(v) {
    ar[ai++] = v;
  };
  for (var i = 0;i < l; ++i) {
    if (ai + 5 > ar.length) {
      var n = new u8(ai + 8 + (l - i << 1));
      n.set(ar);
      ar = n;
    }
    var c = str.charCodeAt(i);
    if (c < 128 || latin1)
      w(c);
    else if (c < 2048)
      w(192 | c >> 6), w(128 | c & 63);
    else if (c > 55295 && c < 57344)
      c = 65536 + (c & 1023 << 10) | str.charCodeAt(++i) & 1023, w(240 | c >> 18), w(128 | c >> 12 & 63), w(128 | c >> 6 & 63), w(128 | c & 63);
    else
      w(224 | c >> 12), w(128 | c >> 6 & 63), w(128 | c & 63);
  }
  return slc(ar, 0, ai);
}
function strFromU8(dat, latin1) {
  if (latin1) {
    var r = "";
    for (var i = 0;i < dat.length; i += 16384)
      r += String.fromCharCode.apply(null, dat.subarray(i, i + 16384));
    return r;
  } else if (td) {
    return td.decode(dat);
  } else {
    var _a = dutf8(dat), { s, r } = _a;
    if (r.length)
      err(8);
    return s;
  }
}
function zipSync(data, opts) {
  if (!opts)
    opts = {};
  var r = {};
  var files = [];
  fltn(data, "", r, opts);
  var o = 0;
  var tot = 0;
  for (var fn in r) {
    var _a = r[fn], file = _a[0], p = _a[1];
    var compression = p.level == 0 ? 0 : 8;
    var f = strToU8(fn), s = f.length;
    var com = p.comment, m = com && strToU8(com), ms = m && m.length;
    var exl = exfl(p.extra);
    if (s > 65535)
      err(11);
    var d = compression ? deflateSync(file, p) : file, l = d.length;
    var c = crc();
    c.p(file);
    files.push(mrg(p, {
      size: file.length,
      crc: c.d(),
      c: d,
      f,
      m,
      u: s != fn.length || m && com.length != ms,
      o,
      compression
    }));
    o += 30 + s + exl + l;
    tot += 76 + 2 * (s + exl) + (ms || 0) + l;
  }
  var out = new u8(tot + 22), oe = o, cdl = tot - o;
  for (var i = 0;i < files.length; ++i) {
    var f = files[i];
    wzh(out, f.o, f, f.f, f.u, f.c.length);
    var badd = 30 + f.f.length + exfl(f.extra);
    out.set(f.c, f.o + badd);
    wzh(out, o, f, f.f, f.u, f.c.length, f.o, f.m), o += 16 + badd + (f.m ? f.m.length : 0);
  }
  wzf(out, o, files.length, cdl, oe);
  return out;
}
function unzipSync(data, opts) {
  var files = {};
  var e = data.length - 22;
  for (;b4(data, e) != 101010256; --e) {
    if (!e || data.length - e > 65558)
      err(13);
  }
  var c = b2(data, e + 8);
  if (!c)
    return {};
  var o = b4(data, e + 16);
  var z = o == 4294967295 || c == 65535;
  if (z) {
    var ze = b4(data, e - 12);
    z = b4(data, ze) == 101075792;
    if (z) {
      c = b4(data, ze + 32);
      o = b4(data, ze + 48);
    }
  }
  var fltr = opts && opts.filter;
  for (var i = 0;i < c; ++i) {
    var _a = zh(data, o, z), c_2 = _a[0], sc = _a[1], su = _a[2], fn = _a[3], no = _a[4], off = _a[5], b = slzh(data, off);
    o = no;
    if (!fltr || fltr({
      name: fn,
      size: sc,
      originalSize: su,
      compression: c_2
    })) {
      if (!c_2)
        files[fn] = slc(data, b, b + sc);
      else if (c_2 == 8)
        files[fn] = inflateSync(data.subarray(b, b + sc), { out: new u8(su) });
      else
        err(14, "unknown compression type " + c_2);
    }
  }
  return files;
}
var u8, u16, i32, fleb, fdeb, clim, freb = function(eb, start) {
  var b = new u16(31);
  for (var i = 0;i < 31; ++i) {
    b[i] = start += 1 << eb[i - 1];
  }
  var r = new i32(b[30]);
  for (var i = 1;i < 30; ++i) {
    for (var j = b[i];j < b[i + 1]; ++j) {
      r[j] = j - b[i] << 5 | i;
    }
  }
  return { b, r };
}, _a, fl, revfl, _b, fd, revfd, rev, x, i, hMap = function(cd, mb, r) {
  var s = cd.length;
  var i = 0;
  var l = new u16(mb);
  for (;i < s; ++i) {
    if (cd[i])
      ++l[cd[i] - 1];
  }
  var le = new u16(mb);
  for (i = 1;i < mb; ++i) {
    le[i] = le[i - 1] + l[i - 1] << 1;
  }
  var co;
  if (r) {
    co = new u16(1 << mb);
    var rvb = 15 - mb;
    for (i = 0;i < s; ++i) {
      if (cd[i]) {
        var sv = i << 4 | cd[i];
        var r_1 = mb - cd[i];
        var v = le[cd[i] - 1]++ << r_1;
        for (var m = v | (1 << r_1) - 1;v <= m; ++v) {
          co[rev[v] >> rvb] = sv;
        }
      }
    }
  } else {
    co = new u16(s);
    for (i = 0;i < s; ++i) {
      if (cd[i]) {
        co[i] = rev[le[cd[i] - 1]++] >> 15 - cd[i];
      }
    }
  }
  return co;
}, flt, i, i, i, i, fdt, i, flm, flrm, fdm, fdrm, max = function(a) {
  var m = a[0];
  for (var i = 1;i < a.length; ++i) {
    if (a[i] > m)
      m = a[i];
  }
  return m;
}, bits = function(d, p, m) {
  var o = p / 8 | 0;
  return (d[o] | d[o + 1] << 8) >> (p & 7) & m;
}, bits16 = function(d, p) {
  var o = p / 8 | 0;
  return (d[o] | d[o + 1] << 8 | d[o + 2] << 16) >> (p & 7);
}, shft = function(p) {
  return (p + 7) / 8 | 0;
}, slc = function(v, s, e) {
  if (s == null || s < 0)
    s = 0;
  if (e == null || e > v.length)
    e = v.length;
  return new u8(v.subarray(s, e));
}, ec, err = function(ind, msg, nt) {
  var e = new Error(msg || ec[ind]);
  e.code = ind;
  if (Error.captureStackTrace)
    Error.captureStackTrace(e, err);
  if (!nt)
    throw e;
  return e;
}, inflt = function(dat, st, buf, dict) {
  var sl = dat.length, dl = dict ? dict.length : 0;
  if (!sl || st.f && !st.l)
    return buf || new u8(0);
  var noBuf = !buf;
  var resize = noBuf || st.i != 2;
  var noSt = st.i;
  if (noBuf)
    buf = new u8(sl * 3);
  var cbuf = function(l) {
    var bl = buf.length;
    if (l > bl) {
      var nbuf = new u8(Math.max(bl * 2, l));
      nbuf.set(buf);
      buf = nbuf;
    }
  };
  var final = st.f || 0, pos = st.p || 0, bt = st.b || 0, { l: lm, d: dm, m: lbt, n: dbt } = st;
  var tbts = sl * 8;
  do {
    if (!lm) {
      final = bits(dat, pos, 1);
      var type = bits(dat, pos + 1, 3);
      pos += 3;
      if (!type) {
        var s = shft(pos) + 4, l = dat[s - 4] | dat[s - 3] << 8, t = s + l;
        if (t > sl) {
          if (noSt)
            err(0);
          break;
        }
        if (resize)
          cbuf(bt + l);
        buf.set(dat.subarray(s, t), bt);
        st.b = bt += l, st.p = pos = t * 8, st.f = final;
        continue;
      } else if (type == 1)
        lm = flrm, dm = fdrm, lbt = 9, dbt = 5;
      else if (type == 2) {
        var hLit = bits(dat, pos, 31) + 257, hcLen = bits(dat, pos + 10, 15) + 4;
        var tl = hLit + bits(dat, pos + 5, 31) + 1;
        pos += 14;
        var ldt = new u8(tl);
        var clt = new u8(19);
        for (var i = 0;i < hcLen; ++i) {
          clt[clim[i]] = bits(dat, pos + i * 3, 7);
        }
        pos += hcLen * 3;
        var clb = max(clt), clbmsk = (1 << clb) - 1;
        var clm = hMap(clt, clb, 1);
        for (var i = 0;i < tl; ) {
          var r = clm[bits(dat, pos, clbmsk)];
          pos += r & 15;
          var s = r >> 4;
          if (s < 16) {
            ldt[i++] = s;
          } else {
            var c = 0, n = 0;
            if (s == 16)
              n = 3 + bits(dat, pos, 3), pos += 2, c = ldt[i - 1];
            else if (s == 17)
              n = 3 + bits(dat, pos, 7), pos += 3;
            else if (s == 18)
              n = 11 + bits(dat, pos, 127), pos += 7;
            while (n--)
              ldt[i++] = c;
          }
        }
        var lt = ldt.subarray(0, hLit), dt = ldt.subarray(hLit);
        lbt = max(lt);
        dbt = max(dt);
        lm = hMap(lt, lbt, 1);
        dm = hMap(dt, dbt, 1);
      } else
        err(1);
      if (pos > tbts) {
        if (noSt)
          err(0);
        break;
      }
    }
    if (resize)
      cbuf(bt + 131072);
    var lms = (1 << lbt) - 1, dms = (1 << dbt) - 1;
    var lpos = pos;
    for (;; lpos = pos) {
      var c = lm[bits16(dat, pos) & lms], sym = c >> 4;
      pos += c & 15;
      if (pos > tbts) {
        if (noSt)
          err(0);
        break;
      }
      if (!c)
        err(2);
      if (sym < 256)
        buf[bt++] = sym;
      else if (sym == 256) {
        lpos = pos, lm = null;
        break;
      } else {
        var add = sym - 254;
        if (sym > 264) {
          var i = sym - 257, b = fleb[i];
          add = bits(dat, pos, (1 << b) - 1) + fl[i];
          pos += b;
        }
        var d = dm[bits16(dat, pos) & dms], dsym = d >> 4;
        if (!d)
          err(3);
        pos += d & 15;
        var dt = fd[dsym];
        if (dsym > 3) {
          var b = fdeb[dsym];
          dt += bits16(dat, pos) & (1 << b) - 1, pos += b;
        }
        if (pos > tbts) {
          if (noSt)
            err(0);
          break;
        }
        if (resize)
          cbuf(bt + 131072);
        var end = bt + add;
        if (bt < dt) {
          var shift = dl - dt, dend = Math.min(dt, end);
          if (shift + bt < 0)
            err(3);
          for (;bt < dend; ++bt)
            buf[bt] = dict[shift + bt];
        }
        for (;bt < end; ++bt)
          buf[bt] = buf[bt - dt];
      }
    }
    st.l = lm, st.p = lpos, st.b = bt, st.f = final;
    if (lm)
      final = 1, st.m = lbt, st.d = dm, st.n = dbt;
  } while (!final);
  return bt != buf.length && noBuf ? slc(buf, 0, bt) : buf.subarray(0, bt);
}, wbits = function(d, p, v) {
  v <<= p & 7;
  var o = p / 8 | 0;
  d[o] |= v;
  d[o + 1] |= v >> 8;
}, wbits16 = function(d, p, v) {
  v <<= p & 7;
  var o = p / 8 | 0;
  d[o] |= v;
  d[o + 1] |= v >> 8;
  d[o + 2] |= v >> 16;
}, hTree = function(d, mb) {
  var t = [];
  for (var i = 0;i < d.length; ++i) {
    if (d[i])
      t.push({ s: i, f: d[i] });
  }
  var s = t.length;
  var t2 = t.slice();
  if (!s)
    return { t: et, l: 0 };
  if (s == 1) {
    var v = new u8(t[0].s + 1);
    v[t[0].s] = 1;
    return { t: v, l: 1 };
  }
  t.sort(function(a, b) {
    return a.f - b.f;
  });
  t.push({ s: -1, f: 25001 });
  var l = t[0], r = t[1], i0 = 0, i1 = 1, i2 = 2;
  t[0] = { s: -1, f: l.f + r.f, l, r };
  while (i1 != s - 1) {
    l = t[t[i0].f < t[i2].f ? i0++ : i2++];
    r = t[i0 != i1 && t[i0].f < t[i2].f ? i0++ : i2++];
    t[i1++] = { s: -1, f: l.f + r.f, l, r };
  }
  var maxSym = t2[0].s;
  for (var i = 1;i < s; ++i) {
    if (t2[i].s > maxSym)
      maxSym = t2[i].s;
  }
  var tr = new u16(maxSym + 1);
  var mbt = ln(t[i1 - 1], tr, 0);
  if (mbt > mb) {
    var i = 0, dt = 0;
    var lft = mbt - mb, cst = 1 << lft;
    t2.sort(function(a, b) {
      return tr[b.s] - tr[a.s] || a.f - b.f;
    });
    for (;i < s; ++i) {
      var i2_1 = t2[i].s;
      if (tr[i2_1] > mb) {
        dt += cst - (1 << mbt - tr[i2_1]);
        tr[i2_1] = mb;
      } else
        break;
    }
    dt >>= lft;
    while (dt > 0) {
      var i2_2 = t2[i].s;
      if (tr[i2_2] < mb)
        dt -= 1 << mb - tr[i2_2]++ - 1;
      else
        ++i;
    }
    for (;i >= 0 && dt; --i) {
      var i2_3 = t2[i].s;
      if (tr[i2_3] == mb) {
        --tr[i2_3];
        ++dt;
      }
    }
    mbt = mb;
  }
  return { t: new u8(tr), l: mbt };
}, ln = function(n, l, d) {
  return n.s == -1 ? Math.max(ln(n.l, l, d + 1), ln(n.r, l, d + 1)) : l[n.s] = d;
}, lc = function(c) {
  var s = c.length;
  while (s && !c[--s])
    ;
  var cl = new u16(++s);
  var cli = 0, cln = c[0], cls = 1;
  var w = function(v) {
    cl[cli++] = v;
  };
  for (var i = 1;i <= s; ++i) {
    if (c[i] == cln && i != s)
      ++cls;
    else {
      if (!cln && cls > 2) {
        for (;cls > 138; cls -= 138)
          w(32754);
        if (cls > 2) {
          w(cls > 10 ? cls - 11 << 5 | 28690 : cls - 3 << 5 | 12305);
          cls = 0;
        }
      } else if (cls > 3) {
        w(cln), --cls;
        for (;cls > 6; cls -= 6)
          w(8304);
        if (cls > 2)
          w(cls - 3 << 5 | 8208), cls = 0;
      }
      while (cls--)
        w(cln);
      cls = 1;
      cln = c[i];
    }
  }
  return { c: cl.subarray(0, cli), n: s };
}, clen = function(cf, cl) {
  var l = 0;
  for (var i = 0;i < cl.length; ++i)
    l += cf[i] * cl[i];
  return l;
}, wfblk = function(out, pos, dat) {
  var s = dat.length;
  var o = shft(pos + 2);
  out[o] = s & 255;
  out[o + 1] = s >> 8;
  out[o + 2] = out[o] ^ 255;
  out[o + 3] = out[o + 1] ^ 255;
  for (var i = 0;i < s; ++i)
    out[o + i + 4] = dat[i];
  return (o + 4 + s) * 8;
}, wblk = function(dat, out, final, syms, lf, df, eb, li, bs, bl, p) {
  wbits(out, p++, final);
  ++lf[256];
  var _a = hTree(lf, 15), { t: dlt, l: mlb } = _a;
  var _b = hTree(df, 15), { t: ddt, l: mdb } = _b;
  var _c = lc(dlt), { c: lclt, n: nlc } = _c;
  var _d = lc(ddt), { c: lcdt, n: ndc } = _d;
  var lcfreq = new u16(19);
  for (var i = 0;i < lclt.length; ++i)
    ++lcfreq[lclt[i] & 31];
  for (var i = 0;i < lcdt.length; ++i)
    ++lcfreq[lcdt[i] & 31];
  var _e = hTree(lcfreq, 7), { t: lct, l: mlcb } = _e;
  var nlcc = 19;
  for (;nlcc > 4 && !lct[clim[nlcc - 1]]; --nlcc)
    ;
  var flen = bl + 5 << 3;
  var ftlen = clen(lf, flt) + clen(df, fdt) + eb;
  var dtlen = clen(lf, dlt) + clen(df, ddt) + eb + 14 + 3 * nlcc + clen(lcfreq, lct) + 2 * lcfreq[16] + 3 * lcfreq[17] + 7 * lcfreq[18];
  if (bs >= 0 && flen <= ftlen && flen <= dtlen)
    return wfblk(out, p, dat.subarray(bs, bs + bl));
  var lm, ll, dm, dl;
  wbits(out, p, 1 + (dtlen < ftlen)), p += 2;
  if (dtlen < ftlen) {
    lm = hMap(dlt, mlb, 0), ll = dlt, dm = hMap(ddt, mdb, 0), dl = ddt;
    var llm = hMap(lct, mlcb, 0);
    wbits(out, p, nlc - 257);
    wbits(out, p + 5, ndc - 1);
    wbits(out, p + 10, nlcc - 4);
    p += 14;
    for (var i = 0;i < nlcc; ++i)
      wbits(out, p + 3 * i, lct[clim[i]]);
    p += 3 * nlcc;
    var lcts = [lclt, lcdt];
    for (var it = 0;it < 2; ++it) {
      var clct = lcts[it];
      for (var i = 0;i < clct.length; ++i) {
        var len = clct[i] & 31;
        wbits(out, p, llm[len]), p += lct[len];
        if (len > 15)
          wbits(out, p, clct[i] >> 5 & 127), p += clct[i] >> 12;
      }
    }
  } else {
    lm = flm, ll = flt, dm = fdm, dl = fdt;
  }
  for (var i = 0;i < li; ++i) {
    var sym = syms[i];
    if (sym > 255) {
      var len = sym >> 18 & 31;
      wbits16(out, p, lm[len + 257]), p += ll[len + 257];
      if (len > 7)
        wbits(out, p, sym >> 23 & 31), p += fleb[len];
      var dst = sym & 31;
      wbits16(out, p, dm[dst]), p += dl[dst];
      if (dst > 3)
        wbits16(out, p, sym >> 5 & 8191), p += fdeb[dst];
    } else {
      wbits16(out, p, lm[sym]), p += ll[sym];
    }
  }
  wbits16(out, p, lm[256]);
  return p + ll[256];
}, deo, et, dflt = function(dat, lvl, plvl, pre, post, st) {
  var s = st.z || dat.length;
  var o = new u8(pre + s + 5 * (1 + Math.ceil(s / 7000)) + post);
  var w = o.subarray(pre, o.length - post);
  var lst = st.l;
  var pos = (st.r || 0) & 7;
  if (lvl) {
    if (pos)
      w[0] = st.r >> 3;
    var opt = deo[lvl - 1];
    var n = opt >> 13, c = opt & 8191;
    var msk_1 = (1 << plvl) - 1;
    var prev = st.p || new u16(32768), head = st.h || new u16(msk_1 + 1);
    var bs1_1 = Math.ceil(plvl / 3), bs2_1 = 2 * bs1_1;
    var hsh = function(i) {
      return (dat[i] ^ dat[i + 1] << bs1_1 ^ dat[i + 2] << bs2_1) & msk_1;
    };
    var syms = new i32(25000);
    var lf = new u16(288), df = new u16(32);
    var lc_1 = 0, eb = 0, i = st.i || 0, li = 0, wi = st.w || 0, bs = 0;
    for (;i + 2 < s; ++i) {
      var hv = hsh(i);
      var imod = i & 32767, pimod = head[hv];
      prev[imod] = pimod;
      head[hv] = imod;
      if (wi <= i) {
        var rem = s - i;
        if ((lc_1 > 7000 || li > 24576) && (rem > 423 || !lst)) {
          pos = wblk(dat, w, 0, syms, lf, df, eb, li, bs, i - bs, pos);
          li = lc_1 = eb = 0, bs = i;
          for (var j = 0;j < 286; ++j)
            lf[j] = 0;
          for (var j = 0;j < 30; ++j)
            df[j] = 0;
        }
        var l = 2, d = 0, ch_1 = c, dif = imod - pimod & 32767;
        if (rem > 2 && hv == hsh(i - dif)) {
          var maxn = Math.min(n, rem) - 1;
          var maxd = Math.min(32767, i);
          var ml = Math.min(258, rem);
          while (dif <= maxd && --ch_1 && imod != pimod) {
            if (dat[i + l] == dat[i + l - dif]) {
              var nl = 0;
              for (;nl < ml && dat[i + nl] == dat[i + nl - dif]; ++nl)
                ;
              if (nl > l) {
                l = nl, d = dif;
                if (nl > maxn)
                  break;
                var mmd = Math.min(dif, nl - 2);
                var md = 0;
                for (var j = 0;j < mmd; ++j) {
                  var ti = i - dif + j & 32767;
                  var pti = prev[ti];
                  var cd = ti - pti & 32767;
                  if (cd > md)
                    md = cd, pimod = ti;
                }
              }
            }
            imod = pimod, pimod = prev[imod];
            dif += imod - pimod & 32767;
          }
        }
        if (d) {
          syms[li++] = 268435456 | revfl[l] << 18 | revfd[d];
          var lin = revfl[l] & 31, din = revfd[d] & 31;
          eb += fleb[lin] + fdeb[din];
          ++lf[257 + lin];
          ++df[din];
          wi = i + l;
          ++lc_1;
        } else {
          syms[li++] = dat[i];
          ++lf[dat[i]];
        }
      }
    }
    for (i = Math.max(i, wi);i < s; ++i) {
      syms[li++] = dat[i];
      ++lf[dat[i]];
    }
    pos = wblk(dat, w, lst, syms, lf, df, eb, li, bs, i - bs, pos);
    if (!lst) {
      st.r = pos & 7 | w[pos / 8 | 0] << 3;
      pos -= 7;
      st.h = head, st.p = prev, st.i = i, st.w = wi;
    }
  } else {
    for (var i = st.w || 0;i < s + lst; i += 65535) {
      var e = i + 65535;
      if (e >= s) {
        w[pos / 8 | 0] = lst;
        e = s;
      }
      pos = wfblk(w, pos + 1, dat.subarray(i, e));
    }
    st.i = s;
  }
  return slc(o, 0, pre + shft(pos) + post);
}, crct, crc = function() {
  var c = -1;
  return {
    p: function(d) {
      var cr = c;
      for (var i = 0;i < d.length; ++i)
        cr = crct[cr & 255 ^ d[i]] ^ cr >>> 8;
      c = cr;
    },
    d: function() {
      return ~c;
    }
  };
}, dopt = function(dat, opt, pre, post, st) {
  if (!st) {
    st = { l: 1 };
    if (opt.dictionary) {
      var dict = opt.dictionary.subarray(-32768);
      var newDat = new u8(dict.length + dat.length);
      newDat.set(dict);
      newDat.set(dat, dict.length);
      dat = newDat;
      st.w = dict.length;
    }
  }
  return dflt(dat, opt.level == null ? 6 : opt.level, opt.mem == null ? st.l ? Math.ceil(Math.max(8, Math.min(13, Math.log(dat.length))) * 1.5) : 20 : 12 + opt.mem, pre, post, st);
}, mrg = function(a, b) {
  var o = {};
  for (var k in a)
    o[k] = a[k];
  for (var k in b)
    o[k] = b[k];
  return o;
}, b2 = function(d, b) {
  return d[b] | d[b + 1] << 8;
}, b4 = function(d, b) {
  return (d[b] | d[b + 1] << 8 | d[b + 2] << 16 | d[b + 3] << 24) >>> 0;
}, b8 = function(d, b) {
  return b4(d, b) + b4(d, b + 4) * 4294967296;
}, wbytes = function(d, b, v) {
  for (;v; ++b)
    d[b] = v, v >>>= 8;
}, fltn = function(d, p, t, o) {
  for (var k in d) {
    var val = d[k], n = p + k, op = o;
    if (Array.isArray(val))
      op = mrg(o, val[1]), val = val[0];
    if (val instanceof u8)
      t[n] = [val, op];
    else {
      t[n += "/"] = [new u8(0), op];
      fltn(val, n, t, o);
    }
  }
}, te, td, tds = 0, dutf8 = function(d) {
  for (var r = "", i = 0;; ) {
    var c = d[i++];
    var eb = (c > 127) + (c > 223) + (c > 239);
    if (i + eb > d.length)
      return { s: r, r: slc(d, i - 1) };
    if (!eb)
      r += String.fromCharCode(c);
    else if (eb == 3) {
      c = ((c & 15) << 18 | (d[i++] & 63) << 12 | (d[i++] & 63) << 6 | d[i++] & 63) - 65536, r += String.fromCharCode(55296 | c >> 10, 56320 | c & 1023);
    } else if (eb & 1)
      r += String.fromCharCode((c & 31) << 6 | d[i++] & 63);
    else
      r += String.fromCharCode((c & 15) << 12 | (d[i++] & 63) << 6 | d[i++] & 63);
  }
}, slzh = function(d, b) {
  return b + 30 + b2(d, b + 26) + b2(d, b + 28);
}, zh = function(d, b, z) {
  var fnl = b2(d, b + 28), fn = strFromU8(d.subarray(b + 46, b + 46 + fnl), !(b2(d, b + 8) & 2048)), es = b + 46 + fnl, bs = b4(d, b + 20);
  var _a = z && bs == 4294967295 ? z64e(d, es) : [bs, b4(d, b + 24), b4(d, b + 42)], sc = _a[0], su = _a[1], off = _a[2];
  return [b2(d, b + 10), sc, su, fn, es + b2(d, b + 30) + b2(d, b + 32), off];
}, z64e = function(d, b) {
  for (;b2(d, b) != 1; b += 4 + b2(d, b + 2))
    ;
  return [b8(d, b + 12), b8(d, b + 4), b8(d, b + 20)];
}, exfl = function(ex) {
  var le = 0;
  if (ex) {
    for (var k in ex) {
      var l = ex[k].length;
      if (l > 65535)
        err(9);
      le += l + 4;
    }
  }
  return le;
}, wzh = function(d, b, f, fn, u, c, ce, co) {
  var fl = fn.length, ex = f.extra, col = co && co.length;
  var exl = exfl(ex);
  wbytes(d, b, ce != null ? 33639248 : 67324752), b += 4;
  if (ce != null)
    d[b++] = 20, d[b++] = f.os;
  d[b] = 20, b += 2;
  d[b++] = f.flag << 1 | (c < 0 && 8), d[b++] = u && 8;
  d[b++] = f.compression & 255, d[b++] = f.compression >> 8;
  var dt = new Date(f.mtime == null ? Date.now() : f.mtime), y = dt.getFullYear() - 1980;
  if (y < 0 || y > 119)
    err(10);
  wbytes(d, b, y << 25 | dt.getMonth() + 1 << 21 | dt.getDate() << 16 | dt.getHours() << 11 | dt.getMinutes() << 5 | dt.getSeconds() >> 1), b += 4;
  if (c != -1) {
    wbytes(d, b, f.crc);
    wbytes(d, b + 4, c < 0 ? -c - 2 : c);
    wbytes(d, b + 8, f.size);
  }
  wbytes(d, b + 12, fl);
  wbytes(d, b + 14, exl), b += 16;
  if (ce != null) {
    wbytes(d, b, col);
    wbytes(d, b + 6, f.attrs);
    wbytes(d, b + 10, ce), b += 14;
  }
  d.set(fn, b);
  b += fl;
  if (exl) {
    for (var k in ex) {
      var exf = ex[k], l = exf.length;
      wbytes(d, b, +k);
      wbytes(d, b + 2, l);
      d.set(exf, b + 4), b += 4 + l;
    }
  }
  if (col)
    d.set(co, b), b += col;
  return b;
}, wzf = function(o, b, c, d, e) {
  wbytes(o, b, 101010256);
  wbytes(o, b + 8, c);
  wbytes(o, b + 10, c);
  wbytes(o, b + 12, d);
  wbytes(o, b + 16, e);
};
var init_browser = __esm(() => {
  u8 = Uint8Array;
  u16 = Uint16Array;
  i32 = Int32Array;
  fleb = new u8([0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0, 0, 0, 0]);
  fdeb = new u8([0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13, 0, 0]);
  clim = new u8([16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15]);
  _a = freb(fleb, 2);
  fl = _a.b;
  revfl = _a.r;
  fl[28] = 258, revfl[258] = 28;
  _b = freb(fdeb, 0);
  fd = _b.b;
  revfd = _b.r;
  rev = new u16(32768);
  for (i = 0;i < 32768; ++i) {
    x = (i & 43690) >> 1 | (i & 21845) << 1;
    x = (x & 52428) >> 2 | (x & 13107) << 2;
    x = (x & 61680) >> 4 | (x & 3855) << 4;
    rev[i] = ((x & 65280) >> 8 | (x & 255) << 8) >> 1;
  }
  flt = new u8(288);
  for (i = 0;i < 144; ++i)
    flt[i] = 8;
  for (i = 144;i < 256; ++i)
    flt[i] = 9;
  for (i = 256;i < 280; ++i)
    flt[i] = 7;
  for (i = 280;i < 288; ++i)
    flt[i] = 8;
  fdt = new u8(32);
  for (i = 0;i < 32; ++i)
    fdt[i] = 5;
  flm = /* @__PURE__ */ hMap(flt, 9, 0);
  flrm = /* @__PURE__ */ hMap(flt, 9, 1);
  fdm = /* @__PURE__ */ hMap(fdt, 5, 0);
  fdrm = /* @__PURE__ */ hMap(fdt, 5, 1);
  ec = [
    "unexpected EOF",
    "invalid block type",
    "invalid length/literal",
    "invalid distance",
    "stream finished",
    "no stream handler",
    ,
    "no callback",
    "invalid UTF-8 data",
    "extra field too long",
    "date not in range 1980-2099",
    "filename too long",
    "stream finishing",
    "invalid zip data"
  ];
  deo = /* @__PURE__ */ new i32([65540, 131080, 131088, 131104, 262176, 1048704, 1048832, 2114560, 2117632]);
  et = /* @__PURE__ */ new u8(0);
  crct = /* @__PURE__ */ function() {
    var t = new Int32Array(256);
    for (var i = 0;i < 256; ++i) {
      var c = i, k = 9;
      while (--k)
        c = (c & 1 && -306674912) ^ c >>> 1;
      t[i] = c;
    }
    return t;
  }();
  te = typeof TextEncoder != "undefined" && /* @__PURE__ */ new TextEncoder;
  td = typeof TextDecoder != "undefined" && /* @__PURE__ */ new TextDecoder;
  try {
    td.decode(et, { stream: true });
    tds = 1;
  } catch (e) {}
});

// ../../../packages/spreadsheet-files-core/xlsx.ts
function safeSheetTitle(name) {
  return name.replace(FORBIDDEN, "_").slice(0, MAX_TITLE) || "Sheet";
}
function columnName(index) {
  let name = "";
  for (let n = index + 1;n > 0; n = Math.floor((n - 1) / 26))
    name = String.fromCharCode(65 + (n - 1) % 26) + name;
  return name;
}
function cellXml(value, ref, header) {
  const style = header ? ' s="1"' : "";
  if (value === null || value === undefined || value === "")
    return "";
  if (typeof value === "number" && Number.isFinite(value))
    return `<c r="${ref}"${style}><v>${value}</v></c>`;
  if (typeof value === "boolean")
    return `<c r="${ref}" t="b"${style}><v>${value ? 1 : 0}</v></c>`;
  return `<c r="${ref}" t="inlineStr"${style}><is><t xml:space="preserve">${escapeXml(String(value))}</t></is></c>`;
}
function sheetXml(sheet) {
  const grid = [sheet.columns, ...sheet.rows.map((row) => sheet.columns.map((column) => row[column] ?? null))];
  const rows = grid.map((cells, r) => `<row r="${r + 1}">${cells.map((cell, c) => cellXml(cell, `${columnName(c)}${r + 1}`, r === 0)).join("")}</row>`).join("");
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><sheetData>${rows}</sheetData></worksheet>`;
}
function sheetsToXlsx(sheets) {
  const titles = [];
  for (const sheet of sheets) {
    const base = safeSheetTitle(sheet.name);
    let title = base;
    for (let n = 2;titles.some((t) => t.toLowerCase() === title.toLowerCase()); n += 1)
      title = `${base.slice(0, MAX_TITLE - String(n).length - 1)}_${n}`;
    titles.push(title);
  }
  const ns = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
  const files = {
    "[Content_Types].xml": strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("")}</Types>`),
    "_rels/.rels": strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${ns}/officeDocument" Target="xl/workbook.xml"/></Relationships>`),
    "xl/workbook.xml": strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="${ns}"><sheets>${titles.map((title, i) => `<sheet name="${escapeXml(title)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets></workbook>`),
    "xl/_rels/workbook.xml.rels": strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${ns}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}<Relationship Id="rId${sheets.length + 1}" Type="${ns}/styles" Target="styles.xml"/></Relationships>`),
    "xl/styles.xml": strToU8(STYLES)
  };
  sheets.forEach((sheet, i) => {
    files[`xl/worksheets/sheet${i + 1}.xml`] = strToU8(sheetXml(sheet));
  });
  return zipSync(files);
}
function textOf3(xml) {
  return [...xml.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((match) => decodeXml(match[1] ?? "")).join("");
}
function xlsxToSheets(bytes) {
  const files = unzipSync(bytes);
  const read = (path) => {
    const file = files[path.replace(/^\//, "")];
    return file ? strFromU8(file) : undefined;
  };
  const workbook = read("xl/workbook.xml");
  if (!workbook)
    throw new Error("Not an Excel workbook: xl/workbook.xml is missing");
  const targets = new Map;
  for (const [tag] of (read("xl/_rels/workbook.xml.rels") ?? "").matchAll(/<Relationship\b[^>]*>/g)) {
    const id = attribute(tag, "Id");
    const target = attribute(tag, "Target");
    if (id && target)
      targets.set(id, target.startsWith("/") ? target.slice(1) : `xl/${target}`);
  }
  const shared = [...(read("xl/sharedStrings.xml") ?? "").matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>/g)].map((match) => textOf3(match[1] ?? ""));
  const sheets = [];
  for (const [tag] of workbook.matchAll(/<sheet\b[^>]*>/g)) {
    const name = decodeXml(attribute(tag, "name") ?? "");
    const target = targets.get(attribute(tag, "r:id") ?? "");
    const xml = target ? read(target) : undefined;
    if (!xml)
      continue;
    const grid = [];
    for (const rowMatch of xml.matchAll(/<row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g)) {
      const rowNumber = Number(attribute(rowMatch[1] ?? "", "r") ?? grid.length + 1);
      const cells = [];
      for (const cell of (rowMatch[2] ?? "").matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const attrs = cell[1] ?? "";
        const inner = cell[2] ?? "";
        const column = columnIndex(/^[A-Z]+/.exec(attribute(attrs, "r") ?? "")?.[0] ?? String.fromCharCode(65 + cells.length));
        const type = attribute(attrs, "t") ?? "n";
        const raw = /<v>([\s\S]*?)<\/v>/.exec(inner)?.[1];
        let value = null;
        if (type === "inlineStr")
          value = textOf3(inner);
        else if (raw !== undefined) {
          if (type === "s")
            value = shared[Number(raw)] ?? null;
          else if (type === "str")
            value = decodeXml(raw);
          else if (type === "b")
            value = raw === "1";
          else if (type === "e")
            value = null;
          else
            value = Number.isFinite(Number(raw)) ? Number(raw) : decodeXml(raw);
        }
        while (cells.length < column)
          cells.push(null);
        cells[column] = value;
      }
      while (grid.length < rowNumber - 1)
        grid.push([]);
      grid[rowNumber - 1] = cells;
    }
    sheets.push(rowsToSheet(name, grid));
  }
  return sheets;
}
var XLSX_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", MAX_TITLE = 31, FORBIDDEN, escapeXml = (text) => text.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"), decodeXml = (text) => text.replace(/&(#x[0-9a-fA-F]+|#[0-9]+|lt|gt|amp|quot|apos);/g, (_, entity) => {
  if (entity === "lt")
    return "<";
  if (entity === "gt")
    return ">";
  if (entity === "amp")
    return "&";
  if (entity === "quot")
    return '"';
  if (entity === "apos")
    return "'";
  const code = entity.startsWith("#x") ? parseInt(entity.slice(2), 16) : parseInt(entity.slice(1), 10);
  return Number.isFinite(code) ? String.fromCodePoint(code) : "";
}), columnIndex = (letters) => [...letters].reduce((total, letter) => total * 26 + letter.charCodeAt(0) - 64, 0) - 1, STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs></styleSheet>`, attribute = (tag, name) => new RegExp(`(?:^|\\s)${name}="([^"]*)"`).exec(tag)?.[1];
var init_xlsx = __esm(() => {
  init_browser();
  FORBIDDEN = /[\\/?*[\]:]/g;
});

// ../../../packages/spreadsheet-files-core/text.ts
function decodeText(bytes) {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1252").decode(bytes);
  }
}

// ../../../packages/spreadsheet-files-core/messages.ts
function limited(lines, t) {
  return lines.length > LIMIT ? [...lines.slice(0, LIMIT), t("spreadsheet.more", { count: lines.length - LIMIT })] : lines;
}
function skippedLines(skipped, t) {
  return limited(skipped.map((entry) => entry.property ? t("spreadsheet.skippedProperty", { schema: entry.schema, property: entry.property, reason: entry.reason }) : t("spreadsheet.skippedSchema", { schema: entry.schema, reason: entry.reason })), t);
}
function refusalLines(report, t) {
  const rows = report.rows.filter((row) => row.status === "refused").map((row) => t("spreadsheet.refusedRow", { sheet: row.sheet, line: row.line, name: plain(row.name) || "–", reason: plain(row.reason ?? "") }));
  const errors = report.errors.map((error) => error.sheet ? t("spreadsheet.refusedSheet", { sheet: error.sheet, message: plain(error.message) }) : t("spreadsheet.refusedGeneric", { message: plain(error.message) }));
  return limited([...errors, ...rows], t);
}
function previewMessage(report, t) {
  if (!report.ok)
    return [t("spreadsheet.previewRefused", { refused: report.refused || report.errors.length }), "", ...refusalLines(report, t)].join(`
`);
  if (report.created + report.updated === 0)
    return t("spreadsheet.previewNothing");
  return t("spreadsheet.previewOk", { created: report.created, updated: report.updated, unchanged: report.unchanged });
}
var UUID2, plain = (text) => text.replace(UUID2, "…"), LIMIT = 12;
var init_messages = __esm(() => {
  UUID2 = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;
});

// ../../../packages/spreadsheet-files-core/index.ts
var exports_spreadsheet_files_core = {};
__export(exports_spreadsheet_files_core, {
  XLSX_MIME: () => XLSX_MIME,
  csvToSheet: () => csvToSheet,
  decodeText: () => decodeText,
  parseCsv: () => parseCsv,
  previewMessage: () => previewMessage,
  refusalLines: () => refusalLines,
  rowsToSheet: () => rowsToSheet,
  safeSheetTitle: () => safeSheetTitle,
  sheetToCsv: () => sheetToCsv,
  sheetsToXlsx: () => sheetsToXlsx,
  skippedLines: () => skippedLines,
  writeCsv: () => writeCsv,
  xlsxToSheets: () => xlsxToSheets
});
var init_spreadsheet_files_core = __esm(() => {
  init_csv();
  init_xlsx();
  init_messages();
});

// ../../../node_modules/@scfloworg/core/dist/types.js
var COMMAND_KINDS = ["query", "create", "update", "delete"];
// ../../../node_modules/@scfloworg/core/dist/errors.js
class ModelError extends Error {
  code;
  details;
  constructor(code, message, details) {
    super(message ?? code);
    this.name = "ModelError";
    this.code = code;
    if (details !== undefined)
      this.details = details;
  }
}
function modelError(code, message, details) {
  return new ModelError(code, message, details);
}
// ../../../node_modules/@scfloworg/core/dist/mapTypes.js
var LOCALIZED_MAP_TYPES = new Map([
  ["localized_string", "{language_code: string}"],
  ["localized_markdown", "{language_code: markdown}"]
]);
var TYPE_NAME = /^([A-Za-z_][A-Za-z0-9_]*\.)?[A-Za-z_][A-Za-z0-9_]*$/;
function parseMapType(typeName) {
  const notation = LOCALIZED_MAP_TYPES.get(typeName) ?? typeName.trim();
  if (!notation.startsWith("{"))
    return null;
  if (!notation.endsWith("}")) {
    throw modelError("constraint_violation", `map type "${typeName}" is not closed by "}"`);
  }
  const body = notation.slice(1, -1);
  const colon = body.indexOf(":");
  const key = colon < 0 ? "" : body.slice(0, colon).trim();
  const value = colon < 0 ? "" : body.slice(colon + 1).trim();
  if (!TYPE_NAME.test(key) || !TYPE_NAME.test(value)) {
    throw modelError("constraint_violation", `map type "${typeName}" must be written {K: V}, where K and V are each the name of a scalar type — an array or another map is not supported`);
  }
  return { key, value };
}

// ../../../node_modules/@scfloworg/core/dist/placeholders.js
var FUNCTIONS = {
  now: () => new Date().toISOString(),
  year: (x) => String(new Date(String(x)).getUTCFullYear()),
  month: (x) => String(new Date(String(x)).getUTCMonth() + 1),
  day: (x) => String(new Date(String(x)).getUTCDate()),
  to_display_name: (x) => String(x).split(/[_\s]+/).filter(Boolean).map((word) => word.charAt(0).toUpperCase() + word.slice(1)).join(" ")
};
var PLACEHOLDER_RE = /\$\{([^}]*)\}/g;
var CALL_RE = /^([a-zA-Z_][a-zA-Z0-9_]*)\((.*)\)$/s;
function splitTopLevelArgs(argsStr) {
  if (argsStr.trim() === "")
    return [];
  const args = [];
  let depth = 0;
  let quote = null;
  let current = "";
  for (const ch of argsStr) {
    if (quote) {
      current += ch;
      if (ch === quote)
        quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      current += ch;
    } else if (ch === "(") {
      depth++;
      current += ch;
    } else if (ch === ")") {
      depth--;
      current += ch;
    } else if (ch === "," && depth === 0) {
      args.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  if (current.trim() !== "")
    args.push(current.trim());
  return args;
}
function isArrayIndex(segment) {
  if (segment === "")
    return false;
  const index = Number(segment);
  return Number.isInteger(index) && index >= 0;
}
function resolveSegments(current, segments, fullPath) {
  if (segments.length === 0)
    return current;
  const [segment, ...rest] = segments;
  if (segment === "*") {
    if (!Array.isArray(current)) {
      throw modelError("unknown_reference", `placeholder path "${fullPath}" uses "*" on a non-array value`);
    }
    return current.map((item) => resolveSegments(item, rest, fullPath));
  }
  if (Array.isArray(current)) {
    if (isArrayIndex(segment)) {
      const index = Number(segment);
      if (current[index] === undefined) {
        throw modelError("unknown_reference", `placeholder path "${fullPath}" has no index "${segment}"`);
      }
      return resolveSegments(current[index], rest, fullPath);
    }
    if (current.length === 0) {
      throw modelError("unknown_reference", `placeholder path "${fullPath}" is empty, so "${segment}" has no default (index 0) element to resolve against`);
    }
    return resolveSegments(current[0], segments, fullPath);
  }
  if (current !== null && typeof current === "object") {
    if (!(segment in current)) {
      throw modelError("unknown_reference", `placeholder path "${fullPath}" has no property "${segment}"`);
    }
    return resolveSegments(current[segment], rest, fullPath);
  }
  throw modelError("unknown_reference", `placeholder path "${fullPath}" cannot descend into a scalar`);
}
function resolvePath(context, path) {
  const [head, ...rest] = path;
  if (!(head in context)) {
    throw modelError("unknown_reference", `placeholder references unknown root "${head}"`);
  }
  return resolveSegments(context[head], rest, path.join("."));
}
function evalContent(content, context) {
  const trimmed = content.trim();
  const call = CALL_RE.exec(trimmed);
  if (call) {
    const [, fnName, argsStr] = call;
    const fn = FUNCTIONS[fnName];
    if (!fn) {
      throw modelError("unknown_reference", `unknown placeholder function "${fnName}"`);
    }
    const args = splitTopLevelArgs(argsStr).map((arg) => {
      if (arg.startsWith('"') && arg.endsWith('"') || arg.startsWith("'") && arg.endsWith("'")) {
        return arg.slice(1, -1);
      }
      return evalContent(arg, context);
    });
    return fn(...args);
  }
  return resolvePath(context, trimmed.split("."));
}
function stringifyForInterpolation(value) {
  if (value === null)
    return "";
  if (typeof value === "object")
    return JSON.stringify(value);
  return String(value);
}
function readsClock(content) {
  return /\bnow\s*\(/.test(content);
}
function substitutePlaceholders(value, context, keep) {
  if (typeof value === "string") {
    const wholeMatch = /^\$\{([^}]*)\}$/.exec(value.trim());
    if (wholeMatch) {
      if (keep?.(wholeMatch[1]))
        return value;
      return evalContent(wholeMatch[1], context);
    }
    if (!value.includes("${"))
      return value;
    return value.replace(PLACEHOLDER_RE, (full, inner) => keep?.(inner) ? full : stringifyForInterpolation(evalContent(inner, context)));
  }
  if (Array.isArray(value)) {
    return value.map((item) => substitutePlaceholders(item, context, keep));
  }
  if (value !== null && typeof value === "object") {
    const result = {};
    for (const [k, v] of Object.entries(value)) {
      result[k] = substitutePlaceholders(v, context, keep);
    }
    return result;
  }
  return value;
}

// ../../../node_modules/@scfloworg/core/dist/schema.js
function isEmbedded(schema) {
  return schema.constraints.embedded === true;
}
function isSharedByName(schema) {
  return schema.constraints.shared_by_name === true;
}
function isRoot(schema) {
  return schema.constraints.is_root === true;
}
function keyPropertyName(schema) {
  if (isEmbedded(schema))
    return null;
  return isSharedByName(schema) ? "name" : "id";
}
function findProperty(schema, name) {
  return schema.properties.find((p) => p.name === name);
}
function ownerProperties(schema) {
  return schema.properties.filter((p) => p.constraints.owner === true);
}
var NAME_SEPARATOR = "/";
function hasNameScope(schema) {
  return Array.isArray(schema.constraints.name_scope);
}
function nameScopeOf(schema) {
  return Array.isArray(schema.constraints.name_scope) ? schema.constraints.name_scope : [];
}

// ../../../node_modules/@scfloworg/core/dist/builtins.js
var BASE_SCALAR_TYPES = ["string", "number", "integer", "boolean"];
function isBaseScalarType(name) {
  return BASE_SCALAR_TYPES.includes(name);
}
function baseScalarDefault(base) {
  switch (base) {
    case "string":
      return "";
    case "number":
      return 0;
    case "integer":
      return 0;
    case "boolean":
      return false;
  }
}
function baseScalarNull(base) {
  return base === "boolean" ? true : baseScalarDefault(base);
}
var BUILTIN_SCALAR_TYPES = {
  date: { name: "date", extends: "string", constraints: { pattern: "" } },
  date_time: { name: "date_time", extends: "string", constraints: { pattern: "" } },
  time: { name: "time", extends: "string", constraints: { pattern: "" } },
  identifier: { name: "identifier", extends: "string", constraints: { pattern: "" } },
  email: { name: "email", extends: "string", constraints: { pattern: "" } },
  uuid: { name: "uuid", extends: "string", constraints: { pattern: "" } },
  markdown: { name: "markdown", extends: "string", constraints: { markdown: true } },
  language_code: { name: "language_code", extends: "string", constraints: { pattern: "^[a-z]{2}(-[A-Z]{2})?$" } }
};
var META_SCHEMAS = {
  schema: {
    name: "schema",
    description: "the meta-schema for all schemas",
    content: "",
    extends: null,
    cannot_be_extended: true,
    properties: [
      { name: "name", type: "identifier", default_value: null, null_value: null, constraints: {} },
      { name: "description", type: "markdown", default_value: "", null_value: "", constraints: {} },
      { name: "content", type: "markdown", default_value: "", null_value: "", constraints: { is_content: true } },
      {
        name: "extends",
        type: "schema",
        default_value: null,
        null_value: null,
        constraints: { inverse_name: "extended_by", inverse_is_array: true }
      },
      { name: "cannot_be_extended", type: "boolean", default_value: null, null_value: null, constraints: {} },
      { name: "properties", type: "property", default_value: null, null_value: null, constraints: { is_array: true } },
      {
        name: "constraints",
        type: "constraint_value",
        default_value: null,
        null_value: null,
        constraints: { is_array: true }
      }
    ],
    constraints: { shared_by_name: true, has_description: true, is_root: true }
  },
  scalar_type: {
    name: "scalar_type",
    description: "a named refinement of a base scalar type, built from constraints",
    content: "",
    extends: null,
    cannot_be_extended: false,
    properties: [
      { name: "name", type: "identifier", default_value: null, null_value: null, constraints: {} },
      { name: "extends", type: "scalar_type", default_value: null, null_value: null, constraints: {} },
      {
        name: "constraints",
        type: "constraint_value",
        default_value: null,
        null_value: null,
        constraints: { is_array: true }
      }
    ],
    constraints: { shared_by_name: true, is_root: true }
  },
  dataset: {
    name: "dataset",
    description: "the dataset itself — a singleton",
    content: "",
    extends: null,
    cannot_be_extended: true,
    properties: [
      { name: "name", type: "identifier", default_value: null, null_value: null, constraints: {} },
      { name: "languages", type: "language_code", default_value: null, null_value: null, constraints: { is_array: true } },
      { name: "model_major_version", type: "integer", default_value: null, null_value: null, constraints: {} },
      { name: "model_minor_version", type: "integer", default_value: null, null_value: null, constraints: {} },
      { name: "data_major_version", type: "integer", default_value: null, null_value: null, constraints: {} },
      { name: "data_minor_version", type: "integer", default_value: null, null_value: null, constraints: {} },
      { name: "created_at", type: "date_time", default_value: null, null_value: null, constraints: {} },
      { name: "updated_at", type: "date_time", default_value: null, null_value: null, constraints: {} },
      { name: "model_only", type: "boolean", default_value: null, null_value: null, constraints: {} },
      {
        name: "schemas",
        type: "schema",
        default_value: null,
        null_value: null,
        constraints: { is_array: true, inverse_name: "dataset", inverse_is_array: false }
      },
      {
        name: "scalar_types",
        type: "scalar_type",
        default_value: null,
        null_value: null,
        constraints: { is_array: true, inverse_name: "dataset", inverse_is_array: false }
      }
    ],
    constraints: { shared_by_name: true, has_description: true, is_root: true, singleton: true }
  }
};

// ../../../node_modules/@scfloworg/core/dist/uiAccess.js
var UI_ACCESS_LEVELS = ["hidden", "read_only", "editable"];
function isUiAccess(value) {
  return typeof value === "string" && UI_ACCESS_LEVELS.includes(value);
}
function validateUiAccessConstraints(schemaName, properties, schemaConstraints) {
  if ("ui_access" in schemaConstraints && !isUiAccess(schemaConstraints.ui_access)) {
    throw modelError("constraint_violation", `schema "${schemaName}" has "ui_access" ${JSON.stringify(schemaConstraints.ui_access)}; expected one of ${UI_ACCESS_LEVELS.join(", ")}`);
  }
  for (const prop of properties) {
    if ("ui_access" in prop.constraints && !isUiAccess(prop.constraints.ui_access)) {
      throw modelError("constraint_violation", `property "${prop.name}" on schema "${schemaName}" has "ui_access" ${JSON.stringify(prop.constraints.ui_access)}; expected one of ${UI_ACCESS_LEVELS.join(", ")}`);
    }
  }
}

// ../../../node_modules/@scfloworg/core/dist/ruleDeclarations.js
var IDENTIFIER = /^[A-Za-z_][A-Za-z0-9_]*$/;
var CHECK_KEYS = new Set(["name", "when", "require", "exists", "each", "message"]);
function isMapping(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
function fail(schemaName, message) {
  throw modelError("constraint_violation", `schema "${schemaName}": ${message}`);
}
function readMessage(schemaName, raw, where) {
  if (raw === undefined)
    return {};
  if (typeof raw !== "string" || raw.trim() === "")
    fail(schemaName, `the "message" of ${where} is a non-empty text`);
  return { message: raw };
}
function checksOf(constraints) {
  return Array.isArray(constraints.checks) ? constraints.checks : [];
}
function uniqueGroupsOf(constraints) {
  return Array.isArray(constraints.unique) ? constraints.unique : [];
}
function acyclicGroupsOf(constraints) {
  return Array.isArray(constraints.acyclic) ? constraints.acyclic : [];
}
function readAcyclicGroup(schemaName, raw, i) {
  if (!isMapping(raw))
    fail(schemaName, `acyclic[${i}] must be a mapping`);
  const extra = Object.keys(raw).filter((k) => k !== "name" && k !== "follow" && k !== "message");
  if (extra.length > 0)
    fail(schemaName, `acyclic[${i}] takes "name", "follow" and "message" only`);
  if (typeof raw.name !== "string" || !IDENTIFIER.test(raw.name))
    fail(schemaName, `acyclic[${i}] needs a "name" that is an identifier`);
  const follow = raw.follow;
  const isPath = (p) => typeof p === "string" && p.split(".").every((step) => IDENTIFIER.test(step));
  if (!Array.isArray(follow) || follow.length === 0 || !follow.every(isPath)) {
    fail(schemaName, `the acyclic group "${raw.name}" lists in "follow" paths of relations separated by dots`);
  }
  return { name: raw.name, follow: [...follow], ...readMessage(schemaName, raw.message, `the acyclic group "${raw.name}"`) };
}
function readCheck(schemaName, raw, i) {
  if (!isMapping(raw))
    fail(schemaName, `checks[${i}] must be a mapping`);
  const extra = Object.keys(raw).filter((k) => !CHECK_KEYS.has(k));
  if (extra.length > 0)
    fail(schemaName, `checks[${i}] has ${extra.map((k) => `"${k}"`).join(", ")}, which a check does not take`);
  if (typeof raw.name !== "string" || !IDENTIFIER.test(raw.name))
    fail(schemaName, `checks[${i}] needs a "name" that is an identifier`);
  const where = `the check "${raw.name}"`;
  const hasRequire = raw.require !== undefined && raw.require !== null;
  const hasExists = raw.exists !== undefined && raw.exists !== null;
  if (hasRequire === hasExists)
    fail(schemaName, `${where} has ${hasRequire ? "both" : "neither"} of "require" and "exists"; it takes exactly one`);
  if (raw.each !== undefined && !hasExists)
    fail(schemaName, `${where} has "each", which goes with "exists" only`);
  if (raw.when !== undefined && !isMapping(raw.when))
    fail(schemaName, `the "when" of ${where} must be a filter mapping`);
  if (hasRequire && !isMapping(raw.require))
    fail(schemaName, `the "require" of ${where} must be a filter mapping`);
  const check = { name: raw.name, ...readMessage(schemaName, raw.message, where) };
  if (raw.when !== undefined)
    check.when = raw.when;
  if (hasRequire)
    check.require = raw.require;
  if (hasExists) {
    const exists = raw.exists;
    if (!isMapping(exists) || typeof exists.schema !== "string" || exists.schema === "") {
      fail(schemaName, `the "exists" of ${where} gives a "schema" and the values of "with"`);
    }
    const extraKeys = Object.keys(exists).filter((k) => k !== "schema" && k !== "with");
    if (extraKeys.length > 0)
      fail(schemaName, `the "exists" of ${where} takes "schema" and "with" only`);
    if (exists.with !== undefined && !isMapping(exists.with))
      fail(schemaName, `the "with" of ${where} must be a mapping of property values`);
    check.exists = { schema: exists.schema, with: exists.with ?? {} };
    if (raw.each !== undefined) {
      if (!Array.isArray(raw.each) && typeof raw.each !== "string")
        fail(schemaName, `the "each" of ${where} is a list, or a placeholder giving one`);
      check.each = raw.each;
    }
  }
  return check;
}
function readUniqueGroup(schemaName, raw, i, properties) {
  if (!isMapping(raw))
    fail(schemaName, `unique[${i}] must be a mapping`);
  const extra = Object.keys(raw).filter((k) => k !== "name" && k !== "properties" && k !== "empty_counts" && k !== "message");
  if (extra.length > 0)
    fail(schemaName, `unique[${i}] takes "name", "properties", "empty_counts" and "message" only`);
  if (typeof raw.name !== "string" || !IDENTIFIER.test(raw.name))
    fail(schemaName, `unique[${i}] needs a "name" that is an identifier`);
  const props = raw.properties;
  if (!Array.isArray(props) || props.length === 0 || props.some((p) => typeof p !== "string")) {
    fail(schemaName, `the unique group "${raw.name}" lists its properties by name`);
  }
  for (const name of props) {
    const prop = properties.find((p) => p.name === name);
    if (!prop)
      fail(schemaName, `the unique group "${raw.name}" names "${name}", which is not a direct property of the schema`);
    if (prop.constraints.is_array === true || parseMapType(prop.type) !== null || prop.constraints.__generated === true) {
      fail(schemaName, `the unique group "${raw.name}" names "${name}", which is not a scalar nor a single-valued relation`);
    }
  }
  const group = { name: raw.name, properties: [...props], ...readMessage(schemaName, raw.message, `the unique group "${raw.name}"`) };
  if (raw.empty_counts !== undefined) {
    const counted = raw.empty_counts;
    if (!Array.isArray(counted) || counted.length === 0 || counted.some((p) => typeof p !== "string")) {
      fail(schemaName, `the "empty_counts" of the unique group "${raw.name}" lists relations of the group`);
    }
    for (const name of counted) {
      if (!group.properties.includes(name))
        fail(schemaName, `the unique group "${raw.name}" counts the null of "${name}", which is not one of its properties`);
    }
    group.empty_counts = [...counted];
  }
  return group;
}
function processRuleDeclarations(schemaName, own, parent, properties) {
  if (own.checks !== undefined && !Array.isArray(own.checks))
    fail(schemaName, `"checks" is a list of named rules`);
  if (own.unique !== undefined && !Array.isArray(own.unique))
    fail(schemaName, `"unique" is a list of named groups`);
  if (own.acyclic !== undefined && !Array.isArray(own.acyclic))
    fail(schemaName, `"acyclic" is a list of named groups`);
  const ownChecks = (own.checks ?? []).map((c, i) => readCheck(schemaName, c, i));
  const ownGroups = (own.unique ?? []).map((g, i) => readUniqueGroup(schemaName, g, i, properties));
  const ownAcyclic = (own.acyclic ?? []).map((g, i) => readAcyclicGroup(schemaName, g, i));
  const acyclic = [...acyclicGroupsOf(parent ?? {}), ...ownAcyclic];
  const checks = [...checksOf(parent ?? {}), ...ownChecks];
  const unique = [...uniqueGroupsOf(parent ?? {}), ...ownGroups];
  const names = new Set;
  for (const rule of [...checks, ...unique, ...acyclic]) {
    if (names.has(rule.name))
      fail(schemaName, `the rule "${rule.name}" is declared twice`);
    names.add(rule.name);
  }
  for (const prop of properties) {
    if (prop.constraints.set_once === true) {
      if (prop.constraints.constant === true)
        fail(schemaName, `"${prop.name}" is both set_once and constant`);
      if (prop.constraints.is_array === true || parseMapType(prop.type) !== null)
        fail(schemaName, `"${prop.name}" is set_once, which an array or a map cannot be`);
    }
    if (prop.constraints.acyclic === true && prop.constraints.is_array === true) {
      fail(schemaName, `"${prop.name}" is acyclic, which only a single-valued relation can be`);
    }
  }
  const out = {};
  if (acyclic.length > 0)
    out.acyclic = acyclic;
  if (checks.length > 0)
    out.checks = checks;
  if (unique.length > 0)
    out.unique = unique;
  return out;
}

// ../../../node_modules/@scfloworg/core/dist/nameScope.js
function validateNameScopeDeclaration(schemaName, properties, constraints, own, parent) {
  if (constraints.name_scope === undefined)
    return;
  const fail = (message) => {
    throw modelError("constraint_violation", `schema "${schemaName}": ${message}`);
  };
  const scope = constraints.name_scope;
  if (!Array.isArray(scope) || scope.some((r) => typeof r !== "string"))
    fail(`"name_scope" is a list of the names of relations; an empty list means the scope is the dataset`);
  const relations = scope;
  if (new Set(relations).size !== relations.length)
    fail(`"name_scope" names a relation twice`);
  for (const other of ["shared_by_name", "embedded", "facet_of"]) {
    if (constraints[other] !== undefined && constraints[other] !== false)
      fail(`"name_scope" is incompatible with "${other}"`);
  }
  if (parent && Array.isArray(parent.constraints.name_scope) && own.name_scope !== undefined && JSON.stringify(own.name_scope) !== JSON.stringify(parent.constraints.name_scope)) {
    fail(`"name_scope" is inherited from "${parent.name}" and cannot be changed by a schema extending it`);
  }
  const name = properties.find((p) => p.name === "name");
  if (!name)
    fail(`"name_scope" implies a property "name" of type string or localized_string, which the schema does not declare`);
  if (name && name.type !== "string" && name.type !== "localized_string")
    fail(`"name_scope" implies a property "name" of type string or localized_string, not "${name.type}"`);
}
function assertValidName(schemaName, name) {
  const texts = typeof name === "string" ? [name] : name !== null && typeof name === "object" && !Array.isArray(name) ? Object.values(name) : [];
  if (texts.length === 0 || texts.some((t) => typeof t !== "string" || t.trim() === "")) {
    throw modelError("constraint_violation", `"name" is mandatory and not empty on "${schemaName}"`);
  }
  for (const text of texts) {
    if (text.includes(NAME_SEPARATOR)) {
      throw modelError("constraint_violation", `the name ${JSON.stringify(text)} of "${schemaName}" contains "${NAME_SEPARATOR}", which separates the parts of a qualified name; write the name without it`);
    }
  }
}
function refuseSharedByNameOutsideMetaModel(schema) {
  if (schema.constraints.shared_by_name !== undefined && schema.constraints.shared_by_name !== false) {
    throw modelError("constraint_violation", `schema "${schema.name}" is shared_by_name, which only the schemas of the meta-model are; declare "name_scope" to refer to its instances by name, or refer to them by id`);
  }
  return schema;
}

// ../../../node_modules/@scfloworg/core/dist/schemaProcessing.js
var SCHEMA_META_PROPS = new Set(["name", "description", "content", "extends", "cannot_be_extended", "properties", "constraints"]);
var PROPERTY_META_PROPS = new Set(["name", "type", "default_value", "null_value", "constraints"]);
var SCALAR_TYPE_META_PROPS = new Set(["name", "extends", "constraints"]);
function asObject(value, what) {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    throw modelError("constraint_violation", `${what} must be an object`);
  }
  return value;
}
function collectConstraints(raw, declared, base = {}) {
  const constraints = { ...base };
  for (const [key, value] of Object.entries(raw)) {
    if (declared.has(key))
      continue;
    constraints[key] = value === null || value === undefined ? true : value;
  }
  if (raw.constraints && typeof raw.constraints === "object" && !Array.isArray(raw.constraints)) {
    Object.assign(constraints, raw.constraints);
  } else if (Array.isArray(raw.constraints)) {
    for (const entry of raw.constraints) {
      if (entry && typeof entry === "object" && !Array.isArray(entry) && "name" in entry) {
        const e = entry;
        constraints[String(e.name)] = "value" in e ? e.value : true;
      }
    }
  }
  return constraints;
}
function parseTypeSugar(type) {
  const trimmed = type.trim();
  if (trimmed.startsWith("[") && trimmed.endsWith("]")) {
    return { type: trimmed.slice(1, -1).trim(), isArray: true };
  }
  return { type: trimmed, isArray: false };
}
function normalizeValueField(propName, field, value) {
  if (value === null)
    return null;
  if (typeof value === "string")
    return value;
  if (typeof value === "number" || typeof value === "boolean")
    return String(value);
  throw modelError("constraint_violation", `property "${propName}"'s \`${field}\` must be a string, number, boolean, or null`);
}
function normalizeDefaultValue(propName, value) {
  if (Array.isArray(value))
    return value;
  if (value !== null && typeof value === "object")
    return value;
  return normalizeValueField(propName, "default_value", value);
}
function processPropertyDescription(raw, inherited) {
  const obj = asObject(raw, "a property description");
  if (typeof obj.name !== "string" || !obj.name) {
    throw modelError("constraint_violation", "a property description requires a string `name`");
  }
  const declaresType = obj.type !== undefined && obj.type !== null;
  if (declaresType ? typeof obj.type !== "string" || !obj.type : !inherited) {
    throw modelError("constraint_violation", `property "${obj.name}" requires a string \`type\``);
  }
  const { type, isArray } = declaresType ? parseTypeSugar(obj.type) : { type: inherited.type, isArray: false };
  if (inherited && type !== inherited.type) {
    throw modelError("property_type_change", `property "${obj.name}" overrides an inherited property but retypes it from "${inherited.type}" to "${type}"`);
  }
  const constraints = collectConstraints(obj, PROPERTY_META_PROPS);
  if (isArray)
    constraints.is_array = true;
  if (constraints.is_set === true || constraints.is_unique === true)
    constraints.is_array = true;
  return {
    name: obj.name,
    type,
    default_value: "default_value" in obj ? normalizeDefaultValue(obj.name, obj.default_value) : inherited?.default_value ?? null,
    null_value: "null_value" in obj ? normalizeValueField(obj.name, "null_value", obj.null_value) : inherited?.null_value ?? null,
    constraints: inherited ? { ...inherited.constraints, ...constraints } : constraints
  };
}
function checkExtendsCycle(childName, parent, resolve) {
  let current = parent.extends;
  while (current) {
    if (current === childName) {
      throw modelError("extends_cycle", `"${childName}" extends itself through "${parent.name}"`);
    }
    const next = resolve(current);
    current = next ? next.extends : null;
  }
}
function processSchemaDescription(raw, ctx) {
  const obj = asObject(raw, "a schema description");
  if (typeof obj.name !== "string" || !obj.name) {
    throw modelError("constraint_violation", "a schema description requires a string `name`");
  }
  const ownConstraints = collectConstraints(obj, SCHEMA_META_PROPS);
  const extendsName = typeof obj.extends === "string" ? obj.extends : null;
  let parent;
  if (extendsName) {
    parent = ctx.resolveSchema(extendsName);
    if (!parent) {
      throw modelError("unknown_extends_target", `schema "${obj.name}" extends unknown schema "${extendsName}"`);
    }
    checkExtendsCycle(obj.name, parent, ctx.resolveSchema);
  }
  const inherited = new Map((parent?.properties ?? []).map((p) => [p.name, p]));
  const ownPropertiesRaw = Array.isArray(obj.properties) ? obj.properties : [];
  const seen = new Set;
  const ownProperties = ownPropertiesRaw.map((p) => {
    const declaredName = p !== null && typeof p === "object" && !Array.isArray(p) ? p.name : undefined;
    const overridden = typeof declaredName === "string" ? inherited.get(declaredName) : undefined;
    const normalized = processPropertyDescription(p, overridden);
    if (seen.has(normalized.name)) {
      throw modelError("duplicate_property_name", `schema "${obj.name}" declares "${normalized.name}" twice`);
    }
    seen.add(normalized.name);
    return normalized;
  });
  let properties = ownProperties;
  let constraints = ownConstraints;
  if (parent) {
    const merged = new Map;
    for (const p of parent.properties)
      merged.set(p.name, p);
    for (const p of ownProperties)
      merged.set(p.name, p);
    properties = [...merged.values()];
    constraints = { ...parent.constraints, ...ownConstraints };
    for (const own of ["crud", "abstract"])
      if (!(own in ownConstraints))
        delete constraints[own];
  }
  const rules = processRuleDeclarations(obj.name, ownConstraints, parent?.constraints, properties);
  delete constraints.checks;
  delete constraints.unique;
  delete constraints.acyclic;
  Object.assign(constraints, rules);
  validatePropertyRoles(obj.name, properties, ctx);
  validateSetProperties(obj.name, properties, ctx);
  validateUniqueProperties(obj.name, properties, ctx);
  validateRelationsAreSingleValued(obj.name, properties, ctx);
  validateMapProperties(obj.name, properties, ctx);
  validateObservableConstraint(obj.name, constraints);
  validateObservablePropertyConstraints(obj.name, properties, constraints, ctx);
  validateOnDeleteConstraints(obj.name, properties, ctx);
  validateUiAccessConstraints(obj.name, properties, constraints);
  validateFacetSchema(obj.name, properties, constraints, parent, ctx);
  validateNameScopeDeclaration(obj.name, properties, constraints, ownConstraints, parent);
  return {
    name: obj.name,
    description: typeof obj.description === "string" ? obj.description : "",
    content: typeof obj.content === "string" ? obj.content : "",
    extends: extendsName,
    cannot_be_extended: obj.cannot_be_extended === true,
    properties,
    constraints
  };
}
function processScalarTypeDescription(raw, resolveScalarType) {
  const obj = asObject(raw, "a scalar_type description");
  if (typeof obj.name !== "string" || !obj.name) {
    throw modelError("constraint_violation", "a scalar_type description requires a string `name`");
  }
  const ownConstraints = collectConstraints(obj, SCALAR_TYPE_META_PROPS);
  const extendsName = typeof obj.extends === "string" ? obj.extends : null;
  let constraints = ownConstraints;
  if (extendsName && !isBaseScalarType(extendsName)) {
    const parent = resolveScalarType(extendsName);
    if (!parent) {
      throw modelError("unknown_extends_target", `scalar_type "${obj.name}" extends unknown scalar type "${extendsName}"`);
    }
    checkExtendsCycle(obj.name, parent, resolveScalarType);
    constraints = { ...parent.constraints, ...ownConstraints };
  }
  return { name: obj.name, extends: extendsName, constraints };
}
function resolveType(typeName, ctx) {
  const mapParts = parseMapType(typeName);
  if (mapParts) {
    const key = resolveType(mapParts.key, ctx);
    const value = resolveType(mapParts.value, ctx);
    if (key.kind !== "scalar" || key.base !== "string") {
      throw modelError("constraint_violation", `the key type "${mapParts.key}" of map type "${typeName}" must be a string-based scalar type`);
    }
    if (value.kind !== "scalar") {
      throw modelError("constraint_violation", `the value type "${mapParts.value}" of map type "${typeName}" must be a scalar type`);
    }
    return { kind: "map", key, value };
  }
  if (isBaseScalarType(typeName)) {
    return { kind: "scalar", base: typeName, constraints: {} };
  }
  const builtins = ctx.builtinScalarTypes !== false;
  const builtin = builtins ? BUILTIN_SCALAR_TYPES[typeName] : undefined;
  const scalarType = ctx.resolveScalarType(typeName) ?? builtin;
  if (scalarType) {
    let constraints = {};
    let current = scalarType;
    const chain = [];
    while (current) {
      chain.unshift(current);
      if (!current.extends)
        break;
      if (isBaseScalarType(current.extends)) {
        for (const st of chain)
          constraints = { ...constraints, ...st.constraints };
        return { kind: "scalar", base: current.extends, constraints };
      }
      current = (builtins ? BUILTIN_SCALAR_TYPES[current.extends] : undefined) ?? ctx.resolveScalarType(current.extends);
    }
    for (const st of chain)
      constraints = { ...constraints, ...st.constraints };
    return { kind: "scalar", base: "string", constraints };
  }
  const schema = ctx.resolveSchema(typeName);
  if (schema) {
    return { kind: "relation", schema };
  }
  throw modelError("unknown_scalar_type", `"${typeName}" is neither a known scalar type nor a schema`);
}
function scalarDefaultValue(resolved) {
  return baseScalarDefault(resolved.base);
}
function scalarNullValue(resolved) {
  return baseScalarNull(resolved.base);
}
var ROLE_CONSTRAINTS = {
  is_content: "content",
  is_folder: "folder"
};
function validatePropertyRoles(schemaName, properties, ctx) {
  for (const [constraintName, role] of Object.entries(ROLE_CONSTRAINTS)) {
    const carriers = properties.filter((p) => p.constraints[constraintName] === true);
    if (carriers.length > 1) {
      throw modelError("constraint_violation", `schema "${schemaName}" has more than one "${constraintName}" property (${carriers.map((p) => p.name).join(", ")}) — at most one is allowed`);
    }
    if (carriers.length === 0)
      continue;
    const prop = carriers[0];
    if (prop.constraints.is_array === true) {
      throw modelError("constraint_violation", `"${prop.name}" on schema "${schemaName}" carries "${constraintName}" but is an array — a single instance has only one ${role}`);
    }
    const resolved = resolveType(prop.type, ctx);
    if (role === "content") {
      const ok = resolved.kind === "scalar" && resolved.base === "string" && resolved.constraints.markdown === true;
      if (!ok) {
        throw modelError("constraint_violation", `"${prop.name}" on schema "${schemaName}" has "is_content" but its type ("${prop.type}") does not resolve to "markdown"`);
      }
    } else if (role === "folder") {
      const ok = resolved.kind === "scalar" && resolved.base === "string";
      if (!ok) {
        throw modelError("constraint_violation", `"${prop.name}" on schema "${schemaName}" has "is_folder" but its type ("${prop.type}") does not resolve to a string-based scalar type`);
      }
    }
  }
}
function validateRelationsAreSingleValued(schemaName, properties, ctx) {
  for (const prop of properties) {
    if (prop.constraints.is_array !== true)
      continue;
    if (prop.constraints.__generated === true)
      continue;
    const resolved = resolveType(prop.type, ctx);
    if (resolved.kind === "relation") {
      throw modelError("constraint_violation", `"${prop.name}" on schema "${schemaName}" is a relation but has "is_array" — a directly declared relation is always single-valued`);
    }
  }
}
function validateObservableConstraint(schemaName, constraints) {
  if (constraints.observable === true && constraints.embedded === true) {
    throw modelError("constraint_violation", `schema "${schemaName}" has both "observable" and "embedded" — an embedded instance has no key and cannot be tracked in observable deltas`);
  }
}
function validateObservablePropertyConstraints(schemaName, properties, schemaConstraints, ctx) {
  const schemaIsObservable = schemaConstraints.observable === true;
  for (const prop of properties) {
    if (prop.constraints.observable !== true)
      continue;
    if (!schemaIsObservable) {
      throw modelError("constraint_violation", `property "${prop.name}" on schema "${schemaName}" has "observable" but the schema itself is not observable — property-level observable requires schema-level observable`);
    }
    const resolved = resolveType(prop.type, ctx);
    if (resolved.kind !== "relation") {
      throw modelError("constraint_violation", `property "${prop.name}" on schema "${schemaName}" has "observable" but is not a relation — property-level observable is only valid on relation properties`);
    }
  }
}
function derivePropertyRoles(schema) {
  const roles = {};
  for (const prop of schema.properties) {
    for (const [constraintName, role] of Object.entries(ROLE_CONSTRAINTS)) {
      if (prop.constraints[constraintName] === true)
        roles[role] = prop.name;
    }
  }
  return roles;
}
var NO_ROLES = Object.freeze({});
var SCHEMA_ROLES = Object.freeze(derivePropertyRoles(META_SCHEMAS.schema));
var ON_DELETE_VALUES = ["restrict", "cascade", "set_null", "confirm"];
function validateOnDeleteConstraints(schemaName, properties, ctx) {
  for (const prop of properties) {
    const value = prop.constraints.on_delete;
    if (value === undefined || prop.constraints.__generated === true)
      continue;
    if (typeof value !== "string" || !ON_DELETE_VALUES.includes(value)) {
      throw modelError("constraint_violation", `"${prop.name}" on schema "${schemaName}" has an "on_delete" that is not one of ${ON_DELETE_VALUES.join(", ")}`);
    }
    if (resolveType(prop.type, ctx).kind !== "relation") {
      throw modelError("constraint_violation", `"${prop.name}" on schema "${schemaName}" has "on_delete" but is not a relation`);
    }
    if (prop.constraints.owner === true && value !== "confirm") {
      throw modelError("constraint_violation", `"${prop.name}" on schema "${schemaName}" has "on_delete: ${value}" but is an owner relation — its owner already removes the instance with it, and only "confirm" asks for consent on an owner relation`);
    }
    if (value === "set_null" && prop.constraints.mandatory === true) {
      throw modelError("constraint_violation", `"${prop.name}" on schema "${schemaName}" is "mandatory" and cannot be "on_delete: set_null"`);
    }
  }
}
function validateSetProperties(schemaName, properties, ctx) {
  for (const prop of properties) {
    if (prop.constraints.is_set !== true || prop.constraints.__generated === true)
      continue;
    const resolved = resolveType(prop.type, ctx);
    if (resolved.kind !== "scalar") {
      throw modelError("constraint_violation", `"${prop.name}" on schema "${schemaName}" has "is_set" but is a ${resolved.kind} — a set holds values of an enum scalar type`);
    }
    if (!Array.isArray({ ...resolved.constraints, ...prop.constraints }.enum)) {
      throw modelError("constraint_violation", `"${prop.name}" on schema "${schemaName}" has "is_set" but its type ("${prop.type}") has no "enum" — a set holds values of an enum scalar type`);
    }
  }
}
function validateUniqueProperties(schemaName, properties, ctx) {
  for (const prop of properties) {
    if (prop.constraints.is_unique !== true || prop.constraints.__generated === true)
      continue;
    const resolved = resolveType(prop.type, ctx);
    if (resolved.kind !== "scalar") {
      throw modelError("constraint_violation", `"${prop.name}" on schema "${schemaName}" has "is_unique" but is a ${resolved.kind} — a unique array holds scalar values`);
    }
  }
}
function validateMapProperties(schemaName, properties, ctx) {
  for (const prop of properties) {
    const isMap = parseMapType(prop.type) !== null;
    if (Array.isArray(prop.default_value) && (isMap || prop.constraints.is_array !== true)) {
      throw modelError("constraint_violation", `"${prop.name}" on schema "${schemaName}" has a list as "default_value" but is not an array`);
    }
    if (isPlainMapping(prop.default_value) && !isMap) {
      throw modelError("constraint_violation", `"${prop.name}" on schema "${schemaName}" has a mapping as "default_value" but is not a map`);
    }
    if (!isMap)
      continue;
    resolveType(prop.type, ctx);
    if (prop.constraints.is_array === true) {
      throw modelError("constraint_violation", `"${prop.name}" on schema "${schemaName}" is a map but has "is_array" — a map is single-valued`);
    }
    if (prop.null_value !== null) {
      throw modelError("constraint_violation", `"${prop.name}" on schema "${schemaName}" is a map and takes no "null_value" — its null value is {}`);
    }
    if (typeof prop.default_value === "string" && !/^\$\{[^}]*\}$/.test(prop.default_value.trim())) {
      throw modelError("constraint_violation", `"${prop.name}" on schema "${schemaName}" is a map: its "default_value" is a mapping, or one placeholder giving one`);
    }
  }
}
function isPlainMapping(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

// ../../../node_modules/@scfloworg/core/dist/facets.js
var FACET_TAG = "__facet";
function isOwnProperty(prop) {
  return facetOfProperty(prop) === undefined;
}
function facetOfProperty(prop) {
  const tag = prop.constraints[FACET_TAG];
  return typeof tag === "string" ? tag : undefined;
}
function facetTargetOf(schema) {
  const target = schema.constraints.facet_of;
  return typeof target === "string" ? target : undefined;
}
function isFacet(schema) {
  return facetTargetOf(schema) !== undefined;
}
function namespaceOfName(name) {
  const dot = name.indexOf(".");
  return dot < 0 ? undefined : name.slice(0, dot);
}
function qualifiedNamespacesOf(schema) {
  const found = [];
  for (const prop of schema.properties) {
    const ns = namespaceOfName(prop.name);
    if (ns !== undefined && !found.includes(ns))
      found.push(ns);
  }
  return found;
}
function facetNamesOf(schema) {
  const names = [];
  for (const prop of schema.properties) {
    const facet = facetOfProperty(prop);
    if (facet !== undefined && !names.includes(facet))
      names.push(facet);
  }
  return names;
}
function generatedInverseName(declaringName, prop) {
  const inverse = prop.constraints.inverse_name;
  const declaringNs = namespaceOfName(declaringName);
  return declaringNs !== undefined && declaringNs !== namespaceOfName(prop.type) ? `${declaringNs}.${inverse}` : inverse;
}
function resolvePathSegment(schema, path, i) {
  const own = findProperty(schema, path[i]);
  if (own || i + 1 >= path.length)
    return { prop: own, name: path[i], consumed: 1 };
  const name = `${path[i]}.${path[i + 1]}`;
  const qualified = findProperty(schema, name);
  return qualified ? { prop: qualified, name, consumed: 2 } : { prop: undefined, name: path[i], consumed: 1 };
}
var FORBIDDEN_ON_FACET = ["shared_by_name", "embedded", "is_root"];
function validateFacetSchema(schemaName, properties, constraints, parent, ctx) {
  const fail = (message) => {
    throw modelError("constraint_violation", `facet "${schemaName}" ${message}`);
  };
  if (parent && isFacet(parent)) {
    throw modelError("constraint_violation", `schema "${schemaName}" extends "${parent.name}", a facet — a facet takes no part in extends`);
  }
  const facetOf = constraints.facet_of;
  if (facetOf === undefined)
    return;
  if (typeof facetOf !== "string" || facetOf === "")
    fail(`must name its target schema in "facet_of"`);
  if (parent)
    fail(`extends "${parent.name}" — a facet takes no part in extends`);
  for (const constraint of FORBIDDEN_ON_FACET) {
    if (constraints[constraint] === true)
      fail(`cannot be "${constraint}" — its instances have the key of the instance of its target`);
  }
  for (const prop of properties) {
    if (prop.name === "name")
      fail(`has a "name" property — its instances have no key of their own`);
    if (prop.constraints.owner === true || prop.constraints.owns === true || typeof prop.constraints.inverse_name === "string") {
      fail(`has "${prop.name}" with "owner", "owns" or "inverse_name"`);
    }
    if (prop.constraints.mandatory === true && isRelationProperty(prop, ctx))
      fail(`has "${prop.name}", a mandatory relation — a value of a facet is optional`);
  }
  const target = ctx.resolveSchema(facetOf);
  if (!target)
    throw modelError("unknown_extends_target", `facet "${schemaName}" is a facet of unknown schema "${facetOf}"`);
  if (isFacet(target))
    fail(`is a facet of "${target.name}", which is itself a facet`);
  if (target.constraints.embedded === true)
    fail(`is a facet of "${target.name}", which is embedded and has no key to share`);
}
function isRelationProperty(prop, ctx) {
  if (parseMapType(prop.type) !== null)
    return false;
  try {
    return resolveType(prop.type, ctx).kind === "relation";
  } catch {
    return false;
  }
}
function withExtenders(schemas, name) {
  const found = [name];
  for (let i = 0;i < found.length; i++) {
    for (const s of schemas.values())
      if (s.extends === found[i] && !found.includes(s.name))
        found.push(s.name);
  }
  return found;
}
function assembleFacets(schemas) {
  for (const schema of schemas.values()) {
    for (const prop of schema.properties) {
      const target = schemas.get(prop.type);
      if (target && isFacet(target)) {
        throw modelError("constraint_violation", `"${schema.name}.${prop.name}" targets "${target.name}", a facet — a facet is reached only through its target`);
      }
    }
  }
  for (const facet of [...schemas.values()]) {
    const targetName = facetTargetOf(facet);
    if (targetName === undefined)
      continue;
    const namespace = namespaceOfName(facet.name);
    if (namespace === undefined)
      throw modelError("constraint_violation", `facet "${facet.name}" belongs to no module`);
    const added = facet.properties.map((p) => ({ ...p, name: `${namespace}.${p.name}`, constraints: { ...p.constraints, [FACET_TAG]: facet.name } }));
    for (const holderName of withExtenders(schemas, targetName)) {
      const holder = schemas.get(holderName);
      for (const prop of added) {
        if (findProperty(holder, prop.name)) {
          throw modelError("constraint_violation", `"${prop.name}" of facet "${facet.name}" is already a property of "${holder.name}"`);
        }
      }
      schemas.set(holderName, { ...holder, properties: [...holder.properties, ...added] });
    }
  }
  for (const schema of schemas.values()) {
    for (const ns of qualifiedNamespacesOf(schema)) {
      if (findProperty(schema, ns)) {
        throw modelError("constraint_violation", `"${schema.name}" has a property "${ns}", named like the namespace of its facets`);
      }
    }
  }
}
function isMapping2(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
function flattenQualified(schema, item) {
  const namespaces = qualifiedNamespacesOf(schema);
  if (namespaces.length === 0)
    return item;
  const flat = {};
  for (const [key, value] of Object.entries(item)) {
    if (!namespaces.includes(key)) {
      flat[key] = value;
      continue;
    }
    if (!isMapping2(value)) {
      throw modelError("constraint_violation", `"${key}" on "${schema.name}" is a namespace and takes a mapping of its properties`);
    }
    for (const [name, inner] of Object.entries(value)) {
      const qualified = `${key}.${name}`;
      if (!findProperty(schema, qualified))
        throw modelError("unknown_property", `"${qualified}" is not a property of "${schema.name}"`);
      flat[qualified] = inner;
    }
  }
  return flat;
}
function nestQualified(value) {
  if (!isMapping2(value) || !Object.keys(value).some((k) => k.includes(".")))
    return value;
  const nested = {};
  for (const [key, inner] of Object.entries(value)) {
    const ns = namespaceOfName(key);
    if (ns === undefined) {
      nested[key] = inner;
      continue;
    }
    const group = isMapping2(nested[ns]) ? nested[ns] : nested[ns] = {};
    group[key.slice(ns.length + 1)] = inner;
  }
  return nested;
}
function copy(value) {
  return JSON.parse(JSON.stringify(value));
}
function defaultOf(prop, ctx, instance) {
  if (prop.default_value === null)
    return;
  let resolved;
  try {
    resolved = resolveType(prop.type, ctx);
  } catch {
    return;
  }
  if (resolved.kind !== "scalar")
    return;
  const raw = substitutePlaceholders(prop.default_value, { this: instance });
  if (raw === null)
    return;
  if (prop.constraints.is_array === true)
    return;
  switch (resolved.base) {
    case "number":
      return Number(raw);
    case "integer":
      return Math.trunc(Number(raw));
    case "boolean":
      return raw === true || raw === "true";
    default:
      return typeof raw === "string" ? raw : String(raw);
  }
}
async function mergeFacetValues(impl, rest, ctx, schema, key, instance) {
  for (const facetName of facetNamesOf(schema)) {
    const facet = ctx.resolveSchema(facetName);
    const stored = facet ? await impl.getInstance(rest, facetName, key, derivePropertyRoles(facet)) : null;
    const values = isMapping2(stored) ? stored : {};
    for (const prop of schema.properties) {
      if (facetOfProperty(prop) !== facetName)
        continue;
      const short = prop.name.slice(prop.name.indexOf(".") + 1);
      const value = values[short];
      if (value !== undefined && value !== null)
        instance[prop.name] = copy(value);
      else {
        delete instance[prop.name];
        const fallback = defaultOf(prop, ctx, instance);
        if (fallback !== undefined)
          instance[prop.name] = fallback;
      }
    }
  }
  return instance;
}
async function writeFacetValues(impl, rest, ctx, schema, key, changes) {
  const byFacet = new Map;
  for (const [name, value] of Object.entries(changes)) {
    const prop = findProperty(schema, name);
    const facetName = prop ? facetOfProperty(prop) : undefined;
    if (!facetName)
      continue;
    const list = byFacet.get(facetName) ?? [];
    list.push([name.slice(name.indexOf(".") + 1), value]);
    byFacet.set(facetName, list);
  }
  for (const [facetName, entries] of byFacet) {
    const facet = ctx.resolveSchema(facetName);
    if (!facet)
      continue;
    const roles = derivePropertyRoles(facet);
    const stored = await impl.getInstance(rest, facetName, key, roles);
    const values = isMapping2(stored) ? { ...stored } : {};
    const keyProp = keyPropertyName(facet) ?? "id";
    delete values[keyProp];
    for (const [short, value] of entries) {
      if (value === null || value === undefined)
        delete values[short];
      else
        values[short] = copy(value);
    }
    for (const [short, value] of Object.entries(values))
      if (value === null)
        delete values[short];
    if (Object.keys(values).length === 0) {
      if (stored !== null)
        await impl.deleteInstance(rest, facetName, key);
    } else {
      await impl.putInstance(rest, facetName, key, { [keyProp]: key, ...values }, roles);
    }
  }
}
async function deleteFacetInstances(impl, rest, ctx, schema, key) {
  for (const facetName of facetNamesOf(schema)) {
    const facet = ctx.resolveSchema(facetName);
    if (!facet)
      continue;
    if (await impl.getInstance(rest, facetName, key, derivePropertyRoles(facet)) !== null)
      await impl.deleteInstance(rest, facetName, key);
  }
}

// ../../../node_modules/@scfloworg/core/dist/languages.js
var LANGUAGE_CODE = /^[a-z]{2}(-[A-Z]{2})?$/;
function validateLanguages(value) {
  if (!Array.isArray(value))
    throw modelError("constraint_violation", `"languages" must be an array of language codes`);
  const seen = new Set;
  for (const item of value) {
    if (typeof item !== "string" || !LANGUAGE_CODE.test(item)) {
      throw modelError("constraint_violation", `"languages" holds "${String(item)}", which is not a language_code`);
    }
    if (seen.has(item))
      throw modelError("constraint_violation", `"languages" lists "${item}" twice`);
    seen.add(item);
  }
  return [...value];
}
function languagesOf(dataset) {
  return Array.isArray(dataset?.languages) ? dataset.languages : [];
}
function resolveLocalizedText(text, languages, preferred) {
  if (!text)
    return;
  const pick = (language) => {
    if (!language)
      return;
    if (Object.prototype.hasOwnProperty.call(text, language))
      return text[language];
    const base = language.split("-")[0];
    return base !== language && Object.prototype.hasOwnProperty.call(text, base) ? text[base] : undefined;
  };
  return pick(preferred) ?? pick(languages[0]);
}

// ../../../node_modules/@scfloworg/core/dist/instances.js
async function getInstanceOfFamily(impl, rest, ctx, schema, key) {
  const direct = await impl.getInstance(rest, schema.name, key, derivePropertyRoles(schema));
  if (direct !== null)
    return direct;
  for (const candidate of ctx.extendingSchemas?.(schema.name) ?? []) {
    if (candidate.name === schema.name)
      continue;
    const found = await impl.getInstance(rest, candidate.name, key, derivePropertyRoles(candidate));
    if (found !== null)
      return found;
  }
  return null;
}

// ../../../node_modules/@scfloworg/core/dist/derivedRelation.js
function isDerivedRelation(prop) {
  return typeof prop.constraints.chain_root === "string";
}
async function chainRoot(impl, rest, ctx, schema, instance, prop) {
  const followed = findProperty(schema, prop.constraints.chain_root);
  const keyName = keyPropertyName(schema);
  let current = instance;
  let currentKey = keyName !== null && typeof current[keyName] === "string" ? current[keyName] : "";
  if (followed === undefined)
    return currentKey;
  const target = resolveType(followed.type, ctx);
  if (target.kind !== "relation")
    return currentKey;
  const targetKeyName = keyPropertyName(target.schema);
  const seen = new Set([currentKey]);
  for (;; ) {
    const next = current[followed.name];
    if (typeof next !== "string" || seen.has(next))
      return currentKey;
    const found = await getInstanceOfFamily(impl, rest, ctx, target.schema, next);
    if (found === null || typeof found !== "object" || Array.isArray(found))
      return currentKey;
    seen.add(next);
    current = found;
    currentKey = targetKeyName !== null && typeof current[targetKeyName] === "string" ? current[targetKeyName] : next;
  }
}

// ../../../node_modules/@scfloworg/core/dist/ids.js
var UUID_PATTERN = "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$";
var UUID_REGEX = new RegExp(UUID_PATTERN);
function isUuid(value) {
  return typeof value === "string" && UUID_REGEX.test(value);
}
function generateUuid() {
  const cryptoApi = globalThis.crypto;
  if (typeof cryptoApi?.randomUUID !== "function") {
    throw modelError("constraint_violation", "no uuid generator is available in this runtime");
  }
  return cryptoApi.randomUUID();
}
async function resolveCreateId(impl, rest, schema, entry, propertyRoles) {
  if (!Object.prototype.hasOwnProperty.call(entry, "id") || entry.id === undefined || entry.id === null) {
    return generateUuid();
  }
  const supplied = entry.id;
  if (!isUuid(supplied)) {
    throw modelError("constraint_violation", `the id of a "${schema}" instance must be a canonical lowercase uuid`);
  }
  if (await impl.getInstance(rest, schema, supplied, propertyRoles) !== null) {
    throw modelError("constraint_violation", `an instance of "${schema}" already has the id "${supplied}"`);
  }
  return supplied;
}

// ../../../node_modules/@scfloworg/core/dist/filter.js
var COMBINATORS = new Set(["and", "or", "not"]);
var NO_ENTRY = Symbol("no map entry");
var UNSET = Symbol("unset facet value");
function matchesUnset(predicateValue) {
  if (predicateValue === null || typeof predicateValue !== "object" || Array.isArray(predicateValue))
    return false;
  const ops = Object.entries(predicateValue);
  return ops.length > 0 && ops.every(([op, operand]) => op === "exists" && operand === false);
}
function canonicalJson(value) {
  return JSON.stringify(value, (_key, v) => v !== null && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0)) : v);
}
function deepEqual(a, b) {
  return canonicalJson(a) === canonicalJson(b);
}
function comparablePrimitive(value) {
  if (typeof value === "number")
    return value;
  if (typeof value === "string") {
    const t = Date.parse(value);
    if (!Number.isNaN(t) && /^\d{4}-\d{2}-\d{2}/.test(value))
      return t;
    return value;
  }
  return String(value);
}
function setEqual(a, b) {
  if (!Array.isArray(a) || !Array.isArray(b))
    return deepEqual(a, b);
  return a.length === b.length && a.every((x) => b.some((y) => deepEqual(x, y))) && b.every((y) => a.some((x) => deepEqual(x, y)));
}
function applyOperator(op, actual, expected, isSet = false) {
  const equal = isSet ? setEqual : deepEqual;
  switch (op) {
    case "eq":
      return equal(actual, expected);
    case "ne":
      return !equal(actual, expected);
    case "lt":
      return comparablePrimitive(actual) < comparablePrimitive(expected);
    case "lte":
      return comparablePrimitive(actual) <= comparablePrimitive(expected);
    case "gt":
      return comparablePrimitive(actual) > comparablePrimitive(expected);
    case "gte":
      return comparablePrimitive(actual) >= comparablePrimitive(expected);
    case "in":
      return Array.isArray(expected) && expected.some((e) => equal(actual, e));
    case "subset_of":
      return Array.isArray(actual) && Array.isArray(expected) && actual.every((e) => expected.some((x) => deepEqual(e, x)));
    case "contains":
      if (Array.isArray(actual))
        return actual.some((e) => deepEqual(e, expected));
      if (typeof actual === "string")
        return actual.includes(String(expected));
      return false;
    case "matches":
      return typeof actual === "string" && new RegExp(String(expected)).test(actual);
    case "exists": {
      const isMap = actual !== null && typeof actual === "object" && !Array.isArray(actual);
      const present = actual !== null && (Array.isArray(actual) ? actual.length > 0 : isMap ? Object.keys(actual).length > 0 : true);
      return expected === false ? !present : present;
    }
    default:
      throw modelError("invalid_operator", `unknown filter operator "${op}"`);
  }
}
var MISSING = Symbol("missing operand");
function matchPredicate(actual, predicateValue, isSet = false, resolveOperand = (o) => o) {
  if (predicateValue !== null && typeof predicateValue === "object" && !Array.isArray(predicateValue)) {
    for (const [op, raw] of Object.entries(predicateValue)) {
      const operand = resolveOperand(raw);
      if (operand === MISSING || !applyOperator(op, actual, operand, isSet))
        return false;
    }
    return true;
  }
  const operand = resolveOperand(predicateValue);
  return operand !== MISSING && applyOperator("eq", actual, operand, isSet);
}
var THIS_PATH = /^\$\{\s*this((?:\.[A-Za-z_][A-Za-z0-9_]*)+)\s*\}$/;
function operandPath(operand) {
  if (typeof operand !== "string" || !operand.includes("${"))
    return;
  const match = THIS_PATH.exec(operand.trim());
  if (!match) {
    throw modelError("invalid_filter", `the operand ${JSON.stringify(operand)} is not one whole placeholder naming a plain path that starts at this, such as "\${this.source.type}"`);
  }
  return match[1].slice(1).split(".");
}
async function getPathValue(instance, schema, path, ctx) {
  let current = instance;
  let currentSchema = schema;
  for (let i = 0;i < path.length; ) {
    if (current === null || typeof current !== "object" || Array.isArray(current)) {
      return null;
    }
    const obj = current;
    const { prop, name: segment, consumed } = currentSchema ? ruleSegment(currentSchema, path, i, ctx) : { prop: undefined, name: path[i], consumed: 1 };
    i += consumed;
    const isLast = i >= path.length;
    if (!prop && segment !== "id" && segment !== "name") {
      throw modelError("unknown_property", `"${segment}" does not resolve on schema "${currentSchema?.name}"`);
    }
    if (prop && facetOfProperty(prop) !== undefined && (obj[segment] === undefined || obj[segment] === null))
      return UNSET;
    const value = prop && currentSchema && isDerivedRelation(prop) && obj[segment] === undefined ? await chainRoot(ctx.impl, ctx.rest, ctx, currentSchema, obj, prop) : obj[segment] ?? null;
    if (isLast)
      return value;
    if (!prop)
      return null;
    const resolved = resolveType(prop.type, ctx);
    if (resolved.kind === "map") {
      const entryKey = path[i];
      if (value === null || typeof value !== "object" || Array.isArray(value))
        return NO_ENTRY;
      return Object.prototype.hasOwnProperty.call(value, entryKey) ? value[entryKey] : NO_ENTRY;
    }
    if (resolved.kind !== "relation") {
      throw modelError("unknown_property", `"${segment}" is not a relation, cannot continue path "${path.join(".")}"`);
    }
    if (Array.isArray(value) || value === null)
      return null;
    const target = await getInstanceOfFamily(ctx.impl, ctx.rest, ctx, resolved.schema, value);
    const isObject = target !== null && typeof target === "object" && !Array.isArray(target);
    current = target;
    if (isObject && facetNamesOf(resolved.schema).length > 0) {
      current = await mergeFacetValues(ctx.impl, ctx.rest, ctx, resolved.schema, value, { ...current });
    }
    currentSchema = resolved.schema;
  }
  return current;
}
function ruleSegment(schema, path, i, ctx) {
  const own = resolvePathSegment(schema, path, i);
  if (own.prop || !ctx.ruleDescendants)
    return own;
  const found = ctx.ruleDescendants(schema.name).map((descendant) => resolvePathSegment(descendant, path, i)).filter((segment) => segment.prop !== undefined);
  if (found.length === 0)
    return own;
  if (found.some((segment) => segment.prop?.type !== found[0].prop?.type)) {
    throw modelError("constraint_violation", `the path "${path.join(".")}" reads "${found[0].name}", which the schemas extending "${schema.name}" declare with different types`);
  }
  return found[0];
}
function resolvePathKind(schema, path, ctx, singleRelations = false) {
  const singleValued = { isArray: false, isSet: false };
  let currentSchema = schema;
  for (let i = 0;i < path.length; ) {
    const { prop, name: segment, consumed } = ruleSegment(currentSchema, path, i, ctx);
    i += consumed;
    const isLast = i >= path.length;
    if (!prop) {
      if ((segment === "id" || segment === "name") && isLast)
        return singleValued;
      throw modelError("unknown_property", `"${segment}" does not resolve on schema "${currentSchema.name}"`);
    }
    if (isLast)
      return { isArray: prop.constraints.is_array === true, isSet: prop.constraints.is_set === true };
    const resolved = resolveType(prop.type, ctx);
    if (resolved.kind === "map") {
      if (i + 1 !== path.length) {
        throw modelError("unknown_property", `a path through the map "${segment}" ends with the key of an entry, cannot continue path "${path.join(".")}"`);
      }
      return singleValued;
    }
    if (resolved.kind !== "relation") {
      throw modelError("unknown_property", `"${segment}" is not a relation, cannot continue path "${path.join(".")}"`);
    }
    if (singleRelations && prop.constraints.is_array === true) {
      throw modelError("constraint_violation", `the path "${path.join(".")}" crosses "${segment}", a relation to several instances — a rule crosses single-valued relations only`);
    }
    currentSchema = resolved.schema;
  }
  return singleValued;
}
function arrayValueMismatch(path, what) {
  return modelError("type_mismatch", `${what} on "${path}", which is not an array property — to match any of several values, write {"${path}": {"in": [...]}}`);
}
function isMapping3(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
function describeShape(value) {
  if (value === null)
    return "null";
  if (Array.isArray(value))
    return "an array";
  return `a ${typeof value}`;
}
function checkFilterShape(filter, where) {
  if (!isMapping3(filter)) {
    throw modelError("invalid_filter", `${where} must be a mapping of property paths, got ${describeShape(filter)} — several conditions are several keys of one mapping, or the elements of {"and": [...]}`);
  }
  const obj = filter;
  for (const key of ["and", "or"]) {
    if (obj[key] !== undefined && !Array.isArray(obj[key])) {
      throw modelError("invalid_filter", `"${key}" must be an array of filters, got ${describeShape(obj[key])}`);
    }
  }
  if (obj.not !== undefined && !isMapping3(obj.not)) {
    throw modelError("invalid_filter", `"not" must be a single filter mapping, got ${describeShape(obj.not)}`);
  }
}
function checkFilter(filter, schema, ctx, where = "filters", singleRelations = false) {
  if (filter === undefined || filter === null)
    return;
  checkFilterShape(filter, where);
  (filter.and ?? []).forEach((f, i) => checkFilter(f, schema, ctx, `"and"[${i}]`, singleRelations));
  (filter.or ?? []).forEach((f, i) => checkFilter(f, schema, ctx, `"or"[${i}]`, singleRelations));
  if (filter.not !== undefined)
    checkFilter(filter.not, schema, ctx, `"not"`, singleRelations);
  return checkPredicates(filter, schema, ctx, singleRelations);
}
function checkRuleFilter(filter, schema, ctx, where) {
  checkFilter(filter, schema, ctx, where, true);
}
function checkPath(schema, path, ctx, singleRelations = false) {
  resolvePathKind(schema, path, ctx, singleRelations);
}
function checkPredicates(filter, schema, ctx, singleRelations = false) {
  for (const [key, predicateValue] of Object.entries(filter)) {
    if (COMBINATORS.has(key))
      continue;
    const isArray = resolvePathKind(schema, key.split("."), ctx, singleRelations).isArray;
    if (Array.isArray(predicateValue)) {
      if (!isArray)
        throw arrayValueMismatch(key, "an array is used as a value");
      continue;
    }
    if (predicateValue === null || typeof predicateValue !== "object") {
      const path = operandPath(predicateValue);
      if (path)
        resolvePathKind(schema, path, ctx, singleRelations);
      continue;
    }
    for (const [op, operand] of Object.entries(predicateValue)) {
      if (op === "subset_of" && !isArray) {
        throw modelError("invalid_operator", `"subset_of" applies to an array property, and "${key}" is not one`);
      }
      const path = operandPath(operand);
      if (path) {
        resolvePathKind(schema, path, ctx, singleRelations);
        continue;
      }
      if ((op === "eq" || op === "ne") && Array.isArray(operand) && !isArray) {
        throw arrayValueMismatch(key, `an array is the operand of "${op}"`);
      }
      if ((op === "in" || op === "subset_of") && !Array.isArray(operand)) {
        throw modelError("type_mismatch", `the operand of "${op}" on "${key}" must be an array`);
      }
    }
  }
}
function checkFilterOnCandidates(filter, candidates, ctx) {
  if (filter === undefined || filter === null)
    return;
  let firstUnknown = null;
  let resolvedOnAny = false;
  for (const candidate of candidates) {
    try {
      checkFilter(filter, candidate, ctx);
      resolvedOnAny = true;
    } catch (err) {
      if (err.code !== "unknown_property")
        throw err;
      firstUnknown ??= err;
    }
  }
  if (!resolvedOnAny && firstUnknown)
    throw firstUnknown;
}
async function matchFilter(instance, filter, schema, ctx) {
  if (!filter || Object.keys(filter).length === 0)
    return true;
  if (filter.and) {
    for (const f of filter.and) {
      if (!await matchFilter(instance, f, schema, ctx))
        return false;
    }
  }
  if (filter.or) {
    if (filter.or.length === 0)
      return false;
    let any = false;
    for (const f of filter.or) {
      if (await matchFilter(instance, f, schema, ctx)) {
        any = true;
        break;
      }
    }
    if (!any)
      return false;
  }
  if (filter.not) {
    if (await matchFilter(instance, filter.not, schema, ctx))
      return false;
  }
  for (const [key, predicateValue] of Object.entries(filter)) {
    if (COMBINATORS.has(key))
      continue;
    const actual = await getPathValue(instance, schema, key.split("."), ctx);
    if (actual === NO_ENTRY)
      return false;
    if (actual === UNSET) {
      if (!matchesUnset(predicateValue))
        return false;
      continue;
    }
    const isSet = Array.isArray(actual) && resolvePathKind(schema, key.split("."), ctx).isSet;
    const operands = await resolveOperands(predicateValue, instance, schema, ctx);
    const resolveOperand = (operand) => typeof operand === "string" && operands.has(operand) ? operands.get(operand) : operand;
    if (!matchPredicate(actual, predicateValue, isSet, resolveOperand))
      return false;
  }
  return true;
}
async function resolveOperands(predicateValue, instance, schema, ctx) {
  const resolved = new Map;
  const operands = predicateValue !== null && typeof predicateValue === "object" && !Array.isArray(predicateValue) ? Object.values(predicateValue) : [predicateValue];
  for (const operand of operands) {
    const path = operandPath(operand);
    if (!path || resolved.has(operand))
      continue;
    const value = await getPathValue(instance, schema, path, ctx);
    resolved.set(operand, value === null || value === NO_ENTRY || value === UNSET ? MISSING : value);
  }
  return resolved;
}
async function valueOnPath(instance, schema, path, ctx) {
  const value = await getPathValue(instance, schema, path, ctx);
  return value === null || value === NO_ENTRY || value === UNSET ? undefined : value;
}
function matchValueFilter(root, filter) {
  checkFilterShape(filter, "when");
  const f = filter;
  if (f.and && !f.and.every((sub) => matchValueFilter(root, sub)))
    return false;
  if (f.or && !f.or.some((sub) => matchValueFilter(root, sub)))
    return false;
  if (f.not && matchValueFilter(root, f.not))
    return false;
  for (const [key, predicateValue] of Object.entries(f)) {
    if (COMBINATORS.has(key))
      continue;
    const actual = valueAtPath(root, key.split("."));
    if (actual === NO_ENTRY) {
      if (!matchesUnset(predicateValue))
        return false;
      continue;
    }
    if (!matchPredicate(actual, predicateValue))
      return false;
  }
  return true;
}
function valueAtPath(root, path) {
  let current = root;
  for (const segment of path) {
    if (Array.isArray(current)) {
      if (/^\d+$/.test(segment)) {
        current = current[Number(segment)] ?? null;
        continue;
      }
      current = current[0] ?? null;
    }
    if (current === null || typeof current !== "object" || Array.isArray(current))
      return NO_ENTRY;
    if (!Object.prototype.hasOwnProperty.call(current, segment))
      return NO_ENTRY;
    current = current[segment];
  }
  return current === undefined ? NO_ENTRY : current;
}

// ../../../node_modules/@scfloworg/core/dist/modelUpgrade.js
function clone(value) {
  return JSON.parse(JSON.stringify(value));
}
function isModelSchema(name) {
  return name === "schema" || name === "scalar_type";
}
var UPGRADE_MARKER_SCHEMA = "__upgrade_locator__";
var UPGRADE_MARKER_KEY = "self";
var UPGRADE_SNAPSHOT_SCHEMA = "__upgrade_snapshot__";
var UPGRADE_SNAPSHOT_KEY = "self";
async function getUpgradeMarker(impl, rest) {
  const raw = await impl.getInstance(rest, UPGRADE_MARKER_SCHEMA, UPGRADE_MARKER_KEY, NO_ROLES);
  return raw === null ? null : raw;
}
async function setUpgradeMarker(impl, rest, marker) {
  await impl.putInstance(rest, UPGRADE_MARKER_SCHEMA, UPGRADE_MARKER_KEY, marker, NO_ROLES);
}
async function getUpgradeSnapshot(impl, rest) {
  const raw = await impl.getInstance(rest, UPGRADE_SNAPSHOT_SCHEMA, UPGRADE_SNAPSHOT_KEY, NO_ROLES);
  return raw === null ? null : raw;
}
async function setUpgradeSnapshot(impl, rest, snapshot) {
  await impl.putInstance(rest, UPGRADE_SNAPSHOT_SCHEMA, UPGRADE_SNAPSHOT_KEY, snapshot, NO_ROLES);
}
async function isInheritedRelation(impl, rest, schemas, schema, prop) {
  const seen = new Set([schema.name]);
  let current = schema.extends;
  while (current !== null && !seen.has(current)) {
    seen.add(current);
    let ancestor = schemas.get(current);
    if (!ancestor) {
      const raw = await impl.getInstance(rest, "schema", current, SCHEMA_ROLES);
      if (raw)
        ancestor = raw;
    }
    if (!ancestor)
      return false;
    const inherited = ancestor.properties.find((p) => p.name === prop.name);
    if (inherited && inherited.constraints.inverse_name === prop.constraints.inverse_name)
      return true;
    current = ancestor.extends;
  }
  return false;
}
async function applyInverseRelations(impl, rest, schemas, schema, acc) {
  for (const prop of schema.properties) {
    const inverseName = prop.constraints.inverse_name;
    if (typeof inverseName !== "string")
      continue;
    if (await isInheritedRelation(impl, rest, schemas, schema, prop))
      continue;
    const targetName = prop.type;
    let target = schemas.get(targetName);
    if (!target) {
      const raw = await impl.getInstance(rest, "schema", targetName, SCHEMA_ROLES);
      if (raw)
        target = raw;
    }
    if (!target) {
      throw modelError("unknown_extends_target", `inverse relation on "${schema.name}.${prop.name}" targets unknown schema "${targetName}"`);
    }
    const existing = target.properties.find((p) => p.name === inverseName);
    if (existing && existing.constraints.__generated !== true) {
      throw modelError("inverse_name_conflict", `"${inverseName}" already exists on "${target.name}" and is not a generated inverse relation`);
    }
    const before = acc && target.name !== schema.name ? clone(target) : null;
    const targetProperties = target.properties.filter((p) => p.name !== inverseName);
    const virtualProp = {
      name: inverseName,
      type: schema.name,
      default_value: null,
      null_value: null,
      constraints: {
        is_array: prop.constraints.inverse_is_array === true,
        mandatory: prop.constraints.inverse_is_mandatory === true,
        owner: prop.constraints.owns === true,
        __generated: true
      }
    };
    const updatedTarget = {
      ...target,
      properties: [...targetProperties, virtualProp]
    };
    await impl.putInstance(rest, "schema", target.name, updatedTarget, SCHEMA_ROLES);
    schemas.set(target.name, updatedTarget);
    for (const extender of withExtendingSchemas(schemas, updatedTarget).slice(1)) {
      const present = extender.properties.find((p) => p.name === inverseName);
      if (present) {
        if (present.constraints.__generated !== true) {
          throw modelError("inverse_name_conflict", `"${inverseName}" already exists on "${extender.name}" and is not a generated inverse relation`);
        }
        continue;
      }
      const updatedExtender = { ...extender, properties: [...extender.properties, virtualProp] };
      await impl.putInstance(rest, "schema", extender.name, updatedExtender, SCHEMA_ROLES);
      schemas.set(extender.name, updatedExtender);
      if (acc) {
        acc.updatedBefore.push(clone(extender));
        acc.updatedAfter.push(clone(updatedExtender));
      }
    }
    if (acc && before) {
      acc.updatedBefore.push(before);
      acc.updatedAfter.push(clone(updatedTarget));
    }
  }
}
function refuseFacetOutsideModule(schema) {
  refuseSharedByNameOutsideMetaModel(schema);
  if (isFacet(schema)) {
    throw modelError("constraint_violation", `schema "${schema.name}" has "facet_of" but belongs to no module — a facet is declared in a module, whose namespace its properties carry`);
  }
  return schema;
}
function withExtendingSchemas(schemas, target) {
  const result = [target];
  for (const candidate of schemas.values()) {
    if (candidate.name === target.name)
      continue;
    const seen = new Set([candidate.name]);
    let current = candidate.extends;
    while (current !== null && !seen.has(current)) {
      if (current === target.name) {
        result.push(candidate);
        break;
      }
      seen.add(current);
      current = schemas.get(current)?.extends ?? null;
    }
  }
  return result;
}
function itemName(item) {
  if (item !== null && typeof item === "object" && !Array.isArray(item)) {
    const name = item.name;
    return typeof name === "string" ? name : undefined;
  }
  return;
}
async function runSchemaCommand(impl, rest, command, resolvers) {
  const acc = { updatedBefore: [], updatedAfter: [] };
  if (command.schema === "scalar_type") {
    if (command.kind === "update" || command.kind === "delete") {
      throw modelError("constraint_violation", `"scalar_type" is constant — ${command.kind} is not supported, only create`);
    }
    const after = [];
    for (const item of command.input ?? []) {
      const name = itemName(item);
      if (typeof name === "string" && resolvers.scalarTypes.has(name)) {
        throw modelError("duplicate_name", `scalar type "${name}" already exists`);
      }
      const normalized = processScalarTypeDescription(item, resolvers.ctx.resolveScalarType);
      await impl.putInstance(rest, "scalar_type", normalized.name, normalized, NO_ROLES);
      resolvers.scalarTypes.set(normalized.name, normalized);
      after.push(clone(normalized));
    }
    return { before: [], after, "cascade-deleted": [], "updated-before": acc.updatedBefore, "updated-after": acc.updatedAfter };
  }
  const schemaMeta = resolvers.schemas.get("schema");
  async function findMatches() {
    const all = await impl.listInstances(rest, "schema", SCHEMA_ROLES);
    const filterCtx = { ...resolvers.ctx, impl, rest };
    checkFilter(command.filters, schemaMeta, resolvers.ctx);
    const matches = [];
    for (const raw of all) {
      if (await matchFilter(raw, command.filters, schemaMeta, filterCtx))
        matches.push(raw);
    }
    return matches;
  }
  switch (command.kind) {
    case "create": {
      const created = [];
      for (const item of command.input ?? []) {
        const name = itemName(item);
        if (typeof name === "string" && resolvers.schemas.has(name)) {
          throw modelError("duplicate_name", `schema "${name}" already exists`);
        }
        const normalized = refuseFacetOutsideModule(processSchemaDescription(item, resolvers.ctx));
        await impl.putInstance(rest, "schema", normalized.name, normalized, SCHEMA_ROLES);
        resolvers.schemas.set(normalized.name, normalized);
        created.push(normalized);
      }
      for (const normalized of created) {
        await applyInverseRelations(impl, rest, resolvers.schemas, normalized, acc);
      }
      const after = [];
      for (const normalized of created) {
        after.push(clone(await impl.getInstance(rest, "schema", normalized.name, SCHEMA_ROLES)));
      }
      return { before: [], after, "cascade-deleted": [], "updated-before": acc.updatedBefore, "updated-after": acc.updatedAfter };
    }
    case "update": {
      const inputs = command.input ?? [];
      if (inputs.length === 0)
        throw modelError("empty_input", `update on "schema" requires input`);
      const matched = await findMatches();
      const before = [];
      const after = [];
      for (let i = 0;i < matched.length; i++) {
        const prev = matched[i];
        before.push(clone(prev));
        const patch = inputs[i % inputs.length];
        if (patch === null || typeof patch !== "object" || Array.isArray(patch)) {
          throw modelError("constraint_violation", "update input entries must be objects");
        }
        const normalized = refuseFacetOutsideModule(processSchemaDescription({ ...patch, name: prev.name }, resolvers.ctx));
        const current = resolvers.schemas.get(prev.name) ?? prev;
        for (const p of current.properties) {
          if (p.constraints.__generated === true && !normalized.properties.some((np) => np.name === p.name)) {
            normalized.properties.push(p);
          }
        }
        await impl.putInstance(rest, "schema", normalized.name, normalized, SCHEMA_ROLES);
        resolvers.schemas.set(normalized.name, normalized);
        await applyInverseRelations(impl, rest, resolvers.schemas, normalized, acc);
        after.push(clone(await impl.getInstance(rest, "schema", normalized.name, SCHEMA_ROLES)));
      }
      return { before, after, "cascade-deleted": [], "updated-before": acc.updatedBefore, "updated-after": acc.updatedAfter };
    }
    case "delete": {
      const matched = await findMatches();
      const before = [];
      for (const s of matched) {
        before.push(clone(s));
        await impl.deleteInstance(rest, "schema", s.name);
        resolvers.schemas.delete(s.name);
      }
      return { before, after: [], "cascade-deleted": [], "updated-before": acc.updatedBefore, "updated-after": acc.updatedAfter };
    }
    default:
      throw modelError("constraint_violation", `unsupported kind "${command.kind}" on "schema"`);
  }
}
async function computeModelDiff(impl, rest) {
  const snapshot = await getUpgradeSnapshot(impl, rest);
  if (!snapshot)
    throw modelError("not_upgrade_locator", `"${rest}" has no upgrade snapshot recorded`);
  const currentSchemas = await impl.listInstances(rest, "schema", SCHEMA_ROLES);
  const currentScalarTypes = await impl.listInstances(rest, "scalar_type", NO_ROLES);
  const currentSchemaMap = new Map(currentSchemas.map((s) => [s.name, s]));
  const currentScalarMap = new Map(currentScalarTypes.map((s) => [s.name, s]));
  const changed = [];
  const deleted = [];
  const changedOrDeletedSchemaNames = new Set;
  const schemaNames = new Set([...Object.keys(snapshot.schemas), ...currentSchemaMap.keys()]);
  for (const name of schemaNames) {
    const before = snapshot.schemas[name] ?? null;
    const after = currentSchemaMap.get(name) ?? null;
    if (before && !after) {
      deleted.push({ name, kind: "schema", before, after: null, cascaded: false });
      changedOrDeletedSchemaNames.add(name);
    } else if (!before && after) {
      changed.push({ name, kind: "schema", before: null, after, cascaded: false });
    } else if (before && after && JSON.stringify(before) !== JSON.stringify(after)) {
      changed.push({ name, kind: "schema", before, after, cascaded: false });
      changedOrDeletedSchemaNames.add(name);
    }
  }
  const scalarNames = new Set([...Object.keys(snapshot.scalar_types), ...currentScalarMap.keys()]);
  for (const name of scalarNames) {
    const before = snapshot.scalar_types[name] ?? null;
    const after = currentScalarMap.get(name) ?? null;
    if (!before && after) {
      changed.push({ name, kind: "scalar_type", before: null, after, cascaded: false });
    } else if (before && !after) {
      deleted.push({ name, kind: "scalar_type", before, after: null, cascaded: false });
    }
  }
  const childrenOf = new Map;
  for (const s of Object.values(snapshot.schemas)) {
    if (!s.extends)
      continue;
    const list = childrenOf.get(s.extends) ?? [];
    list.push(s.name);
    childrenOf.set(s.extends, list);
  }
  const cascadeDeleted = [];
  const seen = new Set(changedOrDeletedSchemaNames);
  const queue = [...changedOrDeletedSchemaNames];
  while (queue.length > 0) {
    const parent = queue.shift();
    for (const childName of childrenOf.get(parent) ?? []) {
      if (seen.has(childName))
        continue;
      seen.add(childName);
      queue.push(childName);
      const before = snapshot.schemas[childName];
      if (before) {
        cascadeDeleted.push({ name: childName, kind: "schema", before, after: null, cascaded: true });
      }
    }
  }
  return { changed, deleted, cascadeDeleted };
}

// ../../../node_modules/@scfloworg/core/dist/textOperations.js
function isPlainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
var REPLACE_KEYS = new Set(["find", "with", "all"]);
function resolveTextOperation(prop, resolved, schemaName, current, operation) {
  const where = `"${prop.name}" on "${schemaName}"`;
  if (resolved.kind !== "scalar" || resolved.base !== "string" || prop.constraints.is_array === true) {
    throw modelError("constraint_violation", `a text operation applies to a single-valued string property, and ${where} is not one`);
  }
  const keys = Object.keys(operation);
  if (keys.length !== 1 || keys[0] !== "append" && keys[0] !== "replace") {
    throw modelError("unknown_text_operation", `a text operation on ${where} carries exactly one key, "append" or "replace"; got ${keys.length === 0 ? "none" : keys.map((k) => `"${k}"`).join(", ")}`);
  }
  const text = current === null || current === undefined ? "" : String(current);
  if (keys[0] === "append") {
    const operand = operation.append;
    if (typeof operand !== "string") {
      throw modelError("constraint_violation", `"append" on ${where} takes a string`);
    }
    return text + operand;
  }
  const operand = operation.replace;
  if (!isPlainObject(operand)) {
    throw modelError("constraint_violation", `"replace" on ${where} takes a mapping with "find" and "with"`);
  }
  for (const key of Object.keys(operand)) {
    if (!REPLACE_KEYS.has(key)) {
      throw modelError("constraint_violation", `"replace" on ${where} has an unknown key "${key}"; expected "find", "with" and "all"`);
    }
  }
  const { find, with: replacement, all } = operand;
  if (typeof find !== "string" || find === "") {
    throw modelError("constraint_violation", `"replace.find" on ${where} must be a non-empty string`);
  }
  if (typeof replacement !== "string") {
    throw modelError("constraint_violation", `"replace.with" on ${where} must be a string`);
  }
  if (all !== undefined && typeof all !== "boolean") {
    throw modelError("constraint_violation", `"replace.all" on ${where} must be a boolean`);
  }
  let count = 0;
  let first = -1;
  for (let from = 0;; ) {
    const at = text.indexOf(find, from);
    if (at < 0)
      break;
    if (count === 0)
      first = at;
    count++;
    from = at + find.length;
  }
  if (count === 0) {
    throw modelError("text_not_found", `"replace" on ${where} finds no occurrence of ${JSON.stringify(find)}`);
  }
  if (all === true)
    return text.split(find).join(replacement);
  if (count > 1) {
    throw modelError("text_not_unique", `"replace" on ${where} finds ${count} occurrences of ${JSON.stringify(find)}; use "all: true" to replace every one`);
  }
  return text.slice(0, first) + replacement + text.slice(first + find.length);
}

// ../../../node_modules/@scfloworg/core/dist/mclCore.js
var MCL_CORE_KEY = "mcl:core";
var MCL_NAMESPACE = "mcl";
var MCL_CORE_VERSION = "1.0.0";
function prop(name, type, constraints = {}, default_value = null) {
  return { name, type, default_value, null_value: null, constraints };
}
function schema(name, description, properties, constraints = {}) {
  return {
    name,
    description,
    content: "",
    extends: null,
    cannot_be_extended: constraints.cannot_be_extended === true,
    properties,
    constraints
  };
}
function stringType(name, constraints) {
  return { name, extends: "string", constraints };
}
var array = { is_array: true };
var SCALAR_TYPES = [
  stringType("date", { pattern: "^\\d{4}-\\d{2}-\\d{2}$" }),
  stringType("date_time", { pattern: "^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}(\\.\\d+)?Z$" }),
  stringType("time", { pattern: "^\\d{2}:\\d{2}:\\d{2}(\\.\\d+)?$" }),
  stringType("identifier", { pattern: "^[A-Za-z_][A-Za-z0-9_]*$" }),
  stringType("email", { pattern: "^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$" }),
  stringType("uuid", { pattern: "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$" }),
  stringType("duration", {
    pattern: "^P(?=.)((\\d+Y)|(\\d+M)|(\\d+W)|(\\d+D))*(T(?=.)((\\d+H)|(\\d+M)|(\\d+(\\.\\d+)?S))*)?$"
  }),
  stringType("language_code", { pattern: "^[a-z]{2}(-[A-Z]{2})?$" }),
  stringType("module_key", { pattern: "^[a-z][a-z0-9_-]*:[a-z][a-z0-9_-]*$" }),
  stringType("semantic_version", { pattern: "^\\d+\\.\\d+\\.\\d+$" }),
  stringType("version_range", { pattern: "^[\\^~]?\\d+(\\.\\d+){0,2}$" }),
  stringType("markdown", { markdown: true })
];
var SCHEMAS = [
  schema("schema", "the meta-schema for all schemas", [
    prop("name", "identifier"),
    prop("description", "markdown"),
    prop("content", "markdown", { is_content: true }),
    prop("extends", "schema", { inverse_name: "extended_by", inverse_is_array: true }),
    prop("cannot_be_extended", "boolean"),
    prop("properties", "property", array),
    prop("constraints", "constraint_value", array)
  ], { shared_by_name: true, has_description: true, cannot_be_extended: true }),
  schema("property", "the meta-schema for property definitions in a schema", [
    prop("name", "identifier"),
    prop("type", "type_name"),
    prop("default_value", "string"),
    prop("null_value", "string"),
    prop("constraints", "constraint_value", array)
  ], { embedded: true, has_description: true }),
  schema("constraint", "the definition of a constraint, built into the engine", [
    prop("name", "identifier"),
    prop("type", "type_name"),
    prop("description", "markdown"),
    prop("default_value", "string")
  ], { embedded: true }),
  schema("scalar_type", "a named refinement of a base scalar type, built from constraints", [
    prop("name", "identifier"),
    prop("extends", "scalar_type"),
    prop("constraints", "constraint_value", array)
  ], { shared_by_name: true, constant: true }),
  schema("dataset", "the unit of persistence, holds data and the modules it uses", [
    prop("name", "identifier"),
    prop("languages", "language_code", array),
    prop("data_major_version", "integer"),
    prop("data_minor_version", "integer"),
    prop("created_at", "date_time"),
    prop("updated_at", "date_time"),
    prop("modules", "dataset_module", array)
  ], { shared_by_name: true, has_description: true, singleton: true }),
  schema("dataset_module", "a module a dataset uses, at the version the dataset was written against", [prop("module", "module_key"), prop("version", "semantic_version"), prop("digest", "string")], { embedded: true }),
  schema("import", "a composition of the data of another dataset into this one", [
    prop("name", "identifier"),
    prop("locator", "string"),
    prop("namespace", "string"),
    prop("data_major_version", "integer"),
    prop("data_minor_version", "integer"),
    prop("caching_policy", "string", { enum: ["full", "partial", "none"] }, "full")
  ], { shared_by_name: true, is_root: true, has_description: true }),
  schema("module", "the unit that contributes schemas, scalar types and actions to a model", [
    prop("name", "module_key"),
    prop("namespace", "identifier"),
    prop("version", "semantic_version"),
    prop("mcl", "version_range"),
    prop("title", "string"),
    prop("dependencies", "module_dependency", array),
    prop("schemas", "schema", { ...array, owns: true }),
    prop("scalar_types", "scalar_type", { ...array, owns: true }),
    prop("actions", "action", { ...array, owns: true }),
    prop("skills", "skill", { ...array, owns: true }),
    prop("guidelines", "guidelines"),
    prop("docs", "topic", { ...array, owns: true }),
    prop("migrations", "migration", array)
  ], { shared_by_name: true }),
  schema("module_dependency", "a module another module depends on, with the versions it accepts", [prop("module", "module_key"), prop("version", "version_range")], { embedded: true }),
  schema("action", "an operation of a module, declared apart from its body", [
    prop("id", "string"),
    prop("title", "string"),
    prop("description", "string"),
    prop("kind", "string", { enum: ["read", "action"] }, "action"),
    prop("destructive", "boolean"),
    prop("exposure", "string", { enum: ["visible", "hidden"] }, "visible"),
    prop("parameters", "string"),
    prop("writes", "schema", array),
    prop("body", "action_body")
  ]),
  schema("skill", "a method of a module, in Markdown, that an AI assistant loads on demand", [
    prop("id", "string"),
    prop("title", "string"),
    prop("description", "string"),
    prop("uses", "string", array),
    prop("exposure", "string", { enum: ["visible", "hidden"] }, "visible"),
    prop("file", "string")
  ]),
  schema("guidelines", "the rules of the model of a module, in Markdown, that an AI host puts in its system prompt", [prop("file", "string"), prop("uses", "string", array)], { embedded: true }),
  schema("topic", "a documentation page of a module, in Markdown", [
    prop("id", "string"),
    prop("title", "string"),
    prop("summary", "string"),
    prop("kind", "string", { enum: ["tutorial", "how-to", "reference", "explanation"] }),
    prop("audience", "string", { enum: ["user", "plugin-dev", "model-dev"] }),
    prop("locale", "string", {}, "en"),
    prop("context", "string", array),
    prop("uses", "string", array),
    prop("generated", "boolean", {}, "false"),
    prop("file", "string")
  ])
];
var MCL_CORE = {
  name: MCL_CORE_KEY,
  namespace: MCL_NAMESPACE,
  version: MCL_CORE_VERSION,
  mcl: MCL_CORE_VERSION,
  title: "MCL core",
  dependencies: [],
  schemas: SCHEMAS,
  scalar_types: SCALAR_TYPES,
  actions: [],
  migrations: []
};

// ../../../node_modules/@scfloworg/core/dist/ruleValidation.js
var THIS_ROOT = /^\$\{\s*this((?:\.[A-Za-z_][A-Za-z0-9_]*)+)\s*\}$/;
var EACH = /^\$\{\s*each\s*\}$/;
function hasRules(schema) {
  return checksOf(schema.constraints).length > 0 || uniqueGroupsOf(schema.constraints).length > 0 || acyclicGroupsOf(schema.constraints).length > 0 || schema.properties.some((p) => p.constraints.acyclic === true);
}
var DERIVED_FORBIDS = ["mandatory", "constant", "set_once", "owns", "owner", "on_delete", "inverse_name", "inverse_is_array", "inverse_is_mandatory", "is_array"];
function checkDerivedRelation(schema, prop, ctx, fail) {
  const name = prop.name;
  const followedName = prop.constraints.chain_root;
  if (resolveType(prop.type, ctx).kind !== "relation")
    fail(`"${name}" is chain_root, which only a single-valued relation can be`);
  const followed = findProperty(schema, followedName);
  if (!followed || followed.constraints.__generated === true)
    fail(`"${name}" is the chain_root of "${followedName}", which is not a direct property of the schema`);
  if (!followed || followed.constraints.acyclic !== true || followed.constraints.is_array === true) {
    fail(`"${name}" is the chain_root of "${followedName}", which is not an acyclic single-valued relation: without it a chain has no end`);
  }
  if (followed.type !== prop.type)
    fail(`"${name}" is the chain_root of "${followedName}", so it targets "${followed.type}", not "${prop.type}"`);
  for (const forbidden of DERIVED_FORBIDS) {
    if (prop.constraints[forbidden] !== undefined && prop.constraints[forbidden] !== false)
      fail(`"${name}" is derived, which excludes "${forbidden}"`);
  }
  if (prop.default_value !== null && prop.default_value !== undefined)
    fail(`"${name}" is derived, which excludes a default_value`);
}
function descendantsOf(name, schemas) {
  return [...schemas.values()].filter((schema) => {
    for (let parent = schema.extends;parent; parent = schemas.get(parent)?.extends ?? null) {
      if (parent === name)
        return true;
    }
    return false;
  });
}
function thisPath(value) {
  if (typeof value !== "string")
    return;
  const match = THIS_ROOT.exec(value.trim());
  return match ? match[1].slice(1).split(".") : undefined;
}
function validateRules(schemas, types) {
  const ctx = { ...types, ruleDescendants: (name) => descendantsOf(name, schemas) };
  for (const schema of schemas.values()) {
    if (!hasRules(schema) && !hasNameScope(schema) && !schema.properties.some(isDerivedRelation) || isFacet(schema))
      continue;
    const fail = (message) => {
      throw modelError("constraint_violation", `schema "${schema.name}": ${message}`);
    };
    for (const check of checksOf(schema.constraints)) {
      checkRuleFilter(check.when, schema, ctx, `the "when" of "${check.name}"`);
      checkRuleFilter(check.require, schema, ctx, `the "require" of "${check.name}"`);
      if (!check.exists)
        continue;
      const target = ctx.resolveSchema(check.exists.schema);
      if (!target)
        throw modelError("unknown_schema", `the check "${check.name}" of "${schema.name}" names "${check.exists.schema}", which is no schema of the model`);
      const values = Object.values(check.exists.with);
      if (Array.isArray(check.each))
        values.push(...check.each);
      else if (check.each !== undefined) {
        if (!thisPath(check.each))
          fail(`the "each" of "${check.name}" is a list, or one placeholder naming a path on this`);
        values.push(check.each);
      }
      for (const name of Object.keys(check.exists.with)) {
        if (!findProperty(target, name) && name !== "id" && name !== "name")
          fail(`the "with" of "${check.name}" names "${name}", which "${target.name}" does not declare`);
      }
      for (const value of values) {
        const path = thisPath(value);
        if (path)
          checkPath(schema, path, ctx, true);
        else if (typeof value === "string" && EACH.test(value.trim())) {
          if (check.each === undefined)
            fail(`the check "${check.name}" reads \${each} but has no "each"`);
        } else if (typeof value === "string" && value.includes("${")) {
          fail(`the check "${check.name}" holds ${JSON.stringify(value)}: a value is a literal, \${each}, or one placeholder naming a path on this`);
        }
      }
    }
    for (const entry of nameScopeOf(schema)) {
      let current = schema;
      for (const [i, step] of entry.split(".").entries()) {
        const prop = findProperty(current, step);
        const where = i === 0 ? "a direct property of the schema" : `a property of "${current.name}"`;
        if (!prop || prop.constraints.__generated === true)
          return fail(`the name_scope names "${entry}", but "${step}" is not ${where}`);
        const resolved = resolveType(prop.type, ctx);
        if (resolved.kind !== "relation" || prop.constraints.is_array === true)
          return fail(`the name_scope names "${entry}", but "${step}" is not a single-valued relation`);
        current = resolved.schema;
      }
      if (!hasNameScope(current))
        fail(`the name_scope names "${entry}", which reaches "${current.name}", a schema with no name_scope: a scope is itself referred to by name`);
    }
    for (const group of uniqueGroupsOf(schema.constraints)) {
      for (const name of group.properties) {
        const prop = findProperty(schema, name);
        if (!prop || prop.constraints.__generated === true)
          return fail(`the unique group "${group.name}" names "${name}", which is not a direct property of the schema`);
        if (resolveType(prop.type, ctx).kind === "map")
          fail(`the unique group "${group.name}" names "${name}", a map`);
      }
      for (const name of group.empty_counts ?? []) {
        const prop = findProperty(schema, name);
        if (!prop || resolveType(prop.type, ctx).kind !== "relation")
          fail(`the unique group "${group.name}" counts the null of "${name}", which is not a single-valued relation`);
      }
    }
    for (const group of acyclicGroupsOf(schema.constraints)) {
      for (const path of group.follow) {
        let current = schema;
        for (const step of path.split(".")) {
          const prop = findProperty(current, step);
          if (!prop || prop.constraints.__generated === true)
            return fail(`the acyclic group "${group.name}" follows "${path}", but "${step}" is not a property of "${current.name}"`);
          const resolved = resolveType(prop.type, ctx);
          if (resolved.kind !== "relation" || prop.constraints.is_array === true)
            return fail(`the acyclic group "${group.name}" follows "${path}", but "${step}" is not a single-valued relation`);
          current = resolved.schema;
        }
        let ancestor = schema.name;
        let reached = false;
        while (ancestor) {
          if (ancestor === current.name)
            reached = true;
          ancestor = ctx.resolveSchema(ancestor)?.extends ?? null;
        }
        if (!reached)
          fail(`the acyclic group "${group.name}" follows "${path}", which reaches "${current.name}", neither the schema nor one of its ancestors`);
      }
    }
    for (const prop of schema.properties) {
      if (isDerivedRelation(prop))
        checkDerivedRelation(schema, prop, ctx, fail);
      if (prop.constraints.acyclic !== true)
        continue;
      const resolved = resolveType(prop.type, ctx);
      if (resolved.kind !== "relation")
        fail(`"${prop.name}" is acyclic, which only a relation can be`);
      let ancestor = schema.name;
      let reached = false;
      while (ancestor) {
        if (ancestor === prop.type)
          reached = true;
        ancestor = ctx.resolveSchema(ancestor)?.extends ?? null;
      }
      if (!reached)
        fail(`"${prop.name}" is acyclic, but targets "${prop.type}", which is neither the schema nor one of its ancestors`);
    }
  }
}

// ../../../node_modules/@scfloworg/core/node_modules/js-yaml/dist/js-yaml.mjs
function getDefaultExportFromCjs(x) {
  return x && x.__esModule && Object.prototype.hasOwnProperty.call(x, "default") ? x["default"] : x;
}
var jsYaml = {};
var loader = {};
var common = {};
var hasRequiredCommon;
function requireCommon() {
  if (hasRequiredCommon)
    return common;
  hasRequiredCommon = 1;
  function isNothing(subject) {
    return typeof subject === "undefined" || subject === null;
  }
  function isObject(subject) {
    return typeof subject === "object" && subject !== null;
  }
  function toArray(sequence) {
    if (Array.isArray(sequence))
      return sequence;
    else if (isNothing(sequence))
      return [];
    return [sequence];
  }
  function extend(target, source) {
    if (source) {
      const sourceKeys = Object.keys(source);
      for (let index = 0, length = sourceKeys.length;index < length; index += 1) {
        const key = sourceKeys[index];
        target[key] = source[key];
      }
    }
    return target;
  }
  function repeat(string, count) {
    let result = "";
    for (let cycle = 0;cycle < count; cycle += 1) {
      result += string;
    }
    return result;
  }
  function isNegativeZero(number) {
    return number === 0 && Number.NEGATIVE_INFINITY === 1 / number;
  }
  common.isNothing = isNothing;
  common.isObject = isObject;
  common.toArray = toArray;
  common.repeat = repeat;
  common.isNegativeZero = isNegativeZero;
  common.extend = extend;
  return common;
}
var exception;
var hasRequiredException;
function requireException() {
  if (hasRequiredException)
    return exception;
  hasRequiredException = 1;
  function formatError(exception2, compact) {
    let where = "";
    const message = exception2.reason || "(unknown reason)";
    if (!exception2.mark)
      return message;
    if (exception2.mark.name) {
      where += 'in "' + exception2.mark.name + '" ';
    }
    where += "(" + (exception2.mark.line + 1) + ":" + (exception2.mark.column + 1) + ")";
    if (!compact && exception2.mark.snippet) {
      where += `

` + exception2.mark.snippet;
    }
    return message + " " + where;
  }
  function YAMLException2(reason, mark) {
    Error.call(this);
    this.name = "YAMLException";
    this.reason = reason;
    this.mark = mark;
    this.message = formatError(this, false);
    if (Error.captureStackTrace) {
      Error.captureStackTrace(this, this.constructor);
    } else {
      this.stack = new Error().stack || "";
    }
  }
  YAMLException2.prototype = Object.create(Error.prototype);
  YAMLException2.prototype.constructor = YAMLException2;
  YAMLException2.prototype.toString = function toString(compact) {
    return this.name + ": " + formatError(this, compact);
  };
  exception = YAMLException2;
  return exception;
}
var snippet;
var hasRequiredSnippet;
function requireSnippet() {
  if (hasRequiredSnippet)
    return snippet;
  hasRequiredSnippet = 1;
  const common2 = requireCommon();
  function getLine(buffer, lineStart, lineEnd, position, maxLineLength) {
    let head = "";
    let tail = "";
    const maxHalfLength = Math.floor(maxLineLength / 2) - 1;
    if (position - lineStart > maxHalfLength) {
      head = " ... ";
      lineStart = position - maxHalfLength + head.length;
    }
    if (lineEnd - position > maxHalfLength) {
      tail = " ...";
      lineEnd = position + maxHalfLength - tail.length;
    }
    return {
      str: head + buffer.slice(lineStart, lineEnd).replace(/\t/g, "→") + tail,
      pos: position - lineStart + head.length
    };
  }
  function padStart(string, max) {
    return common2.repeat(" ", max - string.length) + string;
  }
  function makeSnippet(mark, options) {
    options = Object.create(options || null);
    if (!mark.buffer)
      return null;
    if (!options.maxLength)
      options.maxLength = 79;
    if (typeof options.indent !== "number")
      options.indent = 1;
    if (typeof options.linesBefore !== "number")
      options.linesBefore = 3;
    if (typeof options.linesAfter !== "number")
      options.linesAfter = 2;
    const re = /\r?\n|\r|\0/g;
    const lineStarts = [0];
    const lineEnds = [];
    let match;
    let foundLineNo = -1;
    while (match = re.exec(mark.buffer)) {
      lineEnds.push(match.index);
      lineStarts.push(match.index + match[0].length);
      if (mark.position <= match.index && foundLineNo < 0) {
        foundLineNo = lineStarts.length - 2;
      }
    }
    if (foundLineNo < 0)
      foundLineNo = lineStarts.length - 1;
    let result = "";
    const lineNoLength = Math.min(mark.line + options.linesAfter, lineEnds.length).toString().length;
    const maxLineLength = options.maxLength - (options.indent + lineNoLength + 3);
    for (let i = 1;i <= options.linesBefore; i++) {
      if (foundLineNo - i < 0)
        break;
      const line2 = getLine(mark.buffer, lineStarts[foundLineNo - i], lineEnds[foundLineNo - i], mark.position - (lineStarts[foundLineNo] - lineStarts[foundLineNo - i]), maxLineLength);
      result = common2.repeat(" ", options.indent) + padStart((mark.line - i + 1).toString(), lineNoLength) + " | " + line2.str + `
` + result;
    }
    const line = getLine(mark.buffer, lineStarts[foundLineNo], lineEnds[foundLineNo], mark.position, maxLineLength);
    result += common2.repeat(" ", options.indent) + padStart((mark.line + 1).toString(), lineNoLength) + " | " + line.str + `
`;
    result += common2.repeat("-", options.indent + lineNoLength + 3 + line.pos) + `^
`;
    for (let i = 1;i <= options.linesAfter; i++) {
      if (foundLineNo + i >= lineEnds.length)
        break;
      const line2 = getLine(mark.buffer, lineStarts[foundLineNo + i], lineEnds[foundLineNo + i], mark.position - (lineStarts[foundLineNo] - lineStarts[foundLineNo + i]), maxLineLength);
      result += common2.repeat(" ", options.indent) + padStart((mark.line + i + 1).toString(), lineNoLength) + " | " + line2.str + `
`;
    }
    return result.replace(/\n$/, "");
  }
  snippet = makeSnippet;
  return snippet;
}
var type;
var hasRequiredType;
function requireType() {
  if (hasRequiredType)
    return type;
  hasRequiredType = 1;
  const YAMLException2 = requireException();
  const TYPE_CONSTRUCTOR_OPTIONS = [
    "kind",
    "multi",
    "resolve",
    "construct",
    "instanceOf",
    "predicate",
    "represent",
    "representName",
    "defaultStyle",
    "styleAliases"
  ];
  const YAML_NODE_KINDS = [
    "scalar",
    "sequence",
    "mapping"
  ];
  function compileStyleAliases(map2) {
    const result = {};
    if (map2 !== null) {
      Object.keys(map2).forEach(function(style) {
        map2[style].forEach(function(alias) {
          result[String(alias)] = style;
        });
      });
    }
    return result;
  }
  function Type2(tag, options) {
    options = options || {};
    Object.keys(options).forEach(function(name) {
      if (TYPE_CONSTRUCTOR_OPTIONS.indexOf(name) === -1) {
        throw new YAMLException2('Unknown option "' + name + '" is met in definition of "' + tag + '" YAML type.');
      }
    });
    this.options = options;
    this.tag = tag;
    this.kind = options["kind"] || null;
    this.resolve = options["resolve"] || function() {
      return true;
    };
    this.construct = options["construct"] || function(data) {
      return data;
    };
    this.instanceOf = options["instanceOf"] || null;
    this.predicate = options["predicate"] || null;
    this.represent = options["represent"] || null;
    this.representName = options["representName"] || null;
    this.defaultStyle = options["defaultStyle"] || null;
    this.multi = options["multi"] || false;
    this.styleAliases = compileStyleAliases(options["styleAliases"] || null);
    if (YAML_NODE_KINDS.indexOf(this.kind) === -1) {
      throw new YAMLException2('Unknown kind "' + this.kind + '" is specified for "' + tag + '" YAML type.');
    }
  }
  type = Type2;
  return type;
}
var schema2;
var hasRequiredSchema;
function requireSchema() {
  if (hasRequiredSchema)
    return schema2;
  hasRequiredSchema = 1;
  const YAMLException2 = requireException();
  const Type2 = requireType();
  function compileList(schema2, name) {
    const result = [];
    schema2[name].forEach(function(currentType) {
      let newIndex = result.length;
      result.forEach(function(previousType, previousIndex) {
        if (previousType.tag === currentType.tag && previousType.kind === currentType.kind && previousType.multi === currentType.multi) {
          newIndex = previousIndex;
        }
      });
      result[newIndex] = currentType;
    });
    return result;
  }
  function compileMap() {
    const result = {
      scalar: {},
      sequence: {},
      mapping: {},
      fallback: {},
      multi: {
        scalar: [],
        sequence: [],
        mapping: [],
        fallback: []
      }
    };
    function collectType(type2) {
      if (type2.multi) {
        result.multi[type2.kind].push(type2);
        result.multi["fallback"].push(type2);
      } else {
        result[type2.kind][type2.tag] = result["fallback"][type2.tag] = type2;
      }
    }
    for (let index = 0, length = arguments.length;index < length; index += 1) {
      arguments[index].forEach(collectType);
    }
    return result;
  }
  function Schema2(definition) {
    return this.extend(definition);
  }
  Schema2.prototype.extend = function extend(definition) {
    let implicit = [];
    let explicit = [];
    if (definition instanceof Type2) {
      explicit.push(definition);
    } else if (Array.isArray(definition)) {
      explicit = explicit.concat(definition);
    } else if (definition && (Array.isArray(definition.implicit) || Array.isArray(definition.explicit))) {
      if (definition.implicit)
        implicit = implicit.concat(definition.implicit);
      if (definition.explicit)
        explicit = explicit.concat(definition.explicit);
    } else {
      throw new YAMLException2("Schema.extend argument should be a Type, [ Type ], or a schema definition ({ implicit: [...], explicit: [...] })");
    }
    implicit.forEach(function(type2) {
      if (!(type2 instanceof Type2)) {
        throw new YAMLException2("Specified list of YAML types (or a single Type object) contains a non-Type object.");
      }
      if (type2.loadKind && type2.loadKind !== "scalar") {
        throw new YAMLException2("There is a non-scalar type in the implicit list of a schema. Implicit resolving of such types is not supported.");
      }
      if (type2.multi) {
        throw new YAMLException2("There is a multi type in the implicit list of a schema. Multi tags can only be listed as explicit.");
      }
    });
    explicit.forEach(function(type2) {
      if (!(type2 instanceof Type2)) {
        throw new YAMLException2("Specified list of YAML types (or a single Type object) contains a non-Type object.");
      }
    });
    const result = Object.create(Schema2.prototype);
    result.implicit = (this.implicit || []).concat(implicit);
    result.explicit = (this.explicit || []).concat(explicit);
    result.compiledImplicit = compileList(result, "implicit");
    result.compiledExplicit = compileList(result, "explicit");
    result.compiledTypeMap = compileMap(result.compiledImplicit, result.compiledExplicit);
    return result;
  };
  schema2 = Schema2;
  return schema2;
}
var str;
var hasRequiredStr;
function requireStr() {
  if (hasRequiredStr)
    return str;
  hasRequiredStr = 1;
  const Type2 = requireType();
  str = new Type2("tag:yaml.org,2002:str", {
    kind: "scalar",
    construct: function(data) {
      return data !== null ? data : "";
    }
  });
  return str;
}
var seq;
var hasRequiredSeq;
function requireSeq() {
  if (hasRequiredSeq)
    return seq;
  hasRequiredSeq = 1;
  const Type2 = requireType();
  seq = new Type2("tag:yaml.org,2002:seq", {
    kind: "sequence",
    construct: function(data) {
      return data !== null ? data : [];
    }
  });
  return seq;
}
var map;
var hasRequiredMap;
function requireMap() {
  if (hasRequiredMap)
    return map;
  hasRequiredMap = 1;
  const Type2 = requireType();
  map = new Type2("tag:yaml.org,2002:map", {
    kind: "mapping",
    construct: function(data) {
      return data !== null ? data : {};
    }
  });
  return map;
}
var failsafe;
var hasRequiredFailsafe;
function requireFailsafe() {
  if (hasRequiredFailsafe)
    return failsafe;
  hasRequiredFailsafe = 1;
  const Schema2 = requireSchema();
  failsafe = new Schema2({
    explicit: [
      requireStr(),
      requireSeq(),
      requireMap()
    ]
  });
  return failsafe;
}
var _null;
var hasRequired_null;
function require_null() {
  if (hasRequired_null)
    return _null;
  hasRequired_null = 1;
  const Type2 = requireType();
  function resolveYamlNull(data) {
    if (data === null)
      return true;
    const max = data.length;
    return max === 1 && data === "~" || max === 4 && (data === "null" || data === "Null" || data === "NULL");
  }
  function constructYamlNull() {
    return null;
  }
  function isNull(object) {
    return object === null;
  }
  _null = new Type2("tag:yaml.org,2002:null", {
    kind: "scalar",
    resolve: resolveYamlNull,
    construct: constructYamlNull,
    predicate: isNull,
    represent: {
      canonical: function() {
        return "~";
      },
      lowercase: function() {
        return "null";
      },
      uppercase: function() {
        return "NULL";
      },
      camelcase: function() {
        return "Null";
      },
      empty: function() {
        return "";
      }
    },
    defaultStyle: "lowercase"
  });
  return _null;
}
var bool;
var hasRequiredBool;
function requireBool() {
  if (hasRequiredBool)
    return bool;
  hasRequiredBool = 1;
  const Type2 = requireType();
  function resolveYamlBoolean(data) {
    if (data === null)
      return false;
    const max = data.length;
    return max === 4 && (data === "true" || data === "True" || data === "TRUE") || max === 5 && (data === "false" || data === "False" || data === "FALSE");
  }
  function constructYamlBoolean(data) {
    return data === "true" || data === "True" || data === "TRUE";
  }
  function isBoolean(object) {
    return Object.prototype.toString.call(object) === "[object Boolean]";
  }
  bool = new Type2("tag:yaml.org,2002:bool", {
    kind: "scalar",
    resolve: resolveYamlBoolean,
    construct: constructYamlBoolean,
    predicate: isBoolean,
    represent: {
      lowercase: function(object) {
        return object ? "true" : "false";
      },
      uppercase: function(object) {
        return object ? "TRUE" : "FALSE";
      },
      camelcase: function(object) {
        return object ? "True" : "False";
      }
    },
    defaultStyle: "lowercase"
  });
  return bool;
}
var int;
var hasRequiredInt;
function requireInt() {
  if (hasRequiredInt)
    return int;
  hasRequiredInt = 1;
  const common2 = requireCommon();
  const Type2 = requireType();
  function isHexCode(c) {
    return c >= 48 && c <= 57 || c >= 65 && c <= 70 || c >= 97 && c <= 102;
  }
  function isOctCode(c) {
    return c >= 48 && c <= 55;
  }
  function isDecCode(c) {
    return c >= 48 && c <= 57;
  }
  function resolveYamlInteger(data) {
    if (data === null)
      return false;
    const max = data.length;
    let index = 0;
    let hasDigits = false;
    if (!max)
      return false;
    let ch = data[index];
    if (ch === "-" || ch === "+") {
      ch = data[++index];
    }
    if (ch === "0") {
      if (index + 1 === max)
        return true;
      ch = data[++index];
      if (ch === "b") {
        index++;
        for (;index < max; index++) {
          ch = data[index];
          if (ch !== "0" && ch !== "1")
            return false;
          hasDigits = true;
        }
        return hasDigits && isFinite(parseYamlInteger(data));
      }
      if (ch === "x") {
        index++;
        for (;index < max; index++) {
          if (!isHexCode(data.charCodeAt(index)))
            return false;
          hasDigits = true;
        }
        return hasDigits && isFinite(parseYamlInteger(data));
      }
      if (ch === "o") {
        index++;
        for (;index < max; index++) {
          if (!isOctCode(data.charCodeAt(index)))
            return false;
          hasDigits = true;
        }
        return hasDigits && isFinite(parseYamlInteger(data));
      }
    }
    for (;index < max; index++) {
      if (!isDecCode(data.charCodeAt(index))) {
        return false;
      }
      hasDigits = true;
    }
    if (!hasDigits)
      return false;
    return isFinite(parseYamlInteger(data));
  }
  function parseYamlInteger(data) {
    let value = data;
    let sign = 1;
    let ch = value[0];
    if (ch === "-" || ch === "+") {
      if (ch === "-")
        sign = -1;
      value = value.slice(1);
      ch = value[0];
    }
    if (value === "0")
      return 0;
    if (ch === "0") {
      if (value[1] === "b")
        return sign * parseInt(value.slice(2), 2);
      if (value[1] === "x")
        return sign * parseInt(value.slice(2), 16);
      if (value[1] === "o")
        return sign * parseInt(value.slice(2), 8);
    }
    return sign * parseInt(value, 10);
  }
  function constructYamlInteger(data) {
    return parseYamlInteger(data);
  }
  function isInteger(object) {
    return Object.prototype.toString.call(object) === "[object Number]" && (object % 1 === 0 && !common2.isNegativeZero(object));
  }
  int = new Type2("tag:yaml.org,2002:int", {
    kind: "scalar",
    resolve: resolveYamlInteger,
    construct: constructYamlInteger,
    predicate: isInteger,
    represent: {
      binary: function(obj) {
        return obj >= 0 ? "0b" + obj.toString(2) : "-0b" + obj.toString(2).slice(1);
      },
      octal: function(obj) {
        return obj >= 0 ? "0o" + obj.toString(8) : "-0o" + obj.toString(8).slice(1);
      },
      decimal: function(obj) {
        return obj.toString(10);
      },
      hexadecimal: function(obj) {
        return obj >= 0 ? "0x" + obj.toString(16).toUpperCase() : "-0x" + obj.toString(16).toUpperCase().slice(1);
      }
    },
    defaultStyle: "decimal",
    styleAliases: {
      binary: [2, "bin"],
      octal: [8, "oct"],
      decimal: [10, "dec"],
      hexadecimal: [16, "hex"]
    }
  });
  return int;
}
var float;
var hasRequiredFloat;
function requireFloat() {
  if (hasRequiredFloat)
    return float;
  hasRequiredFloat = 1;
  const common2 = requireCommon();
  const Type2 = requireType();
  const YAML_FLOAT_PATTERN = new RegExp("^(?:[-+]?(?:[0-9]+)(?:\\.[0-9]*)?(?:[eE][-+]?[0-9]+)?|\\.[0-9]+(?:[eE][-+]?[0-9]+)?|[-+]?\\.(?:inf|Inf|INF)|\\.(?:nan|NaN|NAN))$");
  const YAML_FLOAT_SPECIAL_PATTERN = new RegExp("^(?:[-+]?\\.(?:inf|Inf|INF)|\\.(?:nan|NaN|NAN))$");
  function resolveYamlFloat(data) {
    if (data === null)
      return false;
    if (!YAML_FLOAT_PATTERN.test(data)) {
      return false;
    }
    if (isFinite(parseFloat(data, 10))) {
      return true;
    }
    return YAML_FLOAT_SPECIAL_PATTERN.test(data);
  }
  function constructYamlFloat(data) {
    let value = data.toLowerCase();
    const sign = value[0] === "-" ? -1 : 1;
    if ("+-".indexOf(value[0]) >= 0) {
      value = value.slice(1);
    }
    if (value === ".inf") {
      return sign === 1 ? Number.POSITIVE_INFINITY : Number.NEGATIVE_INFINITY;
    } else if (value === ".nan") {
      return NaN;
    }
    return sign * parseFloat(value, 10);
  }
  const SCIENTIFIC_WITHOUT_DOT = /^[-+]?[0-9]+e/;
  function representYamlFloat(object, style) {
    if (isNaN(object)) {
      switch (style) {
        case "lowercase":
          return ".nan";
        case "uppercase":
          return ".NAN";
        case "camelcase":
          return ".NaN";
      }
    } else if (Number.POSITIVE_INFINITY === object) {
      switch (style) {
        case "lowercase":
          return ".inf";
        case "uppercase":
          return ".INF";
        case "camelcase":
          return ".Inf";
      }
    } else if (Number.NEGATIVE_INFINITY === object) {
      switch (style) {
        case "lowercase":
          return "-.inf";
        case "uppercase":
          return "-.INF";
        case "camelcase":
          return "-.Inf";
      }
    } else if (common2.isNegativeZero(object)) {
      return "-0.0";
    }
    const res = object.toString(10);
    return SCIENTIFIC_WITHOUT_DOT.test(res) ? res.replace("e", ".e") : res;
  }
  function isFloat(object) {
    return Object.prototype.toString.call(object) === "[object Number]" && (object % 1 !== 0 || common2.isNegativeZero(object));
  }
  float = new Type2("tag:yaml.org,2002:float", {
    kind: "scalar",
    resolve: resolveYamlFloat,
    construct: constructYamlFloat,
    predicate: isFloat,
    represent: representYamlFloat,
    defaultStyle: "lowercase"
  });
  return float;
}
var json;
var hasRequiredJson;
function requireJson() {
  if (hasRequiredJson)
    return json;
  hasRequiredJson = 1;
  json = requireFailsafe().extend({
    implicit: [
      require_null(),
      requireBool(),
      requireInt(),
      requireFloat()
    ]
  });
  return json;
}
var core;
var hasRequiredCore;
function requireCore() {
  if (hasRequiredCore)
    return core;
  hasRequiredCore = 1;
  core = requireJson();
  return core;
}
var timestamp;
var hasRequiredTimestamp;
function requireTimestamp() {
  if (hasRequiredTimestamp)
    return timestamp;
  hasRequiredTimestamp = 1;
  const Type2 = requireType();
  const YAML_DATE_REGEXP = new RegExp("^([0-9][0-9][0-9][0-9])-([0-9][0-9])-([0-9][0-9])$");
  const YAML_TIMESTAMP_REGEXP = new RegExp("^([0-9][0-9][0-9][0-9])-([0-9][0-9]?)-([0-9][0-9]?)(?:[Tt]|[ \\t]+)([0-9][0-9]?):([0-9][0-9]):([0-9][0-9])(?:\\.([0-9]*))?(?:[ \\t]*(Z|([-+])([0-9][0-9]?)(?::([0-9][0-9]))?))?$");
  function resolveYamlTimestamp(data) {
    if (data === null)
      return false;
    if (YAML_DATE_REGEXP.exec(data) !== null)
      return true;
    if (YAML_TIMESTAMP_REGEXP.exec(data) !== null)
      return true;
    return false;
  }
  function constructYamlTimestamp(data) {
    let fraction = 0;
    let delta = null;
    let match = YAML_DATE_REGEXP.exec(data);
    if (match === null)
      match = YAML_TIMESTAMP_REGEXP.exec(data);
    if (match === null)
      throw new Error("Date resolve error");
    const year = +match[1];
    const month = +match[2] - 1;
    const day = +match[3];
    if (!match[4]) {
      return new Date(Date.UTC(year, month, day));
    }
    const hour = +match[4];
    const minute = +match[5];
    const second = +match[6];
    if (match[7]) {
      fraction = match[7].slice(0, 3);
      while (fraction.length < 3) {
        fraction += "0";
      }
      fraction = +fraction;
    }
    if (match[9]) {
      const tzHour = +match[10];
      const tzMinute = +(match[11] || 0);
      delta = (tzHour * 60 + tzMinute) * 60000;
      if (match[9] === "-")
        delta = -delta;
    }
    const date = new Date(Date.UTC(year, month, day, hour, minute, second, fraction));
    if (delta)
      date.setTime(date.getTime() - delta);
    return date;
  }
  function representYamlTimestamp(object) {
    return object.toISOString();
  }
  timestamp = new Type2("tag:yaml.org,2002:timestamp", {
    kind: "scalar",
    resolve: resolveYamlTimestamp,
    construct: constructYamlTimestamp,
    instanceOf: Date,
    represent: representYamlTimestamp
  });
  return timestamp;
}
var merge;
var hasRequiredMerge;
function requireMerge() {
  if (hasRequiredMerge)
    return merge;
  hasRequiredMerge = 1;
  const Type2 = requireType();
  function resolveYamlMerge(data) {
    return data === "<<" || data === null;
  }
  merge = new Type2("tag:yaml.org,2002:merge", {
    kind: "scalar",
    resolve: resolveYamlMerge
  });
  return merge;
}
var binary;
var hasRequiredBinary;
function requireBinary() {
  if (hasRequiredBinary)
    return binary;
  hasRequiredBinary = 1;
  const Type2 = requireType();
  const BASE64_MAP = `ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/=
\r`;
  function resolveYamlBinary(data) {
    if (data === null)
      return false;
    let bitlen = 0;
    const max = data.length;
    const map2 = BASE64_MAP;
    for (let idx = 0;idx < max; idx++) {
      const code = map2.indexOf(data.charAt(idx));
      if (code > 64)
        continue;
      if (code < 0)
        return false;
      bitlen += 6;
    }
    return bitlen % 8 === 0;
  }
  function constructYamlBinary(data) {
    const input = data.replace(/[\r\n=]/g, "");
    const max = input.length;
    const map2 = BASE64_MAP;
    let bits = 0;
    const result = [];
    for (let idx = 0;idx < max; idx++) {
      if (idx % 4 === 0 && idx) {
        result.push(bits >> 16 & 255);
        result.push(bits >> 8 & 255);
        result.push(bits & 255);
      }
      bits = bits << 6 | map2.indexOf(input.charAt(idx));
    }
    const tailbits = max % 4 * 6;
    if (tailbits === 0) {
      result.push(bits >> 16 & 255);
      result.push(bits >> 8 & 255);
      result.push(bits & 255);
    } else if (tailbits === 18) {
      result.push(bits >> 10 & 255);
      result.push(bits >> 2 & 255);
    } else if (tailbits === 12) {
      result.push(bits >> 4 & 255);
    }
    return new Uint8Array(result);
  }
  function representYamlBinary(object) {
    let result = "";
    let bits = 0;
    const max = object.length;
    const map2 = BASE64_MAP;
    for (let idx = 0;idx < max; idx++) {
      if (idx % 3 === 0 && idx) {
        result += map2[bits >> 18 & 63];
        result += map2[bits >> 12 & 63];
        result += map2[bits >> 6 & 63];
        result += map2[bits & 63];
      }
      bits = (bits << 8) + object[idx];
    }
    const tail = max % 3;
    if (tail === 0) {
      result += map2[bits >> 18 & 63];
      result += map2[bits >> 12 & 63];
      result += map2[bits >> 6 & 63];
      result += map2[bits & 63];
    } else if (tail === 2) {
      result += map2[bits >> 10 & 63];
      result += map2[bits >> 4 & 63];
      result += map2[bits << 2 & 63];
      result += map2[64];
    } else if (tail === 1) {
      result += map2[bits >> 2 & 63];
      result += map2[bits << 4 & 63];
      result += map2[64];
      result += map2[64];
    }
    return result;
  }
  function isBinary(obj) {
    return Object.prototype.toString.call(obj) === "[object Uint8Array]";
  }
  binary = new Type2("tag:yaml.org,2002:binary", {
    kind: "scalar",
    resolve: resolveYamlBinary,
    construct: constructYamlBinary,
    predicate: isBinary,
    represent: representYamlBinary
  });
  return binary;
}
var omap;
var hasRequiredOmap;
function requireOmap() {
  if (hasRequiredOmap)
    return omap;
  hasRequiredOmap = 1;
  const Type2 = requireType();
  const _hasOwnProperty = Object.prototype.hasOwnProperty;
  const _toString = Object.prototype.toString;
  function resolveYamlOmap(data) {
    if (data === null)
      return true;
    const objectKeys = {};
    const object = data;
    for (let index = 0, length = object.length;index < length; index += 1) {
      const pair = object[index];
      let pairHasKey = false;
      if (_toString.call(pair) !== "[object Object]")
        return false;
      let pairKey;
      for (pairKey in pair) {
        if (_hasOwnProperty.call(pair, pairKey)) {
          if (!pairHasKey)
            pairHasKey = true;
          else
            return false;
        }
      }
      if (!pairHasKey)
        return false;
      if (_hasOwnProperty.call(objectKeys, pairKey))
        return false;
      Object.defineProperty(objectKeys, pairKey, { value: true });
    }
    return true;
  }
  function constructYamlOmap(data) {
    return data !== null ? data : [];
  }
  omap = new Type2("tag:yaml.org,2002:omap", {
    kind: "sequence",
    resolve: resolveYamlOmap,
    construct: constructYamlOmap
  });
  return omap;
}
var pairs;
var hasRequiredPairs;
function requirePairs() {
  if (hasRequiredPairs)
    return pairs;
  hasRequiredPairs = 1;
  const Type2 = requireType();
  const _toString = Object.prototype.toString;
  function resolveYamlPairs(data) {
    if (data === null)
      return true;
    const object = data;
    const result = new Array(object.length);
    for (let index = 0, length = object.length;index < length; index += 1) {
      const pair = object[index];
      if (_toString.call(pair) !== "[object Object]")
        return false;
      const keys = Object.keys(pair);
      if (keys.length !== 1)
        return false;
      result[index] = [keys[0], pair[keys[0]]];
    }
    return true;
  }
  function constructYamlPairs(data) {
    if (data === null)
      return [];
    const object = data;
    const result = new Array(object.length);
    for (let index = 0, length = object.length;index < length; index += 1) {
      const pair = object[index];
      const keys = Object.keys(pair);
      result[index] = [keys[0], pair[keys[0]]];
    }
    return result;
  }
  pairs = new Type2("tag:yaml.org,2002:pairs", {
    kind: "sequence",
    resolve: resolveYamlPairs,
    construct: constructYamlPairs
  });
  return pairs;
}
var set;
var hasRequiredSet;
function requireSet() {
  if (hasRequiredSet)
    return set;
  hasRequiredSet = 1;
  const Type2 = requireType();
  const _hasOwnProperty = Object.prototype.hasOwnProperty;
  function resolveYamlSet(data) {
    if (data === null)
      return true;
    const object = data;
    for (const key in object) {
      if (_hasOwnProperty.call(object, key)) {
        if (object[key] !== null)
          return false;
      }
    }
    return true;
  }
  function constructYamlSet(data) {
    return data !== null ? data : {};
  }
  set = new Type2("tag:yaml.org,2002:set", {
    kind: "mapping",
    resolve: resolveYamlSet,
    construct: constructYamlSet
  });
  return set;
}
var _default;
var hasRequired_default;
function require_default() {
  if (hasRequired_default)
    return _default;
  hasRequired_default = 1;
  _default = requireCore().extend({
    implicit: [
      requireTimestamp(),
      requireMerge()
    ],
    explicit: [
      requireBinary(),
      requireOmap(),
      requirePairs(),
      requireSet()
    ]
  });
  return _default;
}
var hasRequiredLoader;
function requireLoader() {
  if (hasRequiredLoader)
    return loader;
  hasRequiredLoader = 1;
  const common2 = requireCommon();
  const YAMLException2 = requireException();
  const makeSnippet = requireSnippet();
  const DEFAULT_SCHEMA2 = require_default();
  const _hasOwnProperty = Object.prototype.hasOwnProperty;
  const CONTEXT_FLOW_IN = 1;
  const CONTEXT_FLOW_OUT = 2;
  const CONTEXT_BLOCK_IN = 3;
  const CONTEXT_BLOCK_OUT = 4;
  const CHOMPING_CLIP = 1;
  const CHOMPING_STRIP = 2;
  const CHOMPING_KEEP = 3;
  const PATTERN_NON_PRINTABLE = /[\x00-\x08\x0B\x0C\x0E-\x1F\x7F-\x84\x86-\x9F\uFFFE\uFFFF]|[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?:[^\uD800-\uDBFF]|^)[\uDC00-\uDFFF]/;
  const PATTERN_NON_ASCII_LINE_BREAKS = /[\x85\u2028\u2029]/;
  const PATTERN_FLOW_INDICATORS = /[,\[\]{}]/;
  const PATTERN_TAG_HANDLE = /^(?:!|!!|![0-9A-Za-z-]+!)$/;
  const PATTERN_TAG_URI = /^(?:!|[^,\[\]{}])(?:%[0-9a-f]{2}|[0-9a-z\-#;/?:@&=+$,_.!~*'()\[\]])*$/i;
  function _class(obj) {
    return Object.prototype.toString.call(obj);
  }
  function isEol(c) {
    return c === 10 || c === 13;
  }
  function isWhiteSpace(c) {
    return c === 9 || c === 32;
  }
  function isWsOrEol(c) {
    return c === 9 || c === 32 || c === 10 || c === 13;
  }
  function isFlowIndicator(c) {
    return c === 44 || c === 91 || c === 93 || c === 123 || c === 125;
  }
  function fromHexCode(c) {
    if (c >= 48 && c <= 57) {
      return c - 48;
    }
    const lc = c | 32;
    if (lc >= 97 && lc <= 102) {
      return lc - 97 + 10;
    }
    return -1;
  }
  function escapedHexLen(c) {
    if (c === 120) {
      return 2;
    }
    if (c === 117) {
      return 4;
    }
    if (c === 85) {
      return 8;
    }
    return 0;
  }
  function fromDecimalCode(c) {
    if (c >= 48 && c <= 57) {
      return c - 48;
    }
    return -1;
  }
  function simpleEscapeSequence(c) {
    switch (c) {
      case 48:
        return "\x00";
      case 97:
        return "\x07";
      case 98:
        return "\b";
      case 116:
        return "\t";
      case 9:
        return "\t";
      case 110:
        return `
`;
      case 118:
        return "\v";
      case 102:
        return "\f";
      case 114:
        return "\r";
      case 101:
        return "\x1B";
      case 32:
        return " ";
      case 34:
        return '"';
      case 47:
        return "/";
      case 92:
        return "\\";
      case 78:
        return "";
      case 95:
        return " ";
      case 76:
        return "\u2028";
      case 80:
        return "\u2029";
      default:
        return "";
    }
  }
  function charFromCodepoint(c) {
    if (c <= 65535) {
      return String.fromCharCode(c);
    }
    return String.fromCharCode((c - 65536 >> 10) + 55296, (c - 65536 & 1023) + 56320);
  }
  function setProperty(object, key, value) {
    if (key === "__proto__") {
      Object.defineProperty(object, key, {
        configurable: true,
        enumerable: true,
        writable: true,
        value
      });
    } else {
      object[key] = value;
    }
  }
  const simpleEscapeCheck = new Array(256);
  const simpleEscapeMap = new Array(256);
  for (let i = 0;i < 256; i++) {
    simpleEscapeCheck[i] = simpleEscapeSequence(i) ? 1 : 0;
    simpleEscapeMap[i] = simpleEscapeSequence(i);
  }
  function State(input, options) {
    this.input = input;
    this.filename = options["filename"] || null;
    this.schema = options["schema"] || DEFAULT_SCHEMA2;
    this.onWarning = options["onWarning"] || null;
    this.legacy = options["legacy"] || false;
    this.json = options["json"] || false;
    this.listener = options["listener"] || null;
    this.maxDepth = typeof options["maxDepth"] === "number" ? options["maxDepth"] : 100;
    this.maxTotalMergeKeys = typeof options["maxTotalMergeKeys"] === "number" ? options["maxTotalMergeKeys"] : 1e4;
    this.implicitTypes = this.schema.compiledImplicit;
    this.typeMap = this.schema.compiledTypeMap;
    this.length = input.length;
    this.position = 0;
    this.line = 0;
    this.lineStart = 0;
    this.lineIndent = 0;
    this.depth = 0;
    this.totalMergeKeys = 0;
    this.firstTabInLine = -1;
    this.documents = [];
    this.anchorMapTransactions = [];
  }
  function generateError(state, message) {
    const mark = {
      name: state.filename,
      buffer: state.input.slice(0, -1),
      position: state.position,
      line: state.line,
      column: state.position - state.lineStart
    };
    mark.snippet = makeSnippet(mark);
    return new YAMLException2(message, mark);
  }
  function throwError(state, message) {
    throw generateError(state, message);
  }
  function throwWarning(state, message) {
    if (state.onWarning) {
      state.onWarning.call(null, generateError(state, message));
    }
  }
  function storeAnchor(state, name, value) {
    const transactions = state.anchorMapTransactions;
    if (transactions.length !== 0) {
      const transaction = transactions[transactions.length - 1];
      if (!_hasOwnProperty.call(transaction, name)) {
        transaction[name] = {
          existed: _hasOwnProperty.call(state.anchorMap, name),
          value: state.anchorMap[name]
        };
      }
    }
    state.anchorMap[name] = value;
  }
  function beginAnchorTransaction(state) {
    state.anchorMapTransactions.push(/* @__PURE__ */ Object.create(null));
  }
  function commitAnchorTransaction(state) {
    const transaction = state.anchorMapTransactions.pop();
    const transactions = state.anchorMapTransactions;
    if (transactions.length === 0)
      return;
    const parent = transactions[transactions.length - 1];
    const names = Object.keys(transaction);
    for (let index = 0, length = names.length;index < length; index += 1) {
      const name = names[index];
      if (!_hasOwnProperty.call(parent, name)) {
        parent[name] = transaction[name];
      }
    }
  }
  function rollbackAnchorTransaction(state) {
    const transaction = state.anchorMapTransactions.pop();
    const names = Object.keys(transaction);
    for (let index = names.length - 1;index >= 0; index -= 1) {
      const entry = transaction[names[index]];
      if (entry.existed) {
        state.anchorMap[names[index]] = entry.value;
      } else {
        delete state.anchorMap[names[index]];
      }
    }
  }
  function snapshotState(state) {
    return {
      position: state.position,
      line: state.line,
      lineStart: state.lineStart,
      lineIndent: state.lineIndent,
      firstTabInLine: state.firstTabInLine,
      tag: state.tag,
      anchor: state.anchor,
      kind: state.kind,
      result: state.result
    };
  }
  function restoreState(state, snapshot) {
    state.position = snapshot.position;
    state.line = snapshot.line;
    state.lineStart = snapshot.lineStart;
    state.lineIndent = snapshot.lineIndent;
    state.firstTabInLine = snapshot.firstTabInLine;
    state.tag = snapshot.tag;
    state.anchor = snapshot.anchor;
    state.kind = snapshot.kind;
    state.result = snapshot.result;
  }
  const directiveHandlers = {
    YAML: function handleYamlDirective(state, name, args) {
      if (state.version !== null) {
        throwError(state, "duplication of %YAML directive");
      }
      if (args.length !== 1) {
        throwError(state, "YAML directive accepts exactly one argument");
      }
      const match = /^([0-9]+)\.([0-9]+)$/.exec(args[0]);
      if (match === null) {
        throwError(state, "ill-formed argument of the YAML directive");
      }
      const major = parseInt(match[1], 10);
      const minor = parseInt(match[2], 10);
      if (major !== 1) {
        throwError(state, "unacceptable YAML version of the document");
      }
      state.version = args[0];
      state.checkLineBreaks = minor < 2;
      if (minor !== 1 && minor !== 2) {
        throwWarning(state, "unsupported YAML version of the document");
      }
    },
    TAG: function handleTagDirective(state, name, args) {
      let prefix;
      if (args.length !== 2) {
        throwError(state, "TAG directive accepts exactly two arguments");
      }
      const handle = args[0];
      prefix = args[1];
      if (!PATTERN_TAG_HANDLE.test(handle)) {
        throwError(state, "ill-formed tag handle (first argument) of the TAG directive");
      }
      if (_hasOwnProperty.call(state.tagMap, handle)) {
        throwError(state, 'there is a previously declared suffix for "' + handle + '" tag handle');
      }
      if (!PATTERN_TAG_URI.test(prefix)) {
        throwError(state, "ill-formed tag prefix (second argument) of the TAG directive");
      }
      try {
        prefix = decodeURIComponent(prefix);
      } catch (err) {
        throwError(state, "tag prefix is malformed: " + prefix);
      }
      state.tagMap[handle] = prefix;
    }
  };
  function captureSegment(state, start, end, checkJson) {
    if (start < end) {
      const _result = state.input.slice(start, end);
      if (checkJson) {
        for (let _position = 0, _length = _result.length;_position < _length; _position += 1) {
          const _character = _result.charCodeAt(_position);
          if (!(_character === 9 || _character >= 32 && _character <= 1114111)) {
            throwError(state, "expected valid JSON character");
          }
        }
      } else if (PATTERN_NON_PRINTABLE.test(_result)) {
        throwError(state, "the stream contains non-printable characters");
      }
      state.result += _result;
    }
  }
  function chargeMergeWork(state) {
    state.totalMergeKeys++;
    if (state.maxTotalMergeKeys !== -1 && state.totalMergeKeys > state.maxTotalMergeKeys) {
      throwError(state, "merge keys exceeded maxTotalMergeKeys (" + state.maxTotalMergeKeys + ")");
    }
  }
  function mergeMappings(state, destination, source, overridableKeys) {
    if (!common2.isObject(source)) {
      throwError(state, "cannot merge mappings; the provided source object is unacceptable");
    }
    chargeMergeWork(state);
    const sourceKeys = Object.keys(source);
    for (let index = 0, quantity = sourceKeys.length;index < quantity; index += 1) {
      const key = sourceKeys[index];
      chargeMergeWork(state);
      if (!_hasOwnProperty.call(destination, key)) {
        setProperty(destination, key, source[key]);
        overridableKeys[key] = true;
      }
    }
  }
  function storeMappingPair(state, _result, overridableKeys, keyTag, keyNode, valueNode, startLine, startLineStart, startPos) {
    if (Array.isArray(keyNode)) {
      keyNode = Array.prototype.slice.call(keyNode);
      for (let index = 0, quantity = keyNode.length;index < quantity; index += 1) {
        if (Array.isArray(keyNode[index])) {
          throwError(state, "nested arrays are not supported inside keys");
        }
        if (typeof keyNode === "object" && _class(keyNode[index]) === "[object Object]") {
          keyNode[index] = "[object Object]";
        }
      }
    }
    if (typeof keyNode === "object" && _class(keyNode) === "[object Object]") {
      keyNode = "[object Object]";
    }
    keyNode = String(keyNode);
    if (_result === null) {
      _result = {};
    }
    if (keyTag === "tag:yaml.org,2002:merge") {
      if (Array.isArray(valueNode)) {
        if (valueNode.length > 100) {
          throwError(state, "abnormal merge sequence size");
        }
        for (let index = 0, quantity = valueNode.length;index < quantity; index += 1) {
          mergeMappings(state, _result, valueNode[index], overridableKeys);
        }
      } else {
        mergeMappings(state, _result, valueNode, overridableKeys);
      }
    } else {
      if (!state.json && !_hasOwnProperty.call(overridableKeys, keyNode) && _hasOwnProperty.call(_result, keyNode)) {
        state.line = startLine || state.line;
        state.lineStart = startLineStart || state.lineStart;
        state.position = startPos || state.position;
        throwError(state, "duplicated mapping key");
      }
      setProperty(_result, keyNode, valueNode);
      delete overridableKeys[keyNode];
    }
    return _result;
  }
  function readLineBreak(state) {
    const ch = state.input.charCodeAt(state.position);
    if (ch === 10) {
      state.position++;
    } else if (ch === 13) {
      state.position++;
      if (state.input.charCodeAt(state.position) === 10) {
        state.position++;
      }
    } else {
      throwError(state, "a line break is expected");
    }
    state.line += 1;
    state.lineStart = state.position;
    state.firstTabInLine = -1;
  }
  function skipSeparationSpace(state, allowComments, checkIndent) {
    let lineBreaks = 0;
    let ch = state.input.charCodeAt(state.position);
    while (ch !== 0) {
      while (isWhiteSpace(ch)) {
        if (ch === 9 && state.firstTabInLine === -1) {
          state.firstTabInLine = state.position;
        }
        ch = state.input.charCodeAt(++state.position);
      }
      if (allowComments && ch === 35) {
        do {
          ch = state.input.charCodeAt(++state.position);
        } while (ch !== 10 && ch !== 13 && ch !== 0);
      }
      if (isEol(ch)) {
        readLineBreak(state);
        ch = state.input.charCodeAt(state.position);
        lineBreaks++;
        state.lineIndent = 0;
        while (ch === 32) {
          state.lineIndent++;
          ch = state.input.charCodeAt(++state.position);
        }
      } else {
        break;
      }
    }
    if (checkIndent !== -1 && lineBreaks !== 0 && state.lineIndent < checkIndent) {
      throwWarning(state, "deficient indentation");
    }
    return lineBreaks;
  }
  function testDocumentSeparator(state) {
    let _position = state.position;
    let ch = state.input.charCodeAt(_position);
    if ((ch === 45 || ch === 46) && ch === state.input.charCodeAt(_position + 1) && ch === state.input.charCodeAt(_position + 2)) {
      _position += 3;
      ch = state.input.charCodeAt(_position);
      if (ch === 0 || isWsOrEol(ch)) {
        return true;
      }
    }
    return false;
  }
  function writeFoldedLines(state, count) {
    if (count === 1) {
      state.result += " ";
    } else if (count > 1) {
      state.result += common2.repeat(`
`, count - 1);
    }
  }
  function readPlainScalar(state, nodeIndent, withinFlowCollection) {
    let captureStart;
    let captureEnd;
    let hasPendingContent;
    let _line;
    let _lineStart;
    let _lineIndent;
    const _kind = state.kind;
    const _result = state.result;
    let ch = state.input.charCodeAt(state.position);
    if (isWsOrEol(ch) || isFlowIndicator(ch) || ch === 35 || ch === 38 || ch === 42 || ch === 33 || ch === 124 || ch === 62 || ch === 39 || ch === 34 || ch === 37 || ch === 64 || ch === 96) {
      return false;
    }
    if (ch === 63 || ch === 45) {
      const following = state.input.charCodeAt(state.position + 1);
      if (isWsOrEol(following) || withinFlowCollection && isFlowIndicator(following)) {
        return false;
      }
    }
    state.kind = "scalar";
    state.result = "";
    captureStart = captureEnd = state.position;
    hasPendingContent = false;
    while (ch !== 0) {
      if (ch === 58) {
        const following = state.input.charCodeAt(state.position + 1);
        if (isWsOrEol(following) || withinFlowCollection && isFlowIndicator(following)) {
          break;
        }
      } else if (ch === 35) {
        const preceding = state.input.charCodeAt(state.position - 1);
        if (isWsOrEol(preceding)) {
          break;
        }
      } else if (state.position === state.lineStart && testDocumentSeparator(state) || withinFlowCollection && isFlowIndicator(ch)) {
        break;
      } else if (isEol(ch)) {
        _line = state.line;
        _lineStart = state.lineStart;
        _lineIndent = state.lineIndent;
        skipSeparationSpace(state, false, -1);
        if (state.lineIndent >= nodeIndent) {
          hasPendingContent = true;
          ch = state.input.charCodeAt(state.position);
          continue;
        } else {
          state.position = captureEnd;
          state.line = _line;
          state.lineStart = _lineStart;
          state.lineIndent = _lineIndent;
          break;
        }
      }
      if (hasPendingContent) {
        captureSegment(state, captureStart, captureEnd, false);
        writeFoldedLines(state, state.line - _line);
        captureStart = captureEnd = state.position;
        hasPendingContent = false;
      }
      if (!isWhiteSpace(ch)) {
        captureEnd = state.position + 1;
      }
      ch = state.input.charCodeAt(++state.position);
    }
    captureSegment(state, captureStart, captureEnd, false);
    if (state.result) {
      return true;
    }
    state.kind = _kind;
    state.result = _result;
    return false;
  }
  function readSingleQuotedScalar(state, nodeIndent) {
    let captureStart;
    let captureEnd;
    let ch = state.input.charCodeAt(state.position);
    if (ch !== 39) {
      return false;
    }
    state.kind = "scalar";
    state.result = "";
    state.position++;
    captureStart = captureEnd = state.position;
    while ((ch = state.input.charCodeAt(state.position)) !== 0) {
      if (ch === 39) {
        captureSegment(state, captureStart, state.position, true);
        ch = state.input.charCodeAt(++state.position);
        if (ch === 39) {
          captureStart = state.position;
          state.position++;
          captureEnd = state.position;
        } else {
          return true;
        }
      } else if (isEol(ch)) {
        captureSegment(state, captureStart, captureEnd, true);
        writeFoldedLines(state, skipSeparationSpace(state, false, nodeIndent));
        captureStart = captureEnd = state.position;
      } else if (state.position === state.lineStart && testDocumentSeparator(state)) {
        throwError(state, "unexpected end of the document within a single quoted scalar");
      } else {
        state.position++;
        if (!isWhiteSpace(ch)) {
          captureEnd = state.position;
        }
      }
    }
    throwError(state, "unexpected end of the stream within a single quoted scalar");
  }
  function readDoubleQuotedScalar(state, nodeIndent) {
    let captureStart;
    let captureEnd;
    let tmp;
    let ch = state.input.charCodeAt(state.position);
    if (ch !== 34) {
      return false;
    }
    state.kind = "scalar";
    state.result = "";
    state.position++;
    captureStart = captureEnd = state.position;
    while ((ch = state.input.charCodeAt(state.position)) !== 0) {
      if (ch === 34) {
        captureSegment(state, captureStart, state.position, true);
        state.position++;
        return true;
      } else if (ch === 92) {
        captureSegment(state, captureStart, state.position, true);
        ch = state.input.charCodeAt(++state.position);
        if (isEol(ch)) {
          skipSeparationSpace(state, false, nodeIndent);
        } else if (ch < 256 && simpleEscapeCheck[ch]) {
          state.result += simpleEscapeMap[ch];
          state.position++;
        } else if ((tmp = escapedHexLen(ch)) > 0) {
          let hexLength = tmp;
          let hexResult = 0;
          for (;hexLength > 0; hexLength--) {
            ch = state.input.charCodeAt(++state.position);
            if ((tmp = fromHexCode(ch)) >= 0) {
              hexResult = (hexResult << 4) + tmp;
            } else {
              throwError(state, "expected hexadecimal character");
            }
          }
          state.result += charFromCodepoint(hexResult);
          state.position++;
        } else {
          throwError(state, "unknown escape sequence");
        }
        captureStart = captureEnd = state.position;
      } else if (isEol(ch)) {
        captureSegment(state, captureStart, captureEnd, true);
        writeFoldedLines(state, skipSeparationSpace(state, false, nodeIndent));
        captureStart = captureEnd = state.position;
      } else if (state.position === state.lineStart && testDocumentSeparator(state)) {
        throwError(state, "unexpected end of the document within a double quoted scalar");
      } else {
        state.position++;
        if (!isWhiteSpace(ch)) {
          captureEnd = state.position;
        }
      }
    }
    throwError(state, "unexpected end of the stream within a double quoted scalar");
  }
  function readFlowCollection(state, nodeIndent) {
    let readNext = true;
    let _line;
    let _lineStart;
    let _pos;
    const _tag = state.tag;
    let _result;
    const _anchor = state.anchor;
    let terminator;
    let isPair;
    let isExplicitPair;
    let isMapping;
    const overridableKeys = /* @__PURE__ */ Object.create(null);
    let keyNode;
    let keyTag;
    let valueNode;
    let ch = state.input.charCodeAt(state.position);
    if (ch === 91) {
      terminator = 93;
      isMapping = false;
      _result = [];
    } else if (ch === 123) {
      terminator = 125;
      isMapping = true;
      _result = {};
    } else {
      return false;
    }
    if (state.anchor !== null) {
      storeAnchor(state, state.anchor, _result);
    }
    ch = state.input.charCodeAt(++state.position);
    while (ch !== 0) {
      skipSeparationSpace(state, true, nodeIndent);
      ch = state.input.charCodeAt(state.position);
      if (ch === terminator) {
        state.position++;
        state.tag = _tag;
        state.anchor = _anchor;
        state.kind = isMapping ? "mapping" : "sequence";
        state.result = _result;
        return true;
      } else if (!readNext) {
        throwError(state, "missed comma between flow collection entries");
      } else if (ch === 44) {
        throwError(state, "expected the node content, but found ','");
      }
      keyTag = keyNode = valueNode = null;
      isPair = isExplicitPair = false;
      if (ch === 63) {
        const following = state.input.charCodeAt(state.position + 1);
        if (isWsOrEol(following)) {
          isPair = isExplicitPair = true;
          state.position++;
          skipSeparationSpace(state, true, nodeIndent);
        }
      }
      _line = state.line;
      _lineStart = state.lineStart;
      _pos = state.position;
      composeNode(state, nodeIndent, CONTEXT_FLOW_IN, false, true);
      keyTag = state.tag;
      keyNode = state.result;
      skipSeparationSpace(state, true, nodeIndent);
      ch = state.input.charCodeAt(state.position);
      if ((isExplicitPair || state.line === _line) && ch === 58) {
        isPair = true;
        ch = state.input.charCodeAt(++state.position);
        skipSeparationSpace(state, true, nodeIndent);
        composeNode(state, nodeIndent, CONTEXT_FLOW_IN, false, true);
        valueNode = state.result;
      }
      if (isMapping) {
        storeMappingPair(state, _result, overridableKeys, keyTag, keyNode, valueNode, _line, _lineStart, _pos);
      } else if (isPair) {
        _result.push(storeMappingPair(state, null, overridableKeys, keyTag, keyNode, valueNode, _line, _lineStart, _pos));
      } else {
        _result.push(keyNode);
      }
      skipSeparationSpace(state, true, nodeIndent);
      ch = state.input.charCodeAt(state.position);
      if (ch === 44) {
        readNext = true;
        ch = state.input.charCodeAt(++state.position);
      } else {
        readNext = false;
      }
    }
    throwError(state, "unexpected end of the stream within a flow collection");
  }
  function readBlockScalar(state, nodeIndent) {
    let folding;
    let chomping = CHOMPING_CLIP;
    let didReadContent = false;
    let detectedIndent = false;
    let textIndent = nodeIndent;
    let emptyLines = 0;
    let atMoreIndented = false;
    let tmp;
    let ch = state.input.charCodeAt(state.position);
    if (ch === 124) {
      folding = false;
    } else if (ch === 62) {
      folding = true;
    } else {
      return false;
    }
    state.kind = "scalar";
    state.result = "";
    while (ch !== 0) {
      ch = state.input.charCodeAt(++state.position);
      if (ch === 43 || ch === 45) {
        if (CHOMPING_CLIP === chomping) {
          chomping = ch === 43 ? CHOMPING_KEEP : CHOMPING_STRIP;
        } else {
          throwError(state, "repeat of a chomping mode identifier");
        }
      } else if ((tmp = fromDecimalCode(ch)) >= 0) {
        if (tmp === 0) {
          throwError(state, "bad explicit indentation width of a block scalar; it cannot be less than one");
        } else if (!detectedIndent) {
          textIndent = nodeIndent + tmp - 1;
          detectedIndent = true;
        } else {
          throwError(state, "repeat of an indentation width identifier");
        }
      } else {
        break;
      }
    }
    if (isWhiteSpace(ch)) {
      do {
        ch = state.input.charCodeAt(++state.position);
      } while (isWhiteSpace(ch));
      if (ch === 35) {
        do {
          ch = state.input.charCodeAt(++state.position);
        } while (!isEol(ch) && ch !== 0);
      }
    }
    while (ch !== 0) {
      readLineBreak(state);
      state.lineIndent = 0;
      ch = state.input.charCodeAt(state.position);
      while ((!detectedIndent || state.lineIndent < textIndent) && ch === 32) {
        state.lineIndent++;
        ch = state.input.charCodeAt(++state.position);
      }
      if (!detectedIndent && state.lineIndent > textIndent) {
        textIndent = state.lineIndent;
      }
      if (isEol(ch)) {
        emptyLines++;
        continue;
      }
      if (!detectedIndent && textIndent === 0) {
        throwError(state, "missing indentation for block scalar");
      }
      if (state.lineIndent < textIndent) {
        if (chomping === CHOMPING_KEEP) {
          state.result += common2.repeat(`
`, didReadContent ? 1 + emptyLines : emptyLines);
        } else if (chomping === CHOMPING_CLIP) {
          if (didReadContent) {
            state.result += `
`;
          }
        }
        break;
      }
      if (folding) {
        if (isWhiteSpace(ch)) {
          atMoreIndented = true;
          state.result += common2.repeat(`
`, didReadContent ? 1 + emptyLines : emptyLines);
        } else if (atMoreIndented) {
          atMoreIndented = false;
          state.result += common2.repeat(`
`, emptyLines + 1);
        } else if (emptyLines === 0) {
          if (didReadContent) {
            state.result += " ";
          }
        } else {
          state.result += common2.repeat(`
`, emptyLines);
        }
      } else {
        state.result += common2.repeat(`
`, didReadContent ? 1 + emptyLines : emptyLines);
      }
      didReadContent = true;
      detectedIndent = true;
      emptyLines = 0;
      const captureStart = state.position;
      while (!isEol(ch) && ch !== 0) {
        ch = state.input.charCodeAt(++state.position);
      }
      captureSegment(state, captureStart, state.position, false);
    }
    return true;
  }
  function readBlockSequence(state, nodeIndent) {
    const _tag = state.tag;
    const _anchor = state.anchor;
    const _result = [];
    let detected = false;
    if (state.firstTabInLine !== -1)
      return false;
    if (state.anchor !== null) {
      storeAnchor(state, state.anchor, _result);
    }
    let ch = state.input.charCodeAt(state.position);
    while (ch !== 0) {
      if (state.firstTabInLine !== -1) {
        state.position = state.firstTabInLine;
        throwError(state, "tab characters must not be used in indentation");
      }
      if (ch !== 45) {
        break;
      }
      const following = state.input.charCodeAt(state.position + 1);
      if (!isWsOrEol(following)) {
        break;
      }
      detected = true;
      state.position++;
      if (skipSeparationSpace(state, true, -1)) {
        if (state.lineIndent <= nodeIndent) {
          _result.push(null);
          ch = state.input.charCodeAt(state.position);
          continue;
        }
      }
      const _line = state.line;
      composeNode(state, nodeIndent, CONTEXT_BLOCK_IN, false, true);
      _result.push(state.result);
      skipSeparationSpace(state, true, -1);
      ch = state.input.charCodeAt(state.position);
      if ((state.line === _line || state.lineIndent > nodeIndent) && ch !== 0) {
        throwError(state, "bad indentation of a sequence entry");
      } else if (state.lineIndent < nodeIndent) {
        break;
      }
    }
    if (detected) {
      state.tag = _tag;
      state.anchor = _anchor;
      state.kind = "sequence";
      state.result = _result;
      return true;
    }
    return false;
  }
  function readBlockMapping(state, nodeIndent, flowIndent) {
    let allowCompact;
    let _keyLine;
    let _keyLineStart;
    let _keyPos;
    const _tag = state.tag;
    const _anchor = state.anchor;
    const _result = {};
    const overridableKeys = /* @__PURE__ */ Object.create(null);
    let keyTag = null;
    let keyNode = null;
    let valueNode = null;
    let atExplicitKey = false;
    let detected = false;
    if (state.firstTabInLine !== -1)
      return false;
    if (state.anchor !== null) {
      storeAnchor(state, state.anchor, _result);
    }
    let ch = state.input.charCodeAt(state.position);
    while (ch !== 0) {
      if (!atExplicitKey && state.firstTabInLine !== -1) {
        state.position = state.firstTabInLine;
        throwError(state, "tab characters must not be used in indentation");
      }
      const following = state.input.charCodeAt(state.position + 1);
      const _line = state.line;
      if ((ch === 63 || ch === 58) && isWsOrEol(following)) {
        if (ch === 63) {
          if (atExplicitKey) {
            storeMappingPair(state, _result, overridableKeys, keyTag, keyNode, null, _keyLine, _keyLineStart, _keyPos);
            keyTag = keyNode = valueNode = null;
          }
          detected = true;
          atExplicitKey = true;
          allowCompact = true;
        } else if (atExplicitKey) {
          atExplicitKey = false;
          allowCompact = true;
        } else {
          throwError(state, "incomplete explicit mapping pair; a key node is missed; or followed by a non-tabulated empty line");
        }
        state.position += 1;
        ch = following;
      } else {
        _keyLine = state.line;
        _keyLineStart = state.lineStart;
        _keyPos = state.position;
        if (!composeNode(state, flowIndent, CONTEXT_FLOW_OUT, false, true)) {
          break;
        }
        if (state.line === _line) {
          ch = state.input.charCodeAt(state.position);
          while (isWhiteSpace(ch)) {
            ch = state.input.charCodeAt(++state.position);
          }
          if (ch === 58) {
            ch = state.input.charCodeAt(++state.position);
            if (!isWsOrEol(ch)) {
              throwError(state, "a whitespace character is expected after the key-value separator within a block mapping");
            }
            if (atExplicitKey) {
              storeMappingPair(state, _result, overridableKeys, keyTag, keyNode, null, _keyLine, _keyLineStart, _keyPos);
              keyTag = keyNode = valueNode = null;
            }
            detected = true;
            atExplicitKey = false;
            allowCompact = false;
            keyTag = state.tag;
            keyNode = state.result;
          } else if (detected) {
            throwError(state, "can not read an implicit mapping pair; a colon is missed");
          } else {
            state.tag = _tag;
            state.anchor = _anchor;
            return true;
          }
        } else if (detected) {
          throwError(state, "can not read a block mapping entry; a multiline key may not be an implicit key");
        } else {
          state.tag = _tag;
          state.anchor = _anchor;
          return true;
        }
      }
      if (state.line === _line || state.lineIndent > nodeIndent) {
        if (atExplicitKey) {
          _keyLine = state.line;
          _keyLineStart = state.lineStart;
          _keyPos = state.position;
        }
        if (composeNode(state, nodeIndent, CONTEXT_BLOCK_OUT, true, allowCompact)) {
          if (atExplicitKey) {
            keyNode = state.result;
          } else {
            valueNode = state.result;
          }
        }
        if (!atExplicitKey) {
          storeMappingPair(state, _result, overridableKeys, keyTag, keyNode, valueNode, _keyLine, _keyLineStart, _keyPos);
          keyTag = keyNode = valueNode = null;
        }
        skipSeparationSpace(state, true, -1);
        ch = state.input.charCodeAt(state.position);
      }
      if ((state.line === _line || state.lineIndent > nodeIndent) && ch !== 0) {
        throwError(state, "bad indentation of a mapping entry");
      } else if (state.lineIndent < nodeIndent) {
        break;
      }
    }
    if (atExplicitKey) {
      storeMappingPair(state, _result, overridableKeys, keyTag, keyNode, null, _keyLine, _keyLineStart, _keyPos);
    }
    if (detected) {
      state.tag = _tag;
      state.anchor = _anchor;
      state.kind = "mapping";
      state.result = _result;
    }
    return detected;
  }
  function readTagProperty(state) {
    let isVerbatim = false;
    let isNamed = false;
    let tagHandle;
    let tagName;
    let ch = state.input.charCodeAt(state.position);
    if (ch !== 33)
      return false;
    if (state.tag !== null) {
      throwError(state, "duplication of a tag property");
    }
    ch = state.input.charCodeAt(++state.position);
    if (ch === 60) {
      isVerbatim = true;
      ch = state.input.charCodeAt(++state.position);
    } else if (ch === 33) {
      isNamed = true;
      tagHandle = "!!";
      ch = state.input.charCodeAt(++state.position);
    } else {
      tagHandle = "!";
    }
    let _position = state.position;
    if (isVerbatim) {
      do {
        ch = state.input.charCodeAt(++state.position);
      } while (ch !== 0 && ch !== 62);
      if (state.position < state.length) {
        tagName = state.input.slice(_position, state.position);
        ch = state.input.charCodeAt(++state.position);
      } else {
        throwError(state, "unexpected end of the stream within a verbatim tag");
      }
    } else {
      while (ch !== 0 && !isWsOrEol(ch)) {
        if (ch === 33) {
          if (!isNamed) {
            tagHandle = state.input.slice(_position - 1, state.position + 1);
            if (!PATTERN_TAG_HANDLE.test(tagHandle)) {
              throwError(state, "named tag handle cannot contain such characters");
            }
            isNamed = true;
            _position = state.position + 1;
          } else {
            throwError(state, "tag suffix cannot contain exclamation marks");
          }
        }
        ch = state.input.charCodeAt(++state.position);
      }
      tagName = state.input.slice(_position, state.position);
      if (PATTERN_FLOW_INDICATORS.test(tagName)) {
        throwError(state, "tag suffix cannot contain flow indicator characters");
      }
    }
    if (tagName && !PATTERN_TAG_URI.test(tagName)) {
      throwError(state, "tag name cannot contain such characters: " + tagName);
    }
    try {
      tagName = decodeURIComponent(tagName);
    } catch (err) {
      throwError(state, "tag name is malformed: " + tagName);
    }
    if (isVerbatim) {
      state.tag = tagName;
    } else if (_hasOwnProperty.call(state.tagMap, tagHandle)) {
      state.tag = state.tagMap[tagHandle] + tagName;
    } else if (tagHandle === "!") {
      state.tag = "!" + tagName;
    } else if (tagHandle === "!!") {
      state.tag = "tag:yaml.org,2002:" + tagName;
    } else {
      throwError(state, 'undeclared tag handle "' + tagHandle + '"');
    }
    return true;
  }
  function readAnchorProperty(state) {
    let ch = state.input.charCodeAt(state.position);
    if (ch !== 38)
      return false;
    if (state.anchor !== null) {
      throwError(state, "duplication of an anchor property");
    }
    ch = state.input.charCodeAt(++state.position);
    const _position = state.position;
    while (ch !== 0 && !isWsOrEol(ch) && !isFlowIndicator(ch)) {
      ch = state.input.charCodeAt(++state.position);
    }
    if (state.position === _position) {
      throwError(state, "name of an anchor node must contain at least one character");
    }
    state.anchor = state.input.slice(_position, state.position);
    return true;
  }
  function readAlias(state) {
    let ch = state.input.charCodeAt(state.position);
    if (ch !== 42)
      return false;
    ch = state.input.charCodeAt(++state.position);
    const _position = state.position;
    while (ch !== 0 && !isWsOrEol(ch) && !isFlowIndicator(ch)) {
      ch = state.input.charCodeAt(++state.position);
    }
    if (state.position === _position) {
      throwError(state, "name of an alias node must contain at least one character");
    }
    const alias = state.input.slice(_position, state.position);
    if (!_hasOwnProperty.call(state.anchorMap, alias)) {
      throwError(state, 'unidentified alias "' + alias + '"');
    }
    state.result = state.anchorMap[alias];
    skipSeparationSpace(state, true, -1);
    return true;
  }
  function tryReadBlockMappingFromProperty(state, propertyStart, nodeIndent, flowIndent) {
    const fallbackState = snapshotState(state);
    beginAnchorTransaction(state);
    restoreState(state, propertyStart);
    state.tag = null;
    state.anchor = null;
    state.kind = null;
    state.result = null;
    if (readBlockMapping(state, nodeIndent, flowIndent) && state.kind === "mapping") {
      commitAnchorTransaction(state);
      return true;
    }
    rollbackAnchorTransaction(state);
    restoreState(state, fallbackState);
    return false;
  }
  function composeNode(state, parentIndent, nodeContext, allowToSeek, allowCompact) {
    let allowBlockScalars;
    let allowBlockCollections;
    let indentStatus = 1;
    let atNewLine = false;
    let hasContent = false;
    let propertyStart = null;
    let type2;
    let flowIndent;
    let blockIndent;
    if (state.depth >= state.maxDepth) {
      throwError(state, "nesting exceeded maxDepth (" + state.maxDepth + ")");
    }
    state.depth += 1;
    if (state.listener !== null) {
      state.listener("open", state);
    }
    state.tag = null;
    state.anchor = null;
    state.kind = null;
    state.result = null;
    const allowBlockStyles = allowBlockScalars = allowBlockCollections = CONTEXT_BLOCK_OUT === nodeContext || CONTEXT_BLOCK_IN === nodeContext;
    if (allowToSeek) {
      if (skipSeparationSpace(state, true, -1)) {
        atNewLine = true;
        if (state.lineIndent > parentIndent) {
          indentStatus = 1;
        } else if (state.lineIndent === parentIndent) {
          indentStatus = 0;
        } else if (state.lineIndent < parentIndent) {
          indentStatus = -1;
        }
      }
    }
    if (indentStatus === 1) {
      while (true) {
        const ch = state.input.charCodeAt(state.position);
        const propertyState = snapshotState(state);
        if (atNewLine && (ch === 33 && state.tag !== null || ch === 38 && state.anchor !== null)) {
          break;
        }
        if (!readTagProperty(state) && !readAnchorProperty(state)) {
          break;
        }
        if (propertyStart === null) {
          propertyStart = propertyState;
        }
        if (skipSeparationSpace(state, true, -1)) {
          atNewLine = true;
          allowBlockCollections = allowBlockStyles;
          if (state.lineIndent > parentIndent) {
            indentStatus = 1;
          } else if (state.lineIndent === parentIndent) {
            indentStatus = 0;
          } else if (state.lineIndent < parentIndent) {
            indentStatus = -1;
          }
        } else {
          allowBlockCollections = false;
        }
      }
    }
    if (allowBlockCollections) {
      allowBlockCollections = atNewLine || allowCompact;
    }
    if (indentStatus === 1 || CONTEXT_BLOCK_OUT === nodeContext) {
      if (CONTEXT_FLOW_IN === nodeContext || CONTEXT_FLOW_OUT === nodeContext) {
        flowIndent = parentIndent;
      } else {
        flowIndent = parentIndent + 1;
      }
      blockIndent = state.position - state.lineStart;
      if (indentStatus === 1) {
        if (allowBlockCollections && (readBlockSequence(state, blockIndent) || readBlockMapping(state, blockIndent, flowIndent)) || readFlowCollection(state, flowIndent)) {
          hasContent = true;
        } else {
          const ch = state.input.charCodeAt(state.position);
          if (propertyStart !== null && allowBlockStyles && !allowBlockCollections && ch !== 124 && ch !== 62 && tryReadBlockMappingFromProperty(state, propertyStart, propertyStart.position - propertyStart.lineStart, flowIndent)) {
            hasContent = true;
          } else if (allowBlockScalars && readBlockScalar(state, flowIndent) || readSingleQuotedScalar(state, flowIndent) || readDoubleQuotedScalar(state, flowIndent)) {
            hasContent = true;
          } else if (readAlias(state)) {
            hasContent = true;
            if (state.tag !== null || state.anchor !== null) {
              throwError(state, "alias node should not have any properties");
            }
          } else if (readPlainScalar(state, flowIndent, CONTEXT_FLOW_IN === nodeContext)) {
            hasContent = true;
            if (state.tag === null) {
              state.tag = "?";
            }
          }
          if (state.anchor !== null) {
            storeAnchor(state, state.anchor, state.result);
          }
        }
      } else if (indentStatus === 0) {
        hasContent = allowBlockCollections && readBlockSequence(state, blockIndent);
      }
    }
    if (state.tag === null) {
      if (state.anchor !== null) {
        storeAnchor(state, state.anchor, state.result);
      }
    } else if (state.tag === "?") {
      if (state.result !== null && state.kind !== "scalar") {
        throwError(state, 'unacceptable node kind for !<?> tag; it should be "scalar", not "' + state.kind + '"');
      }
      for (let typeIndex = 0, typeQuantity = state.implicitTypes.length;typeIndex < typeQuantity; typeIndex += 1) {
        type2 = state.implicitTypes[typeIndex];
        if (type2.resolve(state.result)) {
          state.result = type2.construct(state.result);
          state.tag = type2.tag;
          if (state.anchor !== null) {
            storeAnchor(state, state.anchor, state.result);
          }
          break;
        }
      }
    } else if (state.tag !== "!") {
      if (_hasOwnProperty.call(state.typeMap[state.kind || "fallback"], state.tag)) {
        type2 = state.typeMap[state.kind || "fallback"][state.tag];
      } else {
        type2 = null;
        const typeList = state.typeMap.multi[state.kind || "fallback"];
        for (let typeIndex = 0, typeQuantity = typeList.length;typeIndex < typeQuantity; typeIndex += 1) {
          if (state.tag.slice(0, typeList[typeIndex].tag.length) === typeList[typeIndex].tag) {
            type2 = typeList[typeIndex];
            break;
          }
        }
      }
      if (!type2) {
        throwError(state, "unknown tag !<" + state.tag + ">");
      }
      if (state.result !== null && type2.kind !== state.kind) {
        throwError(state, "unacceptable node kind for !<" + state.tag + '> tag; it should be "' + type2.kind + '", not "' + state.kind + '"');
      }
      if (!type2.resolve(state.result, state.tag)) {
        throwError(state, "cannot resolve a node with !<" + state.tag + "> explicit tag");
      } else {
        state.result = type2.construct(state.result, state.tag);
        if (state.anchor !== null) {
          storeAnchor(state, state.anchor, state.result);
        }
      }
    }
    if (state.listener !== null) {
      state.listener("close", state);
    }
    state.depth -= 1;
    return state.tag !== null || state.anchor !== null || hasContent;
  }
  function readDocument(state) {
    const documentStart = state.position;
    let hasDirectives = false;
    let ch;
    state.version = null;
    state.checkLineBreaks = state.legacy;
    state.tagMap = /* @__PURE__ */ Object.create(null);
    state.anchorMap = /* @__PURE__ */ Object.create(null);
    while ((ch = state.input.charCodeAt(state.position)) !== 0) {
      skipSeparationSpace(state, true, -1);
      ch = state.input.charCodeAt(state.position);
      if (state.lineIndent > 0 || ch !== 37) {
        break;
      }
      hasDirectives = true;
      ch = state.input.charCodeAt(++state.position);
      let _position = state.position;
      while (ch !== 0 && !isWsOrEol(ch)) {
        ch = state.input.charCodeAt(++state.position);
      }
      const directiveName = state.input.slice(_position, state.position);
      const directiveArgs = [];
      if (directiveName.length < 1) {
        throwError(state, "directive name must not be less than one character in length");
      }
      while (ch !== 0) {
        while (isWhiteSpace(ch)) {
          ch = state.input.charCodeAt(++state.position);
        }
        if (ch === 35) {
          do {
            ch = state.input.charCodeAt(++state.position);
          } while (ch !== 0 && !isEol(ch));
          break;
        }
        if (isEol(ch))
          break;
        _position = state.position;
        while (ch !== 0 && !isWsOrEol(ch)) {
          ch = state.input.charCodeAt(++state.position);
        }
        directiveArgs.push(state.input.slice(_position, state.position));
      }
      if (ch !== 0)
        readLineBreak(state);
      if (_hasOwnProperty.call(directiveHandlers, directiveName)) {
        directiveHandlers[directiveName](state, directiveName, directiveArgs);
      } else {
        throwWarning(state, 'unknown document directive "' + directiveName + '"');
      }
    }
    skipSeparationSpace(state, true, -1);
    if (state.lineIndent === 0 && state.input.charCodeAt(state.position) === 45 && state.input.charCodeAt(state.position + 1) === 45 && state.input.charCodeAt(state.position + 2) === 45) {
      state.position += 3;
      skipSeparationSpace(state, true, -1);
    } else if (hasDirectives) {
      throwError(state, "directives end mark is expected");
    }
    composeNode(state, state.lineIndent - 1, CONTEXT_BLOCK_OUT, false, true);
    skipSeparationSpace(state, true, -1);
    if (state.checkLineBreaks && PATTERN_NON_ASCII_LINE_BREAKS.test(state.input.slice(documentStart, state.position))) {
      throwWarning(state, "non-ASCII line breaks are interpreted as content");
    }
    state.documents.push(state.result);
    if (state.position === state.lineStart && testDocumentSeparator(state)) {
      if (state.input.charCodeAt(state.position) === 46) {
        state.position += 3;
        skipSeparationSpace(state, true, -1);
      }
      return;
    }
    if (state.position < state.length - 1) {
      throwError(state, "end of the stream or a document separator is expected");
    }
  }
  function loadDocuments(input, options) {
    input = String(input);
    options = options || {};
    if (input.length !== 0) {
      if (input.charCodeAt(input.length - 1) !== 10 && input.charCodeAt(input.length - 1) !== 13) {
        input += `
`;
      }
      if (input.charCodeAt(0) === 65279) {
        input = input.slice(1);
      }
    }
    const state = new State(input, options);
    const nullpos = input.indexOf("\x00");
    if (nullpos !== -1) {
      state.position = nullpos;
      throwError(state, "null byte is not allowed in input");
    }
    state.input += "\x00";
    while (state.input.charCodeAt(state.position) === 32) {
      state.lineIndent += 1;
      state.position += 1;
    }
    while (state.position < state.length - 1) {
      readDocument(state);
    }
    return state.documents;
  }
  function loadAll2(input, iterator, options) {
    if (iterator !== null && typeof iterator === "object" && typeof options === "undefined") {
      options = iterator;
      iterator = null;
    }
    const documents = loadDocuments(input, options);
    if (typeof iterator !== "function") {
      return documents;
    }
    for (let index = 0, length = documents.length;index < length; index += 1) {
      iterator(documents[index]);
    }
  }
  function load2(input, options) {
    const documents = loadDocuments(input, options);
    if (documents.length === 0) {
      return;
    } else if (documents.length === 1) {
      return documents[0];
    }
    throw new YAMLException2("expected a single document in the stream, but found more");
  }
  loader.loadAll = loadAll2;
  loader.load = load2;
  return loader;
}
var dumper = {};
var hasRequiredDumper;
function requireDumper() {
  if (hasRequiredDumper)
    return dumper;
  hasRequiredDumper = 1;
  const common2 = requireCommon();
  const YAMLException2 = requireException();
  const DEFAULT_SCHEMA2 = require_default();
  const _toString = Object.prototype.toString;
  const _hasOwnProperty = Object.prototype.hasOwnProperty;
  const CHAR_BOM = 65279;
  const CHAR_TAB = 9;
  const CHAR_LINE_FEED = 10;
  const CHAR_CARRIAGE_RETURN = 13;
  const CHAR_SPACE = 32;
  const CHAR_EXCLAMATION = 33;
  const CHAR_DOUBLE_QUOTE = 34;
  const CHAR_SHARP = 35;
  const CHAR_PERCENT = 37;
  const CHAR_AMPERSAND = 38;
  const CHAR_SINGLE_QUOTE = 39;
  const CHAR_ASTERISK = 42;
  const CHAR_COMMA = 44;
  const CHAR_MINUS = 45;
  const CHAR_COLON = 58;
  const CHAR_EQUALS = 61;
  const CHAR_GREATER_THAN = 62;
  const CHAR_QUESTION = 63;
  const CHAR_COMMERCIAL_AT = 64;
  const CHAR_LEFT_SQUARE_BRACKET = 91;
  const CHAR_RIGHT_SQUARE_BRACKET = 93;
  const CHAR_GRAVE_ACCENT = 96;
  const CHAR_LEFT_CURLY_BRACKET = 123;
  const CHAR_VERTICAL_LINE = 124;
  const CHAR_RIGHT_CURLY_BRACKET = 125;
  const ESCAPE_SEQUENCES = {};
  ESCAPE_SEQUENCES[0] = "\\0";
  ESCAPE_SEQUENCES[7] = "\\a";
  ESCAPE_SEQUENCES[8] = "\\b";
  ESCAPE_SEQUENCES[9] = "\\t";
  ESCAPE_SEQUENCES[10] = "\\n";
  ESCAPE_SEQUENCES[11] = "\\v";
  ESCAPE_SEQUENCES[12] = "\\f";
  ESCAPE_SEQUENCES[13] = "\\r";
  ESCAPE_SEQUENCES[27] = "\\e";
  ESCAPE_SEQUENCES[34] = "\\\"";
  ESCAPE_SEQUENCES[92] = "\\\\";
  ESCAPE_SEQUENCES[133] = "\\N";
  ESCAPE_SEQUENCES[160] = "\\_";
  ESCAPE_SEQUENCES[8232] = "\\L";
  ESCAPE_SEQUENCES[8233] = "\\P";
  const DEPRECATED_BOOLEANS_SYNTAX = [
    "y",
    "Y",
    "yes",
    "Yes",
    "YES",
    "on",
    "On",
    "ON",
    "n",
    "N",
    "no",
    "No",
    "NO",
    "off",
    "Off",
    "OFF"
  ];
  const DEPRECATED_BASE60_SYNTAX = /^[-+]?[0-9_]+(?::[0-9_]+)+(?:\.[0-9_]*)?$/;
  function compileStyleMap(schema2, map2) {
    if (map2 === null)
      return {};
    const result = {};
    const keys = Object.keys(map2);
    for (let index = 0, length = keys.length;index < length; index += 1) {
      let tag = keys[index];
      let style = String(map2[tag]);
      if (tag.slice(0, 2) === "!!") {
        tag = "tag:yaml.org,2002:" + tag.slice(2);
      }
      const type2 = schema2.compiledTypeMap["fallback"][tag];
      if (type2 && _hasOwnProperty.call(type2.styleAliases, style)) {
        style = type2.styleAliases[style];
      }
      result[tag] = style;
    }
    return result;
  }
  function encodeHex(character) {
    let handle;
    let length;
    const string = character.toString(16).toUpperCase();
    if (character <= 255) {
      handle = "x";
      length = 2;
    } else if (character <= 65535) {
      handle = "u";
      length = 4;
    } else if (character <= 4294967295) {
      handle = "U";
      length = 8;
    } else {
      throw new YAMLException2("code point within a string may not be greater than 0xFFFFFFFF");
    }
    return "\\" + handle + common2.repeat("0", length - string.length) + string;
  }
  const QUOTING_TYPE_SINGLE = 1;
  const QUOTING_TYPE_DOUBLE = 2;
  function State(options) {
    this.schema = options["schema"] || DEFAULT_SCHEMA2;
    this.indent = Math.max(1, options["indent"] || 2);
    this.noArrayIndent = options["noArrayIndent"] || false;
    this.skipInvalid = options["skipInvalid"] || false;
    this.flowLevel = common2.isNothing(options["flowLevel"]) ? -1 : options["flowLevel"];
    this.styleMap = compileStyleMap(this.schema, options["styles"] || null);
    this.sortKeys = options["sortKeys"] || false;
    this.lineWidth = options["lineWidth"] || 80;
    this.noRefs = options["noRefs"] || false;
    this.noCompatMode = options["noCompatMode"] || false;
    this.condenseFlow = options["condenseFlow"] || false;
    this.quotingType = options["quotingType"] === '"' ? QUOTING_TYPE_DOUBLE : QUOTING_TYPE_SINGLE;
    this.forceQuotes = options["forceQuotes"] || false;
    this.replacer = typeof options["replacer"] === "function" ? options["replacer"] : null;
    this.implicitTypes = this.schema.compiledImplicit;
    this.explicitTypes = this.schema.compiledExplicit;
    this.tag = null;
    this.result = "";
    this.duplicates = [];
    this.usedDuplicates = null;
  }
  function indentString(string, spaces) {
    const ind = common2.repeat(" ", spaces);
    let position = 0;
    let result = "";
    const length = string.length;
    while (position < length) {
      let line;
      const next = string.indexOf(`
`, position);
      if (next === -1) {
        line = string.slice(position);
        position = length;
      } else {
        line = string.slice(position, next + 1);
        position = next + 1;
      }
      if (line.length && line !== `
`)
        result += ind;
      result += line;
    }
    return result;
  }
  function generateNextLine(state, level) {
    return `
` + common2.repeat(" ", state.indent * level);
  }
  function testImplicitResolving(state, str2) {
    for (let index = 0, length = state.implicitTypes.length;index < length; index += 1) {
      const type2 = state.implicitTypes[index];
      if (type2.resolve(str2)) {
        return true;
      }
    }
    return false;
  }
  function isWhitespace(c) {
    return c === CHAR_SPACE || c === CHAR_TAB;
  }
  function isPrintable(c) {
    return c >= 32 && c <= 126 || c >= 161 && c <= 55295 && c !== 8232 && c !== 8233 || c >= 57344 && c <= 65533 && c !== CHAR_BOM || c >= 65536 && c <= 1114111;
  }
  function isNsCharOrWhitespace(c) {
    return isPrintable(c) && c !== CHAR_BOM && c !== CHAR_CARRIAGE_RETURN && c !== CHAR_LINE_FEED;
  }
  function isPlainSafe(c, prev, inblock) {
    const cIsNsCharOrWhitespace = isNsCharOrWhitespace(c);
    const cIsNsChar = cIsNsCharOrWhitespace && !isWhitespace(c);
    return (inblock ? cIsNsCharOrWhitespace : cIsNsCharOrWhitespace && c !== CHAR_COMMA && c !== CHAR_LEFT_SQUARE_BRACKET && c !== CHAR_RIGHT_SQUARE_BRACKET && c !== CHAR_LEFT_CURLY_BRACKET && c !== CHAR_RIGHT_CURLY_BRACKET) && c !== CHAR_SHARP && !(prev === CHAR_COLON && !cIsNsChar) || isNsCharOrWhitespace(prev) && !isWhitespace(prev) && c === CHAR_SHARP || prev === CHAR_COLON && cIsNsChar;
  }
  function isPlainSafeFirst(c) {
    return isPrintable(c) && c !== CHAR_BOM && !isWhitespace(c) && c !== CHAR_MINUS && c !== CHAR_QUESTION && c !== CHAR_COLON && c !== CHAR_COMMA && c !== CHAR_LEFT_SQUARE_BRACKET && c !== CHAR_RIGHT_SQUARE_BRACKET && c !== CHAR_LEFT_CURLY_BRACKET && c !== CHAR_RIGHT_CURLY_BRACKET && c !== CHAR_SHARP && c !== CHAR_AMPERSAND && c !== CHAR_ASTERISK && c !== CHAR_EXCLAMATION && c !== CHAR_VERTICAL_LINE && c !== CHAR_EQUALS && c !== CHAR_GREATER_THAN && c !== CHAR_SINGLE_QUOTE && c !== CHAR_DOUBLE_QUOTE && c !== CHAR_PERCENT && c !== CHAR_COMMERCIAL_AT && c !== CHAR_GRAVE_ACCENT;
  }
  function isPlainSafeLast(c) {
    return !isWhitespace(c) && c !== CHAR_COLON;
  }
  function codePointAt(string, pos) {
    const first = string.charCodeAt(pos);
    let second;
    if (first >= 55296 && first <= 56319 && pos + 1 < string.length) {
      second = string.charCodeAt(pos + 1);
      if (second >= 56320 && second <= 57343) {
        return (first - 55296) * 1024 + second - 56320 + 65536;
      }
    }
    return first;
  }
  function needIndentIndicator(string) {
    const leadingSpaceRe = /^\n* /;
    return leadingSpaceRe.test(string);
  }
  const STYLE_PLAIN = 1;
  const STYLE_SINGLE = 2;
  const STYLE_LITERAL = 3;
  const STYLE_FOLDED = 4;
  const STYLE_DOUBLE = 5;
  function chooseScalarStyle(string, singleLineOnly, indentPerLevel, lineWidth, testAmbiguousType, quotingType, forceQuotes, inblock) {
    let i;
    let char = 0;
    let prevChar = null;
    let hasLineBreak = false;
    let hasFoldableLine = false;
    const shouldTrackWidth = lineWidth !== -1;
    let previousLineBreak = -1;
    let plain = isPlainSafeFirst(codePointAt(string, 0)) && isPlainSafeLast(codePointAt(string, string.length - 1));
    if (singleLineOnly || forceQuotes) {
      for (i = 0;i < string.length; char >= 65536 ? i += 2 : i++) {
        char = codePointAt(string, i);
        if (!isPrintable(char)) {
          return STYLE_DOUBLE;
        }
        plain = plain && isPlainSafe(char, prevChar, inblock);
        prevChar = char;
      }
    } else {
      for (i = 0;i < string.length; char >= 65536 ? i += 2 : i++) {
        char = codePointAt(string, i);
        if (char === CHAR_LINE_FEED) {
          hasLineBreak = true;
          if (shouldTrackWidth) {
            hasFoldableLine = hasFoldableLine || i - previousLineBreak - 1 > lineWidth && string[previousLineBreak + 1] !== " ";
            previousLineBreak = i;
          }
        } else if (!isPrintable(char)) {
          return STYLE_DOUBLE;
        }
        plain = plain && isPlainSafe(char, prevChar, inblock);
        prevChar = char;
      }
      hasFoldableLine = hasFoldableLine || shouldTrackWidth && (i - previousLineBreak - 1 > lineWidth && string[previousLineBreak + 1] !== " ");
    }
    if (!hasLineBreak && !hasFoldableLine) {
      if (plain && !forceQuotes && !testAmbiguousType(string)) {
        return STYLE_PLAIN;
      }
      return quotingType === QUOTING_TYPE_DOUBLE ? STYLE_DOUBLE : STYLE_SINGLE;
    }
    if (indentPerLevel > 9 && needIndentIndicator(string)) {
      return STYLE_DOUBLE;
    }
    if (!forceQuotes) {
      return hasFoldableLine ? STYLE_FOLDED : STYLE_LITERAL;
    }
    return quotingType === QUOTING_TYPE_DOUBLE ? STYLE_DOUBLE : STYLE_SINGLE;
  }
  function writeScalar(state, string, level, iskey, inblock) {
    state.dump = function() {
      if (string.length === 0) {
        return state.quotingType === QUOTING_TYPE_DOUBLE ? '""' : "''";
      }
      if (!state.noCompatMode) {
        if (DEPRECATED_BOOLEANS_SYNTAX.indexOf(string) !== -1 || DEPRECATED_BASE60_SYNTAX.test(string)) {
          return state.quotingType === QUOTING_TYPE_DOUBLE ? '"' + string + '"' : "'" + string + "'";
        }
      }
      const indent = state.indent * Math.max(1, level);
      const lineWidth = state.lineWidth === -1 ? -1 : Math.max(Math.min(state.lineWidth, 40), state.lineWidth - indent);
      const singleLineOnly = iskey || state.flowLevel > -1 && level >= state.flowLevel;
      function testAmbiguity(string2) {
        return testImplicitResolving(state, string2);
      }
      switch (chooseScalarStyle(string, singleLineOnly, state.indent, lineWidth, testAmbiguity, state.quotingType, state.forceQuotes && !iskey, inblock)) {
        case STYLE_PLAIN:
          return string;
        case STYLE_SINGLE:
          return "'" + string.replace(/'/g, "''") + "'";
        case STYLE_LITERAL:
          return "|" + blockHeader(string, state.indent) + dropEndingNewline(indentString(string, indent));
        case STYLE_FOLDED:
          return ">" + blockHeader(string, state.indent) + dropEndingNewline(indentString(foldString(string, lineWidth), indent));
        case STYLE_DOUBLE:
          return '"' + escapeString(string) + '"';
        default:
          throw new YAMLException2("impossible error: invalid scalar style");
      }
    }();
  }
  function blockHeader(string, indentPerLevel) {
    const indentIndicator = needIndentIndicator(string) ? String(indentPerLevel) : "";
    const clip = string[string.length - 1] === `
`;
    const keep = clip && (string[string.length - 2] === `
` || string === `
`);
    const chomp = keep ? "+" : clip ? "" : "-";
    return indentIndicator + chomp + `
`;
  }
  function dropEndingNewline(string) {
    return string[string.length - 1] === `
` ? string.slice(0, -1) : string;
  }
  function foldString(string, width) {
    const lineRe = /(\n+)([^\n]*)/g;
    let result = function() {
      let nextLF = string.indexOf(`
`);
      nextLF = nextLF !== -1 ? nextLF : string.length;
      lineRe.lastIndex = nextLF;
      return foldLine(string.slice(0, nextLF), width);
    }();
    let prevMoreIndented = string[0] === `
` || string[0] === " ";
    let moreIndented;
    let match;
    while (match = lineRe.exec(string)) {
      const prefix = match[1];
      const line = match[2];
      moreIndented = line[0] === " ";
      result += prefix + (!prevMoreIndented && !moreIndented && line !== "" ? `
` : "") + foldLine(line, width);
      prevMoreIndented = moreIndented;
    }
    return result;
  }
  function foldLine(line, width) {
    if (line === "" || line[0] === " ")
      return line;
    const breakRe = / [^ ]/g;
    let match;
    let start = 0;
    let end;
    let curr = 0;
    let next = 0;
    let result = "";
    while (match = breakRe.exec(line)) {
      next = match.index;
      if (next - start > width) {
        end = curr > start ? curr : next;
        result += `
` + line.slice(start, end);
        start = end + 1;
      }
      curr = next;
    }
    result += `
`;
    if (line.length - start > width && curr > start) {
      result += line.slice(start, curr) + `
` + line.slice(curr + 1);
    } else {
      result += line.slice(start);
    }
    return result.slice(1);
  }
  function escapeString(string) {
    let result = "";
    let char = 0;
    for (let i = 0;i < string.length; char >= 65536 ? i += 2 : i++) {
      char = codePointAt(string, i);
      const escapeSeq = ESCAPE_SEQUENCES[char];
      if (!escapeSeq && isPrintable(char)) {
        result += string[i];
        if (char >= 65536)
          result += string[i + 1];
      } else {
        result += escapeSeq || encodeHex(char);
      }
    }
    return result;
  }
  function writeFlowSequence(state, level, object) {
    let _result = "";
    const _tag = state.tag;
    for (let index = 0, length = object.length;index < length; index += 1) {
      let value = object[index];
      if (state.replacer) {
        value = state.replacer.call(object, String(index), value);
      }
      if (writeNode(state, level, value, false, false) || typeof value === "undefined" && writeNode(state, level, null, false, false)) {
        if (_result !== "")
          _result += "," + (!state.condenseFlow ? " " : "");
        _result += state.dump;
      }
    }
    state.tag = _tag;
    state.dump = "[" + _result + "]";
  }
  function writeBlockSequence(state, level, object, compact) {
    let _result = "";
    const _tag = state.tag;
    for (let index = 0, length = object.length;index < length; index += 1) {
      let value = object[index];
      if (state.replacer) {
        value = state.replacer.call(object, String(index), value);
      }
      if (writeNode(state, level + 1, value, true, true, false, true) || typeof value === "undefined" && writeNode(state, level + 1, null, true, true, false, true)) {
        if (!compact || _result !== "") {
          _result += generateNextLine(state, level);
        }
        if (state.dump && CHAR_LINE_FEED === state.dump.charCodeAt(0)) {
          _result += "-";
        } else {
          _result += "- ";
        }
        _result += state.dump;
      }
    }
    state.tag = _tag;
    state.dump = _result || "[]";
  }
  function writeFlowMapping(state, level, object) {
    let _result = "";
    const _tag = state.tag;
    const objectKeyList = Object.keys(object);
    for (let index = 0, length = objectKeyList.length;index < length; index += 1) {
      let pairBuffer = "";
      if (_result !== "")
        pairBuffer += ", ";
      if (state.condenseFlow)
        pairBuffer += '"';
      const objectKey = objectKeyList[index];
      let objectValue = object[objectKey];
      if (state.replacer) {
        objectValue = state.replacer.call(object, objectKey, objectValue);
      }
      if (!writeNode(state, level, objectKey, false, false)) {
        continue;
      }
      if (state.dump.length > 1024)
        pairBuffer += "? ";
      pairBuffer += state.dump + (state.condenseFlow ? '"' : "") + ":" + (state.condenseFlow ? "" : " ");
      if (!writeNode(state, level, objectValue, false, false)) {
        continue;
      }
      pairBuffer += state.dump;
      _result += pairBuffer;
    }
    state.tag = _tag;
    state.dump = "{" + _result + "}";
  }
  function writeBlockMapping(state, level, object, compact) {
    let _result = "";
    const _tag = state.tag;
    const objectKeyList = Object.keys(object);
    if (state.sortKeys === true) {
      objectKeyList.sort();
    } else if (typeof state.sortKeys === "function") {
      objectKeyList.sort(state.sortKeys);
    } else if (state.sortKeys) {
      throw new YAMLException2("sortKeys must be a boolean or a function");
    }
    for (let index = 0, length = objectKeyList.length;index < length; index += 1) {
      let pairBuffer = "";
      if (!compact || _result !== "") {
        pairBuffer += generateNextLine(state, level);
      }
      const objectKey = objectKeyList[index];
      let objectValue = object[objectKey];
      if (state.replacer) {
        objectValue = state.replacer.call(object, objectKey, objectValue);
      }
      if (!writeNode(state, level + 1, objectKey, true, true, true)) {
        continue;
      }
      const explicitPair = state.tag !== null && state.tag !== "?" || state.dump && state.dump.length > 1024;
      if (explicitPair) {
        if (state.dump && CHAR_LINE_FEED === state.dump.charCodeAt(0)) {
          pairBuffer += "?";
        } else {
          pairBuffer += "? ";
        }
      }
      pairBuffer += state.dump;
      if (explicitPair) {
        pairBuffer += generateNextLine(state, level);
      }
      if (!writeNode(state, level + 1, objectValue, true, explicitPair)) {
        continue;
      }
      if (state.dump && CHAR_LINE_FEED === state.dump.charCodeAt(0)) {
        pairBuffer += ":";
      } else {
        pairBuffer += ": ";
      }
      pairBuffer += state.dump;
      _result += pairBuffer;
    }
    state.tag = _tag;
    state.dump = _result || "{}";
  }
  function detectType(state, object, explicit) {
    const typeList = explicit ? state.explicitTypes : state.implicitTypes;
    for (let index = 0, length = typeList.length;index < length; index += 1) {
      const type2 = typeList[index];
      if ((type2.instanceOf || type2.predicate) && (!type2.instanceOf || typeof object === "object" && object instanceof type2.instanceOf) && (!type2.predicate || type2.predicate(object))) {
        if (explicit) {
          if (type2.multi && type2.representName) {
            state.tag = type2.representName(object);
          } else {
            state.tag = type2.tag;
          }
        } else {
          state.tag = "?";
        }
        if (type2.represent) {
          const style = state.styleMap[type2.tag] || type2.defaultStyle;
          let _result;
          if (_toString.call(type2.represent) === "[object Function]") {
            _result = type2.represent(object, style);
          } else if (_hasOwnProperty.call(type2.represent, style)) {
            _result = type2.represent[style](object, style);
          } else {
            throw new YAMLException2("!<" + type2.tag + '> tag resolver accepts not "' + style + '" style');
          }
          state.dump = _result;
        }
        return true;
      }
    }
    return false;
  }
  function writeNode(state, level, object, block, compact, iskey, isblockseq) {
    state.tag = null;
    state.dump = object;
    if (!detectType(state, object, false)) {
      detectType(state, object, true);
    }
    const type2 = _toString.call(state.dump);
    const inblock = block;
    if (block) {
      block = state.flowLevel < 0 || state.flowLevel > level;
    }
    const objectOrArray = type2 === "[object Object]" || type2 === "[object Array]";
    let duplicateIndex;
    let duplicate;
    if (objectOrArray) {
      duplicateIndex = state.duplicates.indexOf(object);
      duplicate = duplicateIndex !== -1;
    }
    if (state.tag !== null && state.tag !== "?" || duplicate || state.indent !== 2 && level > 0) {
      compact = false;
    }
    if (duplicate && state.usedDuplicates[duplicateIndex]) {
      state.dump = "*ref_" + duplicateIndex;
    } else {
      if (objectOrArray && duplicate && !state.usedDuplicates[duplicateIndex]) {
        state.usedDuplicates[duplicateIndex] = true;
      }
      if (type2 === "[object Object]") {
        if (block && Object.keys(state.dump).length !== 0) {
          writeBlockMapping(state, level, state.dump, compact);
          if (duplicate) {
            state.dump = "&ref_" + duplicateIndex + state.dump;
          }
        } else {
          writeFlowMapping(state, level, state.dump);
          if (duplicate) {
            state.dump = "&ref_" + duplicateIndex + " " + state.dump;
          }
        }
      } else if (type2 === "[object Array]") {
        if (block && state.dump.length !== 0) {
          if (state.noArrayIndent && !isblockseq && level > 0) {
            writeBlockSequence(state, level - 1, state.dump, compact);
          } else {
            writeBlockSequence(state, level, state.dump, compact);
          }
          if (duplicate) {
            state.dump = "&ref_" + duplicateIndex + state.dump;
          }
        } else {
          writeFlowSequence(state, level, state.dump);
          if (duplicate) {
            state.dump = "&ref_" + duplicateIndex + " " + state.dump;
          }
        }
      } else if (type2 === "[object String]") {
        if (state.tag !== "?") {
          writeScalar(state, state.dump, level, iskey, inblock);
        }
      } else if (type2 === "[object Undefined]") {
        return false;
      } else {
        if (state.skipInvalid)
          return false;
        throw new YAMLException2("unacceptable kind of an object to dump " + type2);
      }
      if (state.tag !== null && state.tag !== "?") {
        let tagStr = encodeURI(state.tag[0] === "!" ? state.tag.slice(1) : state.tag).replace(/!/g, "%21");
        if (state.tag[0] === "!") {
          tagStr = "!" + tagStr;
        } else if (tagStr.slice(0, 18) === "tag:yaml.org,2002:") {
          tagStr = "!!" + tagStr.slice(18);
        } else {
          tagStr = "!<" + tagStr + ">";
        }
        state.dump = tagStr + " " + state.dump;
      }
    }
    return true;
  }
  function getDuplicateReferences(object, state) {
    const objects = [];
    const duplicatesIndexes = [];
    inspectNode(object, objects, duplicatesIndexes);
    const length = duplicatesIndexes.length;
    for (let index = 0;index < length; index += 1) {
      state.duplicates.push(objects[duplicatesIndexes[index]]);
    }
    state.usedDuplicates = new Array(length);
  }
  function inspectNode(object, objects, duplicatesIndexes) {
    if (object !== null && typeof object === "object") {
      const index = objects.indexOf(object);
      if (index !== -1) {
        if (duplicatesIndexes.indexOf(index) === -1) {
          duplicatesIndexes.push(index);
        }
      } else {
        objects.push(object);
        if (Array.isArray(object)) {
          for (let i = 0, length = object.length;i < length; i += 1) {
            inspectNode(object[i], objects, duplicatesIndexes);
          }
        } else {
          const objectKeyList = Object.keys(object);
          for (let i = 0, length = objectKeyList.length;i < length; i += 1) {
            inspectNode(object[objectKeyList[i]], objects, duplicatesIndexes);
          }
        }
      }
    }
  }
  function dump2(input, options) {
    options = options || {};
    const state = new State(options);
    if (!state.noRefs)
      getDuplicateReferences(input, state);
    let value = input;
    if (state.replacer) {
      value = state.replacer.call({ "": value }, "", value);
    }
    if (writeNode(state, 0, value, true, true))
      return state.dump + `
`;
    return "";
  }
  dumper.dump = dump2;
  return dumper;
}
var hasRequiredJsYaml;
function requireJsYaml() {
  if (hasRequiredJsYaml)
    return jsYaml;
  hasRequiredJsYaml = 1;
  const loader2 = requireLoader();
  const dumper2 = requireDumper();
  function renamed(from, to) {
    return function() {
      throw new Error("Function yaml." + from + " is removed in js-yaml 4. Use yaml." + to + " instead, which is now safe by default.");
    };
  }
  jsYaml.Type = requireType();
  jsYaml.Schema = requireSchema();
  jsYaml.FAILSAFE_SCHEMA = requireFailsafe();
  jsYaml.JSON_SCHEMA = requireJson();
  jsYaml.CORE_SCHEMA = requireCore();
  jsYaml.DEFAULT_SCHEMA = require_default();
  jsYaml.load = loader2.load;
  jsYaml.loadAll = loader2.loadAll;
  jsYaml.dump = dumper2.dump;
  jsYaml.YAMLException = requireException();
  jsYaml.types = {
    binary: requireBinary(),
    float: requireFloat(),
    map: requireMap(),
    null: require_null(),
    pairs: requirePairs(),
    set: requireSet(),
    timestamp: requireTimestamp(),
    bool: requireBool(),
    int: requireInt(),
    merge: requireMerge(),
    omap: requireOmap(),
    seq: requireSeq(),
    str: requireStr()
  };
  jsYaml.safeLoad = renamed("safeLoad", "load");
  jsYaml.safeLoadAll = renamed("safeLoadAll", "loadAll");
  jsYaml.safeDump = renamed("safeDump", "dump");
  return jsYaml;
}
var jsYamlExports = requireJsYaml();
var yaml = /* @__PURE__ */ getDefaultExportFromCjs(jsYamlExports);
var {
  Type,
  Schema,
  FAILSAFE_SCHEMA,
  JSON_SCHEMA,
  CORE_SCHEMA,
  DEFAULT_SCHEMA,
  load,
  loadAll,
  dump,
  YAMLException,
  types,
  safeLoad,
  safeLoadAll,
  safeDump
} = yaml;

// ../../../node_modules/@scfloworg/core/dist/paths.js
async function pathReach(impl, rest, resolvers, schema, raw, path, memo) {
  if (!path.includes(".")) {
    const own = findProperty(schema, path);
    if (own === undefined || !isDerivedRelation(own)) {
      const direct = raw[path];
      return typeof direct === "string" && direct !== "" ? direct : null;
    }
  }
  let currentSchema = schema;
  let current = raw;
  let value = null;
  const steps = path.split(".");
  for (const [i, step] of steps.entries()) {
    const prop = findProperty(currentSchema, step);
    if (!prop)
      return null;
    const resolved = resolveType(prop.type, resolvers.ctx);
    if (resolved.kind !== "relation")
      return null;
    value = isDerivedRelation(prop) ? await chainRoot(impl, rest, resolvers.ctx, currentSchema, current, prop) : current[step] ?? null;
    if (typeof value !== "string" || value === "")
      return null;
    currentSchema = resolved.schema;
    const id = `${currentSchema.name}\x00${value}`;
    if (!memo.has(id)) {
      const found = await getInstanceOfFamily(impl, rest, resolvers.ctx, currentSchema, value);
      memo.set(id, found !== null && typeof found === "object" && !Array.isArray(found) ? found : null);
    }
    const next = memo.get(id);
    if (next === null)
      return i === steps.length - 1 ? value : null;
    current = next;
  }
  return typeof value === "string" ? value : null;
}
function pathCrosses(schema, path, resolvers) {
  const found = [];
  let current = schema;
  const steps = path.split(".");
  for (const [i, step] of steps.entries()) {
    const prop = findProperty(current, step);
    if (!prop)
      break;
    const resolved = resolveType(prop.type, resolvers.ctx);
    if (resolved.kind !== "relation")
      break;
    current = resolved.schema;
    if (i < steps.length - 1 || isDerivedRelation(prop))
      found.push(current.name);
  }
  return found;
}

// ../../../node_modules/@scfloworg/core/dist/names.js
function textsOfName(name) {
  const raw = typeof name === "string" ? [name] : name !== null && typeof name === "object" && !Array.isArray(name) ? Object.values(name) : [];
  return raw.filter((t) => typeof t === "string").map((t) => t.trim()).filter((t) => t !== "");
}
function labelOfName(name, languages = []) {
  if (typeof name === "string")
    return name.trim();
  if (name !== null && typeof name === "object" && !Array.isArray(name)) {
    const map = name;
    for (const language of languages) {
      const text = resolveLocalizedText(map, [language], language);
      if (text !== undefined && text.trim() !== "")
        return text.trim();
    }
    return textsOfName(name)[0] ?? "";
  }
  return "";
}
function familyOf(schema, resolvers) {
  let current = schema;
  while (current.extends) {
    const parent = resolvers.schemas.get(current.extends);
    if (!parent || !hasNameScope(parent))
      break;
    current = parent;
  }
  return current.name;
}
function namedSchemas(resolvers) {
  return [...resolvers.schemas.values()].filter((s) => hasNameScope(s) && !isEmbedded(s) && !isFacet(s) && s.constraints.abstract !== true);
}
async function loadNamedInstances(impl, rest, resolvers) {
  const all = new Map;
  const memo = new Map;
  const namespaces = resolvers.importNamespaces ?? [];
  for (const schema of namedSchemas(resolvers)) {
    const family = familyOf(schema, resolvers);
    const entries = nameScopeOf(schema);
    for (const raw of await impl.listInstances(rest, schema.name, derivePropertyRoles(schema))) {
      const key = raw.id;
      if (typeof key !== "string")
        continue;
      let scope = null;
      for (const entry of entries) {
        scope = await pathReach(impl, rest, resolvers, schema, raw, entry, memo);
        if (scope !== null)
          break;
      }
      all.set(key, { schema: schema.name, key, family, names: textsOfName(raw.name), name: raw.name, scope, imported: importNamespaceOf(key, namespaces) !== undefined });
    }
  }
  return all;
}
function chainOf(instance, all) {
  const chain = [instance];
  const seen = new Set([instance.key]);
  let scope = instance.scope;
  while (scope !== null && !seen.has(scope)) {
    const parent = all.get(scope);
    if (!parent)
      break;
    chain.unshift(parent);
    seen.add(scope);
    scope = parent.scope;
  }
  return chain;
}
function qualifiedName(instance, all, languages = []) {
  return chainOf(instance, all).map((i) => labelOfName(i.name, languages)).join(` ${NAME_SEPARATOR} `);
}
function splitReference(text) {
  return text.split(NAME_SEPARATOR).map((segment) => segment.trim());
}
function matchReference(all, text, accept = () => true) {
  const trimmed = text.trim();
  if (isUuid(trimmed)) {
    const byId = all.get(trimmed);
    if (byId && accept(byId))
      return [byId];
  }
  const segments = splitReference(trimmed);
  if (segments.some((s) => s === ""))
    return [];
  const found = [];
  for (const candidate of all.values()) {
    if (!accept(candidate))
      continue;
    const chain = chainOf(candidate, all);
    if (chain.length < segments.length)
      continue;
    const offset = chain.length - segments.length;
    if (segments.every((segment, i) => chain[offset + i].names.includes(segment)))
      found.push(candidate);
  }
  return found;
}
function resolveReferenceIn(all, resolvers, text, options = {}) {
  const target = options.schema !== undefined ? resolvers.schemas.get(options.schema) : undefined;
  if (options.schema !== undefined && !target)
    throw modelError("unknown_schema", `no schema "${options.schema}"`);
  const family = target ? new Set(collectExtendingSchemas(target, resolvers).map((s) => s.name)) : undefined;
  const found = matchReference(all, text, (i) => family === undefined || family.has(i.schema));
  const wording = options.schema !== undefined ? ` of "${options.schema}"` : "";
  if (found.length === 0)
    throw modelError("unresolved_reference", `"${text}" designates no instance${wording}`, { reference: text });
  if (found.length > 1) {
    const candidates = found.map((i) => qualifiedName(i, all, options.languages ?? [])).sort();
    throw modelError("ambiguous_reference", `"${text}" designates ${found.length} instances${wording}: ${candidates.map((c) => `"${c}"`).join(", ")}; give more of the qualified name`, { reference: text, candidates });
  }
  return { schema: found[0].schema, key: found[0].key };
}
function referenceOfIn(all, key, languages = []) {
  const instance = all.get(key);
  if (!instance)
    throw modelError("unresolved_reference", `no instance with the id "${key}" has a name`, { reference: key });
  const labels = chainOf(instance, all).map((i) => labelOfName(i.name, languages));
  const full = labels.join(` ${NAME_SEPARATOR} `);
  for (let n = 1;n <= labels.length; n++) {
    const candidate = labels.slice(labels.length - n).join(` ${NAME_SEPARATOR} `);
    const found = matchReference(all, candidate);
    if (found.length === 1 && found[0].key === key)
      return { reference: candidate, full };
  }
  return { reference: full, full };
}
function nameBreaches(all, written, languages = []) {
  const groups = new Map;
  for (const instance of all.values()) {
    const id = `${instance.family}\x00${instance.scope ?? ""}`;
    const group = groups.get(id);
    if (group)
      group.push(instance);
    else
      groups.set(id, [instance]);
  }
  const breaches = [];
  for (const group of groups.values()) {
    if (group.length < 2)
      continue;
    for (const instance of group) {
      if (instance.imported || written !== "all" && !written.has(instance.key))
        continue;
      const others = group.filter((o) => o.key !== instance.key && o.names.some((t) => instance.names.includes(t)));
      if (others.length === 0)
        continue;
      const shared = instance.names.find((t) => others.some((o) => o.names.includes(t)));
      const scope = instance.scope !== null && all.get(instance.scope) ? `"${qualifiedName(all.get(instance.scope), all, languages)}"` : "the dataset";
      const who = [...new Set(others.map((o) => `"${o.schema}"`))].join(", ");
      breaches.push({ schema: instance.schema, key: instance.key, message: `"${qualifiedName(instance, all, languages)}" of "${instance.schema}" breaks the rule "name_scope": the name "${shared}" is also used in the scope ${scope} by ${others.length === 1 ? "another instance" : `${others.length} other instances`} of ${who}` });
    }
  }
  return breaches;
}
function scopeLoops(all, written, languages = []) {
  const breaches = [];
  for (const instance of all.values()) {
    if (instance.imported || written !== "all" && !written.has(instance.key))
      continue;
    const seen = new Set;
    let scope = instance.scope;
    while (scope !== null && !seen.has(scope) && scope !== instance.key) {
      seen.add(scope);
      scope = all.get(scope)?.scope ?? null;
    }
    if (scope !== instance.key)
      continue;
    breaches.push({
      schema: instance.schema,
      key: instance.key,
      message: `"${labelOfName(instance.name, languages)}" of "${instance.schema}" breaks the rule "name_scope": its scope leads back to it, so it has no qualified name`
    });
  }
  return breaches;
}

// ../../../node_modules/@scfloworg/core/dist/moduleActions.js
function scalarSchema(resolved, prop) {
  const schema = { type: resolved.base };
  const values = { ...resolved.constraints, ...prop.constraints }.enum;
  if (Array.isArray(values))
    schema.enum = values;
  return schema;
}
function defaultOf2(prop, resolved) {
  const raw = prop.default_value;
  if (raw === null || prop.constraints.is_array === true)
    return;
  if (typeof raw !== "string")
    return raw;
  if (raw.includes("${"))
    return;
  if (resolved.base === "number" || resolved.base === "integer")
    return Number(raw);
  if (resolved.base === "boolean")
    return raw === "true";
  return raw;
}
function isAuthoredProperty(prop) {
  return prop.constraints.__generated !== true && facetOfProperty(prop) === undefined && !prop.name.includes(".");
}
function parameterOf(prop, ctx, forUpdate) {
  const resolved = resolveType(prop.type, ctx);
  const clearable = forUpdate && prop.constraints.mandatory !== true && prop.constraints.is_array !== true;
  const description = typeof prop.constraints.description === "string" ? { description: prop.constraints.description } : {};
  if (resolved.kind === "relation") {
    return { type: clearable ? ["string", "null"] : "string", ref: prop.type, ...description };
  }
  if (resolved.kind === "map") {
    const values = forUpdate ? {} : { additionalProperties: scalarSchema(resolved.value, prop) };
    return { type: "object", ...values, ...description };
  }
  const value = scalarSchema(resolved, prop);
  if (prop.constraints.is_array === true)
    return { type: "array", items: value, ...description };
  if (clearable) {
    value.type = [resolved.base, "null"];
    if (Array.isArray(value.enum))
      value.enum = [...value.enum, null];
  }
  if (!forUpdate) {
    const fallback = defaultOf2(prop, resolved);
    if (fallback !== undefined)
      value.default = fallback;
  }
  return { ...value, ...description };
}
function objectSchema(properties, required) {
  return { type: "object", properties, required, additionalProperties: false };
}
var label = (short) => short.replace(/_/g, " ");
function crudOf(schema, operation) {
  const crud = schema.constraints.crud;
  return crud?.[operation] ?? "generated";
}
function generatedActions(model, module) {
  const ctx = model.set.context();
  const actions = [];
  for (const short of module.schemas.keys()) {
    const name = `${module.namespace}.${short}`;
    const schema = model.schemas.get(name);
    if (!schema || schema.constraints.abstract === true || isEmbedded(schema))
      continue;
    const target = facetTargetOf(schema);
    if (target !== undefined)
      actions.push(...facetActions(model, module, short, name, schema, target, ctx));
    else
      actions.push(...schemaActions(module, short, name, schema, ctx));
  }
  return actions;
}
function generatedActionIds(module) {
  const ids = [];
  const namespace = module.namespace;
  for (const [short, schema] of module.schemas) {
    if (schema.constraints.abstract === true || isEmbedded(schema))
      continue;
    if (facetTargetOf(schema) !== undefined) {
      if (crudOf(schema, "update") === "generated" && updatableProperties(schema, null).length > 0)
        ids.push(`${namespace}/update_${short}`);
      ids.push(`${namespace}/get_${short}`);
      continue;
    }
    const singleton = schema.constraints.singleton === true;
    if (!singleton && crudOf(schema, "create") === "generated")
      ids.push(`${namespace}/create_${short}`);
    if (crudOf(schema, "update") === "generated" && schema.constraints.constant !== true && updatableProperties(schema, keyPropertyName(schema)).length > 0)
      ids.push(`${namespace}/update_${short}`);
    if (!singleton && crudOf(schema, "delete") === "generated")
      ids.push(`${namespace}/delete_${short}`);
  }
  return ids;
}
var firstOf = (result) => result.after[0] ?? null;
function targetOf(model) {
  return {
    parameter: { type: "string", ref: model.schema, description: `the ${label(model.schema)} to act on` },
    filter: (id) => ({ [model.key]: id })
  };
}
function updatableProperties(schema, key) {
  return schema.properties.filter((p) => isAuthoredProperty(p) && p.name !== key && p.constraints.constant !== true && p.constraints.updated_by === undefined);
}
function schemaActions(module, short, name, schema, ctx) {
  const actions = [];
  const namespace = module.namespace;
  const key = keyPropertyName(schema);
  const target = targetOf({ schema: name, key });
  const base = { description: schema.description, writes: [name] };
  const singleton = schema.constraints.singleton === true;
  if (!singleton && crudOf(schema, "create") === "generated") {
    const properties = {};
    const required = [];
    for (const prop of schema.properties.filter(isAuthoredProperty)) {
      properties[prop.name] = parameterOf(prop, ctx, false);
      if ((prop.constraints.mandatory === true || prop.name === key) && prop.default_value === null)
        required.push(prop.name);
    }
    actions.push({
      ...base,
      id: `${namespace}/create_${short}`,
      title: `Create ${label(short)}`,
      kind: "action",
      destructive: false,
      parameters: objectSchema(properties, required),
      run: async (params, context) => firstOf(await context.runCommand(context.locator, { create: name, input: [params] }))
    });
  }
  const updatable = updatableProperties(schema, key);
  if (crudOf(schema, "update") === "generated" && schema.constraints.constant !== true && updatable.length > 0) {
    const properties = { id: target.parameter };
    for (const prop of updatable)
      properties[prop.name] = parameterOf(prop, ctx, true);
    actions.push({
      ...base,
      id: `${namespace}/update_${short}`,
      title: `Update ${label(short)}`,
      kind: "action",
      destructive: false,
      parameters: objectSchema(properties, ["id"]),
      async run({ id, ...input }, context) {
        return firstOf(await context.runCommand(context.locator, { update: name, filters: target.filter(id), input: [input] }));
      }
    });
  }
  if (!singleton && crudOf(schema, "delete") === "generated") {
    actions.push({
      ...base,
      id: `${namespace}/delete_${short}`,
      title: `Delete ${label(short)}`,
      kind: "action",
      destructive: true,
      parameters: objectSchema({ id: target.parameter, cascade: { type: "boolean", default: false, description: "also remove what needs a confirmation" } }, ["id"]),
      async run({ id, cascade }, context) {
        const command = { delete: name, filters: target.filter(id), ...cascade === true ? { cascade: true } : {} };
        return context.runCommand(context.locator, command);
      }
    });
  }
  return actions;
}
function facetActions(model, module, short, name, facet, targetName, ctx) {
  const actions = [];
  const namespace = module.namespace;
  const targetSchema = model.schemas.get(targetName);
  const target = targetOf({ schema: targetName, key: keyPropertyName(targetSchema) });
  const updatable = updatableProperties(facet, null);
  if (crudOf(facet, "update") === "generated" && updatable.length > 0) {
    const properties = { id: target.parameter };
    for (const prop of updatable)
      properties[prop.name] = parameterOf(prop, ctx, true);
    actions.push({
      id: `${namespace}/update_${short}`,
      title: `Update ${label(short)}`,
      description: facet.description,
      kind: "action",
      destructive: false,
      parameters: objectSchema(properties, ["id"]),
      writes: [name],
      async run({ id, ...values }, context) {
        const input = { [namespace]: values };
        const result = await context.runCommand(context.locator, { update: targetName, filters: target.filter(id), input: [input] });
        return firstOf(result)?.[namespace] ?? {};
      }
    });
  }
  actions.push({
    id: `${namespace}/get_${short}`,
    title: `Read ${label(short)}`,
    description: facet.description,
    kind: "read",
    destructive: false,
    parameters: objectSchema({ id: target.parameter }, ["id"]),
    writes: [],
    async run({ id }, context) {
      const result = await context.runCommand(context.locator, { query: targetName, filters: target.filter(id) });
      return firstOf(result)?.[namespace] ?? {};
    }
  });
  return actions;
}
function isMapping4(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
function checkActionWrite(model, moduleKey, writes, raw) {
  const command = resolveCommandForm(raw);
  if (command.kind === "query")
    return;
  const refuse = (what) => {
    throw modelError("write_not_declared", `an action of "${moduleKey}" writes ${what}, outside its writes`);
  };
  let name;
  try {
    name = model.set.resolveSchema(command.schema, moduleKey)?.key;
  } catch {
    refuse(`"${command.schema}"`);
  }
  if (name === undefined) {
    if (model.schemas.has(command.schema))
      name = command.schema;
    else
      return;
  }
  const schema = model.schemas.get(name);
  if (command.kind !== "update") {
    if (!writes.has(name))
      refuse(`"${name}"`);
    if (command.kind === "delete" || !schema)
      return;
  }
  if (!schema)
    return refuse(`"${name}"`);
  const namespaces = qualifiedNamespacesOf(schema);
  const entries = Array.isArray(command.input) ? command.input : [command.input];
  for (const item of entries) {
    if (!isMapping4(item))
      continue;
    for (const [key, value] of Object.entries(item)) {
      const namespace = namespaces.includes(key) ? key : namespaceOfName(key);
      if (namespace === undefined || !namespaces.includes(namespace)) {
        if (!writes.has(name))
          refuse(`"${key}" of "${name}"`);
        continue;
      }
      const names = key === namespace && isMapping4(value) ? Object.keys(value).map((n) => `${namespace}.${n}`) : [key];
      for (const qualified of names) {
        const prop = findProperty(schema, qualified);
        const facet = prop ? facetOfProperty(prop) : undefined;
        if (prop && (facet === undefined || !writes.has(facet)))
          refuse(`"${qualified}" of "${name}"`);
      }
    }
  }
}
function createRefResolver(model, query) {
  const { resolvers, impl } = createQueryReader(model, query);
  return async (name, value) => {
    const schema = model.schemas.get(name);
    if (!schema)
      return { id: null, names: [] };
    if (hasNameScope(schema)) {
      const all = await loadNamedInstances(impl, "", resolvers);
      return { id: resolveReferenceIn(all, resolvers, value, { schema: name }).key, names: [] };
    }
    const key = keyPropertyName(schema);
    let id = null;
    for (const instance of (await query({ query: name })).after) {
      if (instance[key] === value)
        id = value;
    }
    if (id === null && schema.constraints.abstract === true) {
      const all = await loadNamedInstances(impl, "", resolvers);
      id = resolveReferenceIn(all, resolvers, value, { schema: name }).key;
    }
    return { id, names: [] };
  };
}
function createQueryReader(model, query) {
  const resolvers = {
    ctx: { resolveSchema: (name) => model.schemas.get(name), resolveScalarType: (name) => model.scalarTypes.get(name) },
    schemas: model.schemas,
    scalarTypes: model.scalarTypes,
    importNamespaces: []
  };
  const impl = {
    listInstances: async (_rest, schemaName) => (await query({ query: schemaName })).after,
    getInstance: async (_rest, schemaName, key) => {
      const schema = model.schemas.get(schemaName);
      const keyName = schema ? keyPropertyName(schema) : null;
      if (keyName === null)
        return null;
      const found = (await query({ query: schemaName, filters: { [keyName]: key } })).after;
      return found[0] ?? null;
    }
  };
  return { resolvers, impl };
}
function createReferenceOf(model, query) {
  const { resolvers, impl } = createQueryReader(model, query);
  return async (name, key, languages = []) => {
    const schema = model.schemas.get(name);
    if (!schema || !hasNameScope(schema))
      return key;
    return referenceOfIn(await loadNamedInstances(impl, "", resolvers), key, languages).reference;
  };
}
function canonicalParameters(model, moduleKey, id, parameters) {
  const parsed = typeof parameters === "string" ? tryParse(parameters) ?? parameters : parameters;
  const walk = (value) => {
    if (Array.isArray(value))
      return value.map(walk);
    if (!isMapping4(value))
      return value;
    const copy = {};
    for (const [key, inner] of Object.entries(value)) {
      if (key === "ref" && typeof inner === "string") {
        const resolved = model.set.resolveSchema(inner, moduleKey);
        if (!resolved)
          throw modelError("constraint_violation", `action "${id}": "ref" names "${inner}", which is no schema`);
        copy[key] = resolved.key;
      } else
        copy[key] = walk(inner);
    }
    return copy;
  };
  return walk(parsed);
}
function tryParse(text) {
  try {
    return JSON.parse(text);
  } catch {
    return;
  }
}

// ../../../node_modules/@scfloworg/core/dist/modules.js
var IDENTIFIER2 = /^[A-Za-z_][A-Za-z0-9_]*$/;
var CORE_SCHEMAS = new Map(MCL_CORE.schemas.map((s) => [s.name, s]));
var CORE_SCALAR_TYPES = new Map(MCL_CORE.scalar_types.map((t) => [t.name, t]));
var CORE_CONTEXT = {
  resolveSchema: (name) => CORE_SCHEMAS.get(name),
  resolveScalarType: (name) => CORE_SCALAR_TYPES.get(name),
  builtinScalarTypes: false
};
function validateCoreInstance(schemaName, raw, where, passed = new Set) {
  const schema = CORE_SCHEMAS.get(schemaName);
  if (!isPlainObject(raw))
    throw modelError("constraint_violation", `${where} must be a mapping, as an instance of "${schemaName}"`);
  const declared = new Set(schema.properties.map((p) => p.name));
  const unknown = Object.keys(raw).filter((k) => !declared.has(k));
  if (unknown.length > 0) {
    throw modelError("constraint_violation", `${where} has ${unknown.map((k) => `"${k}"`).join(", ")}, which "${schemaName}" does not declare`);
  }
  const out = {};
  for (const prop of schema.properties) {
    const value = raw[prop.name];
    const path = `${where}.${prop.name}`;
    const isArray = prop.constraints.is_array === true;
    if (passed.has(prop.name)) {
      if (value === undefined || value === null)
        out[prop.name] = isArray ? [] : null;
      else if (isArray && !Array.isArray(value))
        throw modelError("constraint_violation", `${path} must be a list`);
      else
        out[prop.name] = value;
      continue;
    }
    const resolved = resolveType(prop.type, CORE_CONTEXT);
    if (resolved.kind === "relation") {
      if (value === undefined || value === null) {
        out[prop.name] = isArray ? [] : null;
      } else if (isArray) {
        if (!Array.isArray(value))
          throw modelError("constraint_violation", `${path} must be a list`);
        out[prop.name] = value.map((entry, i) => validateCoreInstance(resolved.schema.name, entry, `${path}[${i}]`));
      } else {
        out[prop.name] = validateCoreInstance(resolved.schema.name, value, path);
      }
      continue;
    }
    if (resolved.kind === "map")
      throw modelError("constraint_violation", `${path}: a map is not part of a manifest`);
    const eff = { ...resolved.constraints, ...prop.constraints };
    const scalar = (v, at) => {
      if (v === undefined)
        return prop.default_value ?? scalarDefaultValue(resolved);
      if (v === null)
        return scalarNullValue(resolved);
      if (typeof v === "object")
        throw modelError("constraint_violation", `${at} must be a ${resolved.base}`);
      return coerceScalar(v, resolved.base);
    };
    if (isArray) {
      if (value !== undefined && value !== null && !Array.isArray(value))
        throw modelError("constraint_violation", `${path} must be a list`);
      const values = (Array.isArray(value) ? value : []).map((v, i) => scalar(v, `${path}[${i}]`));
      for (const v of values)
        validateScalarValue(path, resolved.base, v, eff);
      out[prop.name] = values;
    } else {
      const v = scalar(value, path);
      validateScalarValue(path, resolved.base, v, eff);
      out[prop.name] = v;
    }
  }
  return out;
}
function isSkillFile(file) {
  if (!file.endsWith(".md") || file.includes("\\") || file.includes(":") || file.startsWith("/"))
    return false;
  return file.split("/").every((part) => part !== "" && part !== "." && part !== "..");
}
function listOfMappings(value, what) {
  if (value === null || value === undefined)
    return [];
  if (!Array.isArray(value))
    throw modelError("constraint_violation", `${what} must be a list`);
  return value.map((entry, i) => {
    if (!isPlainObject(entry))
      throw modelError("constraint_violation", `${what}[${i}] must be a mapping`);
    return entry;
  });
}
function validateModuleManifest(raw) {
  const owned = new Set(["schemas", "scalar_types", "actions", "skills", "guidelines", "docs", "migrations"]);
  const module = validateCoreInstance("module", raw, "the module", owned);
  const key = module.name;
  const namespace = module.namespace;
  const dependencies = module.dependencies;
  const listed = new Set;
  for (const dependency of dependencies) {
    if (dependency.module === MCL_CORE_KEY) {
      throw modelError("constraint_violation", `module "${key}" lists "${MCL_CORE_KEY}" as a dependency: its range is given by \`mcl\``);
    }
    if (dependency.module === key)
      throw modelError("constraint_violation", `module "${key}" depends on itself`);
    if (listed.has(dependency.module))
      throw modelError("constraint_violation", `module "${key}" lists "${dependency.module}" twice`);
    listed.add(dependency.module);
  }
  const names = new Set;
  const checkName = (entry, what) => {
    const name = entry.name;
    if (typeof name !== "string" || !IDENTIFIER2.test(name)) {
      throw modelError("constraint_violation", `a ${what} of module "${key}" is named ${JSON.stringify(name)}, which is not an identifier`);
    }
    if (isBaseScalarType(name))
      throw modelError("constraint_violation", `module "${key}" declares "${name}", a primitive of the engine`);
    if (names.has(name))
      throw modelError("duplicate_name", `module "${key}" declares "${name}" twice`);
    names.add(name);
  };
  const scalarTypes = listOfMappings(module.scalar_types, `the scalar_types of "${key}"`);
  for (const entry of scalarTypes)
    checkName(entry, "scalar type");
  const schemas = listOfMappings(module.schemas, `the schemas of "${key}"`);
  for (const entry of schemas)
    checkName(entry, "schema");
  const actionId = new RegExp(`^${namespace}/[A-Za-z_][A-Za-z0-9_]*$`);
  const ids = new Set;
  const actions = listOfMappings(module.actions, `the actions of "${key}"`).map((entry, i) => {
    const action = validateCoreInstance("action", entry, `the action ${i} of "${key}"`, new Set(["parameters", "writes", "body"]));
    const id = action.id;
    if (!actionId.test(id)) {
      throw modelError("constraint_violation", `action "${id}" of module "${key}" must be named "${namespace}/" and an identifier`);
    }
    if (ids.has(id))
      throw modelError("duplicate_name", `module "${key}" declares action "${id}" twice`);
    ids.add(id);
    return action;
  });
  const anyActionId = /^[A-Za-z_][A-Za-z0-9_]*\/[A-Za-z_][A-Za-z0-9_]*$/;
  const skillIds = new Set;
  const skills = listOfMappings(module.skills, `the skills of "${key}"`).map((entry, i) => {
    const skill = validateCoreInstance("skill", entry, `the skill ${i} of "${key}"`);
    const id = skill.id;
    const fail = (message) => {
      throw modelError("constraint_violation", `skill "${id}" of module "${key}" ${message}`);
    };
    if (!actionId.test(id))
      fail(`must be named "${namespace}/" and an identifier`);
    if (skillIds.has(id))
      throw modelError("duplicate_name", `module "${key}" declares skill "${id}" twice`);
    skillIds.add(id);
    if (skill.title.trim() === "")
      fail("has no title");
    if (skill.description.trim() === "")
      fail("has no description, which says when to use it");
    const uses = skill.uses;
    for (const name of uses)
      if (!anyActionId.test(name))
        fail(`uses ${JSON.stringify(name)}, which is not an action id`);
    const file = skill.file;
    if (!isSkillFile(file))
      fail(`names the file ${JSON.stringify(file)}, which is not a relative path to a .md file of the package`);
    return {
      id,
      title: skill.title,
      description: skill.description,
      uses: [...uses],
      exposure: skill.exposure,
      file
    };
  });
  let guidelines;
  if (module.guidelines !== null) {
    const entry = validateCoreInstance("guidelines", module.guidelines, `the guidelines of "${key}"`);
    const file = entry.file;
    const uses = entry.uses;
    const fail = (message) => {
      throw modelError("constraint_violation", `the guidelines of module "${key}" ${message}`);
    };
    if (!isSkillFile(file))
      fail(`name the file ${JSON.stringify(file)}, which is not a relative path to a .md file of the package`);
    for (const name of uses)
      if (!anyActionId.test(name))
        fail(`use ${JSON.stringify(name)}, which is not an action id`);
    guidelines = { file, uses: [...uses] };
  }
  const topicKeys = new Set;
  const topicName = /^[A-Za-z0-9_.-]+(\/[A-Za-z0-9_.-]+)*$/;
  const language = /^[a-z]{2,3}(-[A-Za-z0-9]+)*$/;
  const docs = listOfMappings(module.docs, `the docs of "${key}"`).map((entry, i) => {
    const topic = validateCoreInstance("topic", entry, `the topic ${i} of "${key}"`);
    const id = topic.id;
    const fail = (message) => {
      throw modelError("constraint_violation", `topic "${id}" of module "${key}" ${message}`);
    };
    if (!id.startsWith(`${namespace}/`) || !topicName.test(id.slice(namespace.length + 1)))
      fail(`must be named "${namespace}/" and a name of letters, digits, "_", "-" and "."`);
    const locale = topic.locale;
    if (!language.test(locale))
      fail(`has the locale ${JSON.stringify(locale)}, which is not a language tag such as "en"`);
    const topicKey = `${id}|${locale}`;
    if (topicKeys.has(topicKey))
      throw modelError("duplicate_name", `module "${key}" declares topic "${id}" in "${locale}" twice`);
    topicKeys.add(topicKey);
    if (topic.title.trim() === "")
      fail("has no title");
    if (topic.summary.trim() === "")
      fail("has no summary");
    const uses = topic.uses;
    for (const name of uses)
      if (!anyActionId.test(name))
        fail(`uses ${JSON.stringify(name)}, which is not an action id`);
    const file = topic.file;
    if (!isSkillFile(file))
      fail(`names the file ${JSON.stringify(file)}, which is not a relative path to a .md file of the package`);
    return {
      id,
      title: topic.title,
      summary: topic.summary,
      kind: topic.kind,
      audience: topic.audience,
      locale,
      context: [...topic.context],
      uses: [...uses],
      generated: topic.generated === true || topic.generated === "true",
      file
    };
  });
  const migrations = module.migrations;
  if (!Array.isArray(migrations))
    throw modelError("constraint_violation", `the migrations of "${key}" must be a list`);
  return {
    name: key,
    namespace,
    version: module.version,
    mcl: module.mcl,
    title: module.title,
    dependencies: dependencies.map((d) => ({ module: d.module, version: d.version })),
    schemas,
    scalar_types: scalarTypes,
    actions,
    ...skills.length > 0 ? { skills } : {},
    ...guidelines ? { guidelines } : {},
    ...docs.length > 0 ? { docs } : {},
    migrations
  };
}
function createModuleSet(manifests) {
  const core = {
    key: MCL_CORE_KEY,
    namespace: MCL_NAMESPACE,
    manifest: MCL_CORE,
    dependencyKeys: new Set,
    authoredSchemas: new Map,
    authoredScalarTypes: new Map,
    schemas: new Map(CORE_SCHEMAS),
    scalarTypes: new Map(CORE_SCALAR_TYPES),
    actions: new Map,
    inProgress: new Set
  };
  const byKey = new Map([[core.key, core]]);
  const byNamespace = new Map([[core.namespace, core]]);
  for (const given of manifests) {
    const manifest = validateModuleManifest(given);
    if (byKey.has(manifest.name))
      throw modelError("duplicate_name", `module "${manifest.name}" is given twice`);
    const clash = byNamespace.get(manifest.namespace);
    if (clash) {
      throw modelError("namespace_conflict", `modules "${clash.key}" and "${manifest.name}" both declare the namespace "${manifest.namespace}"`);
    }
    const entry = {
      key: manifest.name,
      namespace: manifest.namespace,
      manifest,
      dependencyKeys: new Set(manifest.dependencies.map((d) => d.module)),
      authoredSchemas: new Map(manifest.schemas.map((s) => [s.name, s])),
      authoredScalarTypes: new Map(manifest.scalar_types.map((t) => [t.name, t])),
      schemas: new Map,
      scalarTypes: new Map,
      actions: new Map(manifest.actions.map((a) => [a.id, a])),
      inProgress: new Set
    };
    byKey.set(entry.key, entry);
    byNamespace.set(entry.namespace, entry);
  }
  function entryOf(from) {
    if (from === undefined)
      return;
    const entry = byKey.get(from);
    if (!entry)
      throw modelError("key_not_found", `the module set holds no module "${from}"`);
    return entry;
  }
  function declares(entry, name) {
    return entry.schemas.has(name) || entry.scalarTypes.has(name) || entry.authoredSchemas.has(name) || entry.authoredScalarTypes.has(name);
  }
  function locate(name, from) {
    const dot = name.indexOf(".");
    if (dot < 0) {
      if (from && declares(from, name))
        return { entry: from, short: name };
      return declares(core, name) ? { entry: core, short: name } : undefined;
    }
    const target = byNamespace.get(name.slice(0, dot));
    const short = name.slice(dot + 1);
    if (!target)
      return;
    if (from && target !== from && target !== core && !from.dependencyKeys.has(target.key)) {
      throw modelError("reference_outside_module", `"${name}", written in module "${from.key}", names module "${target.key}", which is not one of its dependencies`);
    }
    return { entry: target, short };
  }
  function keyOf(entry, short) {
    return entry === core ? short : `${entry.namespace}.${short}`;
  }
  function canonical(name, from) {
    if (isBaseScalarType(name))
      return name;
    const located = locate(name, from);
    return located ? keyOf(located.entry, located.short) : name;
  }
  function canonicalType(type, from) {
    const array = /^\[(.*)\]$/.exec(type.trim());
    if (array)
      return `[${canonicalType(array[1].trim(), from)}]`;
    if (LOCALIZED_MAP_TYPES.has(type))
      return type;
    const map = parseMapType(type);
    if (map)
      return `{${canonical(map.key, from)}: ${canonical(map.value, from)}}`;
    return canonical(type, from);
  }
  function schemaOf(entry, short) {
    const done = entry.schemas.get(short);
    if (done)
      return done;
    if (!entry.authoredSchemas.has(short))
      return;
    if (entry.inProgress.has(short)) {
      return {
        name: short,
        description: "",
        content: "",
        extends: null,
        cannot_be_extended: false,
        properties: [],
        constraints: {}
      };
    }
    return processSchema(entry, short);
  }
  function scalarTypeOf(entry, short) {
    const done = entry.scalarTypes.get(short);
    if (done)
      return done;
    if (!entry.authoredScalarTypes.has(short))
      return;
    if (entry.inProgress.has(short))
      throw modelError("extends_cycle", `scalar type "${keyOf(entry, short)}" extends itself`);
    return processScalarType(entry, short);
  }
  function resolveIn(name, from, get) {
    const located = locate(name, from);
    if (!located)
      return;
    const definition = get(located.entry, located.short);
    return definition === undefined ? undefined : { module: located.entry, definition, key: keyOf(located.entry, located.short) };
  }
  function contextOf(from) {
    return {
      resolveSchema: (name) => resolveIn(name, from, schemaOf)?.definition,
      resolveScalarType: (name) => isBaseScalarType(name) ? undefined : resolveIn(name, from, scalarTypeOf)?.definition,
      builtinScalarTypes: false
    };
  }
  const canonicalContext = contextOf(undefined);
  function extendsOf(entry, short) {
    const done = entry.schemas.get(short);
    if (done)
      return done.extends;
    const raw = entry.authoredSchemas.get(short)?.extends;
    return typeof raw === "string" ? canonical(raw, entry) : null;
  }
  function checkExtendsChain(entry, short) {
    const self = keyOf(entry, short);
    const seen = new Set([self]);
    let current = extendsOf(entry, short);
    while (current) {
      if (seen.has(current))
        throw modelError("extends_cycle", `schema "${self}" extends itself through "${current}"`);
      seen.add(current);
      const located = locate(current, undefined);
      if (!located)
        return;
      current = extendsOf(located.entry, located.short);
    }
  }
  function processSchema(entry, short) {
    const raw = entry.authoredSchemas.get(short);
    checkExtendsChain(entry, short);
    const authored = { ...raw };
    if (typeof raw.extends === "string")
      authored.extends = canonical(raw.extends, entry);
    if (typeof raw.facet_of === "string")
      authored.facet_of = canonical(raw.facet_of, entry);
    if (Array.isArray(raw.checks)) {
      authored.checks = raw.checks.map((check) => isPlainObject(check) && isPlainObject(check.exists) && typeof check.exists.schema === "string" ? { ...check, exists: { ...check.exists, schema: canonical(check.exists.schema, entry) } } : check);
    }
    if (Array.isArray(raw.properties)) {
      authored.properties = raw.properties.map((p) => isPlainObject(p) && typeof p.type === "string" ? { ...p, type: canonicalType(p.type, entry) } : p);
    }
    entry.inProgress.add(short);
    try {
      const normalized = refuseSharedByNameOutsideMetaModel(processSchemaDescription(authored, canonicalContext));
      for (const prop of normalized.properties)
        resolveType(prop.type, canonicalContext);
      entry.schemas.set(short, normalized);
      return normalized;
    } finally {
      entry.inProgress.delete(short);
    }
  }
  function processScalarType(entry, short) {
    const raw = entry.authoredScalarTypes.get(short);
    const authored = { ...raw };
    if (typeof raw.extends === "string")
      authored.extends = canonical(raw.extends, entry);
    entry.inProgress.add(short);
    try {
      const normalized = processScalarTypeDescription(authored, canonicalContext.resolveScalarType);
      if (normalized.extends && !isBaseScalarType(normalized.extends))
        resolveType(normalized.extends, canonicalContext);
      entry.scalarTypes.set(short, normalized);
      return normalized;
    } finally {
      entry.inProgress.delete(short);
    }
  }
  for (const entry of byKey.values()) {
    for (const short of entry.authoredScalarTypes.keys())
      scalarTypeOf(entry, short);
    for (const short of entry.authoredSchemas.keys())
      schemaOf(entry, short);
  }
  for (const entry of byKey.values())
    checkActionDeclarations(entry);
  for (const entry of byKey.values())
    checkSkillUses(entry);
  for (const entry of byKey.values())
    checkTopicUses(entry);
  for (const entry of byKey.values())
    checkGuidelinesUses(entry);
  function checkSkillUses(entry) {
    checkUses(entry, "skill", entry.manifest.skills ?? []);
  }
  function checkTopicUses(entry) {
    checkUses(entry, "topic", entry.manifest.docs ?? []);
  }
  function checkGuidelinesUses(entry) {
    const { guidelines } = entry.manifest;
    checkUses(entry, "the guidelines", guidelines ? [{ id: guidelines.file, uses: guidelines.uses }] : []);
  }
  function checkUses(entry, what, skills) {
    if (skills.length === 0)
      return;
    const reachable = new Map([[entry.namespace, entry]]);
    for (const key of entry.dependencyKeys) {
      const dependency = byKey.get(key);
      if (dependency)
        reachable.set(dependency.namespace, dependency);
    }
    const idsOf = new Map;
    const actionsOf = (owner) => {
      let ids = idsOf.get(owner);
      if (!ids) {
        ids = new Set([...owner.actions.keys(), ...generatedActionIds(owner)]);
        idsOf.set(owner, ids);
      }
      return ids;
    };
    for (const skill of skills) {
      for (const name of skill.uses) {
        const owner = reachable.get(name.slice(0, name.indexOf("/")));
        if (!owner || !actionsOf(owner).has(name)) {
          throw modelError("constraint_violation", `module "${entry.key}": ${what} "${skill.id}" uses "${name}", not an action of the module or of a dependency`);
        }
      }
    }
  }
  function checkActionDeclarations(entry) {
    const fail = (message) => {
      throw modelError("constraint_violation", `module "${entry.key}": ${message}`);
    };
    const isAction = (id) => typeof id === "string" && entry.actions.has(id);
    for (const [short, schema] of entry.schemas) {
      const crud = schema.constraints.crud;
      if (crud !== undefined) {
        if (!isPlainObject(crud))
          fail(`the crud of "${short}" must be a mapping`);
        const facetOrSingleton = typeof schema.constraints.facet_of === "string" || schema.constraints.singleton === true;
        for (const [operation, value] of Object.entries(crud)) {
          if (!["create", "update", "delete"].includes(operation))
            fail(`the crud of "${short}" has an unknown operation "${operation}"`);
          if (value !== "generated" && value !== "none" && !isAction(value))
            fail(`the crud of "${short}" names ${JSON.stringify(value)}, not an action of the module`);
          if (operation !== "update" && value !== "none" && facetOrSingleton)
            fail(`"${short}" is a facet or a singleton and offers no ${operation}`);
        }
      }
      const parent = schema.extends ? canonicalContext.resolveSchema(schema.extends) : undefined;
      for (const prop of schema.properties) {
        const updatedBy = prop.constraints.updated_by;
        if (updatedBy === undefined)
          continue;
        if (parent?.properties.some((p) => p.name === prop.name && p.constraints.updated_by === updatedBy))
          continue;
        if (!isAction(updatedBy))
          fail(`"${short}.${prop.name}" is updated by ${JSON.stringify(updatedBy)}, not an action of the module`);
        if (prop.constraints.constant === true)
          fail(`"${short}.${prop.name}" is constant and cannot have an "updated_by"`);
      }
    }
    for (const [id, action] of entry.actions) {
      if (action.writes === undefined || action.writes === null)
        continue;
      if (!Array.isArray(action.writes))
        fail(`the writes of "${id}" must be a list`);
      for (const name of action.writes) {
        let owner;
        try {
          owner = typeof name === "string" ? locate(name, entry)?.entry : undefined;
          if (owner && !schemaOf(owner, locate(name, entry).short))
            owner = undefined;
        } catch {
          owner = undefined;
        }
        if (owner !== entry)
          fail(`"${id}" writes ${JSON.stringify(name)}, not a schema of the module`);
      }
    }
  }
  const modules = [...byKey.values()];
  return {
    modules,
    module: (key) => byKey.get(key),
    resolveSchema: (name, from) => resolveIn(name, entryOf(from), schemaOf),
    resolveScalarType: (name, from) => isBaseScalarType(name) ? undefined : resolveIn(name, entryOf(from), scalarTypeOf),
    requireSchema(name, from) {
      const resolved = resolveIn(name, entryOf(from), schemaOf);
      if (!resolved) {
        throw modelError("unknown_schema", `"${name}" names no schema ${from === undefined ? "outside a module" : `in module "${from}"`}`);
      }
      return resolved;
    },
    context: (from) => contextOf(entryOf(from))
  };
}

// ../../../node_modules/@scfloworg/core/dist/datasetModules.js
var MODULE_STORE = "module";
var LOCAL_PUBLISHER = "local";
function isLocalModule(key) {
  return key.startsWith(`${LOCAL_PUBLISHER}:`);
}
function canonicalJson2(value) {
  if (Array.isArray(value))
    return `[${value.map((v) => v === undefined ? "null" : canonicalJson2(v)).join(",")}]`;
  if (value !== null && typeof value === "object") {
    const entries = Object.keys(value).sort().filter((k) => value[k] !== undefined).map((k) => `${JSON.stringify(k)}:${canonicalJson2(value[k])}`);
    return `{${entries.join(",")}}`;
  }
  return JSON.stringify(value);
}
async function moduleDigest(manifest) {
  const bytes = new TextEncoder().encode(canonicalJson2(validateModuleManifest(manifest)));
  const hash = new Uint8Array(await globalThis.crypto.subtle.digest("SHA-256", bytes));
  return `sha256:${[...hash].map((b) => b.toString(16).padStart(2, "0")).join("")}`;
}
async function datasetModuleOf(manifest) {
  return { module: manifest.name, version: manifest.version, digest: await moduleDigest(manifest) };
}
async function readModuleEntries(impl, rest) {
  const info = await impl.getDataset(rest);
  return Array.isArray(info.modules) ? info.modules : [];
}
async function readModuleManifests(impl, rest, entries) {
  const list = entries ?? await readModuleEntries(impl, rest);
  return Promise.all(list.map(async (entry) => {
    const raw = await impl.getInstance(rest, MODULE_STORE, entry.module, NO_ROLES);
    if (raw === null)
      throw modelError("key_not_found", `the dataset lists module "${entry.module}" but embeds no manifest for it`);
    return raw;
  }));
}
async function writeModules(impl, rest, manifests) {
  const entries = await Promise.all(manifests.map(datasetModuleOf));
  const kept = new Set(entries.map((e) => e.module));
  for (const raw of await impl.listInstances(rest, MODULE_STORE, NO_ROLES)) {
    const key = raw.name;
    if (!kept.has(key))
      await impl.deleteInstance(rest, MODULE_STORE, key);
  }
  for (const manifest of manifests) {
    await impl.putInstance(rest, MODULE_STORE, manifest.name, manifest, NO_ROLES);
  }
  await impl.updateDataset(rest, { modules: entries });
  return entries;
}
function buildDatasetModel(manifests) {
  const set = createModuleSet(manifests);
  const schemas = new Map;
  const scalarTypes = new Map;
  for (const type of MCL_CORE.scalar_types)
    scalarTypes.set(type.name, type);
  for (const module of set.modules) {
    if (module.key === MCL_CORE.name)
      continue;
    const qualify = (short) => `${module.namespace}.${short}`;
    for (const [short, type] of module.scalarTypes)
      scalarTypes.set(qualify(short), { ...type, name: qualify(short) });
    for (const [short, schema] of module.schemas)
      schemas.set(qualify(short), { ...schema, name: qualify(short) });
  }
  generateInverseRelations(schemas);
  assembleFacets(schemas);
  validateRules(schemas, { resolveSchema: (n) => schemas.get(n), resolveScalarType: (n) => scalarTypes.get(n) });
  return { set, schemas, scalarTypes };
}
function withExtenders2(schemas, name) {
  const found = [name];
  for (let i = 0;i < found.length; i++) {
    for (const s of schemas.values())
      if (s.extends === found[i] && !found.includes(s.name))
        found.push(s.name);
  }
  return found;
}
function generateInverseRelations(schemas) {
  for (const name of [...schemas.keys()]) {
    const schema = schemas.get(name);
    const parent = schema.extends ? schemas.get(schema.extends) : undefined;
    for (const prop of schema.properties) {
      const inverseName = prop.constraints.inverse_name;
      if (typeof inverseName !== "string")
        continue;
      if (parent?.properties.some((p) => p.name === prop.name && p.constraints.inverse_name === inverseName))
        continue;
      if (!schemas.has(prop.type))
        continue;
      const name = generatedInverseName(schema.name, prop);
      if (name !== inverseName && prop.constraints.inverse_is_mandatory === true) {
        throw modelError("constraint_violation", `"${schema.name}.${prop.name}" has "inverse_is_mandatory" on "${prop.type}" of another module — a virtual relation across modules is optional`);
      }
      const virtual = {
        name,
        type: schema.name,
        default_value: null,
        null_value: null,
        constraints: {
          is_array: prop.constraints.inverse_is_array === true,
          mandatory: prop.constraints.inverse_is_mandatory === true,
          owner: prop.constraints.owns === true,
          __generated: true
        }
      };
      for (const targetName of withExtenders2(schemas, prop.type)) {
        const target = schemas.get(targetName);
        const existing = target.properties.find((p) => p.name === name);
        if (existing) {
          if (existing.constraints.__generated === true)
            continue;
          throw modelError("inverse_name_conflict", `"${name}" already exists on "${target.name}" and is not a generated inverse relation`);
        }
        schemas.set(targetName, { ...target, properties: [...target.properties, virtual] });
      }
    }
  }
}
var modelCache = new Map;
var MODEL_CACHE_SIZE = 32;
async function loadDatasetModel(impl, rest) {
  const entries = await readModuleEntries(impl, rest);
  if (entries.length === 0)
    return null;
  const cacheKey = entries.map((e) => `${e.module}@${e.digest}`).join("|");
  const cached = modelCache.get(cacheKey);
  if (cached)
    return cached;
  const model = buildDatasetModel(await readModuleManifests(impl, rest, entries));
  if (modelCache.size >= MODEL_CACHE_SIZE)
    modelCache.delete(modelCache.keys().next().value);
  modelCache.set(cacheKey, model);
  return model;
}

// ../../../node_modules/@scfloworg/core/dist/resolvers.js
var IMPORT_SCHEMA = MCL_CORE.schemas.find((s) => s.name === "import");
function importNamespaceOf(key, namespaces) {
  let found;
  for (const ns of namespaces)
    if (key.startsWith(ns) && (found === undefined || ns.length > found.length))
      found = ns;
  return found;
}
async function loadResolvers(impl, rest) {
  const schemas = new Map(Object.entries(META_SCHEMAS));
  const scalarTypes = new Map;
  for (const raw of await impl.listInstances(rest, "schema", SCHEMA_ROLES)) {
    const s = raw;
    schemas.set(s.name, s.content === undefined ? { ...s, content: "" } : s);
  }
  for (const raw of await impl.listInstances(rest, "scalar_type", NO_ROLES)) {
    const st = raw;
    scalarTypes.set(st.name, st);
  }
  const model = await loadDatasetModel(impl, rest);
  if (model) {
    for (const [key, schema] of model.schemas)
      if (!schemas.has(key))
        schemas.set(key, schema);
    for (const [key, type] of model.scalarTypes)
      if (!scalarTypes.has(key))
        scalarTypes.set(key, type);
  }
  if (!schemas.has(IMPORT_SCHEMA.name))
    schemas.set(IMPORT_SCHEMA.name, IMPORT_SCHEMA);
  const importNamespaces = (await impl.listInstances(rest, "import", NO_ROLES)).map((raw) => raw.namespace).filter((ns) => typeof ns === "string" && ns !== "");
  const ctx = {
    resolveSchema: (name) => schemas.get(name),
    resolveScalarType: (name) => scalarTypes.get(name),
    extendingSchemas: (name) => extendingSchemasOf(name, schemas)
  };
  return { ctx, schemas, scalarTypes, importNamespaces };
}
function extendingSchemasOf(name, schemas) {
  const root = schemas.get(name);
  if (!root)
    return [];
  const result = [root];
  for (const candidate of schemas.values()) {
    if (candidate.name === name)
      continue;
    let current = candidate.extends;
    while (current) {
      if (current === name) {
        result.push(candidate);
        break;
      }
      current = schemas.get(current)?.extends ?? null;
    }
  }
  return result;
}

// ../../../node_modules/@scfloworg/core/dist/command.js
function clone2(value) {
  return JSON.parse(JSON.stringify(value));
}
function keyOf(schema, instance) {
  const obj = instance;
  const propName = keyPropertyName(schema);
  if (!propName)
    throw modelError("constraint_violation", `"${schema.name}" is embedded, has no key`);
  const value = obj[propName];
  if (typeof value !== "string") {
    throw modelError("constraint_violation", `"${schema.name}" instance is missing its key property "${propName}"`);
  }
  return value;
}
function emptyResult() {
  return { before: [], after: [], "cascade-deleted": [], "updated-before": [], "updated-after": [] };
}
var KEY_PROPERTIES = ["name", "id"];
function projectObject(value, keep) {
  if (value === null || typeof value !== "object" || Array.isArray(value))
    return value;
  const projected = {};
  for (const [name, propValue] of Object.entries(value)) {
    if (keep.has(name))
      projected[name] = propValue;
  }
  return projected;
}
function shapeResult(result, schema, options, kind) {
  let shaped = result;
  if (options?.properties !== undefined) {
    const namespaces = qualifiedNamespacesOf(schema);
    for (const name of options.properties) {
      if (!KEY_PROPERTIES.includes(name) && !findProperty(schema, name) && !namespaces.includes(name)) {
        throw modelError("unknown_property", `"${name}" is not a property of "${schema.name}"`);
      }
    }
    const keep = new Set([...KEY_PROPERTIES, ...options.properties]);
    for (const prop of schema.properties) {
      const dot = prop.name.indexOf(".");
      if (dot > 0 && keep.has(prop.name.slice(0, dot)))
        keep.add(prop.name);
    }
    shaped = {
      before: result.before.map((v) => projectObject(v, keep)),
      after: result.after.map((v) => projectObject(v, keep)),
      "cascade-deleted": result["cascade-deleted"].map((v) => projectObject(v, keep)),
      "updated-before": result["updated-before"].map((v) => projectObject(v, keep)),
      "updated-after": result["updated-after"].map((v) => projectObject(v, keep))
    };
  }
  const fillBefore = options?.before ?? kind !== "query";
  if (!fillBefore) {
    shaped = { ...shaped, before: [], "updated-before": [] };
  }
  return shaped;
}
var ALLOWED_COMMAND_KEYS = new Set(["kind", "schema", "namespace", "filters", "input", "cascade", "result", "as"]);
var ALLOWED_RESULT_KEYS = new Set(["properties", "before"]);
function validateResultOptions(raw) {
  if (raw === undefined)
    return;
  if (raw === null || typeof raw !== "object" || Array.isArray(raw)) {
    throw modelError("unknown_result_option", "`result` must be a mapping of properties/before");
  }
  const obj = raw;
  const unknown = Object.keys(obj).filter((k) => !ALLOWED_RESULT_KEYS.has(k));
  if (unknown.length > 0) {
    throw modelError("unknown_result_option", `unrecognized result option${unknown.length === 1 ? "" : "s"} ${unknown.map((k) => `"${k}"`).join(", ")} — expected one of properties, before`);
  }
  if (obj.properties !== undefined && (!Array.isArray(obj.properties) || obj.properties.some((p) => typeof p !== "string"))) {
    throw modelError("unknown_result_option", "`result.properties` must be an array of property names");
  }
  if (obj.before !== undefined && typeof obj.before !== "boolean") {
    throw modelError("unknown_result_option", "`result.before` must be a boolean");
  }
}
function resolveCommandForm(raw) {
  if (raw === null || typeof raw !== "object" || Array.isArray(raw)) {
    throw modelError("missing_command_kind", "a command must be a mapping");
  }
  const obj = { ...raw };
  const sugarKeys = COMMAND_KINDS.filter((k) => Object.prototype.hasOwnProperty.call(obj, k));
  const hasKind = Object.prototype.hasOwnProperty.call(obj, "kind");
  if (sugarKeys.length > 1) {
    throw modelError("ambiguous_command_kind", `only one of ${sugarKeys.join(", ")} may be given`);
  }
  if (hasKind && sugarKeys.length === 1) {
    throw modelError("ambiguous_command_kind", `"kind" and "${sugarKeys[0]}" cannot both be given`);
  }
  if (!hasKind && sugarKeys.length === 0) {
    throw modelError("missing_command_kind", '"kind" is required, or one of query/create/update/delete');
  }
  if (sugarKeys.length === 1) {
    const kind = sugarKeys[0];
    const schemaValue = obj[kind];
    delete obj[kind];
    obj.kind = kind;
    obj.schema = schemaValue;
  }
  const unknownKeys = Object.keys(obj).filter((k) => !ALLOWED_COMMAND_KEYS.has(k));
  if (unknownKeys.length > 0) {
    throw modelError("unknown_command_property", `unrecognized command propert${unknownKeys.length === 1 ? "y" : "ies"} ${unknownKeys.map((k) => `"${k}"`).join(", ")} — expected one of kind, schema, namespace, filters, input, cascade, result, as`);
  }
  if (obj.cascade !== undefined) {
    if (obj.kind !== "delete")
      throw modelError("constraint_violation", `"cascade" belongs to a delete, not to a ${String(obj.kind)}`);
    if (typeof obj.cascade !== "boolean")
      throw modelError("constraint_violation", `"cascade" is a boolean`);
  }
  validateResultOptions(obj.result);
  return obj;
}
function coerceScalar(value, base) {
  if (value === null)
    return null;
  switch (base) {
    case "number":
      return typeof value === "number" ? value : Number(value);
    case "integer":
      return typeof value === "number" ? Math.trunc(value) : Math.trunc(Number(value));
    case "boolean":
      if (typeof value === "boolean")
        return value;
      if (value === "true")
        return true;
      if (value === "false")
        return false;
      return Boolean(value);
    default:
      return typeof value === "string" ? value : String(value);
  }
}
function checkMapEntry(where, key, value, base) {
  const ok = base === "string" ? typeof value === "string" : base === "boolean" ? typeof value === "boolean" : base === "integer" ? Number.isInteger(value) : typeof value === "number";
  if (!ok)
    throw modelError("constraint_violation", `entry "${key}" of ${where} must be a ${base}, got ${JSON.stringify(value)}`);
  return value;
}
function isMapOperation(resolved, mapping) {
  const keys = Object.keys(mapping);
  if (keys.length !== 1 || keys[0] !== "set" && keys[0] !== "remove")
    return false;
  try {
    validateScalarValue("key", resolved.key.base, keys[0], { ...resolved.key.constraints });
    return false;
  } catch {
    return true;
  }
}
function resolveMapOperation(prop, schemaName, current, operation) {
  const where = `"${prop.name}" on "${schemaName}"`;
  const entries = isPlainObject(current) ? { ...current } : {};
  if ("set" in operation) {
    const operand = operation.set;
    if (!isPlainObject(operand))
      throw modelError("invalid_map_operation", `"set" on ${where} takes a mapping of entries`);
    return { ...entries, ...operand };
  }
  const operand = operation.remove;
  if (!Array.isArray(operand) || operand.some((key) => typeof key !== "string")) {
    throw modelError("invalid_map_operation", `"remove" on ${where} takes an array of keys`);
  }
  for (const key of operand)
    delete entries[key];
  return entries;
}
function resolvePatchMapping(prop, resolved, schemaName, current, mapping) {
  if (resolved.kind !== "map")
    return resolveTextOperation(prop, resolved, schemaName, current, mapping);
  return isMapOperation(resolved, mapping) ? resolveMapOperation(prop, schemaName, current, mapping) : mapping;
}
function computeMapValue(prop, hasProvided, providedRaw, resolved, schemaName) {
  if (!hasProvided || providedRaw === null || providedRaw === undefined)
    return {};
  const where = `"${prop.name}" on "${schemaName}"`;
  if (!isPlainObject(providedRaw)) {
    throw modelError("constraint_violation", `${where} is a map and takes a mapping of entries`);
  }
  if (isMapOperation(resolved, providedRaw)) {
    throw modelError("constraint_violation", `${where} is a map; a map operation ("set", "remove") only an update applies`);
  }
  const map = {};
  for (const [key, value] of Object.entries(providedRaw)) {
    map[key] = checkMapEntry(where, key, value, resolved.value.base);
  }
  return map;
}
function validateMapValue(propName, resolved, propConstraints, value) {
  const current = value === null || value === undefined ? {} : value;
  if (!isPlainObject(current)) {
    throw modelError("constraint_violation", `"${propName}" is a map and must be a mapping of entries`);
  }
  const entries = Object.entries(current);
  if (typeof propConstraints.min_length === "number" && entries.length < propConstraints.min_length) {
    throw modelError("constraint_violation", `"${propName}" has fewer than ${propConstraints.min_length} entries`);
  }
  if (typeof propConstraints.max_length === "number" && entries.length > propConstraints.max_length) {
    throw modelError("constraint_violation", `"${propName}" has more than ${propConstraints.max_length} entries`);
  }
  for (const [key, entry] of entries) {
    validateScalarValue(`${propName} key "${key}"`, resolved.key.base, key, { ...resolved.key.constraints });
    checkMapEntry(`"${propName}"`, key, entry, resolved.value.base);
    validateScalarValue(`${propName}.${key}`, resolved.value.base, entry, { ...resolved.value.constraints });
  }
}
function computePropertyValue(prop, hasProvided, providedRaw, resolved, instanceSoFar, schema, datasetValue) {
  if (isDerivedRelation(prop)) {
    if (hasProvided)
      throw modelError("constraint_violation", `"${prop.name}" is derived from "${prop.constraints.chain_root}" on "${schema.name}" and cannot be written`);
    return null;
  }
  const isArray = prop.constraints.is_array === true;
  if (resolved.kind === "map") {
    if (!hasProvided && prop.default_value !== null) {
      const value = substitutePlaceholders(prop.default_value, { this: { ...instanceSoFar, schema }, dataset: datasetValue });
      return computeMapValue(prop, true, value, resolved, schema.name);
    }
    return computeMapValue(prop, hasProvided, providedRaw, resolved, schema.name);
  }
  const context = {
    this: { ...instanceSoFar, schema },
    dataset: datasetValue
  };
  if (resolved.kind === "relation") {
    if (hasProvided)
      return providedRaw === undefined ? null : providedRaw;
    if (prop.default_value !== null && !isArray) {
      const key = substitutePlaceholders(prop.default_value, context);
      return key === "" || key === undefined ? null : key;
    }
    return isArray ? [] : null;
  }
  if (!hasProvided && isArray && prop.default_value !== null) {
    const resolvedVal = substitutePlaceholders(prop.default_value, context);
    const values = (Array.isArray(resolvedVal) ? resolvedVal : resolvedVal === null || resolvedVal === "" ? [] : [resolvedVal]).map((v) => coerceScalar(v, resolved.base));
    return prop.constraints.is_set === true ? canonicalSet(prop.name, values, { ...resolved.constraints, ...prop.constraints }) : values;
  }
  if (hasProvided) {
    if (providedRaw === null || providedRaw === undefined) {
      const raw = prop.null_value;
      if (raw === null)
        return scalarNullValue(resolved);
      const resolvedVal = substitutePlaceholders(raw, context);
      return coerceScalar(resolvedVal, resolved.base);
    }
    if (isPlainObject(providedRaw)) {
      throw modelError("constraint_violation", `"${prop.name}" on "${schema.name}" is a scalar; a mapping value is a text operation, which only an update applies`);
    }
    if (isArray && Array.isArray(providedRaw)) {
      const values = providedRaw.map((v) => coerceScalar(v, resolved.base));
      return prop.constraints.is_set === true ? canonicalSet(prop.name, values, { ...resolved.constraints, ...prop.constraints }) : values;
    }
    return coerceScalar(providedRaw, resolved.base);
  }
  if (isArray)
    return [];
  if (prop.default_value !== null) {
    const resolvedVal = substitutePlaceholders(prop.default_value, context);
    return coerceScalar(resolvedVal, resolved.base);
  }
  return scalarDefaultValue(resolved);
}
var PLACEHOLDER = /\$\{([^}]*)\}/g;
async function crossRelations(impl, rest, resolvers, schema, prop, instanceSoFar) {
  const crossing = (content) => {
    const path = content.trim().split(".");
    if (path[0] !== "this" || path.length < 3)
      return;
    const first = findProperty(schema, path[1]);
    if (!first || first.constraints.is_array === true)
      return;
    return resolveType(first.type, resolvers.ctx).kind === "relation" ? path.slice(1) : undefined;
  };
  const ctx = { ...resolvers.ctx, impl, rest };
  let missing = false;
  const rewrite = async (value) => {
    if (typeof value === "string") {
      const whole = /^\$\{([^}]*)\}$/.exec(value.trim());
      if (whole) {
        const path = crossing(whole[1]);
        if (!path)
          return value;
        const found = await valueOnPath(instanceSoFar, schema, path, ctx);
        if (found === undefined)
          missing = true;
        return found ?? null;
      }
      let out = "";
      let last = 0;
      for (const match of value.matchAll(PLACEHOLDER)) {
        const path = crossing(match[1]);
        out += value.slice(last, match.index);
        last = match.index + match[0].length;
        if (!path) {
          out += match[0];
          continue;
        }
        const found = await valueOnPath(instanceSoFar, schema, path, ctx);
        if (found === undefined)
          missing = true;
        out += found === undefined || found === null ? "" : typeof found === "object" ? JSON.stringify(found) : String(found);
      }
      return out + value.slice(last);
    }
    if (Array.isArray(value))
      return Promise.all(value.map(rewrite));
    if (value !== null && typeof value === "object") {
      const out = {};
      for (const [k, v] of Object.entries(value))
        out[k] = await rewrite(v);
      return out;
    }
    return value;
  };
  const template = prop.default_value;
  if (template === null)
    return null;
  const rewritten = await rewrite(template);
  if (missing)
    return null;
  return rewritten;
}
function mayCrossRelations(prop) {
  return prop.default_value !== null && /\$\{\s*this\.[A-Za-z_][A-Za-z0-9_]*\./.test(JSON.stringify(prop.default_value));
}
function isNoValue(value, resolved) {
  if (value === null || value === undefined)
    return true;
  return resolved.kind === "scalar" && value === scalarDefaultValue(resolved);
}
function requiresDistinct(constraints) {
  return constraints.is_set === true || constraints.is_unique === true;
}
function assertDistinct(propName, values) {
  const seen = new Set;
  for (const v of values) {
    const entry = String(v);
    if (seen.has(entry)) {
      throw modelError("constraint_violation", `"${propName}" holds ${JSON.stringify(v)} more than once and its entries must be distinct`);
    }
    seen.add(entry);
  }
}
function canonicalSet(propName, values, eff) {
  assertDistinct(propName, values);
  const order = Array.isArray(eff.enum) ? eff.enum.map((e) => String(e)) : [];
  const rank = (v) => {
    const index = order.indexOf(String(v));
    return index < 0 ? order.length : index;
  };
  return [...values].sort((a, b) => rank(a) - rank(b));
}
function validateScalarValue(propName, base, value, eff) {
  if (value === null)
    return;
  if (Array.isArray(eff.enum)) {
    if (!eff.enum.some((e) => String(e) === String(value))) {
      throw modelError("constraint_violation", `"${propName}" must be one of ${JSON.stringify(eff.enum)}, got ${JSON.stringify(value)}`);
    }
  }
  if (base === "string" && typeof eff.pattern === "string" && eff.pattern !== "") {
    if (!new RegExp(eff.pattern).test(String(value))) {
      throw modelError("constraint_violation", `"${propName}" does not match pattern ${eff.pattern}`);
    }
  }
  if ((base === "number" || base === "integer") && typeof value !== "undefined") {
    const n = Number(value);
    if (typeof eff.minimum === "number" && n < eff.minimum)
      throw modelError("constraint_violation", `"${propName}" below minimum`);
    if (typeof eff.maximum === "number" && n > eff.maximum)
      throw modelError("constraint_violation", `"${propName}" above maximum`);
    if (typeof eff.exclusive_minimum === "number" && n <= eff.exclusive_minimum)
      throw modelError("constraint_violation", `"${propName}" not above exclusive minimum`);
    if (typeof eff.exclusive_maximum === "number" && n >= eff.exclusive_maximum)
      throw modelError("constraint_violation", `"${propName}" not below exclusive maximum`);
    if (typeof eff.multiple_of === "number" && eff.multiple_of !== 0 && n % eff.multiple_of !== 0)
      throw modelError("constraint_violation", `"${propName}" is not a multiple of ${eff.multiple_of}`);
  }
}
function validateInstance(schema, instance, resolvers, options) {
  for (const prop of schema.properties) {
    const value = instance[prop.name];
    if (facetOfProperty(prop) !== undefined && (value === undefined || value === null))
      continue;
    const resolved = resolveType(prop.type, resolvers.ctx);
    const isArray = prop.constraints.is_array === true;
    if (resolved.kind === "relation") {
      if (prop.constraints.mandatory === true) {
        const empty = isArray ? !Array.isArray(value) || value.length === 0 : value === null || value === undefined;
        if (empty)
          throw modelError("constraint_violation", `"${prop.name}" is mandatory on "${schema.name}"`);
      }
      continue;
    }
    if (resolved.kind === "map") {
      validateMapValue(prop.name, resolved, prop.constraints, value);
      continue;
    }
    const eff = { ...resolved.constraints, ...prop.constraints };
    if (isArray) {
      if (typeof prop.constraints.min_length === "number" && (!Array.isArray(value) || value.length < prop.constraints.min_length)) {
        throw modelError("constraint_violation", `"${prop.name}" has fewer than ${prop.constraints.min_length} elements`);
      }
      if (typeof prop.constraints.max_length === "number" && Array.isArray(value) && value.length > prop.constraints.max_length) {
        throw modelError("constraint_violation", `"${prop.name}" has more than ${prop.constraints.max_length} elements`);
      }
      if (requiresDistinct(prop.constraints))
        assertDistinct(prop.name, Array.isArray(value) ? value : []);
      for (const v of Array.isArray(value) ? value : [])
        validateScalarValue(prop.name, resolved.base, v, eff);
    } else {
      validateScalarValue(prop.name, resolved.base, value, eff);
    }
  }
  if (hasNameScope(schema))
    assertValidName(schema.name, instance.name);
  if (!isRoot(schema)) {
    const owners = ownerProperties(schema);
    if (owners.length > 0) {
      const nonNull = owners.filter((p) => instance[p.name] !== null && instance[p.name] !== undefined).length;
      if (nonNull > 1) {
        throw modelError("constraint_violation", `"${schema.name}" instance must have exactly one owner (has ${nonNull})`);
      }
      if (nonNull === 0) {
        if (!options.isUpdate) {
          throw modelError("constraint_violation", `"${schema.name}" instance must have exactly one owner (has ${nonNull})`);
        }
        return true;
      }
    }
  }
  return false;
}
function toKeyArray(value) {
  if (value === null || value === undefined)
    return [];
  if (Array.isArray(value))
    return value.filter((v) => typeof v === "string");
  return typeof value === "string" ? [value] : [];
}
async function findInstanceByKey(impl, rest, resolvers, declaredSchema, key) {
  for (const candidate of collectExtendingSchemas(declaredSchema, resolvers)) {
    const roles = derivePropertyRoles(candidate);
    const instance = await impl.getInstance(rest, candidate.name, key, roles);
    if (instance !== null)
      return { schema: candidate, instance, roles };
  }
  return null;
}
function declaringRootSchema(schema, resolvers, prop) {
  let current = schema;
  while (current.extends) {
    const parent = resolvers.schemas.get(current.extends);
    if (!parent)
      break;
    const parentProp = parent.properties.find((p) => p.name === prop.name && p.constraints.inverse_name === prop.constraints.inverse_name);
    if (!parentProp)
      break;
    current = parent;
  }
  return current;
}
function liveJoinCacheKey(declaringRoot, prop) {
  return `${declaringRoot.name}::${prop.name}`;
}
async function buildLiveJoinIndex(impl, rest, resolvers, root, prop) {
  const index = new Map;
  for (const candidate of collectExtendingSchemas(root, resolvers)) {
    const roles = derivePropertyRoles(candidate);
    for (const raw of await impl.listInstances(rest, candidate.name, roles)) {
      const obj = raw;
      const candidateKey = keyOf(candidate, obj);
      for (const target of toKeyArray(obj[prop.name])) {
        const bucket = index.get(target);
        if (bucket)
          bucket.push(candidateKey);
        else
          index.set(target, [candidateKey]);
      }
    }
  }
  return index;
}
async function liveInverseKeys(impl, rest, resolvers, declaringSchema, prop, targetKey, cache) {
  const root = declaringRootSchema(declaringSchema, resolvers, prop);
  const cacheKey = liveJoinCacheKey(root, prop);
  let indexPromise = cache.get(cacheKey);
  if (!indexPromise) {
    indexPromise = buildLiveJoinIndex(impl, rest, resolvers, root, prop);
    cache.set(cacheKey, indexPromise);
  }
  const index = await indexPromise;
  return index.get(targetKey) ?? [];
}
async function resolveVirtualProperties(impl, rest, resolvers, schema, instance, cache) {
  const key = keyOf(schema, instance);
  await mergeFacetValues(impl, rest, resolvers.ctx, schema, key, instance);
  return resolveInverseRelations(impl, rest, resolvers, schema, instance, cache);
}
async function resolveInverseRelations(impl, rest, resolvers, schema, instance, cache) {
  const key = keyOf(schema, instance);
  for (const prop of schema.properties) {
    if (isDerivedRelation(prop)) {
      instance[prop.name] = await chainRoot(impl, rest, resolvers.ctx, schema, instance, prop);
      continue;
    }
    if (prop.constraints.__generated !== true)
      continue;
    const inv = findInverseProperty(resolvers, schema, prop.name);
    if (!inv)
      continue;
    const keys = await liveInverseKeys(impl, rest, resolvers, inv.sourceSchema, inv.sourceProp, key, cache);
    instance[prop.name] = prop.constraints.is_array === true ? keys : keys[0] ?? null;
  }
  return instance;
}
function withoutVirtualRelations(schema, instance) {
  const stripped = { ...instance };
  for (const prop of schema.properties) {
    if (prop.constraints.__generated === true || isDerivedRelation(prop) || facetOfProperty(prop) !== undefined) {
      delete stripped[prop.name];
    }
  }
  return stripped;
}
async function propagateInverseChange(impl, rest, resolvers, sourceSchema, sourceKey, prop, oldValue, newValue, acc, cache) {
  if (typeof prop.constraints.inverse_name !== "string")
    return;
  const inverseName = generatedInverseName(declaringRootSchema(sourceSchema, resolvers, prop).name, prop);
  const inverseIsArray = prop.constraints.inverse_is_array === true;
  const targetSchemaName = prop.type;
  const targetSchema = resolvers.schemas.get(targetSchemaName);
  const oldKeys = toKeyArray(oldValue);
  const newKeys = toKeyArray(newValue);
  const removed = oldKeys.filter((k) => !newKeys.includes(k));
  const added = newKeys.filter((k) => !oldKeys.includes(k));
  for (const targetKey of [...removed, ...added]) {
    const found = targetSchema ? await findInstanceByKey(impl, rest, resolvers, targetSchema, targetKey) : null;
    if (!found)
      continue;
    const others = (await liveInverseKeys(impl, rest, resolvers, sourceSchema, prop, targetKey, cache)).filter((k) => k !== sourceKey);
    const beforeKeys = oldKeys.includes(targetKey) ? [...others, sourceKey] : others;
    const afterKeys = newKeys.includes(targetKey) ? [...others, sourceKey] : others;
    const resolved = await resolveVirtualProperties(impl, rest, resolvers, found.schema, clone2(found.instance), cache);
    acc.updatedBefore.push({ ...resolved, [inverseName]: inverseIsArray ? beforeKeys : beforeKeys[0] ?? null });
    acc.updatedAfter.push({ ...resolved, [inverseName]: inverseIsArray ? afterKeys : afterKeys[0] ?? null });
  }
}
async function detachFromOwner(impl, rest, resolvers, schema, key, resolved) {
  for (const ownerProp of ownerProperties(schema)) {
    if (ownerProp.constraints.__generated !== true)
      continue;
    const inv = findInverseProperty(resolvers, schema, ownerProp.name);
    if (!inv)
      continue;
    const ownerKey = resolved[ownerProp.name];
    if (typeof ownerKey !== "string")
      continue;
    const found = await findInstanceByKey(impl, rest, resolvers, inv.sourceSchema, ownerKey);
    if (!found)
      continue;
    const ownerObj = found.instance;
    const currentKeys = toKeyArray(ownerObj[inv.sourceProp.name]);
    if (!currentKeys.includes(key))
      continue;
    const newKeys = currentKeys.filter((k) => k !== key);
    const newValue = inv.sourceProp.constraints.is_array === true ? newKeys : newKeys[0] ?? null;
    await impl.putInstance(rest, found.schema.name, ownerKey, { ...ownerObj, [inv.sourceProp.name]: newValue }, found.roles);
  }
}
function removalId(schema, key) {
  return `${schema.name}\x00${key}`;
}
function onDeleteOf(prop) {
  const declared = prop.constraints.on_delete;
  if (declared === "restrict" || declared === "cascade" || declared === "set_null" || declared === "confirm")
    return declared;
  return prop.constraints.mandatory === true ? "restrict" : "set_null";
}
function removesWith(mode, cascade) {
  return mode === "cascade" || mode === "confirm" && cascade;
}
async function findReferrers(impl, rest, resolvers, schema, key) {
  const found = [];
  for (const [, refSchema] of resolvers.schemas) {
    if (!keyPropertyName(refSchema) || isFacet(refSchema))
      continue;
    const refProps = refSchema.properties.filter((p) => p.constraints.__generated !== true && p.constraints.owner !== true && p.constraints.owns !== true && resolvers.schemas.has(p.type) && isSchemaOrDescendant(schema, p.type, resolvers));
    if (refProps.length === 0)
      continue;
    const readsFacet = refProps.some((p) => facetOfProperty(p) !== undefined);
    const candidates = await impl.listInstances(rest, refSchema.name, derivePropertyRoles(refSchema));
    for (const candidate of candidates) {
      const candKey = keyOf(refSchema, candidate);
      let values = candidate;
      if (readsFacet)
        values = await mergeFacetValues(impl, rest, resolvers.ctx, refSchema, candKey, { ...values });
      for (const prop of refProps) {
        if (values[prop.name] === key)
          found.push({ schema: refSchema, key: candKey, prop, mode: onDeleteOf(prop) });
      }
    }
  }
  return found;
}
async function planRemoval(impl, rest, resolvers, roots, cascade) {
  const plan = new Map;
  const pending = [...roots];
  while (pending.length > 0) {
    const { schema, key } = pending.pop();
    if (plan.has(removalId(schema, key)))
      continue;
    const instance = await impl.getInstance(rest, schema.name, key, derivePropertyRoles(schema));
    if (!instance)
      continue;
    const obj = instance;
    const referrers = await findReferrers(impl, rest, resolvers, schema, key);
    plan.set(removalId(schema, key), { schema, key, referrers });
    for (const prop of schema.properties) {
      if (prop.constraints.owns !== true || typeof prop.constraints.inverse_name !== "string")
        continue;
      const targetSchema = resolvers.schemas.get(prop.type);
      for (const ownedKey of toKeyArray(obj[prop.name])) {
        const found = targetSchema ? await findInstanceByKey(impl, rest, resolvers, targetSchema, ownedKey) : null;
        const ownedSchema = found ? found.schema : targetSchema;
        if (ownedSchema)
          pending.push({ schema: ownedSchema, key: ownedKey });
      }
    }
    for (const [, targetSchema] of resolvers.schemas) {
      for (const ownerProp of ownerProperties(targetSchema)) {
        if (!isSchemaOrDescendant(schema, ownerProp.type, resolvers) || ownerProp.constraints.__generated === true)
          continue;
        const candidates = await impl.listInstances(rest, targetSchema.name, derivePropertyRoles(targetSchema));
        for (const candidate of candidates) {
          if (candidate[ownerProp.name] !== key)
            continue;
          const ownedKey = keyOf(targetSchema, candidate);
          if (ownerProp.constraints.on_delete === "confirm" && !cascade) {
            referrers.push({ schema: targetSchema, key: ownedKey, prop: ownerProp, mode: "confirm" });
          } else {
            pending.push({ schema: targetSchema, key: ownedKey });
          }
        }
      }
    }
    for (const referrer of referrers) {
      if (removesWith(referrer.mode, cascade))
        pending.push({ schema: referrer.schema, key: referrer.key });
    }
  }
  return plan;
}
async function assertDeletable(impl, rest, resolvers, roots, cascade = false) {
  const plan = await planRemoval(impl, rest, resolvers, roots, cascade);
  for (const { schema, key, referrers } of plan.values()) {
    for (const referrer of referrers) {
      const blocks = referrer.mode === "restrict" || referrer.mode === "confirm" && !cascade;
      if (!blocks || plan.has(removalId(referrer.schema, referrer.key)))
        continue;
      throw modelError("constraint_violation", referrer.mode === "confirm" ? `cannot delete "${key}" of "${schema.name}" without consent: "${referrer.key}" of "${referrer.schema.name}" goes with it through "${referrer.prop.name}" (on_delete: confirm) — delete with cascade: true` : `cannot delete "${key}" of "${schema.name}": "${referrer.key}" of "${referrer.schema.name}" references it through "${referrer.prop.name}", which restricts its deletion`);
    }
  }
}
async function deleteImpact(impl, rest, resolvers, schemaName, filters) {
  const { after } = await runCommand(impl, rest, { kind: "query", schema: schemaName, filters }, resolvers);
  const declared = resolvers.schemas.get(schemaName);
  const roots = [];
  for (const instance of after) {
    const key = keyOf(declared, instance);
    const found = await findInstanceByKey(impl, rest, resolvers, declared, key);
    roots.push({ schema: found ? found.schema : declared, key });
  }
  const plan = await planRemoval(impl, rest, resolvers, roots, true);
  const removed = [];
  const blocked = [];
  for (const { schema, key, referrers } of plan.values()) {
    removed.push({ schema: schema.name, key });
    for (const facetName of facetNamesOf(schema)) {
      const facet = resolvers.ctx.resolveSchema(facetName);
      if (facet && await impl.getInstance(rest, facetName, key, derivePropertyRoles(facet)) !== null)
        removed.push({ schema: facetName, key });
    }
    for (const referrer of referrers) {
      if (referrer.mode !== "restrict" || plan.has(removalId(referrer.schema, referrer.key)))
        continue;
      blocked.push({ schema: referrer.schema.name, key: referrer.key, property: referrer.prop.name, target: { schema: schema.name, key } });
    }
  }
  return { removed, blocked };
}
async function clearReference(impl, rest, resolvers, referrer, acc, cache) {
  const roles = derivePropertyRoles(referrer.schema);
  const stored = await impl.getInstance(rest, referrer.schema.name, referrer.key, roles);
  if (!stored)
    return;
  const current = await mergeFacetValues(impl, rest, resolvers.ctx, referrer.schema, referrer.key, { ...stored });
  if (current[referrer.prop.name] === null || current[referrer.prop.name] === undefined)
    return;
  const updated = { ...current, [referrer.prop.name]: null };
  const isFacetValue = facetOfProperty(referrer.prop) !== undefined;
  if (isFacetValue)
    delete updated[referrer.prop.name];
  acc.updatedBefore.push(clone2(await resolveVirtualProperties(impl, rest, resolvers, referrer.schema, clone2(current), cache)));
  await impl.putInstance(rest, referrer.schema.name, referrer.key, withoutVirtualRelations(referrer.schema, updated), roles);
  if (isFacetValue)
    await writeFacetValues(impl, rest, resolvers.ctx, referrer.schema, referrer.key, { [referrer.prop.name]: null });
  acc.updatedAfter.push(clone2(await resolveVirtualProperties(impl, rest, resolvers, referrer.schema, clone2(updated), cache)));
}
async function performDelete(impl, rest, resolvers, schema, key, acc, isCascade, cache) {
  const roles = derivePropertyRoles(schema);
  const instance = await impl.getInstance(rest, schema.name, key, roles);
  if (!instance)
    return;
  const obj = instance;
  const resolved = await resolveVirtualProperties(impl, rest, resolvers, schema, clone2(obj), cache);
  const deleting = acc.deleting ??= new Set;
  if (deleting.has(removalId(schema, key)))
    return;
  deleting.add(removalId(schema, key));
  if (isCascade) {
    acc.cascadeDeleted.push(clone2(resolved));
  } else {
    await detachFromOwner(impl, rest, resolvers, schema, key, resolved);
  }
  for (const prop of schema.properties) {
    if (typeof prop.constraints.inverse_name !== "string")
      continue;
    const isArray = prop.constraints.is_array === true;
    const oldValue = obj[prop.name];
    if (prop.constraints.owns === true) {
      const targetSchema = resolvers.schemas.get(prop.type);
      for (const ownedKey of toKeyArray(oldValue)) {
        const found = targetSchema ? await findInstanceByKey(impl, rest, resolvers, targetSchema, ownedKey) : null;
        const ownedSchema = found ? found.schema : targetSchema;
        if (ownedSchema)
          await performDelete(impl, rest, resolvers, ownedSchema, ownedKey, acc, true, cache);
      }
      continue;
    }
    await propagateInverseChange(impl, rest, resolvers, schema, key, prop, oldValue, isArray ? [] : null, acc, cache);
  }
  for (const [, targetSchema] of resolvers.schemas) {
    for (const ownerProp of ownerProperties(targetSchema)) {
      if (!isSchemaOrDescendant(schema, ownerProp.type, resolvers) || ownerProp.constraints.__generated === true || ownerProp.constraints.extension === true)
        continue;
      const candidates = await impl.listInstances(rest, targetSchema.name, derivePropertyRoles(targetSchema));
      for (const candidate of candidates) {
        const c = candidate;
        if (c[ownerProp.name] === key) {
          const candKey = keyOf(targetSchema, candidate);
          await performDelete(impl, rest, resolvers, targetSchema, candKey, acc, true, cache);
        }
      }
    }
  }
  for (const referrer of await findReferrers(impl, rest, resolvers, schema, key)) {
    if (referrer.schema.name === schema.name && referrer.key === key)
      continue;
    if (removesWith(referrer.mode, acc.cascade === true)) {
      await performDelete(impl, rest, resolvers, referrer.schema, referrer.key, acc, true, cache);
    } else if (referrer.mode === "set_null") {
      await clearReference(impl, rest, resolvers, referrer, acc, cache);
    }
  }
  await deleteFacetInstances(impl, rest, resolvers.ctx, schema, key);
  await impl.deleteInstance(rest, schema.name, key);
}
function isUnsetRelation(value) {
  if (value === null || value === undefined)
    return true;
  return Array.isArray(value) && value.length === 0;
}
function isSchemaOrDescendant(schema, ancestorName, resolvers) {
  let current = schema;
  while (current) {
    if (current.name === ancestorName)
      return true;
    current = current.extends ? resolvers.schemas.get(current.extends) : undefined;
  }
  return false;
}
function findInverseProperty(resolvers, schema, name) {
  for (const candidate of resolvers.schemas.values()) {
    for (const prop of candidate.properties) {
      if (typeof prop.constraints.inverse_name === "string" && generatedInverseName(candidate.name, prop) === name && isSchemaOrDescendant(schema, prop.type, resolvers)) {
        return { sourceSchema: candidate, sourceProp: prop };
      }
    }
  }
  return;
}
async function applyVirtualPropertyChange(impl, rest, resolvers, targetKey, inv, oldValue, newValue, acc) {
  const oldKeys = toKeyArray(oldValue);
  const newKeys = toKeyArray(newValue);
  const removed = oldKeys.filter((k) => !newKeys.includes(k));
  const added = newKeys.filter((k) => !oldKeys.includes(k));
  for (const sourceKey of removed) {
    await runUpdateOne(impl, rest, resolvers, inv.sourceSchema, sourceKey, inv.sourceProp, targetKey, false, acc);
  }
  for (const sourceKey of added) {
    await runUpdateOne(impl, rest, resolvers, inv.sourceSchema, sourceKey, inv.sourceProp, targetKey, true, acc);
  }
}
async function runUpdateOne(impl, rest, resolvers, sourceSchema, sourceKey, sourceProp, targetKey, add, acc) {
  const sourceKeyProp = keyPropertyName(sourceSchema);
  if (!sourceKeyProp)
    return;
  const isArray = sourceProp.constraints.is_array === true;
  let newValue;
  if (isArray) {
    const found = await findInstanceByKey(impl, rest, resolvers, sourceSchema, sourceKey);
    const currentKeys = toKeyArray(found?.instance[sourceProp.name]);
    newValue = add ? [...currentKeys.filter((k) => k !== targetKey), targetKey] : currentKeys.filter((k) => k !== targetKey);
  } else {
    newValue = add ? targetKey : null;
  }
  const result = await runCommand(impl, rest, { kind: "update", schema: sourceSchema.name, filters: { [sourceKeyProp]: sourceKey }, input: [{ [sourceProp.name]: newValue }] }, resolvers);
  acc.cascadeDeleted.push(...result["cascade-deleted"]);
  acc.updatedBefore.push(...result["updated-before"]);
  acc.updatedAfter.push(...result["updated-after"]);
}
function collectExtendingSchemas(schema, resolvers) {
  const result = [schema];
  for (const candidate of resolvers.schemas.values()) {
    if (candidate.name === schema.name)
      continue;
    let current = candidate.extends;
    while (current) {
      if (current === schema.name) {
        result.push(candidate);
        break;
      }
      const parent = resolvers.schemas.get(current);
      current = parent ? parent.extends : null;
    }
  }
  return result;
}
async function validateRelationTargets(impl, rest, resolvers, schema, instance) {
  for (const prop of schema.properties) {
    const resolved = resolveType(prop.type, resolvers.ctx);
    if (resolved.kind !== "relation")
      continue;
    const isArray = prop.constraints.is_array === true;
    const value = instance[prop.name];
    const keys = isArray ? Array.isArray(value) ? value.filter((v) => typeof v === "string") : [] : typeof value === "string" ? [value] : [];
    if (keys.length === 0)
      continue;
    const candidates = collectExtendingSchemas(resolved.schema, resolvers);
    for (const key of keys) {
      let found = false;
      for (const candidate of candidates) {
        if (await impl.getInstance(rest, candidate.name, key, derivePropertyRoles(candidate))) {
          found = true;
          break;
        }
      }
      if (!found) {
        throw modelError("unknown_relation_target", `"${prop.name}" on "${schema.name}" references "${key}", which is not the key of an instance of "${resolved.schema.name}" or a schema extending it`);
      }
    }
  }
}
async function runCommand(impl, rest, command, resolvers) {
  const schema = resolvers.schemas.get(command.schema);
  if (!schema)
    throw modelError("unknown_schema", `unknown schema "${command.schema}"`);
  if (isFacet(schema)) {
    throw modelError("facet_not_addressable", `"${command.schema}" is a facet — its values are reached through "${String(schema.constraints.facet_of)}"`);
  }
  if (command.kind !== "query" && command.input !== undefined && !Array.isArray(command.input)) {
    if (typeof command.input === "object" && command.input !== null) {
      command = { ...command, input: [command.input] };
    } else {
      throw modelError("constraint_violation", `${command.kind} input must be an array of objects, one per instance — wrap a single instance in [ ]`);
    }
  }
  const descendants = collectExtendingSchemas(schema, resolvers);
  if (command.kind !== "query" && Array.isArray(command.input) && descendants.some((s) => qualifiedNamespacesOf(s).length > 0)) {
    command = { ...command, input: command.input.map((item) => flattenInput(item, descendants)) };
  }
  const result = await executeCommand(impl, rest, command, resolvers, schema);
  return nestResult(shapeResult(result, schema, command.result, command.kind));
}
function flattenInput(item, schemas) {
  if (item === null || typeof item !== "object" || Array.isArray(item))
    return item;
  let firstError;
  for (const candidate of schemas) {
    try {
      return flattenQualified(candidate, item);
    } catch (err) {
      firstError ??= err;
    }
  }
  throw firstError;
}
function nestResult(result) {
  return {
    before: result.before.map(nestQualified),
    after: result.after.map(nestQualified),
    "cascade-deleted": result["cascade-deleted"].map(nestQualified),
    "updated-before": result["updated-before"].map(nestQualified),
    "updated-after": result["updated-after"].map(nestQualified)
  };
}
async function executeCommand(impl, rest, command, resolvers, schema) {
  if (command.schema === "dataset") {
    return executeDatasetCommand(impl, rest, command, resolvers, schema);
  }
  if (command.kind !== "query") {
    const marker = await getUpgradeMarker(impl, rest);
    if (isModelSchema(command.schema)) {
      if (!marker) {
        throw modelError("not_upgrade_locator", `"${command.schema}" can only be changed against an upgrade locator, see createUpgradeLocator`);
      }
      return runSchemaCommand(impl, rest, command, resolvers);
    }
    if (marker) {
      throw modelError("upgrade_locator", `an upgrade locator holds a copy of the model only — "${command.schema}" is a data schema`);
    }
  }
  if (command.schema === "import" && command.kind !== "query") {
    if (command.kind === "create") {
      throw modelError("import_cannot_be_created", `an import is created by createImport, never by a command`);
    }
    throw modelError("constraint_violation", `an import is constant: ${command.kind} it with refreshImport or removeImport`);
  }
  const namespace = command.namespace ?? "";
  if (typeof namespace !== "string")
    throw modelError("constraint_violation", `the namespace of a command is a string`);
  if (namespace !== "") {
    if (command.kind !== "query") {
      throw modelError("constraint_violation", `imported instances are read-only: a ${command.kind} reaches the dataset's own instances only, with no namespace`);
    }
    if (namespace !== "*" && !(resolvers.importNamespaces ?? []).includes(namespace)) {
      throw modelError("constraint_violation", `"${namespace}" is the namespace of no import of the dataset`);
    }
  }
  const inNamespace = (key) => {
    if (namespace === "*")
      return true;
    const of = importNamespaceOf(key, resolvers.importNamespaces ?? []);
    return namespace === "" ? of === undefined : of === namespace;
  };
  const datasetValue = await impl.getDataset(rest);
  const roles = derivePropertyRoles(schema);
  const cache = new Map;
  let matched = [];
  if (command.kind !== "create") {
    const filterCtx = { ...resolvers.ctx, impl, rest };
    const candidateSchemas = collectExtendingSchemas(schema, resolvers);
    checkFilterOnCandidates(command.filters, candidateSchemas, resolvers.ctx);
    for (const candidateSchema of candidateSchemas) {
      const candidateRoles = derivePropertyRoles(candidateSchema);
      const byKey = new Map;
      for (const raw of await impl.listInstances(rest, candidateSchema.name, candidateRoles)) {
        byKey.set(keyOf(candidateSchema, raw), raw);
      }
      for (const [rawKey, raw] of byKey) {
        if (!inNamespace(rawKey))
          continue;
        const instance = await resolveVirtualProperties(impl, rest, resolvers, candidateSchema, clone2(raw), cache);
        if (await matchFilter(instance, command.filters, candidateSchema, filterCtx)) {
          matched.push({ key: keyOf(candidateSchema, instance), instance, schema: candidateSchema });
        }
      }
    }
  }
  switch (command.kind) {
    case "query": {
      return {
        before: matched.map((m) => clone2(m.instance)),
        after: matched.map((m) => clone2(m.instance)),
        "cascade-deleted": [],
        "updated-before": [],
        "updated-after": []
      };
    }
    case "create": {
      const acc = { updatedBefore: [], updatedAfter: [], cascadeDeleted: [] };
      const after = [];
      for (const item of command.input ?? []) {
        if (item === null || typeof item !== "object" || Array.isArray(item)) {
          throw modelError("constraint_violation", "create input entries must be objects");
        }
        const itemObj = item;
        const withResolved = schema.properties.map((prop) => ({ prop, resolved: resolveType(prop.type, resolvers.ctx) }));
        const computed = {};
        const unsetFacet = (prop) => facetOfProperty(prop) !== undefined && (itemObj[prop.name] === undefined || itemObj[prop.name] === null);
        const effective = async (prop, hasProvided) => !hasProvided && mayCrossRelations(prop) ? { ...prop, default_value: await crossRelations(impl, rest, resolvers, schema, prop, computed) } : prop;
        for (const { prop, resolved } of withResolved) {
          if (resolved.kind !== "relation" || unsetFacet(prop))
            continue;
          const hasProvided = Object.prototype.hasOwnProperty.call(itemObj, prop.name);
          computed[prop.name] = computePropertyValue(await effective(prop, hasProvided), hasProvided, hasProvided ? itemObj[prop.name] : undefined, resolved, computed, schema, datasetValue);
        }
        for (const { prop, resolved } of withResolved) {
          if (resolved.kind === "relation" || unsetFacet(prop))
            continue;
          const hasProvided = Object.prototype.hasOwnProperty.call(itemObj, prop.name);
          computed[prop.name] = computePropertyValue(await effective(prop, hasProvided), hasProvided, hasProvided ? itemObj[prop.name] : undefined, resolved, computed, schema, datasetValue);
        }
        const instance = {};
        for (const prop of schema.properties) {
          if (facetOfProperty(prop) !== undefined && computed[prop.name] === undefined)
            continue;
          instance[prop.name] = computed[prop.name];
        }
        let key;
        if (isSharedByName(schema)) {
          if (typeof instance.name !== "string" || !instance.name) {
            throw modelError("constraint_violation", `schema "${schema.name}" requires "name" to create an instance`);
          }
          if (Object.prototype.hasOwnProperty.call(itemObj, "id") && itemObj.id !== undefined && itemObj.id !== null) {
            throw modelError("constraint_violation", `schema "${schema.name}" is shared_by_name and takes no "id"`);
          }
          key = instance.name;
        } else {
          key = await resolveCreateId(impl, rest, schema.name, itemObj, roles);
          instance.id = key;
        }
        if (schema.constraints.singleton === true && (await impl.listInstances(rest, schema.name, roles)).length > 0) {
          throw modelError("constraint_violation", `schema "${schema.name}" is a singleton and already has an instance`);
        }
        await validateRelationTargets(impl, rest, resolvers, schema, instance);
        validateInstance(schema, instance, resolvers, { isUpdate: false });
        await impl.putInstance(rest, schema.name, key, withoutVirtualRelations(schema, instance), roles);
        const facetValues = {};
        for (const prop of schema.properties) {
          if (facetOfProperty(prop) !== undefined && instance[prop.name] !== undefined)
            facetValues[prop.name] = instance[prop.name];
        }
        await writeFacetValues(impl, rest, resolvers.ctx, schema, key, facetValues);
        for (const prop of schema.properties) {
          if (typeof prop.constraints.inverse_name === "string") {
            const isArray = prop.constraints.is_array === true;
            await propagateInverseChange(impl, rest, resolvers, schema, key, prop, isArray ? [] : null, instance[prop.name], acc, cache);
          }
        }
        const virtualWrites = schema.properties.filter((prop) => prop.constraints.__generated === true && !isUnsetRelation(instance[prop.name]));
        for (const prop of virtualWrites) {
          const inv = findInverseProperty(resolvers, schema, prop.name);
          if (!inv)
            continue;
          const emptyValue = prop.constraints.is_array === true ? [] : null;
          await applyVirtualPropertyChange(impl, rest, resolvers, key, inv, emptyValue, instance[prop.name], acc);
        }
        const created = await resolveVirtualProperties(impl, rest, resolvers, schema, clone2(instance), cache);
        after.push(clone2(created));
      }
      return {
        before: [],
        after,
        "cascade-deleted": [],
        "updated-before": acc.updatedBefore,
        "updated-after": acc.updatedAfter
      };
    }
    case "update": {
      const inputs = command.input ?? [];
      if (inputs.length === 0)
        throw modelError("empty_input", `update on "${schema.name}" requires input`);
      const acc = { updatedBefore: [], updatedAfter: [], cascadeDeleted: [] };
      const before = [];
      const after = [];
      for (let i = 0;i < matched.length; i++) {
        const patch = inputs[i % inputs.length];
        if (patch === null || typeof patch !== "object" || Array.isArray(patch)) {
          throw modelError("constraint_violation", "update input entries must be objects");
        }
        const { key, instance, schema: instSchema } = matched[i];
        const instRoles = derivePropertyRoles(instSchema);
        const instKeyProp = keyPropertyName(instSchema);
        before.push(clone2(instance));
        const updated = { ...instance };
        const relationChanges = [];
        const virtualChanges = [];
        const facetChanges = {};
        for (const [propName, rawValue] of Object.entries(patch)) {
          if (propName === instKeyProp) {
            throw modelError("constraint_violation", `"${propName}" is the key of "${instSchema.name}" and cannot be updated`);
          }
          const prop = findProperty(instSchema, propName);
          if (!prop || prop.constraints.__generated === true) {
            const inv = findInverseProperty(resolvers, instSchema, propName);
            if (inv) {
              virtualChanges.push({ inv, oldValue: instance[propName] ?? null, newValue: rawValue ?? null });
            }
            continue;
          }
          if (prop.constraints.constant === true) {
            throw modelError("constraint_violation", `"${propName}" is constant on "${instSchema.name}"`);
          }
          if (facetOfProperty(prop) !== undefined && (rawValue === null || rawValue === undefined)) {
            delete updated[propName];
            facetChanges[propName] = null;
            continue;
          }
          const resolved = resolveType(prop.type, resolvers.ctx);
          if (resolved.kind === "relation" && typeof prop.constraints.inverse_name === "string") {
            relationChanges.push({ prop, oldValue: instance[propName] ?? null });
          }
          const providedValue = isPlainObject(rawValue) ? resolvePatchMapping(prop, resolved, instSchema.name, instance[propName], rawValue) : rawValue;
          updated[propName] = computePropertyValue(prop, true, providedValue, resolved, updated, instSchema, datasetValue);
          if (prop.constraints.set_once === true) {
            const current = instance[propName];
            const next = updated[propName];
            if (JSON.stringify(current ?? null) !== JSON.stringify(next ?? null) && !isNoValue(current, resolved)) {
              throw modelError("constraint_violation", `"${propName}" is set_once on "${instSchema.name}" and already holds ${JSON.stringify(current)}`);
            }
          }
          if (facetOfProperty(prop) !== undefined)
            facetChanges[propName] = updated[propName];
        }
        await validateRelationTargets(impl, rest, resolvers, instSchema, updated);
        const losesOwner = validateInstance(instSchema, updated, resolvers, { isUpdate: true });
        if (losesOwner) {
          await assertDeletable(impl, rest, resolvers, [{ schema: instSchema, key }]);
          await performDelete(impl, rest, resolvers, instSchema, key, acc, true, cache);
          continue;
        }
        await impl.putInstance(rest, instSchema.name, key, withoutVirtualRelations(instSchema, updated), instRoles);
        await writeFacetValues(impl, rest, resolvers.ctx, instSchema, key, facetChanges);
        for (const { prop, oldValue } of relationChanges) {
          await propagateInverseChange(impl, rest, resolvers, instSchema, key, prop, oldValue, updated[prop.name], acc, cache);
        }
        for (const { inv, oldValue, newValue } of virtualChanges) {
          await applyVirtualPropertyChange(impl, rest, resolvers, key, inv, oldValue, newValue, acc);
        }
        const resolvedAfter = await resolveVirtualProperties(impl, rest, resolvers, instSchema, clone2(updated), cache);
        after.push(clone2(resolvedAfter));
      }
      return {
        before,
        after,
        "cascade-deleted": acc.cascadeDeleted,
        "updated-before": acc.updatedBefore,
        "updated-after": acc.updatedAfter
      };
    }
    case "delete": {
      const cascade = command.cascade === true;
      const acc = { updatedBefore: [], updatedAfter: [], cascadeDeleted: [], cascade };
      const before = matched.map((m) => clone2(m.instance));
      await assertDeletable(impl, rest, resolvers, matched.map((m) => ({ schema: m.schema, key: m.key })), cascade);
      for (const m of matched) {
        await performDelete(impl, rest, resolvers, m.schema, m.key, acc, false, cache);
      }
      return {
        before,
        after: [],
        "cascade-deleted": acc.cascadeDeleted,
        "updated-before": acc.updatedBefore,
        "updated-after": acc.updatedAfter
      };
    }
    default:
      throw modelError("constraint_violation", `unknown command kind "${command.kind}"`);
  }
}
async function buildDatasetTransientForm(impl, rest) {
  const info = await impl.getDataset(rest);
  const [schemas, scalarTypes] = await Promise.all([
    impl.listInstances(rest, "schema", SCHEMA_ROLES),
    impl.listInstances(rest, "scalar_type", NO_ROLES)
  ]);
  const names = (instances) => instances.map((i) => i.name);
  return {
    ...info,
    schemas: names(schemas),
    scalar_types: names(scalarTypes),
    modules: Array.isArray(info.modules) ? info.modules : [],
    imports: (await impl.listInstances(rest, "import", NO_ROLES)).map((i) => i.name)
  };
}
async function executeDatasetCommand(impl, rest, command, resolvers, schema) {
  const READ_ONLY_PROPERTIES = [
    "model_major_version",
    "model_minor_version",
    "data_major_version",
    "data_minor_version",
    "created_at",
    "updated_at",
    "model_only",
    "schemas",
    "scalar_types",
    "modules",
    "imports"
  ];
  switch (command.kind) {
    case "query": {
      const dataset = await buildDatasetTransientForm(impl, rest);
      if (command.filters) {
        const filterCtx = { ...resolvers.ctx, impl, rest };
        checkFilter(command.filters, schema, resolvers.ctx);
        const matches = await matchFilter(dataset, command.filters, schema, filterCtx);
        if (!matches) {
          return emptyResult();
        }
      }
      return {
        before: [clone2(dataset)],
        after: [clone2(dataset)],
        "cascade-deleted": [],
        "updated-before": [],
        "updated-after": []
      };
    }
    case "update": {
      const inputs = command.input ?? [];
      if (inputs.length === 0)
        throw modelError("empty_input", `update on "dataset" requires input`);
      const patch = inputs[0];
      if (patch === null || typeof patch !== "object" || Array.isArray(patch)) {
        throw modelError("constraint_violation", "update input entries must be objects");
      }
      const patchObj = patch;
      for (const prop of READ_ONLY_PROPERTIES) {
        if (Object.prototype.hasOwnProperty.call(patchObj, prop)) {
          throw modelError("constraint_violation", `"${prop}" is read-only on "dataset" and cannot be updated`);
        }
      }
      const before = await buildDatasetTransientForm(impl, rest);
      if (command.filters) {
        const filterCtx = { ...resolvers.ctx, impl, rest };
        checkFilter(command.filters, schema, resolvers.ctx);
        const matches = await matchFilter(before, command.filters, schema, filterCtx);
        if (!matches) {
          return emptyResult();
        }
      }
      const hasName = Object.prototype.hasOwnProperty.call(patchObj, "name");
      const hasLanguages = Object.prototype.hasOwnProperty.call(patchObj, "languages");
      if (hasName || hasLanguages) {
        const datasetPatch = {};
        if (hasName) {
          const newName = patchObj.name;
          if (typeof newName !== "string") {
            throw modelError("constraint_violation", `"name" must be a string`);
          }
          const resolved = resolveType("identifier", resolvers.ctx);
          if (resolved.kind === "scalar") {
            validateScalarValue("name", resolved.base, newName, { ...resolved.constraints });
          }
          datasetPatch.name = newName;
        }
        if (hasLanguages)
          datasetPatch.languages = validateLanguages(patchObj.languages);
        await impl.updateDataset(rest, datasetPatch);
        const after = await buildDatasetTransientForm(impl, rest);
        return {
          before: [clone2(before)],
          after: [clone2(after)],
          "cascade-deleted": [],
          "updated-before": [],
          "updated-after": []
        };
      }
      return {
        before: [clone2(before)],
        after: [clone2(before)],
        "cascade-deleted": [],
        "updated-before": [],
        "updated-after": []
      };
    }
    case "create":
      throw modelError("constraint_violation", `"dataset" is a singleton and cannot be created via command — use initDataset or restoreDataset`);
    case "delete":
      throw modelError("constraint_violation", `"dataset" is a singleton and cannot be deleted via command — use deleteDataset`);
    default:
      throw modelError("constraint_violation", `unknown command kind "${command.kind}"`);
  }
}

// ../../../node_modules/@scfloworg/core/dist/search.js
var MAX_PATTERN = 200;
var CONTEXT = 60;
var NOT_TEXT = new Set(["date", "date_time", "time", "uuid", "language_code"]);
function fold(text) {
  let folded = "";
  const origin = [];
  let index = 0;
  for (const char of text) {
    for (const unit of char.normalize("NFD").replace(/\p{M}/gu, "")) {
      folded += unit;
      for (let i = 0;i < unit.length; i++)
        origin.push(index);
    }
    index += char.length;
  }
  origin.push(text.length);
  return { folded, origin };
}
function matcher(query) {
  const { pattern, literal } = query;
  if (typeof pattern !== "string" || pattern === "" || pattern.length > MAX_PATTERN) {
    throw modelError("invalid_pattern", `a pattern holds 1 to ${MAX_PATTERN} characters`);
  }
  const folded = fold(pattern).folded;
  try {
    return new RegExp(literal ? folded.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") : folded, "i");
  } catch {
    throw modelError("invalid_pattern", `"${pattern}" is not a regular expression`);
  }
}
function excerptOf(text, expression) {
  const { folded, origin } = fold(text);
  const match = expression.exec(folded);
  if (!match)
    return;
  const start = Math.max(0, origin[match.index] - CONTEXT);
  const end = Math.min(text.length, origin[match.index + match[0].length] + CONTEXT);
  return `${start > 0 ? "…" : ""}${text.slice(start, end)}${end < text.length ? "…" : ""}`;
}
function isNotText(typeName, resolvers) {
  const seen = new Set;
  let current = typeName;
  while (current && !seen.has(current)) {
    if (NOT_TEXT.has(current))
      return true;
    seen.add(current);
    current = resolvers.scalarTypes.get(current)?.extends;
  }
  return false;
}
function textsOf(value, schema, resolvers, prefix = "") {
  const texts = [];
  for (const prop of schema.properties) {
    const stored = value[prop.name];
    if (stored === null || stored === undefined || prop.name === "id" || prop.constraints.enum !== undefined)
      continue;
    const type = resolveType(prop.type, resolvers.ctx);
    const property = prefix + prop.name;
    const items = Array.isArray(stored) ? stored : [stored];
    if (type.kind === "relation") {
      if (!isEmbedded(type.schema))
        continue;
      for (const item of items)
        if (item !== null && typeof item === "object")
          texts.push(...textsOf(item, type.schema, resolvers, `${property}.`));
    } else if (type.kind === "map") {
      if (type.value.kind !== "scalar" || type.value.base !== "string")
        continue;
      for (const item of items) {
        for (const [language, text] of Object.entries(item))
          if (typeof text === "string")
            texts.push({ property, language, text });
      }
    } else if (type.base === "string" && type.constraints.enum === undefined && !isNotText(prop.type, resolvers)) {
      for (const text of items)
        if (typeof text === "string")
          texts.push({ property, text });
    }
  }
  return texts;
}
async function searchText(impl, rest, resolvers, query) {
  const expression = matcher(query);
  let kept;
  if (query.schemas) {
    kept = new Set;
    for (const name of query.schemas) {
      const schema = resolvers.schemas.get(name);
      if (!schema)
        throw modelError("unknown_schema", `no schema "${name}"`);
      for (const s of collectExtendingSchemas(schema, resolvers))
        kept.add(s.name);
    }
  }
  const all = new Map;
  for (const schema of resolvers.schemas.values()) {
    if (Object.hasOwn(META_SCHEMAS, schema.name) || schema.name === "import" || isEmbedded(schema) || isFacet(schema) || schema.constraints.abstract === true)
      continue;
    const keyName = keyPropertyName(schema);
    const owners = schema.properties.filter((p) => p.constraints.owner === true);
    for (const raw of await impl.listInstances(rest, schema.name, derivePropertyRoles(schema))) {
      const id = raw[keyName];
      if (typeof id !== "string")
        continue;
      const owner = owners.map((p) => raw[p.name]).find((key) => typeof key === "string");
      all.set(id, { schema, id, instance: raw, owner });
    }
  }
  const within = query.within ? new Set(query.within) : undefined;
  const isWithin = (found) => {
    const seen = new Set;
    for (let current = found;current && !seen.has(current.id); current = current.owner === undefined ? undefined : all.get(current.owner)) {
      if (within.has(current.id))
        return true;
      seen.add(current.id);
    }
    return false;
  };
  const hits = [];
  for (const found of all.values()) {
    if (kept && !kept.has(found.schema.name) || within && !isWithin(found))
      continue;
    const owner = found.owner === undefined ? undefined : all.get(found.owner);
    const done = new Set;
    const instance = await mergeFacetValues(impl, rest, resolvers.ctx, found.schema, found.id, { ...found.instance });
    for (const { property, language, text } of textsOf(instance, found.schema, resolvers)) {
      const slot = `${property} ${language ?? ""}`;
      const excerpt = done.has(slot) ? undefined : excerptOf(text, expression);
      if (excerpt === undefined)
        continue;
      done.add(slot);
      hits.push({
        schema: found.schema.name,
        id: found.id,
        property,
        ...language !== undefined ? { language } : {},
        excerpt,
        ...owner ? { owner: { schema: owner.schema.name, id: owner.id } } : {}
      });
    }
  }
  const offset = query.offset ?? 0;
  const page = hits.slice(offset, offset + (query.limit ?? 50));
  return { hits: page, total: hits.length, remaining: Math.max(0, hits.length - offset - page.length) };
}

// ../../../node_modules/@scfloworg/core/dist/ruleLabels.js
var DEPTH = 3;
async function nameOf(source, schema, instance) {
  if (hasNameScope(schema)) {
    const all = await source.named();
    const found = all.get(keyOf(schema, instance));
    if (found)
      return qualifiedName(found, all) || undefined;
  }
  return labelOfName(instance.name) || undefined;
}
async function linksOf(source, schema, instance, depth) {
  const links = [];
  for (const { name } of schema.properties) {
    const prop = findProperty(schema, name);
    const value = instance[name];
    if (!prop || prop.constraints.__generated === true || prop.constraints.is_array === true || typeof value !== "string")
      continue;
    const resolved = resolveType(prop.type, source.resolvers.ctx);
    if (resolved.kind !== "relation")
      continue;
    links.push(`${name} ${await targetLabel(source, resolved.schema, value, depth - 1)}`);
  }
  return links.join(", ");
}
async function targetLabel(source, target, key, depth) {
  const found = (await source.listFamily(target)).find((c) => keyOf(c.schema, c.instance) === key);
  if (!found)
    return `"${key}"`;
  const name = await nameOf(source, found.schema, found.instance);
  if (name !== undefined)
    return `"${name}"`;
  const links = depth > 0 ? await linksOf(source, found.schema, found.instance, depth) : "";
  return links === "" ? `"${key}"` : `(${links})`;
}
async function subjectOf(source, schema, instance) {
  const name = await nameOf(source, schema, instance);
  if (name !== undefined)
    return `"${name}" of "${schema.name}"`;
  const links = await linksOf(source, schema, instance, DEPTH);
  return links === "" ? `"${keyOf(schema, instance)}" of "${schema.name}"` : `the "${schema.name}" with ${links}`;
}

// ../../../node_modules/@scfloworg/core/dist/rules.js
function ruledSchemas(resolvers) {
  return [...resolvers.schemas.values()].filter((s) => keyPropertyName(s) !== null && !isFacet(s) && !isModelSchema(s.name) && s.name !== "dataset" && s.name !== "import" && hasRules(s));
}
function modelHasRules(resolvers) {
  return ruledSchemas(resolvers).length > 0 || namedSchemas(resolvers).length > 0;
}
function dependencies(schema, check, resolvers) {
  const found = new Set;
  const follow = (path) => {
    let current = schema;
    for (const segment of path) {
      const prop = current ? ruleSegment(current, [segment], 0, { ...resolvers.ctx, ruleDescendants: (name) => descendantsOf(name, resolvers.schemas) }).prop : undefined;
      if (!prop)
        return;
      let next;
      try {
        const resolved = resolveType(prop.type, resolvers.ctx);
        next = resolved.kind === "relation" ? resolved.schema : undefined;
      } catch {
        next = undefined;
      }
      if (!next)
        return;
      found.add(next.name);
      current = next;
    }
  };
  const walkFilter = (filter) => {
    if (filter === null || typeof filter !== "object" || Array.isArray(filter))
      return;
    for (const [key, value] of Object.entries(filter)) {
      if (key === "and" || key === "or") {
        for (const sub of value ?? [])
          walkFilter(sub);
        continue;
      }
      if (key === "not") {
        walkFilter(value);
        continue;
      }
      follow(key.split("."));
      const operands = value !== null && typeof value === "object" && !Array.isArray(value) ? Object.values(value) : [value];
      for (const operand of operands) {
        const path = typeof operand === "string" ? safeOperandPath(operand) : undefined;
        if (path)
          follow(path);
      }
    }
  };
  walkFilter(check.when);
  walkFilter(check.require);
  if (check.exists) {
    found.add(check.exists.schema);
    const values = [...Object.values(check.exists.with), ...Array.isArray(check.each) ? check.each : check.each !== undefined ? [check.each] : []];
    for (const value of values) {
      const path = thisPath(value);
      if (path)
        follow(path);
    }
  }
  return [...found];
}
function safeOperandPath(operand) {
  try {
    return operandPath(operand);
  } catch {
    return;
  }
}
function sameValue(a, b) {
  return JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
}
async function evaluateRules(impl, rest, resolvers, scope) {
  const schemas = ruledSchemas(resolvers);
  const named = namedSchemas(resolvers);
  if (schemas.length === 0 && named.length === 0)
    return [];
  const namespaces = resolvers.importNamespaces ?? [];
  const ctx = { ...resolvers.ctx, ruleDescendants: (name) => descendantsOf(name, resolvers.schemas), impl, rest };
  const written = new Map;
  const changed = new Set;
  if (scope !== "all") {
    for (const entry of scope) {
      const stored = resolvers.schemas.get(entry.schema);
      if (!stored)
        continue;
      const target = isFacet(stored) ? resolvers.schemas.get(String(stored.constraints.facet_of)) : stored;
      if (!target)
        continue;
      const family = isFacet(stored) ? collectExtendingSchemas(target, resolvers) : [stored];
      for (const s of family) {
        changed.add(s.name);
        if (entry.after !== undefined || isFacet(stored)) {
          if (!written.has(s.name))
            written.set(s.name, new Set);
          written.get(s.name).add(entry.key);
        }
      }
    }
  }
  const touches = (dependency) => [...changed].some((name) => {
    const s = resolvers.schemas.get(name);
    return s !== undefined && isSchemaOrDescendant(s, dependency, resolvers);
  });
  const violations = [];
  const listCache = new Map;
  const listFamily = async (root) => {
    const out = [];
    for (const s of collectExtendingSchemas(root, resolvers)) {
      let list = listCache.get(s.name);
      if (!list) {
        list = await impl.listInstances(rest, s.name, derivePropertyRoles(s));
        listCache.set(s.name, list);
      }
      for (const instance of list)
        out.push({ schema: s, instance });
    }
    return out;
  };
  const hopMemo = new Map;
  const leadsBack = async (follow, schema, start, startKey) => {
    const seen = new Set;
    const frontier = [start];
    while (frontier.length > 0) {
      const node = frontier.pop();
      for (const path of follow) {
        const next = await pathReach(impl, rest, resolvers, schema, node, path, hopMemo);
        if (next === null)
          continue;
        if (next === startKey)
          return true;
        if (seen.has(next))
          continue;
        seen.add(next);
        const found = await getInstanceOfFamily(impl, rest, resolvers.ctx, schema, next);
        if (found !== null && typeof found === "object" && !Array.isArray(found))
          frontier.push(found);
      }
    }
    return false;
  };
  let namedIndex;
  const loadNamed = () => namedIndex ??= loadNamedInstances(impl, rest, resolvers);
  const labels = { resolvers, named: loadNamed, listFamily };
  for (const schema of schemas) {
    const checks = checksOf(schema.constraints);
    const groups = uniqueGroupsOf(schema.constraints);
    const acyclic = schema.properties.filter((p) => p.constraints.acyclic === true);
    const hopGroups = acyclicGroupsOf(schema.constraints);
    const hopsChanged = hopGroups.some((g) => g.follow.some((path) => pathCrosses(schema, path, resolvers).some(touches)));
    const all = scope === "all";
    const everyInstance = all || hopsChanged || checks.some((check) => dependencies(schema, check, resolvers).some(touches));
    const writtenHere = written.get(schema.name) ?? new Set;
    if (!everyInstance && writtenHere.size === 0)
      continue;
    const roles = derivePropertyRoles(schema);
    const stored = await impl.listInstances(rest, schema.name, roles);
    for (const raw of stored) {
      const key = keyOf(schema, raw);
      if (importNamespaceOf(key, namespaces) !== undefined)
        continue;
      const isWritten = all || writtenHere.has(key);
      if (!isWritten && !everyInstance)
        continue;
      const instance = await resolveVirtualProperties(impl, rest, resolvers, schema, clone2(raw), new Map);
      let subject;
      const breach = async (rule, message) => {
        subject ??= await subjectOf(labels, schema, instance);
        violations.push({ rule, schema: schema.name, key, message: `${subject} breaks the rule "${rule}": ${message}` });
      };
      for (const check of checks) {
        if (!isWritten && !dependencies(schema, check, resolvers).some(touches))
          continue;
        if (check.when && !await matchFilter(instance, check.when, schema, ctx))
          continue;
        if (check.require) {
          if (!await matchFilter(instance, check.require, schema, ctx))
            await breach(check.name, check.message ?? "its require does not hold");
          continue;
        }
        if (check.exists && !await existsHolds(check, instance, schema, ctx, resolvers, listFamily)) {
          await breach(check.name, check.message ?? `no instance of "${check.exists.schema}" has the values it requires`);
        }
      }
      for (const group of hopGroups) {
        if (!isWritten && !hopsChanged)
          continue;
        if (await leadsBack(group.follow, schema, raw, key))
          await breach(group.name, group.message ?? `following ${group.follow.map((p) => `"${p}"`).join(" or ")} leads back to it`);
      }
      if (!isWritten)
        continue;
      for (const group of groups) {
        const values = group.properties.map((p) => instance[p]);
        const relation = (p) => {
          const prop = findProperty(schema, p);
          return prop !== undefined && resolveType(prop.type, resolvers.ctx).kind === "relation";
        };
        if (group.properties.some((p, i) => relation(p) && !(group.empty_counts ?? []).includes(p) && (values[i] === null || values[i] === undefined)))
          continue;
        const root = uniqueRoot(schema, group.name, resolvers);
        for (const other of await listFamily(root)) {
          if (other.schema.name === schema.name && keyOf(other.schema, other.instance) === key)
            continue;
          if (group.properties.every((p, i) => sameValue(other.instance[p], values[i]))) {
            await breach(group.name, group.message ?? `another instance of "${other.schema.name}" has the same ${group.properties.join(", ")}`);
            break;
          }
        }
      }
      for (const prop of acyclic) {
        const target = resolvers.schemas.get(prop.type);
        if (!target)
          continue;
        const family = await listFamily(target);
        const byKey = new Map(family.map((f) => [keyOf(f.schema, f.instance), f.instance]));
        const seen = new Set;
        let next = instance[prop.name];
        while (typeof next === "string") {
          if (next === key) {
            await breach(prop.name, `following "${prop.name}" leads back to it`);
            break;
          }
          if (seen.has(next))
            break;
          seen.add(next);
          next = byKey.get(next)?.[prop.name] ?? null;
        }
      }
    }
  }
  if (named.length > 0) {
    const writtenNamed = new Set;
    for (const schema of named)
      for (const key of written.get(schema.name) ?? [])
        writtenNamed.add(key);
    const pathChanged = named.some((s) => nameScopeOf(s).some((entry) => pathCrosses(s, entry, resolvers).some(touches)));
    if (scope === "all" || pathChanged || writtenNamed.size > 0) {
      const at = scope === "all" || pathChanged ? "all" : writtenNamed;
      const index = await loadNamed();
      for (const b of [...scopeLoops(index, at), ...nameBreaches(index, at)])
        violations.push({ rule: "name_scope", schema: b.schema, key: b.key, message: b.message });
    }
  }
  return violations;
}
function uniqueRoot(schema, name, resolvers) {
  let current = schema;
  while (current.extends) {
    const parent = resolvers.schemas.get(current.extends);
    if (!parent || !uniqueGroupsOf(parent.constraints).some((g) => g.name === name))
      break;
    current = parent;
  }
  return current;
}
async function existsHolds(check, instance, schema, ctx, resolvers, listFamily) {
  const exists = check.exists;
  const target = resolvers.schemas.get(exists.schema);
  if (!target)
    return false;
  const read = async (value) => {
    const path = thisPath(value);
    return path ? await valueOnPath(instance, schema, path, ctx) ?? null : value;
  };
  let each = [null];
  if (Array.isArray(check.each))
    each = await Promise.all(check.each.map(read));
  else if (check.each !== undefined) {
    const list = await read(check.each);
    each = Array.isArray(list) ? list : [];
  }
  const candidates = await listFamily(target);
  for (const value of each) {
    const wanted = [];
    for (const [name, raw] of Object.entries(exists.with)) {
      wanted.push([name, typeof raw === "string" && EACH.test(raw.trim()) ? value : await read(raw)]);
    }
    const found = candidates.some((c) => wanted.every(([name, v]) => sameValue(c.instance[name === "name" || name === "id" ? keyPropertyName(c.schema) ?? name : name], v)));
    if (!found)
      return false;
  }
  return true;
}
function ruleViolationError(violations, what = "the transaction") {
  const first = violations[0];
  const more = violations.length > 1 ? ` (and ${violations.length - 1} more)` : "";
  return modelError("rule_violation", `${what} is refused: ${first.message}${more}`, {
    rule: first.rule,
    schema: first.schema,
    key: first.key,
    violations: violations.map((v) => ({ rule: v.rule, schema: v.schema, key: v.key }))
  });
}

// ../../../node_modules/@scfloworg/core/dist/migrations.js
function compareVersions(a, b) {
  const [x, y] = [a, b].map((version) => version.split(/[.+-]/).slice(0, 3).map(Number));
  for (let i = 0;i < 3; i++)
    if (x[i] !== y[i])
      return x[i] - y[i];
  return 0;
}
function migrationsBetween(manifest, from) {
  return manifest.migrations.filter((m) => m !== null && typeof m === "object" && !Array.isArray(m) && typeof m.to === "string").filter((m) => compareVersions(m.to, from) > 0 && compareVersions(m.to, manifest.version) <= 0).sort((a, b) => compareVersions(a.to, b.to)).map((migration) => ({ module: manifest.name, from, to: migration.to, migration }));
}
var MIGRATION_FORMS = ["rename_property", "rename_schema", "delete_property", "body"];
async function applyDeclaredMigration(target, rest, locator, namespace, step, models) {
  const where = `upgrading "${step.module}" of "${locator}"`;
  const raw = step.migration;
  const forms = MIGRATION_FORMS.filter((f) => raw[f] !== undefined && raw[f] !== null);
  if (forms.length > 1) {
    throw modelError("constraint_violation", `${where}: the migration to ${step.to} has ${forms.length} forms, and a migration has exactly one`);
  }
  const form = forms[0];
  if (form === undefined || form === "body") {
    throw modelError("incompatible_upgrade", `${where}: the migration to ${step.to} has no declared form, and no code runs it`);
  }
  const keys = form === "rename_schema" ? ["from", "to"] : form === "rename_property" ? ["schema", "from", "to"] : ["schema", "property"];
  const operand = raw[form];
  if (operand === null || typeof operand !== "object" || Array.isArray(operand) || keys.some((k) => typeof operand[k] !== "string")) {
    throw modelError("constraint_violation", `${where}: ${form} of the migration to ${step.to} takes ${keys.join(", ")}`);
  }
  const names = operand;
  const qualify = (name) => name.includes(".") ? name : `${namespace}.${name}`;
  const schemaOf = (name) => models.after.schemas.get(name) ?? models.before.schemas.get(name);
  const rolesOf = (name) => {
    const schema = schemaOf(name);
    return schema ? derivePropertyRoles(schema) : NO_ROLES;
  };
  const keyOf = (name, instance) => {
    const schema = schemaOf(name);
    const keyProp = schema ? keyPropertyName(schema) : undefined;
    return keyProp ? instance[keyProp] : instance.name ?? instance.id;
  };
  if (form === "rename_schema") {
    const from = qualify(names.from);
    const to = qualify(names.to);
    const roles = rolesOf(from);
    for (const stored of await target.listInstances(rest, from, roles)) {
      const instance = stored;
      const key = keyOf(from, instance);
      await target.putInstance(rest, to, key, instance, rolesOf(to));
      await target.deleteInstance(rest, from, key);
    }
    return { from, to };
  }
  const schema = qualify(names.schema);
  const property = form === "rename_property" ? names.from : names.property;
  for (const stored of await target.listInstances(rest, schema, rolesOf(schema))) {
    if (!Object.prototype.hasOwnProperty.call(stored, property))
      continue;
    const instance = { ...stored };
    if (form === "rename_property")
      instance[names.to] = instance[property];
    delete instance[property];
    await target.putInstance(rest, schema, keyOf(schema, instance), instance, rolesOf(schema));
  }
  return;
}

// ../../../node_modules/@scfloworg/core/dist/imports.js
var IMPORT_STORE = "import";
var POLICY_STRENGTH = { none: 0, partial: 1, full: 2 };
async function listImports(impl, rest) {
  return await impl.listInstances(rest, IMPORT_STORE, NO_ROLES);
}
async function dataVersions(ref) {
  const info = await ref.impl.getDataset(ref.rest);
  const n = (v) => typeof v === "number" ? v : 0;
  return { data_major_version: n(info.data_major_version), data_minor_version: n(info.data_minor_version) };
}
var sameVersions = (a, b) => a.data_major_version === b.data_major_version && a.data_minor_version === b.data_minor_version;
async function modulesToJoin(importer, imported) {
  const own = await readModuleEntries(importer.impl, importer.rest);
  const ownManifests = await readModuleManifests(importer.impl, importer.rest, own);
  const theirs = await readModuleEntries(imported.impl, imported.rest);
  const theirManifests = await readModuleManifests(imported.impl, imported.rest, theirs);
  const ownByKey = new Map(own.map((e) => [e.module, e]));
  const conflicts = [];
  const added = [];
  theirs.forEach((entry, i) => {
    const mine = ownByKey.get(entry.module);
    if (!mine)
      added.push(theirManifests[i]);
    else if (mine.version !== entry.version) {
      conflicts.push(`module "${entry.module}" is used at version ${mine.version} by "${importer.locator}" and at ${entry.version} by "${imported.locator}"`);
    }
  });
  const joined = [...ownManifests, ...added];
  if (conflicts.length === 0 && added.length > 0) {
    try {
      buildDatasetModel(joined);
    } catch (err) {
      conflicts.push(`the modules of "${imported.locator}" cannot join those of "${importer.locator}": ${err.message}`);
    }
  }
  return { joined, added, conflicts };
}
async function planImport(importer, imported) {
  if (importer.locator === imported.locator) {
    return {
      result: { canImport: false, backImport: null, existingImport: null, additionalImports: [] },
      reasons: [`"${importer.locator}" cannot import itself`]
    };
  }
  const reasons = [];
  const ours = await listImports(importer.impl, importer.rest);
  const theirs = await listImports(imported.impl, imported.rest);
  const backImport = theirs.find((i) => i.locator === importer.locator) ?? null;
  if (backImport)
    reasons.push(`"${imported.locator}" already imports "${importer.locator}": imports go one way`);
  const existingImport = ours.find((i) => i.locator === imported.locator) ?? null;
  if (existingImport && !sameVersions(existingImport, await dataVersions(imported))) {
    reasons.push(`"${imported.locator}" is already imported at other data versions: refresh the import "${existingImport.name}" first`);
  }
  const additionalImports = theirs.map((nested) => {
    const existing = ours.find((i) => i.locator === nested.locator) ?? null;
    if (existing && !sameVersions(existing, nested)) {
      reasons.push(`"${nested.locator}" is imported by both datasets at other data versions: refresh the import "${existing.name}" first`);
    }
    return { imported: nested, existing };
  });
  reasons.push(...(await modulesToJoin(importer, imported)).conflicts);
  return {
    result: { canImport: reasons.length === 0, backImport, existingImport, additionalImports },
    reasons
  };
}
function allocate(wanted, taken) {
  const base = wanted.replace(/[^A-Za-z0-9_]/g, "_").replace(/^(?=[0-9])/, "_") || "import";
  const names = new Set(taken.map((i) => i.name));
  const namespaces = new Set(taken.map((i) => i.namespace));
  for (let n = 1;; n++) {
    const name = n === 1 ? base : `${base}_${n}`;
    if (!names.has(name) && !namespaces.has(`${name}.`))
      return { name, namespace: `${name}.` };
  }
}
function keyedSchemas(resolvers) {
  return [...resolvers.schemas.values()].filter((s) => keyPropertyName(s) !== null && s.name !== IMPORT_STORE && s.name !== "dataset");
}
function rewriteKeys(schema, instance, resolvers, rewrite) {
  const copy = { ...instance };
  const keyProp = keyPropertyName(schema);
  if (keyProp && typeof copy[keyProp] === "string")
    copy[keyProp] = rewrite(copy[keyProp]);
  for (const prop of schema.properties) {
    if (prop.constraints.__generated === true || prop.name === keyProp)
      continue;
    const value = copy[prop.name];
    if (value === undefined || value === null)
      continue;
    let resolved;
    try {
      resolved = resolveType(prop.type, resolvers.ctx);
    } catch {
      continue;
    }
    if (resolved.kind !== "relation")
      continue;
    const target = resolved.schema;
    const one = (v) => {
      if (isEmbedded(target))
        return v !== null && typeof v === "object" && !Array.isArray(v) ? rewriteKeys(target, v, resolvers, rewrite) : v;
      return typeof v === "string" ? rewrite(v) : v;
    };
    copy[prop.name] = Array.isArray(value) ? value.map(one) : one(value);
  }
  return copy;
}
async function layOutCopies(importer, imported, namespace, taken) {
  const theirs = await listImports(imported.impl, imported.rest);
  const mapping = new Map;
  const copied = new Set;
  const newImports = [];
  const aligned = [];
  const all = [...taken];
  for (const nested of theirs) {
    const existing = taken.find((i) => i.locator === nested.locator);
    if (existing) {
      mapping.set(nested.namespace, existing.namespace);
      if (POLICY_STRENGTH[nested.caching_policy] < POLICY_STRENGTH[existing.caching_policy]) {
        aligned.push({ ...existing, caching_policy: nested.caching_policy });
      }
      continue;
    }
    const { name, namespace: ns } = all.some((i) => i.namespace === nested.namespace || i.name === nested.name) ? allocate(nested.name, all) : { name: nested.name, namespace: nested.namespace };
    const record = { ...nested, name, namespace: ns };
    newImports.push(record);
    all.push(record);
    mapping.set(nested.namespace, ns);
    copied.add(nested.namespace);
  }
  const sourceResolvers = await loadResolvers(imported.impl, imported.rest);
  const nestedNamespaces = theirs.map((i) => i.namespace);
  const rewrite = (key) => {
    const ns = importNamespaceOf(key, nestedNamespaces);
    return ns === undefined ? `${namespace}${key}` : `${mapping.get(ns) ?? ns}${key.slice(ns.length)}`;
  };
  const copies = new Map([[namespace, []]]);
  for (const ns of copied)
    copies.set(mapping.get(ns), []);
  const moduleSchemas = await moduleSchemaNames(imported);
  for (const schema of keyedSchemas(sourceResolvers)) {
    if (!moduleSchemas.has(schema.name))
      continue;
    const keyProp = keyPropertyName(schema);
    for (const raw of await imported.impl.listInstances(imported.rest, schema.name, derivePropertyRoles(schema))) {
      const key = raw[keyProp];
      const ns = importNamespaceOf(key, nestedNamespaces);
      if (ns !== undefined && !copied.has(ns))
        continue;
      const instance = rewriteKeys(schema, raw, sourceResolvers, rewrite);
      const target = ns === undefined ? namespace : mapping.get(ns);
      copies.get(target)?.push({ schema, key: instance[keyProp], instance });
    }
  }
  return { newImports, aligned, copies };
}
async function moduleSchemaNames(ref) {
  const manifests = await readModuleManifests(ref.impl, ref.rest);
  return new Set(buildDatasetModel(manifests).schemas.keys());
}
async function clearReferences(ref, resolvers, removed, acc) {
  if (removed.size === 0)
    return;
  for (const schema of keyedSchemas(resolvers)) {
    const keyProp = keyPropertyName(schema);
    const roles = derivePropertyRoles(schema);
    for (const raw of await ref.impl.listInstances(ref.rest, schema.name, roles)) {
      const instance = raw;
      if (importNamespaceOf(instance[keyProp], resolvers.importNamespaces ?? []) !== undefined)
        continue;
      let changed = false;
      const after = { ...instance };
      for (const prop of schema.properties) {
        if (prop.constraints.__generated === true)
          continue;
        const value = instance[prop.name];
        if (typeof value === "string" && removed.has(value)) {
          after[prop.name] = null;
          changed = true;
        } else if (Array.isArray(value) && value.some((v) => typeof v === "string" && removed.has(v))) {
          after[prop.name] = value.filter((v) => !(typeof v === "string" && removed.has(v)));
          changed = true;
        }
      }
      if (!changed)
        continue;
      await ref.impl.putInstance(ref.rest, schema.name, instance[keyProp], after, roles);
      acc.updatedBefore.push(instance);
      acc.updatedAfter.push(after);
    }
  }
}
async function instancesIn(ref, resolvers, namespace) {
  const found = new Map;
  for (const schema of keyedSchemas(resolvers)) {
    const keyProp = keyPropertyName(schema);
    for (const raw of await ref.impl.listInstances(ref.rest, schema.name, derivePropertyRoles(schema))) {
      const key = raw[keyProp];
      if (importNamespaceOf(key, resolvers.importNamespaces ?? []) === namespace) {
        found.set(`${schema.name}\x00${key}`, { schema, key, instance: raw });
      }
    }
  }
  return found;
}
async function storeCopies(ref, copies) {
  for (const copy of copies)
    await ref.impl.putInstance(ref.rest, copy.schema.name, copy.key, copy.instance, derivePropertyRoles(copy.schema));
}
async function performImport(importer, imported) {
  const { result, reasons } = await planImport(importer, imported);
  if (!result.canImport)
    throw modelError("cannot_import", `cannot import "${imported.locator}" into "${importer.locator}": ${reasons.join("; ")}`);
  if (result.existingImport)
    return { record: result.existingImport, changed: false };
  const { joined, added } = await modulesToJoin(importer, imported);
  const taken = await listImports(importer.impl, importer.rest);
  const info = await imported.impl.getDataset(imported.rest);
  const { name, namespace } = allocate(typeof info.name === "string" ? info.name : "import", taken);
  const layout = await layOutCopies(importer, imported, namespace, taken);
  if (added.length > 0)
    await writeModules(importer.impl, importer.rest, joined);
  for (const copies of layout.copies.values())
    await storeCopies(importer, copies);
  const record = {
    name,
    locator: imported.locator,
    namespace,
    ...await dataVersions(imported),
    caching_policy: "full"
  };
  for (const r of [...layout.newImports, ...layout.aligned, record]) {
    await importer.impl.putInstance(importer.rest, IMPORT_STORE, r.name, r, NO_ROLES);
  }
  return { record, changed: true };
}
async function requireImport(ref, key) {
  const record = await ref.impl.getInstance(ref.rest, IMPORT_STORE, key, NO_ROLES);
  if (record === null)
    throw modelError("key_not_found", `"${ref.locator}" has no import "${key}"`);
  return record;
}
async function performRemoveImport(ref, key) {
  const record = await requireImport(ref, key);
  const resolvers = await loadResolvers(ref.impl, ref.rest);
  const current = await instancesIn(ref, resolvers, record.namespace);
  for (const { schema, key: k } of current.values())
    await ref.impl.deleteInstance(ref.rest, schema.name, k);
  await clearReferences(ref, resolvers, new Set([...current.values()].map((c) => c.key)), { updatedBefore: [], updatedAfter: [] });
  await ref.impl.deleteInstance(ref.rest, IMPORT_STORE, record.name);
  return record;
}
async function performRefreshImport(ref, imported, key) {
  const record = await requireImport(ref, key);
  const source = imported(record.locator);
  if (!await source.impl.datasetExists(source.rest))
    throw modelError("dataset_not_found", `no dataset at "${record.locator}"`);
  const { joined, added, conflicts } = await modulesToJoin(ref, source);
  if (conflicts.length > 0) {
    throw modelError("import_not_upgraded", `refreshing "${record.name}" of "${ref.locator}": ${conflicts.join("; ")}`);
  }
  if (added.length > 0)
    await writeModules(ref.impl, ref.rest, joined);
  const taken = (await listImports(ref.impl, ref.rest)).filter((i) => i.name !== record.name);
  const layout = await layOutCopies(ref, source, record.namespace, [...taken, record]);
  for (const r of [...layout.newImports, ...layout.aligned])
    await ref.impl.putInstance(ref.rest, IMPORT_STORE, r.name, r, NO_ROLES);
  for (const [ns, copies] of layout.copies)
    if (ns !== record.namespace)
      await storeCopies(ref, copies);
  const resolvers = await loadResolvers(ref.impl, ref.rest);
  const current = await instancesIn(ref, resolvers, record.namespace);
  const result = { added: [], removed: [], before: [], after: [], "updated-before": [], "updated-after": [] };
  for (const copy of layout.copies.get(record.namespace) ?? []) {
    const id = `${copy.schema.name}\x00${copy.key}`;
    const old = current.get(id);
    current.delete(id);
    if (old && canonicalJson2(old.instance) === canonicalJson2(copy.instance))
      continue;
    await storeCopies(ref, [copy]);
    if (old) {
      result.before.push(old.instance);
      result.after.push(copy.instance);
    } else {
      result.added.push(copy.instance);
    }
  }
  for (const gone of current.values()) {
    await ref.impl.deleteInstance(ref.rest, gone.schema.name, gone.key);
    result.removed.push(gone.instance);
  }
  const acc = { updatedBefore: result["updated-before"], updatedAfter: result["updated-after"] };
  await clearReferences(ref, resolvers, new Set([...current.values()].map((c) => c.key)), acc);
  const versions = await dataVersions(source);
  await ref.impl.putInstance(ref.rest, IMPORT_STORE, record.name, { ...record, ...versions }, NO_ROLES);
  const changed = added.length > 0 || layout.newImports.length > 0 || result.added.length + result.removed.length + result.after.length + result["updated-after"].length > 0;
  return { result, changed };
}

// ../../../node_modules/@scfloworg/core/dist/script.js
async function createScriptSession(impl, rest, getResolvers) {
  const datasetValue = await impl.getDataset(rest);
  const namedResults = {};
  return {
    variables: namedResults,
    async run(scriptCommand) {
      const context = { dataset: datasetValue, ...namedResults };
      const command = {
        kind: scriptCommand.kind,
        schema: scriptCommand.schema,
        filters: scriptCommand.filters ? substituteKeepingThis(scriptCommand.filters, context) : undefined,
        input: scriptCommand.input ? isModelSchema(scriptCommand.schema) || !Array.isArray(scriptCommand.input) ? scriptCommand.input : scriptCommand.input.map((item) => substitutePlaceholders(item, context)) : undefined,
        result: scriptCommand.result
      };
      const resolvers = await getResolvers();
      const result = await runCommand(impl, rest, command, resolvers);
      if (scriptCommand.as) {
        namedResults[scriptCommand.as] = result;
      }
      return result;
    }
  };
}
function substituteKeepingThis(value, context) {
  if (typeof value === "string")
    return /\$\{\s*this[.}\s]/.test(value) ? value : substitutePlaceholders(value, context);
  if (Array.isArray(value))
    return value.map((v) => substituteKeepingThis(v, context));
  if (value !== null && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, substituteKeepingThis(v, context)]));
  }
  return value;
}
async function runScript(impl, rest, script, getResolvers) {
  if (!script.commands || script.commands.length === 0) {
    throw modelError("constraint_violation", "a script requires at least one command");
  }
  const session = await createScriptSession(impl, rest, getResolvers);
  let lastResult = null;
  for (const scriptCommand of script.commands) {
    lastResult = await session.run(scriptCommand);
  }
  return lastResult;
}

// ../../../node_modules/@scfloworg/core/dist/api.js
function newScope(formats) {
  const scope = { formats: new Map, listeners: new Map };
  for (const impl of formats) {
    if (scope.formats.has(impl.name))
      throw modelError("duplicate_name", `two persistent formats are named "${impl.name}"`);
    scope.formats.set(impl.name, impl);
  }
  return scope;
}
var GLOBAL_SCOPE = newScope([]);
function refuseWriteOutsideAction(mayWrite, commands) {
  if (mayWrite)
    return;
  for (const command of commands) {
    if ((command.kind === "create" || command.kind === "update" || command.kind === "delete") && !isModelSchema(command.schema)) {
      throw modelError("write_outside_action", `a ${command.kind} of "${command.schema}" runs outside an action`);
    }
  }
}
function splitLocator(locator) {
  const i = locator.indexOf(":");
  if (i === -1) {
    return { formatName: locator, rest: "" };
  }
  return { formatName: locator.slice(0, i), rest: locator.slice(i + 1) };
}
function resolveImpl(scope, locator) {
  const { formatName, rest } = splitLocator(locator);
  const impl = scope.formats.get(formatName);
  if (!impl)
    throw modelError("unknown_persistent_format", `no persistent format registered for "${formatName}"`);
  return { impl, rest };
}
async function bumpVersion(impl, rest, field) {
  const dataset = await impl.getDataset(rest);
  const current = typeof dataset[field] === "number" ? dataset[field] : 0;
  await impl.updateDataset(rest, { [field]: current + 1, updated_at: new Date().toISOString() });
}
async function withLock(impl, rest, fn) {
  if (!impl.lock)
    return fn();
  const release = await impl.lock(rest);
  try {
    return await fn();
  } finally {
    await release();
  }
}
function reconcileInstanceAgainstSchema(schema, instance, ctx, datasetValue, where) {
  const keyProp = keyPropertyName(schema);
  const props = new Map(schema.properties.map((p) => [p.name, p]));
  let touched = false;
  const result = { ...instance };
  for (const key of Object.keys(instance)) {
    if (key === keyProp || props.has(key))
      continue;
    delete result[key];
    touched = true;
  }
  for (const [name, prop] of props) {
    if (prop.constraints.__generated === true || !isOwnProperty(prop))
      continue;
    const hasProvided = Object.prototype.hasOwnProperty.call(instance, name) && instance[name] !== undefined;
    let resolved;
    try {
      resolved = resolveType(prop.type, ctx);
    } catch {
      throw modelError("incompatible_upgrade", `${where}: schema "${schema.name}"'s property "${name}" has an unresolvable type "${prop.type}"`);
    }
    if (!hasProvided) {
      if (resolved.kind === "relation" && prop.constraints.mandatory === true) {
        throw modelError("incompatible_upgrade", `${where}: an existing "${schema.name}" instance has no value for "${name}", now mandatory on its current schema`);
      }
      result[name] = computePropertyValue(prop, false, undefined, resolved, result, schema, datasetValue);
      touched = true;
      continue;
    }
    if (resolved.kind === "scalar") {
      const eff = { ...resolved.constraints, ...prop.constraints };
      const value = result[name];
      const isArray = prop.constraints.is_array === true;
      try {
        if (isArray) {
          if (requiresDistinct(prop.constraints))
            assertDistinct(name, Array.isArray(value) ? value : []);
          for (const v of Array.isArray(value) ? value : [])
            validateScalarValue(name, resolved.base, v, eff);
        } else {
          validateScalarValue(name, resolved.base, value, eff);
        }
      } catch {
        throw modelError("incompatible_upgrade", `${where}: an existing "${schema.name}" instance's "${name}" no longer satisfies its current schema`);
      }
    }
  }
  return touched ? result : null;
}
async function initDatasetIn(scope, locator, name, options = {}) {
  const { impl, rest } = resolveImpl(scope, locator);
  const manifests = (options.modules ?? []).map((m) => validateModuleManifest(m));
  const languages = options.languages === undefined ? undefined : validateLanguages(options.languages);
  if (manifests.length > 0)
    buildDatasetModel(manifests);
  await impl.createDataset(rest, name);
  if (languages !== undefined)
    await impl.updateDataset(rest, { languages });
  if (manifests.length > 0) {
    await writeModules(impl, rest, manifests);
    try {
      await seedSingletons(impl, rest);
    } catch (error) {
      await impl.deleteDataset(rest);
      throw error;
    }
  }
  notifyObservable(scope, locator, { kind: "reset" });
  return datasetTransientForm(impl, rest);
}
async function seedSingletons(impl, rest) {
  const model = await loadDatasetModel(impl, rest);
  if (!model)
    return;
  const resolvers = await loadResolvers(impl, rest);
  for (const [name, schema] of model.schemas) {
    if (schema.constraints.singleton !== true || schema.constraints.abstract === true || schema.constraints.facet_of !== undefined)
      continue;
    const missing = schema.properties.find((p) => (p.constraints.mandatory === true || p.name === "name" && schema.constraints.shared_by_name === true) && p.default_value === null && p.constraints.__generated !== true);
    if (missing)
      throw modelError("constraint_violation", `the singleton "${name}" cannot be created with the dataset: "${missing.name}" has no default_value`);
    await runCommand(impl, rest, { kind: "create", schema: name, input: [{}] }, resolvers);
  }
}
async function datasetTransientForm(impl, rest) {
  const info = await impl.getDataset(rest);
  const [schemas, scalarTypes] = await Promise.all([
    impl.listInstances(rest, "schema", SCHEMA_ROLES),
    impl.listInstances(rest, "scalar_type", NO_ROLES)
  ]);
  const names = (instances) => instances.map((i) => i.name);
  return {
    ...info,
    schemas: names(schemas),
    scalar_types: names(scalarTypes),
    modules: Array.isArray(info.modules) ? info.modules : [],
    imports: names(await impl.listInstances(rest, "import", NO_ROLES))
  };
}
async function queryDatasetIn(scope, locator) {
  const { impl, rest } = resolveImpl(scope, locator);
  if (!await impl.datasetExists(rest))
    return null;
  return datasetTransientForm(impl, rest);
}
async function bumpMajorVersionsIn(scope, locator, bumpModel, bumpPdata) {
  const { impl, rest } = resolveImpl(scope, locator);
  const dataset = await impl.getDataset(rest);
  const patch = { updated_at: new Date().toISOString() };
  if (bumpModel) {
    const current = typeof dataset.model_major_version === "number" ? dataset.model_major_version : 0;
    patch.model_major_version = current + 1;
    patch.model_minor_version = 0;
  }
  if (bumpPdata) {
    const current = typeof dataset.data_major_version === "number" ? dataset.data_major_version : 0;
    patch.data_major_version = current + 1;
    patch.data_minor_version = 0;
  }
  await impl.updateDataset(rest, patch);
  return datasetTransientForm(impl, rest);
}
async function deleteDatasetIn(scope, locator) {
  const { impl, rest } = resolveImpl(scope, locator);
  const before = await datasetTransientForm(impl, rest);
  await impl.deleteDataset(rest);
  notifyObservable(scope, locator, { kind: "reset" });
  return before;
}
function serialize(value, format) {
  return format === "yaml" ? dump(value, { noRefs: true, lineWidth: -1 }) : JSON.stringify(value, null, 2);
}
function deserialize(dump, format) {
  try {
    return format === "yaml" ? load(dump) : JSON.parse(dump);
  } catch (err) {
    throw modelError("invalid_dump", `dump does not parse as ${format}: ${err.message}`);
  }
}
function isPlainObject2(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function validateDumpShape(parsed) {
  if (!isPlainObject2(parsed))
    throw modelError("invalid_dump", "dump is not an object");
  const { dataset, schemas, scalar_types, imports, data, modules, model } = parsed;
  if (modules !== undefined && !isPlainObject2(modules))
    throw modelError("invalid_dump", "dump.modules is not an object");
  if (model !== undefined && !isPlainObject2(model))
    throw modelError("invalid_dump", "dump.model is not an object");
  if (!isPlainObject2(dataset) || typeof dataset.name !== "string") {
    throw modelError("invalid_dump", "dump has no dataset.name");
  }
  if (!isPlainObject2(schemas))
    throw modelError("invalid_dump", "dump.schemas is not an object");
  if (!isPlainObject2(scalar_types))
    throw modelError("invalid_dump", "dump.scalar_types is not an object");
  if (!isPlainObject2(imports))
    throw modelError("invalid_dump", "dump.imports is not an object");
  if (!isPlainObject2(data))
    throw modelError("invalid_dump", "dump.data is not an object");
}
async function dumpDatasetIn(scope, locator, format) {
  const { impl, rest } = resolveImpl(scope, locator);
  const info = await impl.getDataset(rest);
  const [schemaInstances, scalarTypeInstances, importInstances] = await Promise.all([
    impl.listInstances(rest, "schema", SCHEMA_ROLES),
    impl.listInstances(rest, "scalar_type", NO_ROLES),
    impl.listInstances(rest, "import", NO_ROLES)
  ]);
  const schemas = {};
  for (const raw of schemaInstances)
    schemas[raw.name] = raw;
  const scalarTypes = {};
  for (const raw of scalarTypeInstances)
    scalarTypes[raw.name] = raw;
  const imports = {};
  for (const raw of importInstances)
    imports[raw.name] = raw;
  const data = {};
  const datasetModel = await loadDatasetModel(impl, rest);
  const schemasForData = [
    ...schemaInstances.map((raw) => raw),
    ...datasetModel ? datasetModel.schemas.values() : []
  ];
  for (const schema of schemasForData) {
    if (isEmbedded(schema))
      continue;
    const key = keyPropertyName(schema);
    if (!key)
      continue;
    if (Object.prototype.hasOwnProperty.call(data, schema.name))
      continue;
    const instances = await impl.listInstances(rest, schema.name, derivePropertyRoles(schema));
    const bySchemaKey = {};
    for (const instance of instances)
      bySchemaKey[instance[key]] = instance;
    data[schema.name] = bySchemaKey;
  }
  const entries = await readModuleEntries(impl, rest);
  const manifests = await readModuleManifests(impl, rest, entries);
  const modules = {};
  const model = {};
  entries.forEach((entry, i) => {
    modules[entry.module] = { version: entry.version, digest: entry.digest };
    model[entry.module] = manifests[i];
  });
  const { modules: _listed, ...datasetRecord } = info;
  return serialize({ dataset: datasetRecord, modules, model, schemas, scalar_types: scalarTypes, imports, data }, format);
}
async function restoreDatasetIn(scope, locator, dump, format) {
  const { impl, rest } = resolveImpl(scope, locator);
  const parsed = deserialize(dump, format);
  validateDumpShape(parsed);
  await impl.createDataset(rest, parsed.dataset.name);
  try {
    await populateRestoredDataset(impl, rest, locator, parsed);
  } catch (err) {
    await impl.deleteDataset(rest);
    throw err;
  }
  notifyObservable(scope, locator, { kind: "reset" });
  return { dataset: await datasetTransientForm(impl, rest), pendingRealignment: [] };
}
async function populateRestoredDataset(impl, rest, locator, parsed) {
  const { modules: _listed, ...datasetRecord } = parsed.dataset;
  await impl.updateDataset(rest, datasetRecord);
  const manifests = await restoredModules(parsed.modules ?? {}, parsed.model ?? {});
  const datasetModel = manifests.length > 0 ? buildDatasetModel(manifests) : null;
  if (manifests.length > 0)
    await writeModules(impl, rest, manifests);
  for (const [name, instance] of Object.entries(parsed.scalar_types)) {
    await impl.putInstance(rest, "scalar_type", name, instance, NO_ROLES);
  }
  for (const [name, instance] of Object.entries(parsed.schemas)) {
    await impl.putInstance(rest, "schema", name, instance, SCHEMA_ROLES);
  }
  for (const [name, instance] of Object.entries(parsed.imports)) {
    if (instance.namespace === "")
      continue;
    await impl.putInstance(rest, "import", name, instance, NO_ROLES);
  }
  for (const [schemaName, bySchemaKey] of Object.entries(parsed.data)) {
    if (!isPlainObject2(bySchemaKey))
      throw modelError("invalid_dump", `dump.data.${schemaName} is not an object`);
    const schemaDef = parsed.schemas[schemaName] ?? datasetModel?.schemas.get(schemaName) ?? (Object.prototype.hasOwnProperty.call(META_SCHEMAS, schemaName) ? META_SCHEMAS[schemaName] : undefined);
    if (!schemaDef)
      throw modelError("invalid_dump", `dump.data holds instances of "${schemaName}", a schema the dataset does not have`);
    const roles = derivePropertyRoles(schemaDef);
    for (const [key, instance] of Object.entries(bySchemaKey)) {
      await impl.putInstance(rest, schemaName, key, instance, roles);
    }
  }
}
async function restoredModules(modules, model) {
  const manifests = [];
  for (const [key, entry] of Object.entries(modules)) {
    if (!isPlainObject2(entry))
      throw modelError("invalid_dump", `dump.modules["${key}"] is not an object`);
    if (!Object.prototype.hasOwnProperty.call(model, key))
      throw modelError("invalid_dump", `dump.model has no manifest for module "${key}"`);
    let manifest;
    try {
      manifest = validateModuleManifest(model[key]);
    } catch (err) {
      throw modelError("invalid_dump", `the manifest of module "${key}" in the dump is not valid: ${err.message}`);
    }
    if (manifest.name !== key)
      throw modelError("invalid_dump", `dump.model["${key}"] is the manifest of "${manifest.name}"`);
    if (manifest.version !== entry.version) {
      throw modelError("invalid_dump", `dump.modules lists "${key}" at version ${String(entry.version)}, its manifest is at ${manifest.version}`);
    }
    if (!isLocalModule(key) && await moduleDigest(manifest) !== entry.digest) {
      throw modelError("invalid_dump", `the manifest of module "${key}" does not match its digest: a snapshot of a published module is never edited`);
    }
    manifests.push(manifest);
  }
  return manifests;
}
async function setLocalModuleIn(scope, locator, manifest) {
  const { impl, rest } = resolveImpl(scope, locator);
  const local = validateModuleManifest(manifest);
  if (!isLocalModule(local.name)) {
    throw modelError("constraint_violation", `"${local.name}" is a published module: only a local module, local:<name>, is edited in its dataset`);
  }
  await withLock(impl, rest, async () => {
    const before = await readModuleManifests(impl, rest);
    const index = before.findIndex((m) => m.name === local.name);
    const after = index < 0 ? [...before, local] : before.map((m, i) => i === index ? local : m);
    const oldModel = await loadDatasetModel(impl, rest);
    const newModel = buildDatasetModel(after);
    const changes = await reconcileModuleInstances(impl, rest, oldModel, newModel, local.name, `changing "${local.name}" of "${locator}"`);
    await writeModules(impl, rest, after);
    for (const change of changes) {
      await impl.putInstance(rest, change.schema.name, change.key, change.instance, derivePropertyRoles(change.schema));
    }
    const patch = { updated_at: new Date().toISOString() };
    if (changes.length > 0) {
      const info = await impl.getDataset(rest);
      patch.data_minor_version = (typeof info.data_minor_version === "number" ? info.data_minor_version : 0) + 1;
    }
    await impl.updateDataset(rest, patch);
  });
  notifyObservable(scope, locator, { kind: "reset" });
  return datasetTransientForm(impl, rest);
}
async function reconcileModuleInstances(impl, rest, oldModel, newModel, moduleKey, where, renames) {
  const datasetValue = await impl.getDataset(rest);
  const ctx = {
    resolveSchema: (n) => newModel.schemas.get(n),
    resolveScalarType: (n) => newModel.scalarTypes.get(n)
  };
  const importNamespaces = (await listImports(impl, rest)).map((i) => i.namespace);
  const ofModule = (model) => [...model?.schemas ?? new Map].filter(([key]) => model?.set.resolveSchema(key)?.module.key === moduleKey);
  const schemas = new Map([...ofModule(newModel), ...ofModule(oldModel)]);
  const changes = [];
  for (const [key, declared] of schemas) {
    const stored = oldModel?.schemas.get(key) ?? declared;
    const keyProp = keyPropertyName(stored);
    if (!keyProp)
      continue;
    const instances = await impl.listInstances(rest, key, derivePropertyRoles(stored));
    if (instances.length === 0)
      continue;
    const schema = newModel.schemas.get(key);
    if (!schema)
      throw modelError("incompatible_upgrade", `${where}: schema "${key}" leaves the module but the dataset holds instances of it`);
    for (const raw of instances) {
      const instanceKey = raw[keyProp];
      const ns = importNamespaceOf(instanceKey, importNamespaces) ?? "";
      const bare = { ...raw, [keyProp]: instanceKey.slice(ns.length) };
      const reconciled = reconcileInstanceAgainstSchema(schema, bare, ctx, datasetValue, where);
      checkRetypedValues(stored === schema ? undefined : stored, schema, reconciled ?? bare, ctx, where, renames);
      if (reconciled)
        changes.push({ schema, key: instanceKey, instance: { ...reconciled, [keyProp]: instanceKey } });
    }
  }
  return changes;
}
function checkRetypedValues(oldSchema, schema, instance, ctx, where, renames) {
  if (!oldSchema)
    return;
  for (const prop of schema.properties) {
    if (prop.constraints.__generated === true || !isOwnProperty(prop))
      continue;
    const old = oldSchema.properties.find((p) => p.name === prop.name);
    const isArray = prop.constraints.is_array === true;
    if (!old || (renames?.get(old.type) ?? old.type) === prop.type && old.constraints.is_array === true === isArray)
      continue;
    const value = instance[prop.name];
    if (value === null || value === undefined)
      continue;
    const resolved = resolveType(prop.type, ctx);
    const fits = (v) => {
      if (resolved.kind !== "scalar")
        return false;
      switch (resolved.base) {
        case "string":
          return typeof v === "string";
        case "number":
          return typeof v === "number" && Number.isFinite(v);
        case "integer":
          return typeof v === "number" && Number.isInteger(v);
        case "boolean":
          return typeof v === "boolean";
        default:
          return true;
      }
    };
    const ok = isArray ? Array.isArray(value) && value.every(fits) : !Array.isArray(value) && fits(value);
    if (!ok) {
      throw modelError("incompatible_upgrade", `${where}: an existing "${schema.name}" instance's "${prop.name}" does not fit its new type "${prop.type}"${isArray ? " (an array)" : ""}`);
    }
  }
}
async function datasetRef(scope, locator) {
  const { impl, rest } = resolveImpl(scope, locator);
  if (!await impl.datasetExists(rest))
    throw modelError("dataset_not_found", `no dataset at "${locator}"`);
  return { impl, rest, locator };
}
async function checkImportIn(scope, locator, importedLocator) {
  const importer = await datasetRef(scope, locator);
  const imported = await datasetRef(scope, importedLocator);
  return (await planImport(importer, imported)).result;
}
async function createImportIn(scope, locator, importedLocator) {
  const importer = await datasetRef(scope, locator);
  const imported = await datasetRef(scope, importedLocator);
  const { record, changed } = await withLock(importer.impl, importer.rest, async () => {
    const done = await performImport(importer, imported);
    if (done.changed)
      await bumpVersion(importer.impl, importer.rest, "data_minor_version");
    return done;
  });
  if (changed)
    notifyObservable(scope, locator, { kind: "reset" });
  return record;
}
async function removeImportIn(scope, locator, importKey) {
  const ref = await datasetRef(scope, locator);
  const record = await withLock(ref.impl, ref.rest, async () => {
    const removed = await performRemoveImport(ref, importKey);
    await bumpVersion(ref.impl, ref.rest, "data_minor_version");
    return removed;
  });
  notifyObservable(scope, locator, { kind: "reset" });
  return record;
}
async function refreshImportIn(scope, locator, importKey) {
  const ref = await datasetRef(scope, locator);
  const resolveRef = (l) => ({ ...resolveImpl(scope, l), locator: l });
  const { result, changed } = await withLock(ref.impl, ref.rest, async () => {
    const done = await performRefreshImport(ref, resolveRef, importKey);
    if (done.changed)
      await bumpVersion(ref.impl, ref.rest, "data_minor_version");
    return done;
  });
  if (changed)
    notifyObservable(scope, locator, { kind: "reset" });
  return result;
}
var upgradeLocatorCounter = 0;
function newUpgradeRest(rest) {
  upgradeLocatorCounter += 1;
  return `${rest}::upgrade::${Date.now()}::${upgradeLocatorCounter}`;
}
async function createUpgradeLocatorIn(scope, locator) {
  const { impl, rest } = resolveImpl(scope, locator);
  if (!await impl.datasetExists(rest))
    throw modelError("dataset_not_found", `no dataset at "${locator}"`);
  const info = await impl.getDataset(rest);
  const upgradeRest = newUpgradeRest(rest);
  await impl.createDataset(upgradeRest, `${String(info.name)} (upgrade)`);
  const schemaSnapshot = {};
  for (const raw of await impl.listInstances(rest, "schema", SCHEMA_ROLES)) {
    const s = raw;
    schemaSnapshot[s.name] = s;
    await impl.putInstance(upgradeRest, "schema", s.name, raw, SCHEMA_ROLES);
  }
  const scalarSnapshot = {};
  for (const raw of await impl.listInstances(rest, "scalar_type", NO_ROLES)) {
    const st = raw;
    scalarSnapshot[st.name] = st;
    await impl.putInstance(upgradeRest, "scalar_type", st.name, raw, NO_ROLES);
  }
  await setUpgradeSnapshot(impl, upgradeRest, { schemas: schemaSnapshot, scalar_types: scalarSnapshot });
  await setUpgradeMarker(impl, upgradeRest, { source_locator: locator, namespace: "" });
  const { formatName } = splitLocator(locator);
  return `${formatName}:${upgradeRest}`;
}
async function requireUpgradeLocator(scope, upgradeLocator) {
  const { impl, rest } = resolveImpl(scope, upgradeLocator);
  if (!await impl.datasetExists(rest))
    throw modelError("dataset_not_found", `no dataset at "${upgradeLocator}"`);
  const marker = await getUpgradeMarker(impl, rest);
  if (!marker)
    throw modelError("not_upgrade_locator", `"${upgradeLocator}" is not an upgrade locator`);
  return { impl, rest, marker };
}
async function queryUpgradeLocatorIn(scope, upgradeLocator) {
  const { impl, rest, marker } = await requireUpgradeLocator(scope, upgradeLocator);
  const diff = await computeModelDiff(impl, rest);
  const before = [];
  const after = [];
  for (const entry of [...diff.changed, ...diff.deleted]) {
    if (entry.before !== null)
      before.push(clone(entry.before));
    if (entry.after !== null)
      after.push(clone(entry.after));
  }
  const cascadeDeleted = diff.cascadeDeleted.map((entry) => clone(entry.before));
  return {
    source_locator: marker.source_locator,
    namespace: marker.namespace,
    commandResult: { before, after, "cascade-deleted": cascadeDeleted, "updated-before": [], "updated-after": [] }
  };
}
function widensRelation(oldType, newType, ctx) {
  const seen = new Set([oldType]);
  let current = ctx.resolveSchema(oldType)?.extends ?? null;
  while (current !== null && !seen.has(current)) {
    if (current === newType)
      return true;
    seen.add(current);
    current = ctx.resolveSchema(current)?.extends ?? null;
  }
  return false;
}
function classifySchemaInstances(oldSchema, newSchema, instances, ctx) {
  const oldProps = new Map(oldSchema.properties.filter(isOwnProperty).map((p) => [p.name, p]));
  const newProps = new Map(newSchema.properties.filter(isOwnProperty).map((p) => [p.name, p]));
  const added = [...newProps.keys()].filter((n) => !oldProps.has(n));
  const removed = [...oldProps.keys()].filter((n) => !newProps.has(n));
  const common = [...newProps.keys()].filter((n) => oldProps.has(n) && JSON.stringify(oldProps.get(n)) !== JSON.stringify(newProps.get(n)));
  const autoUpdate = [];
  const modifiedSchema = [];
  for (const raw of instances) {
    const instance = raw;
    let touched = removed.length > 0;
    let incompatible = false;
    for (const name of added) {
      const prop = newProps.get(name);
      touched = true;
      try {
        const resolved = resolveType(prop.type, ctx);
        if (resolved.kind === "relation" && prop.constraints.mandatory === true)
          incompatible = true;
      } catch {
        incompatible = true;
      }
    }
    for (const name of common) {
      const oldProp = oldProps.get(name);
      const newProp = newProps.get(name);
      let resolvedOld;
      let resolvedNew;
      try {
        resolvedOld = resolveType(oldProp.type, ctx);
        resolvedNew = resolveType(newProp.type, ctx);
      } catch {
        incompatible = true;
        continue;
      }
      const currentValue = instance[name];
      const isArrayOld = oldProp.constraints.is_array === true;
      const isArrayNew = newProp.constraints.is_array === true;
      if (resolvedOld.kind === "relation" || resolvedNew.kind === "relation") {
        const retargeted = oldProp.type !== newProp.type;
        if (resolvedOld.kind !== resolvedNew.kind || isArrayOld !== isArrayNew || retargeted && !widensRelation(oldProp.type, newProp.type, ctx)) {
          incompatible = true;
          continue;
        }
        if (retargeted)
          touched = true;
        if (newProp.constraints.mandatory === true) {
          const empty = isArrayNew ? !Array.isArray(currentValue) || currentValue.length === 0 : currentValue === null || currentValue === undefined;
          if (empty)
            incompatible = true;
        }
        continue;
      }
      if (resolvedOld.kind === "map" && resolvedNew.kind === "map" && oldProp.type === newProp.type) {
        touched = true;
        try {
          validateMapValue(name, resolvedNew, newProp.constraints, currentValue);
        } catch {
          incompatible = true;
        }
        continue;
      }
      if (oldProp.type !== newProp.type || resolvedNew.kind !== "scalar") {
        incompatible = true;
        continue;
      }
      touched = true;
      const eff = { ...resolvedNew.constraints, ...newProp.constraints };
      try {
        if (isArrayNew) {
          if (requiresDistinct(newProp.constraints))
            assertDistinct(name, Array.isArray(currentValue) ? currentValue : []);
          for (const v of Array.isArray(currentValue) ? currentValue : [])
            validateScalarValue(name, resolvedNew.base, v, eff);
        } else {
          validateScalarValue(name, resolvedNew.base, currentValue, eff);
        }
      } catch {
        incompatible = true;
      }
    }
    if (incompatible) {
      modifiedSchema.push(clone(raw));
    } else if (touched) {
      autoUpdate.push(clone(raw));
    }
  }
  return { autoUpdate, modifiedSchema };
}
async function checkUpgradeIn(scope, locator, upgradeLocator) {
  const { impl, rest } = resolveImpl(scope, locator);
  if (!await impl.datasetExists(rest))
    throw modelError("dataset_not_found", `no dataset at "${locator}"`);
  const { impl: upgradeImpl, rest: upgradeRest } = await requireUpgradeLocator(scope, upgradeLocator);
  const diff = await computeModelDiff(upgradeImpl, upgradeRest);
  const resolvers = await loadResolvers(upgradeImpl, upgradeRest);
  const autoUpdate = [];
  const modifiedSchema = [];
  const lostSchema = [];
  const deletedSchemaEntries = new Map([...diff.deleted, ...diff.cascadeDeleted].filter((e) => e.kind === "schema").map((e) => [e.name, e]));
  for (const [name, entry] of deletedSchemaEntries) {
    const oldSchema = entry.before;
    const roles = oldSchema ? derivePropertyRoles(oldSchema) : NO_ROLES;
    for (const instance of await impl.listInstances(rest, name, roles))
      lostSchema.push(clone(instance));
  }
  for (const entry of diff.changed) {
    if (entry.kind !== "schema" || entry.before === null || entry.after === null)
      continue;
    const oldSchema = entry.before;
    const newSchema = entry.after;
    const instances = await impl.listInstances(rest, entry.name, derivePropertyRoles(oldSchema));
    const classified = classifySchemaInstances(oldSchema, newSchema, instances, resolvers.ctx);
    autoUpdate.push(...classified.autoUpdate);
    modifiedSchema.push(...classified.modifiedSchema);
  }
  return { autoUpdate, modifiedSchema, lostSchema };
}
function backfillInstance(oldSchema, newSchema, instance, ctx, datasetValue) {
  const oldProps = new Set(oldSchema.properties.filter(isOwnProperty).map((p) => p.name));
  const newProps = new Map(newSchema.properties.filter(isOwnProperty).map((p) => [p.name, p]));
  const added = [...newProps.keys()].filter((n) => !oldProps.has(n));
  const removed = [...oldProps].filter((n) => !newProps.has(n));
  if (added.length === 0 && removed.length === 0)
    return null;
  const result = { ...instance };
  for (const name of removed)
    delete result[name];
  for (const name of added) {
    const prop = newProps.get(name);
    const resolved = resolveType(prop.type, ctx);
    result[name] = computePropertyValue(prop, false, undefined, resolved, result, newSchema, datasetValue);
  }
  return result;
}
async function upgradeDatasetIn(scope, locator, upgradeLocator) {
  const { impl, rest } = resolveImpl(scope, locator);
  if (!await impl.datasetExists(rest))
    throw modelError("dataset_not_found", `no dataset at "${locator}"`);
  const { impl: upgradeImpl, rest: upgradeRest, marker } = await requireUpgradeLocator(scope, upgradeLocator);
  if (marker.source_locator !== locator) {
    throw modelError("not_upgrade_locator", `"${upgradeLocator}" was not created for "${locator}"`);
  }
  const check = await checkUpgradeIn(scope, locator, upgradeLocator);
  if (check.modifiedSchema.length > 0 || check.lostSchema.length > 0) {
    throw modelError("incompatible_upgrade", `upgrade rejected: ${check.modifiedSchema.length} instance(s) with a modified schema and ${check.lostSchema.length} instance(s) with a lost schema — resolve outside the modelling language first`);
  }
  const diff = await computeModelDiff(upgradeImpl, upgradeRest);
  const upgradeResolvers = await loadResolvers(upgradeImpl, upgradeRest);
  validateRules(upgradeResolvers.schemas, upgradeResolvers.ctx);
  const datasetValue = await impl.getDataset(rest);
  const resolversBefore = await loadResolvers(impl, rest);
  const captured = { id: "upgrade", depth: 1, delta: new Map, versionsAtBegin: {} };
  const writer = wrapForDeltaCapture(impl, locator, new Map([[locator, captured]]), async () => resolversBefore);
  const before = [];
  const after = [];
  for (const entry of diff.changed) {
    if (entry.kind !== "schema" || entry.before === null || entry.after === null)
      continue;
    const oldSchema = entry.before;
    const newSchema = entry.after;
    const keyProp = keyPropertyName(newSchema);
    if (!keyProp)
      continue;
    const oldRoles = derivePropertyRoles(oldSchema);
    const newRoles = derivePropertyRoles(newSchema);
    for (const raw of await impl.listInstances(rest, entry.name, oldRoles)) {
      const backfilled = backfillInstance(oldSchema, newSchema, raw, upgradeResolvers.ctx, datasetValue);
      if (!backfilled)
        continue;
      before.push(clone(raw));
      await writer.putInstance(rest, entry.name, backfilled[keyProp], backfilled, newRoles);
      after.push(clone(backfilled));
    }
  }
  for (const entry of [...diff.changed, ...diff.deleted]) {
    if (entry.after !== null) {
      await writer.putInstance(rest, entry.kind, entry.name, entry.after, entry.kind === "schema" ? SCHEMA_ROLES : NO_ROLES);
    } else {
      try {
        await writer.deleteInstance(rest, entry.kind, entry.name);
      } catch {}
    }
  }
  const violations = await evaluateRules(impl, rest, await loadResolvers(impl, rest), "all");
  if (violations.length > 0) {
    await applyEntries(impl, rest, resolversBefore, [...captured.delta.values()], true);
    throw ruleViolationError(violations, "the upgrade");
  }
  const patch = { updated_at: new Date().toISOString() };
  const info = await impl.getDataset(rest);
  patch.model_minor_version = (typeof info.model_minor_version === "number" ? info.model_minor_version : 0) + 1;
  if (after.length > 0) {
    patch.data_minor_version = (typeof info.data_minor_version === "number" ? info.data_minor_version : 0) + 1;
  }
  await impl.updateDataset(rest, patch);
  await upgradeImpl.deleteDataset(upgradeRest);
  return { before, after, "cascade-deleted": [], "updated-before": [], "updated-after": [] };
}
function isNoopDatasetRename(command, result) {
  if (command.schema !== "dataset" || command.kind !== "update")
    return false;
  if (result.before.length === 0 || result.after.length === 0)
    return false;
  const before = result.before[0];
  const after = result.after[0];
  return before.name === after.name && JSON.stringify(before.languages ?? []) === JSON.stringify(after.languages ?? []);
}
async function runCommandIn(scope, locator, command, mayWrite) {
  const { impl, rest } = resolveImpl(scope, locator);
  const resolved = resolveCommandForm(command);
  refuseWriteOutsideAction(mayWrite, [resolved]);
  return withLock(impl, rest, async () => {
    const resolvers = await loadResolvers(impl, rest);
    const result = await runChecked(impl, rest, locator, resolvers, (checked) => runCommand(checked, rest, resolved, resolvers));
    if (resolved.kind !== "query" && !isModelSchema(resolved.schema) && !isNoopDatasetRename(resolved, result))
      await bumpVersion(impl, rest, "data_minor_version");
    return result;
  });
}
async function runChecked(impl, rest, locator, resolvers, fn) {
  if (!modelHasRules(resolvers))
    return fn(impl);
  const state = { id: "implicit", depth: 1, delta: new Map, versionsAtBegin: {} };
  const checked = wrapForDeltaCapture(impl, locator, new Map([[locator, state]]), async () => resolvers);
  const result = await fn(checked);
  const entries = [...state.delta.values()];
  const violations = entries.length === 0 ? [] : await evaluateRules(impl, rest, resolvers, entries);
  if (violations.length > 0) {
    await applyEntries(impl, rest, resolvers, entries, true);
    throw ruleViolationError(violations, "the command");
  }
  return result;
}
async function runScriptIn(scope, locator, script, mayWrite) {
  const { impl, rest } = resolveImpl(scope, locator);
  const resolvedCommands = script.commands.map((c) => resolveCommandForm(c));
  refuseWriteOutsideAction(mayWrite, resolvedCommands);
  return withLock(impl, rest, async () => {
    const resolvers = await loadResolvers(impl, rest);
    const resolvedScript = { commands: resolvedCommands };
    const result = await runChecked(impl, rest, locator, resolvers, (checked) => runScript(checked, rest, resolvedScript, async () => resolvers));
    if (resolvedCommands.some((c) => c.kind !== "query" && !isModelSchema(c.schema)))
      await bumpVersion(impl, rest, "data_minor_version");
    return result;
  });
}
async function createScriptSessionIn(scope, locator, mayWrite) {
  const { impl, rest } = resolveImpl(scope, locator);
  const resolvers = await loadResolvers(impl, rest);
  let current = impl;
  const through = new Proxy(impl, {
    get: (_target, name) => {
      const value = Reflect.get(current, name);
      return typeof value === "function" ? value.bind(current) : value;
    }
  });
  const session = await createScriptSession(through, rest, async () => resolvers);
  return {
    variables: session.variables,
    async run(scriptCommand) {
      refuseWriteOutsideAction(mayWrite, [scriptCommand]);
      return withLock(impl, rest, async () => {
        const result = await runChecked(impl, rest, locator, resolvers, async (checked) => {
          current = checked;
          try {
            return await session.run(scriptCommand);
          } finally {
            current = impl;
          }
        });
        if (scriptCommand.kind !== "query" && !isModelSchema(scriptCommand.schema))
          await bumpVersion(impl, rest, "data_minor_version");
        return result;
      });
    }
  };
}
function subscribeObservableIn(scope, locator, listener) {
  let listeners = scope.listeners.get(locator);
  if (!listeners) {
    listeners = new Set;
    scope.listeners.set(locator, listeners);
  }
  listeners.add(listener);
  return () => {
    const current = scope.listeners.get(locator);
    if (current) {
      current.delete(listener);
      if (current.size === 0)
        scope.listeners.delete(locator);
    }
  };
}
function notifyObservable(scope, locator, change) {
  const listeners = scope.listeners.get(locator);
  if (!listeners || listeners.size === 0)
    return;
  for (const listener of listeners) {
    try {
      listener(change);
    } catch {}
  }
}
async function filterObservableDelta(entries, resolvers, impl, rest) {
  const result = [];
  const directlyTouched = new Set;
  for (const entry of entries) {
    if (entry.schema === "dataset" && entry.key === "dataset")
      continue;
    const schema = resolvers.schemas.get(entry.schema);
    if (!schema || schema.constraints.observable !== true)
      continue;
    const mapKey = `${entry.schema}::${entry.key}`;
    directlyTouched.add(mapKey);
    result.push({
      schema: entry.schema,
      key: entry.key,
      before: entry.before === undefined ? null : entry.before,
      after: entry.after === undefined ? null : entry.after
    });
  }
  const changedTargets = new Map;
  for (const entry of entries) {
    if (!changedTargets.has(entry.schema)) {
      changedTargets.set(entry.schema, new Set);
    }
    changedTargets.get(entry.schema).add(entry.key);
  }
  for (const [schemaName, schema] of resolvers.schemas) {
    if (schema.constraints.observable !== true)
      continue;
    const observableRelations = [];
    for (const prop of schema.properties) {
      if (prop.constraints.observable !== true)
        continue;
      const resolved = resolveType(prop.type, resolvers.ctx);
      if (resolved.kind === "relation") {
        observableRelations.push({ propName: prop.name, targetSchema: prop.type });
      }
    }
    if (observableRelations.length === 0)
      continue;
    const keyProp = keyPropertyName(schema);
    if (!keyProp)
      continue;
    const roles = derivePropertyRoles(schema);
    const instances = await impl.listInstances(rest, schemaName, roles);
    for (const raw of instances) {
      const instance = raw;
      const instanceKey = instance[keyProp];
      const mapKey = `${schemaName}::${instanceKey}`;
      if (directlyTouched.has(mapKey))
        continue;
      for (const { propName, targetSchema } of observableRelations) {
        const relationValue = instance[propName];
        const targetKeys = changedTargets.get(targetSchema);
        if (!targetKeys)
          continue;
        let pointsAtChangedTarget = false;
        if (typeof relationValue === "string" && targetKeys.has(relationValue)) {
          pointsAtChangedTarget = true;
        } else if (Array.isArray(relationValue)) {
          for (const key of relationValue) {
            if (typeof key === "string" && targetKeys.has(key)) {
              pointsAtChangedTarget = true;
              break;
            }
          }
        }
        if (pointsAtChangedTarget) {
          result.push({
            schema: schemaName,
            key: instanceKey,
            before: clone(instance),
            after: clone(instance),
            via: propName
          });
          directlyTouched.add(mapKey);
          break;
        }
      }
    }
  }
  return result;
}
var transactionIdCounter = 0;
function newTransactionId() {
  transactionIdCounter += 1;
  return `tx_${transactionIdCounter}`;
}
function touchDelta(state, schema, key, before, after) {
  const mapKey = `${schema}::${key}`;
  const existing = state.delta.get(mapKey);
  if (existing) {
    existing.after = after;
    if (existing.before === undefined && existing.after === undefined)
      state.delta.delete(mapKey);
  } else if (!(before === undefined && after === undefined)) {
    state.delta.set(mapKey, { schema, key, before, after });
  }
}
function wrapForDeltaCapture(impl, locator, openTx, getResolversFor) {
  return {
    name: impl.name,
    supportsTransactions: impl.supportsTransactions,
    datasetExists: (rest) => impl.datasetExists(rest),
    createDataset: (rest, name) => impl.createDataset(rest, name),
    getDataset: (rest) => impl.getDataset(rest),
    deleteDataset: (rest) => impl.deleteDataset(rest),
    getInstance: (rest, schema, key, propertyRoles) => impl.getInstance(rest, schema, key, propertyRoles),
    listInstances: (rest, schema, propertyRoles) => impl.listInstances(rest, schema, propertyRoles),
    async updateDataset(rest, patch) {
      const state = openTx.get(locator);
      if (!state) {
        return impl.updateDataset(rest, patch);
      }
      const patchObj = patch;
      if (Object.prototype.hasOwnProperty.call(patchObj, "name") || Object.prototype.hasOwnProperty.call(patchObj, "languages")) {
        const current = await impl.getDataset(rest);
        const snapshot = (info) => ({ name: info.name, languages: Array.isArray(info.languages) ? [...info.languages] : [] });
        const beforeValue = snapshot(current);
        const result = await impl.updateDataset(rest, patch);
        const afterValue = snapshot(result);
        if (JSON.stringify(beforeValue) !== JSON.stringify(afterValue)) {
          touchDelta(state, "dataset", "dataset", beforeValue, afterValue);
        }
        return result;
      }
      return impl.updateDataset(rest, patch);
    },
    async putInstance(rest, schema, key, instance, propertyRoles) {
      const state = openTx.get(locator);
      if (!state) {
        await impl.putInstance(rest, schema, key, instance, propertyRoles);
        return;
      }
      const existing = await impl.getInstance(rest, schema, key, propertyRoles);
      await impl.putInstance(rest, schema, key, instance, propertyRoles);
      touchDelta(state, schema, key, existing === null ? undefined : clone(existing), clone(instance));
    },
    async deleteInstance(rest, schema, key) {
      const state = openTx.get(locator);
      if (!state) {
        await impl.deleteInstance(rest, schema, key);
        return;
      }
      const resolvers = await getResolversFor();
      const schemaObj = resolvers.schemas.get(schema);
      const propertyRoles = schemaObj ? derivePropertyRoles(schemaObj) : {};
      const existing = await impl.getInstance(rest, schema, key, propertyRoles);
      await impl.deleteInstance(rest, schema, key);
      touchDelta(state, schema, key, existing === null ? undefined : clone(existing), undefined);
    }
  };
}
async function applyEntries(impl, rest, resolvers, entries, useBefore) {
  for (const entry of entries) {
    if (entry.schema === "dataset" && entry.key === "dataset") {
      const value = useBefore ? entry.before : entry.after;
      if (value !== undefined) {
        const valueObj = value;
        await impl.updateDataset(rest, { name: valueObj.name, languages: Array.isArray(valueObj.languages) ? valueObj.languages : [] });
      }
      continue;
    }
    const value = useBefore ? entry.before : entry.after;
    if (value === undefined) {
      try {
        await impl.deleteInstance(rest, entry.schema, entry.key);
      } catch {}
    } else {
      const schemaObj = resolvers.schemas.get(entry.schema);
      await impl.putInstance(rest, entry.schema, entry.key, value, schemaObj ? derivePropertyRoles(schemaObj) : {});
    }
  }
}
var ZERO_VERSIONS = {
  model_major_version: 0,
  model_minor_version: 0,
  data_major_version: 0,
  data_minor_version: 0
};
async function readVersions(impl, rest) {
  if (!await impl.datasetExists(rest))
    return { ...ZERO_VERSIONS };
  const info = await impl.getDataset(rest);
  const num = (v) => typeof v === "number" ? v : 0;
  return {
    model_major_version: num(info.model_major_version),
    model_minor_version: num(info.model_minor_version),
    data_major_version: num(info.data_major_version),
    data_minor_version: num(info.data_minor_version)
  };
}
var VERSION_FIELDS = ["model_major_version", "model_minor_version", "data_major_version", "data_minor_version"];
function sameVersions2(a, b) {
  return VERSION_FIELDS.every((field) => a[field] === b[field]);
}
function asObject2(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value) ? value : null;
}
function deepFreeze(value) {
  if (value !== null && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const child of Object.values(value))
      deepFreeze(child);
  }
  return value;
}
var DELTA_FORMAT = 1;
function encodeDelta(entries, versions) {
  const encoded = entries.map((e) => {
    const entry = { schema: e.schema, key: e.key };
    if (e.before !== undefined)
      entry.before = clone(e.before);
    if (e.after !== undefined)
      entry.after = clone(e.after);
    return entry;
  });
  const delta = { format: DELTA_FORMAT, versions: { ...versions }, entries: encoded };
  return deepFreeze(delta);
}
function decodeDelta(delta) {
  const invalid = () => modelError("invalid_delta", "the value is not a delta returned by prepareTransaction");
  const obj = asObject2(delta);
  const versionsObj = obj ? asObject2(obj.versions) : null;
  if (!obj || obj.format !== DELTA_FORMAT || !versionsObj || !Array.isArray(obj.entries))
    throw invalid();
  const versions = { ...ZERO_VERSIONS };
  for (const field of VERSION_FIELDS) {
    const n = versionsObj[field];
    if (typeof n !== "number")
      throw invalid();
    versions[field] = n;
  }
  const entries = [];
  for (const raw of obj.entries) {
    const e = asObject2(raw);
    if (!e || typeof e.schema !== "string" || typeof e.key !== "string")
      throw invalid();
    const hasBefore = e.before !== undefined;
    const hasAfter = e.after !== undefined;
    if (!hasBefore && !hasAfter)
      throw invalid();
    if (hasBefore && !asObject2(e.before) || hasAfter && !asObject2(e.after))
      throw invalid();
    entries.push({
      schema: e.schema,
      key: e.key,
      before: hasBefore ? clone(e.before) : undefined,
      after: hasAfter ? clone(e.after) : undefined
    });
  }
  return { versions, entries };
}
function createApiSessionIn(scope, mayWrite) {
  const resolversCache = new Map;
  const openTx = new Map;
  const pending = new Map;
  async function modelVersionsOf(impl, rest) {
    const info = await impl.getDataset(rest);
    return `${info.model_major_version}.${info.model_minor_version}`;
  }
  async function loadModel(impl, rest) {
    const modelVersions = await modelVersionsOf(impl, rest);
    return { modelVersions, resolvers: await loadResolvers(impl, rest) };
  }
  async function getResolvers(impl, rest, locator) {
    let cached = resolversCache.get(locator);
    if (!cached) {
      cached = loadModel(impl, rest);
      resolversCache.set(locator, cached);
    }
    return (await cached).resolvers;
  }
  async function revalidateModel(impl, rest, locator) {
    const cached = resolversCache.get(locator);
    if (!cached)
      return;
    let loadedUnder;
    try {
      loadedUnder = (await cached).modelVersions;
    } catch {
      if (resolversCache.get(locator) === cached)
        resolversCache.delete(locator);
      return;
    }
    if (await modelVersionsOf(impl, rest) !== loadedUnder && resolversCache.get(locator) === cached)
      resolversCache.delete(locator);
  }
  function serialize(locator, fn) {
    const prior = pending.get(locator) ?? Promise.resolve();
    const run = prior.then(fn);
    pending.set(locator, run.then(() => {
      return;
    }, () => {
      return;
    }));
    return run;
  }
  async function requireDataset(impl, rest, locator) {
    if (!await impl.datasetExists(rest))
      throw modelError("dataset_not_found", `no dataset at "${locator}"`);
  }
  function requireTransactionCapability(impl, locator) {
    if (impl.supportsTransactions !== true) {
      throw modelError("transactions_not_supported", `"${locator}"'s persistent format does not support transactions`);
    }
  }
  function requireOpenTransaction(locator, transactionId) {
    const state = openTx.get(locator);
    if (!state)
      throw modelError("no_transaction_in_progress", `no transaction is open on "${locator}"`);
    if (state.id !== transactionId) {
      throw modelError("transaction_id_mismatch", `"${transactionId}" is not the currently open transaction on "${locator}"`);
    }
    return state;
  }
  function withWriteLock(locator, impl, rest, fn) {
    if (openTx.has(locator))
      return fn();
    return withLock(impl, rest, fn);
  }
  async function releaseTransactionLock(state) {
    const release = state.release;
    state.release = undefined;
    if (release)
      await release();
  }
  function refuseIfPrepared(locator) {
    if (openTx.get(locator)?.prepared) {
      throw modelError("transaction_prepared", `the transaction open on "${locator}" is already prepared`);
    }
  }
  async function rollbackState(locator, impl, rest, state) {
    const resolvers = await getResolvers(impl, rest, locator);
    await applyEntries(impl, rest, resolvers, [...state.delta.values()], true);
    await impl.updateDataset(rest, state.versionsAtBegin);
  }
  async function writeReconciled(target, impl, rest, changes) {
    for (const change of changes) {
      await target.putInstance(rest, change.schema.name, change.key, change.instance, derivePropertyRoles(change.schema));
    }
    await impl.updateDataset(rest, { updated_at: new Date().toISOString() });
    if (changes.length > 0)
      await bumpVersion(impl, rest, "data_minor_version");
  }
  async function addModule(locator, manifests) {
    const { impl, rest } = resolveImpl(scope, locator);
    const validated = manifests.map(validateModuleManifest);
    for (const manifest of validated) {
      if (isLocalModule(manifest.name)) {
        throw modelError("constraint_violation", `"${manifest.name}" is a local module: it is added with setLocalModule`);
      }
    }
    const added = await serialize(locator, async () => {
      await requireDataset(impl, rest, locator);
      if (openTx.has(locator)) {
        throw modelError("transaction_open", `"${locator}" has an open transaction: no module can be added`);
      }
      const entries = await readModuleEntries(impl, rest);
      const missing = [];
      for (const manifest of validated) {
        const entry = entries.find((e) => e.module === manifest.name);
        if (!entry) {
          missing.push(manifest);
        } else if (entry.version !== manifest.version || entry.digest !== await moduleDigest(manifest)) {
          throw modelError("duplicate_name", `"${locator}" already embeds another "${manifest.name}" (${entry.version}): a module it uses changes with upgradeModule`);
        }
      }
      if (missing.length === 0)
        return [];
      const before = await readModuleManifests(impl, rest, entries);
      const after = [...before, ...missing];
      buildDatasetModel(after);
      return withWriteLock(locator, impl, rest, async () => {
        await writeModules(impl, rest, after);
        resolversCache.delete(locator);
        await bumpVersion(impl, rest, "model_minor_version");
        await impl.updateDataset(rest, { updated_at: new Date().toISOString() });
        return missing.map((m) => m.name);
      });
    });
    if (added.length > 0)
      notifyObservable(scope, locator, { kind: "reset" });
    return added;
  }
  async function upgradeModule(locator, manifest, options = {}) {
    const { impl, rest } = resolveImpl(scope, locator);
    const installed = validateModuleManifest(manifest);
    const key = installed.name;
    if (isLocalModule(key)) {
      throw modelError("constraint_violation", `"${key}" is a local module: it changes with setLocalModule, not by a model upgrade`);
    }
    const plan = await serialize(locator, async () => {
      await requireDataset(impl, rest, locator);
      refuseIfPrepared(locator);
      const entries = await readModuleEntries(impl, rest);
      const entry = entries.find((e) => e.module === key);
      if (!entry)
        throw modelError("key_not_found", `"${locator}" does not use the module "${key}"`);
      const order = compareVersions(installed.version, entry.version);
      if (order < 0) {
        throw modelError("constraint_violation", `"${locator}" embeds "${key}" ${entry.version}, newer than ${installed.version}: a module is never downgraded`);
      }
      if (order === 0 && await moduleDigest(installed) === entry.digest) {
        throw modelError("constraint_violation", `"${locator}" already embeds "${key}" ${entry.version}, with the same digest`);
      }
      const before = await readModuleManifests(impl, rest, entries);
      const after = before.map((m) => m.name === key ? installed : m);
      const models = { before: buildDatasetModel(before), after: buildDatasetModel(after) };
      const resolversBefore = await getResolvers(impl, rest, locator);
      return { from: entry.version, before, after, models, resolversBefore, steps: order === 0 ? [] : migrationsBetween(installed, entry.version) };
    });
    const { from, before, after, models, resolversBefore, steps } = plan;
    const where = `upgrading "${key}" of "${locator}" from ${from} to ${installed.version}`;
    const done = (migrations, changed, delta) => {
      notifyObservable(scope, locator, { kind: "reset" });
      return { module: key, from, to: installed.version, migrations, changed, delta };
    };
    if (impl.supportsTransactions !== true) {
      if (steps.length > 0) {
        throw modelError("transactions_not_supported", `${where}: the upgrade runs migrations, and the format of "${locator}" does not support transactions`);
      }
      const changed = await serialize(locator, () => withWriteLock(locator, impl, rest, async () => {
        const changes = await reconcileModuleInstances(impl, rest, models.before, models.after, key, where);
        await writeModules(impl, rest, after);
        resolversCache.delete(locator);
        await writeReconciled(impl, impl, rest, changes);
        return changes.length > 0;
      }));
      return done([], changed, null);
    }
    const outermost = !openTx.has(locator);
    const tx = await session.beginTransaction(locator, `upgrade ${key} to ${installed.version}`);
    try {
      await serialize(locator, async () => {
        await writeModules(impl, rest, after);
        resolversCache.delete(locator);
      });
      const ran = [];
      const renames = new Map;
      for (const step of steps) {
        const handled = options.migrate ? await options.migrate(step) : false;
        if (!handled) {
          const renamed = await serialize(locator, () => applyDeclaredMigration(wrapForDeltaCapture(impl, locator, openTx, async () => resolversBefore), rest, locator, installed.namespace, step, models));
          if (renamed)
            renames.set(renamed.from, renamed.to);
        }
        ran.push(step.to);
      }
      const touched = await serialize(locator, async () => {
        const changes = await reconcileModuleInstances(impl, rest, models.before, models.after, key, where, renames);
        const deltaImpl = wrapForDeltaCapture(impl, locator, openTx, () => getResolvers(impl, rest, locator));
        await writeReconciled(deltaImpl, impl, rest, changes);
        const violations = await evaluateRules(impl, rest, await getResolvers(impl, rest, locator), "all");
        if (violations.length > 0)
          throw ruleViolationError(violations, `the upgrade of "${key}" to ${installed.version}`);
        return changes.length > 0;
      });
      if (!outermost) {
        await session.commitTransaction(locator, tx);
        return done(ran, touched || ran.length > 0, null);
      }
      const prepared = await session.prepareTransaction(locator, tx);
      await session.commitTransaction(locator, tx);
      return done(ran, prepared.changed, prepared.delta);
    } catch (error) {
      await serialize(locator, async () => {
        await writeModules(impl, rest, before);
        resolversCache.delete(locator);
      });
      if (openTx.get(locator)?.id === tx)
        await session.rollbackTransaction(locator, tx);
      throw error;
    }
  }
  async function prepare(locator, impl, rest, state) {
    const entries = [...state.delta.values()];
    let observableDelta = [];
    if (entries.length > 0) {
      const resolvers = await getResolvers(impl, rest, locator);
      const violations = await evaluateRules(impl, rest, resolvers, entries);
      if (violations.length > 0)
        throw ruleViolationError(violations);
      observableDelta = await filterObservableDelta(entries, resolvers, impl, rest);
    }
    const versions = await readVersions(impl, rest);
    const result = { changed: entries.length > 0, delta: encodeDelta(entries, versions), versions: { ...versions } };
    state.prepared = { observableDelta, result };
    return result;
  }
  const session = {
    runCommand(locator, command) {
      return serialize(locator, async () => {
        refuseIfPrepared(locator);
        const { impl, rest } = resolveImpl(scope, locator);
        return withWriteLock(locator, impl, rest, async () => {
          await revalidateModel(impl, rest, locator);
          const resolvers = await getResolvers(impl, rest, locator);
          const resolved = resolveCommandForm(command);
          refuseWriteOutsideAction(mayWrite, [resolved]);
          const deltaImpl = wrapForDeltaCapture(impl, locator, openTx, () => getResolvers(impl, rest, locator));
          const result = openTx.has(locator) ? await runCommand(deltaImpl, rest, resolved, resolvers) : await runChecked(impl, rest, locator, resolvers, (checked) => runCommand(checked, rest, resolved, resolvers));
          if (resolved.kind !== "query" && !isModelSchema(resolved.schema) && !isNoopDatasetRename(resolved, result))
            await bumpVersion(impl, rest, "data_minor_version");
          return result;
        });
      });
    },
    datasetModel(locator) {
      return serialize(locator, async () => {
        const { impl, rest } = resolveImpl(scope, locator);
        return loadDatasetModel(impl, rest);
      });
    },
    deleteImpact(locator, schema, filters) {
      return serialize(locator, async () => {
        const { impl, rest } = resolveImpl(scope, locator);
        return deleteImpact(impl, rest, await getResolvers(impl, rest, locator), schema, filters);
      });
    },
    searchText(locator, query) {
      return serialize(locator, async () => {
        const { impl, rest } = resolveImpl(scope, locator);
        await requireDataset(impl, rest, locator);
        await revalidateModel(impl, rest, locator);
        return searchText(impl, rest, await getResolvers(impl, rest, locator), query);
      });
    },
    runScript(locator, script) {
      return serialize(locator, async () => {
        refuseIfPrepared(locator);
        const { impl, rest } = resolveImpl(scope, locator);
        const resolvedCommands = script.commands.map((c) => resolveCommandForm(c));
        refuseWriteOutsideAction(mayWrite, resolvedCommands);
        return withWriteLock(locator, impl, rest, async () => {
          await revalidateModel(impl, rest, locator);
          const resolvedScript = { commands: resolvedCommands };
          const deltaImpl = wrapForDeltaCapture(impl, locator, openTx, () => getResolvers(impl, rest, locator));
          const lookup = () => getResolvers(impl, rest, locator);
          const result = openTx.has(locator) ? await runScript(deltaImpl, rest, resolvedScript, lookup) : await runChecked(impl, rest, locator, await lookup(), (checked) => runScript(checked, rest, resolvedScript, lookup));
          if (resolvedCommands.some((c) => c.kind !== "query" && !isModelSchema(c.schema)))
            await bumpVersion(impl, rest, "data_minor_version");
          return result;
        });
      });
    },
    async createScriptSession(locator) {
      refuseIfPrepared(locator);
      const { impl, rest } = resolveImpl(scope, locator);
      const deltaImpl = wrapForDeltaCapture(impl, locator, openTx, () => getResolvers(impl, rest, locator));
      let current = deltaImpl;
      const through = new Proxy(deltaImpl, {
        get: (_target, name) => {
          const value = Reflect.get(current, name);
          return typeof value === "function" ? value.bind(current) : value;
        }
      });
      const session = await createScriptSession(through, rest, () => getResolvers(impl, rest, locator));
      return {
        variables: session.variables,
        async run(scriptCommand) {
          refuseWriteOutsideAction(mayWrite, [scriptCommand]);
          return serialize(locator, async () => {
            refuseIfPrepared(locator);
            return withWriteLock(locator, impl, rest, async () => {
              await revalidateModel(impl, rest, locator);
              const result = openTx.has(locator) ? await session.run(scriptCommand) : await runChecked(impl, rest, locator, await getResolvers(impl, rest, locator), async (checked) => {
                current = checked;
                try {
                  return await session.run(scriptCommand);
                } finally {
                  current = deltaImpl;
                }
              });
              if (scriptCommand.kind !== "query" && !isModelSchema(scriptCommand.schema) && !isNoopDatasetRename(scriptCommand, result))
                await bumpVersion(impl, rest, "data_minor_version");
              return result;
            });
          });
        }
      };
    },
    invalidate(locator) {
      resolversCache.delete(locator);
      const state = openTx.get(locator);
      openTx.delete(locator);
      if (!state)
        return;
      serialize(locator, async () => {
        const { impl, rest } = resolveImpl(scope, locator);
        try {
          await rollbackState(locator, impl, rest, state);
        } finally {
          await releaseTransactionLock(state);
        }
      }).catch(() => {});
    },
    async supportsTransactions(locator) {
      const { impl, rest } = resolveImpl(scope, locator);
      await requireDataset(impl, rest, locator);
      return impl.supportsTransactions === true;
    },
    beginTransaction(locator, label) {
      return serialize(locator, async () => {
        const { impl, rest } = resolveImpl(scope, locator);
        await requireDataset(impl, rest, locator);
        requireTransactionCapability(impl, locator);
        const existing = openTx.get(locator);
        if (existing) {
          refuseIfPrepared(locator);
          existing.depth += 1;
          return existing.id;
        }
        const id = newTransactionId();
        const release = impl.lock ? await impl.lock(rest) : undefined;
        try {
          const info = await impl.getDataset(rest);
          const versionsAtBegin = {
            model_major_version: info.model_major_version,
            model_minor_version: info.model_minor_version,
            data_major_version: info.data_major_version,
            data_minor_version: info.data_minor_version,
            updated_at: info.updated_at
          };
          openTx.set(locator, { id, depth: 1, label, delta: new Map, versionsAtBegin, release });
        } catch (error) {
          await release?.();
          throw error;
        }
        return id;
      });
    },
    prepareTransaction(locator, transactionId) {
      return serialize(locator, async () => {
        const { impl, rest } = resolveImpl(scope, locator);
        await requireDataset(impl, rest, locator);
        requireTransactionCapability(impl, locator);
        const state = requireOpenTransaction(locator, transactionId);
        refuseIfPrepared(locator);
        if (state.depth > 1) {
          throw modelError("transaction_not_outermost", `the transaction open on "${locator}" is nested ${state.depth} deep`);
        }
        return prepare(locator, impl, rest, state);
      });
    },
    commitTransaction(locator, transactionId) {
      return serialize(locator, async () => {
        const { impl, rest } = resolveImpl(scope, locator);
        if (!openTx.get(locator)?.prepared)
          await requireDataset(impl, rest, locator);
        requireTransactionCapability(impl, locator);
        const state = requireOpenTransaction(locator, transactionId);
        if (!state.prepared) {
          if (state.depth > 1) {
            state.depth -= 1;
            return;
          }
          await prepare(locator, impl, rest, state);
        }
        const prepared = state.prepared;
        state.depth = 0;
        openTx.delete(locator);
        try {
          await releaseTransactionLock(state);
        } finally {
          if (prepared.observableDelta.length > 0) {
            notifyObservable(scope, locator, { kind: "delta", changes: prepared.observableDelta });
          }
        }
      });
    },
    rollbackTransaction(locator, transactionId) {
      return serialize(locator, async () => {
        const { impl, rest } = resolveImpl(scope, locator);
        await requireDataset(impl, rest, locator);
        requireTransactionCapability(impl, locator);
        const state = requireOpenTransaction(locator, transactionId);
        openTx.delete(locator);
        try {
          await rollbackState(locator, impl, rest, state);
        } finally {
          await releaseTransactionLock(state);
        }
      });
    },
    revert(locator, delta) {
      return serialize(locator, async () => {
        const { impl, rest } = resolveImpl(scope, locator);
        await requireDataset(impl, rest, locator);
        requireTransactionCapability(impl, locator);
        if (!openTx.has(locator))
          throw modelError("no_transaction_in_progress", `no transaction is open on "${locator}"`);
        refuseIfPrepared(locator);
        const { versions, entries } = decodeDelta(delta);
        if (!sameVersions2(await readVersions(impl, rest), versions)) {
          throw modelError("stale_delta", `the dataset at "${locator}" is not in the state the delta expects`);
        }
        if (entries.length === 0)
          return;
        await revalidateModel(impl, rest, locator);
        const resolvers = await getResolvers(impl, rest, locator);
        const deltaImpl = wrapForDeltaCapture(impl, locator, openTx, () => getResolvers(impl, rest, locator));
        await applyEntries(deltaImpl, rest, resolvers, entries, true);
        await bumpVersion(impl, rest, "data_minor_version");
      });
    },
    queryDataset(locator) {
      return serialize(locator, () => queryDatasetIn(scope, locator));
    },
    dumpDataset(locator, format) {
      return serialize(locator, () => dumpDatasetIn(scope, locator, format));
    },
    deleteDataset(locator) {
      return serialize(locator, async () => {
        const { impl, rest } = resolveImpl(scope, locator);
        const state = openTx.get(locator);
        openTx.delete(locator);
        if (state) {
          try {
            await rollbackState(locator, impl, rest, state);
          } finally {
            await releaseTransactionLock(state);
          }
        }
        resolversCache.delete(locator);
        return deleteDatasetIn(scope, locator);
      });
    },
    upgradeModule,
    addModule
  };
  return session;
}
function engineOf(scope, mayWrite = false) {
  return Object.freeze({
    formats: Object.freeze([...scope.formats.values()]),
    initDataset: (locator, name, options) => initDatasetIn(scope, locator, name, options),
    queryDataset: (locator) => queryDatasetIn(scope, locator),
    bumpMajorVersions: (locator, bumpModel, bumpData) => bumpMajorVersionsIn(scope, locator, bumpModel, bumpData),
    deleteDataset: (locator) => deleteDatasetIn(scope, locator),
    dumpDataset: (locator, format) => dumpDatasetIn(scope, locator, format),
    restoreDataset: (locator, dump, format) => restoreDatasetIn(scope, locator, dump, format),
    setLocalModule: (locator, manifest) => setLocalModuleIn(scope, locator, manifest),
    checkImport: (locator, importedLocator) => checkImportIn(scope, locator, importedLocator),
    createImport: (locator, importedLocator) => createImportIn(scope, locator, importedLocator),
    removeImport: (locator, importKey) => removeImportIn(scope, locator, importKey),
    refreshImport: (locator, importKey) => refreshImportIn(scope, locator, importKey),
    createUpgradeLocator: (locator) => createUpgradeLocatorIn(scope, locator),
    queryUpgradeLocator: (upgradeLocator) => queryUpgradeLocatorIn(scope, upgradeLocator),
    checkUpgrade: (locator, upgradeLocator) => checkUpgradeIn(scope, locator, upgradeLocator),
    upgradeDataset: (locator, upgradeLocator) => upgradeDatasetIn(scope, locator, upgradeLocator),
    runCommand: (locator, command) => runCommandIn(scope, locator, command, mayWrite),
    runScript: (locator, script) => runScriptIn(scope, locator, script, mayWrite),
    createScriptSession: (locator) => createScriptSessionIn(scope, locator, mayWrite),
    createApiSession: () => createApiSessionIn(scope, mayWrite),
    createActionSession: () => createApiSessionIn(scope, true),
    subscribeObservable: (locator, listener) => subscribeObservableIn(scope, locator, listener)
  });
}
function createEngine(options = {}) {
  return engineOf(newScope(options.formats ?? []));
}
var TESTING_ENGINE = engineOf(GLOBAL_SCOPE, true);
// ../../../node_modules/@scfloworg/core/dist/procedure.js
var COMMAND_KINDS2 = ["kind", "query", "create", "update", "delete"];
var COMMON_KEYS = new Set(["as", "when"]);
var ABSENT = Symbol("absent parameter");
function isMapping5(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
function formOf(step, where) {
  if (!isMapping5(step))
    throw modelError("invalid_script_step", `${where} must be a mapping`);
  const forms = [];
  if (COMMAND_KINDS2.some((k) => (k in step)))
    forms.push("command");
  if ("call" in step)
    forms.push("call");
  if ("each" in step)
    forms.push("each");
  if ("fail" in step)
    forms.push("fail");
  if (forms.length !== 1) {
    throw modelError("invalid_script_step", `${where} is ${forms.length === 0 ? "none" : forms.join(" and ")} of a command, a call, an each or a fail; a step is exactly one`);
  }
  const form = forms[0];
  const allowed = {
    command: [],
    call: ["call", "with"],
    each: ["each", "do"],
    fail: ["fail"]
  };
  if (form !== "command") {
    const extra = Object.keys(step).filter((k) => !COMMON_KEYS.has(k) && !allowed[form].includes(k));
    if (extra.length > 0)
      throw modelError("invalid_script_step", `${where} is a ${form} step and cannot carry ${extra.map((k) => `"${k}"`).join(", ")}`);
  }
  if (form === "each" && !Array.isArray(step.do))
    throw modelError("invalid_script_step", `${where} is an each step and needs a "do" list of steps`);
  if (form === "call" && typeof step.call !== "string")
    throw modelError("invalid_script_step", `${where}: "call" names an action by its id`);
  if (step.as !== undefined && typeof step.as !== "string")
    throw modelError("invalid_script_step", `${where}: "as" is an identifier`);
  return form;
}
function resolve(value, context, keep = {}) {
  if (typeof value === "string") {
    if (keep.self && /\$\{\s*this[.}\s]/.test(value))
      return value;
    if (!value.includes("${"))
      return value;
    try {
      return substitutePlaceholders(value, context, keep.clock ? readsClock : undefined);
    } catch (error) {
      const whole = /^\$\{\s*params\.[^}]*\}$/.test(value.trim());
      if (whole && error instanceof ModelError && error.code === "unknown_reference")
        return ABSENT;
      throw error;
    }
  }
  if (Array.isArray(value)) {
    return value.map((v) => {
      const r = resolve(v, context, keep);
      return r === ABSENT ? null : r;
    });
  }
  if (isMapping5(value)) {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      const r = resolve(v, context, keep);
      if (r !== ABSENT)
        out[k] = r;
    }
    return out;
  }
  return value ?? null;
}
function resolved(value, context, keep = {}) {
  const r = resolve(value, context, keep);
  return r === ABSENT ? null : r;
}
async function runProcedure(procedure, params, host) {
  if (!isMapping5(procedure) || !Array.isArray(procedure.commands)) {
    throw modelError("invalid_script_step", "a procedure holds a list of commands");
  }
  const context = { params: params ?? {} };
  const state = { last: null };
  await runSteps(procedure.commands, context, host, state, "commands");
  if (procedure.result !== undefined)
    return resolved(procedure.result, context);
  return state.last;
}
async function runSteps(steps, context, host, state, where) {
  for (let i = 0;i < steps.length; i++) {
    const at = `${where}[${i}]`;
    const form = formOf(steps[i], at);
    const step = steps[i];
    if (step.when !== undefined && !matchValueFilter(context, step.when))
      continue;
    let result;
    switch (form) {
      case "command": {
        const command = { ...step };
        delete command.as;
        delete command.when;
        if (command.input !== undefined)
          command.input = resolved(command.input, context, { clock: true });
        if (command.filters !== undefined)
          command.filters = resolved(command.filters, context, { self: true, clock: true });
        result = await host.runCommand(command);
        break;
      }
      case "call": {
        if (!host.call)
          throw modelError("unknown_action", `${at} calls "${String(step.call)}", and the host of this procedure calls no action`);
        result = await host.call(step.call, step.with === undefined ? {} : resolved(step.with, context, { clock: true }));
        break;
      }
      case "each": {
        const entries = resolved(step.each, context);
        if (!Array.isArray(entries))
          throw modelError("invalid_script_step", `${at}: "each" gives ${JSON.stringify(entries)}, not an array`);
        for (const entry of entries) {
          const local = { ...context };
          if (typeof step.as === "string")
            local[step.as] = entry;
          await runSteps(step.do, local, host, state, `${at}.do`);
        }
        continue;
      }
      case "fail": {
        const message = resolved(step.fail, context);
        throw modelError("procedure_failed", typeof message === "string" ? message : JSON.stringify(message));
      }
    }
    state.last = result;
    if (typeof step.as === "string")
      context[step.as] = result;
  }
}
function resolveClockPlaceholders(command) {
  const form = resolveCommandForm(command);
  const onlyClock = (content) => !readsClock(content);
  if (form.filters !== undefined)
    form.filters = substitutePlaceholders(form.filters, {}, onlyClock);
  if (form.input !== undefined && !isModelSchema(form.schema)) {
    form.input = substitutePlaceholders(form.input, {}, onlyClock);
  }
  return form;
}
// ../../../node_modules/@scfloworg/core/dist/logging.js
var LEVEL_ORDER = { debug: 0, info: 1, warn: 2, error: 3 };
function createLogger(write, initialLevel = "info") {
  const logger = {
    level: initialLevel,
    log(level, message, context) {
      if (LEVEL_ORDER[level] < LEVEL_ORDER[logger.level])
        return;
      write(level, message, context);
    }
  };
  return logger;
}
var noopLogger = createLogger(() => {}, "error");
// ../../../packages/document-runtime-core/facets.ts
function flattenFacets(row, namespaces) {
  const out = { ...row };
  for (const namespace of namespaces) {
    const values = row[namespace];
    if (!values || typeof values !== "object" || Array.isArray(values))
      continue;
    for (const [key, value] of Object.entries(values))
      out[`${namespace}.${key}`] = value;
  }
  return out;
}

// ../../../packages/document-runtime-core/refusals.ts
var RULES = {
  flow_route_source: "a flow that leaves a route travels on that route and reaches an actor",
  flow_route_destination: "a flow that reaches a route travels on that route and leaves an actor",
  route_stops_hold_flow_source: "the actor that a flow on a route leaves must be a stop of that route",
  route_stops_hold_flow_destination: "the actor that a flow on a route reaches must be a stop of that route",
  route_item_domain: "the domain of the item it carries must be among the domains of the type of its route",
  flow_item_type_domain: "the domain of the item it carries must be the domain of its flow type",
  route_flow_type_domain: "the domain of its flow type must be among the domains of the type of its route",
  held_item_domain: "the domain of the item must be among the domains of the type of its holder",
  transformation_line_holder: "its held item must be held by the holder of its transformation, or, for a route, by an actor of one of its stops",
  flow_same_item: "the two held items of a flow must carry the same item",
  flow_distinct_holders: "a flow must link two different holders; what happens inside one is a transformation"
};
var NAMED = ["scflow.actor", "scflow.actor_type", "scflow.item", "scflow.item_type", "scflow.scope", "scflow.flow_type", "scflow.route", "scflow.route_type", "scflow.transformation", "scflow.transformation_type", "scflow.location", "graph.flow_graph"];
var LINKED = ["scflow.flow", "scflow.held_item", "scflow.route_stop", "scflow.transformation_line"];
var UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g;
var kindOf = (schema) => schema.slice(schema.lastIndexOf(".") + 1).replaceAll("_", " ");
var textOf = (name) => {
  if (typeof name === "string")
    return name;
  const map = name && typeof name === "object" ? name : {};
  return map.en || Object.values(map)[0] || "";
};
var keyOf2 = (value) => typeof value === "string" ? value : value && typeof value === "object" && typeof value.id === "string" ? value.id : undefined;
function namer(read) {
  const rowOf = async (schema, id) => (await read(schema, id).catch(() => []))[0];
  const nameOf = async (schema, value) => {
    const id = keyOf2(value);
    const name = id ? textOf((await rowOf(schema, id))?.name) : "";
    return name ? `"${name}"` : "…";
  };
  const holderName = async (value) => {
    const actor = await nameOf("scflow.actor", value);
    return actor === "…" ? nameOf("scflow.route", value) : actor;
  };
  const linked = async (schema, row) => {
    const heldOf = async (value) => {
      const id = keyOf2(value);
      return id ? await rowOf("scflow.held_item", id) : undefined;
    };
    if (schema === "scflow.flow") {
      const [from, to] = [await heldOf(row.from_held_item), await heldOf(row.to_held_item)];
      const details = [
        ...keyOf2(row.type) ? [`flow type ${await nameOf("scflow.flow_type", row.type)}`] : [],
        ...keyOf2(from?.item) ? [`item ${await nameOf("scflow.item", from?.item)}`] : [],
        ...keyOf2(row.route) ? [`route ${await nameOf("scflow.route", row.route)}`] : []
      ];
      return `the flow from ${await holderName(from?.holder)} to ${await holderName(to?.holder)}${details.length ? ` (${details.join(", ")})` : ""}`;
    }
    if (schema === "scflow.held_item")
      return `the item ${await nameOf("scflow.item", row.item)} held by ${await holderName(row.holder)}`;
    if (schema === "scflow.route_stop")
      return `the stop of route ${await nameOf("scflow.route", row.route)} at ${await nameOf("scflow.actor", row.actor)}`;
    if (schema === "scflow.transformation_line")
      return `a line of transformation ${await nameOf("scflow.transformation", row.transformation)}`;
    return `a ${kindOf(schema)}`;
  };
  const instance = async (schema, id) => {
    const row = await rowOf(schema, id);
    if (!row)
      return `a ${kindOf(schema)}`;
    const name = textOf(row.name);
    return name ? `${kindOf(schema)} "${name}"` : linked(schema, row);
  };
  const words = async (text) => {
    const labels = new Map;
    for (const id of new Set(text.match(UUID) ?? [])) {
      for (const schema of [...NAMED, ...LINKED]) {
        const row = await rowOf(schema, id);
        if (!row)
          continue;
        const name = textOf(row.name);
        labels.set(id, name || await linked(schema, row));
        break;
      }
    }
    return text.replace(UUID, (id) => labels.get(id) ?? "…");
  };
  return { instance, words };
}
function shownValue(value) {
  if (typeof value === "string")
    return `"${value}"`;
  const text = value && typeof value === "object" && !Array.isArray(value) ? textOf(value) : "";
  return text ? `"${text}"` : JSON.stringify(value);
}
function stepText(step, index) {
  const params = Object.entries(step.params).map(([key, value]) => `${key} ${shownValue(value)}`).join(", ");
  return `Step ${index + 1} (${step.action}${params ? `: ${params}` : ""})`;
}
async function violationText(violation, message, names) {
  const subject = await names.instance(violation.schema, violation.key);
  const own = RULES[violation.rule];
  if (own)
    return `${subject} breaks the rule "${violation.rule}": ${own}`;
  if (violation.rule === "name_scope")
    return `the name of ${subject} is already used by another ${kindOf(violation.schema)} in the same place`;
  const reason = new RegExp(`breaks the rule "${violation.rule}": (.*?)(?: \\(and \\d+ more\\))?$`, "s").exec(message)?.[1];
  const same = /has the same (.*)$/.exec(reason ?? "")?.[1];
  const why = same ? `another ${kindOf(violation.schema)} already has the same ${same}` : reason;
  return `${subject} breaks the rule "${violation.rule}"${why ? `: ${await names.words(why)}` : ""}`;
}
async function explainRefusal(error, steps, read, failed) {
  const e = error && typeof error === "object" ? error : {};
  const message = error instanceof Error ? error.message : typeof e.message === "string" ? e.message : String(error);
  const names = namer(read);
  const violations = e.details?.violations ?? [];
  let index = failed;
  for (const violation of violations) {
    if (index !== undefined)
      break;
    const found = steps.findIndex((step) => step.result === violation.key || step.params.id === violation.key);
    if (found >= 0)
      index = found;
  }
  const reasons = violations.length ? (await Promise.all(violations.slice(0, 3).map((violation) => violationText(violation, message, names)))).join("; ") + (violations.length > 3 ? ` (and ${violations.length - 3} more)` : "") : await names.words(message);
  const subject = index === undefined ? `The batch is refused when it is checked, after its ${steps.length} step(s)` : `${await names.words(stepText(steps[index], index))} is refused`;
  const explained = new Error(`${subject}: ${reasons.replace(/\.$/, "")}. Nothing was created or changed: the whole batch is undone.`, { cause: error });
  return Object.assign(explained, { code: e.code, details: e.details });
}

// ../../../packages/document-runtime-core/spreadsheetScope.ts
var inNamespace = (qualified, namespaces) => {
  const dot = qualified.indexOf(".");
  return dot > 0 && namespaces.has(qualified.slice(0, dot));
};
var schemaOf = (sheet, qualify) => sheet.schema ?? qualify(sheet.name);
function keepSheet(sheet, namespaces, qualify) {
  if (namespaces.size === 0)
    return sheet;
  if (inNamespace(schemaOf(sheet, qualify), namespaces))
    return null;
  const columns = sheet.columns.filter((column) => !inNamespace(column, namespaces));
  if (columns.length === sheet.columns.length)
    return sheet;
  const kept = new Set(columns);
  return { ...sheet, columns, rows: sheet.rows.map((row) => Object.fromEntries(Object.entries(row).filter(([column]) => kept.has(column)))) };
}
function keepSheets(sheets, namespaces, qualify) {
  return sheets.flatMap((sheet) => keepSheet(sheet, namespaces, qualify) ?? []);
}
function keepExported(result, namespaces, qualify) {
  if (namespaces.size === 0)
    return result;
  return {
    ...result,
    sheets: keepSheets(result.sheets, namespaces, qualify),
    skipped: result.skipped.filter((entry) => !inNamespace(entry.schema, namespaces) && !(entry.property && inNamespace(entry.property, namespaces)))
  };
}

// ../../../node_modules/@scfloworg/spreadsheet/dist/model.js
async function loadContext(dataset) {
  const dump = JSON.parse(await dataset.dump("json"));
  const model = buildDatasetModel(Object.values(dump.model ?? {}));
  const info = await dataset.info();
  const languages = Array.isArray(info.languages) ? info.languages.filter((l) => typeof l === "string") : [];
  return { model, languages: languages.length > 0 ? languages : ["en"] };
}
function isSheetSchema(schema) {
  return !isEmbedded(schema) && schema.constraints.abstract !== true && schema.constraints.facet_of === undefined && schema.constraints.singleton !== true;
}
function sheetSchemas(model) {
  return [...model.schemas.values()].filter(isSheetSchema);
}
function keyOf3(schema) {
  if (hasNameScope(schema))
    return { kind: "name" };
  const groups = Array.isArray(schema.constraints.unique) ? schema.constraints.unique : [];
  if (groups.length > 0)
    return { kind: "group", name: groups[0].name, properties: groups[0].properties };
  const own = schema.properties.filter((p) => p.constraints.__generated !== true && p.constraints.is_array !== true && p.name !== "id" && !p.name.includes(".") && facetOfProperty(p) === undefined);
  return { kind: "values", properties: own.map((p) => p.name) };
}
function candidatesOf(model, target) {
  const names = [target.name];
  for (let i = 0;i < names.length; i++) {
    for (const s of model.schemas.values())
      if (s.extends === names[i] && !names.includes(s.name))
        names.push(s.name);
  }
  return names.map((n) => model.schemas.get(n)).filter(isSheetSchema);
}
function familyOf2(model, schema) {
  let current = schema;
  while (current.extends) {
    const parent = model.schemas.get(current.extends);
    if (!parent || !hasNameScope(parent))
      break;
    current = parent;
  }
  return current.name;
}
function shareNames(model, candidates) {
  return candidates.every(hasNameScope) && new Set(candidates.map((c) => familyOf2(model, c))).size === 1;
}
var shortName = (qualified) => qualified.slice(qualified.indexOf(".") + 1);
function sheetNames(schemas) {
  const count = new Map;
  for (const s of schemas)
    count.set(shortName(s.name), (count.get(shortName(s.name)) ?? 0) + 1);
  return new Map(schemas.map((s) => [s.name, (count.get(shortName(s.name)) ?? 0) > 1 ? s.name : shortName(s.name)]));
}
async function loadIndex(dataset, model) {
  const { resolvers, impl } = createQueryReader(model, (command) => dataset.query(command));
  return loadNamedInstances(impl, "", resolvers);
}

// ../../../node_modules/@scfloworg/spreadsheet/dist/types.js
class SpreadsheetError extends Error {
  code;
  constructor(code, message) {
    super(message);
    this.code = code;
    this.name = "SpreadsheetError";
  }
}

// ../../../node_modules/@scfloworg/spreadsheet/dist/catalog.js
var LABEL_SEPARATOR = " | ";
function normalizeLabel(text) {
  const parts = text.split("|").map((p) => p.trim());
  while (parts.length > 0 && parts[parts.length - 1] === "")
    parts.pop();
  return parts.join(LABEL_SEPARATOR);
}

class Catalog {
  model;
  languages;
  named;
  unnamed = new Map;
  version = 0;
  cache = new Map;
  cacheVersion = 0;
  constructor(model, languages, named) {
    this.model = model;
    this.languages = languages;
    this.named = named;
  }
  changed() {
    this.version += 1;
  }
  addUnnamed(entity) {
    this.unnamed.set(entity.key, entity);
    this.changed();
  }
  schemaOf(key) {
    return this.named.get(key)?.schema ?? this.unnamed.get(key)?.schema;
  }
  text(property, value, trail) {
    if (value === null || value === undefined || value === "")
      return "";
    if (typeof value === "object" && !Array.isArray(value)) {
      const map = value;
      for (const language of this.languages)
        if (typeof map[language] === "string" && map[language] !== "")
          return map[language];
      return Object.values(map).find((t) => typeof t === "string" && t !== "") ?? "";
    }
    const target = this.model.schemas.get(property.type);
    if (target && typeof value === "string")
      return this.referenceIn(value, candidatesOf(this.model, target), trail);
    return String(value);
  }
  labelOf(key, trail = []) {
    if (this.cacheVersion !== this.version) {
      this.cache.clear();
      this.cacheVersion = this.version;
    }
    const known = this.cache.get(key);
    if (known !== undefined)
      return known;
    const entity = this.unnamed.get(key);
    if (!entity || trail.includes(key))
      return key;
    const schema = this.model.schemas.get(entity.schema);
    const properties = keyOf3(schema).kind === "name" ? [] : keyOf3(schema).properties;
    const parts = properties.map((name) => {
      const property = schema.properties.find((p) => p.name === name);
      return this.text(property, entity.values[name], [...trail, key]);
    });
    while (parts.length > 0 && parts[parts.length - 1] === "")
      parts.pop();
    const label = parts.join(LABEL_SEPARATOR);
    this.cache.set(key, label);
    return label;
  }
  reference(key, trail = []) {
    if (this.named.has(key))
      return referenceOfIn(this.named, key, this.languages).reference;
    return this.labelOf(key, trail);
  }
  referenceIn(key, candidates, trail = []) {
    const text = this.reference(key, trail);
    if (candidates.length < 2 || shareNames(this.model, candidates))
      return text;
    const schema = this.schemaOf(key);
    const short = candidates.filter((c) => shortName(c.name) === shortName(schema)).length > 1 ? schema : shortName(schema);
    return `${short}: ${text}`;
  }
  describe(key) {
    const named = this.named.get(key);
    return named ? qualifiedName(named, this.named, this.languages) : this.labelOf(key);
  }
  resolve(text, candidates) {
    let pool = candidates;
    let wanted = text.trim();
    if (candidates.length > 1) {
      const prefix = /^([^:]+):\s*([\s\S]*)$/.exec(wanted);
      const chosen = prefix ? candidates.filter((c) => c.name === prefix[1].trim() || shortName(c.name) === prefix[1].trim()) : [];
      if (prefix && chosen.length === 1) {
        pool = chosen;
        wanted = prefix[2].trim();
      }
    }
    const names = new Set(pool.map((c) => c.name));
    for (const schema of this.model.schemas.values()) {
      if (schema.constraints.singleton === true && schema.extends != null && names.has(schema.extends))
        names.add(schema.name);
    }
    if (isUuid(wanted)) {
      const schema = this.schemaOf(wanted);
      if (schema !== undefined && names.has(schema))
        return { key: wanted, schema };
    }
    const found = [];
    for (const i of matchReference(this.named, wanted, (n) => names.has(n.schema))) {
      found.push({ key: i.key, schema: i.schema, text: qualifiedName(i, this.named, this.languages) });
    }
    const normalized = normalizeLabel(wanted);
    for (const entity of this.unnamed.values()) {
      if (names.has(entity.schema) && normalizeLabel(this.labelOf(entity.key)) === normalized)
        found.push({ key: entity.key, schema: entity.schema, text: this.labelOf(entity.key) });
    }
    const what = pool.length === 1 ? ` of "${pool[0].name}"` : "";
    if (found.length === 0)
      throw new SpreadsheetError("unresolved_reference", `"${text}" designates no instance${what}`);
    if (found.length > 1) {
      const list = found.map((f) => pool.length > 1 ? `${shortName(f.schema)}: ${f.text}` : f.text).sort();
      throw new SpreadsheetError("ambiguous_reference", `"${text}" designates ${found.length} instances${what}: ${list.map((c) => `"${c}"`).join(", ")}; give more of the qualified name`);
    }
    return { key: found[0].key, schema: found[0].schema };
  }
}
async function loadCatalog(dataset, model, languages) {
  const catalog = new Catalog(model, languages, await loadIndex(dataset, model));
  const stored = new Map;
  for (const schema of sheetSchemas(model)) {
    const instances = (await dataset.query({ query: schema.name })).after;
    stored.set(schema.name, instances);
    const key = keyOf3(schema);
    if (key.kind === "name")
      continue;
    for (const instance of instances) {
      catalog.unnamed.set(instance.id, { key: instance.id, schema: schema.name, values: Object.fromEntries(key.properties.map((p) => [p, instance[p]])) });
    }
  }
  catalog.changed();
  return { catalog, stored };
}

// ../../../node_modules/@scfloworg/spreadsheet/dist/cells.js
var DEFAULT_SEPARATOR = ";";
var isBlank = (cell) => cell === null || cell === undefined || typeof cell === "string" && cell.trim() === "";
function formatList(values, separator, what) {
  if (values.length === 0)
    return null;
  const texts = values.map((v) => String(v));
  const clash = texts.find((t) => t.includes(separator));
  if (clash !== undefined) {
    throw new SpreadsheetError("separator_in_value", `${what}: the value ${JSON.stringify(clash)} contains the list separator ${JSON.stringify(separator)}; choose another separator`);
  }
  return texts.join(separator.endsWith(" ") ? separator : `${separator} `);
}
function splitList(cell, separator) {
  if (isBlank(cell))
    return [];
  return String(cell).split(separator).map((part) => part.trim()).filter((part) => part !== "");
}
function parseScalar(cell, base) {
  if (base === "string")
    return { value: typeof cell === "string" ? cell : String(cell) };
  if (base === "boolean") {
    if (typeof cell === "boolean")
      return { value: cell };
    const text = String(cell).trim().toLowerCase();
    if (text === "true")
      return { value: true };
    if (text === "false")
      return { value: false };
    return { error: `${JSON.stringify(cell)} is not a boolean (true or false)` };
  }
  const number = typeof cell === "number" ? cell : typeof cell === "string" && cell.trim() !== "" ? Number(cell.trim()) : Number.NaN;
  if (!Number.isFinite(number))
    return { error: `${JSON.stringify(cell)} is not a number` };
  if (base === "integer" && !Number.isInteger(number))
    return { error: `${JSON.stringify(cell)} is not an integer` };
  return { value: number };
}
function sameValue2(a, b) {
  if (Array.isArray(a) && Array.isArray(b))
    return a.length === b.length && a.every((v, i) => sameValue2(v, b[i]));
  if (a !== null && b !== null && typeof a === "object" && typeof b === "object" && !Array.isArray(a) && !Array.isArray(b)) {
    const x = Object.entries(a);
    const y = b;
    return x.length === Object.keys(y).length && x.every(([k, v]) => sameValue2(v, y[k]));
  }
  return a === b;
}

// ../../../node_modules/@scfloworg/spreadsheet/dist/layout.js
var LANGUAGE_PATTERN = "^[a-z]{2}(-[A-Z]{2})?$";
var localizedHeader = (property, language) => `${property} (${language})`;
function layoutOf(model, schema, languages) {
  const ctx = { resolveSchema: (n) => model.schemas.get(n), resolveScalarType: (n) => model.scalarTypes.get(n) };
  const skipped = [];
  const skip = (property, reason) => skipped.push({ schema: schema.name, property, reason });
  const columns = [];
  const properties = [...schema.properties].sort((a, b) => Number(b.name === "name") - Number(a.name === "name"));
  for (const property of properties) {
    if (property.constraints.__generated === true || property.name === "id")
      continue;
    if (typeof property.constraints.chain_root === "string")
      continue;
    const facet = facetOfProperty(property);
    const base = { property, ...facet !== undefined ? { facet } : {} };
    let resolved;
    try {
      resolved = resolveType(property.type, ctx);
    } catch {
      skip(property.name, `its type "${property.type}" is unknown`);
      continue;
    }
    if (resolved.kind === "relation") {
      const target = resolved.schema;
      const candidates = candidatesOf(model, target);
      if (isEmbedded(target))
        skip(property.name, `it holds "${target.name}" instances nested in the entity, which a cell cannot hold`);
      else if (candidates.length === 0)
        skip(property.name, `"${target.name}" has no instance a sheet can hold`);
      else
        columns.push({ ...base, header: property.name, kind: "relation", target, candidates });
      continue;
    }
    if (resolved.kind === "map") {
      if (resolved.key.constraints.pattern === LANGUAGE_PATTERN && resolved.value.base === "string") {
        for (const language of languages)
          columns.push({ ...base, header: localizedHeader(property.name, language), kind: "localized", language });
      } else
        skip(property.name, "it is a map that is not a text by language");
      continue;
    }
    const list = property.constraints.is_array === true;
    columns.push({ ...base, header: property.name, kind: list ? "list" : "text", base: resolved.base });
  }
  return { schema, columns, skipped };
}
function splitQualified(name) {
  const dot = name.indexOf(".");
  return { namespace: name.slice(0, dot), short: name.slice(dot + 1) };
}

// ../../../node_modules/@scfloworg/spreadsheet/dist/export.js
function readValue(instance, spec) {
  if (spec.facet === undefined)
    return instance[spec.property.name];
  const { namespace, short } = splitQualified(spec.property.name);
  const nested = instance[namespace];
  if (nested !== null && typeof nested === "object" && !Array.isArray(nested))
    return nested[short];
  return instance[spec.property.name];
}
function cellOf(instance, spec, catalog, separator, where) {
  const value = readValue(instance, spec);
  if (value === undefined || value === null)
    return null;
  switch (spec.kind) {
    case "relation":
      return typeof value === "string" && value !== "" ? catalog.referenceIn(value, spec.candidates ?? []) : null;
    case "localized": {
      const text = value[spec.language];
      return typeof text === "string" && text !== "" ? text : null;
    }
    case "list":
      return Array.isArray(value) ? formatList(value, separator, `${where}, column "${spec.header}"`) : null;
    default:
      return typeof value === "string" ? value === "" ? null : value : value;
  }
}
async function exportSheets(dataset, options = {}) {
  const { model, languages } = await loadContext(dataset);
  const separator = options.listSeparator ?? DEFAULT_SEPARATOR;
  const { catalog, stored } = await loadCatalog(dataset, model, languages);
  const all = catalog.named;
  const skipped = [];
  let schemas = sheetSchemas(model);
  const titles = sheetNames(schemas);
  if (options.schemas) {
    const wanted = options.schemas;
    for (const name of wanted) {
      if (!schemas.some((s) => s.name === name || shortName(s.name) === name)) {
        throw new SpreadsheetError("unknown_sheet", `no schema "${name}" has a sheet: ${schemas.map((s) => titles.get(s.name)).join(", ")}`);
      }
    }
    schemas = schemas.filter((s) => wanted.includes(s.name) || wanted.includes(shortName(s.name)));
  }
  const sheets = [];
  for (const schema of schemas) {
    const layout = layoutOf(model, schema, languages);
    skipped.push(...layout.skipped);
    const instances = stored.get(schema.name);
    const rows = instances.filter((instance) => keyOf3(schema).kind !== "name" || all.get(instance.id)?.schema === schema.name).map((instance) => ({ instance, sort: keyOf3(schema).kind === "name" ? qualifiedName(all.get(instance.id), all, languages) : catalog.labelOf(instance.id) })).sort((a, b) => a.sort < b.sort ? -1 : a.sort > b.sort ? 1 : 0).map(({ instance, sort }) => {
      const row = {};
      for (const spec of layout.columns)
        row[spec.header] = cellOf(instance, spec, catalog, separator, `${titles.get(schema.name)} "${sort}"`);
      return row;
    });
    sheets.push({ name: titles.get(schema.name), schema: schema.name, columns: layout.columns.map((c) => c.header), rows });
  }
  return { sheets, languages, skipped };
}
// ../../../node_modules/@scfloworg/spreadsheet/dist/params.js
function signatureOf(dataset, id) {
  if (id === undefined)
    return;
  const action = dataset.actions().find((a) => a.id === id);
  if (!action || action.kind === "read")
    return;
  let parameters = action.parameters;
  if (typeof parameters === "string") {
    try {
      parameters = JSON.parse(parameters);
    } catch {
      parameters = undefined;
    }
  }
  const schema = parameters ?? {};
  return { id, properties: schema.properties ?? {}, required: Array.isArray(schema.required) ? schema.required : [] };
}
function crudAction(schema, operation) {
  const crud = schema.constraints.crud;
  const value = crud?.[operation];
  if (value === "none")
    return;
  if (typeof value === "string" && value !== "generated")
    return value;
  const { namespace, short } = splitQualified(schema.name);
  return `${namespace}/${operation}_${short}`;
}
var createActionOf = (schema) => crudAction(schema, "create");
var updateActionOf = (schema) => crudAction(schema, "update");
var typeMatches = (type, value) => {
  switch (type) {
    case "string":
      return typeof value === "string";
    case "number":
      return typeof value === "number";
    case "integer":
      return typeof value === "number" && Number.isInteger(value);
    case "boolean":
      return typeof value === "boolean";
    case "null":
      return value === null;
    case "array":
      return Array.isArray(value);
    case "object":
      return value !== null && typeof value === "object" && !Array.isArray(value);
    default:
      return true;
  }
};
function violationOf(schema, value) {
  if (!schema || typeof schema !== "object")
    return null;
  if (typeof schema.ref === "string")
    return null;
  if (Array.isArray(schema.anyOf)) {
    const reasons = schema.anyOf.map((s) => violationOf(s, value));
    return reasons.some((r) => r === null) ? null : reasons[0];
  }
  const types = schema.type === undefined ? undefined : Array.isArray(schema.type) ? schema.type : [schema.type];
  if (types && !types.some((t) => typeMatches(t, value)))
    return `it must be ${types.join(" or ")}`;
  if (Array.isArray(schema.enum) && !schema.enum.includes(value))
    return `it must be one of ${schema.enum.map((v) => JSON.stringify(v)).join(", ")}`;
  if (typeof value === "string" && typeof schema.pattern === "string" && !new RegExp(schema.pattern).test(value))
    return `it must not be empty`;
  if (typeof value === "number") {
    if (typeof schema.minimum === "number" && value < schema.minimum)
      return `it must be at least ${schema.minimum}`;
    if (typeof schema.maximum === "number" && value > schema.maximum)
      return `it must be at most ${schema.maximum}`;
  }
  if (Array.isArray(value) && schema.items) {
    for (const item of value) {
      const reason = violationOf(schema.items, item);
      if (reason !== null)
        return reason;
    }
  }
  if (value !== null && typeof value === "object" && !Array.isArray(value)) {
    const entries = Object.entries(value);
    if (typeof schema.minProperties === "number" && entries.length < schema.minProperties)
      return `it needs at least ${schema.minProperties} value`;
    if (schema.additionalProperties && typeof schema.additionalProperties === "object") {
      for (const [, v] of entries) {
        const reason = violationOf(schema.additionalProperties, v);
        if (reason !== null)
          return reason;
      }
    }
  }
  return null;
}

// ../../../node_modules/@scfloworg/spreadsheet/dist/import.js
class Ref {
  key;
  constructor(key) {
    this.key = key;
  }
}
var TEMPORARY = "planned:";
var isTemporary = (key) => key.startsWith(TEMPORARY);
var codeOf = (error) => error?.code ?? "action_failed";
var messageOf = (error) => error instanceof Error ? error.message : String(error);
var stringOf = (cell) => typeof cell === "string" ? cell : String(cell);
async function importSheets(dataset, sheets, options = {}) {
  if (options.dryRun === true && options.transaction === "caller") {
    throw new SpreadsheetError("dry_run_needs_own_transaction", 'a dry run rolls its transaction back, so it needs `transaction: "own"`');
  }
  const separator = options.listSeparator ?? DEFAULT_SEPARATOR;
  const { model, languages } = await loadContext(dataset);
  const { catalog, stored } = await loadCatalog(dataset, model, languages);
  const all = catalog.named;
  const schemas = sheetSchemas(model);
  const titles = sheetNames(schemas);
  const errors = [];
  const plans = [];
  const instances = new Map;
  const instancesOf = async (schema) => {
    let found = instances.get(schema.name);
    if (!found) {
      found = new Map((stored.get(schema.name) ?? []).map((i) => [i.id, i]));
      instances.set(schema.name, found);
    }
    return found;
  };
  for (const sheet of sheets) {
    const wanted = sheet.schema ?? sheet.name;
    const exact = schemas.filter((s) => s.name === wanted);
    const matches = exact.length > 0 ? exact : schemas.filter((s) => shortName(s.name) === wanted);
    const fail = (code, message) => {
      errors.push({ sheet: sheet.name, code, message });
    };
    let sheetError;
    const sheetRefuse = (code, message) => {
      fail(code, message);
      sheetError ??= { sheet: sheet.name, code, message };
    };
    let layout;
    const headers = new Map;
    if (matches.length === 0)
      sheetRefuse("unknown_sheet", `no schema "${wanted}" is referred to by name; the sheets are ${schemas.map((s) => titles.get(s.name)).join(", ")}`);
    else if (matches.length > 1)
      sheetRefuse("unknown_sheet", `"${wanted}" names several schemas: ${matches.map((s) => s.name).join(", ")}; use the qualified name`);
    else {
      layout = layoutOf(model, matches[0], languages);
      const byHeader = new Map(layout.columns.map((c) => [c.header, c]));
      const aliases = new Map(layout.columns.filter((c) => c.kind === "localized" && c.language === languages[0]).map((c) => [c.property.name, c]));
      for (const raw of sheet.columns) {
        const header = raw.trim();
        if (header === "")
          continue;
        const spec = byHeader.get(header) ?? aliases.get(header);
        if (!spec)
          sheetRefuse("unknown_column", `unknown column "${header}"; the columns of "${titles.get(matches[0].name)}" are ${layout.columns.map((c) => c.header).join(", ")}`);
        else if (headers.has(spec))
          sheetRefuse("duplicate_column", `the column "${spec.header}" is given twice`);
        else
          headers.set(spec, raw);
      }
      const key = keyOf3(matches[0]);
      const present = new Set([...headers.keys()].map((c) => c.property.name));
      if (key.kind === "name" && !present.has("name"))
        sheetRefuse("missing_name", `the sheet has no column "name": rows are found by their name`);
      if (key.kind !== "name") {
        const absent = key.properties.filter((name) => !present.has(name));
        if (absent.length > 0)
          sheetRefuse("missing_key", `the sheet has no column ${absent.map((n) => `"${n}"`).join(", ")}: a row of "${titles.get(matches[0].name)}" is found by ${key.kind === "group" ? `the group "${key.name}"` : "all its values"}`);
      }
    }
    for (const [index, row] of sheet.rows.entries()) {
      if (Object.values(row).every(isBlank))
        continue;
      const plan = {
        title: sheet.name,
        schema: matches[0] ?? { name: wanted },
        layout,
        line: index + 2,
        row,
        headers,
        problems: sheetError ? [{ code: sheetError.code, message: `the sheet is refused: ${sheetError.message}` }] : [],
        nameTexts: [],
        creating: false,
        cells: [],
        relations: new Map,
        dependencies: [],
        deferred: new Set,
        changes: [],
        status: "refused",
        ops: [],
        late: []
      };
      plans.push(plan);
    }
  }
  const live = () => plans.filter((p) => p.problems.length === 0);
  const refuse = (plan, code, message) => plan.problems.push({ code, message });
  for (const plan of live()) {
    const localized = new Map;
    const localizedSpec = new Map;
    for (const [spec, header] of plan.headers) {
      const cell = plan.row[header] ?? null;
      const blank = isBlank(cell);
      const where = `column "${spec.header}"`;
      if (spec.kind === "localized") {
        const map = localized.get(spec.property.name) ?? {};
        map[spec.language] = blank ? null : stringOf(cell).trim() === "" ? null : spec.property.name === "name" ? stringOf(cell).trim() : stringOf(cell);
        localized.set(spec.property.name, map);
        localizedSpec.set(spec.property.name, spec);
        continue;
      }
      if (blank) {
        plan.cells.push({ spec, blank: true });
        continue;
      }
      if (spec.kind === "relation") {
        plan.cells.push({ spec, blank: false, value: stringOf(cell).trim() });
      } else if (spec.kind === "list") {
        const values = [];
        for (const part of splitList(cell, separator)) {
          const parsed = parseScalar(part, spec.base ?? "string");
          if ("error" in parsed)
            refuse(plan, "invalid_value", `${where}: ${parsed.error}`);
          else
            values.push(parsed.value);
        }
        plan.cells.push({ spec, blank: false, value: values });
      } else {
        const parsed = parseScalar(spec.property.name === "name" ? stringOf(cell).trim() : cell, spec.base ?? "string");
        if ("error" in parsed)
          refuse(plan, "invalid_value", `${where}: ${parsed.error}`);
        else
          plan.cells.push({ spec, blank: false, value: parsed.value });
      }
    }
    for (const [property, map] of localized) {
      const spec = localizedSpec.get(property);
      plan.cells.push({ spec, blank: Object.values(map).every((t) => t === null), value: map });
    }
    if (keyOf3(plan.schema).kind !== "name")
      continue;
    const name = plan.cells.find((c) => c.spec.property.name === "name");
    if (!name || name.blank) {
      refuse(plan, "missing_name", `the name is empty: a row is found by its name`);
      continue;
    }
    if (name.spec.kind === "localized") {
      const map = name.value;
      plan.nameTexts = Object.values(map).filter((t) => t !== null);
      plan.name = Object.fromEntries(Object.entries(map).filter((e) => e[1] !== null));
    } else {
      plan.nameTexts = [name.value];
      plan.name = name.value;
    }
    const slash = plan.nameTexts.find((t) => t.includes("/"));
    if (slash !== undefined)
      refuse(plan, "invalid_value", `the name ${JSON.stringify(slash)} contains "/", which separates the parts of a qualified name`);
  }
  const plannedBy = new Map;
  let counter = 0;
  const scopeOf = (plan) => {
    for (const relation of nameScopeOf(plan.schema)) {
      const cell = plan.cells.find((c) => c.spec.property.name === relation);
      if (!cell || cell.blank || cell.spec.target === undefined)
        continue;
      return { key: catalog.resolve(cell.value, cell.spec.candidates ?? []).key, specified: true };
    }
    return { key: null, specified: false };
  };
  const keyValues = (plan, key) => {
    const values = {};
    for (const property of key.properties) {
      const cell = plan.cells.find((c) => c.spec.property.name === property);
      if (!cell || cell.blank)
        values[property] = null;
      else if (cell.spec.kind === "relation")
        values[property] = catalog.resolve(cell.value, cell.spec.candidates ?? []).key;
      else if (cell.spec.kind === "localized")
        values[property] = Object.fromEntries(Object.entries(cell.value).filter((e) => e[1] !== null));
      else
        values[property] = cell.value;
    }
    return values;
  };
  const sameKey = (stored, wanted) => {
    const empty = (v) => v === null || v === undefined || v === "" || typeof v === "object" && Object.keys(v).length === 0;
    if (empty(stored) || empty(wanted))
      return empty(stored) && empty(wanted);
    return sameValue2(stored, wanted);
  };
  const taken = new Set;
  const placeKeyed = async (plan, key) => {
    const wanted = keyValues(plan, key);
    const matches = [...(await instancesOf(plan.schema)).values()].filter((i) => key.properties.every((p) => sameKey(i[p], wanted[p])));
    plan.keyValues = wanted;
    if (key.kind === "values") {
      const next = matches.find((m) => !taken.has(m.id));
      if (next) {
        taken.add(next.id);
        plan.key = next.id;
        plan.existing = next;
        return;
      }
    } else {
      const earlier = [...plannedBy.values()].find((p) => p.schema.name === plan.schema.name && key.properties.every((n) => sameKey(p.keyValues?.[n], wanted[n])));
      if (earlier) {
        plan.problems.push({ code: "duplicate_row", message: `it is the same entity as line ${earlier.line} of "${earlier.title}"` });
        return;
      }
      if (matches.length > 1) {
        plan.problems.push({ code: "ambiguous_reference", message: `${matches.length} existing entities have these values of "${key.name}": it cannot tell which one the row is` });
        return;
      }
      if (matches.length === 1) {
        plan.key = matches[0].id;
        plan.existing = matches[0];
        return;
      }
    }
    const temporary = `${TEMPORARY}${++counter}`;
    catalog.addUnnamed({ key: temporary, schema: plan.schema.name, values: wanted });
    plannedBy.set(temporary, plan);
    plan.key = temporary;
    plan.creating = true;
  };
  const place = async (plan) => {
    const entityKey = keyOf3(plan.schema);
    if (entityKey.kind !== "name")
      return placeKeyed(plan, entityKey);
    const scope = scopeOf(plan);
    const family = familyOf2(model, plan.schema);
    const found = [...all.values()].filter((i) => i.family === family && i.names.some((t) => plan.nameTexts.includes(t)) && (!scope.specified || i.scope === scope.key));
    if (found.length > 1) {
      const candidates = found.map((i) => qualifiedName(i, all, languages)).sort();
      plan.problems.push({ code: "ambiguous_reference", message: `the name matches ${found.length} entities: ${candidates.map((c) => `"${c}"`).join(", ")}; give the scope` });
      return;
    }
    if (found.length === 1) {
      const entity = found[0];
      const earlier = plannedBy.get(entity.key);
      if (earlier) {
        plan.problems.push({ code: "duplicate_row", message: `it is the same entity as line ${earlier.line} of "${earlier.title}"` });
        return;
      }
      if (entity.schema !== plan.schema.name) {
        plan.problems.push({ code: "duplicate_row", message: `its name is used by a "${shortName(entity.schema)}", which is of the same family` });
        return;
      }
      plan.key = entity.key;
      plan.existing = (await instancesOf(plan.schema)).get(entity.key);
      return;
    }
    const key = `${TEMPORARY}${++counter}`;
    const node = { schema: plan.schema.name, key, family, names: plan.nameTexts, name: plan.name, scope: scope.key, imported: false };
    all.set(key, node);
    catalog.changed();
    plannedBy.set(key, plan);
    plan.key = key;
    plan.creating = true;
  };
  let pending = live();
  const last = new Map;
  for (let progress = true;progress && pending.length > 0; ) {
    progress = false;
    for (const plan of [...pending]) {
      try {
        await place(plan);
        pending = pending.filter((p) => p !== plan);
        progress = true;
      } catch (error) {
        last.set(plan, error);
      }
    }
  }
  for (const plan of pending)
    refuse(plan, codeOf(last.get(plan)), messageOf(last.get(plan)));
  for (const plan of live()) {
    const entityKey = keyOf3(plan.schema);
    const scope = new Set(entityKey.kind === "name" ? nameScopeOf(plan.schema) : entityKey.properties);
    for (const cell of plan.cells) {
      if (cell.spec.kind !== "relation")
        continue;
      const property = cell.spec.property.name;
      if (cell.blank) {
        plan.relations.set(property, null);
        continue;
      }
      try {
        const key = catalog.resolve(cell.value, cell.spec.candidates ?? []).key;
        plan.relations.set(property, key);
        const target = plannedBy.get(key);
        if (target)
          plan.dependencies.push({ target, property, hard: cell.spec.property.constraints.mandatory === true || scope.has(property) });
      } catch (error) {
        refuse(plan, codeOf(error), `column "${cell.spec.header}": ${messageOf(error)}`);
      }
    }
  }
  const order = [];
  const state = new Map;
  const describe = (plan) => plan.key !== undefined ? catalog.describe(plan.key) : plan.nameTexts[0] ?? "?";
  const visit = (plan, path) => {
    state.set(plan, 1);
    for (const dependency of [...plan.dependencies].sort((a, b) => Number(b.hard) - Number(a.hard))) {
      const target = dependency.target;
      if (target.problems.length > 0)
        continue;
      const seen = state.get(target);
      if (seen === 2)
        continue;
      if (seen === 1) {
        if (!dependency.hard) {
          plan.deferred.add(dependency.property);
          continue;
        }
        const cycle = [...path, plan].slice([...path, plan].indexOf(target));
        const text = [...cycle, target].map(describe).join(" → ");
        for (const member of cycle)
          refuse(member, "dependency_cycle", `mandatory references form a cycle: ${text}`);
        continue;
      }
      visit(target, [...path, plan]);
    }
    state.set(plan, 2);
    order.push(plan);
  };
  for (const plan of live())
    if (!state.has(plan))
      visit(plan, []);
  const signatures = new Map;
  const signature = (id) => {
    if (id !== undefined && !signatures.has(id))
      signatures.set(id, signatureOf(dataset, id));
    return id === undefined ? undefined : signatures.get(id);
  };
  const argument = (key) => isTemporary(key) ? new Ref(key) : key;
  for (const plan of order.filter((p) => p.problems.length === 0)) {
    buildOps(plan);
    if (plan.problems.length > 0)
      continue;
    plan.status = plan.creating ? "create" : plan.changes.length > 0 ? "update" : "unchanged";
  }
  function buildOps(plan) {
    const main = new Map;
    const facets = new Map;
    const deferred = new Map;
    const write = (cell, value) => {
      const spec = cell.spec;
      const property = spec.property.name;
      if (spec.facet !== undefined) {
        const values = facets.get(spec.facet) ?? new Map;
        values.set(splitQualified(property).short, value);
        facets.set(spec.facet, values);
      } else if (spec.kind === "relation" && plan.deferred.has(property))
        deferred.set(property, value);
      else
        main.set(property, value);
      if (!plan.changes.includes(property))
        plan.changes.push(property);
    };
    for (const cell of plan.cells) {
      const spec = cell.spec;
      const property = spec.property.name;
      const current = plan.existing ? readValue(plan.existing, spec) : undefined;
      let value;
      if (spec.kind === "relation") {
        const key = plan.relations.get(property) ?? null;
        if (plan.creating)
          value = key === null ? undefined : argument(key);
        else if (key === null)
          value = current === null || current === undefined ? undefined : null;
        else
          value = key === current ? undefined : argument(key);
      } else if (spec.kind === "localized") {
        const map = cell.value;
        if (plan.creating) {
          const given = Object.fromEntries(Object.entries(map).filter((e) => e[1] !== null));
          value = Object.keys(given).length > 0 ? given : undefined;
        } else {
          const merged = { ...current ?? {} };
          for (const [language, text] of Object.entries(map)) {
            if (text !== null)
              merged[language] = text;
            else if (property !== "name")
              delete merged[language];
          }
          value = sameValue2(merged, current ?? {}) ? undefined : merged;
        }
      } else if (spec.kind === "list") {
        const list = cell.blank ? [] : cell.value;
        const normalise = (v) => Array.isArray(v) && spec.property.constraints.is_set === true ? [...v].sort() : v;
        value = plan.creating ? list.length > 0 ? list : undefined : sameValue2(normalise(list), normalise(current ?? [])) ? undefined : list;
      } else {
        const next = cell.blank ? null : cell.value;
        if (plan.creating)
          value = cell.blank ? undefined : next;
        else if (cell.blank)
          value = current === null || current === undefined || current === "" ? undefined : null;
        else
          value = sameValue2(next, current ?? null) ? undefined : next;
      }
      if (value === undefined)
        continue;
      if (!plan.creating && value === null && spec.property.constraints.mandatory === true) {
        refuse(plan, "invalid_value", `column "${spec.header}": "${property}" is mandatory and cannot be emptied`);
        continue;
      }
      write(cell, value);
    }
    const create = plan.creating ? signature(createActionOf(plan.schema)) : undefined;
    const update = signature(updateActionOf(plan.schema));
    const target = plan.creating ? create : update;
    const verb = plan.creating ? "create" : "update";
    if ((plan.creating || main.size > 0) && !target) {
      refuse(plan, "no_action", `the model has no action to ${verb} "${shortName(plan.schema.name)}": its crud does not offer one`);
      return;
    }
    const checkParams = (id, params, who) => {
      for (const [name, value] of params) {
        if (!(name in id.properties)) {
          refuse(plan, "not_writable", `"${name}" cannot be written by ${id.id}${who}`);
          continue;
        }
        const reason = violationOf(id.properties[name], value);
        if (reason !== null)
          refuse(plan, "invalid_value", `"${name}": ${reason}`);
      }
    };
    if (target && (plan.creating || main.size > 0)) {
      checkParams(target, main, "");
      if (plan.creating) {
        for (const required of target.required) {
          if (!main.has(required) && !deferred.has(required))
            refuse(plan, "missing_required", `"${required}" is required to create "${shortName(plan.schema.name)}": give a value in the column "${required}"`);
        }
      }
    }
    if (plan.problems.length > 0)
      return;
    if (target && (plan.creating || main.size > 0)) {
      plan.ops.push({ plan, action: target.id, params: plan.creating ? Object.fromEntries(main) : { id: plan.key, ...Object.fromEntries(main) } });
    }
    for (const [facet, values] of facets) {
      const schema = model.schemas.get(facet);
      const action = signature(updateActionOf(schema));
      if (!action) {
        refuse(plan, "no_action", `the model has no action to update the facet "${facet}"`);
        return;
      }
      checkParams(action, values, "");
      if (plan.problems.length > 0)
        return;
      plan.ops.push({ plan, action: action.id, params: { id: argument(plan.key), ...Object.fromEntries(values) } });
    }
    if (deferred.size > 0) {
      const action = update ?? signature(updateActionOf(plan.schema));
      if (!action) {
        refuse(plan, "no_action", `the model has no action to update "${shortName(plan.schema.name)}", which a cycle of references needs`);
        return;
      }
      checkParams(action, deferred, "");
      if (plan.problems.length > 0)
        return;
      plan.late.push({ plan, action: action.id, params: { id: argument(plan.key), ...Object.fromEntries(deferred) } });
    }
  }
  const report = (extra = {}) => {
    const rows = plans.map((plan) => {
      const reason = plan.problems.map((p) => p.message).join("; ");
      const entry = {
        sheet: plan.title,
        line: plan.line,
        name: plan.key !== undefined ? describe(plan) : plan.nameTexts[0] ?? "",
        status: plan.problems.length > 0 ? "refused" : plan.status
      };
      if (plan.problems.length > 0) {
        entry.reason = reason;
        entry.code = plan.problems[0].code;
      } else if (plan.status === "update")
        entry.changes = [...plan.changes];
      return entry;
    });
    const count = (status) => rows.filter((r) => r.status === status).length;
    const titlesInOrder = [...new Set([...order.filter((p) => p.ops.length > 0).map((p) => p.title), ...plans.map((p) => p.title)])];
    const refused = count("refused");
    return {
      ok: refused === 0 && count("not_run") === 0 && errors.length === 0,
      dryRun: options.dryRun === true,
      applied: false,
      created: count("create"),
      updated: count("update"),
      unchanged: count("unchanged"),
      refused,
      rows,
      errors,
      order: titlesInOrder,
      ...extra
    };
  };
  if (plans.some((p) => p.problems.length > 0) || errors.length > 0)
    return report();
  const ops = [...order.flatMap((p) => p.ops), ...order.flatMap((p) => p.late)];
  if (ops.length === 0)
    return report();
  const own = options.transaction !== "caller";
  if (own)
    await dataset.begin(options.label ?? "Import sheets");
  const rollback = async () => {
    if (!own)
      return;
    try {
      await dataset.rollback();
    } catch {}
  };
  const idOf = (key) => {
    const created = plannedBy.get(key)?.createdId;
    if (created !== undefined)
      return created;
    const named = all.get(key);
    if (named)
      return qualifiedName(named, all, languages);
    throw new SpreadsheetError("no_id", `the action that created "${catalog.describe(key)}" returned no id, which a later row needs`);
  };
  let done = 0;
  try {
    for (const op of ops) {
      const params = Object.fromEntries(Object.entries(op.params).map(([name, value]) => [name, value instanceof Ref ? idOf(value.key) : value]));
      const outcome = await dataset.run(op.action, params);
      const result = outcome.result;
      if (op.plan.creating && op.plan.createdId === undefined && result !== null && typeof result === "object" && typeof result.id === "string")
        op.plan.createdId = result.id;
      done += 1;
    }
  } catch (error) {
    const failed = ops[done].plan;
    failed.problems.push({ code: codeOf(error), message: messageOf(error) });
    for (const plan of order)
      if (plan !== failed && plan.problems.length === 0 && order.indexOf(plan) > order.indexOf(failed) && (plan.ops.length > 0 || plan.late.length > 0))
        plan.status = "not_run";
    await rollback();
    return report();
  }
  if (!own)
    return report({ applied: true });
  try {
    const prepared = await dataset.prepare();
    if (options.dryRun === true) {
      await rollback();
      return report();
    }
    await dataset.commit();
    return report({ applied: true, delta: prepared?.delta });
  } catch (error) {
    await rollback();
    const violations = error.details?.violations ?? [];
    let matched = 0;
    for (const violation of violations) {
      const plan = plans.find((p) => p.key === violation.key || p.createdId === violation.key);
      if (!plan)
        continue;
      plan.problems.push({ code: codeOf(error), message: `it breaks the rule "${violation.rule}" of "${shortName(violation.schema)}"` });
      matched += 1;
    }
    if (matched === 0)
      errors.push({ code: codeOf(error), message: messageOf(error) });
    return report();
  }
}
// ../../../node_modules/@scfloworg/actions/dist/errors.js
class ActionError extends Error {
  code;
  constructor(code, message) {
    super(message ?? code);
    this.name = "ActionError";
    this.code = code;
  }
}
function actionError(code, message) {
  return new ActionError(code, message);
}
function errorCodeOf(error) {
  if (error !== null && typeof error === "object") {
    const { code, message } = error;
    if (typeof code === "string")
      return code;
    if (typeof message === "string")
      return message;
  }
  return String(error);
}
// ../../../node_modules/@scfloworg/actions/dist/json.js
function canonicalJson3(value) {
  return write(value) ?? "null";
}
function write(value) {
  if (value === null)
    return "null";
  if (typeof value === "object" && typeof value.toJSON === "function") {
    return write(value.toJSON());
  }
  switch (typeof value) {
    case "string":
    case "number":
    case "boolean":
      return JSON.stringify(value);
    case "bigint":
      throw new TypeError("canonicalJson: a bigint has no JSON form");
    case "object": {
      if (Array.isArray(value))
        return `[${value.map((entry) => write(entry) ?? "null").join(",")}]`;
      const record = value;
      const members = Object.keys(record).sort().flatMap((key) => {
        const text = write(record[key]);
        return text === undefined ? [] : [`${JSON.stringify(key)}:${text}`];
      });
      return `{${members.join(",")}}`;
    }
    default:
      return;
  }
}
function copyJson(value) {
  return value === undefined ? value : JSON.parse(JSON.stringify(value));
}
// ../../../node_modules/@scfloworg/actions/dist/parameters.js
var import__2020 = __toESM(require__2020(), 1);
var collecting = null;
var ajv = new import__2020.Ajv2020({
  allErrors: true,
  useDefaults: true,
  strictSchema: true,
  strictTypes: false,
  strictTuples: false,
  strictRequired: false,
  validateFormats: false
});
ajv.addKeyword({
  keyword: "ref",
  schemaType: "string",
  errors: false,
  validate(schema, data, _parentSchema, context) {
    if (collecting && typeof data === "string" && context && context.parentData !== undefined) {
      collecting.push({
        schema,
        value: data,
        parent: context.parentData,
        property: context.parentDataProperty
      });
    }
    return true;
  }
});
var compiled = new WeakMap;
var NO_PARAMETERS = Object.freeze({ type: "object", properties: Object.freeze({}) });
function parametersSchema(definition) {
  const { parameters } = definition;
  if (parameters === undefined)
    return NO_PARAMETERS;
  let schema = parameters;
  if (typeof parameters === "string") {
    try {
      schema = JSON.parse(parameters);
    } catch (error) {
      throw actionError("constraint_violation", `${definition.id}: parameters are not JSON: ${error.message}`);
    }
  }
  if (schema === null || typeof schema !== "object" || Array.isArray(schema) || schema.type !== "object") {
    throw actionError("constraint_violation", `${definition.id}: parameters must be a JSON Schema of type object`);
  }
  return schema;
}
function compileParameters(id, schema) {
  const known = compiled.get(schema);
  if (known)
    return known;
  let validate;
  try {
    validate = ajv.compile(schema);
  } catch (error) {
    throw actionError("constraint_violation", `${id}: parameters are not a valid JSON Schema: ${error.message}`);
  }
  compiled.set(schema, validate);
  return validate;
}
async function validateParameters(definition, params, resolveRef, validate = compileParameters(definition.id, parametersSchema(definition))) {
  const data = params === undefined ? {} : copyJson(params);
  const sites = [];
  collecting = sites;
  let valid;
  try {
    valid = validate(data);
  } finally {
    collecting = null;
  }
  if (!valid) {
    throw actionError("invalid_parameters", `${definition.id}: ${ajv.errorsText(validate.errors, { dataVar: "parameters" })}`);
  }
  if (resolveRef) {
    const done = new Map;
    for (const site of sites) {
      const properties = done.get(site.parent) ?? new Set;
      if (properties.has(site.property))
        continue;
      properties.add(site.property);
      done.set(site.parent, properties);
      site.parent[site.property] = await resolveKey(definition.id, site, resolveRef);
    }
  }
  return data;
}
async function resolveKey(id, site, resolveRef) {
  let matches;
  try {
    matches = await resolveRef(site.schema, site.value);
  } catch (error) {
    throw actionError("invalid_parameters", `${id}: ${error.message}`);
  }
  if (matches.id !== null)
    return matches.id;
  if (matches.names.length === 1)
    return matches.names[0];
  const count = matches.names.length === 0 ? "no" : "several";
  throw actionError("invalid_parameters", `${id}: "${site.value}" names ${count} instance of ${site.schema}`);
}
// ../../../node_modules/@scfloworg/actions/dist/registry.js
var ACTION_ID = /^[A-Za-z_][A-Za-z0-9_]*\/[A-Za-z_][A-Za-z0-9_]*$/;
var refusedEntries = new WeakMap;
function entryOfRefusal(error) {
  return error !== null && typeof error === "object" ? refusedEntries.get(error) : undefined;
}
function givenParameters(params) {
  try {
    return canonicalJson3(params === undefined ? {} : params);
  } catch {
    return JSON.stringify(String(params));
  }
}
function createActionRegistry() {
  const actions = new Map;
  function refuse(error, action, parameters, steps) {
    const entry = {
      action,
      parameters,
      steps,
      outcome: "refused",
      error: errorCodeOf(error)
    };
    if (error !== null && typeof error === "object")
      refusedEntries.set(error, entry);
    throw error;
  }
  async function execute(id, params, host) {
    const registered = actions.get(id);
    if (!registered)
      throw actionError("unknown_action", `no action ${id}`);
    const steps = [];
    let checked;
    try {
      checked = await validateParameters(registered.action, params, host.resolveRef, registered.validate);
    } catch (error) {
      refuse(error, id, givenParameters(params), steps);
    }
    const parameters = canonicalJson3(checked);
    const trace = {
      action: id,
      command(command, result) {
        steps.push({ command: copyJson(command), result: canonicalJson3(result) });
      },
      async call(calledId, calledParams) {
        try {
          const outcome = await execute(calledId, calledParams, host);
          steps.push({ call: outcome.entry });
          return outcome.result;
        } catch (error) {
          const entry = entryOfRefusal(error);
          if (entry)
            steps.push({ call: entry });
          throw error;
        }
      }
    };
    const context = host.context ? host.context(trace) : trace;
    let result;
    try {
      result = await registered.action.run(checked, context);
    } catch (error) {
      refuse(error, id, parameters, steps);
    }
    const entry = result === undefined ? { action: id, parameters, steps, outcome: "done" } : { action: id, parameters, steps, outcome: "done", result: canonicalJson3(result) };
    return { result, entry };
  }
  return {
    register(action) {
      if (typeof action.id !== "string" || !ACTION_ID.test(action.id)) {
        throw actionError("constraint_violation", `"${action.id}" is not a namespace, a slash and a name`);
      }
      if (actions.has(action.id))
        throw actionError("duplicate_name", `action ${action.id} is already registered`);
      const validate = compileParameters(action.id, parametersSchema(action));
      actions.set(action.id, { action, validate });
    },
    get: (id) => actions.get(id)?.action,
    list: () => [...actions.values()].map((registered) => registered.action),
    async run(id, params, host = {}) {
      try {
        const outcome = await execute(id, params, host);
        host.onEntry?.(outcome.entry);
        return outcome;
      } catch (error) {
        const entry = entryOfRefusal(error);
        if (entry)
          host.onEntry?.(entry);
        throw error;
      }
    }
  };
}
// ../../../node_modules/@scfloworg/actions/dist/batch.js
var STEP_KEYS = new Set(["call", "with", "as"]);
// ../../../node_modules/@scfloworg/module/dist/code.js
var isRecord = (value) => typeof value === "object" && value !== null && !Array.isArray(value);
var isBodies = (value) => isRecord(value) && Object.values(value).every((body) => typeof body === "function");
var isTexts = (value) => isRecord(value) && Object.values(value).every((body) => typeof body === "string");
function checkModuleCode(manifest, bundle) {
  const key = manifest.name;
  const actions = new Map;
  const migrations = new Map;
  const skills = new Map;
  const docs = new Map;
  let guidelines = null;
  if (bundle !== null) {
    const code = bundle.default;
    if (!isRecord(code) || !isRecord(code.manifest) || !isBodies(code.actions) || !isBodies(code.migrations) || code.skills !== undefined && !isTexts(code.skills) || code.guidelines !== undefined && typeof code.guidelines !== "string" || code.docs !== undefined && !isTexts(code.docs)) {
      throw modelError("constraint_violation", `the bundle of "${key}" must export by default the result of defineModule`);
    }
    const definition = code;
    const inlined = definition.manifest;
    if (inlined.name !== key || inlined.version !== manifest.version) {
      throw modelError("constraint_violation", `the bundle of "${key}" ${manifest.version} holds the module "${String(inlined.name)}" ` + `${String(inlined.version)}: build it again`);
    }
    const declared = new Set(manifest.actions.map((action) => action.id));
    for (const [name, body] of Object.entries(definition.actions)) {
      const id = `${manifest.namespace}/${name}`;
      if (!declared.has(id))
        throw modelError("constraint_violation", `the bundle of "${key}" has code for "${id}", which it does not declare`);
      actions.set(id, body);
    }
    const versions = new Set(manifest.migrations.filter(isRecord).map((migration) => migration.to));
    for (const [version, body] of Object.entries(definition.migrations)) {
      if (!versions.has(version)) {
        throw modelError("constraint_violation", `the bundle of "${key}" has a migration to ${version}, which the manifest does not declare`);
      }
      migrations.set(version, body);
    }
    const declaredSkills = new Set((manifest.skills ?? []).map((skill) => skill.id));
    for (const [name, body] of Object.entries(definition.skills ?? {})) {
      const id = `${manifest.namespace}/${name}`;
      if (!declaredSkills.has(id))
        throw modelError("constraint_violation", `the bundle of "${key}" has a body for the skill "${id}", which it does not declare`);
      skills.set(id, body);
    }
    for (const id of declaredSkills) {
      if (!skills.has(id))
        throw modelError("constraint_violation", `skill "${id}" of "${key}" has no body in the code: give its file under skills in defineModule`);
    }
    guidelines = definition.guidelines ?? null;
    if (guidelines === null !== (manifest.guidelines === undefined)) {
      throw modelError("constraint_violation", guidelines === null ? `the guidelines of "${key}" have no body in the code: give their file under guidelines in defineModule` : `the bundle of "${key}" has guidelines, which it does not declare`);
    }
    const declaredDocs = new Set((manifest.docs ?? []).map((topic) => topic.file));
    for (const [file, body] of Object.entries(definition.docs ?? {})) {
      if (!declaredDocs.has(file))
        throw modelError("constraint_violation", `the bundle of "${key}" has a body for the file "${file}", which no topic of its docs names`);
      docs.set(file, body);
    }
    for (const file of declaredDocs) {
      if (!docs.has(file))
        throw modelError("constraint_violation", `the topic file "${file}" of "${key}" has no body in the code: give it under docs in defineModule`);
    }
  }
  for (const action of manifest.actions) {
    const id = action.id;
    const hasBody = action.body !== undefined && action.body !== null && action.body !== "";
    if (!hasBody && !actions.has(id))
      throw modelError("constraint_violation", `action "${id}" of "${key}" has no procedure and no code`);
  }
  return { actions, migrations, skills, guidelines, docs };
}

// ../../../node_modules/@scfloworg/environment/dist/catalogue.js
function createCatalogue(load) {
  const installed = new Map;
  function add(module) {
    const { manifest } = module;
    const key = manifest.name;
    const form = canonical(manifest);
    if (key === MCL_CORE_KEY)
      throw modelError("duplicate_name", `"${MCL_CORE_KEY}" is embedded in the engine and is not installed`);
    if (isLocalModule(key))
      throw modelError("constraint_violation", `"${key}" is a local module, which no catalogue holds`);
    const existing = installed.get(key);
    if (existing) {
      if (canonical(existing.manifest) === form)
        return existing;
      throw modelError("duplicate_name", `"${key}" ${existing.version} is installed: an environment holds one version of a module, ` + `so ${manifest.version}${manifest.version === existing.version ? " with another content" : ""} needs a new environment`);
    }
    for (const other of installed.values()) {
      if (other.manifest.namespace === manifest.namespace)
        throw modelError("namespace_conflict", `"${key}" and "${other.key}" both declare the namespace "${manifest.namespace}"`);
    }
    const entry = Object.freeze({
      key,
      version: manifest.version,
      manifest,
      actions: module.actions,
      migrations: module.migrations,
      skills: module.skills,
      guidelines: module.guidelines,
      docs: module.docs
    });
    installed.set(key, entry);
    return entry;
  }
  return {
    install(module) {
      const manifest = validateModuleManifest(module.manifest);
      const { actions, migrations, skills, guidelines, docs } = checkModuleCode(manifest, { default: module });
      const loaders = new Map([...skills].map(([id, body]) => [id, async () => body]));
      const docLoaders = new Map([...docs].map(([file, body]) => [file, async () => body]));
      const guidelinesLoader = guidelines === null ? null : async () => guidelines;
      return add({ manifest, actions, migrations, skills: loaders, guidelines: guidelinesLoader, docs: docLoaders });
    },
    load: async (path) => add(await load(path)),
    get: (key) => installed.get(key),
    list: () => [...installed.values()]
  };
}
function canonical(value) {
  if (Array.isArray(value))
    return `[${value.map((item) => item === undefined ? "null" : canonical(item)).join(",")}]`;
  if (value !== null && typeof value === "object") {
    const record = value;
    const entries = Object.keys(record).sort().filter((key) => record[key] !== undefined).map((key) => `${JSON.stringify(key)}:${canonical(record[key])}`);
    return `{${entries.join(",")}}`;
  }
  return JSON.stringify(value);
}

// ../../../node_modules/@scfloworg/docs/dist/errors.js
class DocsError extends Error {
  code;
  constructor(code, message) {
    super(message ?? code);
    this.name = "DocsError";
    this.code = code;
  }
}
function docsError(code, message) {
  return new DocsError(code, message);
}

// ../../../node_modules/@scfloworg/docs/dist/topic.js
var TOPIC_KINDS = ["tutorial", "how-to", "reference", "explanation"];
var AUDIENCES = ["user", "plugin-dev", "model-dev"];
var DEFAULT_LOCALE = "en";
var TOPIC_ID = /^[A-Za-z0-9_-]+\/[A-Za-z0-9_.-]+(\/[A-Za-z0-9_.-]+)*$/;
var LOCALE = /^[a-z]{2,3}(-[A-Za-z0-9]+)*$/;
function isTopicId(id) {
  return typeof id === "string" && TOPIC_ID.test(id);
}
function strings(value, field, where) {
  if (value === undefined || value === null)
    return [];
  if (!Array.isArray(value) || value.some((item) => typeof item !== "string" || item === ""))
    throw docsError("invalid_topic", `${where}: "${field}" must be a list of non-empty strings`);
  return [...new Set(value)];
}
function text(value, field, where) {
  if (typeof value !== "string" || value.trim() === "")
    throw docsError("invalid_topic", `${where}: "${field}" is required`);
  return value.trim();
}
function validateTopic(value, where = "topic") {
  if (typeof value !== "object" || value === null || Array.isArray(value))
    throw docsError("invalid_topic", `${where}: a topic is a mapping`);
  const raw = value;
  const id = raw.id;
  if (!isTopicId(id))
    throw docsError("invalid_topic", `${where}: "id" must be "namespace/name", got ${JSON.stringify(id)}`);
  const here = `${where} "${id}"`;
  const kind = raw.kind;
  if (!TOPIC_KINDS.includes(kind))
    throw docsError("invalid_topic", `${here}: "kind" must be one of ${TOPIC_KINDS.join(", ")}`);
  const audience = raw.audience;
  if (!AUDIENCES.includes(audience))
    throw docsError("invalid_topic", `${here}: "audience" must be one of ${AUDIENCES.join(", ")}`);
  const locale = raw.locale === undefined ? DEFAULT_LOCALE : raw.locale;
  if (typeof locale !== "string" || !LOCALE.test(locale))
    throw docsError("invalid_topic", `${here}: "locale" must be a language tag such as "en" or "fr-CA"`);
  if (raw.generated !== undefined && typeof raw.generated !== "boolean")
    throw docsError("invalid_topic", `${here}: "generated" must be true or false`);
  return Object.freeze({
    id,
    title: text(raw.title, "title", here),
    summary: text(raw.summary, "summary", here),
    kind,
    audience,
    locale,
    context: Object.freeze(strings(raw.context, "context", here)),
    uses: Object.freeze(strings(raw.uses, "uses", here)),
    generated: raw.generated === true
  });
}
// ../../../node_modules/@scfloworg/environment/dist/docs.js
var MODULE_DOCS_SOURCE = "modules";
function createModuleDocsSource(modules) {
  return {
    id: MODULE_DOCS_SOURCE,
    async list() {
      return modules.list().flatMap((installed) => (installed.manifest.docs ?? []).map((entry) => {
        const { file: _file, ...topic } = entry;
        return validateTopic(topic, `module "${installed.key}" topic`);
      }));
    },
    async read(topicId, locale = DEFAULT_LOCALE) {
      for (const installed of modules.list()) {
        const entry = (installed.manifest.docs ?? []).find((topic) => topic.id === topicId && topic.locale === locale);
        const loader = entry && installed.docs.get(entry.file);
        if (loader)
          return loader();
      }
      throw docsError("not_found", `no installed module offers the topic "${topicId}" in "${locale}"`);
    }
  };
}

// ../../../node_modules/@scfloworg/environment/dist/guidelines.js
function createGuidelinesCatalogue(modules) {
  function ordered() {
    const seen = new Set;
    const out = [];
    const visit = (installed) => {
      if (seen.has(installed.key))
        return;
      seen.add(installed.key);
      for (const { module } of installed.manifest.dependencies) {
        const dependency = modules.get(module);
        if (dependency)
          visit(dependency);
      }
      out.push(installed);
    };
    modules.list().forEach(visit);
    return out;
  }
  return {
    async load(keys) {
      const wanted = keys === undefined ? null : new Set(keys);
      const out = [];
      for (const installed of ordered()) {
        if (!installed.guidelines || wanted && !wanted.has(installed.key))
          continue;
        out.push(Object.freeze({ module: installed.key, instructions: await installed.guidelines() }));
      }
      return out;
    }
  };
}

// ../../../node_modules/@scfloworg/environment/dist/skills.js
function createSkillCatalogue(modules) {
  const entries = () => modules.list().flatMap((installed) => (installed.manifest.skills ?? []).map((skill) => Object.freeze({
    id: skill.id,
    module: installed.key,
    title: skill.title,
    description: skill.description,
    uses: Object.freeze([...skill.uses]),
    exposure: skill.exposure
  })));
  const get = (id) => entries().find((entry) => entry.id === id);
  return {
    list: entries,
    get,
    async load(id) {
      const entry = get(id);
      const loader = entry && modules.get(entry.module)?.skills.get(id);
      if (!entry || !loader)
        throw modelError("key_not_found", `no installed module offers the skill "${id}"`);
      return { skillId: id, title: entry.title, instructions: await loader() };
    }
  };
}

// ../../../node_modules/@scfloworg/environment/dist/environment.js
function createEnvironmentWith(options, load) {
  const engine = createEngine({ formats: options.formats });
  const session = engine.createActionSession();
  const modules = createCatalogue(load);
  const open = new Map;
  const opening = new Map;
  const datasets = {
    async create(create) {
      const manifests = closure(modules, create.modules);
      const locator = create.locator ?? await freeLocator(engine);
      await engine.initDataset(locator, create.name ?? "dataset", { modules: manifests, ...create.languages === undefined ? {} : { languages: [...create.languages] } });
      return openAt(locator);
    },
    open: (locator, options) => openAt(locator, options),
    async restore(locator, dump, format, options) {
      await engine.restoreDataset(locator, dump, format);
      return openAt(locator, options);
    },
    get: (locator) => open.get(locator),
    list: () => [...open.values()]
  };
  function openAt(locator, options = {}) {
    const known = open.get(locator);
    if (known)
      return Promise.resolve(known);
    const pending = opening.get(locator);
    if (pending)
      return pending;
    const run = readAndUpgrade(locator, options.readOnly === true).finally(() => opening.delete(locator));
    opening.set(locator, run);
    return run;
  }
  async function readAndUpgrade(locator, readOnly) {
    const read = async () => {
      const info = await session.queryDataset(locator);
      if (info === null)
        throw modelError("dataset_not_found", `no dataset at "${locator}"`);
      return moduleStates(modules, info);
    };
    let states = await read();
    const upgrades = [];
    if (!readOnly) {
      for (const state of states) {
        if (state.state !== "outdated" && state.state !== "changed")
          continue;
        const module = modules.get(state.module);
        const { from, to, migrations, changed } = await session.upgradeModule(locator, module.manifest, {
          migrate: (step) => runMigration(locator, module, step)
        });
        upgrades.push(Object.freeze({
          module: module.key,
          from,
          to,
          migrations: Object.freeze([...migrations]),
          changed
        }));
      }
      if (upgrades.length > 0)
        states = await read();
    }
    const dataset = openDataset(locator, states, upgrades, readOnly, await session.datasetModel(locator));
    open.set(locator, dataset);
    return dataset;
  }
  async function runMigration(locator, module, step) {
    const body = module.migrations.get(step.to);
    if (!body)
      return false;
    const reach = (target) => {
      if (target !== locator)
        throw modelError("dataset_not_found", `the migration of "${module.key}" to ${step.to} reaches only "${locator}", not "${target}"`);
    };
    const context = Object.freeze({
      locator,
      module: module.key,
      from: step.from,
      to: step.to,
      async runCommand(target, command) {
        reach(target);
        return session.runCommand(locator, command);
      },
      async runScript(target, script) {
        reach(target);
        return session.runScript(locator, script);
      }
    });
    await body(context, undefined);
    return true;
  }
  function openDataset(locator, initialStates, upgrades, openedReadOnly, initialModel) {
    let states = initialStates;
    let model = initialModel;
    const readOnly = openedReadOnly || states.some((state) => state.state !== "current" && state.state !== "local");
    let { registry, limits } = buildRegistry(modules, states, model);
    let queue = Promise.resolve();
    const inTurn = (task) => {
      const run = queue.then(task, task);
      queue = run.catch(() => {
        return;
      });
      return run;
    };
    let openTransaction = null;
    const requireTransaction = () => {
      if (openTransaction === null)
        throw modelError("no_transaction", `"${locator}" has no open transaction`);
      return openTransaction;
    };
    const limitOf = (id) => limits.get(id);
    const refResolverOf = (current) => current ? createRefResolver(current, (command) => session.runCommand(locator, command)) : undefined;
    let resolveRef = refResolverOf(model);
    const referenceWriterOf = (current) => current ? createReferenceOf(current, (command) => session.runCommand(locator, command)) : undefined;
    let referenceOf = referenceWriterOf(model);
    function contextOf(trace) {
      const limit = limitOf(trace.action);
      const reach = (target) => {
        if (target !== locator)
          throw modelError("dataset_not_found", `the action "${trace.action}" reaches only "${locator}", not "${target}"`);
      };
      const checkWrite = (command) => {
        if (model)
          checkActionWrite(model, limit.module, limit.writes, command);
      };
      return Object.freeze({
        locator,
        action: trace.action,
        async runCommand(target, command) {
          reach(target);
          checkWrite(command);
          const result = await session.runCommand(locator, resolveClockPlaceholders(command));
          trace.command(command, result);
          return result;
        },
        async runScript(target, script) {
          reach(target);
          script.commands.forEach(checkWrite);
          const result = await session.runScript(locator, script);
          trace.command(script, result);
          return result;
        },
        async resolveReference(schema, text) {
          const found = resolveRef ? await resolveRef(schema, text) : { id: null };
          if (found.id === null)
            throw modelError("unresolved_reference", `"${text}" designates no instance of "${schema}"`, { reference: text });
          return found.id;
        },
        async referenceOf(schema, key) {
          if (!referenceOf)
            return key;
          const languages = (await session.queryDataset(locator)).languages;
          return referenceOf(schema, key, Array.isArray(languages) ? languages : []);
        },
        async call(id, params) {
          const callee = limits.get(id);
          const dependencies = model?.set.module(limit.module)?.manifest.dependencies ?? [];
          if (!callee || callee.module !== limit.module && !dependencies.some((dependency) => dependency.module === callee.module))
            throw modelError("unknown_action", `"${trace.action}" cannot reach the action "${id}": it is not of its module or of a dependency`);
          return trace.call(id, params);
        }
      });
    }
    const host = {
      context: contextOf,
      get resolveRef() {
        return resolveRef;
      }
    };
    async function addModule(key) {
      if (readOnly)
        throw modelError("read_only_dataset", `"${locator}" is read only: no module can be added`);
      if (openTransaction !== null)
        throw modelError("transaction_open", `"${locator}" has an open transaction: no module can be added`);
      const added = await session.addModule(locator, closure(modules, [key]));
      if (added.length === 0)
        return added;
      const info = await session.queryDataset(locator);
      states = await moduleStates(modules, info);
      model = await session.datasetModel(locator);
      ({ registry, limits } = buildRegistry(modules, states, model));
      resolveRef = refResolverOf(model);
      referenceOf = referenceWriterOf(model);
      return added;
    }
    async function run(id, params) {
      const action = registry.get(id);
      if (!action)
        throw modelError("unknown_action", `no module of "${locator}" runs the action "${id}"`);
      if (action.kind === "read") {
        const { result, entry } = await registry.run(id, params, host);
        return { result, changed: false, delta: null, entry };
      }
      if (readOnly)
        throw modelError("read_only_dataset", `"${locator}" is open read only, so the action "${id}" cannot run: ${openedReadOnly ? "it was opened read only" : reasons(states)}`);
      if (openTransaction !== null) {
        try {
          const { result, entry } = await registry.run(id, params, host);
          return { result, changed: false, delta: null, entry };
        } catch (error) {
          await session.rollbackTransaction(locator, openTransaction);
          openTransaction = null;
          throw error;
        }
      }
      if (!await session.supportsTransactions(locator)) {
        const before = await dataVersions();
        const { result, entry } = await registry.run(id, params, host);
        return { result, changed: await dataVersions() !== before, delta: null, entry };
      }
      const tx = await session.beginTransaction(locator, limitOf(id).title);
      try {
        const { result, entry } = await registry.run(id, params, host);
        const { changed, delta } = await session.prepareTransaction(locator, tx);
        await session.commitTransaction(locator, tx);
        return { result, changed, delta, entry };
      } catch (error) {
        await session.rollbackTransaction(locator, tx);
        throw error;
      }
    }
    async function setLanguages(languages) {
      if (readOnly)
        throw modelError("read_only_dataset", `"${locator}" is open read only, so its languages cannot change`);
      const command = { update: "dataset", input: [{ languages: [...languages] }] };
      if (openTransaction !== null) {
        try {
          await session.runCommand(locator, command);
          return { changed: false, delta: null };
        } catch (error) {
          await session.rollbackTransaction(locator, openTransaction);
          openTransaction = null;
          throw error;
        }
      }
      if (!await session.supportsTransactions(locator)) {
        const before = await dataVersions();
        await session.runCommand(locator, command);
        return { changed: await dataVersions() !== before, delta: null };
      }
      const tx = await session.beginTransaction(locator, "Set languages");
      try {
        await session.runCommand(locator, command);
        const { changed, delta } = await session.prepareTransaction(locator, tx);
        await session.commitTransaction(locator, tx);
        return { changed, delta };
      } catch (error) {
        await session.rollbackTransaction(locator, tx);
        throw error;
      }
    }
    async function dataVersions() {
      const info = await session.queryDataset(locator);
      return `${info.data_major_version}.${info.data_minor_version}`;
    }
    function refuseWrite(command) {
      const { kind, schema } = resolveCommandForm(command);
      if (kind !== "query")
        throw modelError("write_outside_action", `a ${kind} of "${schema}" runs outside an action`);
    }
    const dataset = Object.freeze({
      locator,
      get modules() {
        return Object.freeze(states);
      },
      upgrades: Object.freeze(upgrades),
      readOnly,
      addModule: (key) => inTurn(() => addModule(key)),
      run: (id, params) => inTurn(() => run(id, params)),
      setLanguages: (languages) => inTurn(() => setLanguages(languages)),
      begin: (label) => inTurn(async () => {
        if (readOnly)
          throw modelError("read_only_dataset", `"${locator}" is read only: no transaction can open`);
        if (openTransaction !== null)
          throw modelError("transaction_open", `"${locator}" already has an open transaction`);
        openTransaction = await session.beginTransaction(locator, label);
      }),
      prepare: () => inTurn(async () => {
        const { changed, delta } = await session.prepareTransaction(locator, requireTransaction());
        return { changed, delta };
      }),
      commit: () => inTurn(async () => {
        await session.commitTransaction(locator, requireTransaction());
        openTransaction = null;
      }),
      rollback: () => inTurn(async () => {
        await session.rollbackTransaction(locator, requireTransaction());
        openTransaction = null;
      }),
      revert: (delta) => inTurn(async () => {
        requireTransaction();
        await session.revert(locator, delta);
      }),
      actions: () => registry.list(),
      deleteImpact: (schema, filters) => inTurn(() => session.deleteImpact(locator, schema, filters)),
      searchText: (query) => inTurn(() => session.searchText(locator, query)),
      query: (command) => inTurn(() => {
        refuseWrite(command);
        return session.runCommand(locator, command);
      }),
      info: () => inTurn(() => session.queryDataset(locator)),
      dump: (format) => inTurn(() => session.dumpDataset(locator, format)),
      close: () => inTurn(async () => {
        if (open.get(locator) === dataset)
          open.delete(locator);
        session.invalidate(locator);
      })
    });
    return dataset;
  }
  return Object.freeze({ formats: engine.formats, modules, skills: createSkillCatalogue(modules), guidelines: createGuidelinesCatalogue(modules), docs: createModuleDocsSource(modules), datasets });
}
function procedureOf(body) {
  return body !== null && typeof body === "object" && Array.isArray(body.commands) ? body : undefined;
}
function buildRegistry(modules, states, model) {
  const registry = createActionRegistry();
  const limits = new Map;
  if (!model)
    return { registry, limits };
  const canonicalWrites = (key, writes) => (Array.isArray(writes) ? writes : []).map((name) => model.set.requireSchema(name, key).key);
  for (const loaded of model.set.modules) {
    if (loaded.key === MCL_CORE_KEY)
      continue;
    const state = states.find((s) => s.module === loaded.key)?.state;
    const installed = states.some((s) => s.module === loaded.key && s.installed !== null) ? modules.get(loaded.key) : undefined;
    for (const declaration of loaded.actions.values()) {
      const id = declaration.id;
      const body = installed?.actions.get(id);
      const procedure = state === "missing" ? undefined : procedureOf(declaration.body);
      if (!body && !procedure)
        continue;
      const writes = canonicalWrites(loaded.key, declaration.writes);
      const kind = declaration.kind === "read" ? "read" : "action";
      const title = typeof declaration.title === "string" && declaration.title !== "" ? declaration.title : id;
      const parameters = declaration.parameters ?? procedure?.parameters;
      registry.register({
        id,
        title,
        description: typeof declaration.description === "string" ? declaration.description : undefined,
        kind,
        destructive: declaration.destructive === true,
        exposure: declaration.exposure === "hidden" ? "hidden" : "visible",
        writes,
        ...parameters === undefined || parameters === null || parameters === "" ? {} : { parameters: canonicalParameters(model, loaded.key, id, parameters) },
        run: (params, context) => body ? body(context, params) : runProcedure(procedure, params, {
          runCommand: (command) => context.runCommand(context.locator, command),
          call: (called, calledParams) => context.call(called, calledParams)
        })
      });
      limits.set(id, { module: loaded.key, writes: new Set(kind === "read" ? [] : writes), title });
    }
    if (state === "missing" || state === "ahead")
      continue;
    for (const generated of generatedActions(model, loaded)) {
      if (loaded.actions.has(generated.id))
        continue;
      registry.register(generated);
      limits.set(generated.id, {
        module: loaded.key,
        writes: new Set(generated.writes),
        title: generated.title
      });
    }
  }
  return { registry, limits };
}
function closure(modules, keys) {
  const ordered = [];
  const seen = new Set;
  const visit = (key, neededBy) => {
    if (key === MCL_CORE_KEY || seen.has(key))
      return;
    seen.add(key);
    const module = modules.get(key);
    if (!module)
      throw modelError("key_not_found", neededBy ? `"${neededBy}" depends on "${key}", which is not installed` : `"${key}" is not installed`);
    for (const dependency of module.manifest.dependencies)
      visit(dependency.module, key);
    ordered.push(module.manifest);
  };
  for (const key of keys)
    visit(key);
  return ordered;
}
async function freeLocator(engine) {
  const format = engine.formats[0];
  if (!format)
    throw modelError("unknown_persistent_format", "the environment has no format to create a dataset in");
  for (let n = 1;; n++) {
    const locator = `${format.name}:dataset-${n}`;
    if (await engine.queryDataset(locator) === null)
      return locator;
  }
}
async function moduleStates(modules, info) {
  const entries = Array.isArray(info.modules) ? info.modules : [];
  return Promise.all(entries.map(async (entry) => {
    const key = String(entry.module);
    const version = String(entry.version);
    const state = (name, installed) => Object.freeze({ module: key, version, installed, state: name });
    if (isLocalModule(key))
      return state("local", null);
    const installed = modules.get(key);
    if (!installed)
      return state("missing", null);
    const order = compareVersions2(installed.version, version);
    if (order > 0)
      return state("outdated", installed.version);
    if (order < 0)
      return state("ahead", installed.version);
    const digest = await moduleDigest(installed.manifest);
    return state(digest === entry.digest ? "current" : "changed", installed.version);
  }));
}
function reasons(states) {
  return states.filter((state) => state.state !== "current" && state.state !== "local").map((state) => `"${state.module}" ${state.version} is ${state.state}${state.installed ? ` (installed: ${state.installed})` : ""}`).join("; ");
}
function compareVersions2(a, b) {
  const [x, y] = [a, b].map((version) => version.split(".").map(Number));
  for (let i = 0;i < 3; i++)
    if (x[i] !== y[i])
      return x[i] - y[i];
  return 0;
}

// ../../../node_modules/@scfloworg/environment/dist/browser.js
function createEnvironment(options) {
  return createEnvironmentWith(options, async (path) => {
    throw modelError("constraint_violation", `Cannot load "${path}": this host has no file system, install the module`);
  });
}

// ../../../node_modules/@scfloworg/project-file/dist/index.js
var PROJECT_FORMAT = "scflow-project";
var PROJECT_FORMAT_VERSION = 1;
var DOCUMENT_SECTIONS = ["modules", "model", "data"];
var ENVELOPE_KEYS = ["format", "version", "type", "title"];
class ProjectFileError extends Error {
  code;
  constructor(code, message) {
    super(message);
    this.code = code;
    this.name = "ProjectFileError";
  }
}
function createProject(options) {
  return { type: options.type, title: options.title, sections: new Map, files: new Map };
}
function renderJson(value) {
  return `${JSON.stringify(value, null, 2)}
`;
}
function parseJson(text) {
  return JSON.parse(text.charCodeAt(0) === 65279 ? text.slice(1) : text);
}
function invalid(message) {
  return new ProjectFileError("invalid_project", message);
}
function checkEnvelope(value) {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    throw new ProjectFileError("not_a_project", "A project is a JSON object");
  }
  const envelope = value;
  if (envelope.format !== PROJECT_FORMAT) {
    throw new ProjectFileError("not_a_project", `The format is not "${PROJECT_FORMAT}"`);
  }
  if (envelope.version !== PROJECT_FORMAT_VERSION) {
    throw new ProjectFileError("unsupported_version", `Unknown format version: ${String(envelope.version)}`);
  }
  if (typeof envelope.type !== "string" || typeof envelope.title !== "string") {
    throw invalid("The envelope needs a type and a title");
  }
  return { type: envelope.type, title: envelope.title };
}
function migrated(key, value, options) {
  const declaration = options.sections?.get(key);
  if (declaration?.version === undefined)
    return value;
  const from = value?.version;
  if (typeof from !== "number" || from === declaration.version)
    return value;
  if (from > declaration.version || !declaration.migrate) {
    throw new ProjectFileError("unsupported_section_version", `Section "${key}" has version ${from}, and its owner "${declaration.owner}" writes ${declaration.version}`);
  }
  return declaration.migrate(value, from);
}
function orderedKeys(sections) {
  const first = DOCUMENT_SECTIONS.filter((key) => sections.has(key));
  const others = [...sections.keys()].filter((key) => !DOCUMENT_SECTIONS.includes(key));
  return [...first, ...others.sort((a, b) => a < b ? -1 : a > b ? 1 : 0)];
}
function envelopeEntries(project) {
  return [
    ["format", PROJECT_FORMAT],
    ["version", PROJECT_FORMAT_VERSION],
    ["type", project.type],
    ["title", project.title]
  ];
}
function renderSingle(project) {
  const sections = orderedKeys(project.sections).map((key) => [key, project.sections.get(key)]);
  return renderJson(Object.fromEntries([...envelopeEntries(project), ...sections]));
}
function readSingleFile(text, options = {}) {
  let parsed;
  try {
    parsed = parseJson(text);
  } catch (error) {
    throw invalid(`The project is not valid JSON: ${error.message}`);
  }
  const { type, title } = checkEnvelope(parsed);
  const entries = Object.entries(parsed).filter(([key]) => !ENVELOPE_KEYS.includes(key));
  const sections = new Map(entries);
  const origin = {
    single: { text, rendered: renderSingle({ type, title, sections }) },
    folder: new Map,
    paths: new Set
  };
  for (const [key, value] of entries)
    sections.set(key, migrated(key, value, options));
  return { type, title, sections, files: new Map, origin, shape: "single" };
}
function writeSingleFile(project) {
  const rendered = renderSingle(project);
  const single = project.origin?.single;
  return single && single.rendered === rendered ? single.text : rendered;
}

// ../../../node_modules/@scfloworg/format-js/dist/inMemory.js
function cloneValue(value) {
  return JSON.parse(JSON.stringify(value));
}
function createJsPersistenceInterfaceCore(name) {
  const datasets = new Map;
  const lockTails = new Map;
  function getState(rest) {
    const state = datasets.get(rest);
    if (!state)
      throw modelError("dataset_not_found", `no "${name}" dataset at "${rest}"`);
    return state;
  }
  async function resolveState(rest) {
    return datasets.get(rest) ?? null;
  }
  async function requireState(rest) {
    const state = await resolveState(rest);
    if (!state)
      throw modelError("dataset_not_found", `no "${name}" dataset at "${rest}"`);
    return state;
  }
  function getStore(state, schema) {
    let store = state.stores.get(schema);
    if (!store) {
      store = new Map;
      state.stores.set(schema, store);
    }
    return store;
  }
  return {
    name,
    supportsTransactions: true,
    async datasetExists(rest) {
      return await resolveState(rest) !== null;
    },
    async createDataset(rest, dsName) {
      if (datasets.has(rest)) {
        throw modelError("dataset_already_exists", `a "${name}" dataset already exists at "${rest}"`);
      }
      const now = new Date().toISOString();
      const info = {
        name: dsName,
        model_major_version: 0,
        model_minor_version: 0,
        data_major_version: 0,
        data_minor_version: 0,
        created_at: now,
        updated_at: now
      };
      datasets.set(rest, { info, stores: new Map });
      return cloneValue(info);
    },
    async getDataset(rest) {
      return cloneValue((await requireState(rest)).info);
    },
    async updateDataset(rest, patch) {
      const state = getState(rest);
      Object.assign(state.info, patch);
      return cloneValue(state.info);
    },
    async deleteDataset(rest) {
      getState(rest);
      datasets.delete(rest);
    },
    async getInstance(rest, schema, key) {
      const store = getStore(await requireState(rest), schema);
      const value = store.get(key);
      return value === undefined ? null : cloneValue(value);
    },
    async listInstances(rest, schema) {
      const store = getStore(await requireState(rest), schema);
      return [...store.values()].map(cloneValue);
    },
    async putInstance(rest, schema, key, instance) {
      const store = getStore(getState(rest), schema);
      store.set(key, cloneValue(instance));
    },
    async deleteInstance(rest, schema, key) {
      const store = getStore(getState(rest), schema);
      if (!store.has(key)) {
        throw modelError("key_not_found", `no "${schema}" instance "${key}"`);
      }
      store.delete(key);
    },
    async lock(rest) {
      const prior = lockTails.get(rest) ?? Promise.resolve();
      let open;
      const gate = new Promise((resolve) => {
        open = resolve;
      });
      const tail = prior.then(() => gate);
      lockTails.set(rest, tail);
      await prior;
      let released = false;
      return async () => {
        if (released)
          return;
        released = true;
        if (lockTails.get(rest) === tail)
          lockTails.delete(rest);
        open();
      };
    }
  };
}

// ../../../node_modules/@scfloworg/format-js/dist/browser.js
function createJsPersistenceInterface(name = "js") {
  return createJsPersistenceInterfaceCore(name);
}
var jsFormat = createJsPersistenceInterface();

// ../../../node_modules/@scfloworg/format-file/dist/projectFormat.js
var MANIFEST_SCHEMA = "module";
var DEFAULT_TYPE = "local:dataset";
var LEADING_DATASET_KEYS = ["name", "data_major_version", "data_minor_version"];
var NO_ROLES2 = {};
function compare(a, b) {
  return a < b ? -1 : a > b ? 1 : 0;
}
function sortedDeep(value) {
  if (Array.isArray(value))
    return value.map(sortedDeep);
  if (value === null || typeof value !== "object")
    return value;
  const entries = Object.entries(value).sort(([a], [b]) => compare(a, b));
  return Object.fromEntries(entries.map(([key, inner]) => [key, sortedDeep(inner)]));
}
function impliedKey(instance) {
  const record = instance;
  return record.id ?? record.name;
}
function contentOf(project) {
  return writeSingleFile({ type: project.type, title: project.title, sections: project.sections, files: new Map });
}
function createFormatParts(options, read) {
  const name = options.name ?? "file";
  const inner = createJsPersistenceInterface(name);
  const files = new Map;
  const loading = new Map;
  const deleted = new Set;
  function track(file, schema, key) {
    let keys = file.keys.get(schema);
    if (!keys) {
      keys = new Set;
      file.keys.set(schema, keys);
    }
    keys.add(key);
  }
  async function store(file, rest, schema, key, instance) {
    track(file, schema, key);
    await inner.putInstance(rest, schema, key, instance, NO_ROLES2);
  }
  async function adopt(rest, project) {
    const data = project.sections.get("data") ?? {};
    const { instances, other_instances: others, ...info } = data;
    const moduleEntries = Object.entries(project.sections.get("modules") ?? {});
    await inner.createDataset(rest, String(info.name ?? ""));
    await inner.updateDataset(rest, {
      created_at: undefined,
      updated_at: undefined,
      ...info,
      ...moduleEntries.length > 0 ? { modules: moduleEntries.map(([module, entry]) => ({ module, ...entry })) } : {}
    });
    const file = { project, baseline: contentOf(project), keys: new Map };
    for (const [key, manifest] of Object.entries(project.sections.get("model") ?? {})) {
      await store(file, rest, MANIFEST_SCHEMA, key, manifest);
    }
    for (const [schema, list] of Object.entries(instances ?? {})) {
      for (const instance of list)
        await store(file, rest, schema, String(impliedKey(instance)), instance);
    }
    for (const [schema, byKey] of Object.entries(others ?? {})) {
      for (const [key, instance] of Object.entries(byKey))
        await store(file, rest, schema, key, instance);
    }
    files.set(rest, file);
  }
  async function readAndAdopt(rest) {
    const project = await read(rest);
    if (project)
      await adopt(rest, project);
  }
  async function ensureLoaded(rest) {
    if (files.has(rest) || deleted.has(rest))
      return;
    let load = loading.get(rest);
    if (!load) {
      load = readAndAdopt(rest).finally(() => loading.delete(rest));
      loading.set(rest, load);
    }
    await load;
  }
  function requireFile(rest) {
    const file = files.get(rest);
    if (!file)
      throw modelError("dataset_not_found", `no "${name}" dataset at "${rest}"`);
    return file;
  }
  async function fillSections(rest, file) {
    const { modules: moduleList, ...info } = await inner.getDataset(rest);
    const listed = moduleList ?? [];
    const project = file.project;
    const modules = Object.fromEntries(listed.map(({ module, ...entry }) => [module, { version: entry.version, digest: entry.digest }]));
    if (listed.length > 0 || project.sections.has("modules"))
      project.sections.set("modules", modules);
    const manifestKeys = [...file.keys.get(MANIFEST_SCHEMA) ?? []];
    const inList = listed.map((entry) => entry.module).filter((key) => manifestKeys.includes(key));
    const ordered = [...inList, ...manifestKeys.filter((key) => !inList.includes(key))];
    const model = [];
    for (const key of ordered)
      model.push([key, await inner.getInstance(rest, MANIFEST_SCHEMA, key, NO_ROLES2)]);
    if (model.length > 0 || project.sections.has("model"))
      project.sections.set("model", Object.fromEntries(model));
    const instances = [];
    const others = [];
    for (const schema of [...file.keys.keys()].sort(compare)) {
      if (schema === MANIFEST_SCHEMA)
        continue;
      const listedHere = [];
      const otherHere = [];
      for (const key of [...file.keys.get(schema) ?? []].sort(compare)) {
        const instance = await inner.getInstance(rest, schema, key, NO_ROLES2);
        if (impliedKey(instance) === key)
          listedHere.push(sortedDeep(instance));
        else
          otherHere.push([key, sortedDeep(instance)]);
      }
      if (listedHere.length > 0)
        instances.push([schema, listedHere]);
      if (otherHere.length > 0)
        others.push([schema, otherHere]);
    }
    const rest_of_info = Object.keys(info).filter((key) => !LEADING_DATASET_KEYS.includes(key) && info[key] !== undefined).filter((key) => !((key === "model_major_version" || key === "model_minor_version") && info[key] === 0)).sort(compare);
    project.sections.set("data", Object.fromEntries([
      ...[...LEADING_DATASET_KEYS, ...rest_of_info].map((key) => [key, info[key]]),
      ["instances", Object.fromEntries(instances)],
      ...others.length > 0 ? [["other_instances", Object.fromEntries(others.map(([s, e]) => [s, Object.fromEntries(e)]))]] : []
    ]));
  }
  const format = {
    ...inner,
    name,
    async datasetExists(rest) {
      await ensureLoaded(rest);
      return inner.datasetExists(rest);
    },
    async createDataset(rest, datasetName) {
      await ensureLoaded(rest);
      const created = await inner.createDataset(rest, datasetName);
      deleted.delete(rest);
      files.set(rest, {
        project: createProject({ type: DEFAULT_TYPE, title: datasetName }),
        baseline: null,
        keys: new Map
      });
      return created;
    },
    async getDataset(rest) {
      await ensureLoaded(rest);
      return inner.getDataset(rest);
    },
    async updateDataset(rest, patch) {
      await ensureLoaded(rest);
      return inner.updateDataset(rest, patch);
    },
    async deleteDataset(rest) {
      await ensureLoaded(rest);
      await inner.deleteDataset(rest);
      files.delete(rest);
      deleted.add(rest);
    },
    async getInstance(rest, schema, key, roles) {
      await ensureLoaded(rest);
      return inner.getInstance(rest, schema, key, roles);
    },
    async listInstances(rest, schema, roles) {
      await ensureLoaded(rest);
      return inner.listInstances(rest, schema, roles);
    },
    async putInstance(rest, schema, key, instance, roles) {
      await ensureLoaded(rest);
      await inner.putInstance(rest, schema, key, instance, roles);
      track(requireFile(rest), schema, key);
    },
    async deleteInstance(rest, schema, key) {
      await ensureLoaded(rest);
      await inner.deleteInstance(rest, schema, key);
      requireFile(rest).keys.get(schema)?.delete(key);
    },
    project(rest) {
      return requireFile(rest).project;
    },
    release(rest) {
      if (files.delete(rest))
        inner.deleteDataset(rest);
    }
  };
  return { format, ensureLoaded, requireFile, adopt, fillSections };
}

// ../../../node_modules/@scfloworg/format-file/dist/browser.js
function roundTrip(content, options) {
  const project = { ...content, sections: new Map(content.sections), files: new Map };
  return readSingleFile(writeSingleFile(project), { sections: options.sections });
}
function createSectionsFormat(options = {}) {
  const { format, requireFile, adopt, fillSections } = createFormatParts(options, async () => null);
  return {
    ...format,
    async load(rest, content) {
      await adopt(rest, roundTrip(content, options));
    },
    async content(rest) {
      const file = requireFile(rest);
      await fillSections(rest, file);
      const { type, title, sections } = roundTrip(file.project, options);
      return { type, title, sections };
    }
  };
}

// ../../../node_modules/@scfloworg/workspace/dist/document.js
var HISTORY_LIMIT = 50;
var VERSION_FIELDS2 = [
  "model_major_version",
  "model_minor_version",
  "data_major_version",
  "data_minor_version"
];

class WorkspaceError extends Error {
  code;
  constructor(code, message) {
    super(message);
    this.code = code;
    this.name = "WorkspaceError";
  }
}
function datasetNameOf(text) {
  const name = text.replace(/[^A-Za-z0-9_]/g, "_");
  return /^[A-Za-z_]/.test(name) ? name : `project_${name}`;
}
async function handEditedModules(sections) {
  const modules = sections.get("modules") ?? {};
  const model = sections.get("model") ?? {};
  const edited = [];
  for (const [key, entry] of Object.entries(modules)) {
    const manifest = model[key];
    if (isLocalModule(key) || manifest === undefined)
      continue;
    if (await moduleDigest(manifest) !== entry.digest)
      edited.push(key);
  }
  return edited;
}
function requireFormat(environment, file) {
  if (!environment.formats.includes(file)) {
    throw new WorkspaceError("unknown_format", `The format "${file.name}" is not one of the environment`);
  }
}
function locatorOf(file, key) {
  return `${file.name}:${key}`;
}
function makeDocument(host, path, dataset, handEdited, extras) {
  const { file, documents } = host;
  const readOnly = dataset.readOnly || handEdited.length > 0;
  const undoStack = [];
  const redoStack = [];
  let open = null;
  const project = () => file.project(path);
  const refuseIfReadOnly = (what) => {
    if (readOnly)
      throw new WorkspaceError("read_only_document", `"${path}" is read only: ${what} is refused`);
  };
  const refuseIfOpen = (what) => {
    if (open)
      throw new WorkspaceError("transaction_open", `A transaction is open: ${what} is refused`);
  };
  const requireOpen = () => {
    if (!open)
      throw new WorkspaceError("no_transaction", "No transaction is open");
    return open;
  };
  function pushStep(step) {
    undoStack.push(step);
    if (undoStack.length > HISTORY_LIMIT)
      undoStack.shift();
    redoStack.length = 0;
  }
  async function rebased(delta) {
    const info = await dataset.info();
    const raw = delta;
    if (!raw.versions)
      return delta;
    const versions = { ...raw.versions };
    for (const field of VERSION_FIELDS2)
      if (typeof info[field] === "number")
        versions[field] = info[field];
    return { ...raw, versions };
  }
  async function move(from, to) {
    const step = from[from.length - 1];
    if (!step)
      return false;
    await dataset.begin(step.label);
    try {
      await dataset.revert(await rebased(step.delta));
      const { delta } = await dataset.prepare();
      await dataset.commit();
      from.pop();
      to.push({ label: step.label, delta });
      return true;
    } catch (error) {
      await dataset.rollback();
      throw error;
    }
  }
  async function run(id, params) {
    if (open) {
      try {
        return await dataset.run(id, params);
      } catch (error) {
        open = null;
        throw error;
      }
    }
    const outcome = await dataset.run(id, params);
    if (outcome.changed && outcome.delta) {
      const action = dataset.actions().find((candidate) => candidate.id === id);
      pushStep({ label: action?.title ?? id, delta: outcome.delta });
    }
    return outcome;
  }
  async function setLanguages(languages) {
    if (open) {
      try {
        return await dataset.setLanguages(languages);
      } catch (error) {
        open = null;
        throw error;
      }
    }
    const outcome = await dataset.setLanguages(languages);
    if (outcome.changed && outcome.delta)
      pushStep({ label: "Set languages", delta: outcome.delta });
    return { changed: outcome.changed };
  }
  async function begin(label) {
    refuseIfReadOnly("a transaction");
    refuseIfOpen("a second transaction");
    open = { label, prepared: null };
    try {
      await dataset.begin(label);
    } catch (error) {
      open = null;
      throw error;
    }
  }
  async function prepare() {
    const transaction = requireOpen();
    transaction.prepared = await dataset.prepare();
    return { changed: transaction.prepared.changed };
  }
  async function commit() {
    const transaction = requireOpen();
    const prepared = transaction.prepared ?? await dataset.prepare();
    await dataset.commit();
    open = null;
    if (prepared.changed)
      pushStep({ label: transaction.label, delta: prepared.delta });
  }
  async function rollback() {
    requireOpen();
    await dataset.rollback();
    open = null;
  }
  const base = {
    locator: dataset.locator,
    dataset,
    readOnly,
    handEdited: Object.freeze(handEdited),
    get type() {
      return project().type;
    },
    set type(value) {
      project().type = value;
    },
    get title() {
      return project().title;
    },
    set title(value) {
      project().title = value;
    },
    section: (key) => project().sections.get(key),
    setSection(key, value) {
      refuseIfReadOnly("writing a section");
      if (DOCUMENT_SECTIONS.includes(key)) {
        throw new WorkspaceError("reserved_section", `Section "${key}" belongs to the dataset`);
      }
      project().sections.set(key, value);
    },
    run,
    setLanguages,
    async transaction(label, body) {
      await begin(label);
      try {
        const result = await body({ run });
        await commit();
        return result;
      } catch (error) {
        if (open)
          await rollback();
        throw error;
      }
    },
    async addModule(key) {
      refuseIfReadOnly("adding a module");
      refuseIfOpen("adding a module");
      return dataset.addModule(key);
    },
    begin,
    prepare,
    commit,
    rollback,
    async undo() {
      refuseIfReadOnly("undo");
      refuseIfOpen("undo");
      return move(undoStack, redoStack);
    },
    async redo() {
      refuseIfReadOnly("redo");
      refuseIfOpen("redo");
      return move(redoStack, undoStack);
    },
    history: () => ({
      undo: undoStack.map((step) => step.label),
      redo: redoStack.map((step) => step.label)
    }),
    async close() {
      if (open)
        await rollback();
      await dataset.close();
      file.release(path);
      documents.delete(path);
    }
  };
  const document2 = Object.assign(base, extras({ refuseIfReadOnly, refuseIfOpen }));
  documents.set(path, document2);
  return document2;
}
async function createDocument(host, key, options, extras) {
  const { environment, file } = host;
  const dataset = await environment.datasets.create({
    modules: options.modules,
    locator: locatorOf(file, key),
    name: options.name,
    ...options.languages === undefined ? {} : { languages: options.languages }
  });
  const project = file.project(key);
  project.type = options.type;
  project.title = options.title;
  return makeDocument(host, key, dataset, [], extras);
}
async function openDocument(host, key, readOnly, extras) {
  const { environment, file } = host;
  await file.datasetExists(key);
  const handEdited = await handEditedModules(file.project(key).sections);
  const dataset = await environment.datasets.open(locatorOf(file, key), {
    readOnly: readOnly || handEdited.length > 0
  });
  return makeDocument(host, key, dataset, handEdited, extras);
}

// ../../../node_modules/@scfloworg/workspace/dist/browser.js
function createSectionsWorkspace(options) {
  const { environment, file } = options;
  requireFormat(environment, file);
  const documents = new Map;
  const opening = new Set;
  const host = { environment, file, documents };
  const extrasOf = (id) => (guards) => ({
    id,
    async content() {
      guards.refuseIfOpen("reading the content");
      return file.content(id);
    }
  });
  return {
    async create({ id, name, ...rest }) {
      return createDocument(host, id, { ...rest, name: name ?? datasetNameOf(id) }, extrasOf(id));
    },
    async open(id, content, openOptions = {}) {
      if (documents.has(id) || opening.has(id)) {
        throw new WorkspaceError("document_open", `The document "${id}" is already open`);
      }
      opening.add(id);
      try {
        await file.load(id, content);
        return await openDocument(host, id, openOptions.readOnly === true, extrasOf(id));
      } catch (error) {
        file.release(id);
        throw error;
      } finally {
        opening.delete(id);
      }
    },
    get: (id) => documents.get(id),
    list: () => [...documents.values()]
  };
}

// ../../../packages/document-runtime-core/index.ts
class DocumentRuntimeError extends Error {
  code;
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}
var VERSION_FIELDS3 = ["model_major_version", "model_minor_version", "data_major_version", "data_minor_version"];
var BEFORE_MODULES = "0.0.0";
var REFUSED_UPGRADES = new Set(["rule_violation", "incompatible_upgrade"]);
var majorOf = (version) => version.split(".")[0];
var OWN_SECTIONS = ["modules", "model", "data"];
var isQuery = (command) => command.kind === "query" || ("query" in command);
function qualifyingAccess(mcl, qualify) {
  const named = (command) => {
    const schema = command.schema;
    return typeof schema === "string" ? { ...command, schema: qualify(schema) } : command;
  };
  return { ...mcl, runCommand: (locator, command) => mcl.runCommand(locator, named(command)) };
}
function createDocumentRuntime() {
  const file = createSectionsFormat();
  const environment = createEnvironment({ formats: [file] });
  const workspace = createSectionsWorkspace({ environment, file });
  const documents = new Map;
  const byLocator = new Map;
  const transactions = new Set;
  const listeners = new Map;
  const hostActions = new Map;
  const importFollowUps = new Set;
  const endTasks = new Map;
  const qualified = new Map;
  const manifests = [];
  const facetNamespaces = new Set;
  const notExported = new Set;
  const reports = new Map;
  const stepLogs = new Map;
  const languages = new Map;
  async function refreshLanguages(docId) {
    const doc = documents.get(docId);
    if (!doc)
      return;
    try {
      const info = await doc.dataset.info();
      languages.set(docId, languagesOf(info));
    } catch {}
  }
  function notify(docId) {
    for (const key of [docId, null]) {
      for (const listener of listeners.get(key) ?? []) {
        try {
          listener(docId);
        } catch (error) {
          console.error("[core-plugin] change listener failed", error);
        }
      }
    }
  }
  function documentOf(docId) {
    const doc = documents.get(docId);
    if (!doc)
      throw new DocumentRuntimeError("document_not_open", `Document "${docId}" is not open`);
    return doc;
  }
  function docIdAt(locator) {
    const docId = byLocator.get(locator);
    if (docId === undefined)
      throw new DocumentRuntimeError("locator_refused", `Locator "${locator}" is not an open document`);
    return docId;
  }
  function refuseIfReadOnly(docId) {
    if (documentOf(docId).readOnly)
      throw new DocumentRuntimeError("read_only_document", "This document is read only");
  }
  function track(docId, doc) {
    documents.set(docId, doc);
    byLocator.set(doc.locator, docId);
    return doc.locator;
  }
  const mcl = {
    async runCommand(locator, command) {
      const docId = docIdAt(locator);
      if (!isQuery(command))
        refuseIfReadOnly(docId);
      const result = await documentOf(docId).dataset.query(command);
      if (!isQuery(command) && !transactions.has(docId))
        notify(docId);
      return result;
    },
    async runScript() {
      throw new DocumentRuntimeError("script_unsupported", "A document does not run scripts: use an action");
    },
    async searchText(locator, search) {
      return documentOf(docIdAt(locator)).dataset.searchText(search);
    },
    async runAction(locator, id, params) {
      return (await documentOf(docIdAt(locator)).dataset.run(id, params)).result;
    }
  };
  async function runEndTasks(docId) {
    for (let tasks = endTasks.get(docId);tasks && tasks.size > 0; tasks = endTasks.get(docId)) {
      endTasks.delete(docId);
      for (const task of tasks.values())
        await task();
    }
  }
  const readById = (docId) => async (schema, id) => [...(await documentOf(docId).dataset.query({ kind: "query", schema, filters: { id } })).after];
  const history = {
    async begin(docId, label) {
      endTasks.delete(docId);
      stepLogs.delete(docId);
      if (documentOf(docId).readOnly)
        return;
      await documentOf(docId).dataset.begin(label);
      transactions.add(docId);
    },
    async prepare(docId) {
      if (!transactions.has(docId))
        return { changed: false, delta: null };
      try {
        await runEndTasks(docId);
        const { changed, delta } = await documentOf(docId).dataset.prepare();
        return { changed, delta: changed ? delta : null };
      } catch (error) {
        const steps = stepLogs.get(docId);
        throw steps?.length ? await explainRefusal(error, steps, readById(docId)) : error;
      }
    },
    async commit(docId) {
      if (!transactions.has(docId))
        return;
      await documentOf(docId).dataset.commit();
      transactions.delete(docId);
      stepLogs.delete(docId);
      await refreshLanguages(docId);
      notify(docId);
    },
    async rollback(docId) {
      endTasks.delete(docId);
      stepLogs.delete(docId);
      if (!transactions.delete(docId))
        return;
      await documentOf(docId).dataset.rollback().catch((error) => {
        if (error.code !== "no_transaction")
          throw error;
      });
      await refreshLanguages(docId);
      notify(docId);
    },
    async revert(docId, delta) {
      const dataset = documentOf(docId).dataset;
      const info = await dataset.info();
      const versions = { ...delta.versions };
      for (const field of VERSION_FIELDS3)
        if (typeof info[field] === "number")
          versions[field] = info[field];
      await dataset.revert({ ...delta, versions });
      await refreshLanguages(docId);
    }
  };
  async function runInTransaction(docId, label, work) {
    if (transactions.has(docId))
      return work();
    await history.begin(docId, label);
    try {
      const result = await work();
      await history.commit(docId);
      return result;
    } catch (error) {
      await history.rollback(docId).catch((rollback) => console.error("[core-plugin] rollback failed", rollback));
      throw error;
    }
  }
  async function runModelAction(docId, actionId, params, assistant = false) {
    const doc = documentOf(docId);
    const host = hostActions.get(actionId);
    const inFramework = transactions.has(docId);
    const context = {
      inFramework,
      assistant,
      atEnd(key, task) {
        if (!inFramework)
          return false;
        const tasks = endTasks.get(docId) ?? new Map;
        endTasks.set(docId, tasks);
        if (tasks.has(key))
          return false;
        tasks.set(key, task);
        return true;
      }
    };
    if (host) {
      if (host.kind === "read")
        return await host.execute(mcl, doc.locator, params, context);
      refuseIfReadOnly(docId);
      return runInTransaction(docId, host.title, async () => await host.execute(mcl, doc.locator, params, context));
    }
    const declared = doc.dataset.actions().find((action) => action.id === actionId);
    if (!declared)
      throw new DocumentRuntimeError("unknown_action", `Model action "${actionId}" is not available in this document`);
    if (inFramework)
      await runEndTasks(docId);
    if (declared.kind === "read")
      return (await doc.dataset.run(actionId, params)).result;
    return runInTransaction(docId, declared.title ?? actionId, async () => (await doc.dataset.run(actionId, params)).result);
  }
  return {
    mcl,
    history,
    environment,
    locatorOf: (docId) => documentOf(docId).locator,
    isOpen: (docId) => documents.has(docId),
    isReadOnly: (docId) => documentOf(docId).readOnly,
    modulesOf: (docId) => documents.get(docId)?.dataset.modules.map((entry) => entry.module),
    async guidelines(docId) {
      const modules = documents.get(docId)?.dataset.modules.map((entry) => entry.module);
      if (!modules)
        return [];
      return (await environment.guidelines.load(modules)).map((entry) => entry.instructions);
    },
    qualify: (name) => qualified.get(name) ?? name,
    flattenFacets: (row) => flattenFacets(row, [...facetNamespaces]),
    onChange(docId, listener) {
      const set = listeners.get(docId) ?? new Set;
      listeners.set(docId, set);
      set.add(listener);
      return () => set.delete(listener);
    },
    languagesOf: (docId) => languages.get(docId) ?? [],
    async setLanguages(docId, next) {
      refuseIfReadOnly(docId);
      await runInTransaction(docId, "Set languages", async () => {
        await documentOf(docId).dataset.setLanguages(next);
      });
      await refreshLanguages(docId);
      notify(docId);
    },
    installModules(modules) {
      for (const module of modules) {
        const installed = environment.modules.install(module);
        if (manifests.some((entry) => entry.manifest.name === installed.manifest.name))
          continue;
        manifests.push({ manifest: installed.manifest, digest: "" });
        for (const schema of installed.manifest.schemas) {
          if (schema.facet_of)
            facetNamespaces.add(String(installed.manifest.namespace));
          qualified.set(schema.name, `${installed.manifest.namespace}.${schema.name}`);
        }
      }
    },
    async convertibleManifests() {
      return Promise.all(manifests.map(async ({ manifest }) => {
        const before = { ...manifest, version: BEFORE_MODULES };
        return { manifest: before, digest: await moduleDigest(before) };
      }));
    },
    async installedManifests() {
      for (const entry of manifests)
        entry.digest ||= await moduleDigest(entry.manifest);
      return manifests;
    },
    excludeFromSpreadsheets(names) {
      for (const entry of manifests)
        if (names.includes(entry.manifest.name))
          notExported.add(String(entry.manifest.namespace));
    },
    registerHostActions(actions) {
      for (const action of actions)
        hostActions.set(action.id, action);
    },
    getHostActions: () => [...hostActions.values()],
    runModelAction,
    async runStep(docId, actionId, params) {
      if (!transactions.has(docId))
        return runModelAction(docId, actionId, params, true);
      const steps = stepLogs.get(docId) ?? [];
      stepLogs.set(docId, steps);
      const step = { action: actionId, params };
      const index = steps.push(step) - 1;
      try {
        const result = await runModelAction(docId, actionId, params, true);
        const id = result?.id;
        if (typeof id === "string")
          step.result = id;
        return result;
      } catch (error) {
        throw await explainRefusal(error, steps, readById(docId), index);
      }
    },
    async exportSheets(docId, options) {
      return keepExported(await exportSheets(documentOf(docId).dataset, options), notExported, (name) => qualified.get(name) ?? name);
    },
    async importSheets(docId, sheets, options = {}) {
      const dataset = documentOf(docId).dataset;
      const label = options.label ?? "Import spreadsheet";
      sheets = keepSheets(sheets, notExported, (name) => qualified.get(name) ?? name);
      if (options.dryRun) {
        if (!transactions.has(docId))
          return importSheets(dataset, sheets, { dryRun: true, label });
        const report = await importSheets(dataset, sheets, { transaction: "caller", label });
        await history.rollback(docId);
        await history.begin(docId, label);
        return { ...report, dryRun: true, applied: false };
      }
      refuseIfReadOnly(docId);
      const inFramework = transactions.has(docId);
      const write = () => importSheets(dataset, sheets, { transaction: "caller", label });
      const { locator } = documentOf(docId);
      const wrapped = options.place ? [...importFollowUps].reduceRight((next, followUp) => () => followUp({ docId, locator, mcl }, next), write) : write;
      const report = await runInTransaction(docId, label, wrapped);
      if (inFramework && !report.ok) {
        await history.rollback(docId);
        await history.begin(docId, label);
      }
      return report;
    },
    registerImportFollowUp(followUp) {
      importFollowUps.add(followUp);
      return () => void importFollowUps.delete(followUp);
    },
    hasImportFollowUp: () => importFollowUps.size > 0,
    async suggestsImportFollowUp(docId) {
      const context = { docId, locator: documentOf(docId).locator, mcl };
      for (const followUp of importFollowUps)
        if (await (followUp.suggested?.(context) ?? true))
          return true;
      return false;
    },
    async runOutsideHistory(docId, actionId, params) {
      while (transactions.has(docId))
        await new Promise((resolve) => setTimeout(resolve, 25));
      const doc = documentOf(docId);
      if (doc.readOnly)
        return;
      const { result } = await doc.dataset.run(actionId, params);
      notify(docId);
      return result;
    },
    async runDeclaredAction(docId, actionId, params) {
      if (hostActions.get(actionId)?.followsEdits)
        return runModelAction(docId, actionId, params);
      const doc = documentOf(docId);
      const declared = doc.dataset.actions().find((action) => action.id === actionId);
      if (!declared)
        throw new DocumentRuntimeError("unknown_action", `Model action "${actionId}" is not available in this document`);
      if (declared.kind === "read")
        return (await doc.dataset.run(actionId, params)).result;
      return runInTransaction(docId, declared.title ?? actionId, async () => (await doc.dataset.run(actionId, params)).result);
    },
    actionParameters(docId, actionId) {
      const action = documentOf(docId).dataset.actions().find((entry) => entry.id === actionId);
      const properties = action?.parameters?.properties;
      return properties ? Object.keys(properties) : undefined;
    },
    skills() {
      return environment.skills.list().filter((skill) => skill.exposure === "visible").map((skill) => ({ id: skill.id, title: skill.title, description: skill.description, uses: [...skill.uses] }));
    },
    docsSource: environment.docs,
    async loadSkill(id) {
      return (await environment.skills.load(id)).instructions;
    },
    routingManifests: () => manifests.map((entry) => entry.manifest),
    async actionsOfModules() {
      if (manifests.length === 0)
        return [];
      const scratch = await workspace.create({ id: "__actions__", modules: manifests.map((entry) => entry.manifest.name), type: "actions", title: "" });
      const actions = [...scratch.dataset.actions()];
      await scratch.close();
      return actions;
    },
    async createDocument(docId, modules, envelope) {
      const locator = track(docId, await workspace.create({ id: docId, modules: [...modules], ...envelope }));
      await refreshLanguages(docId);
      return locator;
    },
    async loadDocument(docId, sections, envelope) {
      const content = { ...envelope, sections: new Map(Object.entries(sections)) };
      const report = { violations: [], major: [] };
      let doc;
      try {
        doc = await workspace.open(docId, content);
      } catch (error) {
        const { code, message, details } = error;
        if (!code || !REFUSED_UPGRADES.has(code))
          throw error;
        report.violations = details?.violations ?? [];
        if (report.violations.length === 0)
          report.refusal = message ?? code;
        doc = await workspace.open(docId, content, { readOnly: true });
      }
      report.major = doc.dataset.upgrades.filter(({ from, to }) => from !== BEFORE_MODULES && majorOf(from) !== majorOf(to)).map(({ module, from, to }) => ({ module, from, to }));
      reports.set(docId, report);
      const locator = track(docId, doc);
      await refreshLanguages(docId);
      return locator;
    },
    openingReport: (docId) => reports.get(docId) ?? { violations: [], major: [] },
    async saveDocument(docId) {
      const { sections } = await documentOf(docId).content();
      return Object.fromEntries(OWN_SECTIONS.map((key) => [key, sections.get(key)]));
    },
    async ensureModule(docId, key) {
      const doc = documentOf(docId);
      if (doc.readOnly || doc.dataset.modules.some((entry) => entry.module === key))
        return [];
      const added = await doc.addModule(key);
      notify(docId);
      return added;
    },
    async disposeDocument(docId) {
      const doc = documents.get(docId);
      if (!doc)
        return;
      documents.delete(docId);
      reports.delete(docId);
      languages.delete(docId);
      byLocator.delete(doc.locator);
      transactions.delete(docId);
      endTasks.delete(docId);
      await doc.close();
    }
  };
}

// ../../_runtime/react.ts
var impl;
function setReact(react) {
  impl = react;
}
function getReact() {
  if (!impl) {
    throw new Error("plugin: React is not available yet (setup() not run)");
  }
  return impl;
}
var Fragment = Symbol.for("host-plugin.Fragment");
function forward(key) {
  return (...args) => getReact()[key](...args);
}
var createElement = (type, ...rest) => getReact().createElement(type === Fragment ? getReact().Fragment : type, ...rest);
var forwardRef = (render) => {
  const Component = (props) => render(props, props["ref"] ?? null);
  Component.displayName = "ForwardRef";
  return Component;
};
var createContext = (defaultValue) => {
  let real;
  const resolve = () => real ??= getReact().createContext(defaultValue);
  const holder = { __lazyContext: resolve };
  for (const key of ["Provider", "Consumer", "displayName"]) {
    Object.defineProperty(holder, key, {
      get: () => resolve()[key],
      configurable: true
    });
  }
  return holder;
};
var useContext = (context) => {
  const lazy = context?.__lazyContext;
  return getReact().useContext(lazy ? lazy() : context);
};
var cloneElement = forward("cloneElement");
var isValidElement = forward("isValidElement");
var useState = forward("useState");
var useReducer = forward("useReducer");
var useEffect = forward("useEffect");
var useLayoutEffect = forward("useLayoutEffect");
var useMemo = forward("useMemo");
var useCallback = forward("useCallback");
var useRef = forward("useRef");
var useId = forward("useId");
var useSyncExternalStore = forward("useSyncExternalStore");
var proxy = new Proxy({}, {
  get(_target, property) {
    if (property === "Fragment")
      return getReact().Fragment;
    if (property === "createElement")
      return createElement;
    if (property === "forwardRef")
      return forwardRef;
    if (property === "createContext")
      return createContext;
    if (property === "useContext")
      return useContext;
    return getReact()[property];
  }
});

// ../../../packages/names-core/index.ts
function nameScopesOf(modules) {
  return Object.fromEntries(modules.flatMap(({ manifest }) => (manifest.schemas ?? []).filter((s) => Array.isArray(s.name_scope)).map((s) => [`${String(manifest.namespace)}.${String(s.name)}`, s.name_scope.map(String)])));
}
function relationValue(row, relation, byId) {
  let current = row;
  const steps = relation.split(".");
  for (const [i, step] of steps.entries()) {
    const value = current?.[step];
    if (i === steps.length - 1)
      return value;
    const id = value && typeof value === "object" ? value.id : value;
    current = typeof id === "string" ? byId?.get(id) : undefined;
  }
  return;
}
var DEFAULT_LANGUAGES = ["en"];
var textOf2 = (name, languages) => {
  if (typeof name === "string")
    return name;
  if (name && typeof name === "object") {
    const map = name;
    const text = [...languages.map((l) => map[l]), ...Object.values(map)].find((v) => typeof v === "string" && v);
    return typeof text === "string" ? text : "";
  }
  return "";
};
function referencesOf(rowsBySchema, scopes, languages = DEFAULT_LANGUAGES) {
  const byId = new Map;
  for (const [schema, rows] of Object.entries(rowsBySchema))
    for (const row of rows)
      byId.set(String(row.id), { schema, row });
  const rowById = new Map([...byId].map(([id, entry]) => [id, entry.row]));
  const chainOf = (id, seen = new Set) => {
    const entry = byId.get(id);
    if (!entry || seen.has(id))
      return [];
    seen.add(id);
    const parent = (scopes[entry.schema] ?? []).map((relation) => relationValue(entry.row, relation, rowById)).find((v) => typeof v === "string" && v);
    return [...parent ? chainOf(parent, seen) : [], textOf2(entry.row.name, languages)];
  };
  const out = new Map;
  for (const [schema, rows] of Object.entries(rowsBySchema)) {
    if (!scopes[schema])
      continue;
    const chains = rows.map((row) => ({ id: String(row.id), chain: chainOf(String(row.id)) }));
    const endings = new Map;
    for (const { chain } of chains) {
      for (let n = 1;n <= chain.length; n++) {
        const key = chain.slice(-n).join(" / ");
        endings.set(key, (endings.get(key) ?? 0) + 1);
      }
    }
    for (const { id, chain } of chains) {
      let n = 1;
      while (n < chain.length && endings.get(chain.slice(-n).join(" / ")) !== 1)
        n++;
      out.set(id, { reference: chain.slice(-n).join(" / "), full: chain.join(" / ") });
    }
  }
  return out;
}
async function namedReferences(mcl, locator, scopes, languages = DEFAULT_LANGUAGES) {
  const rows = {};
  for (const schema of Object.keys(scopes)) {
    try {
      rows[schema] = (await mcl.runCommand(locator, { kind: "query", schema })).after;
    } catch {
      rows[schema] = [];
    }
  }
  return referencesOf(rows, scopes, languages);
}
function textsOf2(name) {
  if (typeof name === "string")
    return [name.trim()].filter(Boolean);
  if (name && typeof name === "object")
    return Object.values(name).filter((v) => typeof v === "string").map((v) => v.trim()).filter(Boolean);
  return [];
}
function scopeKeyOf(row, scope, byId) {
  for (const relation of scope) {
    const value = relationValue(row, relation, byId);
    if (typeof value === "string" && value)
      return `${relation}:${value}`;
  }
  return "";
}
function nameConflict(rows, scope, candidate, related = []) {
  const mine = textsOf2(candidate.name);
  if (mine.length === 0)
    return;
  const byId = new Map([...related, ...rows].map((row) => [String(row.id), row]));
  const key = scopeKeyOf(candidate, scope, byId);
  for (const row of rows) {
    if (candidate.id !== undefined && row.id === candidate.id)
      continue;
    if (scopeKeyOf(row, scope, byId) !== key)
      continue;
    const taken = textsOf2(row.name);
    const clash = mine.find((text) => taken.includes(text));
    if (clash !== undefined)
      return clash;
  }
  return;
}
function heldItemReferences(held, references, languages = DEFAULT_LANGUAGES) {
  const part = (value) => {
    const id = value && typeof value === "object" ? value.id : value;
    return typeof id === "string" ? references.get(id)?.reference ?? "" : "";
  };
  return new Map(held.map((row) => {
    const name = textOf2(row.name, languages).trim();
    return [String(row.id), [part(row.holder), part(row.item), ...name ? [name] : []].join(" | ")];
  }));
}

// localizedValue.ts
function asLocalized(value) {
  if (!value || typeof value !== "object" || Array.isArray(value))
    return {};
  const out = {};
  for (const [k, v] of Object.entries(value))
    if (typeof v === "string")
      out[k] = v;
  return out;
}
function setLocalized(value, language, text) {
  const map = { ...asLocalized(value) };
  if (text === "")
    delete map[language];
  else
    map[language] = text;
  return map;
}
function displayLanguages(interfaceLanguage, documentLanguages, fallback = "en") {
  if (documentLanguages.length === 0)
    return Array.from(new Set([interfaceLanguage, fallback]));
  const base = interfaceLanguage.split("-")[0] ?? interfaceLanguage;
  const preferred = documentLanguages.includes(interfaceLanguage) ? interfaceLanguage : documentLanguages.includes(base) ? base : undefined;
  return Array.from(new Set([...preferred ? [preferred] : [], ...documentLanguages]));
}
function resolveIn(value, order) {
  const map = asLocalized(value);
  const language = order.find((l) => map[l]) ?? Object.keys(map).find((l) => map[l]);
  return language ? { text: map[language] ?? "", language, isFallback: language !== order[0] } : { text: "", language: null, isFallback: false };
}
function editorLanguages(current, documentLanguages, value, fallback = "en") {
  if (documentLanguages.length > 0)
    return [...documentLanguages];
  return Array.from(new Set([current, fallback, ...Object.keys(asLocalized(value))]));
}
function otherLanguages(documentLanguages, value) {
  if (documentLanguages.length === 0)
    return [];
  const map = asLocalized(value);
  return Object.keys(map).filter((l) => map[l] && !documentLanguages.includes(l));
}

// ../../_runtime/jsx-runtime.ts
function create(type, props, key) {
  const react = getReact();
  const { children, ...rest } = props ?? {};
  if (key !== undefined)
    rest["key"] = key;
  const resolved = type === Fragment ? react.Fragment : type;
  const create = react.createElement;
  if (children === undefined)
    return create(resolved, rest);
  return Array.isArray(children) ? create(resolved, rest, ...children) : create(resolved, rest, children);
}
var jsxDEV = create;

// relation.tsx
function registerRelationType(ctx, runtime, activeDocId) {
  const orderOf = () => {
    const docId = activeDocId();
    return displayLanguages(ctx.i18n.locale, docId ? runtime.languagesOf(docId) : []);
  };
  const load = async (config, order) => {
    const docId = activeDocId();
    if (!config?.targetSchema || !docId || !runtime.isOpen(docId))
      return [];
    const locator = runtime.locatorOf(docId);
    const result = await runtime.mcl.runCommand(locator, { kind: "query", schema: config.targetSchema });
    const scopes = nameScopesOf(await runtime.installedManifests());
    const named = Object.keys(scopes).some((schema) => schema === config.targetSchema || schema.endsWith(`.${config.targetSchema}`));
    const isHeld = /(^|\.)held_item$/.test(config.targetSchema);
    const references = named || isHeld ? await namedReferences(runtime.mcl, locator, scopes, order) : new Map;
    const held = isHeld ? heldItemReferences(result.after, references, order) : undefined;
    return [...result.after].map((row) => {
      const key = String(row[config.keyField ?? "id"] ?? row.id ?? "");
      return { key, label: held?.get(String(row.id)) ?? references.get(String(row.id))?.reference ?? row.name };
    });
  };
  const labelOf = (o) => typeof o.label === "string" ? o.label : resolveIn(o.label, orderOf()).text;
  const subscribe = (listener) => runtime.onChange(null, () => listener());
  const snapshot = () => orderOf().join(",");
  const useOptions = (config) => {
    ctx.hooks.useT();
    const order = useSyncExternalStore(subscribe, snapshot, snapshot);
    const [options, setOptions] = useState([]);
    useEffect(() => {
      let alive = true;
      const refresh = (attempt = 0) => void load(config, order.split(",")).then((o) => alive && setOptions(o), () => alive && attempt < 10 && setTimeout(() => refresh(attempt + 1), 50 * (attempt + 1)));
      refresh();
      const off = runtime.onChange(null, () => refresh());
      return () => {
        alive = false;
        off();
      };
    }, [config?.targetSchema, config?.keyField, order]);
    return options;
  };
  const Display = ({ value, config }) => {
    const options = useOptions(config);
    if (value === null || value === undefined || value === "")
      return /* @__PURE__ */ jsxDEV("span", {}, undefined, false, undefined, this);
    return /* @__PURE__ */ jsxDEV("span", {
      children: (() => {
        const o = options.find((x) => x.key === value);
        return o ? labelOf(o) : "";
      })()
    }, undefined, false, undefined, this);
  };
  const Editor = ({ value, config, onChange, onCommit, disabled, autoFocus, label }) => {
    const options = useOptions(config);
    return /* @__PURE__ */ jsxDEV("select", {
      "aria-label": label,
      value: value ?? "",
      disabled,
      autoFocus,
      onChange: (e) => {
        const next = e.target.value === "" ? null : e.target.value;
        onChange(next);
        onCommit?.(next);
      },
      style: { width: "100%", background: "transparent", color: "inherit", font: "inherit", border: "none" },
      children: [
        /* @__PURE__ */ jsxDEV("option", {
          value: "",
          children: config?.optional === false ? "—" : ""
        }, undefined, false, undefined, this),
        options.map((o) => /* @__PURE__ */ jsxDEV("option", {
          value: o.key,
          children: labelOf(o)
        }, o.key, false, undefined, this))
      ]
    }, undefined, true, undefined, this);
  };
  ctx.registerValueType({
    id: "relation",
    name: "Relation",
    defaultValue: null,
    format: (value) => value === null || value === undefined ? "" : String(value),
    parse: (raw) => raw === "" ? null : raw,
    Display,
    Editor
  });
}

// languages.ts
var EVENT = "core-plugin/document.languages";
function parseLanguageList(raw) {
  const seen = new Set;
  for (const part of raw.split(/[\s,;]+/)) {
    const code = part.trim().toLowerCase();
    if (code)
      seen.add(code);
  }
  return [...seen];
}
function registerLanguageCommand(ctx, runtime, activeDocId) {
  const usable = () => {
    const docId = activeDocId();
    return docId && runtime.isOpen(docId) ? docId : null;
  };
  ctx.registerHandler(EVENT, async () => {
    const docId = usable();
    const dialogs = ctx.getServices().dialogs;
    if (!docId || !dialogs)
      return;
    if (runtime.isReadOnly(docId)) {
      await dialogs.choose({ title: "Document languages", message: "This document is read only.", choices: [{ id: "ok", label: "OK" }] });
      return;
    }
    let value = runtime.languagesOf(docId).join(", ");
    for (;; ) {
      const raw = await dialogs.prompt({
        title: "Document languages",
        message: `Language codes separated by commas, for example: fr, en.
The first one is the source language, used when a text has no translation.`,
        value,
        confirmLabel: "Apply"
      });
      if (raw === null)
        return;
      value = raw;
      try {
        const next = validateLanguages(parseLanguageList(raw));
        if (next.length === 0)
          throw new Error("Give at least one language code.");
        const current = runtime.languagesOf(docId);
        if (next.length === current.length && next.every((l, i) => l === current[i]))
          return;
        await runtime.setLanguages(docId, next);
        return;
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        const again = await dialogs.choose({ title: "Invalid languages", message, choices: [{ id: "retry", label: "Edit" }, { id: "cancel", label: "Cancel", variant: "outline" }] });
        if (again !== "retry")
          return;
      }
    }
  });
  const state = {
    subscribe: (listener) => runtime.onChange(null, () => listener()),
    get: () => ({ enabled: usable() !== null })
  };
  ctx.registerCommand({ id: "core-plugin.documentLanguages", title: "Document languages…", event: EVENT, state });
  ctx.place({ commandId: "core-plugin.documentLanguages", menu: "file", group: "document", order: 80 });
}

// spreadsheet.ts
var loadFiles = () => Promise.resolve().then(() => (init_spreadsheet_files_core(), exports_spreadsheet_files_core));
var EVENTS = { workbook: "core-plugin/spreadsheet.exportWorkbook", csv: "core-plugin/spreadsheet.exportCsv", import: "core-plugin/spreadsheet.import" };
var XLSX_MIME2 = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
var fill = (text, params) => Object.entries(params ?? {}).reduce((out, [key, value]) => out.split(`{${key}}`).join(String(value)), text);
function pickFile(accept) {
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = accept;
    input.style.display = "none";
    let settled = false;
    const finish = (value) => {
      if (settled)
        return;
      settled = true;
      input.remove();
      resolve(value);
    };
    input.addEventListener("change", async () => {
      const file = input.files?.[0];
      finish(file ? { name: file.name, bytes: new Uint8Array(await file.arrayBuffer()) } : null);
    });
    input.addEventListener("cancel", () => finish(null));
    document.body.appendChild(input);
    input.click();
  });
}
async function saveBytes(ctx, bytes, name, mimeType, filter) {
  const files = ctx.getServices().files;
  if (files.saveBinaryFile)
    return (await files.saveBinaryFile(bytes, { suggestedName: name, mimeType, filters: [filter] }))?.name ?? null;
  const url = URL.createObjectURL(new Blob([bytes], { type: mimeType }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1e4);
  return name;
}
var stem = (file) => file.replace(/\.[^.]*$/, "");
var slug = (text) => text.replace(/[^\p{L}\p{N}._ -]+/gu, "_").trim() || "model";
var designates = (name, sheet) => [sheet.name, sheet.schema, sheet.schema?.split(".").pop()].some((candidate) => candidate && candidate.toLowerCase() === name.trim().toLowerCase());
function registerSpreadsheet(ctx, runtime, activeDocId, activeViewKey) {
  const t = (key, params) => fill(ctx.i18n.t(`spreadsheet.${key}`), params);
  const translate = (key, params) => fill(ctx.i18n.t(key), params);
  const dialogs = () => ctx.getServices().dialogs;
  const ok = () => [{ id: "ok", label: t("ok") }];
  const usable = () => {
    const docId = activeDocId();
    return docId && runtime.isOpen(docId) ? docId : null;
  };
  const writable = async (docId) => {
    if (!runtime.isReadOnly(docId))
      return true;
    await dialogs()?.choose({ title: t("importTitle"), message: t("readOnly"), choices: ok() });
    return false;
  };
  const fail = async (title, error) => {
    console.error("[core-plugin] spreadsheet", error);
    await dialogs()?.choose({ title, message: error instanceof Error ? error.message : String(error), choices: ok() });
  };
  async function tellSkipped(files, result, done) {
    const lines = files.skippedLines(result.skipped, translate);
    const message = lines.length > 0 ? [done, "", t("notExportedIntro"), ...lines.map((line) => `- ${line}`)].join(`
`) : done;
    await dialogs()?.choose({ title: lines.length > 0 ? t("notExported") : t("exported"), message, choices: ok() });
  }
  ctx.registerHandler(EVENTS.workbook, async () => {
    const docId = usable();
    if (!docId)
      return;
    try {
      const files = await loadFiles();
      const result = await runtime.exportSheets(docId);
      const name = await saveBytes(ctx, files.sheetsToXlsx(result.sheets), `${slug("model")}.xlsx`, XLSX_MIME2, { name: ctx.i18n.t("spreadsheet.file.workbook"), extensions: ["xlsx"] });
      if (name)
        await tellSkipped(files, result, t("exportedBody", { count: result.sheets.length, file: name }));
    } catch (error) {
      await fail(t("exportFailed"), error);
    }
  });
  ctx.registerHandler(EVENTS.csv, async () => {
    const docId = usable();
    if (!docId)
      return;
    try {
      const files = await loadFiles();
      const result = await runtime.exportSheets(docId);
      if (result.sheets.length === 0)
        return;
      const view = activeViewKey(docId)?.replace(/:\d+$/, "");
      let sheet = view ? result.sheets.find((entry) => designates(view.split(":").pop() ?? view, entry)) : undefined;
      if (!sheet) {
        const choice = await dialogs()?.choose({
          title: t("pickTable"),
          message: t("pickTableMessage"),
          choices: [...result.sheets.map((entry) => ({ id: entry.name, label: entry.name })), { id: "", label: t("cancel"), variant: "outline" }]
        });
        sheet = result.sheets.find((entry) => entry.name === choice);
      }
      if (!sheet)
        return;
      const csv = files.sheetToCsv(sheet);
      const name = await saveBytes(ctx, new TextEncoder().encode(csv), `${slug(sheet.name)}.csv`, "text/csv", { name: ctx.i18n.t("spreadsheet.file.csv"), extensions: ["csv"] });
      if (name)
        await tellSkipped(files, result, t("exportedCsvBody", { count: sheet.rows.length, sheet: sheet.name, file: name }));
    } catch (error) {
      await fail(t("exportFailed"), error);
    }
  });
  ctx.registerHandler(EVENTS.import, async () => {
    const docId = usable();
    if (!docId || !await writable(docId))
      return;
    const picked = await pickFile(".xlsx,.csv,.tsv,.txt,text/csv");
    if (!picked)
      return;
    let report;
    let sheets;
    try {
      const files = await loadFiles();
      if (/\.xlsx$/i.test(picked.name))
        sheets = files.xlsxToSheets(picked.bytes);
      else {
        const model = (await runtime.exportSheets(docId)).sheets;
        let table = model.find((entry) => designates(stem(picked.name), entry))?.name;
        if (!table) {
          const choice = await dialogs()?.choose({
            title: t("importTitle"),
            message: t("csvTable", { file: picked.name }),
            choices: [...model.map((entry) => ({ id: entry.name, label: entry.name })), { id: "", label: t("cancel"), variant: "outline" }]
          });
          table = choice || undefined;
        }
        if (!table)
          return;
        sheets = [files.csvToSheet(table, files.decodeText(picked.bytes))];
      }
      if (sheets.length === 0) {
        await dialogs()?.choose({ title: t("importTitle"), message: t("noSheet"), choices: ok() });
        return;
      }
      report = await runtime.importSheets(docId, sheets, { dryRun: true });
      const apply = report.ok && report.created + report.updated > 0;
      const place = apply && runtime.hasImportFollowUp();
      const placeFirst = place && await runtime.suggestsImportFollowUp(docId);
      const placing = { id: "place", label: t("applyAndPlace"), ...placeFirst ? {} : { variant: "outline" } };
      const applying = { id: "apply", label: t("apply"), ...placeFirst ? { variant: "outline" } : {} };
      const answer = await dialogs()?.choose({
        title: t("previewTitle"),
        message: files.previewMessage(report, translate),
        choices: apply ? [
          ...placeFirst ? [placing, applying] : place ? [applying, placing] : [applying],
          { id: "cancel", label: t("cancel"), variant: "outline" }
        ] : ok()
      });
      if (!apply || answer !== "apply" && answer !== "place")
        return;
      report = await runtime.importSheets(docId, sheets, { place: answer === "place" });
      if (!report.ok) {
        await dialogs()?.choose({ title: t("importRefused"), message: files.previewMessage(report, translate), choices: ok() });
        return;
      }
      ctx.getServices().notifications.notify(t("importDone"), t("importDoneBody", { created: report.created, updated: report.updated, unchanged: report.unchanged }));
    } catch (error) {
      await fail(t("importRefused"), error);
    }
  });
  ctx.ui.define({
    states: {
      spreadsheetState: {
        subscribe: (listener) => runtime.onChange(null, () => listener()),
        get: () => ({ enabled: usable() !== null })
      }
    }
  });
}
// ../ui.json
var ui_default = {
  version: 1,
  messages: {
    en: {
      "spreadsheet.exportWorkbook": "Export the model as a workbook (Excel)…",
      "spreadsheet.exportCsv": "Export a table as CSV…",
      "spreadsheet.import": "Import a workbook or a CSV…",
      "spreadsheet.readOnly": "This document is read only.",
      "spreadsheet.pickTable": "Which table?",
      "spreadsheet.pickTableMessage": "The CSV holds the rows of one table.",
      "spreadsheet.cancel": "Cancel",
      "localized.source": "Source language",
      "localized.languages": "Languages",
      "localized.others": "Other languages",
      "localized.addOther": "Add {language} to the document languages",
      "localized.remove": "Remove the text in {language}",
      "localized.add": "+ language",
      "spreadsheet.ok": "OK",
      "spreadsheet.exported": "Export done",
      "spreadsheet.exportedBody": "{count} table(s) written to {file}.",
      "spreadsheet.exportedCsvBody": "{count} row(s) of {sheet} written to {file}.",
      "spreadsheet.notExported": "Not exported",
      "spreadsheet.notExportedIntro": "The file leaves out the following; nothing of it is lost from the model:",
      "spreadsheet.skippedSchema": "{schema}: {reason}",
      "spreadsheet.skippedProperty": "{schema}.{property}: {reason}",
      "spreadsheet.more": "and {count} more",
      "spreadsheet.exportFailed": "Export failed",
      "spreadsheet.importTitle": "Import",
      "spreadsheet.unreadable": "The file could not be read: {reason}",
      "spreadsheet.noSheet": "The file holds no sheet.",
      "spreadsheet.csvTable": "Which table does {file} hold?",
      "spreadsheet.previewTitle": "Preview of the import",
      "spreadsheet.previewOk": "{created} to create, {updated} to update, {unchanged} unchanged. Nothing is written until you apply. An import is one step you can undo; it never deletes.",
      "spreadsheet.previewNothing": "Nothing to change: every row is already in the model.",
      "spreadsheet.previewRefused": "{refused} row(s) refused: the whole import is refused and nothing is written. Fix the file and import it again.",
      "spreadsheet.refusedRow": "{sheet}, line {line} ({name}): {reason}",
      "spreadsheet.refusedSheet": "{sheet}: {message}",
      "spreadsheet.refusedGeneric": "{message}",
      "spreadsheet.apply": "Import",
      "spreadsheet.applyAndPlace": "Import and place in the graph",
      "spreadsheet.importDone": "Import done",
      "spreadsheet.importDoneBody": "{created} created, {updated} updated, {unchanged} unchanged.",
      "spreadsheet.importRefused": "Import refused",
      "spreadsheet.notRun": "not written",
      "spreadsheet.file.workbook": "Excel workbook",
      "spreadsheet.file.csv": "CSV"
    },
    fr: {
      "spreadsheet.exportWorkbook": "Exporter le modèle en classeur (Excel)…",
      "spreadsheet.exportCsv": "Exporter une table en CSV…",
      "spreadsheet.import": "Importer un classeur ou un CSV…",
      "spreadsheet.readOnly": "Ce document est en lecture seule.",
      "spreadsheet.pickTable": "Quelle table ?",
      "spreadsheet.pickTableMessage": "Le CSV contient les lignes d'une seule table.",
      "spreadsheet.cancel": "Annuler",
      "localized.source": "Langue source",
      "localized.languages": "Langues",
      "localized.others": "Autres langues",
      "localized.addOther": "Ajouter {language} aux langues du document",
      "localized.remove": "Supprimer le texte en {language}",
      "localized.add": "+ langue",
      "spreadsheet.ok": "OK",
      "spreadsheet.exported": "Export terminé",
      "spreadsheet.exportedBody": "{count} table(s) écrite(s) dans {file}.",
      "spreadsheet.exportedCsvBody": "{count} ligne(s) de {sheet} écrite(s) dans {file}.",
      "spreadsheet.notExported": "Non exporté",
      "spreadsheet.notExportedIntro": "Le fichier ne contient pas ce qui suit; rien n'est perdu dans le modèle :",
      "spreadsheet.skippedSchema": "{schema} : {reason}",
      "spreadsheet.skippedProperty": "{schema}.{property} : {reason}",
      "spreadsheet.more": "et {count} autre(s)",
      "spreadsheet.exportFailed": "Échec de l'export",
      "spreadsheet.importTitle": "Import",
      "spreadsheet.unreadable": "Le fichier n'a pas pu être lu : {reason}",
      "spreadsheet.noSheet": "Le fichier ne contient aucune feuille.",
      "spreadsheet.csvTable": "Quelle table contient {file} ?",
      "spreadsheet.previewTitle": "Aperçu de l'import",
      "spreadsheet.previewOk": "{created} à créer, {updated} à modifier, {unchanged} inchangée(s). Rien n'est écrit tant que vous n'appliquez pas. Un import est une seule étape que vous pouvez annuler; il ne supprime jamais rien.",
      "spreadsheet.previewNothing": "Rien à changer : toutes les lignes sont déjà dans le modèle.",
      "spreadsheet.previewRefused": "{refused} ligne(s) refusée(s) : l'import entier est refusé et rien n'est écrit. Corrigez le fichier et importez-le à nouveau.",
      "spreadsheet.refusedRow": "{sheet}, ligne {line} ({name}) : {reason}",
      "spreadsheet.refusedSheet": "{sheet} : {message}",
      "spreadsheet.refusedGeneric": "{message}",
      "spreadsheet.apply": "Importer",
      "spreadsheet.applyAndPlace": "Importer et placer dans le graphe",
      "spreadsheet.importDone": "Import terminé",
      "spreadsheet.importDoneBody": "{created} créée(s), {updated} modifiée(s), {unchanged} inchangée(s).",
      "spreadsheet.importRefused": "Import refusé",
      "spreadsheet.notRun": "non écrite",
      "spreadsheet.file.workbook": "Classeur Excel",
      "spreadsheet.file.csv": "CSV"
    }
  },
  commands: [
    { id: "exportWorkbook", title: "spreadsheet.exportWorkbook", event: "core-plugin/spreadsheet.exportWorkbook", state: { ref: "spreadsheetState" } },
    { id: "exportCsv", title: "spreadsheet.exportCsv", event: "core-plugin/spreadsheet.exportCsv", state: { ref: "spreadsheetState" } },
    { id: "importSheets", title: "spreadsheet.import", event: "core-plugin/spreadsheet.import", state: { ref: "spreadsheetState" } }
  ],
  placements: [
    { commandId: "exportWorkbook", menu: "file", group: "document", order: 81 },
    { commandId: "exportCsv", menu: "file", group: "document", order: 82 },
    { commandId: "importSheets", menu: "file", group: "document", order: 83 }
  ]
};

// localized.tsx
var NONE = [];
var fieldStyle = { width: "100%", background: "transparent", color: "inherit", font: "inherit", border: "none" };
var tagStyle = { opacity: 0.6, fontSize: "0.75em", marginLeft: 4, textTransform: "uppercase" };
var buttonStyle = { ...fieldStyle, width: "auto", cursor: "pointer", opacity: 0.6 };
function registerLocalizedTypes(ctx, runtime, activeDocId) {
  const subscribe = (listener) => runtime.onChange(null, () => listener());
  const snapshot = () => {
    const docId = activeDocId();
    return docId ? runtime.languagesOf(docId) : NONE;
  };
  const useDocumentLanguages = () => useSyncExternalStore(subscribe, snapshot, () => NONE);
  const useText = () => {
    ctx.hooks.useT();
    return (key, params) => ctx.i18n.t(`localized.${key}`).replace(/\{(\w+)\}/g, (m, name) => params?.[name] ?? m);
  };
  const addLanguages = async (languages) => {
    const docId = activeDocId();
    if (!docId)
      return;
    const current = runtime.languagesOf(docId);
    await runtime.setLanguages(docId, validateLanguages([...current, ...languages.filter((l) => !current.includes(l))]));
  };
  const make = (id, multiline) => {
    const Display = ({ value, config }) => {
      useText();
      const r = resolveIn(value, displayLanguages(ctx.i18n.locale, useDocumentLanguages(), config?.fallback));
      return /* @__PURE__ */ jsxDEV("span", {
        style: multiline ? { whiteSpace: "pre-wrap" } : undefined,
        children: [
          r.text,
          r.isFallback && r.language ? /* @__PURE__ */ jsxDEV("span", {
            style: tagStyle,
            children: r.language
          }, undefined, false, undefined, this) : null
        ]
      }, undefined, true, undefined, this);
    };
    const Editor = ({ value, config, onChange, onCommit, disabled, autoFocus, label }) => {
      const t = useText();
      const documentLanguages = useDocumentLanguages();
      const [all, setAll] = useState(false);
      const [adding, setAdding] = useState("");
      const [error, setError] = useState(null);
      const map = asLocalized(value);
      const order = displayLanguages(ctx.i18n.locale, documentLanguages, config?.fallback);
      const language = order[0];
      const languages = editorLanguages(language, documentLanguages, map, config?.fallback);
      const others = otherLanguages(documentLanguages, map);
      const placeholder = resolveIn(map, order);
      const source = documentLanguages[0];
      const docId = activeDocId();
      const canAdd = documentLanguages.length > 0 && !disabled && docId !== null && !runtime.isReadOnly(docId);
      const commit = (next) => {
        onChange(next);
        onCommit?.(next);
      };
      const add = (languages) => void addLanguages(languages).then(() => {
        setAdding("");
        setError(null);
      }, (e) => setError(e instanceof Error ? e.message : String(e)));
      const field = (lang, focus) => {
        const props = {
          "aria-label": `${label ?? ""} (${lang})`,
          value: map[lang] ?? "",
          disabled,
          autoFocus: focus,
          placeholder: lang === language && placeholder.isFallback ? placeholder.text : undefined,
          style: fieldStyle,
          onChange: (e) => onChange(setLocalized(map, lang, e.target.value)),
          onBlur: (e) => onCommit?.(setLocalized(map, lang, e.target.value))
        };
        return multiline ? /* @__PURE__ */ jsxDEV("textarea", {
          rows: 3,
          ...props
        }, undefined, false, undefined, this) : /* @__PURE__ */ jsxDEV("input", {
          ...props,
          onKeyDown: (e) => e.key === "Enter" && onCommit?.(setLocalized(map, lang, e.target.value))
        }, undefined, false, undefined, this);
      };
      const tag = (lang) => /* @__PURE__ */ jsxDEV("span", {
        style: { ...tagStyle, marginLeft: 0, minWidth: 22, fontWeight: lang === source ? 700 : undefined },
        title: lang === source ? t("source") : undefined,
        children: lang
      }, undefined, false, undefined, this);
      const row = { display: "flex", alignItems: multiline ? "flex-start" : "center", gap: 4 };
      return /* @__PURE__ */ jsxDEV("div", {
        style: { display: "flex", flexDirection: "column", gap: 2, width: "100%" },
        children: [
          (all ? languages : [language]).map((lang, i) => /* @__PURE__ */ jsxDEV("div", {
            style: row,
            children: [
              tag(lang),
              field(lang, Boolean(autoFocus) && i === 0),
              i === 0 ? /* @__PURE__ */ jsxDEV("button", {
                type: "button",
                onClick: () => setAll(!all),
                title: t("languages"),
                style: buttonStyle,
                children: all ? "−" : "+"
              }, undefined, false, undefined, this) : null
            ]
          }, lang, true, undefined, this)),
          all && others.length > 0 ? /* @__PURE__ */ jsxDEV(Fragment, {
            children: [
              /* @__PURE__ */ jsxDEV("span", {
                style: { ...tagStyle, marginLeft: 0, textTransform: undefined },
                children: t("others")
              }, undefined, false, undefined, this),
              others.map((lang) => /* @__PURE__ */ jsxDEV("div", {
                style: row,
                children: [
                  tag(lang),
                  /* @__PURE__ */ jsxDEV("span", {
                    style: { flex: 1, opacity: 0.6, whiteSpace: multiline ? "pre-wrap" : undefined },
                    children: map[lang]
                  }, undefined, false, undefined, this),
                  canAdd ? /* @__PURE__ */ jsxDEV("button", {
                    type: "button",
                    onClick: () => add([lang]),
                    title: t("addOther", { language: lang }),
                    style: buttonStyle,
                    children: "+"
                  }, undefined, false, undefined, this) : null,
                  !disabled ? /* @__PURE__ */ jsxDEV("button", {
                    type: "button",
                    onClick: () => commit(setLocalized(map, lang, "")),
                    title: t("remove", { language: lang }),
                    style: buttonStyle,
                    children: "×"
                  }, undefined, false, undefined, this) : null
                ]
              }, lang, true, undefined, this))
            ]
          }, undefined, true, undefined, this) : null,
          all && canAdd ? /* @__PURE__ */ jsxDEV("div", {
            style: row,
            children: /* @__PURE__ */ jsxDEV("input", {
              "aria-label": t("add"),
              placeholder: t("add"),
              value: adding,
              style: { ...fieldStyle, opacity: 0.8 },
              onChange: (e) => {
                setAdding(e.target.value);
                setError(null);
              },
              onKeyDown: (e) => {
                if (e.key !== "Enter")
                  return;
                const next = parseLanguageList(adding);
                if (next.length > 0)
                  add(next);
              }
            }, undefined, false, undefined, this)
          }, undefined, false, undefined, this) : null,
          error ? /* @__PURE__ */ jsxDEV("span", {
            style: { ...tagStyle, marginLeft: 0, textTransform: undefined, color: "var(--destructive, #c00)", opacity: 1 },
            children: error
          }, undefined, false, undefined, this) : null
        ]
      }, undefined, true, undefined, this);
    };
    ctx.registerValueType({
      id,
      name: multiline ? "Localized markdown" : "Localized text",
      defaultValue: {},
      format: (value, c) => resolveIn(value, displayLanguages(c.locale, snapshot(), c.config?.fallback)).text,
      parse: (raw) => setLocalized({}, displayLanguages(ctx.i18n.locale, snapshot())[0], raw),
      Display,
      Editor
    });
  };
  make("localized_string", false);
  make("localized_markdown", true);
}

// enumSet.tsx
function toggleInSet(current, value, options) {
  const set = new Set(Array.isArray(current) ? current.map(String) : []);
  if (set.has(value))
    set.delete(value);
  else
    set.add(value);
  const ordered = options.filter((o) => set.has(o));
  return [...ordered, ...[...set].filter((v) => !options.includes(v))];
}
var chip = { display: "inline-block", padding: "0 6px", marginRight: 4, borderRadius: 8, border: "1px solid currentColor", opacity: 0.8, fontSize: "0.85em" };
function registerEnumSetType(ctx) {
  const useLabel = () => {
    const t = ctx.hooks.useT();
    return (o) => o.label ? typeof t === "function" ? t(o.label) : o.label : o.value;
  };
  const values = (v) => Array.isArray(v) ? v.map(String) : [];
  const Display = ({ value, config }) => {
    const label = useLabel();
    const opts = config?.options ?? [];
    return /* @__PURE__ */ jsxDEV("span", {
      children: values(value).map((v) => /* @__PURE__ */ jsxDEV("span", {
        style: chip,
        children: label(opts.find((o) => o.value === v) ?? { value: v })
      }, v, false, undefined, this))
    }, undefined, false, undefined, this);
  };
  const Editor = ({ value, config, onChange, onCommit, disabled }) => {
    const label = useLabel();
    const opts = config?.options ?? [];
    const chosen = new Set(values(value));
    return /* @__PURE__ */ jsxDEV("div", {
      style: { display: "flex", flexWrap: "wrap", gap: 8 },
      children: opts.map((o) => /* @__PURE__ */ jsxDEV("label", {
        style: { display: "inline-flex", alignItems: "center", gap: 4, cursor: "pointer" },
        children: [
          /* @__PURE__ */ jsxDEV("input", {
            type: "checkbox",
            checked: chosen.has(o.value),
            disabled,
            onChange: () => {
              const next = toggleInSet(value, o.value, opts.map((x) => x.value));
              onChange(next);
              onCommit?.(next);
            }
          }, undefined, false, undefined, this),
          o.iconPath ? /* @__PURE__ */ jsxDEV("svg", {
            viewBox: "0 0 24 24",
            width: "14",
            height: "14",
            fill: "none",
            stroke: "currentColor",
            strokeWidth: "2",
            strokeLinecap: "round",
            strokeLinejoin: "round",
            "aria-hidden": "true",
            children: /* @__PURE__ */ jsxDEV("path", {
              d: o.iconPath
            }, undefined, false, undefined, this)
          }, undefined, false, undefined, this) : null,
          label(o)
        ]
      }, o.value, true, undefined, this))
    }, undefined, false, undefined, this);
  };
  ctx.registerValueType({
    id: "enum_set",
    name: "Set of choices",
    defaultValue: [],
    format: (value) => values(value).join(", "),
    parse: (raw) => Array.from(new Set(String(raw).split(",").map((s) => s.trim()).filter(Boolean))),
    Display,
    Editor
  });
}

// tagValue.ts
function normalizeTag(raw) {
  return raw.trim().replace(/^#+/, "").replace(/\s+/g, "-");
}
function tagList(value) {
  return Array.isArray(value) ? value.map(String).filter(Boolean) : [];
}
function addTags(current, raw) {
  const out = tagList(current);
  for (const part of raw.split(",")) {
    const tag = normalizeTag(part);
    if (tag && !out.includes(tag))
      out.push(tag);
  }
  return out;
}
function removeTag(current, tag) {
  return tagList(current).filter((t) => t !== tag);
}
function suggestTags(known, chosen, draft, limit = 8) {
  const taken = new Set(tagList(chosen));
  const q = normalizeTag(draft).toLowerCase();
  return [...new Set(known)].filter((t) => t && !taken.has(t) && t.toLowerCase().includes(q)).sort((a, b) => {
    const pa = a.toLowerCase().startsWith(q) ? 0 : 1;
    const pb = b.toLowerCase().startsWith(q) ? 0 : 1;
    return pa - pb || a.localeCompare(b);
  }).slice(0, limit);
}

// tagSet.tsx
var tagsOf = (value) => typeof value === "string" ? value ? [value] : [] : tagList(value);
var chip2 = { display: "inline-flex", alignItems: "center", gap: 2, padding: "0 6px", marginRight: 4, borderRadius: 8, border: "1px solid currentColor", fontSize: "0.85em", opacity: 0.85 };
function registerTagSetType(ctx, runtime, activeDocId) {
  const load = async (config) => {
    const docId = activeDocId();
    if (!docId || !runtime.isOpen(docId))
      return [];
    const out = new Set;
    for (const s of config?.sources ?? []) {
      try {
        const r = await runtime.mcl.runCommand(runtime.locatorOf(docId), { kind: "query", schema: s.schema });
        for (const row of r.after)
          for (const t of tagsOf(row[s.key]))
            out.add(t);
      } catch (error) {
        if (error?.code !== "unknown_schema")
          throw error;
      }
    }
    return [...out];
  };
  const useKnown = (config) => {
    const [known, setKnown] = useState([]);
    useEffect(() => {
      let alive = true;
      const refresh = (attempt = 0) => void load(config).then((k) => alive && setKnown(k), () => alive && attempt < 10 && setTimeout(() => refresh(attempt + 1), 50 * (attempt + 1)));
      refresh();
      const off = runtime.onChange(null, () => refresh());
      return () => {
        alive = false;
        off();
      };
    }, [JSON.stringify(config?.sources ?? [])]);
    return known;
  };
  const Display = ({ value }) => /* @__PURE__ */ jsxDEV("span", {
    children: tagsOf(value).map((t) => /* @__PURE__ */ jsxDEV("span", {
      style: chip2,
      children: [
        "#",
        t
      ]
    }, t, true, undefined, this))
  }, undefined, false, undefined, this);
  const Editor = ({ value, config, onChange, onCommit, disabled, autoFocus, label }) => {
    const known = useKnown(config);
    const [draft, setDraft] = useState("");
    const [open, setOpen] = useState(false);
    const [active, setActive] = useState(0);
    const single = !!config?.single;
    const tags = tagsOf(value);
    const suggestions = open ? suggestTags(known, tags, draft) : [];
    const commit = (list) => {
      const next = single ? list[list.length - 1] ?? "" : list;
      onChange(next);
      onCommit?.(next);
    };
    const add = (raw) => {
      const next = addTags(single ? [] : tags, raw);
      setDraft("");
      setActive(0);
      if (single ? next.length > 0 && next[next.length - 1] !== tags[0] : next.length !== tags.length)
        commit(next);
    };
    return /* @__PURE__ */ jsxDEV("div", {
      style: { position: "relative" },
      children: [
        /* @__PURE__ */ jsxDEV("div", {
          style: { display: "flex", flexWrap: "wrap", alignItems: "center", gap: 4, border: "1px solid currentColor", borderRadius: 6, padding: "2px 4px", opacity: disabled ? 0.6 : 1 },
          children: [
            tags.map((t) => /* @__PURE__ */ jsxDEV("span", {
              style: chip2,
              children: [
                "#",
                t,
                !disabled && /* @__PURE__ */ jsxDEV("button", {
                  type: "button",
                  "aria-label": `Remove ${t}`,
                  onClick: () => commit(removeTag(tags, t)),
                  style: { border: 0, background: "none", color: "inherit", cursor: "pointer", padding: 0 },
                  children: "×"
                }, undefined, false, undefined, this)
              ]
            }, t, true, undefined, this)),
            /* @__PURE__ */ jsxDEV("input", {
              "aria-label": label,
              value: draft,
              disabled,
              autoFocus,
              placeholder: tags.length ? "" : "#tag",
              style: { flex: 1, minWidth: 60, border: 0, outline: "none", background: "transparent", color: "inherit" },
              onFocus: () => setOpen(true),
              onBlur: () => setTimeout(() => setOpen(false), 150),
              onChange: (e) => {
                const v = e.target.value;
                if (v.includes(","))
                  add(v);
                else {
                  setDraft(v);
                  setActive(0);
                  setOpen(true);
                }
              },
              onKeyDown: (e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  const pick = suggestions[active];
                  if (pick && draft)
                    add(pick);
                  else if (draft.trim())
                    add(draft);
                } else if (e.key === "Tab" && draft && suggestions[active]) {
                  e.preventDefault();
                  add(suggestions[active]);
                } else if (e.key === "ArrowDown") {
                  e.preventDefault();
                  setActive((a) => Math.min(a + 1, suggestions.length - 1));
                } else if (e.key === "ArrowUp") {
                  e.preventDefault();
                  setActive((a) => Math.max(a - 1, 0));
                } else if (e.key === "Backspace" && !draft && tags.length) {
                  commit(tags.slice(0, -1));
                } else if (e.key === "Escape")
                  setOpen(false);
              }
            }, undefined, false, undefined, this)
          ]
        }, undefined, true, undefined, this),
        suggestions.length > 0 && /* @__PURE__ */ jsxDEV("div", {
          role: "listbox",
          style: { position: "absolute", zIndex: 50, left: 0, right: 0, marginTop: 2, background: "var(--popover, Canvas)", color: "var(--popover-foreground, CanvasText)", border: "1px solid currentColor", borderRadius: 6, maxHeight: 180, overflowY: "auto" },
          children: suggestions.map((s, i) => /* @__PURE__ */ jsxDEV("div", {
            role: "option",
            "aria-selected": i === active,
            onMouseDown: (e) => {
              e.preventDefault();
              add(s);
            },
            style: { padding: "2px 8px", cursor: "pointer", opacity: i === active ? 1 : 0.75, fontWeight: i === active ? 600 : 400 },
            children: [
              "#",
              s
            ]
          }, s, true, undefined, this))
        }, undefined, false, undefined, this)
      ]
    }, undefined, true, undefined, this);
  };
  ctx.registerValueType({
    id: "tag_set",
    name: "Tags",
    defaultValue: [],
    format: (value) => tagsOf(value).join(", "),
    parse: (raw) => addTags([], String(raw)),
    Display,
    Editor
  });
}

// ../../../packages/document-runtime-core/routing.ts
var shortName2 = (name) => {
  const text = String(name ?? "");
  return text.slice(text.lastIndexOf(".") + 1);
};
function find(manifests, schema) {
  const dot = schema.indexOf(".");
  const qualifier = dot >= 0 ? schema.slice(0, dot) : undefined;
  const name = dot >= 0 ? schema.slice(dot + 1) : schema;
  for (const manifest of manifests) {
    if (qualifier !== undefined && String(manifest.namespace) !== qualifier)
      continue;
    const definition = (manifest.schemas ?? []).find((entry) => entry.name === name);
    if (definition)
      return { namespace: String(manifest.namespace), definition };
  }
  return;
}
function operation(namespace, definition, name) {
  const declared = definition.crud?.[name];
  if (declared === "none")
    return null;
  return typeof declared === "string" && declared !== "generated" ? declared : `${namespace}/${name}_${definition.name}`;
}
function propertyOf(manifests, definition, key) {
  const own = (definition.properties ?? []).find((property) => property.name === key);
  if (own || !definition.extends)
    return own;
  const parent = find(manifests, shortName2(definition.extends));
  return parent && propertyOf(manifests, parent.definition, key);
}
function facetRoute(manifests, schema, namespace, property) {
  const manifest = manifests.find((entry) => String(entry.namespace) === namespace);
  const facet = (manifest?.schemas ?? []).find((entry) => entry.facet_of && shortName2(entry.facet_of) === shortName2(schema) && (entry.properties ?? []).some((p) => p.name === property));
  if (!facet)
    return null;
  const action = operation(namespace, facet, "update");
  return action ? { action, param: property } : null;
}
function declaredProperty(manifests, schema, key) {
  const dot = key.indexOf(".");
  if (dot < 0) {
    const found = find(manifests, schema);
    return found && propertyOf(manifests, found.definition, key);
  }
  const manifest = manifests.find((entry) => String(entry.namespace) === key.slice(0, dot));
  const property = key.slice(dot + 1);
  for (const entry of manifest?.schemas ?? []) {
    if (!entry.facet_of || shortName2(entry.facet_of) !== shortName2(schema))
      continue;
    const found = entry.properties?.find((p) => p.name === property);
    if (found)
      return found;
  }
  return;
}
function emptyValue(manifests, schema, key) {
  return declaredProperty(manifests, schema, key)?.default_value ?? null;
}
function withoutUnset(manifests, schema, row) {
  return Object.fromEntries(Object.entries(row).filter(([key, value]) => {
    const unset = declaredProperty(manifests, schema, key)?.null_value;
    return unset === undefined || unset === null || value !== unset;
  }));
}
function routeEdit(manifests, schema, key) {
  const dot = key.indexOf(".");
  if (dot >= 0)
    return facetRoute(manifests, schema, key.slice(0, dot), key.slice(dot + 1));
  const found = find(manifests, schema);
  if (!found)
    return null;
  const updatedBy = propertyOf(manifests, found.definition, key)?.updated_by;
  if (typeof updatedBy === "string")
    return { action: updatedBy, param: key };
  const action = operation(found.namespace, found.definition, "update");
  return action ? { action, param: key } : null;
}
function routeCreate(manifests, schema) {
  const found = find(manifests, schema);
  return found ? operation(found.namespace, found.definition, "create") : null;
}
function routeDelete(manifests, schema) {
  const found = find(manifests, schema);
  return found ? operation(found.namespace, found.definition, "delete") : null;
}

// ../../../scripts/schema-properties.ts
function effectiveSchemas(schemas) {
  const byName = new Map(schemas.map((schema) => [schema.name, schema]));
  const resolved = new Map;
  const visiting = new Set;
  function resolve(schema) {
    const cached = resolved.get(schema.name);
    if (cached)
      return cached;
    if (visiting.has(schema.name))
      throw new Error(`Cyclic schema inheritance: ${schema.name}`);
    visiting.add(schema.name);
    const parent = schema.extends ? byName.get(schema.extends) : undefined;
    if (schema.extends && !parent)
      throw new Error(`Unknown parent schema: ${schema.extends}`);
    const properties = new Map;
    for (const property of parent ? resolve(parent).properties ?? [] : [])
      properties.set(property.name, property);
    for (const property of schema.properties ?? [])
      properties.set(property.name, property);
    const result = { ...schema, properties: [...properties.values()] };
    visiting.delete(schema.name);
    resolved.set(schema.name, result);
    return result;
  }
  return schemas.map(resolve);
}

// properties.ts
var LOCALIZED_TYPES = new Set(["localized_string", "localized_markdown"]);
var BASE_SCALARS = new Set(["string", "number", "integer", "boolean"]);
var SEED_LANGUAGE = "en";
function registerProperties(ctx, runtime, docsModel, writer) {
  const singletonsByPlugin = new Map;
  const schemaDefs = new Map;
  const authoredDefs = new Map;
  const scalarExtends = new Map;
  const scalarEnums = new Map;
  let selection = null;
  const cache = new Map;
  const listeners = new Set;
  const notify = () => listeners.forEach((l) => l());
  const activeDocId = () => {
    const id = docsModel.get().activeDocId;
    return id && runtime.isOpen(id) ? id : null;
  };
  const query = async (docId, schema, filters) => {
    const result = await runtime.mcl.runCommand(runtime.locatorOf(docId), { kind: "query", schema, ...filters ? { filters } : {} });
    return result.after.map(runtime.flattenFacets);
  };
  let generation = 0;
  const refresh = async () => {
    const gen = ++generation;
    const docId = activeDocId();
    const next = new Map;
    if (docId) {
      const singletons = [...singletonsByPlugin.values()].flat();
      for (const schema of singletons) {
        try {
          next.set(`singleton_${schema}`, (await query(docId, schema))[0] ?? null);
        } catch {
          next.set(`singleton_${schema}`, null);
        }
      }
      if (selection && selection.docId === docId) {
        try {
          const row = (await query(docId, selection.schema, { id: selection.id }))[0] ?? null;
          next.set(`selected_${selection.schema}`, row);
          if (!row)
            selection = null;
        } catch {
          selection = null;
        }
      }
    }
    if (gen !== generation)
      return;
    cache.clear();
    next.forEach((v, k) => cache.set(k, v));
    notify();
  };
  runtime.onChange(null, () => void refresh());
  docsModel.subscribe(() => void refresh());
  const source = (get) => ({
    get,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    }
  });
  const selectedId = source(() => selection && selection.docId === activeDocId() ? selection.id : null);
  const values = { selectedId };
  const defineFor = (schema, singleton) => {
    const key = singleton ? `singleton_${schema}` : `selected_${schema}`;
    if (values[key])
      return;
    const binding = source(() => cache.get(key) ?? null);
    values[key] = binding;
    ctx.ui.define({ values: { ...values } });
  };
  ctx.ui.define({ values: { selectedId } });
  function trackSchemas(pluginId, input) {
    const pkg = Array.isArray(input) ? { schemas: input } : input;
    for (const s of pkg.scalar_types ?? []) {
      const name = String(s.name ?? "");
      if (name && typeof s.extends === "string")
        scalarExtends.set(name, s.extends);
      if (name && Array.isArray(s.enum))
        scalarEnums.set(name, s.enum.map(String));
    }
    const schemas = pkg.schemas ?? [];
    const singles = [];
    for (const s of schemas) {
      const name = String(s.name ?? "");
      if (!name)
        continue;
      authoredDefs.set(name, s);
      if (s.singleton === true)
        singles.push(name);
      defineFor(name, s.singleton === true);
      registerPropertyHandler(name, s.singleton === true);
    }
    singletonsByPlugin.set(pluginId, singles);
    schemaDefs.clear();
    for (const s of effectiveSchemas([...authoredDefs.values()])) {
      schemaDefs.set(s.name, s);
    }
    refresh();
  }
  const enumOf = (type) => {
    let current = type;
    for (let i = 0;i < 16 && current; i++) {
      const e = scalarEnums.get(current);
      if (e)
        return e;
      current = scalarExtends.get(current) ?? "";
    }
    return;
  };
  const isLocalizedType = (type) => {
    let current = type;
    for (let i = 0;i < 16 && current; i++) {
      if (LOCALIZED_TYPES.has(current))
        return true;
      current = scalarExtends.get(current) ?? "";
    }
    return false;
  };
  function defaultsFor(schema) {
    const def = schemaDefs.get(schema);
    const out = {};
    for (const p of def?.properties ?? []) {
      const type = String(p.type ?? "");
      if (isLocalizedType(type) && typeof p.min_length === "number")
        out[String(p.name)] = { [SEED_LANGUAGE]: "" };
      if ((p.is_array || p.is_set) && typeof p.min_length === "number" && p.min_length > 0) {
        const values = enumOf(type);
        if (values?.length)
          out[String(p.name)] = values.slice(0, p.min_length);
      } else if (!p.is_array && !p.is_set) {
        const values = enumOf(type);
        if (values?.length)
          out[String(p.name)] = values[0];
      }
    }
    return out;
  }
  function createInput(schema, values) {
    const def = schemaDefs.get(schema);
    const out = { ...defaultsFor(schema) };
    for (const [k, v] of Object.entries(values ?? {})) {
      const p = def?.properties?.find((q) => q.name === k);
      if ((v === "" || v === null) && p && enumOf(String(p.type ?? "")))
        continue;
      out[k] = v;
    }
    return out;
  }
  async function updateProperty(docId, schema, id, key, value) {
    if (!writer.current)
      throw new Error("core-plugin: CRUD writer not ready");
    await writer.current.setProperty(docId, schema, id, key, value);
  }
  const baseOf = (type) => {
    let current = type;
    for (let i = 0;i < 16 && current; i++) {
      if (BASE_SCALARS.has(current))
        return current;
      current = scalarExtends.get(current) ?? "";
    }
    return;
  };
  ctx.registerHandler("core-plugin/row.select", ({ payload }) => {
    const c = payload?.context ?? {};
    const docId = [payload?.docId, c.params?.docId, c.docId, activeDocId()].find((d) => typeof d === "string" && runtime.isOpen(d));
    const viewSchema = typeof c.viewId === "string" ? c.viewId.split(":").pop() : undefined;
    const schema = payload?.schema ?? payload?.viewKey?.split(":")[0] ?? (viewSchema && schemaDefs.has(viewSchema) ? viewSchema : undefined);
    const id = payload?.rowId ?? payload?.id;
    selection = docId && schema && id ? { docId, schema, id } : null;
    const ids = payload?.rowIds?.length ? payload.rowIds : id ? [id] : [];
    ctx.selection.set(payload, docId && schema && ids.length ? { kind: `core-plugin:${schema}`, ids, context: { docId, schema } } : null);
    notify();
    refresh();
  });
  const rowCache = new Map;
  const pending = new Set;
  const changeGen = new Map;
  const misses = new Map;
  runtime.onChange(null, (docId) => {
    changeGen.set(docId, (changeGen.get(docId) ?? 0) + 1);
    for (const k of [...rowCache.keys()])
      if (k.startsWith(`${docId}|`))
        rowCache.delete(k);
    for (const k of [...pending])
      if (k.startsWith(`${docId}|`))
        pending.delete(k);
    notify();
  });
  const selectedRows = source((context) => {
    const sel = context?.selection;
    const docId = sel?.context?.docId;
    const schema = sel?.context?.schema;
    if (typeof docId !== "string" || typeof schema !== "string" || !runtime.isOpen(docId))
      return [];
    const out = [];
    for (const id of sel?.ids ?? []) {
      const k = `${docId}|${schema}|${id}`;
      if (rowCache.has(k)) {
        const row = rowCache.get(k);
        if (row)
          out.push(withoutUnset(runtime.routingManifests(), schema, row));
      } else if (!pending.has(k)) {
        pending.add(k);
        const gen = changeGen.get(docId) ?? 0;
        const retry = () => {
          if ((changeGen.get(docId) ?? 0) !== gen)
            return;
          pending.delete(k);
          setTimeout(notify, 50);
        };
        query(docId, schema, { id }).then((rows) => {
          if ((changeGen.get(docId) ?? 0) !== gen)
            return;
          const row = rows[0] ?? null;
          const missed = row ? 0 : (misses.get(k) ?? 0) + 1;
          if (!row && missed < 10) {
            misses.set(k, missed);
            return retry();
          }
          misses.delete(k);
          rowCache.set(k, row);
          pending.delete(k);
          notify();
        }, retry);
      }
    }
    return out;
  });
  values.selectedRows = selectedRows;
  ctx.ui.define({ values: { ...values } });
  ctx.registerHandler("core-plugin/property.set", async ({ payload }) => {
    const docId = payload?.context?.docId ?? payload?.docId;
    const schema = payload?.context?.schema ?? payload?.schema;
    if (typeof docId !== "string" || typeof schema !== "string" || !runtime.isOpen(docId) || !payload?.key)
      return;
    for (const id of payload.ids ?? [])
      await updateProperty(docId, schema, id, payload.key, payload.value);
  });
  const registered = new Set;
  function registerPropertyHandler(schema, singleton) {
    if (registered.has(schema))
      return;
    registered.add(schema);
    ctx.registerHandler(`core-plugin/${schema}.property.set`, async ({ payload }) => {
      const docId = activeDocId();
      if (!docId || !payload?.key)
        return;
      let id;
      if (singleton)
        id = (await query(docId, schema))[0]?.id;
      else if (selection && selection.docId === docId && selection.schema === schema)
        id = selection.id;
      if (typeof id !== "string")
        return;
      await updateProperty(docId, schema, id, payload.key, payload.value);
    });
  }
  return {
    trackSchemas,
    defaultsFor,
    createInput,
    updateProperty,
    selectedRows,
    enumOf,
    isLocalizedType,
    baseOf,
    schemaDef: (name) => schemaDefs.get(name),
    schemaNames: () => [...schemaDefs.keys()]
  };
}

// children.ts
var childTableId = (child, key) => `children__${child}__${key}`;
var childEvent = (child, key, op) => `core-plugin/children.${child}.${key}.${op}`;
function registerChildTables(ctx, runtime, baseTables, helpers, writer) {
  const tables = { ...baseTables };
  const done = new Set;
  ctx.ui.define({ tables: { ...tables } });
  const parentOf = (context) => {
    const c = context ?? {};
    const sel = c.selection ?? c.context?.selection;
    const docId = sel?.context?.docId;
    const ids = sel?.ids ?? [];
    if (typeof docId !== "string" || !runtime.isOpen(docId) || ids.length !== 1)
      return null;
    return { docId, parentId: ids[0] };
  };
  const run = (docId, command) => runtime.mcl.runCommand(runtime.locatorOf(docId), command);
  function add(child, key) {
    const id = childTableId(child, key);
    if (done.has(id))
      return;
    done.add(id);
    tables[id] = {
      async getRows(request, context) {
        const p = parentOf(context);
        if (!p)
          return { rows: [], total: 0 };
        let rows = [];
        for (let i = 0;i < 10; i++) {
          try {
            rows = [...(await run(p.docId, { kind: "query", schema: child, filters: { [key]: p.parentId } })).after];
            break;
          } catch {
            await new Promise((r) => setTimeout(r, 50));
          }
        }
        return { rows: rows.slice(request.offset, request.offset + request.limit), total: rows.length };
      },
      subscribe: (listener) => runtime.onChange(null, () => listener())
    };
    ctx.registerHandler(childEvent(child, key, "create"), async ({ payload }) => {
      const p = parentOf(payload?.context ?? payload);
      if (!p)
        return;
      await writer.current?.createRow(p.docId, child, { ...payload?.values ?? {}, [key]: p.parentId });
    });
    ctx.registerHandler(childEvent(child, key, "update"), async ({ payload }) => {
      const p = parentOf(payload?.context ?? payload);
      if (!p || !payload?.rowId || !payload.key || payload.key === key)
        return;
      await helpers.updateProperty(p.docId, child, payload.rowId, payload.key, payload.value);
    });
    ctx.registerHandler(childEvent(child, key, "delete"), async ({ payload }) => {
      const p = parentOf(payload?.context ?? payload);
      const ids = payload?.rowIds ?? [];
      if (!p || ids.length === 0)
        return;
      await writer.current?.deleteRows(p.docId, child, ids);
    });
  }
  function track(schemas) {
    const before = done.size;
    for (const s of schemas) {
      const props = s.properties ?? [];
      for (const p of props) {
        if (p.owner === true && typeof p.inverse_name === "string" && p.inverse_is_array)
          add(String(s.name), String(p.name));
      }
    }
    if (done.size !== before)
      ctx.ui.define({ tables: { ...tables } });
  }
  return { track };
}

// ../../../packages/document-runtime-core/traceState.ts
var GRAPH_KEYS = {
  "graph.graph_lane": ["graph", "scope"],
  "graph.graph_node": ["graph", "kind", "actor", "held_item", "transformation", "scope"],
  "graph.graph_edge": ["graph", "kind", "actor", "other_actor", "scope", "other_scope", "flow_type", "domain", "route", "route_stop", "flow", "transformation_line"],
  "graph.graph_annotation": ["graph", "note"]
};
function contentOfSections(sections) {
  const data = sections.data;
  const instances = {};
  for (const [schema, rows] of Object.entries(data.instances ?? {})) {
    const natural = GRAPH_KEYS[schema];
    const byKey = {};
    const entries = rows.map((row) => {
      if (!natural)
        return [String(row.id), row];
      const { id: _id, ...rest } = row;
      return [JSON.stringify(natural.map((name) => rest[name] ?? null)), rest];
    });
    entries.sort((a, b) => JSON.stringify(a) < JSON.stringify(b) ? -1 : 1);
    for (const [key, row] of entries) {
      let unique = key;
      for (let n = 2;unique in byKey; n++)
        unique = `${key}#${n}`;
      byKey[unique] = row;
    }
    if (entries.length)
      instances[schema] = byKey;
  }
  return {
    modules: Object.keys(sections.model).sort(),
    ...data.languages === undefined ? {} : { languages: data.languages },
    instances
  };
}
function sectionsOfContent(empty, content) {
  const instances = Object.fromEntries(Object.entries(content.instances).map(([schema, rows]) => [
    schema,
    Object.values(rows).map((row) => GRAPH_KEYS[schema] ? { id: crypto.randomUUID(), ...row } : row)
  ]));
  return {
    ...empty,
    data: { ...empty.data, ...content.languages === undefined ? {} : { languages: content.languages }, instances }
  };
}

// traceState.ts
function documentStateProvider(ctx, runtime, open) {
  let scratch = 0;
  const emptySections = async (type, modules) => {
    const id = `__trace__${++scratch}`;
    await runtime.createDocument(id, modules, { type, title: "" });
    try {
      return await runtime.saveDocument(id);
    } finally {
      await runtime.disposeDocument(id);
    }
  };
  return {
    id: "scflow",
    version: 1,
    async capture() {
      const { documents, activeDocId } = open();
      const ours = documents.filter((document2) => runtime.isOpen(document2.id));
      const entries = await Promise.all(ours.map(async (document2) => {
        const content = contentOfSections(await runtime.saveDocument(document2.id));
        return [document2.id, { type: document2.typeId, title: document2.title, ...content }];
      }));
      return JSON.parse(JSON.stringify({
        active: ours.some((document2) => document2.id === activeDocId) ? activeDocId : null,
        documents: Object.fromEntries(entries)
      }));
    },
    async restore(state) {
      const { active, documents } = state;
      const ids = Object.keys(documents).sort((a, b) => Number(a === active) - Number(b === active));
      for (const id of ids) {
        const { type, title, ...content } = documents[id];
        const data = sectionsOfContent(await emptySections(type, content.modules), content);
        if (open().documents.some((document2) => document2.id === id))
          ctx.emit("documents/document.close", { docId: id, force: true }, { origin: "ui" });
        ctx.emit("documents/document.new", { typeId: type, id, title, data }, { origin: "ui" });
      }
    }
  };
}

// refusal.ts
var UUID3 = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g;
function nameTakenMessage(name, schema) {
  const kind = schema.slice(schema.lastIndexOf(".") + 1).replaceAll("_", " ") || "item";
  const which = name ? `The name "${name}"` : "This name";
  return `${which} is already used by another ${kind} in the same place. Names are unique among siblings: choose another name.`;
}
function refusalMessage(error) {
  const e = error && typeof error === "object" ? error : {};
  const message = error instanceof Error ? error.message : typeof e.message === "string" ? e.message : String(error);
  const details = e.details && typeof e.details === "object" ? e.details : {};
  if (e.code === "rule_violation" && details.rule === "name_scope") {
    return nameTakenMessage(/the name "(.*?)" is also used/.exec(message)?.[1], typeof details.schema === "string" ? details.schema : "item");
  }
  return message.replace(UUID3, "…");
}

// tableWriter.ts
function createTableWriter(runtime, frozen = new Map) {
  const refused = (what, schema) => new Error(`${schema}: ${what} is not offered by its model`);
  const inputOf = (docId, action, values) => {
    const declared = runtime.actionParameters(docId, action);
    return Object.fromEntries(Object.entries(values ?? {}).filter(([key, value]) => value !== null && value !== "" && (!declared || declared.includes(key))));
  };
  const checkNameFree = async (docId, schema, candidate) => {
    const scopes = nameScopesOf(await runtime.installedManifests());
    const qualified = Object.keys(scopes).find((name) => name === schema || name.endsWith(`.${schema}`));
    if (!qualified)
      return;
    const holders = ["scflow.actor", "scflow.route"];
    const peers = holders.includes(qualified) ? holders : [qualified];
    const rows = (await Promise.all(peers.map(async (name) => (await runtime.mcl.runCommand(runtime.locatorOf(docId), { kind: "query", schema: name })).after))).flat();
    const related = (await Promise.all(Object.keys(scopes).filter((name) => name !== qualified).map(async (name) => (await runtime.mcl.runCommand(runtime.locatorOf(docId), { kind: "query", schema: name })).after))).flat();
    const clash = nameConflict(rows, scopes[qualified], candidate, related);
    if (clash !== undefined)
      throw new Error(nameTakenMessage(clash, qualified));
  };
  return {
    async setProperty(docId, schema, id, key, value) {
      const reason = frozen.get(`${schema}.${key}`);
      if (reason)
        throw new Error(reason);
      const route = routeEdit(runtime.routingManifests(), schema, key);
      if (!route)
        throw refused(`changing ${key}`, schema);
      const scopes = nameScopesOf(await runtime.installedManifests());
      const qualified = Object.keys(scopes).find((name) => name === schema || name.endsWith(`.${schema}`));
      if (qualified && (key === "name" || scopes[qualified].some((relation) => relation === key || relation.startsWith(`${key}.`)))) {
        const [current] = (await runtime.mcl.runCommand(runtime.locatorOf(docId), { kind: "query", schema: qualified, filters: { id } })).after;
        await checkNameFree(docId, schema, { ...current, id, [key]: value });
      }
      const written = value === undefined ? emptyValue(runtime.routingManifests(), schema, key) : value;
      await runtime.runDeclaredAction(docId, route.action, { id, [route.param]: written });
    },
    async createRow(docId, schema, values) {
      const action = routeCreate(runtime.routingManifests(), schema);
      if (!action)
        throw refused("creating", schema);
      await checkNameFree(docId, schema, values ?? {});
      return runtime.runDeclaredAction(docId, action, inputOf(docId, action, values));
    },
    async deleteRows(docId, schema, ids) {
      const action = routeDelete(runtime.routingManifests(), schema);
      if (!action)
        throw refused("deleting", schema);
      for (const id of ids)
        await runtime.runDeclaredAction(docId, action, { id });
    }
  };
}

// index.tsx
function createTableRows(runtime) {
  const docIdFrom = (source) => {
    const params = source?.params ?? source;
    const docId = params?.docId;
    return typeof docId === "string" && runtime.isOpen(docId) ? docId : null;
  };
  return {
    async getRows(request, context) {
      const schema = context?.viewId;
      const docId = docIdFrom(context);
      if (typeof schema !== "string" || !schema || !docId)
        return { rows: [], total: 0 };
      const result = await runtime.mcl.runCommand(runtime.locatorOf(docId), { kind: "query", schema: runtime.qualify(schema) });
      const all = result.after.map(runtime.flattenFacets);
      const sort = request.sort;
      if (sort) {
        const dir = sort.direction === "desc" ? -1 : 1;
        all.sort((a, b) => {
          const va = a[sort.key];
          const vb = b[sort.key];
          return va === vb ? 0 : va === undefined || va === null ? 1 : vb === undefined || vb === null ? -1 : va < vb ? -dir : dir;
        });
      }
      return { rows: all.slice(request.offset, request.offset + request.limit), total: all.length };
    },
    subscribe: (listener) => runtime.onChange(null, () => listener())
  };
}
function localNames(manifest) {
  const short = (name) => typeof name === "string" && !name.startsWith("{") ? name.slice(name.lastIndexOf(".") + 1) : name;
  return {
    scalar_types: manifest.scalar_types ?? [],
    schemas: (manifest.schemas ?? []).map((schema) => ({
      ...schema,
      ...schema.extends ? { extends: short(schema.extends) } : {},
      properties: (schema.properties ?? []).map((property) => ({ ...property, type: short(property.type) }))
    }))
  };
}
var plugin = {
  id: "core-plugin",
  name: "Core (MCL documents)",
  version: "0.1.5",
  description: "One MCL dataset per document, shared schemas, undo / redo, MclAccess.",
  dependsOn: ["documents"],
  async setup(ctx) {
    setReact(ctx.react);
    const docs = ctx.useApi("documents");
    if (!docs)
      throw new Error("core-plugin needs the documents plugin");
    const documents = createDocumentRuntime();
    const runtime = { ...documents, mcl: qualifyingAccess(documents.mcl, documents.qualify) };
    registerRelationType(ctx, runtime, () => docs.model.get().activeDocId);
    registerLocalizedTypes(ctx, runtime, () => docs.model.get().activeDocId);
    registerLanguageCommand(ctx, runtime, () => docs.model.get().activeDocId);
    registerSpreadsheet(ctx, runtime, () => docs.model.get().activeDocId, (docId) => docs.model.get().activeViewKey?.[docId]);
    ctx.ui.apply(ui_default);
    registerEnumSetType(ctx);
    registerTagSetType(ctx, runtime, () => docs.model.get().activeDocId);
    const writerRef = { current: null };
    const properties = registerProperties(ctx, runtime, docs.model, writerRef);
    const children = registerChildTables(ctx, runtime, { tableRows: createTableRows(runtime) }, properties, writerRef);
    const docOf = (context) => [context.docId, docs.model.get().activeDocId].find((d) => typeof d === "string" && runtime.isOpen(d));
    const crudHidden = new Set;
    const exposed = new Set;
    const exposeActions = async () => {
      const generated = (id) => [...crudHidden].some((name) => id.endsWith(`/create_${name}`) || id.endsWith(`/update_${name}`) || id.endsWith(`/delete_${name}`));
      for (const action of await runtime.actionsOfModules()) {
        if (exposed.has(action.id))
          continue;
        exposed.add(action.id);
        ctx.actions.register({
          ...action,
          ...generated(action.id) ? { exposure: "hidden" } : {},
          id: action.id,
          run: async (params, context) => {
            const docId = docOf(context);
            try {
              if (!docId)
                throw new Error(`Action ${action.id} needs an open document`);
              return await runtime.runStep(docId, action.id, params ?? {});
            } catch (error) {
              console.error(`[core-plugin] action ${action.id} failed`, { params, docId, error });
              throw error;
            }
          }
        });
      }
    };
    const skillHosts = new Map;
    const offerSkillsTo = (host) => {
      try {
        skillHosts.set(host, host.registerSkillCatalog(ctx.pluginId, { skills: runtime.skills(), load: runtime.loadSkill }));
      } catch (error) {
        console.error("[core-plugin] the skills of the modules were refused", error);
      }
    };
    const removeSkills = (host) => {
      skillHosts.get(host)?.();
      skillHosts.delete(host);
    };
    const removeDocsSource = ctx.docs.registerSource(runtime.docsSource);
    const docsHosts = new Map;
    const removeDocs = (host) => {
      docsHosts.get(host)?.();
      docsHosts.delete(host);
    };
    const stateHosts = new Map;
    const removeState = (host) => {
      stateHosts.get(host)?.();
      stateHosts.delete(host);
    };
    ctx.on("plugins/deactivated", (event) => {
      if (event.payload?.id !== ctx.pluginId)
        return;
      for (const host of [...skillHosts.keys()])
        removeSkills(host);
      for (const host of [...docsHosts.keys()])
        removeDocs(host);
      removeDocsSource();
      for (const host of [...stateHosts.keys()])
        removeState(host);
    });
    const reportRefusal = (error) => {
      const message = refusalMessage(error);
      console.error("[core-plugin] edit refused", error);
      const services = ctx.getServices();
      services.notifications.notify("Change refused", message);
      services.dialogs?.choose({ title: "Change refused", message, choices: [{ id: "ok", label: "OK" }] });
    };
    const reporting = (fn) => async (...args) => {
      try {
        return await fn(...args);
      } catch (error) {
        reportRefusal(error);
        throw error;
      }
    };
    const frozen = new Map;
    const baseWriter = createTableWriter(runtime, frozen);
    writerRef.current = {
      ...baseWriter,
      setProperty: reporting(baseWriter.setProperty),
      createRow: reporting(baseWriter.createRow),
      deleteRows: reporting(baseWriter.deleteRows)
    };
    const writer = writerRef.current;
    const offerRestart = async () => {
      const dialogs = ctx.getServices().dialogs;
      const answer = await dialogs?.choose({
        title: "Restart to update",
        message: "A plugin brings a new version of its model. Open documents are closed, with an offer to save them, and each is aligned when it is opened again.",
        choices: [{ id: "restart", label: "Close and restart" }, { id: "later", label: "Later", variant: "outline" }]
      });
      if (answer !== "restart")
        return;
      for (const document2 of docs.model.get().documents) {
        if (runtime.isOpen(document2.id))
          ctx.emit("documents/document.close", { docId: document2.id });
      }
      const waitUntilClosed = () => {
        if (docs.model.get().documents.some((document2) => runtime.isOpen(document2.id)))
          return;
        stop();
        location.reload();
      };
      const stop = docs.model.subscribe(waitUntilClosed);
      waitUntilClosed();
    };
    const reportOpening = async (docId, data, text) => {
      const report = runtime.openingReport(docId);
      const services = ctx.getServices();
      if (report.violations.length > 0 || report.refusal) {
        const lines = report.violations.slice(0, 10).map((entry) => entry.message ?? `${entry.schema} ${entry.key}: ${entry.rule}`);
        const more = report.violations.length > 10 ? [`and ${report.violations.length - 10} more`] : [];
        await services.dialogs?.choose({
          title: "Opened read only",
          message: ["This document cannot be edited with the installed model:", ...lines, ...more, ...report.refusal ? [report.refusal] : []].join(`
`),
          choices: [{ id: "ok", label: "OK" }]
        });
      } else if (runtime.isReadOnly(docId)) {
        services.notifications.notify("Opened read only", "A module of this document is missing, or newer than the installed one.");
      }
      if (report.major.length > 0) {
        const answer = await services.dialogs?.choose({
          title: "Model upgraded",
          message: report.major.map((entry) => `${entry.module}: ${entry.from} to ${entry.to}`).join(`
`),
          choices: [{ id: "copy", label: "Save a copy of the previous file" }, { id: "skip", label: "Continue", variant: "outline" }]
        });
        if (answer === "copy")
          await services.files.saveTextFile(text ?? JSON.stringify(data, null, 2), { suggestedName: "previous-version.json" });
      }
    };
    const guarded = async (work) => {
      await work();
    };
    const resolve = (p) => {
      if (!p)
        return null;
      const c = p.context ?? {};
      const params = c.params ?? {};
      const docId = [p.docId, params.docId, c.docId].find((d) => typeof d === "string" && runtime.isOpen(d));
      const schema = typeof p.schema === "string" ? p.schema : typeof c.viewId === "string" ? c.viewId : undefined;
      return docId && schema ? { docId, schema } : null;
    };
    ctx.registerHandler("core-plugin/row.create", async ({ payload }) => {
      const t = resolve(payload);
      if (t)
        await guarded(() => writer.createRow(t.docId, t.schema, payload?.values));
    });
    ctx.registerHandler("core-plugin/row.update", async ({ payload }) => {
      const t = resolve(payload);
      if (!t || !payload?.rowId || !payload.key)
        return;
      await guarded(() => writer.setProperty(t.docId, t.schema, payload.rowId, payload.key, payload.value));
    });
    ctx.registerHandler("core-plugin/row.delete", async ({ payload }) => {
      const t = resolve(payload);
      const ids = payload?.rowIds ?? [];
      if (!t || ids.length === 0)
        return;
      await guarded(() => writer.deleteRows(t.docId, t.schema, ids));
    });
    const api = {
      mcl: runtime.mcl,
      selectedRows: properties.selectedRows,
      locatorOf: runtime.locatorOf,
      isOpen: runtime.isOpen,
      onChange: runtime.onChange,
      registerModelActions(actions) {
        runtime.registerHostActions(actions);
      },
      registerImportFollowUp: runtime.registerImportFollowUp,
      hasImportFollowUp: runtime.hasImportFollowUp,
      suggestsImportFollowUp: runtime.suggestsImportFollowUp,
      runOutsideHistory: runtime.runOutsideHistory,
      getModelActions: () => runtime.getHostActions(),
      freezeProperty: (schema, key, reason) => void frozen.set(`${schema}.${key}`, reason),
      isReadOnly: runtime.isReadOnly,
      modulesOf: runtime.modulesOf,
      guidelines: runtime.guidelines,
      languagesOf: runtime.languagesOf,
      setLanguages: runtime.setLanguages,
      ensureModule: runtime.ensureModule,
      installedManifests: runtime.installedManifests,
      convertibleManifests: runtime.convertibleManifests,
      runModelAction: (docId, actionId, params) => runtime.runModelAction(docId, actionId, params),
      async installModules(pluginId, modules, options) {
        try {
          runtime.installModules(modules);
        } catch (error) {
          console.warn("[core-plugin] a module changed", error);
          offerRestart();
          return;
        }
        const manifests = modules.map((module) => localNames(module.manifest));
        const schemas = manifests.flatMap((manifest) => manifest.schemas).filter((schema) => !schema.facet_of);
        const input = { scalar_types: manifests.flatMap((manifest) => manifest.scalar_types), schemas };
        properties.trackSchemas(pluginId, input);
        children.track(schemas);
        for (const name of options?.crudHidden ?? [])
          crudHidden.add(name);
        runtime.excludeFromSpreadsheets(options?.notExported ?? []);
        await exposeActions();
        for (const host of skillHosts.keys())
          offerSkillsTo(host);
        await (await ctx.docs.catalogue()).refresh();
      },
      offerDocs(host) {
        removeDocs(host);
        try {
          docsHosts.set(host, host.registerDocsCatalog(ctx.pluginId, () => ctx.docs.catalogue()));
        } catch (error) {
          console.error("[core-plugin] the documentation catalogue was refused", error);
        }
        return () => removeDocs(host);
      },
      offerState(host) {
        removeState(host);
        try {
          const provider = documentStateProvider(ctx, documents, () => docs.model.get());
          const off = host.registerStateProvider?.(ctx.pluginId, provider);
          if (off)
            stateHosts.set(host, off);
        } catch (error) {
          console.error("[core-plugin] the state provider was refused", error);
        }
        return () => removeState(host);
      },
      offerSkills(host) {
        offerSkillsTo(host);
        return () => removeSkills(host);
      },
      registerDocumentType(type) {
        return docs.registerDocumentType({
          id: type.id,
          title: type.title,
          extensions: type.extensions ?? ["json"],
          defaultExtension: type.defaultExtension,
          defaultViews: type.defaultViews,
          async create(docId) {
            const locator = await runtime.createDocument(docId, type.modules, { type: type.id, title: "", languages: [ctx.i18n.locale] });
            await type.onCreate?.(docId, runtime.mcl, locator);
          },
          load: async (docId, data, text) => {
            await runtime.loadDocument(docId, data, { type: type.id, title: "" });
            reportOpening(docId, data, text);
          },
          save: (docId) => runtime.saveDocument(docId),
          sections: ["modules", "model", "data"],
          ...type.convertData ? { convertData: type.convertData } : {},
          dispose: (docId) => runtime.disposeDocument(docId),
          history: runtime.history
        });
      }
    };
    ctx.provideApi(api);
  }
};
var src_default = plugin;
export {
  src_default as default
};
