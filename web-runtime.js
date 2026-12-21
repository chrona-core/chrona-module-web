// @bun
// index.ts
import { applicationCall, chrona, on, onDisconnect, readItems as readItems5 } from "chrona";

// node_modules/zod/v4/core/core.js
var NEVER = Object.freeze({
  status: "aborted"
});
function $constructor(name, initializer, params) {
  function init(inst, def) {
    if (!inst._zod) {
      Object.defineProperty(inst, "_zod", {
        value: {
          def,
          constr: _,
          traits: new Set
        },
        enumerable: false
      });
    }
    if (inst._zod.traits.has(name)) {
      return;
    }
    inst._zod.traits.add(name);
    initializer(inst, def);
    const proto = _.prototype;
    const keys = Object.keys(proto);
    for (let i = 0;i < keys.length; i++) {
      const k = keys[i];
      if (!(k in inst)) {
        inst[k] = proto[k].bind(inst);
      }
    }
  }
  const Parent = params?.Parent ?? Object;

  class Definition extends Parent {
  }
  Object.defineProperty(Definition, "name", { value: name });
  function _(def) {
    var _a;
    const inst = params?.Parent ? new Definition : this;
    init(inst, def);
    (_a = inst._zod).deferred ?? (_a.deferred = []);
    for (const fn of inst._zod.deferred) {
      fn();
    }
    return inst;
  }
  Object.defineProperty(_, "init", { value: init });
  Object.defineProperty(_, Symbol.hasInstance, {
    value: (inst) => {
      if (params?.Parent && inst instanceof params.Parent)
        return true;
      return inst?._zod?.traits?.has(name);
    }
  });
  Object.defineProperty(_, "name", { value: name });
  return _;
}
var $brand = Symbol("zod_brand");

class $ZodAsyncError extends Error {
  constructor() {
    super(`Encountered Promise during synchronous parse. Use .parseAsync() instead.`);
  }
}

class $ZodEncodeError extends Error {
  constructor(name) {
    super(`Encountered unidirectional transform during encode: ${name}`);
    this.name = "ZodEncodeError";
  }
}
var globalConfig = {};
function config(newConfig) {
  if (newConfig)
    Object.assign(globalConfig, newConfig);
  return globalConfig;
}
// node_modules/zod/v4/core/util.js
function getEnumValues(entries) {
  const numericValues = Object.values(entries).filter((v) => typeof v === "number");
  const values = Object.entries(entries).filter(([k, _]) => numericValues.indexOf(+k) === -1).map(([_, v]) => v);
  return values;
}
function jsonStringifyReplacer(_, value) {
  if (typeof value === "bigint")
    return value.toString();
  return value;
}
function cached(getter) {
  const set = false;
  return {
    get value() {
      if (!set) {
        const value = getter();
        Object.defineProperty(this, "value", { value });
        return value;
      }
      throw new Error("cached value already set");
    }
  };
}
function nullish(input) {
  return input === null || input === undefined;
}
function cleanRegex(source) {
  const start = source.startsWith("^") ? 1 : 0;
  const end = source.endsWith("$") ? source.length - 1 : source.length;
  return source.slice(start, end);
}
function floatSafeRemainder(val, step) {
  const valDecCount = (val.toString().split(".")[1] || "").length;
  const stepString = step.toString();
  let stepDecCount = (stepString.split(".")[1] || "").length;
  if (stepDecCount === 0 && /\d?e-\d?/.test(stepString)) {
    const match = stepString.match(/\d?e-(\d?)/);
    if (match?.[1]) {
      stepDecCount = Number.parseInt(match[1]);
    }
  }
  const decCount = valDecCount > stepDecCount ? valDecCount : stepDecCount;
  const valInt = Number.parseInt(val.toFixed(decCount).replace(".", ""));
  const stepInt = Number.parseInt(step.toFixed(decCount).replace(".", ""));
  return valInt % stepInt / 10 ** decCount;
}
var EVALUATING = Symbol("evaluating");
function defineLazy(object, key, getter) {
  let value = undefined;
  Object.defineProperty(object, key, {
    get() {
      if (value === EVALUATING) {
        return;
      }
      if (value === undefined) {
        value = EVALUATING;
        value = getter();
      }
      return value;
    },
    set(v) {
      Object.defineProperty(object, key, {
        value: v
      });
    },
    configurable: true
  });
}
function assignProp(target, prop, value) {
  Object.defineProperty(target, prop, {
    value,
    writable: true,
    enumerable: true,
    configurable: true
  });
}
function mergeDefs(...defs) {
  const mergedDescriptors = {};
  for (const def of defs) {
    const descriptors = Object.getOwnPropertyDescriptors(def);
    Object.assign(mergedDescriptors, descriptors);
  }
  return Object.defineProperties({}, mergedDescriptors);
}
function esc(str) {
  return JSON.stringify(str);
}
function slugify(input) {
  return input.toLowerCase().trim().replace(/[^\w\s-]/g, "").replace(/[\s_-]+/g, "-").replace(/^-+|-+$/g, "");
}
var captureStackTrace = "captureStackTrace" in Error ? Error.captureStackTrace : (..._args) => {};
function isObject(data) {
  return typeof data === "object" && data !== null && !Array.isArray(data);
}
var allowsEval = cached(() => {
  if (typeof navigator !== "undefined" && navigator?.userAgent?.includes("Cloudflare")) {
    return false;
  }
  try {
    const F = Function;
    new F("");
    return true;
  } catch (_) {
    return false;
  }
});
function isPlainObject(o) {
  if (isObject(o) === false)
    return false;
  const ctor = o.constructor;
  if (ctor === undefined)
    return true;
  if (typeof ctor !== "function")
    return true;
  const prot = ctor.prototype;
  if (isObject(prot) === false)
    return false;
  if (Object.prototype.hasOwnProperty.call(prot, "isPrototypeOf") === false) {
    return false;
  }
  return true;
}
function shallowClone(o) {
  if (isPlainObject(o))
    return { ...o };
  if (Array.isArray(o))
    return [...o];
  return o;
}
var propertyKeyTypes = new Set(["string", "number", "symbol"]);
var primitiveTypes = new Set(["string", "number", "bigint", "boolean", "symbol", "undefined"]);
function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
function clone(inst, def, params) {
  const cl = new inst._zod.constr(def ?? inst._zod.def);
  if (!def || params?.parent)
    cl._zod.parent = inst;
  return cl;
}
function normalizeParams(_params) {
  const params = _params;
  if (!params)
    return {};
  if (typeof params === "string")
    return { error: () => params };
  if (params?.message !== undefined) {
    if (params?.error !== undefined)
      throw new Error("Cannot specify both `message` and `error` params");
    params.error = params.message;
  }
  delete params.message;
  if (typeof params.error === "string")
    return { ...params, error: () => params.error };
  return params;
}
function optionalKeys(shape) {
  return Object.keys(shape).filter((k) => {
    return shape[k]._zod.optin === "optional" && shape[k]._zod.optout === "optional";
  });
}
var NUMBER_FORMAT_RANGES = {
  safeint: [Number.MIN_SAFE_INTEGER, Number.MAX_SAFE_INTEGER],
  int32: [-2147483648, 2147483647],
  uint32: [0, 4294967295],
  float32: [-340282346638528860000000000000000000000, 340282346638528860000000000000000000000],
  float64: [-Number.MAX_VALUE, Number.MAX_VALUE]
};
function pick(schema, mask) {
  const currDef = schema._zod.def;
  const checks = currDef.checks;
  const hasChecks = checks && checks.length > 0;
  if (hasChecks) {
    throw new Error(".pick() cannot be used on object schemas containing refinements");
  }
  const def = mergeDefs(schema._zod.def, {
    get shape() {
      const newShape = {};
      for (const key in mask) {
        if (!(key in currDef.shape)) {
          throw new Error(`Unrecognized key: "${key}"`);
        }
        if (!mask[key])
          continue;
        newShape[key] = currDef.shape[key];
      }
      assignProp(this, "shape", newShape);
      return newShape;
    },
    checks: []
  });
  return clone(schema, def);
}
function omit(schema, mask) {
  const currDef = schema._zod.def;
  const checks = currDef.checks;
  const hasChecks = checks && checks.length > 0;
  if (hasChecks) {
    throw new Error(".omit() cannot be used on object schemas containing refinements");
  }
  const def = mergeDefs(schema._zod.def, {
    get shape() {
      const newShape = { ...schema._zod.def.shape };
      for (const key in mask) {
        if (!(key in currDef.shape)) {
          throw new Error(`Unrecognized key: "${key}"`);
        }
        if (!mask[key])
          continue;
        delete newShape[key];
      }
      assignProp(this, "shape", newShape);
      return newShape;
    },
    checks: []
  });
  return clone(schema, def);
}
function extend(schema, shape) {
  if (!isPlainObject(shape)) {
    throw new Error("Invalid input to extend: expected a plain object");
  }
  const checks = schema._zod.def.checks;
  const hasChecks = checks && checks.length > 0;
  if (hasChecks) {
    const existingShape = schema._zod.def.shape;
    for (const key in shape) {
      if (Object.getOwnPropertyDescriptor(existingShape, key) !== undefined) {
        throw new Error("Cannot overwrite keys on object schemas containing refinements. Use `.safeExtend()` instead.");
      }
    }
  }
  const def = mergeDefs(schema._zod.def, {
    get shape() {
      const _shape = { ...schema._zod.def.shape, ...shape };
      assignProp(this, "shape", _shape);
      return _shape;
    }
  });
  return clone(schema, def);
}
function safeExtend(schema, shape) {
  if (!isPlainObject(shape)) {
    throw new Error("Invalid input to safeExtend: expected a plain object");
  }
  const def = mergeDefs(schema._zod.def, {
    get shape() {
      const _shape = { ...schema._zod.def.shape, ...shape };
      assignProp(this, "shape", _shape);
      return _shape;
    }
  });
  return clone(schema, def);
}
function merge(a, b) {
  const def = mergeDefs(a._zod.def, {
    get shape() {
      const _shape = { ...a._zod.def.shape, ...b._zod.def.shape };
      assignProp(this, "shape", _shape);
      return _shape;
    },
    get catchall() {
      return b._zod.def.catchall;
    },
    checks: []
  });
  return clone(a, def);
}
function partial(Class, schema, mask) {
  const currDef = schema._zod.def;
  const checks = currDef.checks;
  const hasChecks = checks && checks.length > 0;
  if (hasChecks) {
    throw new Error(".partial() cannot be used on object schemas containing refinements");
  }
  const def = mergeDefs(schema._zod.def, {
    get shape() {
      const oldShape = schema._zod.def.shape;
      const shape = { ...oldShape };
      if (mask) {
        for (const key in mask) {
          if (!(key in oldShape)) {
            throw new Error(`Unrecognized key: "${key}"`);
          }
          if (!mask[key])
            continue;
          shape[key] = Class ? new Class({
            type: "optional",
            innerType: oldShape[key]
          }) : oldShape[key];
        }
      } else {
        for (const key in oldShape) {
          shape[key] = Class ? new Class({
            type: "optional",
            innerType: oldShape[key]
          }) : oldShape[key];
        }
      }
      assignProp(this, "shape", shape);
      return shape;
    },
    checks: []
  });
  return clone(schema, def);
}
function required(Class, schema, mask) {
  const def = mergeDefs(schema._zod.def, {
    get shape() {
      const oldShape = schema._zod.def.shape;
      const shape = { ...oldShape };
      if (mask) {
        for (const key in mask) {
          if (!(key in shape)) {
            throw new Error(`Unrecognized key: "${key}"`);
          }
          if (!mask[key])
            continue;
          shape[key] = new Class({
            type: "nonoptional",
            innerType: oldShape[key]
          });
        }
      } else {
        for (const key in oldShape) {
          shape[key] = new Class({
            type: "nonoptional",
            innerType: oldShape[key]
          });
        }
      }
      assignProp(this, "shape", shape);
      return shape;
    }
  });
  return clone(schema, def);
}
function aborted(x, startIndex = 0) {
  if (x.aborted === true)
    return true;
  for (let i = startIndex;i < x.issues.length; i++) {
    if (x.issues[i]?.continue !== true) {
      return true;
    }
  }
  return false;
}
function prefixIssues(path, issues) {
  return issues.map((iss) => {
    var _a;
    (_a = iss).path ?? (_a.path = []);
    iss.path.unshift(path);
    return iss;
  });
}
function unwrapMessage(message) {
  return typeof message === "string" ? message : message?.message;
}
function finalizeIssue(iss, ctx, config) {
  const full = { ...iss, path: iss.path ?? [] };
  if (!iss.message) {
    const message = unwrapMessage(iss.inst?._zod.def?.error?.(iss)) ?? unwrapMessage(ctx?.error?.(iss)) ?? unwrapMessage(config.customError?.(iss)) ?? unwrapMessage(config.localeError?.(iss)) ?? "Invalid input";
    full.message = message;
  }
  delete full.inst;
  delete full.continue;
  if (!ctx?.reportInput) {
    delete full.input;
  }
  return full;
}
function getLengthableOrigin(input) {
  if (Array.isArray(input))
    return "array";
  if (typeof input === "string")
    return "string";
  return "unknown";
}
function issue(...args) {
  const [iss, input, inst] = args;
  if (typeof iss === "string") {
    return {
      message: iss,
      code: "custom",
      input,
      inst
    };
  }
  return { ...iss };
}

// node_modules/zod/v4/core/errors.js
var initializer = (inst, def) => {
  inst.name = "$ZodError";
  Object.defineProperty(inst, "_zod", {
    value: inst._zod,
    enumerable: false
  });
  Object.defineProperty(inst, "issues", {
    value: def,
    enumerable: false
  });
  inst.message = JSON.stringify(def, jsonStringifyReplacer, 2);
  Object.defineProperty(inst, "toString", {
    value: () => inst.message,
    enumerable: false
  });
};
var $ZodError = $constructor("$ZodError", initializer);
var $ZodRealError = $constructor("$ZodError", initializer, { Parent: Error });
function flattenError(error, mapper = (issue) => issue.message) {
  const fieldErrors = {};
  const formErrors = [];
  for (const sub of error.issues) {
    if (sub.path.length > 0) {
      fieldErrors[sub.path[0]] = fieldErrors[sub.path[0]] || [];
      fieldErrors[sub.path[0]].push(mapper(sub));
    } else {
      formErrors.push(mapper(sub));
    }
  }
  return { formErrors, fieldErrors };
}
function formatError(error, mapper = (issue) => issue.message) {
  const fieldErrors = { _errors: [] };
  const processError = (error) => {
    for (const issue of error.issues) {
      if (issue.code === "invalid_union" && issue.errors.length) {
        issue.errors.map((issues) => processError({ issues }));
      } else if (issue.code === "invalid_key") {
        processError({ issues: issue.issues });
      } else if (issue.code === "invalid_element") {
        processError({ issues: issue.issues });
      } else if (issue.path.length === 0) {
        fieldErrors._errors.push(mapper(issue));
      } else {
        let curr = fieldErrors;
        let i = 0;
        while (i < issue.path.length) {
          const el = issue.path[i];
          const terminal = i === issue.path.length - 1;
          if (!terminal) {
            curr[el] = curr[el] || { _errors: [] };
          } else {
            curr[el] = curr[el] || { _errors: [] };
            curr[el]._errors.push(mapper(issue));
          }
          curr = curr[el];
          i++;
        }
      }
    }
  };
  processError(error);
  return fieldErrors;
}

// node_modules/zod/v4/core/parse.js
var _parse = (_Err) => (schema, value, _ctx, _params) => {
  const ctx = _ctx ? Object.assign(_ctx, { async: false }) : { async: false };
  const result = schema._zod.run({ value, issues: [] }, ctx);
  if (result instanceof Promise) {
    throw new $ZodAsyncError;
  }
  if (result.issues.length) {
    const e = new (_params?.Err ?? _Err)(result.issues.map((iss) => finalizeIssue(iss, ctx, config())));
    captureStackTrace(e, _params?.callee);
    throw e;
  }
  return result.value;
};
var _parseAsync = (_Err) => async (schema, value, _ctx, params) => {
  const ctx = _ctx ? Object.assign(_ctx, { async: true }) : { async: true };
  let result = schema._zod.run({ value, issues: [] }, ctx);
  if (result instanceof Promise)
    result = await result;
  if (result.issues.length) {
    const e = new (params?.Err ?? _Err)(result.issues.map((iss) => finalizeIssue(iss, ctx, config())));
    captureStackTrace(e, params?.callee);
    throw e;
  }
  return result.value;
};
var _safeParse = (_Err) => (schema, value, _ctx) => {
  const ctx = _ctx ? { ..._ctx, async: false } : { async: false };
  const result = schema._zod.run({ value, issues: [] }, ctx);
  if (result instanceof Promise) {
    throw new $ZodAsyncError;
  }
  return result.issues.length ? {
    success: false,
    error: new (_Err ?? $ZodError)(result.issues.map((iss) => finalizeIssue(iss, ctx, config())))
  } : { success: true, data: result.value };
};
var safeParse = /* @__PURE__ */ _safeParse($ZodRealError);
var _safeParseAsync = (_Err) => async (schema, value, _ctx) => {
  const ctx = _ctx ? Object.assign(_ctx, { async: true }) : { async: true };
  let result = schema._zod.run({ value, issues: [] }, ctx);
  if (result instanceof Promise)
    result = await result;
  return result.issues.length ? {
    success: false,
    error: new _Err(result.issues.map((iss) => finalizeIssue(iss, ctx, config())))
  } : { success: true, data: result.value };
};
var safeParseAsync = /* @__PURE__ */ _safeParseAsync($ZodRealError);
var _encode = (_Err) => (schema, value, _ctx) => {
  const ctx = _ctx ? Object.assign(_ctx, { direction: "backward" }) : { direction: "backward" };
  return _parse(_Err)(schema, value, ctx);
};
var _decode = (_Err) => (schema, value, _ctx) => {
  return _parse(_Err)(schema, value, _ctx);
};
var _encodeAsync = (_Err) => async (schema, value, _ctx) => {
  const ctx = _ctx ? Object.assign(_ctx, { direction: "backward" }) : { direction: "backward" };
  return _parseAsync(_Err)(schema, value, ctx);
};
var _decodeAsync = (_Err) => async (schema, value, _ctx) => {
  return _parseAsync(_Err)(schema, value, _ctx);
};
var _safeEncode = (_Err) => (schema, value, _ctx) => {
  const ctx = _ctx ? Object.assign(_ctx, { direction: "backward" }) : { direction: "backward" };
  return _safeParse(_Err)(schema, value, ctx);
};
var _safeDecode = (_Err) => (schema, value, _ctx) => {
  return _safeParse(_Err)(schema, value, _ctx);
};
var _safeEncodeAsync = (_Err) => async (schema, value, _ctx) => {
  const ctx = _ctx ? Object.assign(_ctx, { direction: "backward" }) : { direction: "backward" };
  return _safeParseAsync(_Err)(schema, value, ctx);
};
var _safeDecodeAsync = (_Err) => async (schema, value, _ctx) => {
  return _safeParseAsync(_Err)(schema, value, _ctx);
};
// node_modules/zod/v4/core/regexes.js
var cuid = /^[cC][^\s-]{8,}$/;
var cuid2 = /^[0-9a-z]+$/;
var ulid = /^[0-9A-HJKMNP-TV-Za-hjkmnp-tv-z]{26}$/;
var xid = /^[0-9a-vA-V]{20}$/;
var ksuid = /^[A-Za-z0-9]{27}$/;
var nanoid = /^[a-zA-Z0-9_-]{21}$/;
var duration = /^P(?:(\d+W)|(?!.*W)(?=\d|T\d)(\d+Y)?(\d+M)?(\d+D)?(T(?=\d)(\d+H)?(\d+M)?(\d+([.,]\d+)?S)?)?)$/;
var guid = /^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})$/;
var uuid = (version) => {
  if (!version)
    return /^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$/;
  return new RegExp(`^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-${version}[0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12})$`);
};
var email = /^(?!\.)(?!.*\.\.)([A-Za-z0-9_'+\-\.]*)[A-Za-z0-9_+-]@([A-Za-z0-9][A-Za-z0-9\-]*\.)+[A-Za-z]{2,}$/;
var _emoji = `^(\\p{Extended_Pictographic}|\\p{Emoji_Component})+$`;
function emoji() {
  return new RegExp(_emoji, "u");
}
var ipv4 = /^(?:(?:25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9][0-9]|[0-9])\.){3}(?:25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9][0-9]|[0-9])$/;
var ipv6 = /^(([0-9a-fA-F]{1,4}:){7}[0-9a-fA-F]{1,4}|([0-9a-fA-F]{1,4}:){1,7}:|([0-9a-fA-F]{1,4}:){1,6}:[0-9a-fA-F]{1,4}|([0-9a-fA-F]{1,4}:){1,5}(:[0-9a-fA-F]{1,4}){1,2}|([0-9a-fA-F]{1,4}:){1,4}(:[0-9a-fA-F]{1,4}){1,3}|([0-9a-fA-F]{1,4}:){1,3}(:[0-9a-fA-F]{1,4}){1,4}|([0-9a-fA-F]{1,4}:){1,2}(:[0-9a-fA-F]{1,4}){1,5}|[0-9a-fA-F]{1,4}:((:[0-9a-fA-F]{1,4}){1,6})|:((:[0-9a-fA-F]{1,4}){1,7}|:))$/;
var cidrv4 = /^((25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9][0-9]|[0-9])\.){3}(25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9][0-9]|[0-9])\/([0-9]|[1-2][0-9]|3[0-2])$/;
var cidrv6 = /^(([0-9a-fA-F]{1,4}:){7}[0-9a-fA-F]{1,4}|::|([0-9a-fA-F]{1,4})?::([0-9a-fA-F]{1,4}:?){0,6})\/(12[0-8]|1[01][0-9]|[1-9]?[0-9])$/;
var base64 = /^$|^(?:[0-9a-zA-Z+/]{4})*(?:(?:[0-9a-zA-Z+/]{2}==)|(?:[0-9a-zA-Z+/]{3}=))?$/;
var base64url = /^[A-Za-z0-9_-]*$/;
var e164 = /^\+[1-9]\d{6,14}$/;
var dateSource = `(?:(?:\\d\\d[2468][048]|\\d\\d[13579][26]|\\d\\d0[48]|[02468][048]00|[13579][26]00)-02-29|\\d{4}-(?:(?:0[13578]|1[02])-(?:0[1-9]|[12]\\d|3[01])|(?:0[469]|11)-(?:0[1-9]|[12]\\d|30)|(?:02)-(?:0[1-9]|1\\d|2[0-8])))`;
var date = /* @__PURE__ */ new RegExp(`^${dateSource}$`);
function timeSource(args) {
  const hhmm = `(?:[01]\\d|2[0-3]):[0-5]\\d`;
  const regex = typeof args.precision === "number" ? args.precision === -1 ? `${hhmm}` : args.precision === 0 ? `${hhmm}:[0-5]\\d` : `${hhmm}:[0-5]\\d\\.\\d{${args.precision}}` : `${hhmm}(?::[0-5]\\d(?:\\.\\d+)?)?`;
  return regex;
}
function time(args) {
  return new RegExp(`^${timeSource(args)}$`);
}
function datetime(args) {
  const time = timeSource({ precision: args.precision });
  const opts = ["Z"];
  if (args.local)
    opts.push("");
  if (args.offset)
    opts.push(`([+-](?:[01]\\d|2[0-3]):[0-5]\\d)`);
  const timeRegex = `${time}(?:${opts.join("|")})`;
  return new RegExp(`^${dateSource}T(?:${timeRegex})$`);
}
var string = (params) => {
  const regex = params ? `[\\s\\S]{${params?.minimum ?? 0},${params?.maximum ?? ""}}` : `[\\s\\S]*`;
  return new RegExp(`^${regex}$`);
};
var integer = /^-?\d+$/;
var number = /^-?\d+(?:\.\d+)?$/;
var boolean = /^(?:true|false)$/i;
var lowercase = /^[^A-Z]*$/;
var uppercase = /^[^a-z]*$/;

// node_modules/zod/v4/core/checks.js
var $ZodCheck = /* @__PURE__ */ $constructor("$ZodCheck", (inst, def) => {
  var _a;
  inst._zod ?? (inst._zod = {});
  inst._zod.def = def;
  (_a = inst._zod).onattach ?? (_a.onattach = []);
});
var numericOriginMap = {
  number: "number",
  bigint: "bigint",
  object: "date"
};
var $ZodCheckLessThan = /* @__PURE__ */ $constructor("$ZodCheckLessThan", (inst, def) => {
  $ZodCheck.init(inst, def);
  const origin = numericOriginMap[typeof def.value];
  inst._zod.onattach.push((inst) => {
    const bag = inst._zod.bag;
    const curr = (def.inclusive ? bag.maximum : bag.exclusiveMaximum) ?? Number.POSITIVE_INFINITY;
    if (def.value < curr) {
      if (def.inclusive)
        bag.maximum = def.value;
      else
        bag.exclusiveMaximum = def.value;
    }
  });
  inst._zod.check = (payload) => {
    if (def.inclusive ? payload.value <= def.value : payload.value < def.value) {
      return;
    }
    payload.issues.push({
      origin,
      code: "too_big",
      maximum: typeof def.value === "object" ? def.value.getTime() : def.value,
      input: payload.value,
      inclusive: def.inclusive,
      inst,
      continue: !def.abort
    });
  };
});
var $ZodCheckGreaterThan = /* @__PURE__ */ $constructor("$ZodCheckGreaterThan", (inst, def) => {
  $ZodCheck.init(inst, def);
  const origin = numericOriginMap[typeof def.value];
  inst._zod.onattach.push((inst) => {
    const bag = inst._zod.bag;
    const curr = (def.inclusive ? bag.minimum : bag.exclusiveMinimum) ?? Number.NEGATIVE_INFINITY;
    if (def.value > curr) {
      if (def.inclusive)
        bag.minimum = def.value;
      else
        bag.exclusiveMinimum = def.value;
    }
  });
  inst._zod.check = (payload) => {
    if (def.inclusive ? payload.value >= def.value : payload.value > def.value) {
      return;
    }
    payload.issues.push({
      origin,
      code: "too_small",
      minimum: typeof def.value === "object" ? def.value.getTime() : def.value,
      input: payload.value,
      inclusive: def.inclusive,
      inst,
      continue: !def.abort
    });
  };
});
var $ZodCheckMultipleOf = /* @__PURE__ */ $constructor("$ZodCheckMultipleOf", (inst, def) => {
  $ZodCheck.init(inst, def);
  inst._zod.onattach.push((inst) => {
    var _a;
    (_a = inst._zod.bag).multipleOf ?? (_a.multipleOf = def.value);
  });
  inst._zod.check = (payload) => {
    if (typeof payload.value !== typeof def.value)
      throw new Error("Cannot mix number and bigint in multiple_of check.");
    const isMultiple = typeof payload.value === "bigint" ? payload.value % def.value === BigInt(0) : floatSafeRemainder(payload.value, def.value) === 0;
    if (isMultiple)
      return;
    payload.issues.push({
      origin: typeof payload.value,
      code: "not_multiple_of",
      divisor: def.value,
      input: payload.value,
      inst,
      continue: !def.abort
    });
  };
});
var $ZodCheckNumberFormat = /* @__PURE__ */ $constructor("$ZodCheckNumberFormat", (inst, def) => {
  $ZodCheck.init(inst, def);
  def.format = def.format || "float64";
  const isInt = def.format?.includes("int");
  const origin = isInt ? "int" : "number";
  const [minimum, maximum] = NUMBER_FORMAT_RANGES[def.format];
  inst._zod.onattach.push((inst) => {
    const bag = inst._zod.bag;
    bag.format = def.format;
    bag.minimum = minimum;
    bag.maximum = maximum;
    if (isInt)
      bag.pattern = integer;
  });
  inst._zod.check = (payload) => {
    const input = payload.value;
    if (isInt) {
      if (!Number.isInteger(input)) {
        payload.issues.push({
          expected: origin,
          format: def.format,
          code: "invalid_type",
          continue: false,
          input,
          inst
        });
        return;
      }
      if (!Number.isSafeInteger(input)) {
        if (input > 0) {
          payload.issues.push({
            input,
            code: "too_big",
            maximum: Number.MAX_SAFE_INTEGER,
            note: "Integers must be within the safe integer range.",
            inst,
            origin,
            inclusive: true,
            continue: !def.abort
          });
        } else {
          payload.issues.push({
            input,
            code: "too_small",
            minimum: Number.MIN_SAFE_INTEGER,
            note: "Integers must be within the safe integer range.",
            inst,
            origin,
            inclusive: true,
            continue: !def.abort
          });
        }
        return;
      }
    }
    if (input < minimum) {
      payload.issues.push({
        origin: "number",
        input,
        code: "too_small",
        minimum,
        inclusive: true,
        inst,
        continue: !def.abort
      });
    }
    if (input > maximum) {
      payload.issues.push({
        origin: "number",
        input,
        code: "too_big",
        maximum,
        inclusive: true,
        inst,
        continue: !def.abort
      });
    }
  };
});
var $ZodCheckMaxLength = /* @__PURE__ */ $constructor("$ZodCheckMaxLength", (inst, def) => {
  var _a;
  $ZodCheck.init(inst, def);
  (_a = inst._zod.def).when ?? (_a.when = (payload) => {
    const val = payload.value;
    return !nullish(val) && val.length !== undefined;
  });
  inst._zod.onattach.push((inst) => {
    const curr = inst._zod.bag.maximum ?? Number.POSITIVE_INFINITY;
    if (def.maximum < curr)
      inst._zod.bag.maximum = def.maximum;
  });
  inst._zod.check = (payload) => {
    const input = payload.value;
    const length = input.length;
    if (length <= def.maximum)
      return;
    const origin = getLengthableOrigin(input);
    payload.issues.push({
      origin,
      code: "too_big",
      maximum: def.maximum,
      inclusive: true,
      input,
      inst,
      continue: !def.abort
    });
  };
});
var $ZodCheckMinLength = /* @__PURE__ */ $constructor("$ZodCheckMinLength", (inst, def) => {
  var _a;
  $ZodCheck.init(inst, def);
  (_a = inst._zod.def).when ?? (_a.when = (payload) => {
    const val = payload.value;
    return !nullish(val) && val.length !== undefined;
  });
  inst._zod.onattach.push((inst) => {
    const curr = inst._zod.bag.minimum ?? Number.NEGATIVE_INFINITY;
    if (def.minimum > curr)
      inst._zod.bag.minimum = def.minimum;
  });
  inst._zod.check = (payload) => {
    const input = payload.value;
    const length = input.length;
    if (length >= def.minimum)
      return;
    const origin = getLengthableOrigin(input);
    payload.issues.push({
      origin,
      code: "too_small",
      minimum: def.minimum,
      inclusive: true,
      input,
      inst,
      continue: !def.abort
    });
  };
});
var $ZodCheckLengthEquals = /* @__PURE__ */ $constructor("$ZodCheckLengthEquals", (inst, def) => {
  var _a;
  $ZodCheck.init(inst, def);
  (_a = inst._zod.def).when ?? (_a.when = (payload) => {
    const val = payload.value;
    return !nullish(val) && val.length !== undefined;
  });
  inst._zod.onattach.push((inst) => {
    const bag = inst._zod.bag;
    bag.minimum = def.length;
    bag.maximum = def.length;
    bag.length = def.length;
  });
  inst._zod.check = (payload) => {
    const input = payload.value;
    const length = input.length;
    if (length === def.length)
      return;
    const origin = getLengthableOrigin(input);
    const tooBig = length > def.length;
    payload.issues.push({
      origin,
      ...tooBig ? { code: "too_big", maximum: def.length } : { code: "too_small", minimum: def.length },
      inclusive: true,
      exact: true,
      input: payload.value,
      inst,
      continue: !def.abort
    });
  };
});
var $ZodCheckStringFormat = /* @__PURE__ */ $constructor("$ZodCheckStringFormat", (inst, def) => {
  var _a, _b;
  $ZodCheck.init(inst, def);
  inst._zod.onattach.push((inst) => {
    const bag = inst._zod.bag;
    bag.format = def.format;
    if (def.pattern) {
      bag.patterns ?? (bag.patterns = new Set);
      bag.patterns.add(def.pattern);
    }
  });
  if (def.pattern)
    (_a = inst._zod).check ?? (_a.check = (payload) => {
      def.pattern.lastIndex = 0;
      if (def.pattern.test(payload.value))
        return;
      payload.issues.push({
        origin: "string",
        code: "invalid_format",
        format: def.format,
        input: payload.value,
        ...def.pattern ? { pattern: def.pattern.toString() } : {},
        inst,
        continue: !def.abort
      });
    });
  else
    (_b = inst._zod).check ?? (_b.check = () => {});
});
var $ZodCheckRegex = /* @__PURE__ */ $constructor("$ZodCheckRegex", (inst, def) => {
  $ZodCheckStringFormat.init(inst, def);
  inst._zod.check = (payload) => {
    def.pattern.lastIndex = 0;
    if (def.pattern.test(payload.value))
      return;
    payload.issues.push({
      origin: "string",
      code: "invalid_format",
      format: "regex",
      input: payload.value,
      pattern: def.pattern.toString(),
      inst,
      continue: !def.abort
    });
  };
});
var $ZodCheckLowerCase = /* @__PURE__ */ $constructor("$ZodCheckLowerCase", (inst, def) => {
  def.pattern ?? (def.pattern = lowercase);
  $ZodCheckStringFormat.init(inst, def);
});
var $ZodCheckUpperCase = /* @__PURE__ */ $constructor("$ZodCheckUpperCase", (inst, def) => {
  def.pattern ?? (def.pattern = uppercase);
  $ZodCheckStringFormat.init(inst, def);
});
var $ZodCheckIncludes = /* @__PURE__ */ $constructor("$ZodCheckIncludes", (inst, def) => {
  $ZodCheck.init(inst, def);
  const escapedRegex = escapeRegex(def.includes);
  const pattern = new RegExp(typeof def.position === "number" ? `^.{${def.position}}${escapedRegex}` : escapedRegex);
  def.pattern = pattern;
  inst._zod.onattach.push((inst) => {
    const bag = inst._zod.bag;
    bag.patterns ?? (bag.patterns = new Set);
    bag.patterns.add(pattern);
  });
  inst._zod.check = (payload) => {
    if (payload.value.includes(def.includes, def.position))
      return;
    payload.issues.push({
      origin: "string",
      code: "invalid_format",
      format: "includes",
      includes: def.includes,
      input: payload.value,
      inst,
      continue: !def.abort
    });
  };
});
var $ZodCheckStartsWith = /* @__PURE__ */ $constructor("$ZodCheckStartsWith", (inst, def) => {
  $ZodCheck.init(inst, def);
  const pattern = new RegExp(`^${escapeRegex(def.prefix)}.*`);
  def.pattern ?? (def.pattern = pattern);
  inst._zod.onattach.push((inst) => {
    const bag = inst._zod.bag;
    bag.patterns ?? (bag.patterns = new Set);
    bag.patterns.add(pattern);
  });
  inst._zod.check = (payload) => {
    if (payload.value.startsWith(def.prefix))
      return;
    payload.issues.push({
      origin: "string",
      code: "invalid_format",
      format: "starts_with",
      prefix: def.prefix,
      input: payload.value,
      inst,
      continue: !def.abort
    });
  };
});
var $ZodCheckEndsWith = /* @__PURE__ */ $constructor("$ZodCheckEndsWith", (inst, def) => {
  $ZodCheck.init(inst, def);
  const pattern = new RegExp(`.*${escapeRegex(def.suffix)}$`);
  def.pattern ?? (def.pattern = pattern);
  inst._zod.onattach.push((inst) => {
    const bag = inst._zod.bag;
    bag.patterns ?? (bag.patterns = new Set);
    bag.patterns.add(pattern);
  });
  inst._zod.check = (payload) => {
    if (payload.value.endsWith(def.suffix))
      return;
    payload.issues.push({
      origin: "string",
      code: "invalid_format",
      format: "ends_with",
      suffix: def.suffix,
      input: payload.value,
      inst,
      continue: !def.abort
    });
  };
});
var $ZodCheckOverwrite = /* @__PURE__ */ $constructor("$ZodCheckOverwrite", (inst, def) => {
  $ZodCheck.init(inst, def);
  inst._zod.check = (payload) => {
    payload.value = def.tx(payload.value);
  };
});

// node_modules/zod/v4/core/doc.js
class Doc {
  constructor(args = []) {
    this.content = [];
    this.indent = 0;
    if (this)
      this.args = args;
  }
  indented(fn) {
    this.indent += 1;
    fn(this);
    this.indent -= 1;
  }
  write(arg) {
    if (typeof arg === "function") {
      arg(this, { execution: "sync" });
      arg(this, { execution: "async" });
      return;
    }
    const content = arg;
    const lines = content.split(`
`).filter((x) => x);
    const minIndent = Math.min(...lines.map((x) => x.length - x.trimStart().length));
    const dedented = lines.map((x) => x.slice(minIndent)).map((x) => " ".repeat(this.indent * 2) + x);
    for (const line of dedented) {
      this.content.push(line);
    }
  }
  compile() {
    const F = Function;
    const args = this?.args;
    const content = this?.content ?? [``];
    const lines = [...content.map((x) => `  ${x}`)];
    return new F(...args, lines.join(`
`));
  }
}

// node_modules/zod/v4/core/versions.js
var version = {
  major: 4,
  minor: 3,
  patch: 6
};

// node_modules/zod/v4/core/schemas.js
var $ZodType = /* @__PURE__ */ $constructor("$ZodType", (inst, def) => {
  var _a;
  inst ?? (inst = {});
  inst._zod.def = def;
  inst._zod.bag = inst._zod.bag || {};
  inst._zod.version = version;
  const checks = [...inst._zod.def.checks ?? []];
  if (inst._zod.traits.has("$ZodCheck")) {
    checks.unshift(inst);
  }
  for (const ch of checks) {
    for (const fn of ch._zod.onattach) {
      fn(inst);
    }
  }
  if (checks.length === 0) {
    (_a = inst._zod).deferred ?? (_a.deferred = []);
    inst._zod.deferred?.push(() => {
      inst._zod.run = inst._zod.parse;
    });
  } else {
    const runChecks = (payload, checks, ctx) => {
      let isAborted = aborted(payload);
      let asyncResult;
      for (const ch of checks) {
        if (ch._zod.def.when) {
          const shouldRun = ch._zod.def.when(payload);
          if (!shouldRun)
            continue;
        } else if (isAborted) {
          continue;
        }
        const currLen = payload.issues.length;
        const _ = ch._zod.check(payload);
        if (_ instanceof Promise && ctx?.async === false) {
          throw new $ZodAsyncError;
        }
        if (asyncResult || _ instanceof Promise) {
          asyncResult = (asyncResult ?? Promise.resolve()).then(async () => {
            await _;
            const nextLen = payload.issues.length;
            if (nextLen === currLen)
              return;
            if (!isAborted)
              isAborted = aborted(payload, currLen);
          });
        } else {
          const nextLen = payload.issues.length;
          if (nextLen === currLen)
            continue;
          if (!isAborted)
            isAborted = aborted(payload, currLen);
        }
      }
      if (asyncResult) {
        return asyncResult.then(() => {
          return payload;
        });
      }
      return payload;
    };
    const handleCanaryResult = (canary, payload, ctx) => {
      if (aborted(canary)) {
        canary.aborted = true;
        return canary;
      }
      const checkResult = runChecks(payload, checks, ctx);
      if (checkResult instanceof Promise) {
        if (ctx.async === false)
          throw new $ZodAsyncError;
        return checkResult.then((checkResult) => inst._zod.parse(checkResult, ctx));
      }
      return inst._zod.parse(checkResult, ctx);
    };
    inst._zod.run = (payload, ctx) => {
      if (ctx.skipChecks) {
        return inst._zod.parse(payload, ctx);
      }
      if (ctx.direction === "backward") {
        const canary = inst._zod.parse({ value: payload.value, issues: [] }, { ...ctx, skipChecks: true });
        if (canary instanceof Promise) {
          return canary.then((canary) => {
            return handleCanaryResult(canary, payload, ctx);
          });
        }
        return handleCanaryResult(canary, payload, ctx);
      }
      const result = inst._zod.parse(payload, ctx);
      if (result instanceof Promise) {
        if (ctx.async === false)
          throw new $ZodAsyncError;
        return result.then((result) => runChecks(result, checks, ctx));
      }
      return runChecks(result, checks, ctx);
    };
  }
  defineLazy(inst, "~standard", () => ({
    validate: (value) => {
      try {
        const r = safeParse(inst, value);
        return r.success ? { value: r.data } : { issues: r.error?.issues };
      } catch (_) {
        return safeParseAsync(inst, value).then((r) => r.success ? { value: r.data } : { issues: r.error?.issues });
      }
    },
    vendor: "zod",
    version: 1
  }));
});
var $ZodString = /* @__PURE__ */ $constructor("$ZodString", (inst, def) => {
  $ZodType.init(inst, def);
  inst._zod.pattern = [...inst?._zod.bag?.patterns ?? []].pop() ?? string(inst._zod.bag);
  inst._zod.parse = (payload, _) => {
    if (def.coerce)
      try {
        payload.value = String(payload.value);
      } catch (_) {}
    if (typeof payload.value === "string")
      return payload;
    payload.issues.push({
      expected: "string",
      code: "invalid_type",
      input: payload.value,
      inst
    });
    return payload;
  };
});
var $ZodStringFormat = /* @__PURE__ */ $constructor("$ZodStringFormat", (inst, def) => {
  $ZodCheckStringFormat.init(inst, def);
  $ZodString.init(inst, def);
});
var $ZodGUID = /* @__PURE__ */ $constructor("$ZodGUID", (inst, def) => {
  def.pattern ?? (def.pattern = guid);
  $ZodStringFormat.init(inst, def);
});
var $ZodUUID = /* @__PURE__ */ $constructor("$ZodUUID", (inst, def) => {
  if (def.version) {
    const versionMap = {
      v1: 1,
      v2: 2,
      v3: 3,
      v4: 4,
      v5: 5,
      v6: 6,
      v7: 7,
      v8: 8
    };
    const v = versionMap[def.version];
    if (v === undefined)
      throw new Error(`Invalid UUID version: "${def.version}"`);
    def.pattern ?? (def.pattern = uuid(v));
  } else
    def.pattern ?? (def.pattern = uuid());
  $ZodStringFormat.init(inst, def);
});
var $ZodEmail = /* @__PURE__ */ $constructor("$ZodEmail", (inst, def) => {
  def.pattern ?? (def.pattern = email);
  $ZodStringFormat.init(inst, def);
});
var $ZodURL = /* @__PURE__ */ $constructor("$ZodURL", (inst, def) => {
  $ZodStringFormat.init(inst, def);
  inst._zod.check = (payload) => {
    try {
      const trimmed = payload.value.trim();
      const url = new URL(trimmed);
      if (def.hostname) {
        def.hostname.lastIndex = 0;
        if (!def.hostname.test(url.hostname)) {
          payload.issues.push({
            code: "invalid_format",
            format: "url",
            note: "Invalid hostname",
            pattern: def.hostname.source,
            input: payload.value,
            inst,
            continue: !def.abort
          });
        }
      }
      if (def.protocol) {
        def.protocol.lastIndex = 0;
        if (!def.protocol.test(url.protocol.endsWith(":") ? url.protocol.slice(0, -1) : url.protocol)) {
          payload.issues.push({
            code: "invalid_format",
            format: "url",
            note: "Invalid protocol",
            pattern: def.protocol.source,
            input: payload.value,
            inst,
            continue: !def.abort
          });
        }
      }
      if (def.normalize) {
        payload.value = url.href;
      } else {
        payload.value = trimmed;
      }
      return;
    } catch (_) {
      payload.issues.push({
        code: "invalid_format",
        format: "url",
        input: payload.value,
        inst,
        continue: !def.abort
      });
    }
  };
});
var $ZodEmoji = /* @__PURE__ */ $constructor("$ZodEmoji", (inst, def) => {
  def.pattern ?? (def.pattern = emoji());
  $ZodStringFormat.init(inst, def);
});
var $ZodNanoID = /* @__PURE__ */ $constructor("$ZodNanoID", (inst, def) => {
  def.pattern ?? (def.pattern = nanoid);
  $ZodStringFormat.init(inst, def);
});
var $ZodCUID = /* @__PURE__ */ $constructor("$ZodCUID", (inst, def) => {
  def.pattern ?? (def.pattern = cuid);
  $ZodStringFormat.init(inst, def);
});
var $ZodCUID2 = /* @__PURE__ */ $constructor("$ZodCUID2", (inst, def) => {
  def.pattern ?? (def.pattern = cuid2);
  $ZodStringFormat.init(inst, def);
});
var $ZodULID = /* @__PURE__ */ $constructor("$ZodULID", (inst, def) => {
  def.pattern ?? (def.pattern = ulid);
  $ZodStringFormat.init(inst, def);
});
var $ZodXID = /* @__PURE__ */ $constructor("$ZodXID", (inst, def) => {
  def.pattern ?? (def.pattern = xid);
  $ZodStringFormat.init(inst, def);
});
var $ZodKSUID = /* @__PURE__ */ $constructor("$ZodKSUID", (inst, def) => {
  def.pattern ?? (def.pattern = ksuid);
  $ZodStringFormat.init(inst, def);
});
var $ZodISODateTime = /* @__PURE__ */ $constructor("$ZodISODateTime", (inst, def) => {
  def.pattern ?? (def.pattern = datetime(def));
  $ZodStringFormat.init(inst, def);
});
var $ZodISODate = /* @__PURE__ */ $constructor("$ZodISODate", (inst, def) => {
  def.pattern ?? (def.pattern = date);
  $ZodStringFormat.init(inst, def);
});
var $ZodISOTime = /* @__PURE__ */ $constructor("$ZodISOTime", (inst, def) => {
  def.pattern ?? (def.pattern = time(def));
  $ZodStringFormat.init(inst, def);
});
var $ZodISODuration = /* @__PURE__ */ $constructor("$ZodISODuration", (inst, def) => {
  def.pattern ?? (def.pattern = duration);
  $ZodStringFormat.init(inst, def);
});
var $ZodIPv4 = /* @__PURE__ */ $constructor("$ZodIPv4", (inst, def) => {
  def.pattern ?? (def.pattern = ipv4);
  $ZodStringFormat.init(inst, def);
  inst._zod.bag.format = `ipv4`;
});
var $ZodIPv6 = /* @__PURE__ */ $constructor("$ZodIPv6", (inst, def) => {
  def.pattern ?? (def.pattern = ipv6);
  $ZodStringFormat.init(inst, def);
  inst._zod.bag.format = `ipv6`;
  inst._zod.check = (payload) => {
    try {
      new URL(`http://[${payload.value}]`);
    } catch {
      payload.issues.push({
        code: "invalid_format",
        format: "ipv6",
        input: payload.value,
        inst,
        continue: !def.abort
      });
    }
  };
});
var $ZodCIDRv4 = /* @__PURE__ */ $constructor("$ZodCIDRv4", (inst, def) => {
  def.pattern ?? (def.pattern = cidrv4);
  $ZodStringFormat.init(inst, def);
});
var $ZodCIDRv6 = /* @__PURE__ */ $constructor("$ZodCIDRv6", (inst, def) => {
  def.pattern ?? (def.pattern = cidrv6);
  $ZodStringFormat.init(inst, def);
  inst._zod.check = (payload) => {
    const parts = payload.value.split("/");
    try {
      if (parts.length !== 2)
        throw new Error;
      const [address, prefix] = parts;
      if (!prefix)
        throw new Error;
      const prefixNum = Number(prefix);
      if (`${prefixNum}` !== prefix)
        throw new Error;
      if (prefixNum < 0 || prefixNum > 128)
        throw new Error;
      new URL(`http://[${address}]`);
    } catch {
      payload.issues.push({
        code: "invalid_format",
        format: "cidrv6",
        input: payload.value,
        inst,
        continue: !def.abort
      });
    }
  };
});
function isValidBase64(data) {
  if (data === "")
    return true;
  if (data.length % 4 !== 0)
    return false;
  try {
    atob(data);
    return true;
  } catch {
    return false;
  }
}
var $ZodBase64 = /* @__PURE__ */ $constructor("$ZodBase64", (inst, def) => {
  def.pattern ?? (def.pattern = base64);
  $ZodStringFormat.init(inst, def);
  inst._zod.bag.contentEncoding = "base64";
  inst._zod.check = (payload) => {
    if (isValidBase64(payload.value))
      return;
    payload.issues.push({
      code: "invalid_format",
      format: "base64",
      input: payload.value,
      inst,
      continue: !def.abort
    });
  };
});
function isValidBase64URL(data) {
  if (!base64url.test(data))
    return false;
  const base64 = data.replace(/[-_]/g, (c) => c === "-" ? "+" : "/");
  const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, "=");
  return isValidBase64(padded);
}
var $ZodBase64URL = /* @__PURE__ */ $constructor("$ZodBase64URL", (inst, def) => {
  def.pattern ?? (def.pattern = base64url);
  $ZodStringFormat.init(inst, def);
  inst._zod.bag.contentEncoding = "base64url";
  inst._zod.check = (payload) => {
    if (isValidBase64URL(payload.value))
      return;
    payload.issues.push({
      code: "invalid_format",
      format: "base64url",
      input: payload.value,
      inst,
      continue: !def.abort
    });
  };
});
var $ZodE164 = /* @__PURE__ */ $constructor("$ZodE164", (inst, def) => {
  def.pattern ?? (def.pattern = e164);
  $ZodStringFormat.init(inst, def);
});
function isValidJWT(token, algorithm = null) {
  try {
    const tokensParts = token.split(".");
    if (tokensParts.length !== 3)
      return false;
    const [header] = tokensParts;
    if (!header)
      return false;
    const parsedHeader = JSON.parse(atob(header));
    if ("typ" in parsedHeader && parsedHeader?.typ !== "JWT")
      return false;
    if (!parsedHeader.alg)
      return false;
    if (algorithm && (!("alg" in parsedHeader) || parsedHeader.alg !== algorithm))
      return false;
    return true;
  } catch {
    return false;
  }
}
var $ZodJWT = /* @__PURE__ */ $constructor("$ZodJWT", (inst, def) => {
  $ZodStringFormat.init(inst, def);
  inst._zod.check = (payload) => {
    if (isValidJWT(payload.value, def.alg))
      return;
    payload.issues.push({
      code: "invalid_format",
      format: "jwt",
      input: payload.value,
      inst,
      continue: !def.abort
    });
  };
});
var $ZodNumber = /* @__PURE__ */ $constructor("$ZodNumber", (inst, def) => {
  $ZodType.init(inst, def);
  inst._zod.pattern = inst._zod.bag.pattern ?? number;
  inst._zod.parse = (payload, _ctx) => {
    if (def.coerce)
      try {
        payload.value = Number(payload.value);
      } catch (_) {}
    const input = payload.value;
    if (typeof input === "number" && !Number.isNaN(input) && Number.isFinite(input)) {
      return payload;
    }
    const received = typeof input === "number" ? Number.isNaN(input) ? "NaN" : !Number.isFinite(input) ? "Infinity" : undefined : undefined;
    payload.issues.push({
      expected: "number",
      code: "invalid_type",
      input,
      inst,
      ...received ? { received } : {}
    });
    return payload;
  };
});
var $ZodNumberFormat = /* @__PURE__ */ $constructor("$ZodNumberFormat", (inst, def) => {
  $ZodCheckNumberFormat.init(inst, def);
  $ZodNumber.init(inst, def);
});
var $ZodBoolean = /* @__PURE__ */ $constructor("$ZodBoolean", (inst, def) => {
  $ZodType.init(inst, def);
  inst._zod.pattern = boolean;
  inst._zod.parse = (payload, _ctx) => {
    if (def.coerce)
      try {
        payload.value = Boolean(payload.value);
      } catch (_) {}
    const input = payload.value;
    if (typeof input === "boolean")
      return payload;
    payload.issues.push({
      expected: "boolean",
      code: "invalid_type",
      input,
      inst
    });
    return payload;
  };
});
var $ZodUnknown = /* @__PURE__ */ $constructor("$ZodUnknown", (inst, def) => {
  $ZodType.init(inst, def);
  inst._zod.parse = (payload) => payload;
});
var $ZodNever = /* @__PURE__ */ $constructor("$ZodNever", (inst, def) => {
  $ZodType.init(inst, def);
  inst._zod.parse = (payload, _ctx) => {
    payload.issues.push({
      expected: "never",
      code: "invalid_type",
      input: payload.value,
      inst
    });
    return payload;
  };
});
function handleArrayResult(result, final, index) {
  if (result.issues.length) {
    final.issues.push(...prefixIssues(index, result.issues));
  }
  final.value[index] = result.value;
}
var $ZodArray = /* @__PURE__ */ $constructor("$ZodArray", (inst, def) => {
  $ZodType.init(inst, def);
  inst._zod.parse = (payload, ctx) => {
    const input = payload.value;
    if (!Array.isArray(input)) {
      payload.issues.push({
        expected: "array",
        code: "invalid_type",
        input,
        inst
      });
      return payload;
    }
    payload.value = Array(input.length);
    const proms = [];
    for (let i = 0;i < input.length; i++) {
      const item = input[i];
      const result = def.element._zod.run({
        value: item,
        issues: []
      }, ctx);
      if (result instanceof Promise) {
        proms.push(result.then((result) => handleArrayResult(result, payload, i)));
      } else {
        handleArrayResult(result, payload, i);
      }
    }
    if (proms.length) {
      return Promise.all(proms).then(() => payload);
    }
    return payload;
  };
});
function handlePropertyResult(result, final, key, input, isOptionalOut) {
  if (result.issues.length) {
    if (isOptionalOut && !(key in input)) {
      return;
    }
    final.issues.push(...prefixIssues(key, result.issues));
  }
  if (result.value === undefined) {
    if (key in input) {
      final.value[key] = undefined;
    }
  } else {
    final.value[key] = result.value;
  }
}
function normalizeDef(def) {
  const keys = Object.keys(def.shape);
  for (const k of keys) {
    if (!def.shape?.[k]?._zod?.traits?.has("$ZodType")) {
      throw new Error(`Invalid element at key "${k}": expected a Zod schema`);
    }
  }
  const okeys = optionalKeys(def.shape);
  return {
    ...def,
    keys,
    keySet: new Set(keys),
    numKeys: keys.length,
    optionalKeys: new Set(okeys)
  };
}
function handleCatchall(proms, input, payload, ctx, def, inst) {
  const unrecognized = [];
  const keySet = def.keySet;
  const _catchall = def.catchall._zod;
  const t = _catchall.def.type;
  const isOptionalOut = _catchall.optout === "optional";
  for (const key in input) {
    if (keySet.has(key))
      continue;
    if (t === "never") {
      unrecognized.push(key);
      continue;
    }
    const r = _catchall.run({ value: input[key], issues: [] }, ctx);
    if (r instanceof Promise) {
      proms.push(r.then((r) => handlePropertyResult(r, payload, key, input, isOptionalOut)));
    } else {
      handlePropertyResult(r, payload, key, input, isOptionalOut);
    }
  }
  if (unrecognized.length) {
    payload.issues.push({
      code: "unrecognized_keys",
      keys: unrecognized,
      input,
      inst
    });
  }
  if (!proms.length)
    return payload;
  return Promise.all(proms).then(() => {
    return payload;
  });
}
var $ZodObject = /* @__PURE__ */ $constructor("$ZodObject", (inst, def) => {
  $ZodType.init(inst, def);
  const desc = Object.getOwnPropertyDescriptor(def, "shape");
  if (!desc?.get) {
    const sh = def.shape;
    Object.defineProperty(def, "shape", {
      get: () => {
        const newSh = { ...sh };
        Object.defineProperty(def, "shape", {
          value: newSh
        });
        return newSh;
      }
    });
  }
  const _normalized = cached(() => normalizeDef(def));
  defineLazy(inst._zod, "propValues", () => {
    const shape = def.shape;
    const propValues = {};
    for (const key in shape) {
      const field = shape[key]._zod;
      if (field.values) {
        propValues[key] ?? (propValues[key] = new Set);
        for (const v of field.values)
          propValues[key].add(v);
      }
    }
    return propValues;
  });
  const isObject2 = isObject;
  const catchall = def.catchall;
  let value;
  inst._zod.parse = (payload, ctx) => {
    value ?? (value = _normalized.value);
    const input = payload.value;
    if (!isObject2(input)) {
      payload.issues.push({
        expected: "object",
        code: "invalid_type",
        input,
        inst
      });
      return payload;
    }
    payload.value = {};
    const proms = [];
    const shape = value.shape;
    for (const key of value.keys) {
      const el = shape[key];
      const isOptionalOut = el._zod.optout === "optional";
      const r = el._zod.run({ value: input[key], issues: [] }, ctx);
      if (r instanceof Promise) {
        proms.push(r.then((r) => handlePropertyResult(r, payload, key, input, isOptionalOut)));
      } else {
        handlePropertyResult(r, payload, key, input, isOptionalOut);
      }
    }
    if (!catchall) {
      return proms.length ? Promise.all(proms).then(() => payload) : payload;
    }
    return handleCatchall(proms, input, payload, ctx, _normalized.value, inst);
  };
});
var $ZodObjectJIT = /* @__PURE__ */ $constructor("$ZodObjectJIT", (inst, def) => {
  $ZodObject.init(inst, def);
  const superParse = inst._zod.parse;
  const _normalized = cached(() => normalizeDef(def));
  const generateFastpass = (shape) => {
    const doc = new Doc(["shape", "payload", "ctx"]);
    const normalized = _normalized.value;
    const parseStr = (key) => {
      const k = esc(key);
      return `shape[${k}]._zod.run({ value: input[${k}], issues: [] }, ctx)`;
    };
    doc.write(`const input = payload.value;`);
    const ids = Object.create(null);
    let counter = 0;
    for (const key of normalized.keys) {
      ids[key] = `key_${counter++}`;
    }
    doc.write(`const newResult = {};`);
    for (const key of normalized.keys) {
      const id = ids[key];
      const k = esc(key);
      const schema = shape[key];
      const isOptionalOut = schema?._zod?.optout === "optional";
      doc.write(`const ${id} = ${parseStr(key)};`);
      if (isOptionalOut) {
        doc.write(`
        if (${id}.issues.length) {
          if (${k} in input) {
            payload.issues = payload.issues.concat(${id}.issues.map(iss => ({
              ...iss,
              path: iss.path ? [${k}, ...iss.path] : [${k}]
            })));
          }
        }
        
        if (${id}.value === undefined) {
          if (${k} in input) {
            newResult[${k}] = undefined;
          }
        } else {
          newResult[${k}] = ${id}.value;
        }
        
      `);
      } else {
        doc.write(`
        if (${id}.issues.length) {
          payload.issues = payload.issues.concat(${id}.issues.map(iss => ({
            ...iss,
            path: iss.path ? [${k}, ...iss.path] : [${k}]
          })));
        }
        
        if (${id}.value === undefined) {
          if (${k} in input) {
            newResult[${k}] = undefined;
          }
        } else {
          newResult[${k}] = ${id}.value;
        }
        
      `);
      }
    }
    doc.write(`payload.value = newResult;`);
    doc.write(`return payload;`);
    const fn = doc.compile();
    return (payload, ctx) => fn(shape, payload, ctx);
  };
  let fastpass;
  const isObject2 = isObject;
  const jit = !globalConfig.jitless;
  const allowsEval2 = allowsEval;
  const fastEnabled = jit && allowsEval2.value;
  const catchall = def.catchall;
  let value;
  inst._zod.parse = (payload, ctx) => {
    value ?? (value = _normalized.value);
    const input = payload.value;
    if (!isObject2(input)) {
      payload.issues.push({
        expected: "object",
        code: "invalid_type",
        input,
        inst
      });
      return payload;
    }
    if (jit && fastEnabled && ctx?.async === false && ctx.jitless !== true) {
      if (!fastpass)
        fastpass = generateFastpass(def.shape);
      payload = fastpass(payload, ctx);
      if (!catchall)
        return payload;
      return handleCatchall([], input, payload, ctx, value, inst);
    }
    return superParse(payload, ctx);
  };
});
function handleUnionResults(results, final, inst, ctx) {
  for (const result of results) {
    if (result.issues.length === 0) {
      final.value = result.value;
      return final;
    }
  }
  const nonaborted = results.filter((r) => !aborted(r));
  if (nonaborted.length === 1) {
    final.value = nonaborted[0].value;
    return nonaborted[0];
  }
  final.issues.push({
    code: "invalid_union",
    input: final.value,
    inst,
    errors: results.map((result) => result.issues.map((iss) => finalizeIssue(iss, ctx, config())))
  });
  return final;
}
var $ZodUnion = /* @__PURE__ */ $constructor("$ZodUnion", (inst, def) => {
  $ZodType.init(inst, def);
  defineLazy(inst._zod, "optin", () => def.options.some((o) => o._zod.optin === "optional") ? "optional" : undefined);
  defineLazy(inst._zod, "optout", () => def.options.some((o) => o._zod.optout === "optional") ? "optional" : undefined);
  defineLazy(inst._zod, "values", () => {
    if (def.options.every((o) => o._zod.values)) {
      return new Set(def.options.flatMap((option) => Array.from(option._zod.values)));
    }
    return;
  });
  defineLazy(inst._zod, "pattern", () => {
    if (def.options.every((o) => o._zod.pattern)) {
      const patterns = def.options.map((o) => o._zod.pattern);
      return new RegExp(`^(${patterns.map((p) => cleanRegex(p.source)).join("|")})$`);
    }
    return;
  });
  const single = def.options.length === 1;
  const first = def.options[0]._zod.run;
  inst._zod.parse = (payload, ctx) => {
    if (single) {
      return first(payload, ctx);
    }
    let async = false;
    const results = [];
    for (const option of def.options) {
      const result = option._zod.run({
        value: payload.value,
        issues: []
      }, ctx);
      if (result instanceof Promise) {
        results.push(result);
        async = true;
      } else {
        if (result.issues.length === 0)
          return result;
        results.push(result);
      }
    }
    if (!async)
      return handleUnionResults(results, payload, inst, ctx);
    return Promise.all(results).then((results) => {
      return handleUnionResults(results, payload, inst, ctx);
    });
  };
});
var $ZodDiscriminatedUnion = /* @__PURE__ */ $constructor("$ZodDiscriminatedUnion", (inst, def) => {
  def.inclusive = false;
  $ZodUnion.init(inst, def);
  const _super = inst._zod.parse;
  defineLazy(inst._zod, "propValues", () => {
    const propValues = {};
    for (const option of def.options) {
      const pv = option._zod.propValues;
      if (!pv || Object.keys(pv).length === 0)
        throw new Error(`Invalid discriminated union option at index "${def.options.indexOf(option)}"`);
      for (const [k, v] of Object.entries(pv)) {
        if (!propValues[k])
          propValues[k] = new Set;
        for (const val of v) {
          propValues[k].add(val);
        }
      }
    }
    return propValues;
  });
  const disc = cached(() => {
    const opts = def.options;
    const map = new Map;
    for (const o of opts) {
      const values = o._zod.propValues?.[def.discriminator];
      if (!values || values.size === 0)
        throw new Error(`Invalid discriminated union option at index "${def.options.indexOf(o)}"`);
      for (const v of values) {
        if (map.has(v)) {
          throw new Error(`Duplicate discriminator value "${String(v)}"`);
        }
        map.set(v, o);
      }
    }
    return map;
  });
  inst._zod.parse = (payload, ctx) => {
    const input = payload.value;
    if (!isObject(input)) {
      payload.issues.push({
        code: "invalid_type",
        expected: "object",
        input,
        inst
      });
      return payload;
    }
    const opt = disc.value.get(input?.[def.discriminator]);
    if (opt) {
      return opt._zod.run(payload, ctx);
    }
    if (def.unionFallback) {
      return _super(payload, ctx);
    }
    payload.issues.push({
      code: "invalid_union",
      errors: [],
      note: "No matching discriminator",
      discriminator: def.discriminator,
      input,
      path: [def.discriminator],
      inst
    });
    return payload;
  };
});
var $ZodIntersection = /* @__PURE__ */ $constructor("$ZodIntersection", (inst, def) => {
  $ZodType.init(inst, def);
  inst._zod.parse = (payload, ctx) => {
    const input = payload.value;
    const left = def.left._zod.run({ value: input, issues: [] }, ctx);
    const right = def.right._zod.run({ value: input, issues: [] }, ctx);
    const async = left instanceof Promise || right instanceof Promise;
    if (async) {
      return Promise.all([left, right]).then(([left, right]) => {
        return handleIntersectionResults(payload, left, right);
      });
    }
    return handleIntersectionResults(payload, left, right);
  };
});
function mergeValues(a, b) {
  if (a === b) {
    return { valid: true, data: a };
  }
  if (a instanceof Date && b instanceof Date && +a === +b) {
    return { valid: true, data: a };
  }
  if (isPlainObject(a) && isPlainObject(b)) {
    const bKeys = Object.keys(b);
    const sharedKeys = Object.keys(a).filter((key) => bKeys.indexOf(key) !== -1);
    const newObj = { ...a, ...b };
    for (const key of sharedKeys) {
      const sharedValue = mergeValues(a[key], b[key]);
      if (!sharedValue.valid) {
        return {
          valid: false,
          mergeErrorPath: [key, ...sharedValue.mergeErrorPath]
        };
      }
      newObj[key] = sharedValue.data;
    }
    return { valid: true, data: newObj };
  }
  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length) {
      return { valid: false, mergeErrorPath: [] };
    }
    const newArray = [];
    for (let index = 0;index < a.length; index++) {
      const itemA = a[index];
      const itemB = b[index];
      const sharedValue = mergeValues(itemA, itemB);
      if (!sharedValue.valid) {
        return {
          valid: false,
          mergeErrorPath: [index, ...sharedValue.mergeErrorPath]
        };
      }
      newArray.push(sharedValue.data);
    }
    return { valid: true, data: newArray };
  }
  return { valid: false, mergeErrorPath: [] };
}
function handleIntersectionResults(result, left, right) {
  const unrecKeys = new Map;
  let unrecIssue;
  for (const iss of left.issues) {
    if (iss.code === "unrecognized_keys") {
      unrecIssue ?? (unrecIssue = iss);
      for (const k of iss.keys) {
        if (!unrecKeys.has(k))
          unrecKeys.set(k, {});
        unrecKeys.get(k).l = true;
      }
    } else {
      result.issues.push(iss);
    }
  }
  for (const iss of right.issues) {
    if (iss.code === "unrecognized_keys") {
      for (const k of iss.keys) {
        if (!unrecKeys.has(k))
          unrecKeys.set(k, {});
        unrecKeys.get(k).r = true;
      }
    } else {
      result.issues.push(iss);
    }
  }
  const bothKeys = [...unrecKeys].filter(([, f]) => f.l && f.r).map(([k]) => k);
  if (bothKeys.length && unrecIssue) {
    result.issues.push({ ...unrecIssue, keys: bothKeys });
  }
  if (aborted(result))
    return result;
  const merged = mergeValues(left.value, right.value);
  if (!merged.valid) {
    throw new Error(`Unmergable intersection. Error path: ` + `${JSON.stringify(merged.mergeErrorPath)}`);
  }
  result.value = merged.data;
  return result;
}
var $ZodRecord = /* @__PURE__ */ $constructor("$ZodRecord", (inst, def) => {
  $ZodType.init(inst, def);
  inst._zod.parse = (payload, ctx) => {
    const input = payload.value;
    if (!isPlainObject(input)) {
      payload.issues.push({
        expected: "record",
        code: "invalid_type",
        input,
        inst
      });
      return payload;
    }
    const proms = [];
    const values = def.keyType._zod.values;
    if (values) {
      payload.value = {};
      const recordKeys = new Set;
      for (const key of values) {
        if (typeof key === "string" || typeof key === "number" || typeof key === "symbol") {
          recordKeys.add(typeof key === "number" ? key.toString() : key);
          const result = def.valueType._zod.run({ value: input[key], issues: [] }, ctx);
          if (result instanceof Promise) {
            proms.push(result.then((result) => {
              if (result.issues.length) {
                payload.issues.push(...prefixIssues(key, result.issues));
              }
              payload.value[key] = result.value;
            }));
          } else {
            if (result.issues.length) {
              payload.issues.push(...prefixIssues(key, result.issues));
            }
            payload.value[key] = result.value;
          }
        }
      }
      let unrecognized;
      for (const key in input) {
        if (!recordKeys.has(key)) {
          unrecognized = unrecognized ?? [];
          unrecognized.push(key);
        }
      }
      if (unrecognized && unrecognized.length > 0) {
        payload.issues.push({
          code: "unrecognized_keys",
          input,
          inst,
          keys: unrecognized
        });
      }
    } else {
      payload.value = {};
      for (const key of Reflect.ownKeys(input)) {
        if (key === "__proto__")
          continue;
        let keyResult = def.keyType._zod.run({ value: key, issues: [] }, ctx);
        if (keyResult instanceof Promise) {
          throw new Error("Async schemas not supported in object keys currently");
        }
        const checkNumericKey = typeof key === "string" && number.test(key) && keyResult.issues.length;
        if (checkNumericKey) {
          const retryResult = def.keyType._zod.run({ value: Number(key), issues: [] }, ctx);
          if (retryResult instanceof Promise) {
            throw new Error("Async schemas not supported in object keys currently");
          }
          if (retryResult.issues.length === 0) {
            keyResult = retryResult;
          }
        }
        if (keyResult.issues.length) {
          if (def.mode === "loose") {
            payload.value[key] = input[key];
          } else {
            payload.issues.push({
              code: "invalid_key",
              origin: "record",
              issues: keyResult.issues.map((iss) => finalizeIssue(iss, ctx, config())),
              input: key,
              path: [key],
              inst
            });
          }
          continue;
        }
        const result = def.valueType._zod.run({ value: input[key], issues: [] }, ctx);
        if (result instanceof Promise) {
          proms.push(result.then((result) => {
            if (result.issues.length) {
              payload.issues.push(...prefixIssues(key, result.issues));
            }
            payload.value[keyResult.value] = result.value;
          }));
        } else {
          if (result.issues.length) {
            payload.issues.push(...prefixIssues(key, result.issues));
          }
          payload.value[keyResult.value] = result.value;
        }
      }
    }
    if (proms.length) {
      return Promise.all(proms).then(() => payload);
    }
    return payload;
  };
});
var $ZodEnum = /* @__PURE__ */ $constructor("$ZodEnum", (inst, def) => {
  $ZodType.init(inst, def);
  const values = getEnumValues(def.entries);
  const valuesSet = new Set(values);
  inst._zod.values = valuesSet;
  inst._zod.pattern = new RegExp(`^(${values.filter((k) => propertyKeyTypes.has(typeof k)).map((o) => typeof o === "string" ? escapeRegex(o) : o.toString()).join("|")})$`);
  inst._zod.parse = (payload, _ctx) => {
    const input = payload.value;
    if (valuesSet.has(input)) {
      return payload;
    }
    payload.issues.push({
      code: "invalid_value",
      values,
      input,
      inst
    });
    return payload;
  };
});
var $ZodLiteral = /* @__PURE__ */ $constructor("$ZodLiteral", (inst, def) => {
  $ZodType.init(inst, def);
  if (def.values.length === 0) {
    throw new Error("Cannot create literal schema with no valid values");
  }
  const values = new Set(def.values);
  inst._zod.values = values;
  inst._zod.pattern = new RegExp(`^(${def.values.map((o) => typeof o === "string" ? escapeRegex(o) : o ? escapeRegex(o.toString()) : String(o)).join("|")})$`);
  inst._zod.parse = (payload, _ctx) => {
    const input = payload.value;
    if (values.has(input)) {
      return payload;
    }
    payload.issues.push({
      code: "invalid_value",
      values: def.values,
      input,
      inst
    });
    return payload;
  };
});
var $ZodTransform = /* @__PURE__ */ $constructor("$ZodTransform", (inst, def) => {
  $ZodType.init(inst, def);
  inst._zod.parse = (payload, ctx) => {
    if (ctx.direction === "backward") {
      throw new $ZodEncodeError(inst.constructor.name);
    }
    const _out = def.transform(payload.value, payload);
    if (ctx.async) {
      const output = _out instanceof Promise ? _out : Promise.resolve(_out);
      return output.then((output) => {
        payload.value = output;
        return payload;
      });
    }
    if (_out instanceof Promise) {
      throw new $ZodAsyncError;
    }
    payload.value = _out;
    return payload;
  };
});
function handleOptionalResult(result, input) {
  if (result.issues.length && input === undefined) {
    return { issues: [], value: undefined };
  }
  return result;
}
var $ZodOptional = /* @__PURE__ */ $constructor("$ZodOptional", (inst, def) => {
  $ZodType.init(inst, def);
  inst._zod.optin = "optional";
  inst._zod.optout = "optional";
  defineLazy(inst._zod, "values", () => {
    return def.innerType._zod.values ? new Set([...def.innerType._zod.values, undefined]) : undefined;
  });
  defineLazy(inst._zod, "pattern", () => {
    const pattern = def.innerType._zod.pattern;
    return pattern ? new RegExp(`^(${cleanRegex(pattern.source)})?$`) : undefined;
  });
  inst._zod.parse = (payload, ctx) => {
    if (def.innerType._zod.optin === "optional") {
      const result = def.innerType._zod.run(payload, ctx);
      if (result instanceof Promise)
        return result.then((r) => handleOptionalResult(r, payload.value));
      return handleOptionalResult(result, payload.value);
    }
    if (payload.value === undefined) {
      return payload;
    }
    return def.innerType._zod.run(payload, ctx);
  };
});
var $ZodExactOptional = /* @__PURE__ */ $constructor("$ZodExactOptional", (inst, def) => {
  $ZodOptional.init(inst, def);
  defineLazy(inst._zod, "values", () => def.innerType._zod.values);
  defineLazy(inst._zod, "pattern", () => def.innerType._zod.pattern);
  inst._zod.parse = (payload, ctx) => {
    return def.innerType._zod.run(payload, ctx);
  };
});
var $ZodNullable = /* @__PURE__ */ $constructor("$ZodNullable", (inst, def) => {
  $ZodType.init(inst, def);
  defineLazy(inst._zod, "optin", () => def.innerType._zod.optin);
  defineLazy(inst._zod, "optout", () => def.innerType._zod.optout);
  defineLazy(inst._zod, "pattern", () => {
    const pattern = def.innerType._zod.pattern;
    return pattern ? new RegExp(`^(${cleanRegex(pattern.source)}|null)$`) : undefined;
  });
  defineLazy(inst._zod, "values", () => {
    return def.innerType._zod.values ? new Set([...def.innerType._zod.values, null]) : undefined;
  });
  inst._zod.parse = (payload, ctx) => {
    if (payload.value === null)
      return payload;
    return def.innerType._zod.run(payload, ctx);
  };
});
var $ZodDefault = /* @__PURE__ */ $constructor("$ZodDefault", (inst, def) => {
  $ZodType.init(inst, def);
  inst._zod.optin = "optional";
  defineLazy(inst._zod, "values", () => def.innerType._zod.values);
  inst._zod.parse = (payload, ctx) => {
    if (ctx.direction === "backward") {
      return def.innerType._zod.run(payload, ctx);
    }
    if (payload.value === undefined) {
      payload.value = def.defaultValue;
      return payload;
    }
    const result = def.innerType._zod.run(payload, ctx);
    if (result instanceof Promise) {
      return result.then((result) => handleDefaultResult(result, def));
    }
    return handleDefaultResult(result, def);
  };
});
function handleDefaultResult(payload, def) {
  if (payload.value === undefined) {
    payload.value = def.defaultValue;
  }
  return payload;
}
var $ZodPrefault = /* @__PURE__ */ $constructor("$ZodPrefault", (inst, def) => {
  $ZodType.init(inst, def);
  inst._zod.optin = "optional";
  defineLazy(inst._zod, "values", () => def.innerType._zod.values);
  inst._zod.parse = (payload, ctx) => {
    if (ctx.direction === "backward") {
      return def.innerType._zod.run(payload, ctx);
    }
    if (payload.value === undefined) {
      payload.value = def.defaultValue;
    }
    return def.innerType._zod.run(payload, ctx);
  };
});
var $ZodNonOptional = /* @__PURE__ */ $constructor("$ZodNonOptional", (inst, def) => {
  $ZodType.init(inst, def);
  defineLazy(inst._zod, "values", () => {
    const v = def.innerType._zod.values;
    return v ? new Set([...v].filter((x) => x !== undefined)) : undefined;
  });
  inst._zod.parse = (payload, ctx) => {
    const result = def.innerType._zod.run(payload, ctx);
    if (result instanceof Promise) {
      return result.then((result) => handleNonOptionalResult(result, inst));
    }
    return handleNonOptionalResult(result, inst);
  };
});
function handleNonOptionalResult(payload, inst) {
  if (!payload.issues.length && payload.value === undefined) {
    payload.issues.push({
      code: "invalid_type",
      expected: "nonoptional",
      input: payload.value,
      inst
    });
  }
  return payload;
}
var $ZodCatch = /* @__PURE__ */ $constructor("$ZodCatch", (inst, def) => {
  $ZodType.init(inst, def);
  defineLazy(inst._zod, "optin", () => def.innerType._zod.optin);
  defineLazy(inst._zod, "optout", () => def.innerType._zod.optout);
  defineLazy(inst._zod, "values", () => def.innerType._zod.values);
  inst._zod.parse = (payload, ctx) => {
    if (ctx.direction === "backward") {
      return def.innerType._zod.run(payload, ctx);
    }
    const result = def.innerType._zod.run(payload, ctx);
    if (result instanceof Promise) {
      return result.then((result) => {
        payload.value = result.value;
        if (result.issues.length) {
          payload.value = def.catchValue({
            ...payload,
            error: {
              issues: result.issues.map((iss) => finalizeIssue(iss, ctx, config()))
            },
            input: payload.value
          });
          payload.issues = [];
        }
        return payload;
      });
    }
    payload.value = result.value;
    if (result.issues.length) {
      payload.value = def.catchValue({
        ...payload,
        error: {
          issues: result.issues.map((iss) => finalizeIssue(iss, ctx, config()))
        },
        input: payload.value
      });
      payload.issues = [];
    }
    return payload;
  };
});
var $ZodPipe = /* @__PURE__ */ $constructor("$ZodPipe", (inst, def) => {
  $ZodType.init(inst, def);
  defineLazy(inst._zod, "values", () => def.in._zod.values);
  defineLazy(inst._zod, "optin", () => def.in._zod.optin);
  defineLazy(inst._zod, "optout", () => def.out._zod.optout);
  defineLazy(inst._zod, "propValues", () => def.in._zod.propValues);
  inst._zod.parse = (payload, ctx) => {
    if (ctx.direction === "backward") {
      const right = def.out._zod.run(payload, ctx);
      if (right instanceof Promise) {
        return right.then((right) => handlePipeResult(right, def.in, ctx));
      }
      return handlePipeResult(right, def.in, ctx);
    }
    const left = def.in._zod.run(payload, ctx);
    if (left instanceof Promise) {
      return left.then((left) => handlePipeResult(left, def.out, ctx));
    }
    return handlePipeResult(left, def.out, ctx);
  };
});
function handlePipeResult(left, next, ctx) {
  if (left.issues.length) {
    left.aborted = true;
    return left;
  }
  return next._zod.run({ value: left.value, issues: left.issues }, ctx);
}
var $ZodReadonly = /* @__PURE__ */ $constructor("$ZodReadonly", (inst, def) => {
  $ZodType.init(inst, def);
  defineLazy(inst._zod, "propValues", () => def.innerType._zod.propValues);
  defineLazy(inst._zod, "values", () => def.innerType._zod.values);
  defineLazy(inst._zod, "optin", () => def.innerType?._zod?.optin);
  defineLazy(inst._zod, "optout", () => def.innerType?._zod?.optout);
  inst._zod.parse = (payload, ctx) => {
    if (ctx.direction === "backward") {
      return def.innerType._zod.run(payload, ctx);
    }
    const result = def.innerType._zod.run(payload, ctx);
    if (result instanceof Promise) {
      return result.then(handleReadonlyResult);
    }
    return handleReadonlyResult(result);
  };
});
function handleReadonlyResult(payload) {
  payload.value = Object.freeze(payload.value);
  return payload;
}
var $ZodCustom = /* @__PURE__ */ $constructor("$ZodCustom", (inst, def) => {
  $ZodCheck.init(inst, def);
  $ZodType.init(inst, def);
  inst._zod.parse = (payload, _) => {
    return payload;
  };
  inst._zod.check = (payload) => {
    const input = payload.value;
    const r = def.fn(input);
    if (r instanceof Promise) {
      return r.then((r) => handleRefineResult(r, payload, input, inst));
    }
    handleRefineResult(r, payload, input, inst);
    return;
  };
});
function handleRefineResult(result, payload, input, inst) {
  if (!result) {
    const _iss = {
      code: "custom",
      input,
      inst,
      path: [...inst._zod.def.path ?? []],
      continue: !inst._zod.def.abort
    };
    if (inst._zod.def.params)
      _iss.params = inst._zod.def.params;
    payload.issues.push(issue(_iss));
  }
}
// node_modules/zod/v4/core/registries.js
var _a;
var $output = Symbol("ZodOutput");
var $input = Symbol("ZodInput");

class $ZodRegistry {
  constructor() {
    this._map = new WeakMap;
    this._idmap = new Map;
  }
  add(schema, ..._meta) {
    const meta = _meta[0];
    this._map.set(schema, meta);
    if (meta && typeof meta === "object" && "id" in meta) {
      this._idmap.set(meta.id, schema);
    }
    return this;
  }
  clear() {
    this._map = new WeakMap;
    this._idmap = new Map;
    return this;
  }
  remove(schema) {
    const meta = this._map.get(schema);
    if (meta && typeof meta === "object" && "id" in meta) {
      this._idmap.delete(meta.id);
    }
    this._map.delete(schema);
    return this;
  }
  get(schema) {
    const p = schema._zod.parent;
    if (p) {
      const pm = { ...this.get(p) ?? {} };
      delete pm.id;
      const f = { ...pm, ...this._map.get(schema) };
      return Object.keys(f).length ? f : undefined;
    }
    return this._map.get(schema);
  }
  has(schema) {
    return this._map.has(schema);
  }
}
function registry() {
  return new $ZodRegistry;
}
(_a = globalThis).__zod_globalRegistry ?? (_a.__zod_globalRegistry = registry());
var globalRegistry = globalThis.__zod_globalRegistry;
// node_modules/zod/v4/core/api.js
function _string(Class, params) {
  return new Class({
    type: "string",
    ...normalizeParams(params)
  });
}
function _email(Class, params) {
  return new Class({
    type: "string",
    format: "email",
    check: "string_format",
    abort: false,
    ...normalizeParams(params)
  });
}
function _guid(Class, params) {
  return new Class({
    type: "string",
    format: "guid",
    check: "string_format",
    abort: false,
    ...normalizeParams(params)
  });
}
function _uuid(Class, params) {
  return new Class({
    type: "string",
    format: "uuid",
    check: "string_format",
    abort: false,
    ...normalizeParams(params)
  });
}
function _uuidv4(Class, params) {
  return new Class({
    type: "string",
    format: "uuid",
    check: "string_format",
    abort: false,
    version: "v4",
    ...normalizeParams(params)
  });
}
function _uuidv6(Class, params) {
  return new Class({
    type: "string",
    format: "uuid",
    check: "string_format",
    abort: false,
    version: "v6",
    ...normalizeParams(params)
  });
}
function _uuidv7(Class, params) {
  return new Class({
    type: "string",
    format: "uuid",
    check: "string_format",
    abort: false,
    version: "v7",
    ...normalizeParams(params)
  });
}
function _url(Class, params) {
  return new Class({
    type: "string",
    format: "url",
    check: "string_format",
    abort: false,
    ...normalizeParams(params)
  });
}
function _emoji2(Class, params) {
  return new Class({
    type: "string",
    format: "emoji",
    check: "string_format",
    abort: false,
    ...normalizeParams(params)
  });
}
function _nanoid(Class, params) {
  return new Class({
    type: "string",
    format: "nanoid",
    check: "string_format",
    abort: false,
    ...normalizeParams(params)
  });
}
function _cuid(Class, params) {
  return new Class({
    type: "string",
    format: "cuid",
    check: "string_format",
    abort: false,
    ...normalizeParams(params)
  });
}
function _cuid2(Class, params) {
  return new Class({
    type: "string",
    format: "cuid2",
    check: "string_format",
    abort: false,
    ...normalizeParams(params)
  });
}
function _ulid(Class, params) {
  return new Class({
    type: "string",
    format: "ulid",
    check: "string_format",
    abort: false,
    ...normalizeParams(params)
  });
}
function _xid(Class, params) {
  return new Class({
    type: "string",
    format: "xid",
    check: "string_format",
    abort: false,
    ...normalizeParams(params)
  });
}
function _ksuid(Class, params) {
  return new Class({
    type: "string",
    format: "ksuid",
    check: "string_format",
    abort: false,
    ...normalizeParams(params)
  });
}
function _ipv4(Class, params) {
  return new Class({
    type: "string",
    format: "ipv4",
    check: "string_format",
    abort: false,
    ...normalizeParams(params)
  });
}
function _ipv6(Class, params) {
  return new Class({
    type: "string",
    format: "ipv6",
    check: "string_format",
    abort: false,
    ...normalizeParams(params)
  });
}
function _cidrv4(Class, params) {
  return new Class({
    type: "string",
    format: "cidrv4",
    check: "string_format",
    abort: false,
    ...normalizeParams(params)
  });
}
function _cidrv6(Class, params) {
  return new Class({
    type: "string",
    format: "cidrv6",
    check: "string_format",
    abort: false,
    ...normalizeParams(params)
  });
}
function _base64(Class, params) {
  return new Class({
    type: "string",
    format: "base64",
    check: "string_format",
    abort: false,
    ...normalizeParams(params)
  });
}
function _base64url(Class, params) {
  return new Class({
    type: "string",
    format: "base64url",
    check: "string_format",
    abort: false,
    ...normalizeParams(params)
  });
}
function _e164(Class, params) {
  return new Class({
    type: "string",
    format: "e164",
    check: "string_format",
    abort: false,
    ...normalizeParams(params)
  });
}
function _jwt(Class, params) {
  return new Class({
    type: "string",
    format: "jwt",
    check: "string_format",
    abort: false,
    ...normalizeParams(params)
  });
}
function _isoDateTime(Class, params) {
  return new Class({
    type: "string",
    format: "datetime",
    check: "string_format",
    offset: false,
    local: false,
    precision: null,
    ...normalizeParams(params)
  });
}
function _isoDate(Class, params) {
  return new Class({
    type: "string",
    format: "date",
    check: "string_format",
    ...normalizeParams(params)
  });
}
function _isoTime(Class, params) {
  return new Class({
    type: "string",
    format: "time",
    check: "string_format",
    precision: null,
    ...normalizeParams(params)
  });
}
function _isoDuration(Class, params) {
  return new Class({
    type: "string",
    format: "duration",
    check: "string_format",
    ...normalizeParams(params)
  });
}
function _number(Class, params) {
  return new Class({
    type: "number",
    checks: [],
    ...normalizeParams(params)
  });
}
function _int(Class, params) {
  return new Class({
    type: "number",
    check: "number_format",
    abort: false,
    format: "safeint",
    ...normalizeParams(params)
  });
}
function _boolean(Class, params) {
  return new Class({
    type: "boolean",
    ...normalizeParams(params)
  });
}
function _unknown(Class) {
  return new Class({
    type: "unknown"
  });
}
function _never(Class, params) {
  return new Class({
    type: "never",
    ...normalizeParams(params)
  });
}
function _lt(value, params) {
  return new $ZodCheckLessThan({
    check: "less_than",
    ...normalizeParams(params),
    value,
    inclusive: false
  });
}
function _lte(value, params) {
  return new $ZodCheckLessThan({
    check: "less_than",
    ...normalizeParams(params),
    value,
    inclusive: true
  });
}
function _gt(value, params) {
  return new $ZodCheckGreaterThan({
    check: "greater_than",
    ...normalizeParams(params),
    value,
    inclusive: false
  });
}
function _gte(value, params) {
  return new $ZodCheckGreaterThan({
    check: "greater_than",
    ...normalizeParams(params),
    value,
    inclusive: true
  });
}
function _multipleOf(value, params) {
  return new $ZodCheckMultipleOf({
    check: "multiple_of",
    ...normalizeParams(params),
    value
  });
}
function _maxLength(maximum, params) {
  const ch = new $ZodCheckMaxLength({
    check: "max_length",
    ...normalizeParams(params),
    maximum
  });
  return ch;
}
function _minLength(minimum, params) {
  return new $ZodCheckMinLength({
    check: "min_length",
    ...normalizeParams(params),
    minimum
  });
}
function _length(length, params) {
  return new $ZodCheckLengthEquals({
    check: "length_equals",
    ...normalizeParams(params),
    length
  });
}
function _regex(pattern, params) {
  return new $ZodCheckRegex({
    check: "string_format",
    format: "regex",
    ...normalizeParams(params),
    pattern
  });
}
function _lowercase(params) {
  return new $ZodCheckLowerCase({
    check: "string_format",
    format: "lowercase",
    ...normalizeParams(params)
  });
}
function _uppercase(params) {
  return new $ZodCheckUpperCase({
    check: "string_format",
    format: "uppercase",
    ...normalizeParams(params)
  });
}
function _includes(includes, params) {
  return new $ZodCheckIncludes({
    check: "string_format",
    format: "includes",
    ...normalizeParams(params),
    includes
  });
}
function _startsWith(prefix, params) {
  return new $ZodCheckStartsWith({
    check: "string_format",
    format: "starts_with",
    ...normalizeParams(params),
    prefix
  });
}
function _endsWith(suffix, params) {
  return new $ZodCheckEndsWith({
    check: "string_format",
    format: "ends_with",
    ...normalizeParams(params),
    suffix
  });
}
function _overwrite(tx) {
  return new $ZodCheckOverwrite({
    check: "overwrite",
    tx
  });
}
function _normalize(form) {
  return _overwrite((input) => input.normalize(form));
}
function _trim() {
  return _overwrite((input) => input.trim());
}
function _toLowerCase() {
  return _overwrite((input) => input.toLowerCase());
}
function _toUpperCase() {
  return _overwrite((input) => input.toUpperCase());
}
function _slugify() {
  return _overwrite((input) => slugify(input));
}
function _array(Class, element, params) {
  return new Class({
    type: "array",
    element,
    ...normalizeParams(params)
  });
}
function _refine(Class, fn, _params) {
  const schema = new Class({
    type: "custom",
    check: "custom",
    fn,
    ...normalizeParams(_params)
  });
  return schema;
}
function _superRefine(fn) {
  const ch = _check((payload) => {
    payload.addIssue = (issue2) => {
      if (typeof issue2 === "string") {
        payload.issues.push(issue(issue2, payload.value, ch._zod.def));
      } else {
        const _issue = issue2;
        if (_issue.fatal)
          _issue.continue = false;
        _issue.code ?? (_issue.code = "custom");
        _issue.input ?? (_issue.input = payload.value);
        _issue.inst ?? (_issue.inst = ch);
        _issue.continue ?? (_issue.continue = !ch._zod.def.abort);
        payload.issues.push(issue(_issue));
      }
    };
    return fn(payload.value, payload);
  });
  return ch;
}
function _check(fn, params) {
  const ch = new $ZodCheck({
    check: "custom",
    ...normalizeParams(params)
  });
  ch._zod.check = fn;
  return ch;
}
// node_modules/zod/v4/core/to-json-schema.js
function initializeContext(params) {
  let target = params?.target ?? "draft-2020-12";
  if (target === "draft-4")
    target = "draft-04";
  if (target === "draft-7")
    target = "draft-07";
  return {
    processors: params.processors ?? {},
    metadataRegistry: params?.metadata ?? globalRegistry,
    target,
    unrepresentable: params?.unrepresentable ?? "throw",
    override: params?.override ?? (() => {}),
    io: params?.io ?? "output",
    counter: 0,
    seen: new Map,
    cycles: params?.cycles ?? "ref",
    reused: params?.reused ?? "inline",
    external: params?.external ?? undefined
  };
}
function process2(schema, ctx, _params = { path: [], schemaPath: [] }) {
  var _a;
  const def = schema._zod.def;
  const seen = ctx.seen.get(schema);
  if (seen) {
    seen.count++;
    const isCycle = _params.schemaPath.includes(schema);
    if (isCycle) {
      seen.cycle = _params.path;
    }
    return seen.schema;
  }
  const result = { schema: {}, count: 1, cycle: undefined, path: _params.path };
  ctx.seen.set(schema, result);
  const overrideSchema = schema._zod.toJSONSchema?.();
  if (overrideSchema) {
    result.schema = overrideSchema;
  } else {
    const params = {
      ..._params,
      schemaPath: [..._params.schemaPath, schema],
      path: _params.path
    };
    if (schema._zod.processJSONSchema) {
      schema._zod.processJSONSchema(ctx, result.schema, params);
    } else {
      const _json = result.schema;
      const processor = ctx.processors[def.type];
      if (!processor) {
        throw new Error(`[toJSONSchema]: Non-representable type encountered: ${def.type}`);
      }
      processor(schema, ctx, _json, params);
    }
    const parent = schema._zod.parent;
    if (parent) {
      if (!result.ref)
        result.ref = parent;
      process2(parent, ctx, params);
      ctx.seen.get(parent).isParent = true;
    }
  }
  const meta = ctx.metadataRegistry.get(schema);
  if (meta)
    Object.assign(result.schema, meta);
  if (ctx.io === "input" && isTransforming(schema)) {
    delete result.schema.examples;
    delete result.schema.default;
  }
  if (ctx.io === "input" && result.schema._prefault)
    (_a = result.schema).default ?? (_a.default = result.schema._prefault);
  delete result.schema._prefault;
  const _result = ctx.seen.get(schema);
  return _result.schema;
}
function extractDefs(ctx, schema) {
  const root = ctx.seen.get(schema);
  if (!root)
    throw new Error("Unprocessed schema. This is a bug in Zod.");
  const idToSchema = new Map;
  for (const entry of ctx.seen.entries()) {
    const id = ctx.metadataRegistry.get(entry[0])?.id;
    if (id) {
      const existing = idToSchema.get(id);
      if (existing && existing !== entry[0]) {
        throw new Error(`Duplicate schema id "${id}" detected during JSON Schema conversion. Two different schemas cannot share the same id when converted together.`);
      }
      idToSchema.set(id, entry[0]);
    }
  }
  const makeURI = (entry) => {
    const defsSegment = ctx.target === "draft-2020-12" ? "$defs" : "definitions";
    if (ctx.external) {
      const externalId = ctx.external.registry.get(entry[0])?.id;
      const uriGenerator = ctx.external.uri ?? ((id) => id);
      if (externalId) {
        return { ref: uriGenerator(externalId) };
      }
      const id = entry[1].defId ?? entry[1].schema.id ?? `schema${ctx.counter++}`;
      entry[1].defId = id;
      return { defId: id, ref: `${uriGenerator("__shared")}#/${defsSegment}/${id}` };
    }
    if (entry[1] === root) {
      return { ref: "#" };
    }
    const uriPrefix = `#`;
    const defUriPrefix = `${uriPrefix}/${defsSegment}/`;
    const defId = entry[1].schema.id ?? `__schema${ctx.counter++}`;
    return { defId, ref: defUriPrefix + defId };
  };
  const extractToDef = (entry) => {
    if (entry[1].schema.$ref) {
      return;
    }
    const seen = entry[1];
    const { ref, defId } = makeURI(entry);
    seen.def = { ...seen.schema };
    if (defId)
      seen.defId = defId;
    const schema = seen.schema;
    for (const key in schema) {
      delete schema[key];
    }
    schema.$ref = ref;
  };
  if (ctx.cycles === "throw") {
    for (const entry of ctx.seen.entries()) {
      const seen = entry[1];
      if (seen.cycle) {
        throw new Error("Cycle detected: " + `#/${seen.cycle?.join("/")}/<root>` + '\n\nSet the `cycles` parameter to `"ref"` to resolve cyclical schemas with defs.');
      }
    }
  }
  for (const entry of ctx.seen.entries()) {
    const seen = entry[1];
    if (schema === entry[0]) {
      extractToDef(entry);
      continue;
    }
    if (ctx.external) {
      const ext = ctx.external.registry.get(entry[0])?.id;
      if (schema !== entry[0] && ext) {
        extractToDef(entry);
        continue;
      }
    }
    const id = ctx.metadataRegistry.get(entry[0])?.id;
    if (id) {
      extractToDef(entry);
      continue;
    }
    if (seen.cycle) {
      extractToDef(entry);
      continue;
    }
    if (seen.count > 1) {
      if (ctx.reused === "ref") {
        extractToDef(entry);
        continue;
      }
    }
  }
}
function finalize(ctx, schema) {
  const root = ctx.seen.get(schema);
  if (!root)
    throw new Error("Unprocessed schema. This is a bug in Zod.");
  const flattenRef = (zodSchema) => {
    const seen = ctx.seen.get(zodSchema);
    if (seen.ref === null)
      return;
    const schema = seen.def ?? seen.schema;
    const _cached = { ...schema };
    const ref = seen.ref;
    seen.ref = null;
    if (ref) {
      flattenRef(ref);
      const refSeen = ctx.seen.get(ref);
      const refSchema = refSeen.schema;
      if (refSchema.$ref && (ctx.target === "draft-07" || ctx.target === "draft-04" || ctx.target === "openapi-3.0")) {
        schema.allOf = schema.allOf ?? [];
        schema.allOf.push(refSchema);
      } else {
        Object.assign(schema, refSchema);
      }
      Object.assign(schema, _cached);
      const isParentRef = zodSchema._zod.parent === ref;
      if (isParentRef) {
        for (const key in schema) {
          if (key === "$ref" || key === "allOf")
            continue;
          if (!(key in _cached)) {
            delete schema[key];
          }
        }
      }
      if (refSchema.$ref && refSeen.def) {
        for (const key in schema) {
          if (key === "$ref" || key === "allOf")
            continue;
          if (key in refSeen.def && JSON.stringify(schema[key]) === JSON.stringify(refSeen.def[key])) {
            delete schema[key];
          }
        }
      }
    }
    const parent = zodSchema._zod.parent;
    if (parent && parent !== ref) {
      flattenRef(parent);
      const parentSeen = ctx.seen.get(parent);
      if (parentSeen?.schema.$ref) {
        schema.$ref = parentSeen.schema.$ref;
        if (parentSeen.def) {
          for (const key in schema) {
            if (key === "$ref" || key === "allOf")
              continue;
            if (key in parentSeen.def && JSON.stringify(schema[key]) === JSON.stringify(parentSeen.def[key])) {
              delete schema[key];
            }
          }
        }
      }
    }
    ctx.override({
      zodSchema,
      jsonSchema: schema,
      path: seen.path ?? []
    });
  };
  for (const entry of [...ctx.seen.entries()].reverse()) {
    flattenRef(entry[0]);
  }
  const result = {};
  if (ctx.target === "draft-2020-12") {
    result.$schema = "https://json-schema.org/draft/2020-12/schema";
  } else if (ctx.target === "draft-07") {
    result.$schema = "http://json-schema.org/draft-07/schema#";
  } else if (ctx.target === "draft-04") {
    result.$schema = "http://json-schema.org/draft-04/schema#";
  } else if (ctx.target === "openapi-3.0") {}
  if (ctx.external?.uri) {
    const id = ctx.external.registry.get(schema)?.id;
    if (!id)
      throw new Error("Schema is missing an `id` property");
    result.$id = ctx.external.uri(id);
  }
  Object.assign(result, root.def ?? root.schema);
  const defs = ctx.external?.defs ?? {};
  for (const entry of ctx.seen.entries()) {
    const seen = entry[1];
    if (seen.def && seen.defId) {
      defs[seen.defId] = seen.def;
    }
  }
  if (ctx.external) {} else {
    if (Object.keys(defs).length > 0) {
      if (ctx.target === "draft-2020-12") {
        result.$defs = defs;
      } else {
        result.definitions = defs;
      }
    }
  }
  try {
    const finalized = JSON.parse(JSON.stringify(result));
    Object.defineProperty(finalized, "~standard", {
      value: {
        ...schema["~standard"],
        jsonSchema: {
          input: createStandardJSONSchemaMethod(schema, "input", ctx.processors),
          output: createStandardJSONSchemaMethod(schema, "output", ctx.processors)
        }
      },
      enumerable: false,
      writable: false
    });
    return finalized;
  } catch (_err) {
    throw new Error("Error converting schema to JSON.");
  }
}
function isTransforming(_schema, _ctx) {
  const ctx = _ctx ?? { seen: new Set };
  if (ctx.seen.has(_schema))
    return false;
  ctx.seen.add(_schema);
  const def = _schema._zod.def;
  if (def.type === "transform")
    return true;
  if (def.type === "array")
    return isTransforming(def.element, ctx);
  if (def.type === "set")
    return isTransforming(def.valueType, ctx);
  if (def.type === "lazy")
    return isTransforming(def.getter(), ctx);
  if (def.type === "promise" || def.type === "optional" || def.type === "nonoptional" || def.type === "nullable" || def.type === "readonly" || def.type === "default" || def.type === "prefault") {
    return isTransforming(def.innerType, ctx);
  }
  if (def.type === "intersection") {
    return isTransforming(def.left, ctx) || isTransforming(def.right, ctx);
  }
  if (def.type === "record" || def.type === "map") {
    return isTransforming(def.keyType, ctx) || isTransforming(def.valueType, ctx);
  }
  if (def.type === "pipe") {
    return isTransforming(def.in, ctx) || isTransforming(def.out, ctx);
  }
  if (def.type === "object") {
    for (const key in def.shape) {
      if (isTransforming(def.shape[key], ctx))
        return true;
    }
    return false;
  }
  if (def.type === "union") {
    for (const option of def.options) {
      if (isTransforming(option, ctx))
        return true;
    }
    return false;
  }
  if (def.type === "tuple") {
    for (const item of def.items) {
      if (isTransforming(item, ctx))
        return true;
    }
    if (def.rest && isTransforming(def.rest, ctx))
      return true;
    return false;
  }
  return false;
}
var createToJSONSchemaMethod = (schema, processors = {}) => (params) => {
  const ctx = initializeContext({ ...params, processors });
  process2(schema, ctx);
  extractDefs(ctx, schema);
  return finalize(ctx, schema);
};
var createStandardJSONSchemaMethod = (schema, io, processors = {}) => (params) => {
  const { libraryOptions, target } = params ?? {};
  const ctx = initializeContext({ ...libraryOptions ?? {}, target, io, processors });
  process2(schema, ctx);
  extractDefs(ctx, schema);
  return finalize(ctx, schema);
};
// node_modules/zod/v4/core/json-schema-processors.js
var formatMap = {
  guid: "uuid",
  url: "uri",
  datetime: "date-time",
  json_string: "json-string",
  regex: ""
};
var stringProcessor = (schema, ctx, _json, _params) => {
  const json = _json;
  json.type = "string";
  const { minimum, maximum, format, patterns, contentEncoding } = schema._zod.bag;
  if (typeof minimum === "number")
    json.minLength = minimum;
  if (typeof maximum === "number")
    json.maxLength = maximum;
  if (format) {
    json.format = formatMap[format] ?? format;
    if (json.format === "")
      delete json.format;
    if (format === "time") {
      delete json.format;
    }
  }
  if (contentEncoding)
    json.contentEncoding = contentEncoding;
  if (patterns && patterns.size > 0) {
    const regexes = [...patterns];
    if (regexes.length === 1)
      json.pattern = regexes[0].source;
    else if (regexes.length > 1) {
      json.allOf = [
        ...regexes.map((regex) => ({
          ...ctx.target === "draft-07" || ctx.target === "draft-04" || ctx.target === "openapi-3.0" ? { type: "string" } : {},
          pattern: regex.source
        }))
      ];
    }
  }
};
var numberProcessor = (schema, ctx, _json, _params) => {
  const json = _json;
  const { minimum, maximum, format, multipleOf, exclusiveMaximum, exclusiveMinimum } = schema._zod.bag;
  if (typeof format === "string" && format.includes("int"))
    json.type = "integer";
  else
    json.type = "number";
  if (typeof exclusiveMinimum === "number") {
    if (ctx.target === "draft-04" || ctx.target === "openapi-3.0") {
      json.minimum = exclusiveMinimum;
      json.exclusiveMinimum = true;
    } else {
      json.exclusiveMinimum = exclusiveMinimum;
    }
  }
  if (typeof minimum === "number") {
    json.minimum = minimum;
    if (typeof exclusiveMinimum === "number" && ctx.target !== "draft-04") {
      if (exclusiveMinimum >= minimum)
        delete json.minimum;
      else
        delete json.exclusiveMinimum;
    }
  }
  if (typeof exclusiveMaximum === "number") {
    if (ctx.target === "draft-04" || ctx.target === "openapi-3.0") {
      json.maximum = exclusiveMaximum;
      json.exclusiveMaximum = true;
    } else {
      json.exclusiveMaximum = exclusiveMaximum;
    }
  }
  if (typeof maximum === "number") {
    json.maximum = maximum;
    if (typeof exclusiveMaximum === "number" && ctx.target !== "draft-04") {
      if (exclusiveMaximum <= maximum)
        delete json.maximum;
      else
        delete json.exclusiveMaximum;
    }
  }
  if (typeof multipleOf === "number")
    json.multipleOf = multipleOf;
};
var booleanProcessor = (_schema, _ctx, json, _params) => {
  json.type = "boolean";
};
var neverProcessor = (_schema, _ctx, json, _params) => {
  json.not = {};
};
var unknownProcessor = (_schema, _ctx, _json, _params) => {};
var enumProcessor = (schema, _ctx, json, _params) => {
  const def = schema._zod.def;
  const values = getEnumValues(def.entries);
  if (values.every((v) => typeof v === "number"))
    json.type = "number";
  if (values.every((v) => typeof v === "string"))
    json.type = "string";
  json.enum = values;
};
var literalProcessor = (schema, ctx, json, _params) => {
  const def = schema._zod.def;
  const vals = [];
  for (const val of def.values) {
    if (val === undefined) {
      if (ctx.unrepresentable === "throw") {
        throw new Error("Literal `undefined` cannot be represented in JSON Schema");
      }
    } else if (typeof val === "bigint") {
      if (ctx.unrepresentable === "throw") {
        throw new Error("BigInt literals cannot be represented in JSON Schema");
      } else {
        vals.push(Number(val));
      }
    } else {
      vals.push(val);
    }
  }
  if (vals.length === 0) {} else if (vals.length === 1) {
    const val = vals[0];
    json.type = val === null ? "null" : typeof val;
    if (ctx.target === "draft-04" || ctx.target === "openapi-3.0") {
      json.enum = [val];
    } else {
      json.const = val;
    }
  } else {
    if (vals.every((v) => typeof v === "number"))
      json.type = "number";
    if (vals.every((v) => typeof v === "string"))
      json.type = "string";
    if (vals.every((v) => typeof v === "boolean"))
      json.type = "boolean";
    if (vals.every((v) => v === null))
      json.type = "null";
    json.enum = vals;
  }
};
var customProcessor = (_schema, ctx, _json, _params) => {
  if (ctx.unrepresentable === "throw") {
    throw new Error("Custom types cannot be represented in JSON Schema");
  }
};
var transformProcessor = (_schema, ctx, _json, _params) => {
  if (ctx.unrepresentable === "throw") {
    throw new Error("Transforms cannot be represented in JSON Schema");
  }
};
var arrayProcessor = (schema, ctx, _json, params) => {
  const json = _json;
  const def = schema._zod.def;
  const { minimum, maximum } = schema._zod.bag;
  if (typeof minimum === "number")
    json.minItems = minimum;
  if (typeof maximum === "number")
    json.maxItems = maximum;
  json.type = "array";
  json.items = process2(def.element, ctx, { ...params, path: [...params.path, "items"] });
};
var objectProcessor = (schema, ctx, _json, params) => {
  const json = _json;
  const def = schema._zod.def;
  json.type = "object";
  json.properties = {};
  const shape = def.shape;
  for (const key in shape) {
    json.properties[key] = process2(shape[key], ctx, {
      ...params,
      path: [...params.path, "properties", key]
    });
  }
  const allKeys = new Set(Object.keys(shape));
  const requiredKeys = new Set([...allKeys].filter((key) => {
    const v = def.shape[key]._zod;
    if (ctx.io === "input") {
      return v.optin === undefined;
    } else {
      return v.optout === undefined;
    }
  }));
  if (requiredKeys.size > 0) {
    json.required = Array.from(requiredKeys);
  }
  if (def.catchall?._zod.def.type === "never") {
    json.additionalProperties = false;
  } else if (!def.catchall) {
    if (ctx.io === "output")
      json.additionalProperties = false;
  } else if (def.catchall) {
    json.additionalProperties = process2(def.catchall, ctx, {
      ...params,
      path: [...params.path, "additionalProperties"]
    });
  }
};
var unionProcessor = (schema, ctx, json, params) => {
  const def = schema._zod.def;
  const isExclusive = def.inclusive === false;
  const options = def.options.map((x, i) => process2(x, ctx, {
    ...params,
    path: [...params.path, isExclusive ? "oneOf" : "anyOf", i]
  }));
  if (isExclusive) {
    json.oneOf = options;
  } else {
    json.anyOf = options;
  }
};
var intersectionProcessor = (schema, ctx, json, params) => {
  const def = schema._zod.def;
  const a = process2(def.left, ctx, {
    ...params,
    path: [...params.path, "allOf", 0]
  });
  const b = process2(def.right, ctx, {
    ...params,
    path: [...params.path, "allOf", 1]
  });
  const isSimpleIntersection = (val) => ("allOf" in val) && Object.keys(val).length === 1;
  const allOf = [
    ...isSimpleIntersection(a) ? a.allOf : [a],
    ...isSimpleIntersection(b) ? b.allOf : [b]
  ];
  json.allOf = allOf;
};
var recordProcessor = (schema, ctx, _json, params) => {
  const json = _json;
  const def = schema._zod.def;
  json.type = "object";
  const keyType = def.keyType;
  const keyBag = keyType._zod.bag;
  const patterns = keyBag?.patterns;
  if (def.mode === "loose" && patterns && patterns.size > 0) {
    const valueSchema = process2(def.valueType, ctx, {
      ...params,
      path: [...params.path, "patternProperties", "*"]
    });
    json.patternProperties = {};
    for (const pattern of patterns) {
      json.patternProperties[pattern.source] = valueSchema;
    }
  } else {
    if (ctx.target === "draft-07" || ctx.target === "draft-2020-12") {
      json.propertyNames = process2(def.keyType, ctx, {
        ...params,
        path: [...params.path, "propertyNames"]
      });
    }
    json.additionalProperties = process2(def.valueType, ctx, {
      ...params,
      path: [...params.path, "additionalProperties"]
    });
  }
  const keyValues = keyType._zod.values;
  if (keyValues) {
    const validKeyValues = [...keyValues].filter((v) => typeof v === "string" || typeof v === "number");
    if (validKeyValues.length > 0) {
      json.required = validKeyValues;
    }
  }
};
var nullableProcessor = (schema, ctx, json, params) => {
  const def = schema._zod.def;
  const inner = process2(def.innerType, ctx, params);
  const seen = ctx.seen.get(schema);
  if (ctx.target === "openapi-3.0") {
    seen.ref = def.innerType;
    json.nullable = true;
  } else {
    json.anyOf = [inner, { type: "null" }];
  }
};
var nonoptionalProcessor = (schema, ctx, _json, params) => {
  const def = schema._zod.def;
  process2(def.innerType, ctx, params);
  const seen = ctx.seen.get(schema);
  seen.ref = def.innerType;
};
var defaultProcessor = (schema, ctx, json, params) => {
  const def = schema._zod.def;
  process2(def.innerType, ctx, params);
  const seen = ctx.seen.get(schema);
  seen.ref = def.innerType;
  json.default = JSON.parse(JSON.stringify(def.defaultValue));
};
var prefaultProcessor = (schema, ctx, json, params) => {
  const def = schema._zod.def;
  process2(def.innerType, ctx, params);
  const seen = ctx.seen.get(schema);
  seen.ref = def.innerType;
  if (ctx.io === "input")
    json._prefault = JSON.parse(JSON.stringify(def.defaultValue));
};
var catchProcessor = (schema, ctx, json, params) => {
  const def = schema._zod.def;
  process2(def.innerType, ctx, params);
  const seen = ctx.seen.get(schema);
  seen.ref = def.innerType;
  let catchValue;
  try {
    catchValue = def.catchValue(undefined);
  } catch {
    throw new Error("Dynamic catch values are not supported in JSON Schema");
  }
  json.default = catchValue;
};
var pipeProcessor = (schema, ctx, _json, params) => {
  const def = schema._zod.def;
  const innerType = ctx.io === "input" ? def.in._zod.def.type === "transform" ? def.out : def.in : def.out;
  process2(innerType, ctx, params);
  const seen = ctx.seen.get(schema);
  seen.ref = innerType;
};
var readonlyProcessor = (schema, ctx, json, params) => {
  const def = schema._zod.def;
  process2(def.innerType, ctx, params);
  const seen = ctx.seen.get(schema);
  seen.ref = def.innerType;
  json.readOnly = true;
};
var optionalProcessor = (schema, ctx, _json, params) => {
  const def = schema._zod.def;
  process2(def.innerType, ctx, params);
  const seen = ctx.seen.get(schema);
  seen.ref = def.innerType;
};
// node_modules/zod/v4/classic/iso.js
var ZodISODateTime = /* @__PURE__ */ $constructor("ZodISODateTime", (inst, def) => {
  $ZodISODateTime.init(inst, def);
  ZodStringFormat.init(inst, def);
});
function datetime2(params) {
  return _isoDateTime(ZodISODateTime, params);
}
var ZodISODate = /* @__PURE__ */ $constructor("ZodISODate", (inst, def) => {
  $ZodISODate.init(inst, def);
  ZodStringFormat.init(inst, def);
});
function date2(params) {
  return _isoDate(ZodISODate, params);
}
var ZodISOTime = /* @__PURE__ */ $constructor("ZodISOTime", (inst, def) => {
  $ZodISOTime.init(inst, def);
  ZodStringFormat.init(inst, def);
});
function time2(params) {
  return _isoTime(ZodISOTime, params);
}
var ZodISODuration = /* @__PURE__ */ $constructor("ZodISODuration", (inst, def) => {
  $ZodISODuration.init(inst, def);
  ZodStringFormat.init(inst, def);
});
function duration2(params) {
  return _isoDuration(ZodISODuration, params);
}

// node_modules/zod/v4/classic/errors.js
var initializer2 = (inst, issues) => {
  $ZodError.init(inst, issues);
  inst.name = "ZodError";
  Object.defineProperties(inst, {
    format: {
      value: (mapper) => formatError(inst, mapper)
    },
    flatten: {
      value: (mapper) => flattenError(inst, mapper)
    },
    addIssue: {
      value: (issue) => {
        inst.issues.push(issue);
        inst.message = JSON.stringify(inst.issues, jsonStringifyReplacer, 2);
      }
    },
    addIssues: {
      value: (issues) => {
        inst.issues.push(...issues);
        inst.message = JSON.stringify(inst.issues, jsonStringifyReplacer, 2);
      }
    },
    isEmpty: {
      get() {
        return inst.issues.length === 0;
      }
    }
  });
};
var ZodError = $constructor("ZodError", initializer2);
var ZodRealError = $constructor("ZodError", initializer2, {
  Parent: Error
});

// node_modules/zod/v4/classic/parse.js
var parse3 = /* @__PURE__ */ _parse(ZodRealError);
var parseAsync2 = /* @__PURE__ */ _parseAsync(ZodRealError);
var safeParse2 = /* @__PURE__ */ _safeParse(ZodRealError);
var safeParseAsync2 = /* @__PURE__ */ _safeParseAsync(ZodRealError);
var encode = /* @__PURE__ */ _encode(ZodRealError);
var decode = /* @__PURE__ */ _decode(ZodRealError);
var encodeAsync = /* @__PURE__ */ _encodeAsync(ZodRealError);
var decodeAsync = /* @__PURE__ */ _decodeAsync(ZodRealError);
var safeEncode = /* @__PURE__ */ _safeEncode(ZodRealError);
var safeDecode = /* @__PURE__ */ _safeDecode(ZodRealError);
var safeEncodeAsync = /* @__PURE__ */ _safeEncodeAsync(ZodRealError);
var safeDecodeAsync = /* @__PURE__ */ _safeDecodeAsync(ZodRealError);

// node_modules/zod/v4/classic/schemas.js
var ZodType = /* @__PURE__ */ $constructor("ZodType", (inst, def) => {
  $ZodType.init(inst, def);
  Object.assign(inst["~standard"], {
    jsonSchema: {
      input: createStandardJSONSchemaMethod(inst, "input"),
      output: createStandardJSONSchemaMethod(inst, "output")
    }
  });
  inst.toJSONSchema = createToJSONSchemaMethod(inst, {});
  inst.def = def;
  inst.type = def.type;
  Object.defineProperty(inst, "_def", { value: def });
  inst.check = (...checks) => {
    return inst.clone(mergeDefs(def, {
      checks: [
        ...def.checks ?? [],
        ...checks.map((ch) => typeof ch === "function" ? { _zod: { check: ch, def: { check: "custom" }, onattach: [] } } : ch)
      ]
    }), {
      parent: true
    });
  };
  inst.with = inst.check;
  inst.clone = (def, params) => clone(inst, def, params);
  inst.brand = () => inst;
  inst.register = (reg, meta) => {
    reg.add(inst, meta);
    return inst;
  };
  inst.parse = (data, params) => parse3(inst, data, params, { callee: inst.parse });
  inst.safeParse = (data, params) => safeParse2(inst, data, params);
  inst.parseAsync = async (data, params) => parseAsync2(inst, data, params, { callee: inst.parseAsync });
  inst.safeParseAsync = async (data, params) => safeParseAsync2(inst, data, params);
  inst.spa = inst.safeParseAsync;
  inst.encode = (data, params) => encode(inst, data, params);
  inst.decode = (data, params) => decode(inst, data, params);
  inst.encodeAsync = async (data, params) => encodeAsync(inst, data, params);
  inst.decodeAsync = async (data, params) => decodeAsync(inst, data, params);
  inst.safeEncode = (data, params) => safeEncode(inst, data, params);
  inst.safeDecode = (data, params) => safeDecode(inst, data, params);
  inst.safeEncodeAsync = async (data, params) => safeEncodeAsync(inst, data, params);
  inst.safeDecodeAsync = async (data, params) => safeDecodeAsync(inst, data, params);
  inst.refine = (check, params) => inst.check(refine(check, params));
  inst.superRefine = (refinement) => inst.check(superRefine(refinement));
  inst.overwrite = (fn) => inst.check(_overwrite(fn));
  inst.optional = () => optional(inst);
  inst.exactOptional = () => exactOptional(inst);
  inst.nullable = () => nullable(inst);
  inst.nullish = () => optional(nullable(inst));
  inst.nonoptional = (params) => nonoptional(inst, params);
  inst.array = () => array(inst);
  inst.or = (arg) => union([inst, arg]);
  inst.and = (arg) => intersection(inst, arg);
  inst.transform = (tx) => pipe(inst, transform(tx));
  inst.default = (def) => _default(inst, def);
  inst.prefault = (def) => prefault(inst, def);
  inst.catch = (params) => _catch(inst, params);
  inst.pipe = (target) => pipe(inst, target);
  inst.readonly = () => readonly(inst);
  inst.describe = (description) => {
    const cl = inst.clone();
    globalRegistry.add(cl, { description });
    return cl;
  };
  Object.defineProperty(inst, "description", {
    get() {
      return globalRegistry.get(inst)?.description;
    },
    configurable: true
  });
  inst.meta = (...args) => {
    if (args.length === 0) {
      return globalRegistry.get(inst);
    }
    const cl = inst.clone();
    globalRegistry.add(cl, args[0]);
    return cl;
  };
  inst.isOptional = () => inst.safeParse(undefined).success;
  inst.isNullable = () => inst.safeParse(null).success;
  inst.apply = (fn) => fn(inst);
  return inst;
});
var _ZodString = /* @__PURE__ */ $constructor("_ZodString", (inst, def) => {
  $ZodString.init(inst, def);
  ZodType.init(inst, def);
  inst._zod.processJSONSchema = (ctx, json, params) => stringProcessor(inst, ctx, json, params);
  const bag = inst._zod.bag;
  inst.format = bag.format ?? null;
  inst.minLength = bag.minimum ?? null;
  inst.maxLength = bag.maximum ?? null;
  inst.regex = (...args) => inst.check(_regex(...args));
  inst.includes = (...args) => inst.check(_includes(...args));
  inst.startsWith = (...args) => inst.check(_startsWith(...args));
  inst.endsWith = (...args) => inst.check(_endsWith(...args));
  inst.min = (...args) => inst.check(_minLength(...args));
  inst.max = (...args) => inst.check(_maxLength(...args));
  inst.length = (...args) => inst.check(_length(...args));
  inst.nonempty = (...args) => inst.check(_minLength(1, ...args));
  inst.lowercase = (params) => inst.check(_lowercase(params));
  inst.uppercase = (params) => inst.check(_uppercase(params));
  inst.trim = () => inst.check(_trim());
  inst.normalize = (...args) => inst.check(_normalize(...args));
  inst.toLowerCase = () => inst.check(_toLowerCase());
  inst.toUpperCase = () => inst.check(_toUpperCase());
  inst.slugify = () => inst.check(_slugify());
});
var ZodString = /* @__PURE__ */ $constructor("ZodString", (inst, def) => {
  $ZodString.init(inst, def);
  _ZodString.init(inst, def);
  inst.email = (params) => inst.check(_email(ZodEmail, params));
  inst.url = (params) => inst.check(_url(ZodURL, params));
  inst.jwt = (params) => inst.check(_jwt(ZodJWT, params));
  inst.emoji = (params) => inst.check(_emoji2(ZodEmoji, params));
  inst.guid = (params) => inst.check(_guid(ZodGUID, params));
  inst.uuid = (params) => inst.check(_uuid(ZodUUID, params));
  inst.uuidv4 = (params) => inst.check(_uuidv4(ZodUUID, params));
  inst.uuidv6 = (params) => inst.check(_uuidv6(ZodUUID, params));
  inst.uuidv7 = (params) => inst.check(_uuidv7(ZodUUID, params));
  inst.nanoid = (params) => inst.check(_nanoid(ZodNanoID, params));
  inst.guid = (params) => inst.check(_guid(ZodGUID, params));
  inst.cuid = (params) => inst.check(_cuid(ZodCUID, params));
  inst.cuid2 = (params) => inst.check(_cuid2(ZodCUID2, params));
  inst.ulid = (params) => inst.check(_ulid(ZodULID, params));
  inst.base64 = (params) => inst.check(_base64(ZodBase64, params));
  inst.base64url = (params) => inst.check(_base64url(ZodBase64URL, params));
  inst.xid = (params) => inst.check(_xid(ZodXID, params));
  inst.ksuid = (params) => inst.check(_ksuid(ZodKSUID, params));
  inst.ipv4 = (params) => inst.check(_ipv4(ZodIPv4, params));
  inst.ipv6 = (params) => inst.check(_ipv6(ZodIPv6, params));
  inst.cidrv4 = (params) => inst.check(_cidrv4(ZodCIDRv4, params));
  inst.cidrv6 = (params) => inst.check(_cidrv6(ZodCIDRv6, params));
  inst.e164 = (params) => inst.check(_e164(ZodE164, params));
  inst.datetime = (params) => inst.check(datetime2(params));
  inst.date = (params) => inst.check(date2(params));
  inst.time = (params) => inst.check(time2(params));
  inst.duration = (params) => inst.check(duration2(params));
});
function string2(params) {
  return _string(ZodString, params);
}
var ZodStringFormat = /* @__PURE__ */ $constructor("ZodStringFormat", (inst, def) => {
  $ZodStringFormat.init(inst, def);
  _ZodString.init(inst, def);
});
var ZodEmail = /* @__PURE__ */ $constructor("ZodEmail", (inst, def) => {
  $ZodEmail.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodGUID = /* @__PURE__ */ $constructor("ZodGUID", (inst, def) => {
  $ZodGUID.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodUUID = /* @__PURE__ */ $constructor("ZodUUID", (inst, def) => {
  $ZodUUID.init(inst, def);
  ZodStringFormat.init(inst, def);
});
function uuid2(params) {
  return _uuid(ZodUUID, params);
}
var ZodURL = /* @__PURE__ */ $constructor("ZodURL", (inst, def) => {
  $ZodURL.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodEmoji = /* @__PURE__ */ $constructor("ZodEmoji", (inst, def) => {
  $ZodEmoji.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodNanoID = /* @__PURE__ */ $constructor("ZodNanoID", (inst, def) => {
  $ZodNanoID.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodCUID = /* @__PURE__ */ $constructor("ZodCUID", (inst, def) => {
  $ZodCUID.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodCUID2 = /* @__PURE__ */ $constructor("ZodCUID2", (inst, def) => {
  $ZodCUID2.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodULID = /* @__PURE__ */ $constructor("ZodULID", (inst, def) => {
  $ZodULID.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodXID = /* @__PURE__ */ $constructor("ZodXID", (inst, def) => {
  $ZodXID.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodKSUID = /* @__PURE__ */ $constructor("ZodKSUID", (inst, def) => {
  $ZodKSUID.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodIPv4 = /* @__PURE__ */ $constructor("ZodIPv4", (inst, def) => {
  $ZodIPv4.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodIPv6 = /* @__PURE__ */ $constructor("ZodIPv6", (inst, def) => {
  $ZodIPv6.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodCIDRv4 = /* @__PURE__ */ $constructor("ZodCIDRv4", (inst, def) => {
  $ZodCIDRv4.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodCIDRv6 = /* @__PURE__ */ $constructor("ZodCIDRv6", (inst, def) => {
  $ZodCIDRv6.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodBase64 = /* @__PURE__ */ $constructor("ZodBase64", (inst, def) => {
  $ZodBase64.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodBase64URL = /* @__PURE__ */ $constructor("ZodBase64URL", (inst, def) => {
  $ZodBase64URL.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodE164 = /* @__PURE__ */ $constructor("ZodE164", (inst, def) => {
  $ZodE164.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodJWT = /* @__PURE__ */ $constructor("ZodJWT", (inst, def) => {
  $ZodJWT.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodNumber = /* @__PURE__ */ $constructor("ZodNumber", (inst, def) => {
  $ZodNumber.init(inst, def);
  ZodType.init(inst, def);
  inst._zod.processJSONSchema = (ctx, json, params) => numberProcessor(inst, ctx, json, params);
  inst.gt = (value, params) => inst.check(_gt(value, params));
  inst.gte = (value, params) => inst.check(_gte(value, params));
  inst.min = (value, params) => inst.check(_gte(value, params));
  inst.lt = (value, params) => inst.check(_lt(value, params));
  inst.lte = (value, params) => inst.check(_lte(value, params));
  inst.max = (value, params) => inst.check(_lte(value, params));
  inst.int = (params) => inst.check(int(params));
  inst.safe = (params) => inst.check(int(params));
  inst.positive = (params) => inst.check(_gt(0, params));
  inst.nonnegative = (params) => inst.check(_gte(0, params));
  inst.negative = (params) => inst.check(_lt(0, params));
  inst.nonpositive = (params) => inst.check(_lte(0, params));
  inst.multipleOf = (value, params) => inst.check(_multipleOf(value, params));
  inst.step = (value, params) => inst.check(_multipleOf(value, params));
  inst.finite = () => inst;
  const bag = inst._zod.bag;
  inst.minValue = Math.max(bag.minimum ?? Number.NEGATIVE_INFINITY, bag.exclusiveMinimum ?? Number.NEGATIVE_INFINITY) ?? null;
  inst.maxValue = Math.min(bag.maximum ?? Number.POSITIVE_INFINITY, bag.exclusiveMaximum ?? Number.POSITIVE_INFINITY) ?? null;
  inst.isInt = (bag.format ?? "").includes("int") || Number.isSafeInteger(bag.multipleOf ?? 0.5);
  inst.isFinite = true;
  inst.format = bag.format ?? null;
});
function number2(params) {
  return _number(ZodNumber, params);
}
var ZodNumberFormat = /* @__PURE__ */ $constructor("ZodNumberFormat", (inst, def) => {
  $ZodNumberFormat.init(inst, def);
  ZodNumber.init(inst, def);
});
function int(params) {
  return _int(ZodNumberFormat, params);
}
var ZodBoolean = /* @__PURE__ */ $constructor("ZodBoolean", (inst, def) => {
  $ZodBoolean.init(inst, def);
  ZodType.init(inst, def);
  inst._zod.processJSONSchema = (ctx, json, params) => booleanProcessor(inst, ctx, json, params);
});
function boolean2(params) {
  return _boolean(ZodBoolean, params);
}
var ZodUnknown = /* @__PURE__ */ $constructor("ZodUnknown", (inst, def) => {
  $ZodUnknown.init(inst, def);
  ZodType.init(inst, def);
  inst._zod.processJSONSchema = (ctx, json, params) => unknownProcessor(inst, ctx, json, params);
});
function unknown() {
  return _unknown(ZodUnknown);
}
var ZodNever = /* @__PURE__ */ $constructor("ZodNever", (inst, def) => {
  $ZodNever.init(inst, def);
  ZodType.init(inst, def);
  inst._zod.processJSONSchema = (ctx, json, params) => neverProcessor(inst, ctx, json, params);
});
function never(params) {
  return _never(ZodNever, params);
}
var ZodArray = /* @__PURE__ */ $constructor("ZodArray", (inst, def) => {
  $ZodArray.init(inst, def);
  ZodType.init(inst, def);
  inst._zod.processJSONSchema = (ctx, json, params) => arrayProcessor(inst, ctx, json, params);
  inst.element = def.element;
  inst.min = (minLength, params) => inst.check(_minLength(minLength, params));
  inst.nonempty = (params) => inst.check(_minLength(1, params));
  inst.max = (maxLength, params) => inst.check(_maxLength(maxLength, params));
  inst.length = (len, params) => inst.check(_length(len, params));
  inst.unwrap = () => inst.element;
});
function array(element, params) {
  return _array(ZodArray, element, params);
}
var ZodObject = /* @__PURE__ */ $constructor("ZodObject", (inst, def) => {
  $ZodObjectJIT.init(inst, def);
  ZodType.init(inst, def);
  inst._zod.processJSONSchema = (ctx, json, params) => objectProcessor(inst, ctx, json, params);
  defineLazy(inst, "shape", () => {
    return def.shape;
  });
  inst.keyof = () => _enum(Object.keys(inst._zod.def.shape));
  inst.catchall = (catchall) => inst.clone({ ...inst._zod.def, catchall });
  inst.passthrough = () => inst.clone({ ...inst._zod.def, catchall: unknown() });
  inst.loose = () => inst.clone({ ...inst._zod.def, catchall: unknown() });
  inst.strict = () => inst.clone({ ...inst._zod.def, catchall: never() });
  inst.strip = () => inst.clone({ ...inst._zod.def, catchall: undefined });
  inst.extend = (incoming) => {
    return extend(inst, incoming);
  };
  inst.safeExtend = (incoming) => {
    return safeExtend(inst, incoming);
  };
  inst.merge = (other) => merge(inst, other);
  inst.pick = (mask) => pick(inst, mask);
  inst.omit = (mask) => omit(inst, mask);
  inst.partial = (...args) => partial(ZodOptional, inst, args[0]);
  inst.required = (...args) => required(ZodNonOptional, inst, args[0]);
});
function object(shape, params) {
  const def = {
    type: "object",
    shape: shape ?? {},
    ...normalizeParams(params)
  };
  return new ZodObject(def);
}
function strictObject(shape, params) {
  return new ZodObject({
    type: "object",
    shape,
    catchall: never(),
    ...normalizeParams(params)
  });
}
var ZodUnion = /* @__PURE__ */ $constructor("ZodUnion", (inst, def) => {
  $ZodUnion.init(inst, def);
  ZodType.init(inst, def);
  inst._zod.processJSONSchema = (ctx, json, params) => unionProcessor(inst, ctx, json, params);
  inst.options = def.options;
});
function union(options, params) {
  return new ZodUnion({
    type: "union",
    options,
    ...normalizeParams(params)
  });
}
var ZodDiscriminatedUnion = /* @__PURE__ */ $constructor("ZodDiscriminatedUnion", (inst, def) => {
  ZodUnion.init(inst, def);
  $ZodDiscriminatedUnion.init(inst, def);
});
function discriminatedUnion(discriminator, options, params) {
  return new ZodDiscriminatedUnion({
    type: "union",
    options,
    discriminator,
    ...normalizeParams(params)
  });
}
var ZodIntersection = /* @__PURE__ */ $constructor("ZodIntersection", (inst, def) => {
  $ZodIntersection.init(inst, def);
  ZodType.init(inst, def);
  inst._zod.processJSONSchema = (ctx, json, params) => intersectionProcessor(inst, ctx, json, params);
});
function intersection(left, right) {
  return new ZodIntersection({
    type: "intersection",
    left,
    right
  });
}
var ZodRecord = /* @__PURE__ */ $constructor("ZodRecord", (inst, def) => {
  $ZodRecord.init(inst, def);
  ZodType.init(inst, def);
  inst._zod.processJSONSchema = (ctx, json, params) => recordProcessor(inst, ctx, json, params);
  inst.keyType = def.keyType;
  inst.valueType = def.valueType;
});
function record(keyType, valueType, params) {
  return new ZodRecord({
    type: "record",
    keyType,
    valueType,
    ...normalizeParams(params)
  });
}
var ZodEnum = /* @__PURE__ */ $constructor("ZodEnum", (inst, def) => {
  $ZodEnum.init(inst, def);
  ZodType.init(inst, def);
  inst._zod.processJSONSchema = (ctx, json, params) => enumProcessor(inst, ctx, json, params);
  inst.enum = def.entries;
  inst.options = Object.values(def.entries);
  const keys = new Set(Object.keys(def.entries));
  inst.extract = (values, params) => {
    const newEntries = {};
    for (const value of values) {
      if (keys.has(value)) {
        newEntries[value] = def.entries[value];
      } else
        throw new Error(`Key ${value} not found in enum`);
    }
    return new ZodEnum({
      ...def,
      checks: [],
      ...normalizeParams(params),
      entries: newEntries
    });
  };
  inst.exclude = (values, params) => {
    const newEntries = { ...def.entries };
    for (const value of values) {
      if (keys.has(value)) {
        delete newEntries[value];
      } else
        throw new Error(`Key ${value} not found in enum`);
    }
    return new ZodEnum({
      ...def,
      checks: [],
      ...normalizeParams(params),
      entries: newEntries
    });
  };
});
function _enum(values, params) {
  const entries = Array.isArray(values) ? Object.fromEntries(values.map((v) => [v, v])) : values;
  return new ZodEnum({
    type: "enum",
    entries,
    ...normalizeParams(params)
  });
}
var ZodLiteral = /* @__PURE__ */ $constructor("ZodLiteral", (inst, def) => {
  $ZodLiteral.init(inst, def);
  ZodType.init(inst, def);
  inst._zod.processJSONSchema = (ctx, json, params) => literalProcessor(inst, ctx, json, params);
  inst.values = new Set(def.values);
  Object.defineProperty(inst, "value", {
    get() {
      if (def.values.length > 1) {
        throw new Error("This schema contains multiple valid literal values. Use `.values` instead.");
      }
      return def.values[0];
    }
  });
});
function literal(value, params) {
  return new ZodLiteral({
    type: "literal",
    values: Array.isArray(value) ? value : [value],
    ...normalizeParams(params)
  });
}
var ZodTransform = /* @__PURE__ */ $constructor("ZodTransform", (inst, def) => {
  $ZodTransform.init(inst, def);
  ZodType.init(inst, def);
  inst._zod.processJSONSchema = (ctx, json, params) => transformProcessor(inst, ctx, json, params);
  inst._zod.parse = (payload, _ctx) => {
    if (_ctx.direction === "backward") {
      throw new $ZodEncodeError(inst.constructor.name);
    }
    payload.addIssue = (issue2) => {
      if (typeof issue2 === "string") {
        payload.issues.push(issue(issue2, payload.value, def));
      } else {
        const _issue = issue2;
        if (_issue.fatal)
          _issue.continue = false;
        _issue.code ?? (_issue.code = "custom");
        _issue.input ?? (_issue.input = payload.value);
        _issue.inst ?? (_issue.inst = inst);
        payload.issues.push(issue(_issue));
      }
    };
    const output = def.transform(payload.value, payload);
    if (output instanceof Promise) {
      return output.then((output) => {
        payload.value = output;
        return payload;
      });
    }
    payload.value = output;
    return payload;
  };
});
function transform(fn) {
  return new ZodTransform({
    type: "transform",
    transform: fn
  });
}
var ZodOptional = /* @__PURE__ */ $constructor("ZodOptional", (inst, def) => {
  $ZodOptional.init(inst, def);
  ZodType.init(inst, def);
  inst._zod.processJSONSchema = (ctx, json, params) => optionalProcessor(inst, ctx, json, params);
  inst.unwrap = () => inst._zod.def.innerType;
});
function optional(innerType) {
  return new ZodOptional({
    type: "optional",
    innerType
  });
}
var ZodExactOptional = /* @__PURE__ */ $constructor("ZodExactOptional", (inst, def) => {
  $ZodExactOptional.init(inst, def);
  ZodType.init(inst, def);
  inst._zod.processJSONSchema = (ctx, json, params) => optionalProcessor(inst, ctx, json, params);
  inst.unwrap = () => inst._zod.def.innerType;
});
function exactOptional(innerType) {
  return new ZodExactOptional({
    type: "optional",
    innerType
  });
}
var ZodNullable = /* @__PURE__ */ $constructor("ZodNullable", (inst, def) => {
  $ZodNullable.init(inst, def);
  ZodType.init(inst, def);
  inst._zod.processJSONSchema = (ctx, json, params) => nullableProcessor(inst, ctx, json, params);
  inst.unwrap = () => inst._zod.def.innerType;
});
function nullable(innerType) {
  return new ZodNullable({
    type: "nullable",
    innerType
  });
}
var ZodDefault = /* @__PURE__ */ $constructor("ZodDefault", (inst, def) => {
  $ZodDefault.init(inst, def);
  ZodType.init(inst, def);
  inst._zod.processJSONSchema = (ctx, json, params) => defaultProcessor(inst, ctx, json, params);
  inst.unwrap = () => inst._zod.def.innerType;
  inst.removeDefault = inst.unwrap;
});
function _default(innerType, defaultValue) {
  return new ZodDefault({
    type: "default",
    innerType,
    get defaultValue() {
      return typeof defaultValue === "function" ? defaultValue() : shallowClone(defaultValue);
    }
  });
}
var ZodPrefault = /* @__PURE__ */ $constructor("ZodPrefault", (inst, def) => {
  $ZodPrefault.init(inst, def);
  ZodType.init(inst, def);
  inst._zod.processJSONSchema = (ctx, json, params) => prefaultProcessor(inst, ctx, json, params);
  inst.unwrap = () => inst._zod.def.innerType;
});
function prefault(innerType, defaultValue) {
  return new ZodPrefault({
    type: "prefault",
    innerType,
    get defaultValue() {
      return typeof defaultValue === "function" ? defaultValue() : shallowClone(defaultValue);
    }
  });
}
var ZodNonOptional = /* @__PURE__ */ $constructor("ZodNonOptional", (inst, def) => {
  $ZodNonOptional.init(inst, def);
  ZodType.init(inst, def);
  inst._zod.processJSONSchema = (ctx, json, params) => nonoptionalProcessor(inst, ctx, json, params);
  inst.unwrap = () => inst._zod.def.innerType;
});
function nonoptional(innerType, params) {
  return new ZodNonOptional({
    type: "nonoptional",
    innerType,
    ...normalizeParams(params)
  });
}
var ZodCatch = /* @__PURE__ */ $constructor("ZodCatch", (inst, def) => {
  $ZodCatch.init(inst, def);
  ZodType.init(inst, def);
  inst._zod.processJSONSchema = (ctx, json, params) => catchProcessor(inst, ctx, json, params);
  inst.unwrap = () => inst._zod.def.innerType;
  inst.removeCatch = inst.unwrap;
});
function _catch(innerType, catchValue) {
  return new ZodCatch({
    type: "catch",
    innerType,
    catchValue: typeof catchValue === "function" ? catchValue : () => catchValue
  });
}
var ZodPipe = /* @__PURE__ */ $constructor("ZodPipe", (inst, def) => {
  $ZodPipe.init(inst, def);
  ZodType.init(inst, def);
  inst._zod.processJSONSchema = (ctx, json, params) => pipeProcessor(inst, ctx, json, params);
  inst.in = def.in;
  inst.out = def.out;
});
function pipe(in_, out) {
  return new ZodPipe({
    type: "pipe",
    in: in_,
    out
  });
}
var ZodReadonly = /* @__PURE__ */ $constructor("ZodReadonly", (inst, def) => {
  $ZodReadonly.init(inst, def);
  ZodType.init(inst, def);
  inst._zod.processJSONSchema = (ctx, json, params) => readonlyProcessor(inst, ctx, json, params);
  inst.unwrap = () => inst._zod.def.innerType;
});
function readonly(innerType) {
  return new ZodReadonly({
    type: "readonly",
    innerType
  });
}
var ZodCustom = /* @__PURE__ */ $constructor("ZodCustom", (inst, def) => {
  $ZodCustom.init(inst, def);
  ZodType.init(inst, def);
  inst._zod.processJSONSchema = (ctx, json, params) => customProcessor(inst, ctx, json, params);
});
function refine(fn, _params = {}) {
  return _refine(ZodCustom, fn, _params);
}
function superRefine(fn) {
  return _superRefine(fn);
}
// declarative-settings.ts
var key = string2().min(1);
var values = record(key, unknown());
var banner = object({ tone: _enum(["info", "warning", "danger", "success"]), text: string2() });
var common = { key, label: string2(), description: string2().optional(), immutableOnEdit: boolean2().optional() };
var secretScalar = object({ ...common, kind: literal("secret"), secretName: key, secretField: key, plain: boolean2().optional(), configured: boolean2(), placeholder: string2().optional(), required: boolean2().optional(), allowClear: boolean2().optional(), clearField: key.optional() });
var condition = object({ field: key, equals: union([string2(), boolean2()]) });
var scalar = discriminatedUnion("kind", [
  object({ ...common, kind: literal("string"), placeholder: string2().optional(), required: boolean2().optional(), monospace: boolean2().optional() }),
  object({ ...common, kind: literal("number"), placeholder: string2().optional(), required: boolean2().optional(), min: number2().optional(), max: number2().optional(), step: number2().positive().optional() }),
  object({ ...common, kind: literal("boolean"), defaultValue: boolean2().optional() }),
  object({ ...common, kind: literal("select"), options: array(object({ value: string2(), label: string2(), description: string2().optional() })), allowCustom: boolean2().optional(), required: boolean2().optional(), placeholder: string2().optional() })
]);
var rowAction = object({ id: key, label: string2() });
var collection = object({
  ...common,
  kind: literal("collection"),
  itemKey: key,
  itemTitleField: key,
  itemSubtitleField: key.optional(),
  addLabel: string2().optional(),
  emptyText: string2().optional(),
  fields: array(scalar),
  validate: boolean2().optional(),
  secretBinding: object({ secretName: key, fieldFromItemKey: literal(true), inputLabel: string2(), inputDescription: string2().optional(), requiredOnCreate: boolean2().optional(), when: condition.optional() }).optional(),
  oauthBinding: object({ secretName: key, provider: _enum(["google", "microsoft"]), scopes: array(string2().min(1)).min(1), accountFromItemKey: literal(true), authorizeLabel: string2().optional(), when: condition.optional() }).optional(),
  rowAction: rowAction.optional(),
  rowActions: array(rowAction.extend({ confirm: string2().optional() })).optional()
});
var credentialField = object({ name: key, label: key, description: string2().optional(), saved: boolean2(), optional: boolean2().optional(), plain: boolean2().optional() });
var settingsView = object({
  version: literal(1),
  banners: array(banner).optional(),
  values,
  managedCredentials: array(key).optional(),
  credentialFields: record(key, array(credentialField)).optional(),
  sections: array(object({ id: key, title: string2(), description: string2().optional(), banners: array(banner).optional(), validate: boolean2().optional(), fields: array(union([scalar, secretScalar, collection])) }))
});
var write = object({ action: literal("write"), values }).strict();
var upsert = object({ action: literal("upsert-item"), collection: key, item: values }).strict();
var remove = object({ action: literal("delete-item"), collection: key, itemKey: key }).strict();
var settingsAction = discriminatedUnion("action", [
  write,
  upsert,
  remove,
  object({ action: literal("validate"), input: discriminatedUnion("action", [write, upsert, remove]) }).strict(),
  object({ action: literal("item-action"), collection: key, itemKey: key, actionId: key }).strict(),
  object({ action: literal("test-connection") }).strict()
]);
var settingsActionResult = object({ ok: boolean2(), message: string2(), credentialField: key.optional(), view: settingsView.optional() });

// pages.ts
import { createHash as createHash2 } from "crypto";
import { mkdir as mkdir2, readFile as readFile2, rename as rename2, writeFile as writeFile2 } from "fs/promises";
import { join as join2 } from "path";

// node_modules/es-module-lexer/dist/lexer.asm.js
var e;
var a;
var r;
var i = 2 << 19;
var s = new Uint8Array(new Uint16Array([1]).buffer)[0] === 1 ? function(e, a) {
  const r = e.length;
  let i = 0;
  for (;i < r; )
    a[i] = e.charCodeAt(i++);
} : function(e, a) {
  const r = e.length;
  let i = 0;
  for (;i < r; ) {
    const r = e.charCodeAt(i);
    a[i++] = (255 & r) << 8 | r >>> 8;
  }
};
var f = "xportmportlassforetaourceeferromsyncunctionssertvoyiedelecontininstantybreareturdebuggeawaithrwhileifcatcfinallels";
var t;
var c;
var n;
function parse4(k, l = "@") {
  t = k, c = l;
  const u = 2 * t.length + (2 << 18);
  if (u > i || !e) {
    for (;u > i; )
      i *= 2;
    a = new ArrayBuffer(i), s(f, new Uint16Array(a, 16, 114)), e = function(e, a, r) {
      var i = new e.Int8Array(r), s = new e.Int16Array(r), f = new e.Int32Array(r), t = new e.Uint8Array(r), c = new e.Uint16Array(r), n = 1040;
      function b() {
        var e = 0, a = 0, r = 0, t = 0, c = 0, b = 0, u = 0;
        u = n;
        n = n + 10240 | 0;
        i[812] = 1;
        i[811] = 0;
        s[403] = 0;
        s[404] = 0;
        f[71] = f[2];
        i[813] = 0;
        f[70] = 0;
        i[810] = 0;
        f[72] = u + 2048;
        f[73] = u;
        i[814] = 0;
        e = (f[3] | 0) + -2 | 0;
        f[74] = e;
        a = e + (f[68] << 1) | 0;
        f[75] = a;
        e:
          while (true) {
            r = e + 2 | 0;
            f[74] = r;
            if (e >>> 0 >= a >>> 0) {
              t = 18;
              break;
            }
            a:
              do {
                switch (s[r >> 1] | 0) {
                  case 9:
                  case 10:
                  case 11:
                  case 12:
                  case 13:
                  case 32:
                    break;
                  case 101: {
                    if ((((s[404] | 0) == 0 ? H(r) | 0 : 0) ? (m(e + 4 | 0, 16, 10) | 0) == 0 : 0) ? (k(), (i[812] | 0) == 0) : 0) {
                      t = 9;
                      break e;
                    } else
                      t = 17;
                    break;
                  }
                  case 105: {
                    if (H(r) | 0 ? (m(e + 4 | 0, 26, 10) | 0) == 0 : 0) {
                      l();
                      t = 17;
                    } else
                      t = 17;
                    break;
                  }
                  case 59: {
                    t = 17;
                    break;
                  }
                  case 47:
                    switch (s[e + 4 >> 1] | 0) {
                      case 47: {
                        P();
                        break a;
                      }
                      case 42: {
                        y(1);
                        break a;
                      }
                      default: {
                        t = 16;
                        break e;
                      }
                    }
                  default: {
                    t = 16;
                    break e;
                  }
                }
              } while (0);
            if ((t | 0) == 17) {
              t = 0;
              f[71] = f[74];
            }
            e = f[74] | 0;
            a = f[75] | 0;
          }
        if ((t | 0) == 9) {
          e = f[74] | 0;
          f[71] = e;
          t = 19;
        } else if ((t | 0) == 16) {
          i[812] = 0;
          f[74] = e;
          t = 19;
        } else if ((t | 0) == 18)
          if (!(i[810] | 0)) {
            e = r;
            t = 19;
          } else
            e = 0;
        do {
          if ((t | 0) == 19) {
            e:
              while (true) {
                a = e + 2 | 0;
                f[74] = a;
                if (e >>> 0 >= (f[75] | 0) >>> 0) {
                  t = 92;
                  break;
                }
                a:
                  do {
                    switch (s[a >> 1] | 0) {
                      case 9:
                      case 10:
                      case 11:
                      case 12:
                      case 13:
                      case 32:
                        break;
                      case 101: {
                        if (((s[404] | 0) == 0 ? H(a) | 0 : 0) ? (m(e + 4 | 0, 16, 10) | 0) == 0 : 0) {
                          k();
                          t = 91;
                        } else
                          t = 91;
                        break;
                      }
                      case 105: {
                        if (H(a) | 0 ? (m(e + 4 | 0, 26, 10) | 0) == 0 : 0) {
                          l();
                          t = 91;
                        } else
                          t = 91;
                        break;
                      }
                      case 99: {
                        if ((H(a) | 0 ? (m(e + 4 | 0, 36, 8) | 0) == 0 : 0) ? V(s[e + 12 >> 1] | 0) | 0 : 0) {
                          i[814] = 1;
                          t = 91;
                        } else
                          t = 91;
                        break;
                      }
                      case 40: {
                        r = f[72] | 0;
                        e = s[404] | 0;
                        t = e & 65535;
                        f[r + (t << 3) >> 2] = 1;
                        a = f[71] | 0;
                        s[404] = e + 1 << 16 >> 16;
                        f[r + (t << 3) + 4 >> 2] = a;
                        t = 91;
                        break;
                      }
                      case 41: {
                        a = s[404] | 0;
                        if (!(a << 16 >> 16)) {
                          t = 36;
                          break e;
                        }
                        r = a + -1 << 16 >> 16;
                        s[404] = r;
                        t = s[403] | 0;
                        a = t & 65535;
                        if (t << 16 >> 16 != 0 ? (f[(f[72] | 0) + ((r & 65535) << 3) >> 2] | 0) == 5 : 0) {
                          a = f[(f[73] | 0) + (a + -1 << 2) >> 2] | 0;
                          r = a + 4 | 0;
                          if (!(f[r >> 2] | 0))
                            f[r >> 2] = (f[71] | 0) + 2;
                          f[a + 12 >> 2] = e + 4;
                          s[403] = t + -1 << 16 >> 16;
                          t = 91;
                        } else
                          t = 91;
                        break;
                      }
                      case 123: {
                        t = f[71] | 0;
                        r = f[65] | 0;
                        e = t;
                        do {
                          if ((s[t >> 1] | 0) == 41 & (r | 0) != 0 ? (f[r + 4 >> 2] | 0) == (t | 0) : 0) {
                            a = f[66] | 0;
                            f[65] = a;
                            if (!a) {
                              f[61] = 0;
                              break;
                            } else {
                              f[a + 32 >> 2] = 0;
                              break;
                            }
                          }
                        } while (0);
                        r = f[72] | 0;
                        a = s[404] | 0;
                        t = a & 65535;
                        f[r + (t << 3) >> 2] = (i[814] | 0) == 0 ? 2 : 6;
                        s[404] = a + 1 << 16 >> 16;
                        f[r + (t << 3) + 4 >> 2] = e;
                        i[814] = 0;
                        t = 91;
                        break;
                      }
                      case 125: {
                        e = s[404] | 0;
                        if (!(e << 16 >> 16)) {
                          t = 49;
                          break e;
                        }
                        r = f[72] | 0;
                        t = e + -1 << 16 >> 16;
                        s[404] = t;
                        if ((f[r + ((t & 65535) << 3) >> 2] | 0) == 4) {
                          h();
                          t = 91;
                        } else
                          t = 91;
                        break;
                      }
                      case 39: {
                        v(39);
                        t = 91;
                        break;
                      }
                      case 34: {
                        v(34);
                        t = 91;
                        break;
                      }
                      case 47:
                        switch (s[e + 4 >> 1] | 0) {
                          case 47: {
                            P();
                            break a;
                          }
                          case 42: {
                            y(1);
                            break a;
                          }
                          default: {
                            e = f[71] | 0;
                            a = s[e >> 1] | 0;
                            r:
                              do {
                                if (!(U(a) | 0))
                                  if (a << 16 >> 16 == 41) {
                                    r = s[404] | 0;
                                    if (!(D(f[(f[72] | 0) + ((r & 65535) << 3) + 4 >> 2] | 0) | 0))
                                      t = 65;
                                  } else
                                    t = 64;
                                else
                                  switch (a << 16 >> 16) {
                                    case 46:
                                      if (((s[e + -2 >> 1] | 0) + -48 & 65535) < 10) {
                                        t = 64;
                                        break r;
                                      } else
                                        break r;
                                    case 43:
                                      if ((s[e + -2 >> 1] | 0) == 43) {
                                        t = 64;
                                        break r;
                                      } else
                                        break r;
                                    case 45:
                                      if ((s[e + -2 >> 1] | 0) == 45) {
                                        t = 64;
                                        break r;
                                      } else
                                        break r;
                                    default:
                                      break r;
                                  }
                              } while (0);
                            if ((t | 0) == 64) {
                              r = s[404] | 0;
                              t = 65;
                            }
                            r:
                              do {
                                if ((t | 0) == 65) {
                                  t = 0;
                                  if (r << 16 >> 16 != 0 ? (c = f[72] | 0, b = (r & 65535) + -1 | 0, a << 16 >> 16 == 102 ? (f[c + (b << 3) >> 2] | 0) == 1 : 0) : 0) {
                                    if ((s[e + -2 >> 1] | 0) == 111 ? $(f[c + (b << 3) + 4 >> 2] | 0, 44, 3) | 0 : 0)
                                      break;
                                  } else
                                    t = 69;
                                  if ((t | 0) == 69 ? (0, a << 16 >> 16 == 125) : 0) {
                                    t = f[72] | 0;
                                    r = r & 65535;
                                    if (p(f[t + (r << 3) + 4 >> 2] | 0) | 0)
                                      break;
                                    if ((f[t + (r << 3) >> 2] | 0) == 6)
                                      break;
                                  }
                                  if (!(o(e) | 0)) {
                                    switch (a << 16 >> 16) {
                                      case 0:
                                        break r;
                                      case 47: {
                                        if (i[813] | 0)
                                          break r;
                                        break;
                                      }
                                      default: {}
                                    }
                                    t = f[67] | 0;
                                    if ((t | 0 ? e >>> 0 >= (f[t >> 2] | 0) >>> 0 : 0) ? e >>> 0 <= (f[t + 4 >> 2] | 0) >>> 0 : 0) {
                                      g();
                                      i[813] = 0;
                                      t = 91;
                                      break a;
                                    }
                                    r = f[3] | 0;
                                    do {
                                      if (e >>> 0 <= r >>> 0)
                                        break;
                                      e = e + -2 | 0;
                                      f[71] = e;
                                      a = s[e >> 1] | 0;
                                    } while (!(E(a) | 0));
                                    if (F(a) | 0) {
                                      do {
                                        if (e >>> 0 <= r >>> 0)
                                          break;
                                        e = e + -2 | 0;
                                        f[71] = e;
                                      } while (F(s[e >> 1] | 0) | 0);
                                      if (j(e) | 0) {
                                        g();
                                        i[813] = 0;
                                        t = 91;
                                        break a;
                                      }
                                    }
                                    i[813] = 1;
                                    t = 91;
                                    break a;
                                  }
                                }
                              } while (0);
                            g();
                            i[813] = 0;
                            t = 91;
                            break a;
                          }
                        }
                      case 96: {
                        r = f[72] | 0;
                        a = s[404] | 0;
                        t = a & 65535;
                        f[r + (t << 3) + 4 >> 2] = f[71];
                        s[404] = a + 1 << 16 >> 16;
                        f[r + (t << 3) >> 2] = 3;
                        h();
                        t = 91;
                        break;
                      }
                      default:
                        t = 91;
                    }
                  } while (0);
                if ((t | 0) == 91) {
                  t = 0;
                  f[71] = f[74];
                }
                e = f[74] | 0;
              }
            if ((t | 0) == 36) {
              T();
              e = 0;
              break;
            } else if ((t | 0) == 49) {
              T();
              e = 0;
              break;
            } else if ((t | 0) == 92) {
              e = (i[810] | 0) == 0 ? (s[403] | s[404]) << 16 >> 16 == 0 : 0;
              break;
            }
          }
        } while (0);
        n = u;
        return e | 0;
      }
      function k() {
        var e = 0, a = 0, r = 0, t = 0, c = 0, n = 0, b = 0, k = 0, l = 0, o = 0, h = 0, d = 0, C = 0, g = 0;
        k = f[74] | 0;
        l = f[67] | 0;
        g = k + 12 | 0;
        f[74] = g;
        r = w(1) | 0;
        e = f[74] | 0;
        if (!((e | 0) == (g | 0) ? !(I(r) | 0) : 0))
          C = 3;
        e:
          do {
            if ((C | 0) == 3) {
              a:
                do {
                  switch (r << 16 >> 16) {
                    case 123: {
                      f[74] = e + 2;
                      e = w(1) | 0;
                      a = f[74] | 0;
                      while (true) {
                        if (W(e) | 0) {
                          v(e);
                          e = (f[74] | 0) + 2 | 0;
                          f[74] = e;
                        } else {
                          q(e) | 0;
                          e = f[74] | 0;
                        }
                        w(1) | 0;
                        e = A(a, e) | 0;
                        if (e << 16 >> 16 == 44) {
                          f[74] = (f[74] | 0) + 2;
                          e = w(1) | 0;
                        }
                        if (e << 16 >> 16 == 125) {
                          C = 15;
                          break;
                        }
                        g = a;
                        a = f[74] | 0;
                        if ((a | 0) == (g | 0)) {
                          C = 12;
                          break;
                        }
                        if (a >>> 0 > (f[75] | 0) >>> 0) {
                          C = 14;
                          break;
                        }
                      }
                      if ((C | 0) == 12) {
                        T();
                        break e;
                      } else if ((C | 0) == 14) {
                        T();
                        break e;
                      } else if ((C | 0) == 15) {
                        i[811] = 1;
                        f[74] = (f[74] | 0) + 2;
                        break a;
                      }
                      break;
                    }
                    case 42: {
                      f[74] = e + 2;
                      w(1) | 0;
                      g = f[74] | 0;
                      A(g, g) | 0;
                      break;
                    }
                    default: {
                      i[812] = 0;
                      switch (r << 16 >> 16) {
                        case 100: {
                          k = e + 14 | 0;
                          f[74] = k;
                          switch ((w(1) | 0) << 16 >> 16) {
                            case 97: {
                              a = f[74] | 0;
                              if ((m(a + 2 | 0, 80, 8) | 0) == 0 ? (c = a + 10 | 0, F(s[c >> 1] | 0) | 0) : 0) {
                                f[74] = c;
                                w(0) | 0;
                                C = 22;
                              }
                              break;
                            }
                            case 102: {
                              C = 22;
                              break;
                            }
                            case 99: {
                              a = f[74] | 0;
                              if (((m(a + 2 | 0, 36, 8) | 0) == 0 ? (t = a + 10 | 0, g = s[t >> 1] | 0, V(g) | 0 | g << 16 >> 16 == 123) : 0) ? (f[74] = t, n = w(1) | 0, n << 16 >> 16 != 123) : 0) {
                                d = n;
                                C = 31;
                              }
                              break;
                            }
                            default: {}
                          }
                          r:
                            do {
                              if ((C | 0) == 22 ? (b = f[74] | 0, (m(b + 2 | 0, 88, 14) | 0) == 0) : 0) {
                                r = b + 16 | 0;
                                a = s[r >> 1] | 0;
                                if (!(V(a) | 0))
                                  switch (a << 16 >> 16) {
                                    case 40:
                                    case 42:
                                      break;
                                    default:
                                      break r;
                                  }
                                f[74] = r;
                                a = w(1) | 0;
                                if (a << 16 >> 16 == 42) {
                                  f[74] = (f[74] | 0) + 2;
                                  a = w(1) | 0;
                                }
                                if (a << 16 >> 16 != 40) {
                                  d = a;
                                  C = 31;
                                }
                              }
                            } while (0);
                          if ((C | 0) == 31 ? (o = f[74] | 0, q(d) | 0, h = f[74] | 0, h >>> 0 > o >>> 0) : 0) {
                            O(e, k, o, h);
                            f[74] = (f[74] | 0) + -2;
                            break e;
                          }
                          O(e, k, 0, 0);
                          f[74] = e + 12;
                          break e;
                        }
                        case 97: {
                          f[74] = e + 10;
                          w(0) | 0;
                          e = f[74] | 0;
                          C = 35;
                          break;
                        }
                        case 102: {
                          C = 35;
                          break;
                        }
                        case 99: {
                          if ((m(e + 2 | 0, 36, 8) | 0) == 0 ? (a = e + 10 | 0, E(s[a >> 1] | 0) | 0) : 0) {
                            f[74] = a;
                            g = w(1) | 0;
                            C = f[74] | 0;
                            q(g) | 0;
                            g = f[74] | 0;
                            O(C, g, C, g);
                            f[74] = (f[74] | 0) + -2;
                            break e;
                          }
                          e = e + 4 | 0;
                          f[74] = e;
                          break;
                        }
                        case 108:
                        case 118:
                          break;
                        default:
                          break e;
                      }
                      if ((C | 0) == 35) {
                        f[74] = e + 16;
                        e = w(1) | 0;
                        if (e << 16 >> 16 == 42) {
                          f[74] = (f[74] | 0) + 2;
                          e = w(1) | 0;
                        }
                        C = f[74] | 0;
                        q(e) | 0;
                        g = f[74] | 0;
                        O(C, g, C, g);
                        f[74] = (f[74] | 0) + -2;
                        break e;
                      }
                      f[74] = e + 6;
                      i[812] = 0;
                      r = w(1) | 0;
                      e = f[74] | 0;
                      r = (q(r) | 0 | 32) << 16 >> 16 == 123;
                      t = f[74] | 0;
                      if (r) {
                        f[74] = t + 2;
                        g = w(1) | 0;
                        e = f[74] | 0;
                        q(g) | 0;
                      }
                      r:
                        while (true) {
                          a = f[74] | 0;
                          if ((a | 0) == (e | 0))
                            break;
                          O(e, a, e, a);
                          a = w(1) | 0;
                          if (r)
                            switch (a << 16 >> 16) {
                              case 93:
                              case 125:
                                break e;
                              default: {}
                            }
                          e = f[74] | 0;
                          if (a << 16 >> 16 != 44) {
                            C = 51;
                            break;
                          }
                          f[74] = e + 2;
                          a = w(1) | 0;
                          e = f[74] | 0;
                          switch (a << 16 >> 16) {
                            case 91:
                            case 123: {
                              C = 51;
                              break r;
                            }
                            default: {}
                          }
                          q(a) | 0;
                        }
                      if ((C | 0) == 51)
                        f[74] = e + -2;
                      if (!r)
                        break e;
                      f[74] = t + -2;
                      break e;
                    }
                  }
                } while (0);
              g = (w(1) | 0) << 16 >> 16 == 102;
              e = f[74] | 0;
              if (g ? (m(e + 2 | 0, 74, 6) | 0) == 0 : 0) {
                f[74] = e + 8;
                u(k, w(1) | 0, 0);
                e = (l | 0) == 0 ? 248 : l + 16 | 0;
                while (true) {
                  e = f[e >> 2] | 0;
                  if (!e)
                    break e;
                  f[e + 12 >> 2] = 0;
                  f[e + 8 >> 2] = 0;
                  e = e + 16 | 0;
                }
              }
              f[74] = e + -2;
            }
          } while (0);
        return;
      }
      function l() {
        var e = 0, a = 0, r = 0, t = 0, c = 0, n = 0, b = 0;
        b = f[74] | 0;
        c = b + 12 | 0;
        f[74] = c;
        e = w(1) | 0;
        t = f[74] | 0;
        e:
          do {
            if (e << 16 >> 16 != 46) {
              if (!(e << 16 >> 16 == 115 & t >>> 0 > c >>> 0)) {
                if (!(e << 16 >> 16 == 100 & t >>> 0 > (b + 10 | 0) >>> 0)) {
                  t = 0;
                  n = 28;
                  break;
                }
                if (m(t + 2 | 0, 66, 8) | 0) {
                  a = t;
                  e = 100;
                  t = 0;
                  n = 59;
                  break;
                }
                e = t + 10 | 0;
                if (!(V(s[e >> 1] | 0) | 0)) {
                  a = t;
                  e = 100;
                  t = 0;
                  n = 59;
                  break;
                }
                f[74] = e;
                e = w(1) | 0;
                if (e << 16 >> 16 == 42) {
                  e = 42;
                  t = 2;
                  n = 61;
                  break;
                }
                f[74] = t;
                t = 0;
                n = 28;
                break;
              }
              if ((m(t + 2 | 0, 56, 10) | 0) == 0 ? (r = t + 12 | 0, V(s[r >> 1] | 0) | 0) : 0) {
                f[74] = r;
                e = w(1) | 0;
                a = f[74] | 0;
                if ((a | 0) != (r | 0)) {
                  if (e << 16 >> 16 != 102) {
                    t = 1;
                    n = 28;
                    break;
                  }
                  if (m(a + 2 | 0, 74, 6) | 0) {
                    e = 102;
                    t = 1;
                    n = 59;
                    break;
                  }
                  if (!(E(s[a + 8 >> 1] | 0) | 0)) {
                    e = 102;
                    t = 1;
                    n = 59;
                    break;
                  }
                }
                f[74] = t;
                t = 0;
                n = 28;
              } else {
                a = t;
                e = 115;
                t = 0;
                n = 59;
              }
            } else {
              f[74] = t + 2;
              switch ((w(1) | 0) << 16 >> 16) {
                case 109: {
                  e = f[74] | 0;
                  if (m(e + 2 | 0, 50, 6) | 0)
                    break e;
                  a = f[71] | 0;
                  if (!(G(a) | 0) ? (s[a >> 1] | 0) == 46 : 0)
                    break e;
                  d(b, b, e + 8 | 0, 2);
                  break e;
                }
                case 115: {
                  e = f[74] | 0;
                  if (m(e + 2 | 0, 56, 10) | 0)
                    break e;
                  a = f[71] | 0;
                  if (!(G(a) | 0) ? (s[a >> 1] | 0) == 46 : 0)
                    break e;
                  f[74] = e + 12;
                  e = w(1) | 0;
                  t = 1;
                  n = 28;
                  break e;
                }
                case 100: {
                  e = f[74] | 0;
                  if (m(e + 2 | 0, 66, 8) | 0)
                    break e;
                  a = f[71] | 0;
                  if (!(G(a) | 0) ? (s[a >> 1] | 0) == 46 : 0)
                    break e;
                  f[74] = e + 10;
                  e = w(1) | 0;
                  t = 2;
                  n = 28;
                  break e;
                }
                default:
                  break e;
              }
            }
          } while (0);
        e:
          do {
            if ((n | 0) == 28) {
              if (e << 16 >> 16 == 40) {
                r = f[72] | 0;
                a = s[404] | 0;
                c = a & 65535;
                f[r + (c << 3) >> 2] = 5;
                e = f[74] | 0;
                s[404] = a + 1 << 16 >> 16;
                f[r + (c << 3) + 4 >> 2] = e;
                if ((s[f[71] >> 1] | 0) == 46)
                  break;
                f[74] = e + 2;
                a = w(1) | 0;
                d(b, f[74] | 0, 0, e);
                if (!t)
                  e = f[65] | 0;
                else {
                  e = f[65] | 0;
                  f[e + 28 >> 2] = (t | 0) == 1 ? 5 : 7;
                }
                c = f[73] | 0;
                b = s[403] | 0;
                s[403] = b + 1 << 16 >> 16;
                f[c + ((b & 65535) << 2) >> 2] = e;
                switch (a << 16 >> 16) {
                  case 39: {
                    v(39);
                    break;
                  }
                  case 34: {
                    v(34);
                    break;
                  }
                  default: {
                    f[74] = (f[74] | 0) + -2;
                    break e;
                  }
                }
                e = (f[74] | 0) + 2 | 0;
                f[74] = e;
                switch ((w(1) | 0) << 16 >> 16) {
                  case 44: {
                    f[74] = (f[74] | 0) + 2;
                    w(1) | 0;
                    c = f[65] | 0;
                    f[c + 4 >> 2] = e;
                    b = f[74] | 0;
                    f[c + 16 >> 2] = b;
                    i[c + 24 >> 0] = 1;
                    f[74] = b + -2;
                    break e;
                  }
                  case 41: {
                    s[404] = (s[404] | 0) + -1 << 16 >> 16;
                    b = f[65] | 0;
                    f[b + 4 >> 2] = e;
                    f[b + 12 >> 2] = (f[74] | 0) + 2;
                    i[b + 24 >> 0] = 1;
                    s[403] = (s[403] | 0) + -1 << 16 >> 16;
                    break e;
                  }
                  default: {
                    f[74] = (f[74] | 0) + -2;
                    break e;
                  }
                }
              }
              if (!((t | 0) == 0 & e << 16 >> 16 == 123)) {
                switch (e << 16 >> 16) {
                  case 42:
                  case 39:
                  case 34: {
                    n = 61;
                    break e;
                  }
                  default: {}
                }
                a = f[74] | 0;
                n = 59;
                break;
              }
              e = f[74] | 0;
              if (s[404] | 0) {
                f[74] = e + -2;
                break;
              }
              while (true) {
                if (e >>> 0 >= (f[75] | 0) >>> 0)
                  break;
                e = w(1) | 0;
                if (!(W(e) | 0)) {
                  if (e << 16 >> 16 == 125) {
                    n = 49;
                    break;
                  }
                } else
                  v(e);
                e = (f[74] | 0) + 2 | 0;
                f[74] = e;
              }
              if ((n | 0) == 49)
                f[74] = (f[74] | 0) + 2;
              c = (w(1) | 0) << 16 >> 16 == 102;
              e = f[74] | 0;
              if (c ? m(e + 2 | 0, 74, 6) | 0 : 0) {
                T();
                break;
              }
              f[74] = e + 8;
              e = w(1) | 0;
              if (W(e) | 0) {
                u(b, e, 0);
                break;
              } else {
                T();
                break;
              }
            }
          } while (0);
        if ((n | 0) == 59)
          if ((a | 0) == (c | 0))
            f[74] = b + 10;
          else
            n = 61;
        do {
          if ((n | 0) == 61) {
            if (!((e << 16 >> 16 == 42 | (t | 0) != 2) & (s[404] | 0) == 0)) {
              f[74] = (f[74] | 0) + -2;
              break;
            }
            e = f[75] | 0;
            a = f[74] | 0;
            while (true) {
              if (a >>> 0 >= e >>> 0) {
                n = 68;
                break;
              }
              r = s[a >> 1] | 0;
              if (W(r) | 0) {
                n = 66;
                break;
              }
              n = a + 2 | 0;
              f[74] = n;
              a = n;
            }
            if ((n | 0) == 66) {
              u(b, r, t);
              break;
            } else if ((n | 0) == 68) {
              T();
              break;
            }
          }
        } while (0);
        return;
      }
      function u(e, a, r) {
        e = e | 0;
        a = a | 0;
        r = r | 0;
        var i = 0, t = 0;
        i = (f[74] | 0) + 2 | 0;
        switch (a << 16 >> 16) {
          case 39: {
            v(39);
            t = 5;
            break;
          }
          case 34: {
            v(34);
            t = 5;
            break;
          }
          default:
            T();
        }
        do {
          if ((t | 0) == 5) {
            d(e, i, f[74] | 0, 1);
            if ((r | 0) > 0)
              f[(f[65] | 0) + 28 >> 2] = (r | 0) == 1 ? 4 : 6;
            f[74] = (f[74] | 0) + 2;
            a = w(0) | 0;
            r = a << 16 >> 16 == 97;
            if (r) {
              i = f[74] | 0;
              if (m(i + 2 | 0, 102, 10) | 0)
                t = 13;
            } else {
              i = f[74] | 0;
              if (!(((a << 16 >> 16 == 119 ? (s[i + 2 >> 1] | 0) == 105 : 0) ? (s[i + 4 >> 1] | 0) == 116 : 0) ? (s[i + 6 >> 1] | 0) == 104 : 0))
                t = 13;
            }
            if ((t | 0) == 13) {
              f[74] = i + -2;
              break;
            }
            f[74] = i + ((r ? 6 : 4) << 1);
            if ((w(1) | 0) << 16 >> 16 != 123) {
              f[74] = i;
              break;
            }
            r = f[74] | 0;
            a = r;
            e:
              while (true) {
                f[74] = a + 2;
                a = w(1) | 0;
                switch (a << 16 >> 16) {
                  case 39: {
                    v(39);
                    f[74] = (f[74] | 0) + 2;
                    a = w(1) | 0;
                    break;
                  }
                  case 34: {
                    v(34);
                    f[74] = (f[74] | 0) + 2;
                    a = w(1) | 0;
                    break;
                  }
                  default:
                    a = q(a) | 0;
                }
                if (a << 16 >> 16 != 58) {
                  t = 22;
                  break;
                }
                f[74] = (f[74] | 0) + 2;
                switch ((w(1) | 0) << 16 >> 16) {
                  case 39: {
                    v(39);
                    break;
                  }
                  case 34: {
                    v(34);
                    break;
                  }
                  default: {
                    t = 26;
                    break e;
                  }
                }
                f[74] = (f[74] | 0) + 2;
                switch ((w(1) | 0) << 16 >> 16) {
                  case 125: {
                    t = 31;
                    break e;
                  }
                  case 44:
                    break;
                  default: {
                    t = 30;
                    break e;
                  }
                }
                f[74] = (f[74] | 0) + 2;
                if ((w(1) | 0) << 16 >> 16 == 125) {
                  t = 31;
                  break;
                }
                a = f[74] | 0;
              }
            if ((t | 0) == 22) {
              f[74] = i;
              break;
            } else if ((t | 0) == 26) {
              f[74] = i;
              break;
            } else if ((t | 0) == 30) {
              f[74] = i;
              break;
            } else if ((t | 0) == 31) {
              t = f[65] | 0;
              f[t + 16 >> 2] = r;
              f[t + 12 >> 2] = (f[74] | 0) + 2;
              break;
            }
          }
        } while (0);
        return;
      }
      function o(e) {
        e = e | 0;
        e:
          do {
            switch (s[e >> 1] | 0) {
              case 100:
                switch (s[e + -2 >> 1] | 0) {
                  case 105: {
                    e = $(e + -4 | 0, 112, 2) | 0;
                    break e;
                  }
                  case 108: {
                    e = $(e + -4 | 0, 116, 3) | 0;
                    break e;
                  }
                  default: {
                    e = 0;
                    break e;
                  }
                }
              case 101:
                switch (s[e + -2 >> 1] | 0) {
                  case 115:
                    switch (s[e + -4 >> 1] | 0) {
                      case 108: {
                        e = B(e + -6 | 0, 101) | 0;
                        break e;
                      }
                      case 97: {
                        e = B(e + -6 | 0, 99) | 0;
                        break e;
                      }
                      default: {
                        e = 0;
                        break e;
                      }
                    }
                  case 116: {
                    e = $(e + -4 | 0, 122, 4) | 0;
                    break e;
                  }
                  case 117: {
                    e = $(e + -4 | 0, 130, 6) | 0;
                    break e;
                  }
                  default: {
                    e = 0;
                    break e;
                  }
                }
              case 102: {
                if ((s[e + -2 >> 1] | 0) == 111 ? (s[e + -4 >> 1] | 0) == 101 : 0)
                  switch (s[e + -6 >> 1] | 0) {
                    case 99: {
                      e = $(e + -8 | 0, 142, 6) | 0;
                      break e;
                    }
                    case 112: {
                      e = $(e + -8 | 0, 154, 2) | 0;
                      break e;
                    }
                    default: {
                      e = 0;
                      break e;
                    }
                  }
                else
                  e = 0;
                break;
              }
              case 107: {
                e = $(e + -2 | 0, 158, 4) | 0;
                break;
              }
              case 110: {
                e = e + -2 | 0;
                if (B(e, 105) | 0)
                  e = 1;
                else
                  e = $(e, 166, 5) | 0;
                break;
              }
              case 111: {
                e = B(e + -2 | 0, 100) | 0;
                break;
              }
              case 114: {
                e = $(e + -2 | 0, 176, 7) | 0;
                break;
              }
              case 116: {
                e = $(e + -2 | 0, 190, 4) | 0;
                break;
              }
              case 119:
                switch (s[e + -2 >> 1] | 0) {
                  case 101: {
                    e = B(e + -4 | 0, 110) | 0;
                    break e;
                  }
                  case 111: {
                    e = $(e + -4 | 0, 198, 3) | 0;
                    break e;
                  }
                  default: {
                    e = 0;
                    break e;
                  }
                }
              default:
                e = 0;
            }
          } while (0);
        return e | 0;
      }
      function h() {
        var e = 0, a = 0, r = 0, i = 0;
        a = f[75] | 0;
        r = f[74] | 0;
        e:
          while (true) {
            e = r + 2 | 0;
            if (r >>> 0 >= a >>> 0) {
              a = 10;
              break;
            }
            switch (s[e >> 1] | 0) {
              case 96: {
                a = 7;
                break e;
              }
              case 36: {
                if ((s[r + 4 >> 1] | 0) == 123) {
                  a = 6;
                  break e;
                }
                break;
              }
              case 92: {
                e = r + 4 | 0;
                break;
              }
              default: {}
            }
            r = e;
          }
        if ((a | 0) == 6) {
          e = r + 4 | 0;
          f[74] = e;
          a = f[72] | 0;
          i = s[404] | 0;
          r = i & 65535;
          f[a + (r << 3) >> 2] = 4;
          s[404] = i + 1 << 16 >> 16;
          f[a + (r << 3) + 4 >> 2] = e;
        } else if ((a | 0) == 7) {
          f[74] = e;
          r = f[72] | 0;
          i = (s[404] | 0) + -1 << 16 >> 16;
          s[404] = i;
          if ((f[r + ((i & 65535) << 3) >> 2] | 0) != 3)
            T();
        } else if ((a | 0) == 10) {
          f[74] = e;
          T();
        }
        return;
      }
      function w(e) {
        e = e | 0;
        var a = 0, r = 0, i = 0;
        r = f[74] | 0;
        e:
          do {
            a = s[r >> 1] | 0;
            a:
              do {
                if (a << 16 >> 16 != 47)
                  if (e)
                    if (V(a) | 0)
                      break;
                    else
                      break e;
                  else if (F(a) | 0)
                    break;
                  else
                    break e;
                else
                  switch (s[r + 2 >> 1] | 0) {
                    case 47: {
                      P();
                      break a;
                    }
                    case 42: {
                      y(e);
                      break a;
                    }
                    default: {
                      a = 47;
                      break e;
                    }
                  }
              } while (0);
            i = f[74] | 0;
            r = i + 2 | 0;
            f[74] = r;
          } while (i >>> 0 < (f[75] | 0) >>> 0);
        return a | 0;
      }
      function d(e, a, r, s) {
        e = e | 0;
        a = a | 0;
        r = r | 0;
        s = s | 0;
        var t = 0, c = 0;
        c = f[69] | 0;
        f[69] = c + 36;
        t = f[65] | 0;
        f[((t | 0) == 0 ? 244 : t + 32 | 0) >> 2] = c;
        f[66] = t;
        f[65] = c;
        f[c + 8 >> 2] = e;
        if ((s | 0) == 2) {
          e = 3;
          t = r;
        } else {
          t = (s | 0) == 1;
          e = t ? 1 : 2;
          t = t ? r + 2 | 0 : 0;
        }
        f[c + 12 >> 2] = t;
        f[c + 28 >> 2] = e;
        f[c >> 2] = a;
        f[c + 4 >> 2] = r;
        f[c + 16 >> 2] = 0;
        f[c + 20 >> 2] = s;
        a = (s | 0) == 1;
        i[c + 24 >> 0] = a & 1;
        f[c + 32 >> 2] = 0;
        if (a | (s | 0) == 2)
          i[811] = 1;
        return;
      }
      function v(e) {
        e = e | 0;
        var a = 0, r = 0, i = 0, t = 0;
        t = f[75] | 0;
        a = f[74] | 0;
        while (true) {
          i = a + 2 | 0;
          if (a >>> 0 >= t >>> 0) {
            a = 9;
            break;
          }
          r = s[i >> 1] | 0;
          if (r << 16 >> 16 == e << 16 >> 16) {
            a = 10;
            break;
          }
          if (r << 16 >> 16 == 92) {
            r = a + 4 | 0;
            if ((s[r >> 1] | 0) == 13) {
              a = a + 6 | 0;
              a = (s[a >> 1] | 0) == 10 ? a : r;
            } else
              a = r;
          } else if (Z(r) | 0) {
            a = 9;
            break;
          } else
            a = i;
        }
        if ((a | 0) == 9) {
          f[74] = i;
          T();
        } else if ((a | 0) == 10)
          f[74] = i;
        return;
      }
      function A(e, a) {
        e = e | 0;
        a = a | 0;
        var r = 0, i = 0, t = 0, c = 0;
        r = f[74] | 0;
        i = s[r >> 1] | 0;
        c = (e | 0) == (a | 0);
        t = c ? 0 : e;
        c = c ? 0 : a;
        if (i << 16 >> 16 == 97) {
          f[74] = r + 4;
          r = w(1) | 0;
          e = f[74] | 0;
          if (W(r) | 0) {
            v(r);
            a = (f[74] | 0) + 2 | 0;
            f[74] = a;
          } else {
            q(r) | 0;
            a = f[74] | 0;
          }
          i = w(1) | 0;
          r = f[74] | 0;
        }
        if ((r | 0) != (e | 0))
          O(e, a, t, c);
        return i | 0;
      }
      function C() {
        var e = 0, a = 0, r = 0;
        r = f[75] | 0;
        a = f[74] | 0;
        e:
          while (true) {
            e = a + 2 | 0;
            if (a >>> 0 >= r >>> 0) {
              a = 6;
              break;
            }
            switch (s[e >> 1] | 0) {
              case 13:
              case 10: {
                a = 6;
                break e;
              }
              case 93: {
                a = 7;
                break e;
              }
              case 92: {
                e = a + 4 | 0;
                break;
              }
              default: {}
            }
            a = e;
          }
        if ((a | 0) == 6) {
          f[74] = e;
          T();
          e = 0;
        } else if ((a | 0) == 7) {
          f[74] = e;
          e = 93;
        }
        return e | 0;
      }
      function g() {
        var e = 0, a = 0, r = 0;
        e:
          while (true) {
            e = f[74] | 0;
            a = e + 2 | 0;
            f[74] = a;
            if (e >>> 0 >= (f[75] | 0) >>> 0) {
              r = 7;
              break;
            }
            switch (s[a >> 1] | 0) {
              case 13:
              case 10: {
                r = 7;
                break e;
              }
              case 47:
                break e;
              case 91: {
                C() | 0;
                break;
              }
              case 92: {
                f[74] = e + 4;
                break;
              }
              default: {}
            }
          }
        if ((r | 0) == 7)
          T();
        return;
      }
      function p(e) {
        e = e | 0;
        switch (s[e >> 1] | 0) {
          case 62: {
            e = (s[e + -2 >> 1] | 0) == 61;
            break;
          }
          case 41:
          case 59: {
            e = 1;
            break;
          }
          case 104: {
            e = $(e + -2 | 0, 218, 4) | 0;
            break;
          }
          case 121: {
            e = $(e + -2 | 0, 226, 6) | 0;
            break;
          }
          case 101: {
            e = $(e + -2 | 0, 238, 3) | 0;
            break;
          }
          default:
            e = 0;
        }
        return e | 0;
      }
      function y(e) {
        e = e | 0;
        var a = 0, r = 0, i = 0, t = 0, c = 0;
        t = (f[74] | 0) + 2 | 0;
        f[74] = t;
        r = f[75] | 0;
        while (true) {
          a = t + 2 | 0;
          if (t >>> 0 >= r >>> 0)
            break;
          i = s[a >> 1] | 0;
          if (!e ? Z(i) | 0 : 0)
            break;
          if (i << 16 >> 16 == 42 ? (s[t + 4 >> 1] | 0) == 47 : 0) {
            c = 8;
            break;
          }
          t = a;
        }
        if ((c | 0) == 8) {
          f[74] = a;
          a = t + 4 | 0;
        }
        f[74] = a;
        return;
      }
      function m(e, a, r) {
        e = e | 0;
        a = a | 0;
        r = r | 0;
        var s = 0, f = 0;
        e:
          do {
            if (!r)
              e = 0;
            else {
              while (true) {
                s = i[e >> 0] | 0;
                f = i[a >> 0] | 0;
                if (s << 24 >> 24 != f << 24 >> 24)
                  break;
                r = r + -1 | 0;
                if (!r) {
                  e = 0;
                  break e;
                } else {
                  e = e + 1 | 0;
                  a = a + 1 | 0;
                }
              }
              e = (s & 255) - (f & 255) | 0;
            }
          } while (0);
        return e | 0;
      }
      function I(e) {
        e = e | 0;
        e:
          do {
            switch (e << 16 >> 16) {
              case 38:
              case 37:
              case 33: {
                e = 1;
                break;
              }
              default:
                if ((e & -8) << 16 >> 16 == 40 | (e + -58 & 65535) < 6)
                  e = 1;
                else {
                  switch (e << 16 >> 16) {
                    case 91:
                    case 93:
                    case 94: {
                      e = 1;
                      break e;
                    }
                    default: {}
                  }
                  e = (e + -123 & 65535) < 4;
                }
            }
          } while (0);
        return e | 0;
      }
      function U(e) {
        e = e | 0;
        e:
          do {
            switch (e << 16 >> 16) {
              case 38:
              case 37:
              case 33:
                break;
              default:
                if (!((e + -58 & 65535) < 6 | (e + -40 & 65535) < 7 & e << 16 >> 16 != 41)) {
                  switch (e << 16 >> 16) {
                    case 91:
                    case 94:
                      break e;
                    default: {}
                  }
                  return e << 16 >> 16 != 125 & (e + -123 & 65535) < 4 | 0;
                }
            }
          } while (0);
        return 1;
      }
      function x(e) {
        e = e | 0;
        var a = 0;
        a = s[e >> 1] | 0;
        e:
          do {
            if ((a + -9 & 65535) >= 5) {
              switch (a << 16 >> 16) {
                case 160:
                case 32: {
                  a = 1;
                  break e;
                }
                default: {}
              }
              if (I(a) | 0)
                return a << 16 >> 16 != 46 | (G(e) | 0) | 0;
              else
                a = 0;
            } else
              a = 1;
          } while (0);
        return a | 0;
      }
      function S(e) {
        e = e | 0;
        var a = 0, r = 0, i = 0, t = 0;
        r = n;
        n = n + 16 | 0;
        i = r;
        f[i >> 2] = 0;
        f[68] = e;
        a = f[3] | 0;
        t = a + (e << 1) | 0;
        e = t + 2 | 0;
        s[t >> 1] = 0;
        f[i >> 2] = e;
        f[69] = e;
        f[61] = 0;
        f[65] = 0;
        f[63] = 0;
        f[62] = 0;
        f[67] = 0;
        f[64] = 0;
        n = r;
        return a | 0;
      }
      function O(e, a, r, s) {
        e = e | 0;
        a = a | 0;
        r = r | 0;
        s = s | 0;
        var t = 0, c = 0;
        t = f[69] | 0;
        f[69] = t + 20;
        c = f[67] | 0;
        f[((c | 0) == 0 ? 248 : c + 16 | 0) >> 2] = t;
        f[67] = t;
        f[t >> 2] = e;
        f[t + 4 >> 2] = a;
        f[t + 8 >> 2] = r;
        f[t + 12 >> 2] = s;
        f[t + 16 >> 2] = 0;
        i[811] = 1;
        return;
      }
      function $(e, a, r) {
        e = e | 0;
        a = a | 0;
        r = r | 0;
        var i = 0, s = 0;
        i = e + (0 - r << 1) | 0;
        s = i + 2 | 0;
        e = f[3] | 0;
        if (s >>> 0 >= e >>> 0 ? (m(s, a, r << 1) | 0) == 0 : 0)
          if ((s | 0) == (e | 0))
            e = 1;
          else
            e = x(i) | 0;
        else
          e = 0;
        return e | 0;
      }
      function j(e) {
        e = e | 0;
        switch (s[e >> 1] | 0) {
          case 107: {
            e = $(e + -2 | 0, 158, 4) | 0;
            break;
          }
          case 101: {
            if ((s[e + -2 >> 1] | 0) == 117)
              e = $(e + -4 | 0, 130, 6) | 0;
            else
              e = 0;
            break;
          }
          default:
            e = 0;
        }
        return e | 0;
      }
      function B(e, a) {
        e = e | 0;
        a = a | 0;
        var r = 0;
        r = f[3] | 0;
        if (r >>> 0 <= e >>> 0 ? (s[e >> 1] | 0) == a << 16 >> 16 : 0)
          if ((r | 0) == (e | 0))
            r = 1;
          else
            r = E(s[e + -2 >> 1] | 0) | 0;
        else
          r = 0;
        return r | 0;
      }
      function E(e) {
        e = e | 0;
        e:
          do {
            if ((e + -9 & 65535) < 5)
              e = 1;
            else {
              switch (e << 16 >> 16) {
                case 32:
                case 160: {
                  e = 1;
                  break e;
                }
                default: {}
              }
              e = e << 16 >> 16 != 46 & (I(e) | 0);
            }
          } while (0);
        return e | 0;
      }
      function P() {
        var e = 0, a = 0, r = 0;
        e = f[75] | 0;
        r = f[74] | 0;
        e:
          while (true) {
            a = r + 2 | 0;
            if (r >>> 0 >= e >>> 0)
              break;
            switch (s[a >> 1] | 0) {
              case 13:
              case 10:
                break e;
              default:
                r = a;
            }
          }
        f[74] = a;
        return;
      }
      function q(e) {
        e = e | 0;
        while (true) {
          if (V(e) | 0)
            break;
          if (I(e) | 0)
            break;
          e = (f[74] | 0) + 2 | 0;
          f[74] = e;
          e = s[e >> 1] | 0;
          if (!(e << 16 >> 16)) {
            e = 0;
            break;
          }
        }
        return e | 0;
      }
      function z() {
        var e = 0;
        e = f[(f[63] | 0) + 20 >> 2] | 0;
        switch (e | 0) {
          case 1: {
            e = -1;
            break;
          }
          case 2: {
            e = -2;
            break;
          }
          default:
            e = e - (f[3] | 0) >> 1;
        }
        return e | 0;
      }
      function D(e) {
        e = e | 0;
        if (!($(e, 204, 5) | 0) ? !($(e, 44, 3) | 0) : 0)
          e = $(e, 214, 2) | 0;
        else
          e = 1;
        return e | 0;
      }
      function F(e) {
        e = e | 0;
        switch (e << 16 >> 16) {
          case 160:
          case 32:
          case 12:
          case 11:
          case 9: {
            e = 1;
            break;
          }
          default:
            e = 0;
        }
        return e | 0;
      }
      function G(e) {
        e = e | 0;
        if ((s[e >> 1] | 0) == 46 ? (s[e + -2 >> 1] | 0) == 46 : 0)
          e = (s[e + -4 >> 1] | 0) == 46;
        else
          e = 0;
        return e | 0;
      }
      function H(e) {
        e = e | 0;
        if ((f[3] | 0) == (e | 0))
          e = 1;
        else
          e = x(e + -2 | 0) | 0;
        return e | 0;
      }
      function J() {
        var e = 0;
        e = f[(f[64] | 0) + 12 >> 2] | 0;
        if (!e)
          e = -1;
        else
          e = e - (f[3] | 0) >> 1;
        return e | 0;
      }
      function K() {
        var e = 0;
        e = f[(f[63] | 0) + 12 >> 2] | 0;
        if (!e)
          e = -1;
        else
          e = e - (f[3] | 0) >> 1;
        return e | 0;
      }
      function L() {
        var e = 0;
        e = f[(f[64] | 0) + 8 >> 2] | 0;
        if (!e)
          e = -1;
        else
          e = e - (f[3] | 0) >> 1;
        return e | 0;
      }
      function M() {
        var e = 0;
        e = f[(f[63] | 0) + 16 >> 2] | 0;
        if (!e)
          e = -1;
        else
          e = e - (f[3] | 0) >> 1;
        return e | 0;
      }
      function N() {
        var e = 0;
        e = f[(f[63] | 0) + 4 >> 2] | 0;
        if (!e)
          e = -1;
        else
          e = e - (f[3] | 0) >> 1;
        return e | 0;
      }
      function Q() {
        var e = 0;
        e = f[63] | 0;
        e = f[((e | 0) == 0 ? 244 : e + 32 | 0) >> 2] | 0;
        f[63] = e;
        return (e | 0) != 0 | 0;
      }
      function R() {
        var e = 0;
        e = f[64] | 0;
        e = f[((e | 0) == 0 ? 248 : e + 16 | 0) >> 2] | 0;
        f[64] = e;
        return (e | 0) != 0 | 0;
      }
      function T() {
        i[810] = 1;
        f[70] = (f[74] | 0) - (f[3] | 0) >> 1;
        f[74] = (f[75] | 0) + 2;
        return;
      }
      function V(e) {
        e = e | 0;
        return (e | 128) << 16 >> 16 == 160 | (e + -9 & 65535) < 5 | 0;
      }
      function W(e) {
        e = e | 0;
        return e << 16 >> 16 == 39 | e << 16 >> 16 == 34 | 0;
      }
      function X() {
        return (f[(f[63] | 0) + 8 >> 2] | 0) - (f[3] | 0) >> 1 | 0;
      }
      function Y() {
        return (f[(f[64] | 0) + 4 >> 2] | 0) - (f[3] | 0) >> 1 | 0;
      }
      function Z(e) {
        e = e | 0;
        return e << 16 >> 16 == 13 | e << 16 >> 16 == 10 | 0;
      }
      function _() {
        return (f[f[63] >> 2] | 0) - (f[3] | 0) >> 1 | 0;
      }
      function ee() {
        return (f[f[64] >> 2] | 0) - (f[3] | 0) >> 1 | 0;
      }
      function ae() {
        return t[(f[63] | 0) + 24 >> 0] | 0 | 0;
      }
      function re(e) {
        e = e | 0;
        f[3] = e;
        return;
      }
      function ie() {
        return f[(f[63] | 0) + 28 >> 2] | 0;
      }
      function se() {
        return (i[811] | 0) != 0 | 0;
      }
      function fe() {
        return (i[812] | 0) != 0 | 0;
      }
      function te() {
        return f[70] | 0;
      }
      function ce(e) {
        e = e | 0;
        n = e + 992 + 15 & -16;
        return 992;
      }
      return { su: ce, ai: M, e: te, ee: Y, ele: J, els: L, es: ee, f: fe, id: z, ie: N, ip: ae, is: _, it: ie, ms: se, p: b, re: R, ri: Q, sa: S, se: K, ses: re, ss: X };
    }(typeof self != "undefined" ? self : global, {}, a), r = e.su(i - (2 << 17));
  }
  const h = t.length + 1;
  e.ses(r), e.sa(h - 1), s(t, new Uint16Array(a, r, h)), e.p() || (n = e.e(), o());
  const w = [], d = [];
  for (;e.ri(); ) {
    const a = e.is(), r = e.ie(), i = e.ai(), s = e.id(), f = e.ss(), c = e.se(), n = e.it();
    let k;
    e.ip() && (k = b(s === -1 ? a : a + 1, t.charCodeAt(s === -1 ? a - 1 : a))), w.push({ t: n, n: k, s: a, e: r, ss: f, se: c, d: s, a: i });
  }
  for (;e.re(); ) {
    const a = e.es(), r = e.ee(), i = e.els(), s = e.ele(), f = t.charCodeAt(a), c = i >= 0 ? t.charCodeAt(i) : -1;
    d.push({ s: a, e: r, ls: i, le: s, n: f === 34 || f === 39 ? b(a + 1, f) : t.slice(a, r), ln: i < 0 ? undefined : c === 34 || c === 39 ? b(i + 1, c) : t.slice(i, s) });
  }
  return [w, d, !!e.f(), !!e.ms()];
}
function b(e, a) {
  n = e;
  let r = "", i = n;
  for (;; ) {
    n >= t.length && o();
    const e = t.charCodeAt(n);
    if (e === a)
      break;
    e === 92 ? (r += t.slice(i, n), r += k(), i = n) : (e === 8232 || e === 8233 || u(e) && o(), ++n);
  }
  return r += t.slice(i, n++), r;
}
function k() {
  let e = t.charCodeAt(++n);
  switch (++n, e) {
    case 110:
      return `
`;
    case 114:
      return "\r";
    case 120:
      return String.fromCharCode(l(2));
    case 117:
      return function() {
        const e = t.charCodeAt(n);
        let a;
        e === 123 ? (++n, a = l(t.indexOf("}", n) - n), ++n, a > 1114111 && o()) : a = l(4);
        return a <= 65535 ? String.fromCharCode(a) : (a -= 65536, String.fromCharCode(55296 + (a >> 10), 56320 + (1023 & a)));
      }();
    case 116:
      return "\t";
    case 98:
      return "\b";
    case 118:
      return "\v";
    case 102:
      return "\f";
    case 13:
      t.charCodeAt(n) === 10 && ++n;
    case 10:
      return "";
    case 56:
    case 57:
      o();
    default:
      if (e >= 48 && e <= 55) {
        let a = t.substr(n - 1, 3).match(/^[0-7]+/)[0], r = parseInt(a, 8);
        return r > 255 && (a = a.slice(0, -1), r = parseInt(a, 8)), n += a.length - 1, e = t.charCodeAt(n), a === "0" && e !== 56 && e !== 57 || o(), String.fromCharCode(r);
      }
      return u(e) ? "" : String.fromCharCode(e);
  }
}
function l(e) {
  const a = n;
  let r = 0, i = 0;
  for (let a = 0;a < e; ++a, ++n) {
    let e, s = t.charCodeAt(n);
    if (s !== 95) {
      if (s >= 97)
        e = s - 97 + 10;
      else if (s >= 65)
        e = s - 65 + 10;
      else {
        if (!(s >= 48 && s <= 57))
          break;
        e = s - 48;
      }
      if (e >= 16)
        break;
      i = s, r = 16 * r + e;
    } else
      i !== 95 && a !== 0 || o(), i = s;
  }
  return i !== 95 && n - a === e || o(), r;
}
function u(e) {
  return e === 13 || e === 10;
}
function o() {
  throw Object.assign(Error(`Parse error ${c}:${t.slice(0, n).split(`
`).length}:${n - t.lastIndexOf(`
`, n - 1)}`), { idx: n });
}

// runtime-map.ts
var runtimeImports = {
  react: "/runtime/react.js",
  "react/jsx-runtime": "/runtime/jsx-runtime.js",
  "react-dom": "/runtime/react-dom.js",
  "react-dom/client": "/runtime/react-dom-client.js",
  "@tanstack/react-query": "/runtime/react-query.js",
  "lucide-react": "/runtime/icons.js",
  "@chrona/web-ui": "/runtime/web-ui.js"
};
var importMap = JSON.stringify({ imports: runtimeImports });
var inlineReact = /__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE|reconcilerVersion/;
var pageCustomCssLimit = 64 * 1024;
var pageJavascriptLimit = 256 * 1024;

// extension-slots.ts
var additiveInlineSlots = [
  "chat.composer-footer",
  "chat.turn-footer",
  "chat.model-output-footer",
  "chat.floating-actions"
];
function resolveModalSlot(pages, slot) {
  const matches = pages?.filter((page) => page.match?.slot === slot);
  if (matches?.length === 2 && matches.every((p) => p.id === "preview") && matches.some((p) => p.module === "file-viewer")) {
    const unified = matches.find((p) => p.module === "files");
    if (unified)
      return unified;
  }
  return matches?.length === 1 ? matches[0] : undefined;
}

// pages.ts
import { isDeepStrictEqual } from "util";

// page-resources.ts
import { createHash } from "crypto";
import { mkdir, readFile, rename, rm, writeFile } from "fs/promises";
import { join } from "path";
var resourceDigest = string2().regex(/^[a-f0-9]{64}$/);
var vendorJavascriptFile = /^vendor-(?:0|[1-9]\d*)\.js$/;
var pageResources = strictObject({
  javascript: resourceDigest,
  css: resourceDigest.optional(),
  vendorCss: resourceDigest.optional(),
  vendorJavascript: record(string2().regex(vendorJavascriptFile), resourceDigest).optional()
});
var digest = (text) => createHash("sha256").update(text).digest("hex");
var vendorBundle = (vendors) => digest(JSON.stringify(Object.entries(vendors).sort(([a], [b]) => a.localeCompare(b))));
function createPageResources(dataDir) {
  const directory = join(dataDir, "page-resources");
  const path = (hash) => join(directory, hash);
  async function store(text) {
    const hash = digest(text), target = path(hash);
    if (await Bun.file(target).exists())
      return hash;
    const temporary = `${target}.${crypto.randomUUID()}`;
    try {
      await writeFile(temporary, text, { flag: "wx", mode: 384 });
      await rename(temporary, target);
    } finally {
      await rm(temporary, { force: true });
    }
    return hash;
  }
  const read = (hash) => readFile(path(hash), "utf8");
  async function map(input, resource) {
    const [javascript, css, vendorCss, vendorJavascript] = await Promise.all([
      resource(input.javascript),
      input.css === undefined ? undefined : resource(input.css),
      input.vendorCss === undefined ? undefined : resource(input.vendorCss),
      input.vendorJavascript && Promise.all(Object.entries(input.vendorJavascript).map(async ([name, value]) => [name, await resource(value)]))
    ]);
    return {
      javascript,
      ...css === undefined ? {} : { css },
      ...vendorCss === undefined ? {} : { vendorCss },
      ...vendorJavascript && { vendorJavascript: Object.fromEntries(vendorJavascript) }
    };
  }
  return {
    async store(input) {
      await mkdir(directory, { recursive: true });
      return map(input, store);
    },
    read,
    readAll: (resources) => map(resources, read)
  };
}
function shareVendorImports(javascript, vendors) {
  const bundle = vendorBundle(vendors);
  const [imports] = parse4(javascript);
  for (const { n, d, s, e } of imports.toReversed()) {
    const name = n?.startsWith("./") && n.slice(2);
    if (!name || !Object.hasOwn(vendors, name))
      continue;
    const url = `/api/web/page-vendors/${bundle}/${name}`;
    javascript = javascript.slice(0, s) + (d < 0 ? url : JSON.stringify(url)) + javascript.slice(e);
  }
  return javascript;
}

// pages.ts
var slug = string2().regex(/^[a-z][a-z0-9-]{0,40}$/);
var pageMatch = discriminatedUnion("slot", [
  object({
    slot: literal("files.open"),
    extensions: array(string2().regex(/^\.[a-z0-9_+-]{1,64}$/)).min(1).max(128),
    modes: array(_enum(["preview", "edit"])).min(1).max(2)
  }).strict(),
  object({ slot: literal("chat.commands"), command: slug, conversationAction: boolean2().optional() }).strict(),
  object({ slot: literal("chat.conversation-actions") }).strict(),
  object({ slot: literal("chat.markdown-code"), language: string2().regex(/^[a-z0-9_+-]{1,64}$/) }).strict(),
  object({ slot: literal("chat.tool-result"), tool: string2().regex(/^[a-zA-Z0-9_.:-]{1,200}$/) }).strict(),
  object({ slot: _enum(["chat.markdown-table", ...additiveInlineSlots, "workspace.sidebar", "files.workspace", "chat.file-preview", "apps.tab", "apps.home"]) }).strict()
]);
var pageTitle = string2().trim().min(1).max(80);
var pageDescription = string2().trim().min(1).max(160);
var pageTranslation = object({ title: pageTitle, description: pageDescription }).partial().strict();
var pageDefinition = object({
  id: slug,
  title: pageTitle,
  layout: _enum(["document", "workspace"]).default("document"),
  surface: _enum(["page", "modal", "inline"]).optional(),
  match: pageMatch.optional(),
  description: string2().trim().max(160).optional(),
  icon: slug.optional(),
  localizations: object({ en: pageTranslation.optional(), "zh-CN": pageTranslation.optional() }).strict().optional(),
  javascript: string2().min(1),
  css: string2().optional(),
  vendorCss: string2().optional(),
  vendorJavascript: record(string2().regex(vendorJavascriptFile), string2().min(1)).optional(),
  props: record(string2(), unknown()).default({}),
  tools: array(slug).refine((items) => new Set(items).size === items.length, "Duplicate tools").default([]),
  content: object({ tool: slug }).strict().optional(),
  transfer: object({ tool: slug }).strict().optional()
}).strict();
var storedPage = pageDefinition.extend({ module: slug, moduleId: string2().min(1), hash: string2().min(1), revision: string2().min(1), contracts: record(string2(), string2()), keyed: array(string2()), updatedAt: string2() }).strict();
var pageRecord = storedPage.omit({ javascript: true, css: true, vendorCss: true, vendorJavascript: true }).extend({ resources: pageResources });
var fail = (message, code = "invalid") => Object.assign(new Error(message), { code });
var stale = () => fail("\u9875\u9762\u6216\u5DE5\u5177\u5DF2\u53D8\u5316\uFF0C\u8BF7\u91CD\u65B0\u6253\u5F00\u9875\u9762", "conflict");
function contractShape(value, schema = true, properties = false) {
  if (Array.isArray(value))
    return value.map((item) => contractShape(item, schema));
  if (!value || typeof value !== "object")
    return value;
  return Object.fromEntries(Object.entries(value).filter(([key]) => !schema || !["description", "title", "examples", "$schema"].includes(key)).sort(([a], [b]) => a.localeCompare(b)).map(([key, child]) => [key, contractShape(child, properties || schema && ["items", "prefixItems", "allOf", "anyOf", "oneOf", "not", "if", "then", "else", "contains", "additionalProperties", "unevaluatedProperties", "propertyNames"].includes(key), schema && ["properties", "patternProperties", "$defs", "definitions", "dependentSchemas"].includes(key))]));
}
var fingerprint = (schema) => createHash2("sha256").update(JSON.stringify(contractShape(schema))).digest("hex");
async function readRuntimeExports(root) {
  return new Map(await Promise.all(Object.entries(runtimeImports).map(async ([specifier, path]) => {
    const [, exports] = parse4(await readFile2(join2(root, path), "utf8"));
    return [specifier, new Set(exports.map((item) => item.n))];
  })));
}
function importedNames(clause) {
  const tokens = clause.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n\r]*/g, " ").trim();
  const named = tokens.match(/\{([^}]*)\}/)?.[1]?.split(",").flatMap((binding) => {
    const name = binding.trim().split(/\s+/)[0];
    return name ? [name] : [];
  }) ?? [];
  if (/^import\s*[^\s{*]/.test(tokens))
    named.unshift("default");
  return named;
}
function pageErrors(input, runtime) {
  const parsed = pageDefinition.safeParse(input);
  if (!parsed.success)
    return parsed.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`);
  const { surface, match, javascript, css, vendorCss, vendorJavascript = {} } = parsed.data;
  const matchSurface = match?.slot === "apps.tab" || match?.slot === "apps.home" ? "page" : match?.slot === "chat.file-preview" || match?.slot === "chat.commands" || match?.slot === "chat.conversation-actions" ? "modal" : "inline";
  if (match ? (surface ?? "page") !== matchSurface : surface === "inline") {
    return ["\u7EC4\u4EF6\u5FC5\u987B\u58F0\u660E\u4E0E\u5448\u73B0\u7C7B\u578B\u5BF9\u5E94\u7684\u5339\u914D\u6761\u4EF6"];
  }
  if (Buffer.byteLength(javascript) > pageJavascriptLimit)
    return ["\u9875\u9762 JavaScript \u4E0D\u5F97\u8D85\u8FC7 256 KiB"];
  if (Buffer.byteLength(css ?? "") > pageCustomCssLimit)
    return ["\u6A21\u5757\u81EA\u5199 CSS \u4E0D\u5F97\u8D85\u8FC7 64 KiB"];
  if (vendorCss && /@(?:import|scope)\b/i.test(vendorCss))
    return ["\u7B2C\u4E09\u65B9 CSS \u987B\u5728 Web \u9650\u5B9A\u4F5C\u7528\u57DF\u524D\u5B8C\u6210\u6253\u5305"];
  const allowed = new Set([...Object.keys(runtimeImports), ...Object.keys(vendorJavascript).map((name) => `./${name}`)]);
  try {
    const transpiler = new Bun.Transpiler({ loader: "js" });
    for (const text of [javascript, ...Object.values(vendorJavascript)]) {
      if (inlineReact.test(text))
        return ["\u9875\u9762\u4E0D\u5F97\u5185\u8054 React \u6216 ReactDOM"];
      const source = transpiler.scan(text);
      const [imports] = parse4(text);
      if (text === javascript && !source.exports.includes("default") || source.imports.some((item) => !allowed.has(item.path)) || imports.some((item) => item.d !== -2 && (!item.n || !allowed.has(item.n))))
        return ["\u9875\u9762\u987B\u9ED8\u8BA4\u5BFC\u51FA React \u7EC4\u4EF6\uFF0C\u4E14\u53EA\u53EF\u5BFC\u5165\u5DF2\u767B\u8BB0\u4F9D\u8D56\u4E0E Chrona \u5171\u4EAB\u8FD0\u884C\u65F6"];
      for (const item of imports) {
        const exports = item.d === -1 && item.n && runtime?.get(item.n);
        if (!exports)
          continue;
        const names = importedNames(text.slice(item.ss, item.s - 1));
        const missing = names.filter((name) => !exports.has(name));
        if (missing.length)
          return [`${item.n} does not export ${missing.join(", ")}`];
      }
    }
  } catch (error) {
    console.error(JSON.stringify({ component: "web", event: "invalid_page_source", error: String(error) }));
    return ["\u9875\u9762 JavaScript \u65E0\u6548"];
  }
  return [];
}
function pageToolNames(page) {
  return [...new Set([...page.tools, ...page.content ? [page.content.tool] : [], ...page.transfer ? [page.transfer.tool] : []])];
}
function owner(caller, modules) {
  if (caller?.kind !== "module" || !caller.module || !caller.moduleId || !caller.hash)
    throw fail("\u53EA\u6709\u8EAB\u4EFD\u548C\u7248\u672C\u5B8C\u6574\u7684\u5E94\u7528\u53EF\u4EE5\u767B\u8BB0\u9875\u9762", "forbidden");
  if (!modules.some((item) => item.id === caller.moduleId && item.name === caller.module && item.status === "active" && item.activeHash === caller.hash))
    throw stale();
  return { module: caller.module, moduleId: caller.moduleId, hash: caller.hash };
}
function toolContracts(page, tools) {
  return Object.fromEntries(pageToolNames(page).map((name) => {
    const tool = tools.get(name);
    if (!tool || tool.moduleId !== page.moduleId)
      throw fail(`\u5E94\u7528\u6CA1\u6709\u53EF\u4F9B Web \u8C03\u7528\u7684\u5DE5\u5177 ${name}`, "conflict");
    const transfer = page.transfer?.tool === name;
    if (transfer ? tool.visibility?.length !== 1 || tool.visibility[0] !== "modules" || tool.agentCallable !== false : !tool.visibility?.includes("owner"))
      throw fail(`\u5E94\u7528\u6CA1\u6709\u53EF\u4F9B Web \u8C03\u7528\u7684\u5DE5\u5177 ${name}`, "conflict");
    const ref = tool.inputSchema.properties?.ref;
    if (page.content?.tool === name && (!ref || typeof ref !== "object" || !("type" in ref) || ref.type !== "string" || tool.inputSchema.required?.some((key) => key !== "ref")))
      throw fail(`\u5185\u5BB9\u5DE5\u5177 ${name} \u5FC5\u987B\u63A5\u53D7 {ref}\uFF0C\u4E0D\u80FD\u8981\u6C42\u5176\u4ED6\u53C2\u6570`, "conflict");
    if (transfer && (!ref || typeof ref !== "object" || !("type" in ref) || ref.type !== "string" || !tool.inputSchema.properties?.action || tool.inputSchema.required?.some((key) => key !== "ref" && key !== "action") || page.tools.includes(name) || page.content?.tool === name)) {
      throw fail(`File transfer tool ${name} must accept {action, ref} and be separate from browser-callable tools`, "conflict");
    }
    return [name, fingerprint(tool.inputSchema)];
  }));
}
function listTools(deps) {
  const cache = new Map;
  let inventory;
  return (module) => {
    if (!cache.has(module))
      cache.set(module, deps.toolInventory ? (inventory ??= deps.toolInventory()).then((items) => new Map(items.filter((item) => (item.label ?? (typeof item.target === "string" ? item.target : "")).startsWith(`${module}.`)).map((item) => [(item.label ?? (typeof item.target === "string" ? item.target : "")).slice(module.length + 1), item])), (error) => {
        console.error(JSON.stringify({ component: "web", event: "page_inventory_failed", error: String(error) }));
        return deps.tools(module);
      }) : deps.tools(module));
    return cache.get(module);
  };
}
function createPages(deps) {
  const file = join2(deps.dataDir, "pages-v5.json");
  const resources = createPageResources(deps.dataDir);
  let loaded, pending = Promise.resolve(), readers = Promise.resolve();
  let runtime;
  async function loadFromDisk() {
    for (const version of [5, 4, 3]) {
      let contents;
      try {
        contents = await readFile2(join2(deps.dataDir, `pages-v${version}.json`), "utf8");
      } catch (error) {
        if (error.code === "ENOENT")
          continue;
        throw error;
      }
      const saved = strictObject({ pages: unknown().array() }).parse(JSON.parse(contents));
      if (version === 5)
        return saved.pages.map((page) => pageRecord.parse(page));
      const pages = await Promise.all(saved.pages.filter((page) => !page || typeof page !== "object" || !("purpose" in page) || page.purpose !== "settings").map(async (page) => {
        const { javascript, css, vendorCss, vendorJavascript, ...metadata } = storedPage.parse(page);
        return { ...metadata, resources: await resources.store({ javascript, css, vendorCss, vendorJavascript }) };
      }));
      await save(pages);
      return pages;
    }
    return [];
  }
  function load() {
    return loaded ??= loadFromDisk().catch((error) => {
      loaded = undefined;
      throw error;
    });
  }
  async function save(pages) {
    await mkdir2(deps.dataDir, { recursive: true });
    await writeFile2(`${file}.tmp`, JSON.stringify({ pages }), { mode: 384 });
    await rename2(`${file}.tmp`, file);
    loaded = Promise.resolve(pages);
  }
  function read(work) {
    const result = pending.then(work);
    readers = Promise.allSettled([readers, result]).then(() => {
      return;
    });
    return result;
  }
  function exclusive(work) {
    const result = Promise.allSettled([pending, readers]).then(work);
    pending = result.then(() => {
      return;
    }, (error) => {
      console.error(JSON.stringify({ component: "web", event: "page_mutation_failed", error: String(error) }));
    });
    readers = Promise.resolve();
    return result;
  }
  async function modules() {
    return array(object({ id: string2(), name: string2(), status: string2(), activeHash: string2().nullable() })).parse(await deps.modules());
  }
  async function validate(page, states, tools = deps.tools) {
    if (!states.some((item) => item.id === page.moduleId && item.name === page.module && item.status === "active" && item.activeHash === page.hash))
      throw stale();
    const current = await tools(page.module);
    if (JSON.stringify(toolContracts(page, current)) !== JSON.stringify(page.contracts))
      throw stale();
    return current;
  }
  async function register(args, caller) {
    const identity = owner(caller, await modules());
    const exports = deps.moduleDir ? await (runtime ??= readRuntimeExports(deps.moduleDir).catch((error) => {
      runtime = undefined;
      throw error;
    })) : undefined;
    const errors = pageErrors(args, exports);
    if (errors.length)
      throw fail(errors.join("\uFF1B"));
    const definition = pageDefinition.parse(args), current = await deps.tools(identity.module);
    const contracts = toolContracts({ ...definition, ...identity }, current);
    const all = await load(), others = all.filter((page) => !(page.moduleId === identity.moduleId && page.hash === identity.hash && page.id === definition.id));
    const sameVersion = others.filter((page) => page.moduleId === identity.moduleId && page.hash === identity.hash);
    if (sameVersion.length >= 20)
      throw fail("\u6BCF\u4E2A\u5E94\u7528\u7248\u672C\u6700\u591A 20 \u4E2A\u9875\u9762");
    const { javascript, css, vendorCss, vendorJavascript, ...metadata } = definition;
    const existing = all.find((page) => page.moduleId === identity.moduleId && page.hash === identity.hash && page.id === definition.id);
    const next = {
      ...metadata,
      ...identity,
      contracts,
      resources: await resources.store({ javascript, css, vendorCss, vendorJavascript }),
      keyed: pageToolNames(definition).filter((name) => Object.hasOwn(current.get(name).inputSchema.properties ?? {}, "request-key"))
    };
    owner(caller, await modules());
    if (existing && isDeepStrictEqual(existing, { ...next, revision: existing.revision, updatedAt: existing.updatedAt })) {
      return { id: existing.id, revision: existing.revision };
    }
    const page = { ...next, revision: crypto.randomUUID(), updatedAt: (deps.now?.() ?? new Date).toISOString() };
    await save([...others, page]);
    return { id: page.id, revision: page.revision };
  }
  async function activePage(module, id) {
    const states = await modules(), registered = await load();
    const active = states.find((item) => item.name === module && item.status === "active");
    const page = registered.find((page) => page.module === module && page.moduleId === active?.id && page.hash === active.activeHash && page.id === id);
    if (!page) {
      if (registered.some((page) => page.module === module && page.moduleId === states.find((item) => item.name === module)?.id && page.id === id))
        throw stale();
      return null;
    }
    await validate(page, states);
    return page;
  }
  return {
    tool(name, args, caller) {
      return exclusive(async () => {
        if (name === "catalog")
          return describeCatalog({ sdk: args.sdk === true, moduleDir: deps.moduleDir });
        if (name === "page-set")
          return register(args, caller);
        const identity = owner(caller, await modules());
        const own = (page) => page.moduleId === identity.moduleId && page.hash === identity.hash;
        if (name === "page-remove") {
          const all = await load(), next = all.filter((page) => !(own(page) && page.id === args.id));
          if (next.length !== all.length)
            await save(next);
          return { removed: next.length !== all.length };
        }
        if (name === "pages")
          return { items: (await load()).filter(own).map(({ id, title, description, icon, updatedAt }) => ({ id, title, description, icon, updatedAt })) };
        throw fail(`Unknown tool ${name}`, "not_found");
      });
    },
    missing(app, ids) {
      return read(async () => {
        const registered = await load();
        return ids.filter((id) => !registered.some((page) => page.id === id && page.moduleId === app.id && page.hash === app.activeHash));
      });
    },
    list(withRevision = false, surface = "page", slot) {
      return read(async () => {
        const states = await modules(), tools = listTools(deps);
        const candidates = (await load()).filter((page) => (page.surface ?? "page") === surface && (!slot || page.match?.slot === slot));
        const results = await Promise.allSettled(candidates.map(async (page) => {
          let current;
          try {
            current = await validate(page, states, tools);
          } catch (error) {
            if (error.code === "conflict")
              return null;
            throw error;
          }
          const { resources: { css, vendorCss, vendorJavascript }, contracts, ...metadata } = page;
          if (withRevision)
            return { ...metadata, reads: page.tools.filter((name) => current.get(name)?.readOnly && !page.keyed.includes(name)), hasStyle: Boolean(css || vendorCss), ...vendorJavascript && Object.keys(vendorJavascript).length ? { hasVendorJavascript: true } : {} };
          const { module, moduleId, id, title, description, localizations, icon, match, revision } = page;
          return {
            module,
            moduleId,
            id,
            title,
            ...description ? { description } : {},
            ...localizations ? { localizations } : {},
            ...icon ? { icon } : {},
            ...match?.slot === "apps.tab" || match?.slot === "apps.home" ? { match, revision } : {}
          };
        }));
        return results.flatMap((result) => {
          if (result.status === "rejected")
            throw result.reason;
          return result.value ? [result.value] : [];
        });
      });
    },
    get(module, id) {
      return read(async () => {
        const page = await activePage(module, id);
        if (!page)
          return null;
        const { resources: assets, ...metadata } = page;
        return { ...metadata, ...await resources.readAll(assets) };
      });
    },
    getActive(module, id) {
      return read(() => activePage(module, id));
    },
    binding(module, id, revision) {
      return read(async () => {
        const page = await activePage(module, id);
        return page?.revision === revision ? page : null;
      });
    },
    vendor(bundle, name) {
      return read(async () => {
        const states = await modules(), tools = listTools(deps);
        for (const page of await load()) {
          const vendors = page.resources.vendorJavascript;
          if (!vendors || !Object.hasOwn(vendors, name) || vendorBundle(vendors) !== bundle)
            continue;
          try {
            await validate(page, states, tools);
          } catch (error) {
            if (error.code === "conflict")
              continue;
            throw error;
          }
          return { javascript: await resources.read(vendors[name]), vendors };
        }
        return null;
      });
    },
    readResource: resources.read
  };
}
async function describeCatalog(options = {}) {
  const base = { runtime: "react", components: ["PageShell", "PageHeader", "FilterBar", "PageGrid", "SectionPanel", "SectionCard", "StatusBanner", "ItemRow", "RowActionMenu", "BoundedList", "SettingsForm", "SettingRow", "StickyFormBar", "SplitWorkspace", "DecisionCard", "DataTable", "StatCard", "SettingsSection", "FieldGroup", "Button", "Input", "Textarea", "Select", "FilterablePicker", "Dialog", "AlertDialog", "Sheet", "Tabs", "Badge", "Markdown", "ScrollArea", "ScrollList", "useSelectionMotion", "FileTypeIcon", "CheckControl", "Disclosure", "Progress", "ContextMeter", "InputGroup", "InputGroupAddon", "InputGroupButton", "InputGroupTextarea", "Attachment", "AttachmentGroup", "Trace", "CodeBlock", "Questionnaire", "ConversationKit"], rules: [
    "Compose slot components first (PageHeader + FilterBar + SectionPanel + ItemRow / BoundedList / SettingsForm / SplitWorkspace) and add module-scoped layout CSS as needed. Custom CSS in buildChronaPage is capped at 64 KiB. Prefer semantic color tokens for themed elements. Shared overlays inherit the module container.",
    'Import { buildChronaPage } from "@chrona/web-ui/build-page" in build.ts to bundle a default React component wrapped with defineChronaPage. Import UI and data hooks from "@chrona/web-ui". The browser import map supplies React, React DOM, Query and icons.',
    "author.template variant:page supplies complete locked sources and workspace shims (.chrona/, bunfig.toml, tsconfig.json) and writes dist/page.js and optional dist/page.css with bun run build.",
    "Keep list rows compact (ItemRow: max 1 inline primary button + RowActionMenu \u22EF for secondary/destructive actions), cap feeds with BoundedList, and collapse healthy/empty states to a single-line StatusBanner.",
    "Declare register: true and call web.page-set from on('register', ...). Repeat identical registrations safely. Keep initialization and business writes in separate handlers.",
    "Register page-set {id,title,description?,localizations?,icon?,layout,surface?,match?,javascript,css?,vendorCss?,vendorJavascript?,props?,tools?,content?,transfer?} from the active version. Set localizations.en and localizations.zh-CN with optional title and description overrides for launchers. Use the module settings tool for management settings, and verify both themes, both languages, and 1440\xD7900, 1024\xD7768 and 390\xD7844 viewports.",
    "Register surface:inline with match.slot workspace.sidebar for an optional workspace panel. Read host.props.input for the selected context.",
    "Use match: { slot: 'apps.tab' } with the default or explicit page surface to contribute a tab at /apps?tab=<module>/<id>. The embedded page receives its registered props and host.props.embedded = true and remains available at /p/<module>/<id>. In apps.home or apps.tab, set props.showAppStatus to true to receive localized props.appStatuses entries {name,id,hash,label,problem} when available.",
    "To report one degraded capability for ten minutes, declare web.publish and send topic app.health with payload {state:'degraded', capability:'sync', reason:'disconnected'}. Use a lowercase slug and reason unconfigured, disconnected, unavailable or failed. Clear with {state:'clear'}. Reporting does not change kernel policy.",
    "Use useModuleRoute for standalone subroutes and useModuleTranslation for a module dictionary. Declare transfer: { tool } to upload and read module files via the authenticated page endpoint.",
    "Register Chat actions as surface:modal with match {slot:'chat.commands',command:'weekly',conversationAction:true} or {slot:'chat.conversation-actions'}. The action may offer plain text for user review with host.offerDraftText.",
    "Use surface:inline with match.slot files.open, extensions (lowercase dot suffixes) and modes (preview or edit) for selectable file handlers. Files registers files.workspace as an inline tree and file tab surface for Chat. chat.file-preview is a legacy modal. Use surface:inline for Chat Markdown code, tool results, Markdown tables, composer footer, turn footer, model output footer and floating actions. See docs/web-executable-components.md for exact slot IDs, payloads and fallback behavior."
  ] };
  if (!options.sdk)
    return base;
  const root = options.moduleDir ?? import.meta.dirname;
  const [buildPageJs, buildPageDts, webUiDts] = await Promise.all([
    readFile2(join2(root, "sdk/build-page.js"), "utf8"),
    readFile2(join2(root, "sdk/build-page.d.ts"), "utf8"),
    readFile2(join2(root, "sdk/web-ui.d.ts"), "utf8")
  ]);
  return { ...base, sdk: { buildPageJs, buildPageDts, webUiDts, runtimeImports: { ...runtimeImports } } };
}

// page-transfer.ts
var offer = strictObject({ port: number2().int().min(1).max(65535), token: string2().regex(/^[0-9a-f]{64}$/) });
var filename = string2().min(1).max(200).refine((value) => !/[\/\\\p{Cc}]/u.test(value));
var media = /^[\w.+-]+\/[\w.+-]+$/;
var inlineMedia = /^(?:image\/(?:png|jpeg|gif|webp)|text\/plain(?:; charset=utf-8)?)$/i;
var code = (status, value) => Response.json({ code: value }, { status });
async function transferPageFile(request, module, grant) {
  const url = new URL(request.url), ref = url.searchParams.get("ref") ?? "";
  if (!ref.startsWith(`${module}/`) || ref.length > 4096 || /[\\\p{Cc}]/u.test(ref) || ref.split("/").some((part) => !part || part === "." || part === "..")) {
    return code(400, "invalid");
  }
  const upload = request.method === "POST";
  const name = upload ? filename.safeParse(url.searchParams.get("name")) : undefined;
  const mime = request.headers.get("content-type") ?? "application/octet-stream";
  if (upload && (!name?.success || mime.length > 100 || !media.test(mime) || !request.body))
    return code(400, "invalid");
  const args = upload ? { action: "write", ref, name: name.data, mime } : { action: "read", ref };
  const parsed = offer.safeParse(await grant(args));
  if (!parsed.success)
    throw new Error("File transfer tool returned an invalid grant");
  const { port, token } = parsed.data;
  const headers = new Headers({ authorization: `Bearer ${token}` });
  const range = request.headers.get("range");
  if (!upload && range && /^bytes=(?:\d+-\d*|-\d+)$/.test(range) && range.length <= 80)
    headers.set("range", range);
  const length = request.headers.get("content-length");
  if (upload && length !== null)
    headers.set("content-length", length);
  const result = await fetch(`http://127.0.0.1:${port}/file`, {
    method: request.method,
    headers,
    body: request.body,
    redirect: "error",
    proxy: "",
    signal: request.signal
  });
  const output = new Headers({ "cache-control": "private, no-store", "x-content-type-options": "nosniff", "content-security-policy": "sandbox; default-src 'none'" });
  const type = result.headers.get("content-type") ?? "application/octet-stream";
  if (upload || !result.ok) {
    if (!/^application\/json\b/.test(type)) {
      await result.body?.cancel();
      if (result.status === 413)
        return code(413, "too_large");
      return code(result.ok ? 502 : result.status, "file_transfer_failed");
    }
    output.set("content-type", "application/json");
  } else {
    const inline = !url.searchParams.has("download") && inlineMedia.test(type);
    output.set("content-type", inline ? type : "application/octet-stream");
    if (!inline) {
      const disposition = result.headers.get("content-disposition");
      output.set("content-disposition", disposition?.startsWith("attachment;") ? disposition : "attachment");
    }
    for (const header of ["content-length", "content-range", "accept-ranges"]) {
      const value = result.headers.get(header);
      if (value !== null)
        output.set(header, value);
    }
  }
  return new Response(result.body, { status: result.status, headers: output });
}

// today.ts
import { readItems } from "chrona";
function problems(apps) {
  const facts = apps.map((app) => app.health).sort((a, b) => a.moduleId < b.moduleId ? -1 : a.moduleId > b.moduleId ? 1 : 0);
  return facts.filter((item) => item.open).map((item) => ({
    module: item.module,
    moduleId: item.moduleId,
    incidentStatus: item.incident?.status === "recovered" ? null : item.incident?.status ?? null,
    contractFailures: item.contractFailureCount,
    nextAction: item.nextAction,
    since: item.incident?.lastAt ?? null
  })).sort((a, b) => (b.since ?? "").localeCompare(a.since ?? "")).slice(0, 20);
}
async function optionalSource(call, target, args) {
  try {
    return await call(target, args);
  } catch (error) {
    if (error?.code !== "not_found") {
      console.error(JSON.stringify({ component: "web", event: "today_source_failed", target, error: String(error) }));
    }
    return null;
  }
}
async function todayView(call, sessionsView, includeRuntime = true) {
  const inventory = readItems(call, "modules.list", { detail: true });
  const activeApps = inventory.then((apps) => new Set(apps.filter((app) => app.status === "active" && app.activeHash).map((app) => app.name)));
  function readOptional(target, args) {
    return activeApps.then((active) => active.has(target.split(".")[0]) ? optionalSource(call, target, args) : null);
  }
  const [runtime, approvals, notifications, sessions, apps, notificationStatus, schedule, issues] = await Promise.all([
    includeRuntime ? call("activity.runtime") : null,
    readItems(call, "approvals.list"),
    readOptional("notify.list", { limit: 20 }),
    sessionsView().then((items) => items.slice(0, 20)),
    inventory,
    includeRuntime ? readOptional("notify.counts") : null,
    readOptional("remind.list", { upcoming: true }),
    readOptional("notify.list", { failedOnly: true, limit: 20 })
  ]);
  const updates = new Map((notifications?.items ?? []).map((row) => [row.id, row]));
  for (const row of issues?.items ?? []) {
    if (row.status === "failed" || row.status === "uncertain")
      updates.set(row.id, row);
  }
  const { at, ...health } = runtime ?? { at: new Date().toISOString() };
  return {
    generatedAt: at,
    approvals,
    upcoming: (schedule?.reminders ?? []).map((row) => ({ label: row.label || row.text, at: row.nextAt })),
    scheduleAvailable: !!schedule,
    notificationsAvailable: !!notifications,
    updates: [...updates.values()].map(({ format: _format, ...item }) => item),
    apps: apps.map(({ id, name, description, status, builtin, activeHash, origin, capabilities }) => ({ id, name, description, status, builtin, activeHash, origin, capabilities })),
    problems: problems(apps),
    sessions,
    ...runtime ? { health: { ...health, queuedNotifications: notificationStatus?.queued ?? 0, failedNotifications: notificationStatus?.failed ?? 0 } } : {}
  };
}

// settings.ts
import { readItems as readItems2 } from "chrona";
var invalid = () => Object.assign(new Error("\u8BBE\u7F6E\u53C2\u6570\u65E0\u6548"), { code: "invalid" });
var object2 = (value) => !!value && typeof value === "object" && !Array.isArray(value);
var wakePatch = (value) => object2(value) && Object.keys(value).length === 1 && typeof value.minIntervalMs === "number" && Number.isInteger(value.minIntervalMs) && value.minIntervalMs >= 1000 && value.minIntervalMs <= 86400000;
var hardCaps = new Set(["maxCallsPerEvent", "maxOutputTokens", "dailyCalls", "eventTimeoutMs", "moduleDailyCalls"]);
async function settingsView2(call) {
  const kernel = await call("settings.get");
  const usage = { items: await readItems2(call, "activity.usage", { limit: 100 }) };
  return { settings: { timezone: kernel.timezone, runTimeoutMinutes: kernel.runTimeoutMinutes, moduleModel: kernel.moduleModel, wake: kernel.wake, modelUsage: usage.items } };
}
async function updateSettings(call, body) {
  if (!object2(body) || Object.entries(body).some(([key, value]) => key === "timezone" ? typeof value !== "string" : key === "runTimeoutMinutes" ? value !== null && (typeof value !== "number" || !Number.isInteger(value) || value < 1 || value > 525600) : key === "wake" ? !wakePatch(value) : key === "moduleModel" ? value !== null && (!object2(value) || Object.keys(value).some((field) => !hardCaps.has(field))) : true))
    throw invalid();
  if (Object.keys(body).length)
    await call("settings.update", body);
  return settingsView2(call);
}

// app-overview.ts
import { readItems as readItems3 } from "chrona";
var kernelDescriptions = {
  agent: "Agent Providers \u4E0E\u53D7\u6CBB\u7406\u7684\u6267\u884C\u3002",
  approvals: "\u6388\u6743\u8BF7\u6C42\u4E0E\u5BA1\u6279\u8BB0\u5F55\u3002",
  modules: "\u5DF2\u5B89\u88C5\u6A21\u5757\u3001\u53EF\u53D1\u73B0\u7684\u5DE5\u5177\u5408\u540C\u3001\u8BCA\u65AD\u4E0E\u53D7\u6CBB\u7406\u7684\u751F\u547D\u5468\u671F\u3002",
  settings: "\u5185\u6838\u8FD0\u884C\u8BBE\u7F6E\u4E0E\u6388\u6743\u89C4\u5219\u3002",
  secrets: "\u51ED\u636E\u7684\u53D7\u63A7\u5B58\u53D6\u4E0E\u6388\u6743\u3002",
  activity: "\u5185\u6838\u8FD0\u884C\u4E8B\u5B9E\u4E0E\u6D88\u8D39\u786E\u8BA4\u3002",
  timers: "\u5E94\u7528\u6301\u4E45\u5524\u9192\u4E0E\u9884\u7B97\u3002"
};
function kernelEntries(tools) {
  return Object.entries(kernelDescriptions).flatMap(([name, description]) => {
    const contracts = tools.filter((tool) => tool.moduleId === undefined && (tool.label ?? (typeof tool.target === "string" ? tool.target : "")).startsWith(`${name}.`));
    return contracts.length ? [{ name, origin: "kernel", description, tools: contracts }] : [];
  });
}
function notFound(module) {
  return Object.assign(new Error(`Module ${module} not found`), { code: "not_found" });
}
async function systemApps(call, module) {
  const entries = kernelEntries(await readItems3(call, "modules.tools", { detail: true }));
  if (module === undefined)
    return entries;
  const entry = entries.find((item) => item.name === module);
  if (!entry)
    throw notFound(module);
  return entry;
}
async function recentActivity(call, tools, module) {
  if (!tools.some((tool) => (tool.label ?? (typeof tool.target === "string" ? tool.target : "")) === "notify.activity"))
    return null;
  return (await call("notify.activity", { module, limit: 30 })).items;
}
async function appOverview(call, module, summary = false) {
  const tools = await readItems3(call, "modules.tools", { detail: true });
  const system = kernelEntries(tools).find((item) => item.name === module);
  if (system)
    return summary ? { description: system.description } : { kind: "system", ...system, activity: await recentActivity(call, tools, module) };
  const apps = await readItems3(call, "modules.list", { detail: true });
  const app = apps.find((item) => item.id === module || item.name === module);
  if (!app)
    throw notFound(module);
  if (summary)
    return { app };
  const [diagnostics, activity] = await Promise.all([
    readItems3(call, "modules.health", { moduleId: app.id, detail: true }),
    recentActivity(call, tools, app.name)
  ]);
  return {
    kind: "app",
    app,
    tools: tools.filter((tool) => tool.moduleId === app.id && (tool.label ?? (typeof tool.target === "string" ? tool.target : "")).startsWith(`${app.name}.`)),
    diagnostics: diagnostics.find((item) => item.moduleId === app.id) ?? null,
    activity
  };
}

// attachments.ts
var MAX_ATTACHMENT_BYTES = 20 * 1024 * 1024;
var invalid2 = (message) => Object.assign(new Error(message), { code: "invalid" });
function decodeBase64(value, limit = MAX_ATTACHMENT_BYTES) {
  if (typeof value !== "string" || value.length > Math.ceil(limit / 3) * 4 || value.length % 4 !== 0 || !/^[A-Za-z0-9+/]*={0,2}$/.test(value))
    throw invalid2("\u9644\u4EF6 base64 \u65E0\u6548\u6216\u8FC7\u5927");
  const bytes = Buffer.from(value, "base64");
  if (bytes.length > limit || bytes.toString("base64") !== value)
    throw invalid2("\u9644\u4EF6 base64 \u65E0\u6548\u6216\u8FC7\u5927");
  return bytes;
}

// node_modules/hono/dist/http-exception.js
var HTTPException = class extends Error {
  res;
  status;
  constructor(status = 500, options) {
    super(options?.message, { cause: options?.cause });
    this.res = options?.res;
    this.status = status;
  }
  getResponse() {
    if (this.res)
      return new Response(this.res.body, {
        status: this.status,
        headers: this.res.headers
      });
    return new Response(this.message, { status: this.status });
  }
};

// node_modules/hono/dist/request/constants.js
var GET_MATCH_RESULT = Symbol();

// node_modules/hono/dist/utils/buffer.js
var bufferToFormData = (arrayBuffer, contentType) => {
  return new Response(arrayBuffer, { headers: { "Content-Type": contentType.replace(/^[^;]+/, (mediaType) => mediaType.toLowerCase()) } }).formData();
};

// node_modules/hono/dist/utils/body.js
var MAX_NESTED_OBJECTS = 1e4;
var isRawRequest = (request) => ("headers" in request);
var parseBody = async (request, options = Object.create(null)) => {
  const { all = false, dot = false } = options;
  const mediaType = (isRawRequest(request) ? request.headers : request.raw.headers).get("Content-Type")?.split(";")[0].trim().toLowerCase();
  if (mediaType === "multipart/form-data" || mediaType === "application/x-www-form-urlencoded")
    return parseFormData(request, {
      all,
      dot
    });
  return {};
};
async function parseFormData(request, options) {
  if (!isRawRequest(request) && request.bodyCache.formData)
    return convertFormDataToBodyData(await request.bodyCache.formData, options);
  const headers = isRawRequest(request) ? request.headers : request.raw.headers;
  const arrayBuffer = await request.arrayBuffer();
  const formDataPromise = bufferToFormData(arrayBuffer, headers.get("Content-Type") || "");
  if (!isRawRequest(request))
    request.bodyCache.formData = formDataPromise;
  const formData = await formDataPromise;
  if (formData)
    return convertFormDataToBodyData(formData, options);
  return {};
}
function convertFormDataToBodyData(formData, options) {
  const form = Object.create(null);
  const nestingState = { count: 0 };
  formData.forEach((value, key) => {
    if (!(options.all || key.endsWith("[]")))
      form[key] = value;
    else
      handleParsingAllValues(form, key, value);
  });
  if (options.dot)
    Object.entries(form).forEach(([key, value]) => {
      if (key.includes(".")) {
        handleParsingNestedValues(form, key, value, nestingState);
        delete form[key];
      }
    });
  return form;
}
var handleParsingAllValues = (form, key, value) => {
  if (form[key] !== undefined) {
    if (Array.isArray(form[key]))
      form[key].push(value);
    else
      form[key] = [form[key], value];
  } else if (!key.endsWith("[]"))
    form[key] = value;
  else
    form[key] = [value];
};
var handleParsingNestedValues = (form, key, value, state) => {
  if (/(?:^|\.)__proto__\./.test(key))
    return;
  let nestedForm = form;
  const keys = key.split(".", 34);
  if (keys.length > 33)
    throwNestingLimitExceeded();
  keys.forEach((key, index) => {
    if (index === keys.length - 1)
      nestedForm[key] = value;
    else {
      if (!nestedForm[key] || typeof nestedForm[key] !== "object" || Array.isArray(nestedForm[key]) || nestedForm[key] instanceof File) {
        if (state.count++ >= MAX_NESTED_OBJECTS)
          throwNestingLimitExceeded();
        nestedForm[key] = Object.create(null);
      }
      nestedForm = nestedForm[key];
    }
  });
};
var throwNestingLimitExceeded = () => {
  throw new Error("Nesting limit exceeded");
};

// node_modules/hono/dist/utils/url.js
var splitPath = (path) => {
  const paths = path.split("/");
  if (paths[0] === "")
    paths.shift();
  return paths;
};
var splitRoutingPath = (routePath) => {
  const { groups, path } = extractGroupsFromPath(routePath);
  const paths = splitPath(path);
  return replaceGroupMarks(paths, groups);
};
var extractGroupsFromPath = (path) => {
  const groups = [];
  path = path.replace(/\{[^}]+\}/g, (match, index) => {
    const mark = `@${index}`;
    groups.push([mark, match]);
    return mark;
  });
  return {
    groups,
    path
  };
};
var replaceGroupMarks = (paths, groups) => {
  for (let i = groups.length - 1;i >= 0; i--) {
    const [mark] = groups[i];
    for (let j = paths.length - 1;j >= 0; j--)
      if (paths[j].includes(mark)) {
        paths[j] = paths[j].replace(mark, groups[i][1]);
        break;
      }
  }
  return paths;
};
var patternCache = {};
var getPattern = (label, next) => {
  if (label === "*")
    return "*";
  const match = label.match(/^\:([^\{\}]+)(?:\{(.+)\})?$/);
  if (match) {
    const cacheKey = `${label}#${next}`;
    if (!patternCache[cacheKey]) {
      if (match[2])
        patternCache[cacheKey] = next && next[0] !== ":" && next[0] !== "*" ? [
          cacheKey,
          match[1],
          new RegExp(`^${match[2]}(?=/${next})`)
        ] : [
          label,
          match[1],
          new RegExp(`^${match[2]}$`)
        ];
      else
        patternCache[cacheKey] = [
          label,
          match[1],
          true
        ];
    }
    return patternCache[cacheKey];
  }
  return null;
};
var tryDecode = (str, decoder) => {
  try {
    return decoder(str);
  } catch {
    return str.replace(/(?:%[0-9A-Fa-f]{2})+/g, (match) => {
      try {
        return decoder(match);
      } catch {
        return match;
      }
    });
  }
};
var decodeURIWithPreservedPercent = (value) => decodeURI(value.includes("%25") ? value.replace(/%25/g, "%2525") : value);
var getPath = (request) => {
  const url = request.url;
  const start = url.indexOf("/", url.indexOf(":") + 4);
  let i = start;
  for (;i < url.length; i++) {
    const charCode = url.charCodeAt(i);
    if (charCode === 37) {
      const queryIndex = url.indexOf("?", i);
      const hashIndex = url.indexOf("#", i);
      const end = queryIndex === -1 ? hashIndex === -1 ? undefined : hashIndex : hashIndex === -1 ? queryIndex : Math.min(queryIndex, hashIndex);
      const path = url.slice(start, end);
      const decoded = tryDecode(path, decodeURIWithPreservedPercent);
      if (/%(?![0-9A-Fa-f]{2})/.test(path)) {
        const rewritten = new URL("http://localhost");
        rewritten.pathname = decoded.replace(/[\\\t\n\r]/g, encodeURIComponent);
        if (tryDecode(rewritten.pathname, decodeURIWithPreservedPercent) !== decoded)
          return tryDecode(path.replace(/%(?![0-9A-Fa-f]{2})/g, "%25"), decodeURIWithPreservedPercent);
      }
      return decoded;
    } else if (charCode === 63 || charCode === 35)
      break;
  }
  return url.slice(start, i);
};
var getPathNoStrict = (request) => {
  const result = getPath(request);
  return result.length > 1 && result.at(-1) === "/" ? result.slice(0, -1) : result;
};
var mergePath = (base, sub, ...rest) => {
  if (rest.length)
    sub = mergePath(sub, ...rest);
  return `${base?.[0] === "/" ? "" : "/"}${base}${sub === "/" ? "" : `${base?.at(-1) === "/" ? "" : "/"}${sub?.[0] === "/" ? sub.slice(1) : sub}`}`;
};
var checkOptionalParameter = (path) => {
  if (path.charCodeAt(path.length - 1) !== 63 || !path.includes(":"))
    return null;
  const segments = path.split("/");
  const results = [];
  let basePath = "";
  segments.forEach((segment) => {
    if (segment !== "" && !/\:/.test(segment))
      basePath += "/" + segment;
    else if (/\:/.test(segment)) {
      if (segment.charCodeAt(segment.length - 1) === 63) {
        if (results.length === 0 && basePath === "")
          results.push("/");
        else
          results.push(basePath);
        const optionalSegment = segment.slice(0, -1);
        basePath += "/" + optionalSegment;
        results.push(basePath);
      } else
        basePath += "/" + segment;
    }
  });
  return results.filter((v, i, a) => a.indexOf(v) === i);
};
var tryDecodeURIComponent = (str) => str.indexOf("%") !== -1 ? tryDecode(str, decodeURIComponent_) : str;
var _decodeURI = (value) => {
  if (value.indexOf("+") !== -1)
    value = value.replace(/\+/g, " ");
  return tryDecodeURIComponent(value);
};
var _getQueryParam = (url, key, multiple) => {
  const hashIndex = url.indexOf("#", 8);
  if (hashIndex !== -1)
    url = url.slice(0, hashIndex);
  let encoded;
  if (!multiple && key && !/[%+&=]/.test(key)) {
    const queryIndex = url.indexOf("?", 8);
    let keyIndex = queryIndex;
    if (keyIndex === -1)
      return;
    if (!url.startsWith(key, keyIndex + 1))
      keyIndex = url.indexOf(`&${key}`, keyIndex + 1);
    while (keyIndex !== -1) {
      const trailingKeyCode = url.charCodeAt(keyIndex + key.length + 1);
      if (trailingKeyCode === 61 || trailingKeyCode === 38 || isNaN(trailingKeyCode)) {
        if (keyIndex > queryIndex && /(?:^|&)[^=&]*[%+]/.test(url.slice(queryIndex + 1, keyIndex)))
          break;
        if (trailingKeyCode === 61) {
          const valueIndex = keyIndex + key.length + 2;
          const endIndex = url.indexOf("&", valueIndex);
          return _decodeURI(url.slice(valueIndex, endIndex === -1 ? undefined : endIndex));
        }
        return "";
      }
      keyIndex = url.indexOf(`&${key}`, keyIndex + 1);
    }
    encoded = /[%+]/.test(url);
    if (!encoded)
      return;
  }
  const results = Object.create(null);
  encoded ??= /[%+]/.test(url);
  let keyIndex = url.indexOf("?", 8);
  while (keyIndex !== -1) {
    const nextKeyIndex = url.indexOf("&", keyIndex + 1);
    let valueIndex = url.indexOf("=", keyIndex);
    if (valueIndex > nextKeyIndex && nextKeyIndex !== -1)
      valueIndex = -1;
    let name = url.slice(keyIndex + 1, valueIndex === -1 ? nextKeyIndex === -1 ? undefined : nextKeyIndex : valueIndex);
    if (encoded)
      name = _decodeURI(name);
    keyIndex = nextKeyIndex;
    if (name === "")
      continue;
    let value;
    if (valueIndex === -1)
      value = "";
    else {
      value = url.slice(valueIndex + 1, nextKeyIndex === -1 ? undefined : nextKeyIndex);
      if (encoded)
        value = _decodeURI(value);
    }
    if (multiple) {
      if (!(results[name] && Array.isArray(results[name])))
        results[name] = [];
      results[name].push(value);
    } else
      results[name] ??= value;
  }
  return key ? results[key] : results;
};
var getQueryParam = _getQueryParam;
var getQueryParams = (url, key) => {
  return _getQueryParam(url, key, true);
};
var decodeURIComponent_ = decodeURIComponent;

// node_modules/hono/dist/request.js
var HonoRequest = class {
  raw;
  #validatedData;
  #matchResult;
  routeIndex = 0;
  path;
  bodyCache = {};
  constructor(request, path = "/", matchResult = [[]]) {
    this.raw = request;
    this.path = path;
    this.#matchResult = matchResult;
  }
  param(key) {
    return key ? this.#getDecodedParam(key) : this.#getAllDecodedParams();
  }
  #getDecodedParam(key) {
    const paramKey = this.#matchResult[0][this.routeIndex]?.[1][key];
    const param = this.#getParamValue(paramKey);
    return param && tryDecodeURIComponent(param);
  }
  #getAllDecodedParams() {
    const decoded = {};
    const keys = Object.keys(this.#matchResult[0][this.routeIndex]?.[1] ?? {});
    for (const key of keys) {
      const value = this.#getParamValue(this.#matchResult[0][this.routeIndex][1][key]);
      if (value !== undefined)
        decoded[key] = tryDecodeURIComponent(value);
    }
    return decoded;
  }
  #getParamValue(paramKey) {
    return this.#matchResult[1] ? this.#matchResult[1][paramKey] : paramKey;
  }
  query(key) {
    return getQueryParam(this.url, key);
  }
  queries(key) {
    return getQueryParams(this.url, key);
  }
  header(name) {
    if (name)
      return this.raw.headers.get(name) ?? undefined;
    const headerData = Object.create(null);
    this.raw.headers.forEach((value, key) => {
      headerData[key] = value;
    });
    return headerData;
  }
  async parseBody(options) {
    return parseBody(this, options);
  }
  #cachedBody = (key) => {
    const { bodyCache, raw } = this;
    const cachedBody = bodyCache[key];
    if (cachedBody)
      return cachedBody;
    for (const anyCachedKey in bodyCache)
      return bodyCache[anyCachedKey].then((body) => {
        if (anyCachedKey === "json")
          body = JSON.stringify(body);
        const contentType = anyCachedKey === "formData" ? undefined : raw.headers.get("content-type");
        return new Response(body, { headers: contentType ? { "Content-Type": contentType } : undefined })[key]();
      });
    return bodyCache[key] = raw[key]();
  };
  json() {
    return this.#cachedBody("text").then((text) => JSON.parse(text));
  }
  text() {
    return this.#cachedBody("text");
  }
  arrayBuffer() {
    return this.#cachedBody("arrayBuffer");
  }
  bytes() {
    return this.#cachedBody("arrayBuffer").then((buffer) => new Uint8Array(buffer));
  }
  blob() {
    return this.#cachedBody("blob");
  }
  formData() {
    return this.#cachedBody("formData");
  }
  addValidatedData(target, data) {
    (this.#validatedData ??= {})[target] = data;
  }
  valid(target) {
    return this.#validatedData?.[target];
  }
  get url() {
    return this.raw.url;
  }
  get method() {
    return this.raw.method;
  }
  get [GET_MATCH_RESULT]() {
    return this.#matchResult;
  }
  get matchedRoutes() {
    return this.#matchResult[0].map(([[, route]]) => route);
  }
  get routePath() {
    return this.#matchResult[0].map(([[, route]]) => route)[this.routeIndex].path;
  }
};

// node_modules/hono/dist/utils/html.js
var HtmlEscapedCallbackPhase = {
  Stringify: 1,
  BeforeStream: 2,
  Stream: 3
};
var raw = (value, callbacks) => {
  const escapedString = new String(value);
  escapedString.isEscaped = true;
  escapedString.callbacks = callbacks;
  return escapedString;
};
var resolveCallback = async (str, phase, preserveCallbacks, context, buffer) => {
  if (typeof str === "object" && !(str instanceof String)) {
    if (!(str instanceof Promise))
      str = str.toString();
    if (str instanceof Promise)
      str = await str;
  }
  const callbacks = str.callbacks;
  if (!callbacks?.length)
    return Promise.resolve(str);
  if (buffer)
    buffer[0] += str;
  else
    buffer = [str];
  const resStr = Promise.all(callbacks.map((c) => c({
    phase,
    buffer,
    context
  }))).then((res) => Promise.all(res.filter(Boolean).map((str) => resolveCallback(str, phase, false, context, buffer))).then(() => buffer[0]));
  if (preserveCallbacks)
    return raw(await resStr, callbacks);
  else
    return resStr;
};

// node_modules/hono/dist/context.js
var TEXT_PLAIN = "text/plain; charset=UTF-8";
var setDefaultContentType = (contentType, headers) => {
  return {
    "Content-Type": contentType,
    ...headers
  };
};
var createResponseInstance = (body, init) => new Response(body, init);
var Context = class {
  #rawRequest;
  #req;
  env = {};
  #var;
  finalized = false;
  error;
  #status;
  #executionCtx;
  #res;
  #layout;
  #renderer;
  #notFoundHandler;
  #preparedHeaders;
  #matchResult;
  #path;
  constructor(req, options) {
    this.#rawRequest = req;
    if (options) {
      this.#executionCtx = options.executionCtx;
      this.env = options.env;
      this.#notFoundHandler = options.notFoundHandler;
      this.#path = options.path;
      this.#matchResult = options.matchResult;
    }
  }
  get req() {
    this.#req ??= new HonoRequest(this.#rawRequest, this.#path, this.#matchResult);
    return this.#req;
  }
  get event() {
    if (this.#executionCtx && "respondWith" in this.#executionCtx)
      return this.#executionCtx;
    else
      throw Error("This context has no FetchEvent");
  }
  get executionCtx() {
    if (this.#executionCtx)
      return this.#executionCtx;
    else
      throw Error("This context has no ExecutionContext");
  }
  get res() {
    return this.#res ||= createResponseInstance(null, { headers: this.#preparedHeaders ??= new Headers });
  }
  set res(_res) {
    if (this.#res && _res) {
      _res = createResponseInstance(_res.body, _res);
      for (const [k, v] of this.#res.headers.entries()) {
        if (k === "content-type")
          continue;
        if (k === "set-cookie") {
          const cookies = this.#res.headers.getSetCookie();
          _res.headers.delete("set-cookie");
          for (const cookie of cookies)
            _res.headers.append("set-cookie", cookie);
        } else
          _res.headers.set(k, v);
      }
    }
    this.#res = _res;
    this.finalized = true;
  }
  render = (...args) => {
    this.#renderer ??= (content) => this.html(content);
    return this.#renderer(...args);
  };
  setLayout = (layout) => this.#layout = layout;
  getLayout = () => this.#layout;
  setRenderer = (renderer) => {
    this.#renderer = renderer;
  };
  header = (name, value, options) => {
    if (this.finalized && !this.#res.bodyUsed)
      this.#res = createResponseInstance(this.#res.body, this.#res);
    const headers = this.#res ? this.#res.headers : this.#preparedHeaders ??= new Headers;
    if (value === undefined)
      headers.delete(name);
    else if (options?.append)
      headers.append(name, value);
    else
      headers.set(name, value);
  };
  status = (status) => {
    this.#status = status;
  };
  set = (key, value) => {
    this.#var ??= /* @__PURE__ */ new Map;
    this.#var.set(key, value);
  };
  get = (key) => {
    return this.#var ? this.#var.get(key) : undefined;
  };
  get var() {
    if (!this.#var)
      return {};
    return Object.fromEntries(this.#var);
  }
  #newResponse(data, arg, headers) {
    let responseHeaders = this.#res ? new Headers(this.#res.headers) : this.#preparedHeaders;
    if (typeof arg === "object" && arg.headers) {
      responseHeaders ??= new Headers;
      for (const [key, value] of new Headers(arg.headers))
        if (key === "set-cookie")
          responseHeaders.append(key, value);
        else
          responseHeaders.set(key, value);
    }
    if (headers) {
      if (!responseHeaders) {
        let count = 0;
        for (const k in headers)
          if (++count > 1 || typeof headers[k] !== "string") {
            responseHeaders = new Headers;
            break;
          }
      }
      if (responseHeaders)
        for (const k in headers) {
          const v = headers[k];
          if (typeof v === "string")
            responseHeaders.set(k, v);
          else {
            responseHeaders.delete(k);
            for (const v2 of v)
              responseHeaders.append(k, v2);
          }
        }
    }
    const status = typeof arg === "number" ? arg : arg?.status ?? this.#status;
    return createResponseInstance(data, {
      status,
      headers: responseHeaders ?? headers
    });
  }
  newResponse = (...args) => this.#newResponse(...args);
  body = (data, arg, headers) => this.#newResponse(data, arg, headers);
  text = (text, arg, headers) => {
    return !this.#preparedHeaders && !this.#status && !arg && !headers && !this.finalized ? new Response(text) : this.#newResponse(text, arg, setDefaultContentType(TEXT_PLAIN, headers));
  };
  json = (object, arg, headers) => {
    return this.#newResponse(JSON.stringify(object), arg, setDefaultContentType("application/json", headers));
  };
  html = (html, arg, headers) => {
    const res = (html2) => this.#newResponse(html2, arg, setDefaultContentType("text/html; charset=UTF-8", headers));
    return typeof html === "object" ? resolveCallback(html, HtmlEscapedCallbackPhase.Stringify, false, {}).then(res) : res(html);
  };
  redirect = (location, status) => {
    const locationString = String(location);
    this.header("Location", !/[^\x00-\xFF]/.test(locationString) ? locationString : encodeURI(locationString));
    return this.newResponse(null, status ?? 302);
  };
  notFound = () => {
    this.#notFoundHandler ??= () => createResponseInstance();
    return this.#notFoundHandler(this);
  };
};

// node_modules/hono/dist/compose.js
var compose = (middleware, onError, onNotFound) => {
  return (context, next) => {
    let index = -1;
    return dispatch(0);
    async function dispatch(i) {
      if (i <= index)
        throw new Error("next() called multiple times");
      index = i;
      let res;
      let isError = false;
      let handler;
      if (middleware[i]) {
        handler = middleware[i][0][0];
        context.req.routeIndex = i;
      } else
        handler = i === middleware.length && next || undefined;
      if (handler)
        try {
          res = await handler(context, () => dispatch(i + 1));
        } catch (err) {
          if (err instanceof Error && onError) {
            context.error = err;
            res = await onError(err, context);
            isError = true;
          } else
            throw err;
        }
      else if (context.finalized === false && onNotFound)
        res = await onNotFound(context);
      if (res && (context.finalized === false || isError))
        context.res = res;
      return context;
    }
  };
};

// node_modules/hono/dist/helper/route/index.js
var matchedRoutes = (c) => c.req[GET_MATCH_RESULT][0].map(([[, route]]) => route);
var routePath = (c, index) => matchedRoutes(c).at(index ?? c.req.routeIndex)?.path ?? "";

// node_modules/hono/dist/router.js
var METHODS = [
  "get",
  "post",
  "put",
  "delete",
  "options",
  "patch",
  "query"
];
var MESSAGE_MATCHER_IS_ALREADY_BUILT = "Can not add a route since the matcher is already built.";
var UnsupportedPathError = class extends Error {
};

// node_modules/hono/dist/utils/constants.js
var COMPOSED_HANDLER = "__COMPOSED_HANDLER";

// node_modules/hono/dist/utils/mount.js
var countTrailingSlashes = (path) => {
  let index = path.length;
  while (index > 0 && path.charCodeAt(index - 1) === 47)
    index--;
  return path.length - index;
};
var getPathPrefixLength = (c, pathPrefix, routePath) => {
  if (!/[:*]/.test(pathPrefix))
    return pathPrefix.length;
  const path = c.req.path;
  const matchResult = c.req[GET_MATCH_RESULT];
  const paramNames = /* @__PURE__ */ new Set;
  let length = 0;
  for (const part of splitRoutingPath(pathPrefix)) {
    if (part[0] === ":" && part.endsWith("}?"))
      throw new Error(`mount(): Optional regular expression parameters are not supported in "${routePath}".`);
    const pattern = getPattern(part);
    if (pattern && pattern !== "*") {
      const name = pattern[1];
      if (paramNames.has(name))
        throw new Error(`mount(): Duplicate path parameter "${name}" in "${routePath}".`);
      paramNames.add(name);
    }
    if (pattern && pattern !== "*" && pattern[2] !== true) {
      const value = matchResult.length === 2 ? matchResult[1][matchResult[0][c.req.routeIndex][1][pattern[1]]] : matchResult[0][c.req.routeIndex][1][pattern[1]];
      length += value.length + 1;
    } else if (pattern || part.endsWith("*")) {
      const end = path.indexOf("/", length + 1);
      length = end === -1 ? path.length : end;
    } else
      length += part.length + 1;
  }
  return length;
};
var createMountedRequest = (c, pathPrefix, routePath) => {
  if (/[^/]\*$/.test(routePath))
    throw new Error(`mount(): Wildcard must follow "/" in "${routePath}".`);
  const prefixLength = getPathPrefixLength(c, pathPrefix, routePath);
  const path = c.req.path.slice(prefixLength) || "/";
  if (prefixLength > c.req.path.length || path[0] !== "/" || /\/(?:\.|%2e){1,2}(?:\/|$)/i.test(path))
    throw new HTTPException(400, { message: "Invalid mounted path" });
  const rawUrl = c.req.raw.url;
  if (/^[^/?#]*\/\/[^/?#\\]*[?#\\]/.test(rawUrl))
    throw new HTTPException(400, { message: "Invalid mounted path" });
  const rawPathEnd = rawUrl.search(/[?#]/);
  const rawTrailingSlashes = countTrailingSlashes(rawPathEnd === -1 ? rawUrl : rawUrl.slice(0, rawPathEnd));
  if (rawTrailingSlashes > 1 && countTrailingSlashes(c.req.path) === rawTrailingSlashes - 1)
    throw new HTTPException(400, { message: "Invalid mounted path" });
  const url = new URL(rawUrl);
  url.pathname = path.replace(/[\\\t\n\r]/g, encodeURIComponent);
  if (path.includes("%")) {}
  return new Request(url, c.req.raw);
};

// node_modules/hono/dist/hono-base.js
var notFoundHandler = (c) => {
  return c.text("404 Not Found", 404);
};
var errorHandler = (err, c) => {
  if ("getResponse" in err) {
    const res = err.getResponse();
    return c.newResponse(res.body, res);
  }
  console.error(err);
  return c.text("Internal Server Error", 500);
};
var Hono = class Hono {
  get;
  post;
  put;
  delete;
  options;
  patch;
  query;
  all;
  on;
  use;
  router;
  getPath;
  _basePath = "/";
  #path = "/";
  routes = [];
  constructor(options = {}) {
    [...METHODS, "all"].forEach((method) => {
      this[method] = (args1, ...args) => {
        const methodName = method.toUpperCase();
        if (typeof args1 === "string")
          this.#path = args1;
        else
          this.#addRoute(methodName, this.#path, args1);
        args.forEach((handler) => {
          this.#addRoute(methodName, this.#path, handler);
        });
        return this;
      };
    });
    this.on = (method, path, ...handlers) => {
      for (const p of [path].flat()) {
        this.#path = p;
        for (const m of [method].flat()) {
          const methodName = m.toUpperCase();
          for (const handler of handlers)
            this.#addRoute(methodName, this.#path, handler);
        }
      }
      return this;
    };
    this.use = (arg1, ...handlers) => {
      if (typeof arg1 === "string")
        this.#path = arg1;
      else {
        this.#path = "*";
        handlers.unshift(arg1);
      }
      handlers.forEach((handler) => {
        this.#addRoute("ALL", this.#path, handler);
      });
      return this;
    };
    const { strict, ...optionsWithoutStrict } = options;
    Object.assign(this, optionsWithoutStrict);
    this.getPath = strict ?? true ? options.getPath ?? getPath : getPathNoStrict;
  }
  #clone() {
    const clone = new Hono({
      router: this.router,
      getPath: this.getPath
    });
    clone.errorHandler = this.errorHandler;
    clone.#notFoundHandler = this.#notFoundHandler;
    clone.routes = this.routes;
    return clone;
  }
  #notFoundHandler = notFoundHandler;
  errorHandler = errorHandler;
  route(path, app) {
    const subApp = this.basePath(path);
    app.routes.map((r) => {
      let handler;
      if (app.errorHandler === errorHandler)
        handler = r.handler;
      else {
        handler = async (c, next) => (await compose([], app.errorHandler)(c, () => r.handler(c, next))).res;
        handler[COMPOSED_HANDLER] = r.handler;
      }
      subApp.#addRoute(r.method, r.path, handler, r.basePath);
    });
    return this;
  }
  basePath(path) {
    const subApp = this.#clone();
    subApp._basePath = mergePath(this._basePath, path);
    return subApp;
  }
  onError = (handler) => {
    this.errorHandler = handler;
    return this;
  };
  notFound = (handler) => {
    this.#notFoundHandler = handler;
    return this;
  };
  mount(path, applicationHandler, options) {
    let replaceRequest;
    let optionHandler;
    if (options) {
      if (typeof options === "function")
        optionHandler = options;
      else {
        optionHandler = options.optionHandler;
        if (options.replaceRequest === false)
          replaceRequest = (request) => request;
        else
          replaceRequest = options.replaceRequest;
      }
    }
    const getOptions = optionHandler ? (c) => {
      const options = optionHandler(c);
      return Array.isArray(options) ? options : [options];
    } : (c) => {
      let executionContext = undefined;
      try {
        executionContext = c.executionCtx;
      } catch {}
      return [c.env, executionContext];
    };
    const defaultReplaceRequest = (c) => {
      const mountedRoutePath = routePath(c);
      return createMountedRequest(c, mountedRoutePath.replace(/\/?\*$/, ""), mountedRoutePath);
    };
    const handler = async (c, next) => {
      const res = await applicationHandler(replaceRequest ? replaceRequest(c.req.raw) : defaultReplaceRequest(c), ...getOptions(c));
      if (res)
        return res;
      await next();
    };
    this.#addRoute("ALL", mergePath(path, "*"), handler);
    return this;
  }
  #addRoute(method, path, handler, baseRoutePath) {
    path = mergePath(this._basePath, path);
    const r = {
      basePath: baseRoutePath !== undefined ? mergePath(this._basePath, baseRoutePath) : this._basePath,
      path,
      method,
      handler
    };
    this.router.add(method, path, [handler, r]);
    this.routes.push(r);
  }
  #handleError(err, c) {
    if (err instanceof Error)
      return this.errorHandler(err, c);
    throw err;
  }
  #dispatch(request, executionCtx, env, method) {
    if (method === "HEAD")
      return (async () => new Response(null, await this.#dispatch(request, executionCtx, env, "GET")))();
    const path = this.getPath(request, { env });
    const matchResult = this.router.match(method, path);
    const c = new Context(request, {
      path,
      matchResult,
      env,
      executionCtx,
      notFoundHandler: this.#notFoundHandler
    });
    if (matchResult[0].length === 1) {
      let res;
      try {
        res = matchResult[0][0][0][0](c, async () => {
          c.res = await this.#notFoundHandler(c);
        });
      } catch (err) {
        return this.#handleError(err, c);
      }
      return res instanceof Promise ? res.then((resolved) => resolved || (c.finalized ? c.res : this.#notFoundHandler(c))).catch((err) => this.#handleError(err, c)) : res ?? this.#notFoundHandler(c);
    }
    const composed = compose(matchResult[0], this.errorHandler, this.#notFoundHandler);
    return (async () => {
      try {
        const context = await composed(c);
        if (!context.finalized)
          throw new Error("Context is not finalized. Did you forget to return a Response object or `await next()`?");
        return context.res;
      } catch (err) {
        return this.#handleError(err, c);
      }
    })();
  }
  fetch = (request, ...rest) => {
    return this.#dispatch(request, rest[1], rest[0], request.method);
  };
  request = (input, requestInit, Env, executionCtx) => {
    if (input instanceof Request)
      return this.fetch(requestInit ? new Request(input, requestInit) : input, Env, executionCtx);
    input = input.toString();
    return this.fetch(new Request(/^https?:\/\//.test(input) ? input : `http://localhost${mergePath("/", input)}`, requestInit), Env, executionCtx);
  };
  fire = () => {
    addEventListener("fetch", (event) => {
      event.respondWith(this.#dispatch(event.request, event, undefined, event.request.method));
    });
  };
};

// node_modules/hono/dist/router/utils.js
var createNullObject = () => Object.create(null);

// node_modules/hono/dist/router/reg-exp-router/matcher.js
var emptyParam = [];
function match(method, path) {
  const matchers = this.buildAllMatchers();
  const match = (method, path) => {
    const matcher = matchers[method] || matchers["ALL"];
    const staticMatch = matcher[2][path];
    if (staticMatch)
      return staticMatch;
    const match = path.match(matcher[0]);
    if (!match)
      return [[], emptyParam];
    const index = match.indexOf("", 1);
    return [matcher[1][index], match];
  };
  this.match = match;
  return match(method, path);
}

// node_modules/hono/dist/router/reg-exp-router/node.js
var LABEL_REG_EXP_STR = "[^/]+";
var ONLY_WILDCARD_REG_EXP_STR = "[^]*";
var TAIL_WILDCARD_REG_EXP_STR = "(?:|/[^]*)";
var PATH_ERROR = Symbol();
var regExpMetaChars = /* @__PURE__ */ new Set(".\\+*[^]$()");
function compareKey(a, b) {
  if (a.length === 1)
    return b.length === 1 ? a < b ? -1 : 1 : -1;
  if (b.length === 1)
    return 1;
  if (a === "[^]*" || a === "(?:|/[^]*)")
    return b === "[^]*" ? -1 : 1;
  else if (b === "[^]*" || b === "(?:|/[^]*)")
    return -1;
  if (a === "[^/]+")
    return 1;
  else if (b === "[^/]+")
    return -1;
  return a.length === b.length ? a < b ? -1 : 1 : b.length - a.length;
}
var Node = class Node {
  #index;
  #varIndex;
  #children = createNullObject();
  insert(tokens, index, paramMap, context, keys) {
    let node = this;
    for (let i = 0, len = tokens.length;i < len; i++) {
      const token = tokens[i];
      const pattern = token.length === 1 ? token === "*" ? i === len - 1 ? [
        "",
        "",
        ONLY_WILDCARD_REG_EXP_STR
      ] : [
        "",
        "",
        LABEL_REG_EXP_STR
      ] : null : token === "/*" ? [
        "",
        "",
        TAIL_WILDCARD_REG_EXP_STR
      ] : token.match(/^\:([^\{\}]+)(?:\{(.+)\})?$/);
      let nextNode;
      if (pattern) {
        const name = pattern[1];
        let regexpStr = pattern[2] || "[^/]+";
        if (name && pattern[2]) {
          if (new RegExp(regexpStr).test(""))
            throw PATH_ERROR;
          regexpStr = regexpStr.replace(/^\((?!\?:)(?=[^)]+\)$)/, "(?:");
          if (/\((?!\?:)/.test(regexpStr))
            throw PATH_ERROR;
          if (regexpStr.length === 1 && regExpMetaChars.has(regexpStr))
            throw PATH_ERROR;
        }
        keys.push(regexpStr);
        nextNode = node.#children[regexpStr];
        if (!nextNode) {
          if (regexpStr !== "[^]*" && regexpStr !== "(?:|/[^]*)") {
            for (const k in node.#children)
              if ((regexpStr.length > 1 || k.length > 1) && k !== "[^]*" && k !== "(?:|/[^]*)")
                throw PATH_ERROR;
          }
          nextNode = node.#children[regexpStr] = new Node;
        }
        if (name !== "") {
          nextNode.#varIndex ??= context.varIndex++;
          paramMap.push([name, nextNode.#varIndex]);
        }
      } else {
        keys.push(token);
        nextNode = node.#children[token];
        if (!nextNode) {
          for (const k in node.#children)
            if (k.length > 1 && k !== "[^]*" && k !== "(?:|/[^]*)")
              throw PATH_ERROR;
          nextNode = node.#children[token] = new Node;
        }
      }
      node = nextNode;
    }
    if (node.#index !== undefined)
      throw PATH_ERROR;
    node.#index = index;
  }
  buildRegExpStr() {
    const strList = Object.keys(this.#children).sort(compareKey).map((k) => {
      const c = this.#children[k];
      const childStr = c.buildRegExpStr();
      return childStr === "" ? "" : (typeof c.#varIndex === "number" ? `(${k})@${c.#varIndex}` : regExpMetaChars.has(k) ? `\\${k}` : k) + childStr;
    }).filter(Boolean);
    if (typeof this.#index === "number" && this.#index !== -1)
      strList.unshift(`#${this.#index}`);
    if (strList.length === 0)
      return "";
    if (strList.length === 1)
      return strList[0];
    return "(?:" + strList.join("|") + ")";
  }
};

// node_modules/hono/dist/router/reg-exp-router/trie.js
var Trie = class {
  #context = { varIndex: 0 };
  #root = new Node;
  #index = 0;
  paths = createNullObject();
  insert(path, isStatic) {
    const keys = [];
    if (isStatic) {
      this.#root.insert(path.split(""), -1, [], this.#context, keys);
      this.paths[path] = [
        -1,
        [],
        keys
      ];
      return;
    }
    const paramAssoc = [];
    const groups = [];
    let markedPath = path;
    for (let i = 0;; ) {
      let replaced = false;
      markedPath = markedPath.replace(/\{(?:\{[\d,]+\}|[^}])+\}/g, (m) => {
        const mark = `@\\${i}`;
        groups[i] = [mark, m];
        i++;
        replaced = true;
        return mark;
      });
      if (!replaced)
        break;
    }
    const tokens = markedPath.match(/(?::[^\/]+)|(?:\/\*$)|./gs) || [];
    for (let i = groups.length - 1;i >= 0; i--) {
      const [mark] = groups[i];
      for (let j = tokens.length - 1;j >= 0; j--)
        if (tokens[j].indexOf(mark) !== -1) {
          tokens[j] = tokens[j].replace(mark, groups[i][1]);
          break;
        }
    }
    this.#root.insert(tokens, this.#index, paramAssoc, this.#context, keys);
    this.paths[path] = [
      this.#index++,
      paramAssoc,
      keys
    ];
  }
  buildRegExp() {
    let regexp = this.#root.buildRegExpStr();
    if (regexp === "")
      return [
        /^$/,
        [],
        []
      ];
    let captureIndex = 0;
    const indexReplacementMap = [];
    const paramReplacementMap = [];
    regexp = regexp.replace(/#(\d+)|@(\d+)|\.\*\$/g, (_, handlerIndex, paramIndex) => {
      if (handlerIndex !== undefined) {
        indexReplacementMap[++captureIndex] = Number(handlerIndex);
        return "$()";
      }
      if (paramIndex !== undefined) {
        paramReplacementMap[Number(paramIndex)] = ++captureIndex;
        return "";
      }
      return "";
    });
    return [
      new RegExp(`^${regexp}`),
      indexReplacementMap,
      paramReplacementMap
    ];
  }
};

// node_modules/hono/dist/router/reg-exp-router/router.js
function endsWithWildcard(keys) {
  const tail = keys[keys.length - 1];
  return tail === "[^]*" || tail === "(?:|/[^]*)";
}
function covers(wildcard, target) {
  const last = wildcard.length - 1;
  for (let i = 0;i < last; i++)
    if (wildcard[i] !== target[i])
      return false;
  return wildcard[last] === "[^]*" || target.length === last || target[last] === "/";
}
var RegExpRouter = class {
  name = "RegExpRouter";
  #handlers;
  #tries;
  constructor() {
    this.#handlers = { ["ALL"]: [] };
    this.#tries = { ["ALL"]: new Trie };
  }
  #insertPath(method, path) {
    try {
      this.#tries[method].insert(path, !/\*|\/:/.test(path));
    } catch (e) {
      throw e === PATH_ERROR ? new UnsupportedPathError(path) : e;
    }
  }
  add(method, path, handler) {
    const handlers = this.#handlers;
    if (!handlers)
      throw new Error(MESSAGE_MATCHER_IS_ALREADY_BUILT);
    const tries = this.#tries;
    if (!handlers[method]) {
      tries[method] = new Trie;
      handlers[method] = [...handlers["ALL"]];
      for (const p in tries["ALL"].paths)
        this.#insertPath(method, p);
    }
    if (path === "/*")
      path = "*";
    const methods = method === "ALL" ? Object.keys(handlers) : [method];
    const paths = checkOptionalParameter(path) || [path];
    for (const path of paths)
      for (const m of methods) {
        if (!tries[m].paths[path])
          this.#insertPath(m, path);
        handlers[m].push([handler, path]);
      }
  }
  match = match;
  buildAllMatchers() {
    const matchers = createNullObject();
    for (const method of Object.keys(this.#handlers))
      matchers[method] = this.#buildMatcher(method);
    this.#handlers = this.#tries = undefined;
    return matchers;
  }
  #buildMatcher(method) {
    const handlers = this.#handlers[method];
    const trie = this.#tries[method];
    const staticMap = createNullObject();
    const handlerData = [];
    const [regexp, indexReplacementMap, paramReplacementMap] = trie.buildRegExp();
    const own = createNullObject();
    const entries = handlers.map(([h, p], i) => {
      (own[p] ??= []).push(i);
      return [h, trie.paths[p][1].reduceRight((map, [key, varIndex]) => {
        map[key] = paramReplacementMap[varIndex];
        return map;
      }, createNullObject())];
    });
    const wildcards = Object.keys(own).filter((p) => endsWithWildcard(trie.paths[p][2]));
    for (const path in trie.paths) {
      const [index, , keys] = trie.paths[path];
      const indexes = [...own[path]];
      for (const p of wildcards)
        if (p !== path && covers(trie.paths[p][2], keys))
          indexes.push(...own[p]);
      const data = indexes.sort((a, b) => a - b).map((i) => entries[i]);
      if (index === -1) {
        const last = Math.max(-1, ...data.flatMap(([, map]) => Object.values(map)));
        staticMap[path] = [data, last === -1 ? emptyParam : path.match(regexp).slice(0, last + 1)];
      } else
        handlerData[index] = data;
    }
    return [
      regexp,
      indexReplacementMap.map((i) => handlerData[i]),
      staticMap
    ];
  }
};

// node_modules/hono/dist/router/smart-router/router.js
var SmartRouter = class {
  name = "SmartRouter";
  #routers = [];
  #routes = [];
  constructor(init) {
    this.#routers = init.routers;
  }
  add(method, path, handler) {
    if (!this.#routes)
      throw new Error(MESSAGE_MATCHER_IS_ALREADY_BUILT);
    this.#routes.push([
      method,
      path,
      handler
    ]);
  }
  match(method, path) {
    if (!this.#routes)
      throw new Error("Fatal error");
    const routers = this.#routers;
    const routes = this.#routes;
    const len = routers.length;
    let i = 0;
    let res;
    for (;i < len; i++) {
      const router = routers[i];
      try {
        for (let i = 0, len = routes.length;i < len; i++)
          router.add(...routes[i]);
        res = router.match(method, path);
      } catch (e) {
        if (e instanceof UnsupportedPathError)
          continue;
        throw e;
      }
      this.match = router.match.bind(router);
      this.#routers = [router];
      this.#routes = undefined;
      break;
    }
    if (i === len)
      throw new Error("Fatal error");
    this.name = `SmartRouter + ${this.activeRouter.name}`;
    return res;
  }
  get activeRouter() {
    if (this.#routes || this.#routers.length !== 1)
      throw new Error("No active router has been determined yet.");
    return this.#routers[0];
  }
};

// node_modules/hono/dist/router/trie-router/node.js
var emptyParams = createNullObject();
var order = 0;
var Node2 = class Node {
  #methods = [];
  #children = createNullObject();
  #patterns = [];
  #pattern;
  #params = emptyParams;
  insert(method, path, handler) {
    let curNode = this;
    const parts = splitRoutingPath(path);
    const possibleKeys = /* @__PURE__ */ new Set;
    let i = 0;
    for (const p of parts) {
      const nextP = parts[++i];
      const pattern = getPattern(p, nextP) || (nextP === undefined && p && p.indexOf("*") === p.length - 1 ? p : null);
      const isParam = Array.isArray(pattern);
      const key = isParam ? pattern[0] : pattern || p;
      const child = curNode.#children[key] ||= new Node;
      if (pattern && !child.#pattern) {
        child.#pattern = pattern;
        curNode.#patterns.push(child);
      }
      curNode = child;
      if (isParam)
        possibleKeys.add(pattern[1]);
    }
    curNode.#methods.push({ [method]: {
      handler,
      possibleKeys: [...possibleKeys],
      score: ++order
    } });
  }
  #pushHandlerSets(handlerSets, node, method, nodeParams, params) {
    for (let i = 0, len = node.#methods.length;i < len; i++) {
      const m = node.#methods[i];
      const handlerSet = m[method] || m["ALL"];
      if (handlerSet) {
        handlerSet.params = createNullObject();
        handlerSets.push(handlerSet);
        for (let i = 0, len = handlerSet.possibleKeys.length;i < len; i++) {
          const key = handlerSet.possibleKeys[i];
          handlerSet.params[key] = params?.[key] && !i ? params[key] : nodeParams[key] ?? params?.[key];
        }
      }
    }
  }
  search(method, path) {
    const handlerSets = [];
    this.#params = emptyParams;
    let curNodes = [this];
    const parts = splitPath(path);
    const curNodesQueue = [];
    const len = parts.length;
    let partOffsets = null;
    for (let i = 0;i < len; i++) {
      const part = parts[i];
      const isLast = i === len - 1;
      const tempNodes = [];
      for (let j = 0, len2 = curNodes.length;j < len2; j++) {
        const node = curNodes[j];
        const nextNode = node.#children[part];
        if (nextNode) {
          nextNode.#params = node.#params;
          if (isLast) {
            if (nextNode.#children["*"])
              this.#pushHandlerSets(handlerSets, nextNode.#children["*"], method, node.#params);
            this.#pushHandlerSets(handlerSets, nextNode, method, node.#params);
          } else
            tempNodes.push(nextNode);
        }
        for (const child of node.#patterns) {
          const pattern = child.#pattern;
          const params = node.#params === emptyParams ? {} : { ...node.#params };
          if (typeof pattern === "string") {
            if (pattern === "*" || part.startsWith(pattern.slice(0, -1))) {
              this.#pushHandlerSets(handlerSets, child, method, node.#params);
              if (pattern === "*") {
                child.#params = params;
                tempNodes.push(child);
              }
            }
            continue;
          }
          const [, name, matcher] = pattern;
          if (!part && matcher === true)
            continue;
          if (matcher !== true) {
            if (!partOffsets) {
              partOffsets = [];
              let offset = path[0] === "/" ? 1 : 0;
              for (let p = 0;p < len; p++) {
                partOffsets[p] = offset;
                offset += parts[p].length + 1;
              }
            }
            const restPathString = path.slice(partOffsets[i]);
            const m = matcher.exec(restPathString);
            if (m) {
              if (!Object.hasOwn(params, name))
                params[name] = m[0];
              this.#pushHandlerSets(handlerSets, child, method, node.#params, params);
              if (m[0].length === restPathString.length && child.#children["*"])
                this.#pushHandlerSets(handlerSets, child.#children["*"], method, node.#params, params);
              for (const _ in child.#children) {
                child.#params = params;
                const componentCount = m[0].match(/\//g)?.length ?? 0;
                (curNodesQueue[componentCount] ||= []).push(child);
                break;
              }
              continue;
            }
          }
          if (matcher === true || matcher.test(part)) {
            if (!Object.hasOwn(params, name))
              params[name] = part;
            if (isLast) {
              this.#pushHandlerSets(handlerSets, child, method, params, node.#params);
              if (child.#children["*"])
                this.#pushHandlerSets(handlerSets, child.#children["*"], method, params, node.#params);
            } else {
              child.#params = params;
              tempNodes.push(child);
            }
          }
        }
      }
      const shifted = curNodesQueue.shift();
      curNodes = shifted ? tempNodes.concat(shifted) : tempNodes;
    }
    if (handlerSets[1])
      handlerSets.sort((a, b) => {
        return a.score - b.score;
      });
    return [handlerSets.map(({ handler, params }) => [handler, params])];
  }
};

// node_modules/hono/dist/router/trie-router/router.js
var TrieRouter = class {
  name = "TrieRouter";
  #node = new Node2;
  add(method, path, handler) {
    for (const result of checkOptionalParameter(path) || [path])
      this.#node.insert(method, result, handler);
  }
  match(method, path) {
    return this.#node.search(method, path);
  }
};

// node_modules/hono/dist/hono.js
var Hono2 = class extends Hono {
  constructor(options = {}) {
    super(options);
    this.router = options.router ?? new SmartRouter({ routers: [new RegExpRouter, new TrieRouter] });
  }
};

// http.ts
import { readFile as readFile3 } from "fs/promises";
import { join as join5 } from "path";

// browser-auth.ts
import { createHash as createHash4, randomBytes as randomBytes2, timingSafeEqual as timingSafeEqual2 } from "crypto";
import { readFileSync, unlinkSync } from "fs";
import { join as join4 } from "path";

// node_modules/hono/dist/middleware/body-limit/index.js
var ERROR_MESSAGE = "Payload Too Large";
var bodyLimit = (options) => {
  const onError = options.onError || (() => {
    const res = new Response(ERROR_MESSAGE, { status: 413 });
    throw new HTTPException(413, { res });
  });
  const maxSize = options.maxSize;
  return async function bodyLimit(c, next) {
    if (!c.req.raw.body)
      return next();
    const hasTransferEncoding = c.req.raw.headers.has("transfer-encoding");
    if (c.req.raw.headers.has("content-length") && !hasTransferEncoding)
      return parseInt(c.req.raw.headers.get("content-length") || "0", 10) > maxSize ? onError(c) : next();
    let size = 0;
    let buffer = /* @__PURE__ */ new Uint8Array(0);
    const rawReader = c.req.raw.body.getReader();
    for (;; ) {
      const { done, value } = await rawReader.read();
      if (done)
        break;
      const offset = size;
      size += value.length;
      if (size > maxSize)
        return onError(c);
      if (size > buffer.length) {
        const grown = new Uint8Array(Math.min(maxSize, Math.max(size, buffer.length * 2)));
        grown.set(buffer.subarray(0, offset));
        buffer = grown;
      }
      buffer.set(value, offset);
    }
    c.req.raw = new Request(c.req.raw, { body: buffer.subarray(0, size) });
    return next();
  };
};

// node_modules/hono/dist/utils/cookie.js
var validCookieNameRegEx = /^[\w!#$%&'*.^`|~+-]+$/;
var relaxedCookieNameRegEx = /^[!#-:<>-[\]-~]+$/;
var validCookieValueRegEx = /^[ !#-:<-[\]-~]*$/;
var trimCookieWhitespace = (value) => {
  let start = 0;
  let end = value.length;
  while (start < end) {
    const charCode = value.charCodeAt(start);
    if (charCode !== 32 && charCode !== 9)
      break;
    start++;
  }
  while (end > start) {
    const charCode = value.charCodeAt(end - 1);
    if (charCode !== 32 && charCode !== 9)
      break;
    end--;
  }
  return start === 0 && end === value.length ? value : value.slice(start, end);
};
var parse5 = (cookie, name) => {
  if (name && cookie.indexOf(name) === -1)
    return {};
  const pairs = cookie.split(";");
  const parsedCookie = Object.create(null);
  for (const pairStr of pairs) {
    const valueStartPos = pairStr.indexOf("=");
    if (valueStartPos === -1)
      continue;
    const cookieName = trimCookieWhitespace(pairStr.substring(0, valueStartPos));
    if (name && name !== cookieName || !relaxedCookieNameRegEx.test(cookieName) || cookieName in parsedCookie)
      continue;
    let cookieValue = trimCookieWhitespace(pairStr.substring(valueStartPos + 1));
    if (cookieValue.startsWith('"') && cookieValue.endsWith('"'))
      cookieValue = cookieValue.slice(1, -1);
    if (validCookieValueRegEx.test(cookieValue)) {
      parsedCookie[cookieName] = tryDecodeURIComponent(cookieValue);
      if (name)
        break;
    }
  }
  return parsedCookie;
};
var _serialize = (name, value, opt = {}) => {
  if (!validCookieNameRegEx.test(name))
    throw new Error("Invalid cookie name");
  let cookie = `${name}=${value}`;
  if (/^__secure-/i.test(name) && !opt.secure)
    throw new Error("__Secure- Cookie must have Secure attributes");
  if (/^__host-/i.test(name)) {
    if (!opt.secure)
      throw new Error("__Host- Cookie must have Secure attributes");
    if (opt.path !== "/")
      throw new Error('__Host- Cookie must have Path attributes with "/"');
    if (opt.domain)
      throw new Error("__Host- Cookie must not have Domain attributes");
  }
  for (const key of [
    "domain",
    "path",
    "sameSite",
    "priority"
  ])
    if (opt[key] && /[;\r\n]/.test(opt[key]))
      throw new Error(`${key} must not contain ";", "\\r", or "\\n"`);
  if (opt && typeof opt.maxAge === "number" && opt.maxAge >= 0) {
    if (opt.maxAge > 34560000)
      throw new Error("Cookies Max-Age SHOULD NOT be greater than 400 days (34560000 seconds) in duration.");
    cookie += `; Max-Age=${opt.maxAge | 0}`;
  }
  if (opt.domain && opt.prefix !== "host")
    cookie += `; Domain=${opt.domain}`;
  if (opt.path)
    cookie += `; Path=${opt.path}`;
  if (opt.expires) {
    if (opt.expires.getTime() - Date.now() > 34560000000)
      throw new Error("Cookies Expires SHOULD NOT be greater than 400 days (34560000 seconds) in the future.");
    cookie += `; Expires=${opt.expires.toUTCString()}`;
  }
  if (opt.httpOnly)
    cookie += "; HttpOnly";
  if (opt.secure)
    cookie += "; Secure";
  if (opt.sameSite)
    cookie += `; SameSite=${opt.sameSite.charAt(0).toUpperCase() + opt.sameSite.slice(1)}`;
  if (opt.priority)
    cookie += `; Priority=${opt.priority.charAt(0).toUpperCase() + opt.priority.slice(1)}`;
  if (opt.partitioned) {
    if (!opt.secure)
      throw new Error("Partitioned Cookie must have Secure attributes");
    cookie += "; Partitioned";
  }
  return cookie;
};
var serialize = (name, value, opt) => {
  value = encodeURIComponent(value);
  return _serialize(name, value, opt);
};

// node_modules/hono/dist/helper/cookie/index.js
var getCookie = (c, key, prefix) => {
  const cookie = c.req.raw.headers.get("Cookie");
  if (typeof key === "string") {
    if (!cookie)
      return;
    let finalKey = key;
    if (prefix === "secure")
      finalKey = "__Secure-" + key;
    else if (prefix === "host")
      finalKey = "__Host-" + key;
    return parse5(cookie, finalKey)[finalKey];
  }
  if (!cookie)
    return {};
  return parse5(cookie);
};
var generateCookie = (name, value, opt) => {
  let cookie;
  if (opt?.prefix === "secure")
    cookie = serialize("__Secure-" + name, value, {
      path: "/",
      ...opt,
      secure: true
    });
  else if (opt?.prefix === "host")
    cookie = serialize("__Host-" + name, value, {
      ...opt,
      path: "/",
      secure: true,
      domain: undefined
    });
  else
    cookie = serialize(name, value, {
      path: "/",
      ...opt
    });
  return cookie;
};
var setCookie = (c, name, value, opt) => {
  const cookie = generateCookie(name, value, opt);
  c.header("Set-Cookie", cookie, { append: true });
};

// browser-auth-store.ts
import { createHash as createHash3, randomBytes, randomUUID, scrypt, timingSafeEqual } from "crypto";
import { constants } from "fs";
import { chmod, lstat, open, realpath, rename as rename3, rm as rm2 } from "fs/promises";
import { dirname, join as join3, resolve } from "path";

// private-storage.ts
import { chmodSync, mkdirSync as mkdirSync2 } from "fs";

// windows-private-storage.ts
import { existsSync, mkdirSync } from "fs";
import { spawnSync } from "child_process";
var SYSTEM_SID = "S-1-5-18";
var FULL_CONTROL = 2032127;
function buildWindowsOwnerAclCommand(path, currentUserSid) {
  return {
    command: "icacls.exe",
    args: [path, "/setowner", `*${currentUserSid}`]
  };
}
function buildWindowsRemoveAclCommand(path, sid) {
  return {
    command: "icacls.exe",
    args: [path, "/remove", `*${sid}`]
  };
}
function buildWindowsPrivateAclCommand(path, currentUserSid, directory) {
  const inheritance = directory ? "(OI)(CI)(F)" : "(F)";
  return {
    command: "icacls.exe",
    args: [
      path,
      "/inheritance:r",
      "/grant:r",
      `*${currentUserSid}:${inheritance}`,
      `*${SYSTEM_SID}:${inheritance}`
    ]
  };
}
function parseWindowsAclAudit(output) {
  const json = output.split(/\r?\n/).map((line) => line.trim()).reverse().find((line) => line.startsWith("{") && line.endsWith("}"));
  if (!json)
    throw new Error("Windows ACL audit produced no JSON result.");
  const parsed = JSON.parse(json);
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("Windows ACL audit returned an invalid result.");
  }
  const value = parsed;
  if (typeof value.owner !== "string" || typeof value.currentUser !== "string" || !Array.isArray(value.rules) || value.rules.some((rule) => {
    if (!rule || typeof rule !== "object" || Array.isArray(rule))
      return true;
    const candidate = rule;
    return typeof candidate.sid !== "string" || typeof candidate.accessType !== "string" || typeof candidate.rights !== "number" || typeof candidate.inherited !== "boolean";
  })) {
    throw new Error("Windows ACL audit returned an invalid result.");
  }
  return {
    owner: value.owner,
    currentUser: value.currentUser,
    rules: value.rules
  };
}
function windowsAclIsPrivate(audit) {
  const allowed = new Set([audit.currentUser, SYSTEM_SID]);
  const userHasFullControl = audit.rules.some((rule) => rule.sid === audit.currentUser && rule.accessType === "Allow" && (rule.rights & FULL_CONTROL) === FULL_CONTROL);
  return audit.owner === audit.currentUser && userHasFullControl && audit.rules.length > 0 && audit.rules.every((rule) => rule.accessType === "Allow" && allowed.has(rule.sid) && (rule.rights & FULL_CONTROL) === FULL_CONTROL);
}
var ACL_AUDIT_PATH_ENV = "CHRONA_WINDOWS_ACL_AUDIT_PATH";
var ACL_AUDIT_SCRIPT = [
  "[Console]::OutputEncoding = [System.Text.Encoding]::UTF8",
  `$p = $env:${ACL_AUDIT_PATH_ENV}`,
  "if ([string]::IsNullOrWhiteSpace($p)) { throw 'Missing Chrona ACL audit path.' }",
  "$identity = [Security.Principal.WindowsIdentity]::GetCurrent().User.Value",
  "if ([System.IO.Directory]::Exists($p)) { $acl = [System.IO.Directory]::GetAccessControl($p) } elseif ([System.IO.File]::Exists($p)) { $acl = [System.IO.File]::GetAccessControl($p) } else { throw 'Chrona ACL audit path does not exist.' }",
  "$rules = @($acl.GetAccessRules($true, $true, [Security.Principal.SecurityIdentifier]) | ForEach-Object { [pscustomobject]@{ sid = $_.IdentityReference.Value; accessType = $_.AccessControlType.ToString(); rights = [int]$_.FileSystemRights; inherited = $_.IsInherited } })",
  "$result = [pscustomobject]@{ owner = $acl.GetOwner([Security.Principal.SecurityIdentifier]).Value; currentUser = $identity; rules = $rules }",
  "$result | ConvertTo-Json -Compress -Depth 3"
].join("; ");
function buildWindowsAclAuditCommand(path) {
  return {
    command: "powershell.exe",
    args: ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", ACL_AUDIT_SCRIPT],
    env: { [ACL_AUDIT_PATH_ENV]: path }
  };
}
function execute(command, args, env) {
  const result = spawnSync(command, args, {
    encoding: "utf8",
    windowsHide: true,
    ...env ? { env: { ...process.env, ...env } } : {}
  });
  return {
    status: result.status,
    stdout: result.stdout,
    stderr: result.stderr,
    error: result.error
  };
}
function executeRequired(command, failure) {
  const result = execute(command.command, command.args, command.env);
  if (result.error || result.status !== 0) {
    throw new Error(`${failure}: ${result.stderr || result.error?.message || `${command.command} failed`}`);
  }
}
function windowsAclAudit(path) {
  const command = buildWindowsAclAuditCommand(path);
  const result = execute(command.command, command.args, command.env);
  if (result.error || result.status !== 0) {
    throw new Error(`Chrona could not audit Windows owner-only ACLs for ${path}: ${result.stderr || result.error?.message || "PowerShell failed"}`);
  }
  return parseWindowsAclAudit(result.stdout);
}
function assertWindowsPrivateStorage(path) {
  const audit = windowsAclAudit(path);
  if (!windowsAclIsPrivate(audit)) {
    throw new Error(`Chrona requires owner-only Windows ACLs for ${path}. Existing custom paths are never rewritten; choose an empty Chrona directory or secure it for the current user and SYSTEM. Audit: ${JSON.stringify(audit)}`);
  }
}
function secureWindowsGeneratedStorage(path, directory) {
  const before = windowsAclAudit(path);
  executeRequired(buildWindowsOwnerAclCommand(path, before.currentUser), `Chrona could not set the Windows owner for ${path}`);
  executeRequired(buildWindowsPrivateAclCommand(path, before.currentUser, directory), `Chrona could not secure Windows owner-only ACLs for ${path}`);
  const allowed = new Set([before.currentUser, SYSTEM_SID]);
  for (const sid of new Set(before.rules.map((rule) => rule.sid).filter((sid) => !allowed.has(sid)))) {
    executeRequired(buildWindowsRemoveAclCommand(path, sid), `Chrona could not remove an extra Windows ACL for ${path}`);
  }
  assertWindowsPrivateStorage(path);
}
function ensureWindowsPrivateDirectory(path) {
  const existed = existsSync(path);
  if (!existed)
    mkdirSync(path, { recursive: true });
  if (existed)
    assertWindowsPrivateStorage(path);
  else
    secureWindowsGeneratedStorage(path, true);
}

// private-storage.ts
function secureGeneratedPrivateFile(path) {
  if (process.platform === "win32")
    secureWindowsGeneratedStorage(path, false);
  else
    chmodSync(path, 384);
}
function ensurePrivateDirectory(path) {
  if (process.platform === "win32")
    ensureWindowsPrivateDirectory(path);
  else
    mkdirSync2(path, { recursive: true, mode: 448 });
}
function assertPrivateStoragePath(path) {
  if (process.platform === "win32")
    assertWindowsPrivateStorage(path);
}

// browser-auth-store.ts
var SESSION_MAX_AGE_SECONDS = 30 * 24 * 60 * 60;
var MAX_SESSIONS = 32;
var MAX_STATE_BYTES = 16 * 1024;
var passwordHashSchema = string2().regex(/^scrypt\$[a-f0-9]{32}\$[a-f0-9]{64}$/);
var stateSchema = object({
  version: literal(1),
  passwordHash: passwordHashSchema.nullable(),
  sessions: array(object({ hash: string2().regex(/^[a-f0-9]{64}$/), expiresAt: number2().int().positive() }).strict()).max(MAX_SESSIONS)
}).strict();

class BrowserAuthError extends Error {
  status;
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
function derive(password, salt) {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, 32, { N: 16384, r: 8, p: 1 }, (error, key) => error ? reject(error) : resolve(key));
  });
}
async function hashPassword(password) {
  const salt = randomBytes(16).toString("hex");
  return `scrypt$${salt}$${(await derive(password, salt)).toString("hex")}`;
}
async function verifyPassword(password, hash) {
  const [, salt, expected] = hash.split("$");
  return timingSafeEqual(await derive(password, salt), Buffer.from(expected, "hex"));
}
function tokenHash(token) {
  return createHash3("sha256").update(token).digest("hex");
}
async function existingInfo(path) {
  try {
    return await lstat(path);
  } catch (error) {
    if (error.code !== "ENOENT")
      throw error;
    return null;
  }
}
async function syncDirectory(path) {
  if (process.platform === "win32")
    return;
  const handle = await open(path, "r");
  try {
    await handle.sync();
  } finally {
    await handle.close();
  }
}
async function ensureDurableDirectory(path) {
  const missing = [];
  if (process.platform !== "win32") {
    for (let current = path;!await existingInfo(current); current = dirname(current))
      missing.push(current);
  }
  ensurePrivateDirectory(path);
  for (const created of missing.reverse())
    await syncDirectory(dirname(created));
}
async function privateDirectory(path) {
  const info = await existingInfo(path);
  if (info && !info.isDirectory())
    throw new Error("Unsafe browser authentication directory");
  await ensureDurableDirectory(path);
  if (await realpath(path) !== path)
    throw new Error("Unsafe browser authentication directory");
  if (process.platform !== "win32")
    await chmod(path, 448);
}
function assertSafeState(info) {
  if (!info.isFile() || info.nlink !== 1 || info.size > MAX_STATE_BYTES)
    throw new Error("Unsafe browser authentication state file");
}
async function readState(file) {
  const info = await existingInfo(file);
  if (!info)
    return { version: 1, passwordHash: null, sessions: [] };
  assertSafeState(info);
  assertPrivateStoragePath(file);
  const handle = await open(file, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const opened = await handle.stat();
    assertSafeState(opened);
    if (info.dev !== opened.dev || info.ino !== opened.ino)
      throw new Error("Unsafe browser authentication state file");
    if (process.platform !== "win32")
      await handle.chmod(384);
    const bytes = Buffer.alloc(MAX_STATE_BYTES + 1);
    let size = 0;
    while (size < bytes.length) {
      const { bytesRead } = await handle.read(bytes, size, bytes.length - size, null);
      if (!bytesRead)
        break;
      size += bytesRead;
    }
    if (size > MAX_STATE_BYTES)
      throw new Error("Unsafe browser authentication state file");
    const parsed = stateSchema.safeParse(JSON.parse(bytes.subarray(0, size).toString("utf8")));
    if (!parsed.success || !parsed.data.passwordHash && parsed.data.sessions.length)
      throw new Error("Invalid browser authentication state");
    return parsed.data;
  } finally {
    await handle.close();
  }
}
async function createBrowserAuthStore(dataDir, now) {
  const root = resolve(dataDir), secrets = join3(root, "secrets"), directory = join3(secrets, "browser-auth"), file = join3(directory, "state.json");
  async function prepareDirectory() {
    await ensureDurableDirectory(root);
    if (await realpath(root) !== root)
      throw new Error("Unsafe browser authentication data directory");
    await privateDirectory(secrets);
    await privateDirectory(directory);
  }
  await prepareDirectory();
  let state = await readState(file);
  let tail = Promise.resolve(), pending = 0;
  function serialized(action) {
    if (pending >= 8)
      return Promise.reject(new BrowserAuthError(429, "Authentication is busy; try again later"));
    pending++;
    const result = tail.then(action).finally(() => {
      pending--;
    });
    tail = result.catch((error) => {
      console.error(JSON.stringify({ component: "web-auth", event: "state_operation_failed", error: error instanceof Error ? error.message : String(error) }));
    });
    return result;
  }
  async function save(next) {
    await prepareDirectory();
    const existing = await existingInfo(file);
    if (existing)
      assertSafeState(existing);
    const temporary = join3(directory, `.${randomUUID()}.tmp`);
    try {
      const handle = await open(temporary, constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | constants.O_NOFOLLOW, 384);
      try {
        secureGeneratedPrivateFile(temporary);
        await handle.writeFile(JSON.stringify(next));
        await handle.sync();
      } finally {
        await handle.close();
      }
      await rename3(temporary, file);
      state = next;
      await syncDirectory(directory);
    } finally {
      await rm2(temporary, { force: true });
    }
  }
  function authenticated(token) {
    if (!token || !/^[A-Za-z0-9_-]{43}$/.test(token))
      return false;
    const hash = tokenHash(token);
    return state.sessions.some((session) => session.hash === hash && session.expiresAt > now());
  }
  async function issue(passwordHash, revokeAll) {
    const token = randomBytes(32).toString("base64url"), time = now();
    const sessions = revokeAll ? [] : state.sessions.filter((session) => session.expiresAt > time).slice(-(MAX_SESSIONS - 1));
    sessions.push({ hash: tokenHash(token), expiresAt: time + SESSION_MAX_AGE_SECONDS * 1000 });
    await save({ version: 1, passwordHash, sessions });
    return token;
  }
  return {
    passwordSet: () => state.passwordHash !== null,
    authenticated,
    setup: (password) => serialized(async () => {
      if (state.passwordHash)
        throw new BrowserAuthError(409, "A browser password is already configured");
      return issue(await hashPassword(password), true);
    }),
    login: (password) => serialized(async () => {
      if (!state.passwordHash || !await verifyPassword(password, state.passwordHash))
        throw new BrowserAuthError(401, "Invalid password");
      return issue(state.passwordHash, false);
    }),
    change: (token, currentPassword, password) => serialized(async () => {
      if (!authenticated(token) || !state.passwordHash || !await verifyPassword(currentPassword, state.passwordHash))
        throw new BrowserAuthError(401, "Invalid session or current password");
      return issue(await hashPassword(password), true);
    }),
    logout: (token) => serialized(async () => {
      if (!authenticated(token))
        return;
      await save({ ...state, sessions: state.sessions.filter((session) => session.hash !== tokenHash(token) && session.expiresAt > now()) });
    })
  };
}

// request-peer.ts
import { isIP } from "net";
function hasLoopbackPeer(env, request) {
  return isLoopbackPeer(env?.server?.requestIP?.(request)?.address);
}
function isLoopbackPeer(address) {
  if (!address)
    return false;
  if (isIP(address) === 4)
    return address.startsWith("127.");
  if (isIP(address) !== 6)
    return false;
  const lower = address.toLowerCase();
  if (lower === "::1" || lower === "0:0:0:0:0:0:0:1")
    return true;
  const mapped = /^(?:::ffff:|0:0:0:0:0:ffff:)(.+)$/.exec(lower)?.[1];
  if (!mapped)
    return false;
  if (isIP(mapped) === 4)
    return mapped.startsWith("127.");
  return /^7f[0-9a-f]{2}:[0-9a-f]{1,4}$/.test(mapped);
}

// browser-auth.ts
var COOKIE_NAME = "chrona_session";
var SETUP_COOKIE = "chrona_setup";
var setupToken = string2().regex(/^[A-Za-z0-9_-]{43}$/);
var setupReceipt = object({ digest: string2().regex(/^[a-f0-9]{64}$/), expiresAt: number2().int() }).strict();
var digest2 = (token) => createHash4("sha256").update(token).digest();
var MAX_BODY_BYTES = 4096;
var passwordSchema = string2().min(10).max(256);
var passwordInput = object({ password: passwordSchema }).strict();
var changeInput = passwordInput.extend({ currentPassword: passwordSchema }).strict();
var operationSchemas = { setup: passwordInput, login: passwordInput, password: changeInput };
function isBrowserAuthSameOrigin(request, publicOrigin) {
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none")
    return false;
  const origin = request.headers.get("origin"), expected = publicOrigin ?? new URL(request.url).origin;
  if (origin !== null && origin !== expected)
    return false;
  const referer = request.headers.get("referer");
  if (!referer)
    return true;
  try {
    return new URL(referer).origin === expected;
  } catch {
    return false;
  }
}
function setupAuthorized(c, apiKey) {
  if (!apiKey) {
    if (["forwarded", "x-forwarded-for", "x-real-ip"].some((header) => c.req.raw.headers.has(header)))
      return false;
    const hostname = new URL(c.req.url).hostname.replace(/^\[|\]$/g, "");
    return (hostname === "localhost" || isLoopbackPeer(hostname)) && hasLoopbackPeer(c.env, c.req.raw);
  }
  const provided = Buffer.from(c.req.header("authorization") ?? ""), expected = Buffer.from(`Bearer ${apiKey}`);
  return provided.length === expected.length && timingSafeEqual2(provided, expected);
}
function sessionToken(c) {
  return getCookie(c, COOKIE_NAME);
}
function cookie(c, token, clear = false, publicOrigin) {
  setCookie(c, COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "Strict",
    path: "/",
    secure: new URL(publicOrigin ?? c.req.url).protocol === "https:",
    maxAge: clear ? 0 : SESSION_MAX_AGE_SECONDS,
    ...clear ? { expires: new Date(0) } : {}
  });
}
async function input(c) {
  if (c.req.header("content-type")?.split(";", 1)[0]?.trim().toLowerCase() !== "application/json")
    return null;
  const reader = c.req.raw.body?.getReader();
  if (!reader)
    return null;
  let size = 0;
  const chunks = [];
  try {
    for (;; ) {
      const chunk = await reader.read();
      if (chunk.done)
        break;
      size += chunk.value.byteLength;
      if (size > MAX_BODY_BYTES) {
        await reader.cancel();
        return "too_large";
      }
      chunks.push(chunk.value);
    }
  } finally {
    reader.releaseLock();
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    return null;
  }
}
function createAttemptLimiter(now) {
  const windowMs = 5 * 60000;
  let start = now();
  const attempts = new Map;
  return (c, path) => {
    const at = now();
    if (at - start >= windowMs) {
      start = at;
      attempts.clear();
    }
    const peer = c.env?.server?.requestIP?.(c.req.raw)?.address ?? "unknown";
    const key = `${path}:${peer}`, count = attempts.get(key) ?? 0;
    if (count >= 10)
      return false;
    if (!count && attempts.size >= 4096)
      attempts.delete(attempts.keys().next().value);
    attempts.set(key, count + 1);
    return true;
  };
}
async function createBrowserAuth(options) {
  const publicOrigin = options.publicUrl ? new URL(options.publicUrl).origin : undefined;
  const originFor = (request) => options.remoteOrigin?.(request) ?? publicOrigin;
  const isSameOrigin = (request) => isBrowserAuthSameOrigin(request, originFor(request));
  const now = options.now ?? Date.now, store = await createBrowserAuthStore(options.dataDir, now);
  const router = new Hono2, allowAttempt = createAttemptLimiter(now);
  const receiptPath = join4(options.dataDir, "web-setup.json");
  let setupGrant;
  const grantedSetup = (c) => {
    const token = setupToken.safeParse(getCookie(c, SETUP_COOKIE));
    return !!(setupGrant && setupGrant.expiresAt > now() && token.success && timingSafeEqual2(setupGrant.digest, digest2(token.data)));
  };
  const canSetup = (c) => grantedSetup(c) || !options.requireSetupLink && setupAuthorized(c, options.apiKey);
  const setupCookie = (c, token, maxAge) => setCookie(c, SETUP_COOKIE, token, {
    httpOnly: true,
    sameSite: "Strict",
    path: "/api/web",
    secure: new URL(publicOrigin ?? c.req.url).protocol === "https:",
    maxAge
  });
  router.use("*", async (c, next) => {
    c.header("Cache-Control", "no-store");
    if (!isSameOrigin(c.req.raw))
      return c.json({ error: "Same-origin request required" }, 403);
    await next();
  });
  router.use("*", bodyLimit({ maxSize: MAX_BODY_BYTES, onError: (c) => c.json({ error: "Authentication request is too large" }, 413) }));
  const status = (c) => ({
    passwordSet: store.passwordSet(),
    authenticated: store.authenticated(sessionToken(c)),
    canSetup: !store.passwordSet() && canSetup(c),
    ...options.requireSetupLink ? { requiresSetupLink: true } : {}
  });
  router.get("/status", (c) => c.json(status(c)));
  router.post("/setup-link", async (c) => {
    if (store.passwordSet())
      return c.json({ error: "A browser password is already configured" }, 409);
    if (!allowAttempt(c, "setup-link"))
      return c.json({ error: "Too many setup attempts" }, 429);
    const value = await input(c);
    if (value === "too_large")
      return c.json({ error: "Authentication request is too large" }, 413);
    const token = object({ token: setupToken }).strict().safeParse(value);
    if (!token.success)
      return c.json({ error: "Invalid setup link" }, 400);
    const invalid = () => c.json({ error: "Setup link is expired or already used" }, 403);
    try {
      if (store.passwordSet())
        return c.json({ error: "A browser password is already configured" }, 409);
      const receipt = setupReceipt.parse(JSON.parse(readFileSync(receiptPath, "utf8")));
      if (receipt.expiresAt <= now() || !timingSafeEqual2(Buffer.from(receipt.digest, "hex"), digest2(token.data.token)))
        return invalid();
      unlinkSync(receiptPath);
      const grant = randomBytes2(32).toString("base64url");
      setupGrant = { digest: digest2(grant), expiresAt: now() + 15 * 60000 };
      setupCookie(c, grant, 15 * 60);
      return c.json({ ok: true });
    } catch (error) {
      if (error.code === "ENOENT")
        return invalid();
      console.error(JSON.stringify({ component: "web-auth", event: "setup_link_failed", reason: error instanceof Error ? error.name : "unknown" }));
      return c.json({ error: "Unable to verify setup link" }, 500);
    }
  });
  router.post("/logout", async (c) => {
    try {
      await store.logout(sessionToken(c));
    } catch (error) {
      if (error instanceof BrowserAuthError)
        return c.json({ error: error.message }, error.status);
      throw error;
    }
    cookie(c, "", true, originFor(c.req.raw));
    return c.json({ ok: true });
  });
  for (const operation of ["setup", "login", "password"])
    router.post(`/${operation}`, async (c) => {
      if (operation === "setup" && !canSetup(c))
        return c.json({ error: "Owner setup authorization required" }, 403);
      if (operation === "password" && !store.authenticated(sessionToken(c)))
        return c.json({ error: "Password session required" }, 401);
      const value = await input(c);
      if (value === "too_large")
        return c.json({ error: "Authentication request is too large" }, 413);
      const parsed = operationSchemas[operation].safeParse(value);
      if (!parsed.success)
        return c.json({ error: "Expected a JSON password between 10 and 256 characters" }, 400);
      if (!allowAttempt(c, operation)) {
        c.header("Retry-After", "300");
        return c.json({ error: "Too many authentication attempts; try again later" }, 429);
      }
      try {
        let token;
        if (operation === "setup") {
          if (!canSetup(c))
            return c.json({ error: "Owner setup authorization required" }, 403);
          token = await store.setup(parsed.data.password);
          setupGrant = undefined;
        } else if (operation === "login")
          token = await store.login(parsed.data.password);
        else
          token = await store.change(sessionToken(c), parsed.data.currentPassword, parsed.data.password);
        cookie(c, token, false, originFor(c.req.raw));
        if (operation === "setup" && getCookie(c, SETUP_COOKIE))
          setupCookie(c, "", 0);
        return c.json({ ok: true });
      } catch (error) {
        if (error instanceof BrowserAuthError)
          return c.json({ error: error.message }, error.status);
        throw error;
      }
    });
  return {
    router,
    status,
    isSameOrigin,
    passwordSet: store.passwordSet,
    authenticate: (request) => store.authenticated(parse5(request.headers.get("cookie") ?? "", COOKIE_NAME)[COOKIE_NAME])
  };
}

// browser-auth-middleware.ts
import { timingSafeEqual as timingSafeEqual3 } from "crypto";
function apiKeyAuth({ apiKey, browserAuth, isExempt }) {
  return async (context, next) => {
    if (context.req.method === "OPTIONS" || isExempt?.(context.req.path, context.req.method))
      return next();
    const provided = Buffer.from(context.req.header("authorization") ?? ""), expected = Buffer.from(`Bearer ${apiKey}`);
    if (apiKey && provided.length === expected.length && timingSafeEqual3(provided, expected))
      return next();
    if (browserAuth.authenticate(context.req.raw)) {
      if (!browserAuth.isSameOrigin(context.req.raw))
        return context.json({ error: "Same-origin request required" }, 403);
      return next();
    }
    if (!apiKey && !browserAuth.passwordSet())
      return context.json({ error: "Web authentication is not configured" }, 503);
    return context.json({ error: "Unauthorized" }, 401);
  };
}

// http.ts
var configurationSchema = object({
  apiKey: string2().min(1).optional(),
  publicUrl: string2().url().optional(),
  requireSetupLink: boolean2().optional()
}).strict();
async function readWebHostConfiguration(dataDir) {
  let text;
  try {
    text = await readFile3(join5(dataDir, "web-host.json"), "utf8");
  } catch (error) {
    if (error.code !== "ENOENT")
      throw error;
    console.error(JSON.stringify({ component: "web", event: "host_configuration_absent", error: "web-host.json is absent; proxied password setup requires a configured bootstrap key" }));
    return {};
  }
  return configurationSchema.parse(JSON.parse(text));
}
async function createWebHttp(options) {
  const remoteRequests = new WeakMap;
  const auth = await createBrowserAuth({ ...options, remoteOrigin: (request) => remoteRequests.get(request) });
  const app = new Hono2;
  app.route("/api/web/auth", auth.router);
  app.get("/api/web/bootstrap", async (context) => {
    context.header("Cache-Control", "no-store");
    if (!auth.isSameOrigin(context.req.raw))
      return context.json({ error: "Same-origin request required" }, 403);
    const authStatus = auth.status(context);
    if (!authStatus.authenticated)
      return context.json({ authenticated: false, authStatus });
    return context.json({ ...await options.bootstrap?.(), authenticated: true, authStatus });
  });
  app.use("/api/web/*", apiKeyAuth({ apiKey: options.apiKey, browserAuth: auth }));
  app.all("*", (context) => options.serve(context.req.raw));
  const handle = (request, env) => app.fetch(request, env);
  let remote;
  return {
    handle,
    closeRemote() {
      remote?.server.stop(true);
      remote = undefined;
    },
    openRemote(origin, cloudflare = false) {
      const url = new URL(origin);
      const tailscale = /^[a-z0-9-]+\.[a-z0-9-]+\.ts\.net$/.test(url.hostname) && ["", "8443", "10000"].includes(url.port);
      const accessHost = /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)*\.[a-z][a-z0-9-]*$/.test(url.hostname) && !url.port;
      if (origin !== url.origin || url.protocol !== "https:" || !(cloudflare ? accessHost : tailscale)) {
        throw new Error("Expected a supported Device Access HTTPS origin");
      }
      if (!auth.passwordSet())
        throw new Error("Set a Chrona Web password before enabling public access");
      if (remote && remote.origin !== origin)
        throw new Error("Another remote Web origin is already configured");
      if (remote)
        return remote.server.port;
      const server = Bun.serve({
        hostname: "127.0.0.1",
        port: 0,
        idleTimeout: 30,
        maxRequestBodySize: 21 * 1024 * 1024,
        fetch(request, socket) {
          const { pathname } = new URL(request.url);
          if (request.headers.get("x-forwarded-host") !== url.host || request.headers.get("x-forwarded-proto") !== "https") {
            return new Response(null, { status: 421 });
          }
          if (pathname.startsWith("/api/") && !pathname.startsWith("/api/web/") || pathname === "/api/web/auth/setup" || pathname === "/api/web/auth/setup-link") {
            return new Response(null, { status: 404 });
          }
          const headers = new Headers(request.headers);
          headers.delete("authorization");
          const incoming = new Request(request, { headers });
          remoteRequests.set(incoming, origin);
          return handle(incoming, { server: socket });
        }
      });
      remote = { origin, server };
      return server.port;
    }
  };
}

// onboarding.ts
import { rename as rename4, rm as rm3, writeFile as writeFile3 } from "fs/promises";
import { join as join6 } from "path";
var slug2 = string2().regex(/^[a-z][a-z0-9-]{1,40}$/);
var progress = object({
  status: _enum(["incomplete", "skipped", "complete"]),
  step: _enum(["select", "review", "configure", "recommend"]),
  selected: array(slug2).max(20),
  preferred: slug2.nullable()
}).strict().refine((value) => new Set(value.selected).size === value.selected.length && (value.preferred === null || value.selected.includes(value.preferred)));
var initial = { status: "incomplete", step: "select", selected: [], preferred: null };
async function readOnboarding(directory) {
  const file = Bun.file(join6(directory, "onboarding.json"));
  try {
    return progress.parse(await file.json());
  } catch (error) {
    if (error.code === "ENOENT")
      return initial;
    throw error;
  }
}
async function saveOnboarding(directory, value) {
  const parsed = progress.safeParse(value);
  if (!parsed.success)
    throw Object.assign(new Error("Invalid onboarding progress"), { code: "invalid" });
  const path = join6(directory, "onboarding.json"), staging = `${path}.${crypto.randomUUID()}`;
  try {
    await writeFile3(staging, JSON.stringify(parsed.data) + `
`, { mode: 384, flag: "wx" });
    await rename4(staging, path);
  } finally {
    await rm3(staging, { force: true });
  }
  return parsed.data;
}

// web-assets.ts
import { createHash as createHash5 } from "crypto";
import { join as join7 } from "path";
var bootScript = `try{const m=document.querySelector('meta[name="color-scheme"]'),t=localStorage.getItem("chrona.theme");if(t==="light"||t==="dark"){document.documentElement.dataset.theme=t;if(m)m.content=t}const l=localStorage.getItem("chrona.web.language");document.documentElement.lang=l==="zh-CN"||l==="en"?l:(navigator.languages||[]).some(x=>/^zh\\b/i.test(x))?"zh-CN":"en"}catch{}`;
var scripts = new Set(["/runtime/main.js", ...Object.values(runtimeImports)]);
var importMapHash = createHash5("sha256").update(importMap).digest("base64");
var bootScriptHash = createHash5("sha256").update(bootScript).digest("base64");
var headers = {
  "cache-control": "no-cache",
  "x-content-type-options": "nosniff",
  "referrer-policy": "same-origin",
  "content-security-policy": `default-src 'self'; script-src 'self' blob: 'sha256-${importMapHash}' 'sha256-${bootScriptHash}'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; media-src 'self' blob:; frame-src blob:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'`
};
function webAssets(root) {
  const tags = new Map;
  return async (request) => {
    const path = new URL(request.url).pathname;
    const chunk = /^\/runtime\/chunk-([A-Za-z0-9]+)\.js$/.exec(path);
    const script = scripts.has(path) || !!chunk;
    const style = path === "/style.css";
    const name = script || style ? path.slice(1) : "index.html";
    const file = Bun.file(join7(root, name));
    if (!await file.exists())
      return new Response("Not found", { status: 404 });
    const body = name === "index.html" ? (await file.text()).replace("<!--CHRONA_IMPORT_MAP-->", `<script type="importmap">${importMap}</script>`) : file;
    const mime = script ? "text/javascript" : style ? "text/css" : "text/html";
    const output = new Headers({ ...headers, "content-type": `${mime}; charset=utf-8` });
    if (script || style) {
      let tag = tags.get(path);
      if (!tag) {
        tag = `"${chunk?.[1] ?? createHash5("sha256").update(await file.bytes()).digest("hex")}"`;
        tags.set(path, tag);
      }
      if (chunk)
        output.set("cache-control", "public, max-age=31536000, immutable");
      output.set("etag", tag);
      if (request.headers.get("if-none-match")?.split(/,\s*/).includes(tag))
        return new Response(null, { status: 304, headers: output });
    }
    return new Response(request.method === "HEAD" ? null : body, { headers: output });
  };
}

// provider-dashboard.ts
import { readItems as readItems4 } from "chrona";
var remoteHosts = array(object({ slug: string2(), name: string2(), endpoint: string2(), enabled: boolean2(), tokenConfigured: boolean2() }));
var environment = object({
  locality: _enum(["local", "remote"]),
  hostId: string2().min(1),
  hostName: string2(),
  driver: string2(),
  driverLabel: string2(),
  platform: string2(),
  defaultCwd: string2(),
  directoryPolicy: object({ mode: _enum(["restricted", "unrestricted"]), allowedRoots: array(string2()) })
});
var modelsPage = object({ defaultModel: string2().nullable(), nextCursor: string2().min(1).nullable(), models: array(object({
  id: string2(),
  label: string2(),
  effort: object({ options: array(string2()), default: string2().nullable() }).nullable()
})).max(100) });
var contract = object({ admission: object({ visibility: array(string2()), readOnly: boolean2().optional() }) });
var noCapabilities = { conversation: false, completion: false, resume: false, images: false };
async function bounded(work, ms) {
  let timer;
  try {
    return await Promise.race([work, new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error("\u63A2\u6D4B\u8D85\u65F6")), ms);
    })]);
  } finally {
    clearTimeout(timer);
  }
}
function reason(error) {
  return error instanceof ZodError ? "\u63A2\u6D4B\u54CD\u5E94\u683C\u5F0F\u65E0\u6548" : (error instanceof Error ? error.message : String(error)).slice(0, 300);
}
function supports(provider, query) {
  return provider.inspections?.some((item) => item.query === query && item.scope === "provider" && item.version === 1);
}
async function inspect(call, providerId, query, args = {}, timeoutMs = 4500) {
  const result = await bounded(call("agent.inspect", { providerId, query, version: 1, args }, { timeoutMs }), timeoutMs);
  return object({ query: literal(query), version: literal(1), data: unknown() }).parse(result).data;
}
async function modelCatalog(call, provider) {
  try {
    const models = new Map, cursors = new Set;
    const deadline = Date.now() + 20000;
    let cursor = null, defaultModel = null;
    for (let page = 0;page < 50; page++) {
      const remaining = deadline - Date.now();
      if (remaining <= 0)
        throw new Error("\u6A21\u578B\u76EE\u5F55\u8BFB\u53D6\u8D85\u65F6");
      const result = modelsPage.parse(await inspect(call, provider.id, "models", cursor ? { cursor } : {}, remaining));
      defaultModel ??= result.defaultModel;
      for (const model of result.models)
        models.set(model.id, model);
      cursor = result.nextCursor;
      if (!cursor)
        break;
      if (cursors.has(cursor))
        throw new Error("\u6A21\u578B\u76EE\u5F55\u5206\u9875\u6E38\u6807\u91CD\u590D");
      cursors.add(cursor);
    }
    return { defaultModel, models: [...models.values()], ...cursor ? { modelsTruncated: true } : {} };
  } catch (error) {
    return { defaultModel: null, models: [], modelsError: reason(error) };
  }
}
async function discover(call, modules, name, tool, ownerOnly = false, requireReadOnly = true) {
  const module = modules.find((row) => row.name === name && row.status === "active" && row.activeHash);
  if (!module?.activeHash)
    return null;
  const target = { moduleId: module.id, tool };
  const exact = contract.safeParse(await bounded(call("modules.tools", { target }, { timeoutMs: 2500 }), 2500));
  if (!exact.success || requireReadOnly && !exact.data.admission.readOnly || !exact.data.admission.visibility.includes("owner") || ownerOnly && exact.data.admission.visibility.length !== 1)
    return null;
  return { link: { id: module.id, name: module.name }, target, pin: { moduleId: module.id, hash: module.activeHash } };
}
async function providerModels(call, id, hash) {
  const result = await bounded(call("agent.providers", { id }, { timeoutMs: 4500 }), 4500);
  const provider = result.items.find((item) => item.id === id && item.hash === hash);
  if (!provider?.available || !supports(provider, "models"))
    throw new Error("\u6267\u884C\u8282\u70B9\u6216\u9A71\u52A8\u5F53\u524D\u4E0D\u53EF\u7528");
  return modelCatalog(call, provider);
}
async function providerDashboard(call, deferModels = false) {
  const list = (target, args = {}) => bounded(call(target, args, { timeoutMs: 4500 }), 4500);
  const [providers, modules] = await Promise.all([readItems4(list, "agent.providers"), readItems4(list, "modules.list")]);
  const [chat, remote] = await Promise.all([
    discover(call, modules, "chat", "settings", true, false).catch(() => null),
    discover(call, modules, "remote", "hosts", true).catch(() => null)
  ]);
  const optionalCall = (entry, args = {}) => bounded(call(entry.target, args, { expectedTarget: entry.pin, timeoutMs: 5000 }), 5000);
  const configured = remote ? optionalCall(remote).then((value) => remoteHosts.parse(value)).catch(() => null) : Promise.resolve(null);
  const preference = chat ? optionalCall(chat, { action: "read" }).then((value) => {
    const raw = object({ values: object({ defaultProvider: string2().nullable().optional() }) }).parse(value).values.defaultProvider;
    return raw ? raw : null;
  }).catch(() => null) : Promise.resolve(null);
  const probes = Promise.all(providers.map(async (provider) => {
    const [env, catalog] = await Promise.all([
      provider.available && supports(provider, "environment") ? inspect(call, provider.id, "environment").then((value) => ({ data: environment.parse(value) })).catch((error) => ({ error: reason(error) })) : undefined,
      provider.available && supports(provider, "models") ? deferModels ? { defaultModel: null, models: [], modelsPending: true } : modelCatalog(call, provider) : { defaultModel: null, models: [] }
    ]);
    return { provider, env, catalog };
  }));
  const [preferred, records, results] = await Promise.all([preference, configured, probes]);
  const hosts = new Map;
  const items = [];
  const group = (locality, hostId, hostName) => {
    const key = `${locality}:${hostId}`;
    const host = hosts.get(key) ?? { key, locality, hostId, hostName, drivers: [] };
    hosts.set(key, host);
    return host;
  };
  for (const { provider, env, catalog } of results) {
    const moduleName = modules.find((module) => module.id === provider.moduleId)?.name ?? provider.name;
    const data = env && "data" in env ? env.data : undefined;
    const inspectError = env && "error" in env ? env.error : undefined;
    const remoteId = moduleName === "remote" ? /^remote-(.+)-([a-z0-9]+)$/.exec(provider.id) : null;
    const record = records?.find((host) => data?.locality === "remote" && data.hostId === host.slug) ?? records?.find((host) => remoteId?.[1] === host.slug.replaceAll("_", "-"));
    const { id, name, moduleId, hash } = provider;
    const available = provider.available && !inspectError;
    items.push({ id, name, moduleId, hash, available });
    const localPi = moduleName === "pi" || provider.id === "pi";
    const locality = data?.locality ?? (record || remoteId ? "remote" : "local");
    const hostId = record?.slug ?? data?.hostId ?? remoteId?.[1] ?? (localPi ? "local" : `module:${provider.moduleId}`);
    const host = group(locality, hostId, record?.name ?? (locality === "local" && hostId === "local" ? "\u672C\u673A" : data?.hostName ?? remoteId?.[1] ?? moduleName));
    if (data)
      Object.assign(host, { ...locality === "local" ? { hostname: data.hostName } : {}, platform: data.platform, defaultCwd: data.defaultCwd, directoryPolicy: data.directoryPolicy });
    const driver = data?.driver ?? remoteId?.[2] ?? (localPi ? "pi" : provider.id);
    host.drivers.push({
      id: provider.id,
      name: provider.name,
      moduleId: provider.moduleId,
      moduleName,
      registered: true,
      driver,
      driverLabel: data?.driverLabel ?? (driver === "pi" ? "Pi" : driver),
      available,
      statusState: available ? "online" : "offline",
      statusReason: inspectError ?? (available ? undefined : "\u6267\u884C\u8282\u70B9\u6216\u9A71\u52A8\u5F53\u524D\u4E0D\u53EF\u7528"),
      capabilities: provider.capabilities,
      ...catalog
    });
    if (locality === "remote" && remote?.link.id === provider.moduleId)
      host.manageModule = remote.link;
  }
  for (const record of records ?? []) {
    const host = group("remote", record.slug, record.name), module = remote.link;
    Object.assign(host, { endpoint: record.endpoint, enabled: record.enabled, tokenConfigured: record.tokenConfigured, manageModule: module });
    if (!host.drivers.length)
      host.drivers.push({
        id: `remote-${record.slug.replaceAll("_", "-")}-pi`,
        name: `${record.name} \xB7 Pi`,
        driver: "pi",
        driverLabel: "Pi",
        moduleId: module.id,
        moduleName: module.name,
        available: false,
        registered: false,
        statusState: "offline",
        statusReason: "\u9A71\u52A8\u5C1A\u672A\u6CE8\u518C",
        capabilities: noCapabilities,
        defaultModel: null,
        models: []
      });
    for (const driver of host.drivers) {
      if (!record.enabled)
        Object.assign(driver, { statusState: "disabled", available: false, statusReason: "\u8FDC\u7AEF\u8282\u70B9\u5DF2\u505C\u7528" });
      else if (!record.tokenConfigured)
        Object.assign(driver, { statusState: "missing_credentials", available: false, statusReason: "\u8BF7\u5728\u8FDC\u7AEF\u4E3B\u673A\u8BBE\u7F6E\u4E2D\u5F55\u5165 Token" });
    }
  }
  return {
    preferred,
    chatModule: chat?.link ?? null,
    remoteModule: remote?.link ?? null,
    items,
    hosts: [...hosts.values()].sort((a, b) => Number(b.key === "local:local") - Number(a.key === "local:local") || a.hostName.localeCompare(b.hostName))
  };
}

// file-preview.ts
import { createHash as createHash6, randomBytes as randomBytes3 } from "crypto";
var id = string2().min(1).max(150);
var runSelection = strictObject({ id, runId: id });
var selection = strictObject({
  providerId: id,
  path: string2().min(1).max(4096),
  baseDir: string2().min(1).max(4096).optional(),
  action: _enum(["stat", "list"]),
  run: runSelection.optional()
});
var providerEntries = object({ items: array(object({ id, inspections: array(object({ query: string2(), version: number2(), scope: string2() })).optional() })) });
var legacyOffer = object({ data: object({ port: number2().int().min(1).max(65535), ref: uuid2() }) });
var transferOffer = object({ data: object({ port: number2().int().min(1).max(65535) }) });
var file = object({ kind: _enum(["image", "text", "binary"]), path: string2(), name: string2(), size: number2().int().nonnegative(), revision: string2().max(160), mime: string2() });
var directory = object({ kind: literal("directory"), path: string2(), name: string2() });
var allowedMime = /^(?:image\/(?:png|jpeg|gif|webp|avif|bmp|x-icon|svg\+xml)|text\/plain(?:; charset=utf-8)?|application\/octet-stream)$/i;
var safeHeaders = { "cache-control": "private, no-store", "x-content-type-options": "nosniff", "content-security-policy": "sandbox; default-src 'none'", "referrer-policy": "no-referrer" };
var owner2 = (request) => createHash6("sha256").update(JSON.stringify([request.headers.get("cookie"), request.headers.get("authorization")])).digest("hex");
var host = object({ locality: _enum(["local", "remote"]), hostId: id, hostName: string2() });
var catalogSchema = object({
  providers: providerEntries.shape.items.element.extend({ available: boolean2() }).array(),
  configs: record(string2(), object({ offline: boolean2().optional(), environment: host.extend({
    defaultCwd: string2(),
    directoryPolicy: object({ allowedRoots: array(string2()) })
  }).nullish() }).nullish()),
  projects: array(object({ name: string2(), archived: boolean2().optional(), binding: host.extend({ path: string2() }).nullish() }))
});
function fileRoots(catalog) {
  const { json } = object({ json: string2() }).parse(catalog);
  const { providers, configs, projects } = catalogSchema.parse(JSON.parse(json));
  return providers.flatMap((provider) => {
    const config = configs[provider.id], env = config?.environment;
    if (!env || !provider.available || config.offline || !provider.inspections?.some((i) => i.scope === "provider" && i.query === "preview" && [1, 2].includes(i.version)))
      return [];
    const paths = new Map;
    for (const path of [env.defaultCwd, ...env.directoryPolicy.allowedRoots])
      if (path)
        paths.set(path, "");
    for (const project of projects)
      if (!project.archived && project.binding && project.binding.locality === env.locality && project.binding.hostId === env.hostId)
        paths.set(project.binding.path, project.name);
    return [...paths].map(([path, project]) => ({ providerId: provider.id, host: env.hostName, binding: JSON.stringify([env.locality, env.hostId]), path, project }));
  });
}
function createFilePreview(inspect, providers, inspectRun) {
  const links = new Map;
  async function provider(input, request, scope, version, revision) {
    const { providerId, run, baseDir, ...args } = input;
    const range = request.headers.get("range");
    if (range !== null && range.length > 80)
      return Response.json({ code: "invalid" }, { status: 400 });
    const token = version >= 2 ? randomBytes3(32).toString("hex") : undefined;
    const preview = {
      ...args,
      ...scope === "provider" && baseDir && { baseDir },
      ...revision !== undefined && { action: "content", revision, ...range !== null && { range } },
      ...token && { token }
    };
    let result;
    if (scope === "run") {
      if (!run || !inspectRun)
        return Response.json({ code: "forbidden" }, { status: 403 });
      result = await inspectRun({ ...run, providerId, preview });
    } else
      result = await inspect({ providerId, query: "preview", version, args: preview });
    if (version >= 2) {
      const { data } = transferOffer.parse(result);
      return fetch(`http://127.0.0.1:${data.port}/file`, { headers: { authorization: `Bearer ${token}` }, redirect: "error", signal: request.signal, proxy: "" });
    }
    const { data } = legacyOffer.parse(result);
    return fetch(`http://127.0.0.1:${data.port}/${data.ref}`, { redirect: "error", signal: request.signal, proxy: "" });
  }
  async function failure(response) {
    const raw = await response.json().catch(() => null);
    const code = object({ code: _enum(["invalid", "forbidden", "not_found", "conflict", "capacity", "provider_offline", "directory_restricted", "permission_denied", "provider_upgrade_required"]) }).safeParse(raw);
    const fallback = { 400: "invalid", 401: "provider_auth", 403: "forbidden", 404: "provider_upgrade_required", 409: "conflict", 429: "capacity" };
    return Response.json({ code: code.success ? code.data.code : fallback[response.status] ?? "unavailable" }, { status: response.status, headers: safeHeaders });
  }
  return {
    async open(request) {
      const input = selection.parse(await request.json());
      const declaration = providerEntries.parse(await providers({ id: input.providerId, declarationsOnly: true }));
      const inspections = declaration.items.find((item) => item.id === input.providerId)?.inspections ?? [];
      const supports = (version, scope) => inspections.some((item) => item.query === "preview" && item.scope === scope && item.version === version);
      const scope = supports(2, "run") ? "run" : "provider";
      const version = scope === "run" ? 2 : supports(3, "provider") ? 3 : supports(2, "provider") ? 2 : supports(1, "provider") ? 1 : 0;
      if (!version)
        return Response.json({ code: "provider_upgrade_required" }, { status: 503, headers: safeHeaders });
      const response = await provider(input, request, scope, version);
      if (!response.ok)
        return failure(response);
      const data = await response.json();
      if (input.action === "list")
        return Response.json(data, { headers: safeHeaders });
      const entry = union([file, directory]).parse(data);
      if (entry.kind === "directory")
        return Response.json(entry, { headers: safeHeaders });
      const now = Date.now();
      for (const [ref, link] of links)
        if (link.expires <= now)
          links.delete(ref);
      if (links.size >= 256)
        return Response.json({ code: "capacity" }, { status: 429, headers: safeHeaders });
      const ref = crypto.randomUUID();
      links.set(ref, { identity: owner2(request), expires: now + 120000, input: { ...input, path: entry.path, baseDir: undefined }, file: entry, version, scope });
      const text = version === 3 && entry.kind === "text" && entry.size <= 32768 ? string2().max(32768).optional().parse(data.text) : undefined;
      return Response.json({ ...entry, text, expires: now + 120000, url: `/api/web/file-preview/${ref}` }, { headers: safeHeaders });
    },
    async content(request, ref) {
      const link = links.get(ref);
      if (!link || link.identity !== owner2(request) || link.expires <= Date.now())
        return Response.json({ code: "preview_expired" }, { status: 404, headers: safeHeaders });
      const response = await provider(link.input, request, link.scope, link.version, link.file.revision);
      if (response.status === 416)
        return new Response(null, { status: 416, headers: { ...safeHeaders, "content-range": response.headers.get("content-range") ?? "" } });
      if (!response.ok)
        return failure(response);
      const mime = response.headers.get("content-type") ?? "";
      if (!allowedMime.test(mime)) {
        await response.body?.cancel();
        return Response.json({ code: "invalid" }, { status: 502, headers: safeHeaders });
      }
      const headers = new Headers(safeHeaders);
      headers.set("content-type", mime);
      if (link.file.kind === "binary" && !/\.(?:pdf|mp3|wav|ogg|m4a|mp4|webm|mov)$/i.test(link.file.name))
        headers.set("content-disposition", "attachment");
      for (const name of ["content-length", "content-range", "accept-ranges"]) {
        const value = response.headers.get(name);
        if (value)
          headers.set(name, value);
      }
      return new Response(response.body, { status: response.status, headers });
    }
  };
}

// index.ts
var filePreview = createFilePreview((args) => chrona.call("agent.inspect", args), (args) => chrona.call("agent.providers", args), async (args) => {
  const chat = await pages.getActive("chat", "main");
  if (!chat)
    throw Object.assign(new Error("Chat is unavailable"), { code: "unavailable" });
  return chrona.call({ moduleId: chat.moduleId, tool: "run-file-preview" }, args, { expectedTarget: { moduleId: chat.moduleId, hash: chat.hash } });
});
var call = (target, args = {}, options = {}) => applicationCall(target, Object.fromEntries(Object.entries(args).filter(([, value]) => value !== undefined)), options);
var STATUS = { forbidden: 403, not_found: 404, invalid: 400, undeclared: 403, cycle: 409, conflict: 409, page_revision_changed: 409, unknown: 409, unavailable: 503 };
var NO_ROUTE = Symbol("no-route");
var streams = new Set;
var encoder = new TextEncoder;
var ping;
var streamId = crypto.randomUUID();
var sequence = 0;
var scopes = ["today", "approvals", "runs", "modules", "pages", "settings", "recent-chat"];
function removeStream(stream) {
  streams.delete(stream);
  if (!streams.size && ping) {
    clearInterval(ping);
    ping = undefined;
  }
}
function send(chunk) {
  const bytes = encoder.encode(chunk);
  for (const stream of streams)
    try {
      stream.enqueue(bytes);
    } catch (error) {
      console.error(JSON.stringify({ component: "web", event: "sse_write_failed", error: String(error) }));
      removeStream(stream);
    }
}
function broadcast(event) {
  send(`id: ${streamId}:${++sequence}
data: ${JSON.stringify(event)}

`);
}
function invalidate(...updated) {
  broadcast({ type: "system.invalidate", scopes: updated });
}
var reports = new Map;
var healthReport = discriminatedUnion("state", [
  object({ state: literal("clear") }).strict(),
  object({
    state: literal("degraded"),
    capability: string2().regex(/^[a-z][a-z0-9-]{0,60}$/),
    reason: _enum(["unconfigured", "disconnected", "unavailable", "failed"])
  }).strict()
]);
function reported(app) {
  const report = reports.get(app.id);
  if (!report || report.hash !== app.activeHash || Date.now() - Date.parse(report.at) >= 600000)
    return app;
  return { ...app, report };
}
async function checkedRegistration(app, registration) {
  const expected = registration?.keys?.["web.page-set"];
  if (app.status !== "active" || registration?.state !== "ready" || !expected?.length)
    return registration;
  const missing = await pages.missing(app, expected);
  return missing.length ? { ...registration, state: "failed", reason: "missing", missing } : registration;
}
async function statusInventory() {
  const apps = await readItems5(call, "modules.list", { detail: true });
  return Promise.all(apps.map(async (app) => {
    if (app.health?.registration)
      app.health.registration = await checkedRegistration(app, app.health.registration);
    return reported(app);
  }));
}
var repairs = new Map;
var checkAfter = 0;
async function repairMissingPages() {
  if (Date.now() < checkAfter)
    return;
  checkAfter = Date.now() + 30000;
  const apps = await statusInventory();
  for (const id of repairs.keys())
    if (!apps.some((app) => app.id === id))
      repairs.delete(id);
  for (const app of apps) {
    if (!app.activeHash || app.health?.registration?.reason !== "missing") {
      if (app.health?.registration?.state === "ready")
        repairs.delete(app.id);
      continue;
    }
    if (repairs.get(app.id) === app.activeHash)
      continue;
    await call("modules.register", { moduleId: app.id, hash: app.activeHash }, { key: crypto.randomUUID() });
    repairs.set(app.id, app.activeHash);
  }
}
var readApprovals = () => readItems5(call, "approvals.list");
var readRuns = () => readItems5(call, "activity.runs");
var watched;
async function detectChanges() {
  if (!streams.size) {
    watched = undefined;
    return;
  }
  const next = (await Promise.all([readApprovals(), readRuns()])).map((value) => JSON.stringify(value));
  if (watched && watched[0] !== next[0])
    invalidate("today", "approvals");
  if (watched && watched[1] !== next[1])
    invalidate("today", "runs");
  watched = next;
  await repairMissingPages();
}
var polling = false;
setInterval(() => {
  if (polling)
    return;
  polling = true;
  detectChanges().catch((error) => console.error(JSON.stringify({ component: "web", event: "system_poll_failed", error: String(error).slice(0, 300) }))).finally(() => {
    polling = false;
  });
}, 1000);
function events() {
  let controller;
  const body = new ReadableStream({
    start(stream) {
      controller = stream;
      streams.add(stream);
      stream.enqueue(encoder.encode(`: connected

`));
      ping ??= setInterval(() => send(`: ping

`), 5000);
    },
    cancel() {
      removeStream(controller);
    }
  });
  return new Response(body, { headers: { "content-type": "text/event-stream", "cache-control": "no-cache", "x-chrona-reconnect": "update", "x-accel-buffering": "no" } });
}
var pages = createPages({
  dataDir: chrona.paths.data,
  moduleDir: chrona.paths.module,
  modules: () => readItems5(call, "modules.list"),
  toolInventory: () => readItems5(call, "modules.tools", { detail: true }),
  tools: async (module) => {
    const tools = await readItems5(call, "modules.tools", { query: module, detail: true });
    return new Map(tools.filter((tool) => (tool.label ?? (typeof tool.target === "string" ? tool.target : "")).startsWith(`${module}.`)).map((tool) => [(tool.label ?? (typeof tool.target === "string" ? tool.target : "")).slice(module.length + 1), tool]));
  }
});
on("tool", async (event) => {
  if (event.id === "today")
    return { result: event.caller ? await todayView(call, async () => (await recentChat()).map((row) => ({
      ...row,
      status: row.runState ?? "idle",
      lastActivityAt: row.updatedAt
    }))) : { ignored: "no caller" } };
  if (event.id === "remote-entry" || event.id === "cloudflare-entry") {
    if (event.caller?.kind !== "module" || event.caller.module !== "device-access") {
      throw Object.assign(new Error("Device Access module required"), { code: "forbidden" });
    }
    const { origin, cloudflare } = object({ origin: string2().nullable(), cloudflare: boolean2().optional() }).strict().parse(event.args);
    if (origin === null) {
      webHttp.closeRemote();
      return { result: { port: null } };
    }
    return { result: { port: webHttp.openRemote(origin, event.id === "cloudflare-entry" || cloudflare) } };
  }
  if (event.id === "publish") {
    const caller = event.caller;
    if (caller?.kind !== "module" || !caller.module || !caller.moduleId)
      throw Object.assign(new Error("Module identity required"), { code: "forbidden" });
    const input = object({ topic: string2().min(1).max(120), payload: record(string2(), unknown()).optional(), invalidate: array(string2()).optional() }).strict().parse(event.args);
    if (input.topic === "app.health") {
      if (!caller.hash)
        throw new Error("Missing reporting version");
      const report = healthReport.parse(input.payload);
      if (report.state === "degraded") {
        reports.delete(caller.moduleId);
        reports.set(caller.moduleId, { hash: caller.hash, capability: report.capability, reason: report.reason, at: new Date().toISOString() });
        if (reports.size > 256)
          reports.delete(reports.keys().next().value);
      } else if (reports.get(caller.moduleId)?.hash === caller.hash)
        reports.delete(caller.moduleId);
      invalidate("modules");
    }
    broadcast({ type: "module.event", moduleId: caller.moduleId, module: caller.module, topic: input.topic, payload: input.payload ?? null, at: new Date().toISOString() });
    const updated = scopes.filter((scope) => input.invalidate?.includes(scope));
    if (updated.length)
      invalidate(...updated);
    return { result: { subscribers: streams.size } };
  }
  const result = event.caller || event.id === "catalog" ? await pages.tool(event.id, event.args, event.caller) : { ignored: "no caller" };
  if (event.caller && ["page-set", "page-remove"].includes(event.id))
    invalidate("pages", "modules");
  return { result };
});
async function recentChat(inventory = listPages()) {
  const page = (await inventory).find((page) => page.module === "chat" && page.id === "main");
  if (!page)
    return [];
  const reply = await applicationCall({ moduleId: page.moduleId, tool: "list" }, {}, { expectedTarget: { moduleId: page.moduleId } });
  const rows = object({ items: array(object({
    id: string2(),
    title: string2(),
    updatedAt: string2(),
    archived: boolean2().optional(),
    runState: string2().optional(),
    queuePaused: boolean2().optional(),
    needsCheck: boolean2().optional()
  })) }).parse(JSON.parse(reply.json)).items;
  const sorted = rows.filter((row) => !row.archived).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  return sorted.filter((row, index) => index < 5 || row.runState === "waiting" || row.queuePaused || row.needsCheck);
}
async function getSettings() {
  return settingsView2(call);
}
async function approvalRoute({ request, path, body }) {
  if (request.method === "POST" && path[0] === "approvals" && path[2] === "resolve" && path.length === 3) {
    if (Object.keys(body).some((key) => key !== "decision") || body.decision !== "approve" && body.decision !== "deny")
      throw Object.assign(new Error("\u5BA1\u6279\u53C2\u6570\u65E0\u6548"), { code: "invalid" });
    const result = await call("approvals.resolve", { approval: path[1], decision: body.decision });
    invalidate("today", "approvals", "runs", "modules");
    return result;
  }
  return NO_ROUTE;
}
async function secretRoute({ request, path, body }) {
  if (request.method !== "POST" || path[0] !== "secrets")
    return NO_ROUTE;
  if (path.length === 2)
    return call("secrets.set", { name: path[1], value: body.value, merge: true });
  if (path[2] === "remove" && path.length === 3)
    return call("secrets.remove", { name: path[1], ...typeof body.field === "string" ? { field: body.field } : {} });
  if (path[2] === "authorize" && path.length === 3)
    return call("secrets.authorize", { name: path[1], provider: body.provider, scopes: typeof body.scopes === "string" ? body.scopes.split(/\s+/).filter(Boolean) : body.scopes, ...body.account ? { account: body.account } : {} });
  return NO_ROUTE;
}
async function moduleSettings(moduleId, body) {
  const parsed = body === undefined ? undefined : settingsAction.safeParse(body);
  if (parsed && !parsed.success)
    throw Object.assign(new Error("\u8BBE\u7F6E\u64CD\u4F5C\u683C\u5F0F\u65E0\u6548"), { code: "invalid" });
  const action = parsed?.data ?? { action: "read" };
  const [modules, secrets] = await Promise.all([
    readItems5(call, "modules.list"),
    readItems5(call, "secrets.list")
  ]);
  const module = modules.find((item) => item.id === moduleId);
  if (!module)
    throw Object.assign(new Error("\u6CA1\u6709\u8FD9\u4E2A\u6A21\u5757"), { code: "not_found" });
  const credentials = secrets.filter((secret) => secret.modules.includes(module.name)).map(({ name, configured }) => ({ name, configured }));
  const target = { moduleId, tool: "settings" };
  const reference = await call("modules.tools", { target }).catch((error) => {
    if (error && typeof error === "object" && "code" in error && error.code === "not_found")
      return null;
    throw error;
  });
  const visibility = reference?.admission?.visibility;
  if (visibility?.length !== 1 || visibility[0] !== "owner" || !Object.hasOwn(reference?.inputSchema?.properties ?? {}, "action")) {
    if (body)
      throw Object.assign(new Error("\u6B64\u6A21\u5757\u6CA1\u6709\u8BBE\u7F6E\u5DE5\u5177"), { code: "not_found" });
    return { supported: false, credentials };
  }
  const result = await applicationCall(target, action, { expectedTarget: { moduleId, ...reference?.source?.hash ? { hash: reference.source.hash } : {} } });
  const resultOnly = action.action === "item-action" || action.action === "validate" || action.action === "test-connection";
  const response = (resultOnly ? settingsActionResult : settingsView).safeParse(result);
  if (!response.success)
    throw Object.assign(new Error("\u6A21\u5757\u8BBE\u7F6E\u54CD\u5E94\u683C\u5F0F\u65E0\u6548"), { code: "unavailable" });
  return resultOnly ? response.data : { supported: true, credentials, view: response.data };
}
var MODULE_ROUTES = {
  "GET diagnostics": async (module) => {
    const items = await readItems5(call, "modules.health", { moduleId: chrona.dependencies[module] ?? module, detail: true });
    for (const row of items)
      if (row.registration)
        row.registration = await checkedRegistration({ id: row.moduleId, name: row.module, activeHash: row.activeHash, status: row.configuredStatus }, row.registration);
    return items;
  },
  "GET overview": (module) => appOverview(call, module),
  "GET summary": async (module) => {
    const summary = await appOverview(call, module, true);
    const app = summary.app;
    if (app?.health?.registration)
      app.health.registration = await checkedRegistration(app, app.health.registration);
    return app ? { ...summary, app: reported(app) } : summary;
  },
  "GET settings": (module) => moduleSettings(module),
  "POST settings": (module, body) => moduleSettings(module, body),
  "POST disable": (module) => call("modules.disable", { moduleId: module, reason: "\u7528\u6237\u5728\u7F51\u9875\u64CD\u4F5C" }, { key: crypto.randomUUID() }),
  "POST register": (module, body) => call("modules.register", { moduleId: module, hash: body.hash }, { key: crypto.randomUUID() }),
  "POST enable": (module) => call("modules.enable", { moduleId: module, reason: "\u7528\u6237\u5728\u7F51\u9875\u64CD\u4F5C" }, { key: crypto.randomUUID() }),
  "POST remove": (module) => call("modules.remove", { moduleId: module, reason: "\u7528\u6237\u5728\u7F51\u9875\u7533\u8BF7\u5220\u9664\u5E94\u7528" }, { key: crypto.randomUUID() }),
  "POST rollback": (module, body) => call("modules.rollback", { moduleId: module, hash: body.hash, reason: "\u7528\u6237\u5728\u7F51\u9875\u56DE\u6EDA\u5E94\u7528" }, { key: crypto.randomUUID() })
};
async function moduleRoute({ request, path, body }) {
  const route = `${request.method} ${path[2]}`;
  if (path[0] !== "modules" || path.length !== 3 || !Object.hasOwn(MODULE_ROUTES, route))
    return NO_ROUTE;
  const result = await MODULE_ROUTES[route](path[1], body);
  if (request.method === "POST")
    invalidate("modules", "pages", "today", "approvals", "settings");
  return result;
}
async function pageRoute({ request, path }) {
  if (request.method !== "GET" || path[0] !== "pages" || path.length !== 3)
    return NO_ROUTE;
  const page = await pages.get(path[1], path[2]);
  if (!page)
    throw Object.assign(new Error("\u6CA1\u6709\u8FD9\u4E2A\u9875\u9762"), { code: "not_found" });
  return page;
}
var listPages = () => pages.list(true);
var dynamicRoutes = [approvalRoute, secretRoute, moduleRoute, pageRoute];
async function api2(request, path) {
  const url = new URL(request.url), body = request.method === "POST" ? await request.json() : {};
  const context = { request, url, path, body, route: `${request.method} /${path.join("/")}` };
  const routes = {
    "GET /onboarding": () => readOnboarding(chrona.paths.data),
    "POST /onboarding": () => saveOnboarding(chrona.paths.data, body),
    "GET /onboarding/catalog": () => onboardingStore("catalog", { official: true }),
    "POST /onboarding/install": () => onboardingStore("install", object({ name: string2(), commit: string2() }).strict().parse(body)),
    "POST /onboarding/selected": () => onboardingStore("install-selected", object({ items: array(object({ name: string2(), commit: string2() }).strict()).min(1).max(20) }).strict().parse(body)),
    "GET /approvals": readApprovals,
    "GET /today": () => todayView(call, recentChat),
    "GET /today-content": () => todayView(call, recentChat, false),
    "GET /runtime": () => call("activity.runtime"),
    "GET /recent-chat": () => recentChat(),
    "GET /settings": () => getSettings(),
    "GET /kernel-update": () => call("settings.kernel-update", { action: "status" }),
    "POST /kernel-update": () => call("settings.update-source", object({
      source: string2().min(1).max(1024),
      autoCheck: boolean2(),
      autoDownload: boolean2(),
      autoInstall: boolean2()
    }).strict().parse(body)),
    "GET /file-roots": async () => {
      const page = await pages.getActive("chat", "main");
      if (!page || !matchesPageTool(page, "chat.catalog"))
        return [];
      const catalog = await applicationCall({ moduleId: page.moduleId, tool: "catalog" }, { deferModels: true }, { expectedTarget: { moduleId: page.moduleId, hash: page.hash } });
      return fileRoots(catalog);
    },
    "GET /providers": () => providerDashboard(applicationCall, true),
    "GET /provider-models": () => providerModels(applicationCall, string2().min(1).parse(url.searchParams.get("id")), string2().min(1).parse(url.searchParams.get("hash"))),
    "POST /settings": async () => {
      const result = await updateSettings(call, body);
      invalidate("settings");
      return result;
    },
    "GET /runs": readRuns,
    "GET /activity": () => call("notify.activity", { ...url.searchParams.get("module") ? { module: url.searchParams.get("module") } : {}, ...url.searchParams.get("before") ? { before: url.searchParams.get("before") } : {} }),
    "GET /modules": statusInventory,
    "GET /credentials": () => readItems5(call, "secrets.list"),
    "GET /pages": () => {
      const surface = url.searchParams.get("surface");
      return surface === "modal" || surface === "inline" ? pages.list(true, surface) : listPages();
    },
    "GET /system-apps": () => systemApps(call, url.searchParams.get("module") ?? undefined),
    "GET /tools": () => readItems5(call, "modules.tools", { query: url.searchParams.get("query") ?? undefined, audience: "user", detail: true }),
    "POST /call": () => moduleCall(body)
  };
  if (Object.hasOwn(routes, context.route))
    return routes[context.route](context);
  for (const route of dynamicRoutes) {
    const result = await route(context);
    if (result !== NO_ROUTE)
      return result;
  }
  throw Object.assign(new Error(`No route ${context.route}`), { code: "not_found" });
}
async function onboardingStore(tool, args) {
  const store = (await listPages()).find((page) => page.module === "store" && page.id === "main" && ("tools" in page) && pageToolNames(page).includes(tool));
  if (!store)
    throw Object.assign(new Error("App Store is not available"), { code: "not_found" });
  return applicationCall(`store.${tool}`, args, { expectedTarget: { moduleId: store.moduleId } });
}
async function moduleCall(body) {
  const args = body.args ?? {};
  if (typeof body.target === "object" && body.target !== null && !body.page) {
    const target = object({ moduleId: string2().min(1), tool: string2().regex(/^[a-z][a-z0-9-]{1,40}$/) }).strict().parse(body.target);
    const tool = await userTool(target);
    return applicationCall(tool.target, args, { expectedTarget: { moduleId: target.moduleId } });
  }
  const target = String(body.target);
  if (!/^[a-z][a-z0-9-]{1,40}\.[a-z][a-z0-9-]{1,40}$/.test(target) || /^(approvals|modules|settings|schedules|secrets)\./.test(target))
    throw Object.assign(new Error(`Unknown module tool ${target}`), { code: "not_found" });
  const started = performance.now(), startedAt = new Date().toISOString();
  if (body.page && typeof body.page === "object") {
    const ref = body.page;
    const pageChanged = () => Object.assign(new Error("\u9875\u9762\u6216\u5DE5\u5177\u5DF2\u53D8\u5316\uFF0C\u8BF7\u91CD\u65B0\u6253\u5F00\u9875\u9762"), { code: "page_revision_changed" });
    const page = await pages.binding(ref.module, ref.id, ref.revision).catch((error) => {
      if (error.code === "conflict")
        throw pageChanged();
      throw error;
    });
    const pageReadyMs = performance.now() - started;
    if (!page || !matchesPageTool(page, target))
      throw pageChanged();
    try {
      return await pageCall(target, args, { moduleId: page.moduleId, hash: page.hash }, { started, startedAt, pageReadyMs });
    } catch (error) {
      const failure = error;
      if (failure.code === "not_found" || failure.code === "conflict" && failure.message === "Registered target identity or version changed; register again")
        throw pageChanged();
      throw error;
    }
  }
  if (["notify.feedback", "notify.retry", "notify.routing", "notify.settings"].includes(target))
    return call(target, args);
  const tool = await userTool(target);
  return applicationCall(tool.target, args, tool.moduleId ? { expectedTarget: { moduleId: tool.moduleId } } : undefined);
}
function matchesPageTool(page, target) {
  const name = target.slice(page.module.length + 1);
  return target.startsWith(`${page.module}.`) && name !== page.transfer?.tool && pageToolNames(page).includes(name);
}
async function pageCall(target, args, expectedTarget, timing) {
  try {
    return await applicationCall(target, args, { expectedTarget });
  } finally {
    if (target === "chat.catalog")
      console.error(JSON.stringify({
        component: "web",
        event: "catalog_timing",
        startedAt: timing.startedAt,
        pageReadyMs: timing.pageReadyMs,
        callMs: performance.now() - timing.started - timing.pageReadyMs,
        durationMs: performance.now() - timing.started
      }));
  }
}
async function userTool(target) {
  const query = typeof target === "string" ? target : target.tool;
  const tools = await readItems5(call, "modules.tools", { query, audience: "user", detail: true });
  const tool = tools.find((tool) => typeof target === "string" ? (tool.label ?? (typeof tool.target === "string" ? tool.target : "")) === target : typeof tool.target === "object" && tool.target.moduleId === target.moduleId && tool.target.tool === target.tool);
  const label = tool?.label ?? (typeof tool?.target === "string" ? tool.target : "");
  if (!tool || label.startsWith("store.") || typeof tool.target === "object" && !label) {
    throw Object.assign(new Error(`Unknown user tool ${target}`), { code: "not_found" });
  }
  return tool;
}
function validPageContentRef(ref, module) {
  return ref.startsWith(`${module}/`) && !ref.split("/").some((part) => !part || part === "." || part === "..") && !ref.includes("\\") && !Array.from(ref).some((char) => char < " ");
}
function rasterResponse(file, imageHeaders) {
  if (!file)
    return new Response("\u6CA1\u6709\u8FD9\u5F20\u56FE\u7247", { status: 404, headers: imageHeaders });
  if (!["image/png", "image/jpeg", "image/gif", "image/webp"].includes(file.mime))
    return new Response("\u4E0D\u652F\u6301\u7684\u56FE\u7247\u7C7B\u578B", { status: 403, headers: imageHeaders });
  const bytes = decodeBase64(file.base64, 8 * 1024 * 1024);
  const raster = file.mime === "image/png" ? bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) : file.mime === "image/jpeg" ? bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255 : file.mime === "image/gif" ? ["GIF87a", "GIF89a"].includes(bytes.subarray(0, 6).toString()) : bytes.subarray(0, 4).toString() === "RIFF" && bytes.subarray(8, 12).toString() === "WEBP";
  if (!raster)
    return new Response("\u56FE\u7247\u5185\u5BB9\u65E0\u6548", { status: 403, headers: imageHeaders });
  return new Response(bytes, { headers: { ...imageHeaders, "content-type": file.mime } });
}
async function pageContentResponse(request, module, id) {
  const imageHeaders = { "x-content-type-options": "nosniff", "content-security-policy": "sandbox; default-src 'none'", "cache-control": "private, no-cache" };
  try {
    const page = await pages.getActive(module, id);
    if (!page)
      return new Response("\u6CA1\u6709\u8FD9\u5F20\u56FE\u7247", { status: 404, headers: imageHeaders });
    const url = new URL(request.url);
    if (url.searchParams.get("revision") !== page.revision)
      throw Object.assign(new Error("\u9875\u9762\u7248\u672C\u5DF2\u53D8\u5316"), { code: "conflict" });
    const ref = url.searchParams.get("ref") ?? "";
    if (!page.content || !validPageContentRef(ref, page.module))
      return new Response("\u53EA\u80FD\u8BFB\u53D6\u672C\u5E94\u7528\u58F0\u660E\u7684\u56FE\u7247", { status: 403, headers: imageHeaders });
    const file = await chrona.call({ moduleId: page.moduleId, tool: page.content.tool }, { ref }, { expectedTarget: { moduleId: page.moduleId, hash: page.hash } });
    return rasterResponse(file, imageHeaders);
  } catch (error) {
    console.error(JSON.stringify({ component: "web", event: "page_content_failed", module, id, error: String(error) }));
    const { code } = error;
    const status = code === "conflict" ? 409 : code === "not_found" ? 404 : 502;
    return new Response(status === 409 ? "\u9875\u9762\u5DF2\u5931\u6548\uFF0C\u8BF7\u6062\u590D\u5E94\u7528\u6216\u91CD\u65B0\u767B\u8BB0\u9875\u9762" : status === 404 ? "\u6CA1\u6709\u8FD9\u5F20\u56FE\u7247" : "\u9875\u9762\u72B6\u6001\u8BFB\u53D6\u5931\u8D25\uFF0C\u8BF7\u7A0D\u540E\u6838\u5BF9", { status, headers: imageHeaders });
  }
}
function apiError(error) {
  console.error(JSON.stringify({ component: "web", event: "api_failed", error: String(error) }));
  const { code = "failed", message = "failed" } = error;
  return Response.json({ code, message }, { status: STATUS[code] ?? 502 });
}
async function pageSourceResponse(request, module, id, asset, revision) {
  try {
    const page = await pages.getActive(module, id);
    if (!page)
      throw Object.assign(new Error("\u9875\u9762\u4E0D\u5B58\u5728"), { code: "not_found" });
    if ((revision ?? new URL(request.url).searchParams.get("revision")) !== page.revision)
      throw Object.assign(new Error("\u9875\u9762\u7248\u672C\u5DF2\u53D8\u5316"), { code: "conflict" });
    const { javascript, css, vendorCss, vendorJavascript } = page.resources;
    if (asset === "style") {
      const stylesheet = (await Promise.all([vendorCss, css].flatMap((hash) => hash ? [pages.readResource(hash)] : []))).join(`
`);
      const body = stylesheet ? `@layer module-custom { @scope ([data-chrona-app=${JSON.stringify(page.module)}][data-chrona-revision=${JSON.stringify(page.revision)}]) {
${stylesheet}
} }` : "";
      return pageAsset(body, "text/css");
    }
    const hash = asset === "source" ? javascript : vendorJavascript?.[asset];
    if (!hash)
      throw Object.assign(new Error("\u9875\u9762\u8D44\u6E90\u4E0D\u5B58\u5728"), { code: "not_found" });
    const body = await pages.readResource(hash);
    return pageAsset(vendorJavascript ? shareVendorImports(body, vendorJavascript) : body, "text/javascript");
  } catch (error) {
    return apiError(error);
  }
}
function pageAsset(body, media) {
  return new Response(body, { headers: {
    "content-type": `${media}; charset=utf-8`,
    "cache-control": "private, max-age=31536000, immutable",
    "x-content-type-options": "nosniff"
  } });
}
async function sharedVendor(bundle, name) {
  try {
    const resource = await pages.vendor(bundle, name);
    if (!resource)
      throw Object.assign(new Error("\u9875\u9762\u8D44\u6E90\u4E0D\u5B58\u5728"), { code: "not_found" });
    return pageAsset(shareVendorImports(resource.javascript, resource.vendors), "text/javascript");
  } catch (error) {
    return apiError(error);
  }
}
async function fileTransferResponse(request, module, id) {
  try {
    const revision = new URL(request.url).searchParams.get("revision");
    const page = revision && await pages.binding(module, id, revision);
    if (!page)
      throw Object.assign(new Error("\u9875\u9762\u7248\u672C\u5DF2\u53D8\u5316"), { code: "page_revision_changed" });
    const tool = page.transfer?.tool;
    if (!tool)
      throw Object.assign(new Error("\u9875\u9762\u6CA1\u6709\u6587\u4EF6\u901A\u9053"), { code: "not_found" });
    return await transferPageFile(request, page.module, (args) => chrona.call({ moduleId: page.moduleId, tool }, args, { expectedTarget: { moduleId: page.moduleId, hash: page.hash } }));
  } catch (error) {
    return apiError(error);
  }
}
function resourceResponse(request, path) {
  const parts = path.join("/");
  if (parts === "events")
    return events();
  if (path.length === 3 && path[0] === "page-vendors" && /^[a-f0-9]{64}$/.test(path[1]) && vendorJavascriptFile.test(path[2])) {
    return sharedVendor(path[1], path[2]);
  }
  if (path.length === 4 && path[0] === "pages") {
    if (path[3] === "source" || path[3] === "style")
      return pageSourceResponse(request, path[1], path[2], path[3]);
    if (path[3] === "content")
      return pageContentResponse(request, path[1], path[2]);
  }
  if (path.length === 5 && path[0] === "pages" && (path[4] === "source" || vendorJavascriptFile.test(path[4]))) {
    return pageSourceResponse(request, path[1], path[2], path[4], path[3]);
  }
}
async function apiResponse(request, path) {
  if (path.length === 4 && path[0] === "pages" && path[3] === "file" && (request.method === "GET" || request.method === "POST")) {
    return fileTransferResponse(request, path[1], path[2]);
  }
  if (request.method === "GET") {
    const resource = resourceResponse(request, path);
    if (resource)
      return resource;
  }
  try {
    const result = await api2(request, path);
    return result instanceof Response ? result : Response.json(result ?? null);
  } catch (error) {
    return apiError(error);
  }
}
var serveStatic = webAssets(chrona.paths.module);
async function filePreviewPage() {
  const workspace = (await pages.list(true, "inline", "files.workspace")).find((page) => page.module === "files" && page.id === "workspace");
  if (workspace)
    return workspace;
  const slot = "chat.file-preview";
  return resolveModalSlot(await pages.list(true, "modal", slot), slot);
}
async function serve(request) {
  const path = new URL(request.url).pathname;
  if (path === "/api/web/file-preview" && request.method === "POST") {
    try {
      if (!await filePreviewPage())
        return Response.json({ code: "unavailable" }, { status: 503 });
      return await filePreview.open(request);
    } catch (error) {
      return error instanceof ZodError || error instanceof SyntaxError ? Response.json({ code: "invalid" }, { status: 400 }) : apiError(error);
    }
  }
  const preview = /^\/api\/web\/file-preview\/([0-9a-f-]{36})$/.exec(path);
  if (preview && request.method === "GET") {
    try {
      if (!await filePreviewPage())
        return Response.json({ code: "unavailable" }, { status: 503 });
      return await filePreview.content(request, preview[1]);
    } catch (error) {
      return apiError(error);
    }
  }
  if (path.startsWith("/api/web/"))
    return apiResponse(request, path.slice("/api/web/".length).split("/").filter(Boolean).map(decodeURIComponent));
  return serveStatic(request);
}
async function bootstrap() {
  async function prefetch(key, read) {
    let timer;
    try {
      return await Promise.race([read(), new Promise((resolve) => {
        timer = setTimeout(() => resolve(undefined), 1200);
      })]);
    } catch (error) {
      console.error(JSON.stringify({ component: "web", event: "bootstrap_prefetch_failed", key, error: String(error) }));
      return;
    } finally {
      clearTimeout(timer);
    }
  }
  const inventory = Promise.resolve().then(listPages);
  const recent = prefetch("recentChat", () => recentChat(inventory));
  const [modules, pages, today, runs, runtime, chat] = await Promise.all([
    prefetch("modules", statusInventory),
    prefetch("pages", () => inventory),
    prefetch("today", () => todayView(call, async () => await recent ?? [], false)),
    prefetch("runs", readRuns),
    prefetch("runtime", () => call("activity.runtime")),
    recent
  ]);
  return { modules, pages, today, runs, runtime, recentChat: chat };
}
var webHttp = await createWebHttp({ dataDir: chrona.paths.data, ...await readWebHostConfiguration(chrona.paths.data), serve, bootstrap });
onDisconnect(webHttp.closeRemote);
chrona.serve(webHttp.handle, { idleTimeout: 30 });
