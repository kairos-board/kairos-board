// ARCHIVO GENERADO por scripts/compilar-schema.mjs desde spec/snapshot-v1.schema.json. No lo edites a mano.
// Incluye código de ajv y ajv-formats (licencia MIT).
/* eslint-disable */
// @ts-nocheck
var __getOwnPropNames = Object.getOwnPropertyNames;
var __commonJS = (cb, mod) => function __require() {
  try {
    return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
  } catch (e) {
    throw mod = 0, e;
  }
};

// ../../node_modules/.pnpm/ajv@8.20.0/node_modules/ajv/dist/runtime/ucs2length.js
var require_ucs2length = __commonJS({
  "../../node_modules/.pnpm/ajv@8.20.0/node_modules/ajv/dist/runtime/ucs2length.js"(exports) {
    "use strict";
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
  }
});

// ../../node_modules/.pnpm/ajv-formats@3.0.1_ajv@8.20.0/node_modules/ajv-formats/dist/formats.js
var require_formats = __commonJS({
  "../../node_modules/.pnpm/ajv-formats@3.0.1_ajv@8.20.0/node_modules/ajv-formats/dist/formats.js"(exports) {
    "use strict";
    Object.defineProperty(exports, "__esModule", { value: true });
    exports.formatNames = exports.fastFormats = exports.fullFormats = void 0;
    function fmtDef(validate2, compare) {
      return { validate: validate2, compare };
    }
    exports.fullFormats = {
      // date: http://tools.ietf.org/html/rfc3339#section-5.6
      date: fmtDef(date, compareDate),
      // date-time: http://tools.ietf.org/html/rfc3339#section-5.6
      time: fmtDef(getTime(true), compareTime),
      "date-time": fmtDef(getDateTime(true), compareDateTime),
      "iso-time": fmtDef(getTime(), compareIsoTime),
      "iso-date-time": fmtDef(getDateTime(), compareIsoDateTime),
      // duration: https://tools.ietf.org/html/rfc3339#appendix-A
      duration: /^P(?!$)((\d+Y)?(\d+M)?(\d+D)?(T(?=\d)(\d+H)?(\d+M)?(\d+S)?)?|(\d+W)?)$/,
      uri,
      "uri-reference": /^(?:[a-z][a-z0-9+\-.]*:)?(?:\/?\/(?:(?:[a-z0-9\-._~!$&'()*+,;=:]|%[0-9a-f]{2})*@)?(?:\[(?:(?:(?:(?:[0-9a-f]{1,4}:){6}|::(?:[0-9a-f]{1,4}:){5}|(?:[0-9a-f]{1,4})?::(?:[0-9a-f]{1,4}:){4}|(?:(?:[0-9a-f]{1,4}:){0,1}[0-9a-f]{1,4})?::(?:[0-9a-f]{1,4}:){3}|(?:(?:[0-9a-f]{1,4}:){0,2}[0-9a-f]{1,4})?::(?:[0-9a-f]{1,4}:){2}|(?:(?:[0-9a-f]{1,4}:){0,3}[0-9a-f]{1,4})?::[0-9a-f]{1,4}:|(?:(?:[0-9a-f]{1,4}:){0,4}[0-9a-f]{1,4})?::)(?:[0-9a-f]{1,4}:[0-9a-f]{1,4}|(?:(?:25[0-5]|2[0-4]\d|[01]?\d\d?)\.){3}(?:25[0-5]|2[0-4]\d|[01]?\d\d?))|(?:(?:[0-9a-f]{1,4}:){0,5}[0-9a-f]{1,4})?::[0-9a-f]{1,4}|(?:(?:[0-9a-f]{1,4}:){0,6}[0-9a-f]{1,4})?::)|[Vv][0-9a-f]+\.[a-z0-9\-._~!$&'()*+,;=:]+)\]|(?:(?:25[0-5]|2[0-4]\d|[01]?\d\d?)\.){3}(?:25[0-5]|2[0-4]\d|[01]?\d\d?)|(?:[a-z0-9\-._~!$&'"()*+,;=]|%[0-9a-f]{2})*)(?::\d*)?(?:\/(?:[a-z0-9\-._~!$&'"()*+,;=:@]|%[0-9a-f]{2})*)*|\/(?:(?:[a-z0-9\-._~!$&'"()*+,;=:@]|%[0-9a-f]{2})+(?:\/(?:[a-z0-9\-._~!$&'"()*+,;=:@]|%[0-9a-f]{2})*)*)?|(?:[a-z0-9\-._~!$&'"()*+,;=:@]|%[0-9a-f]{2})+(?:\/(?:[a-z0-9\-._~!$&'"()*+,;=:@]|%[0-9a-f]{2})*)*)?(?:\?(?:[a-z0-9\-._~!$&'"()*+,;=:@/?]|%[0-9a-f]{2})*)?(?:#(?:[a-z0-9\-._~!$&'"()*+,;=:@/?]|%[0-9a-f]{2})*)?$/i,
      // uri-template: https://tools.ietf.org/html/rfc6570
      "uri-template": /^(?:(?:[^\x00-\x20"'<>%\\^`{|}]|%[0-9a-f]{2})|\{[+#./;?&=,!@|]?(?:[a-z0-9_]|%[0-9a-f]{2})+(?::[1-9][0-9]{0,3}|\*)?(?:,(?:[a-z0-9_]|%[0-9a-f]{2})+(?::[1-9][0-9]{0,3}|\*)?)*\})*$/i,
      // For the source: https://gist.github.com/dperini/729294
      // For test cases: https://mathiasbynens.be/demo/url-regex
      url: /^(?:https?|ftp):\/\/(?:\S+(?::\S*)?@)?(?:(?!(?:10|127)(?:\.\d{1,3}){3})(?!(?:169\.254|192\.168)(?:\.\d{1,3}){2})(?!172\.(?:1[6-9]|2\d|3[0-1])(?:\.\d{1,3}){2})(?:[1-9]\d?|1\d\d|2[01]\d|22[0-3])(?:\.(?:1?\d{1,2}|2[0-4]\d|25[0-5])){2}(?:\.(?:[1-9]\d?|1\d\d|2[0-4]\d|25[0-4]))|(?:(?:[a-z0-9\u{00a1}-\u{ffff}]+-)*[a-z0-9\u{00a1}-\u{ffff}]+)(?:\.(?:[a-z0-9\u{00a1}-\u{ffff}]+-)*[a-z0-9\u{00a1}-\u{ffff}]+)*(?:\.(?:[a-z\u{00a1}-\u{ffff}]{2,})))(?::\d{2,5})?(?:\/[^\s]*)?$/iu,
      email: /^[a-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[a-z0-9!#$%&'*+/=?^_`{|}~-]+)*@(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/i,
      hostname: /^(?=.{1,253}\.?$)[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[-0-9a-z]{0,61}[0-9a-z])?)*\.?$/i,
      // optimized https://www.safaribooksonline.com/library/view/regular-expressions-cookbook/9780596802837/ch07s16.html
      ipv4: /^(?:(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.){3}(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)$/,
      ipv6: /^((([0-9a-f]{1,4}:){7}([0-9a-f]{1,4}|:))|(([0-9a-f]{1,4}:){6}(:[0-9a-f]{1,4}|((25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3})|:))|(([0-9a-f]{1,4}:){5}(((:[0-9a-f]{1,4}){1,2})|:((25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3})|:))|(([0-9a-f]{1,4}:){4}(((:[0-9a-f]{1,4}){1,3})|((:[0-9a-f]{1,4})?:((25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}))|:))|(([0-9a-f]{1,4}:){3}(((:[0-9a-f]{1,4}){1,4})|((:[0-9a-f]{1,4}){0,2}:((25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}))|:))|(([0-9a-f]{1,4}:){2}(((:[0-9a-f]{1,4}){1,5})|((:[0-9a-f]{1,4}){0,3}:((25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}))|:))|(([0-9a-f]{1,4}:){1}(((:[0-9a-f]{1,4}){1,6})|((:[0-9a-f]{1,4}){0,4}:((25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}))|:))|(:(((:[0-9a-f]{1,4}){1,7})|((:[0-9a-f]{1,4}){0,5}:((25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}))|:)))$/i,
      regex,
      // uuid: http://tools.ietf.org/html/rfc4122
      uuid: /^(?:urn:uuid:)?[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i,
      // JSON-pointer: https://tools.ietf.org/html/rfc6901
      // uri fragment: https://tools.ietf.org/html/rfc3986#appendix-A
      "json-pointer": /^(?:\/(?:[^~/]|~0|~1)*)*$/,
      "json-pointer-uri-fragment": /^#(?:\/(?:[a-z0-9_\-.!$&'()*+,;:=@]|%[0-9a-f]{2}|~0|~1)*)*$/i,
      // relative JSON-pointer: http://tools.ietf.org/html/draft-luff-relative-json-pointer-00
      "relative-json-pointer": /^(?:0|[1-9][0-9]*)(?:#|(?:\/(?:[^~/]|~0|~1)*)*)$/,
      // the following formats are used by the openapi specification: https://spec.openapis.org/oas/v3.0.0#data-types
      // byte: https://github.com/miguelmota/is-base64
      byte,
      // signed 32 bit integer
      int32: { type: "number", validate: validateInt32 },
      // signed 64 bit integer
      int64: { type: "number", validate: validateInt64 },
      // C-type float
      float: { type: "number", validate: validateNumber },
      // C-type double
      double: { type: "number", validate: validateNumber },
      // hint to the UI to hide input strings
      password: true,
      // unchecked string payload
      binary: true
    };
    exports.fastFormats = {
      ...exports.fullFormats,
      date: fmtDef(/^\d\d\d\d-[0-1]\d-[0-3]\d$/, compareDate),
      time: fmtDef(/^(?:[0-2]\d:[0-5]\d:[0-5]\d|23:59:60)(?:\.\d+)?(?:z|[+-]\d\d(?::?\d\d)?)$/i, compareTime),
      "date-time": fmtDef(/^\d\d\d\d-[0-1]\d-[0-3]\dt(?:[0-2]\d:[0-5]\d:[0-5]\d|23:59:60)(?:\.\d+)?(?:z|[+-]\d\d(?::?\d\d)?)$/i, compareDateTime),
      "iso-time": fmtDef(/^(?:[0-2]\d:[0-5]\d:[0-5]\d|23:59:60)(?:\.\d+)?(?:z|[+-]\d\d(?::?\d\d)?)?$/i, compareIsoTime),
      "iso-date-time": fmtDef(/^\d\d\d\d-[0-1]\d-[0-3]\d[t\s](?:[0-2]\d:[0-5]\d:[0-5]\d|23:59:60)(?:\.\d+)?(?:z|[+-]\d\d(?::?\d\d)?)?$/i, compareIsoDateTime),
      // uri: https://github.com/mafintosh/is-my-json-valid/blob/master/formats.js
      uri: /^(?:[a-z][a-z0-9+\-.]*:)(?:\/?\/)?[^\s]*$/i,
      "uri-reference": /^(?:(?:[a-z][a-z0-9+\-.]*:)?\/?\/)?(?:[^\\\s#][^\s#]*)?(?:#[^\\\s]*)?$/i,
      // email (sources from jsen validator):
      // http://stackoverflow.com/questions/201323/using-a-regular-expression-to-validate-an-email-address#answer-8829363
      // http://www.w3.org/TR/html5/forms.html#valid-e-mail-address (search for 'wilful violation')
      email: /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*$/i
    };
    exports.formatNames = Object.keys(exports.fullFormats);
    function isLeapYear(year) {
      return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
    }
    var DATE = /^(\d\d\d\d)-(\d\d)-(\d\d)$/;
    var DAYS = [0, 31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    function date(str) {
      const matches = DATE.exec(str);
      if (!matches)
        return false;
      const year = +matches[1];
      const month = +matches[2];
      const day = +matches[3];
      return month >= 1 && month <= 12 && day >= 1 && day <= (month === 2 && isLeapYear(year) ? 29 : DAYS[month]);
    }
    function compareDate(d1, d2) {
      if (!(d1 && d2))
        return void 0;
      if (d1 > d2)
        return 1;
      if (d1 < d2)
        return -1;
      return 0;
    }
    var TIME = /^(\d\d):(\d\d):(\d\d(?:\.\d+)?)(z|([+-])(\d\d)(?::?(\d\d))?)?$/i;
    function getTime(strictTimeZone) {
      return function time(str) {
        const matches = TIME.exec(str);
        if (!matches)
          return false;
        const hr = +matches[1];
        const min = +matches[2];
        const sec = +matches[3];
        const tz = matches[4];
        const tzSign = matches[5] === "-" ? -1 : 1;
        const tzH = +(matches[6] || 0);
        const tzM = +(matches[7] || 0);
        if (tzH > 23 || tzM > 59 || strictTimeZone && !tz)
          return false;
        if (hr <= 23 && min <= 59 && sec < 60)
          return true;
        const utcMin = min - tzM * tzSign;
        const utcHr = hr - tzH * tzSign - (utcMin < 0 ? 1 : 0);
        return (utcHr === 23 || utcHr === -1) && (utcMin === 59 || utcMin === -1) && sec < 61;
      };
    }
    function compareTime(s1, s2) {
      if (!(s1 && s2))
        return void 0;
      const t1 = (/* @__PURE__ */ new Date("2020-01-01T" + s1)).valueOf();
      const t2 = (/* @__PURE__ */ new Date("2020-01-01T" + s2)).valueOf();
      if (!(t1 && t2))
        return void 0;
      return t1 - t2;
    }
    function compareIsoTime(t1, t2) {
      if (!(t1 && t2))
        return void 0;
      const a1 = TIME.exec(t1);
      const a2 = TIME.exec(t2);
      if (!(a1 && a2))
        return void 0;
      t1 = a1[1] + a1[2] + a1[3];
      t2 = a2[1] + a2[2] + a2[3];
      if (t1 > t2)
        return 1;
      if (t1 < t2)
        return -1;
      return 0;
    }
    var DATE_TIME_SEPARATOR = /t|\s/i;
    function getDateTime(strictTimeZone) {
      const time = getTime(strictTimeZone);
      return function date_time(str) {
        const dateTime = str.split(DATE_TIME_SEPARATOR);
        return dateTime.length === 2 && date(dateTime[0]) && time(dateTime[1]);
      };
    }
    function compareDateTime(dt1, dt2) {
      if (!(dt1 && dt2))
        return void 0;
      const d1 = new Date(dt1).valueOf();
      const d2 = new Date(dt2).valueOf();
      if (!(d1 && d2))
        return void 0;
      return d1 - d2;
    }
    function compareIsoDateTime(dt1, dt2) {
      if (!(dt1 && dt2))
        return void 0;
      const [d1, t1] = dt1.split(DATE_TIME_SEPARATOR);
      const [d2, t2] = dt2.split(DATE_TIME_SEPARATOR);
      const res = compareDate(d1, d2);
      if (res === void 0)
        return void 0;
      return res || compareTime(t1, t2);
    }
    var NOT_URI_FRAGMENT = /\/|:/;
    var URI = /^(?:[a-z][a-z0-9+\-.]*:)(?:\/?\/(?:(?:[a-z0-9\-._~!$&'()*+,;=:]|%[0-9a-f]{2})*@)?(?:\[(?:(?:(?:(?:[0-9a-f]{1,4}:){6}|::(?:[0-9a-f]{1,4}:){5}|(?:[0-9a-f]{1,4})?::(?:[0-9a-f]{1,4}:){4}|(?:(?:[0-9a-f]{1,4}:){0,1}[0-9a-f]{1,4})?::(?:[0-9a-f]{1,4}:){3}|(?:(?:[0-9a-f]{1,4}:){0,2}[0-9a-f]{1,4})?::(?:[0-9a-f]{1,4}:){2}|(?:(?:[0-9a-f]{1,4}:){0,3}[0-9a-f]{1,4})?::[0-9a-f]{1,4}:|(?:(?:[0-9a-f]{1,4}:){0,4}[0-9a-f]{1,4})?::)(?:[0-9a-f]{1,4}:[0-9a-f]{1,4}|(?:(?:25[0-5]|2[0-4]\d|[01]?\d\d?)\.){3}(?:25[0-5]|2[0-4]\d|[01]?\d\d?))|(?:(?:[0-9a-f]{1,4}:){0,5}[0-9a-f]{1,4})?::[0-9a-f]{1,4}|(?:(?:[0-9a-f]{1,4}:){0,6}[0-9a-f]{1,4})?::)|[Vv][0-9a-f]+\.[a-z0-9\-._~!$&'()*+,;=:]+)\]|(?:(?:25[0-5]|2[0-4]\d|[01]?\d\d?)\.){3}(?:25[0-5]|2[0-4]\d|[01]?\d\d?)|(?:[a-z0-9\-._~!$&'()*+,;=]|%[0-9a-f]{2})*)(?::\d*)?(?:\/(?:[a-z0-9\-._~!$&'()*+,;=:@]|%[0-9a-f]{2})*)*|\/(?:(?:[a-z0-9\-._~!$&'()*+,;=:@]|%[0-9a-f]{2})+(?:\/(?:[a-z0-9\-._~!$&'()*+,;=:@]|%[0-9a-f]{2})*)*)?|(?:[a-z0-9\-._~!$&'()*+,;=:@]|%[0-9a-f]{2})+(?:\/(?:[a-z0-9\-._~!$&'()*+,;=:@]|%[0-9a-f]{2})*)*)(?:\?(?:[a-z0-9\-._~!$&'()*+,;=:@/?]|%[0-9a-f]{2})*)?(?:#(?:[a-z0-9\-._~!$&'()*+,;=:@/?]|%[0-9a-f]{2})*)?$/i;
    function uri(str) {
      return NOT_URI_FRAGMENT.test(str) && URI.test(str);
    }
    var BYTE = /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/gm;
    function byte(str) {
      BYTE.lastIndex = 0;
      return BYTE.test(str);
    }
    var MIN_INT32 = -(2 ** 31);
    var MAX_INT32 = 2 ** 31 - 1;
    function validateInt32(value) {
      return Number.isInteger(value) && value <= MAX_INT32 && value >= MIN_INT32;
    }
    function validateInt64(value) {
      return Number.isInteger(value);
    }
    function validateNumber() {
      return true;
    }
    var Z_ANCHOR = /[^\\]\\Z/;
    function regex(str) {
      if (Z_ANCHOR.test(str))
        return false;
      try {
        new RegExp(str);
        return true;
      } catch (e) {
        return false;
      }
    }
  }
});

// validate-snapshot.standalone.js
var validate = validate20;
var validate_snapshot_standalone_default = validate20;
var schema31 = { "$schema": "https://json-schema.org/draft/2020-12/schema", "$id": "https://kairos-board.pages.dev/spec/snapshot-v1.schema.json", "title": "kairos.snapshot/v1", "description": "Progress of one project, computed locally from its ROADMAP.md files following spec/roadmap-v1.md and sent to the server. It never contains source code. Unknown properties are rejected so that a client cannot send more than the user reviewed with `kairos status --dry-run`. Optional properties may be added within v1 without changing `schema`. Servers must accept them before clients send them.", "type": "object", "additionalProperties": false, "required": ["schema", "generated_at", "today", "detail", "reader", "project", "tracks"], "properties": { "schema": { "const": "kairos.snapshot/v1" }, "generated_at": { "description": "When the snapshot was computed (RFC 3339, with offset).", "type": "string", "format": "date-time" }, "today": { "description": 'The date used as "hoy" for deadline statuses (roadmap-v1 \xA75): the local date of whoever ran the reader.', "$ref": "#/$defs/date" }, "detail": { "description": "summary: totals, milestones, deadlines, next task and pending external tasks. full: also every task of every milestone (`tasks`).", "enum": ["summary", "full"] }, "reader": { "description": "The program that computed the snapshot.", "type": "object", "additionalProperties": false, "required": ["name", "version", "format"], "properties": { "name": { "$ref": "#/$defs/shortText", "examples": ["@kairos-board/roadmap"] }, "version": { "$ref": "#/$defs/shortText", "examples": ["0.1.0"] }, "format": { "const": "roadmap/v1" } } }, "commit": { "description": "Optional. Git commit the ROADMAP files were read from. No branch or remote URL is sent.", "type": "string", "pattern": "^[0-9a-f]{7,40}$" }, "project": { "description": "Project totals across all tracks (roadmap-v1 \xA76).", "type": "object", "additionalProperties": false, "required": ["name", "scope", "percent", "weight_done", "weight_total"], "properties": { "name": { "$ref": "#/$defs/shortText" }, "scope": { "$ref": "#/$defs/scope", "description": "`defined` only if every track is `defined`." }, "percent": { "$ref": "#/$defs/percent" }, "weight_done": { "$ref": "#/$defs/weight" }, "weight_total": { "$ref": "#/$defs/weight" } } }, "tracks": { "description": "One entry per ROADMAP.md of the project, in a stable order chosen by the reader.", "type": "array", "minItems": 1, "maxItems": 20, "items": { "$ref": "#/$defs/track" } }, "warnings": { "description": "Warnings the reader must emit (roadmap-v1): invalid frontmatter values, repeated or miscapitalized frontmatter keys, out-of-range weights, tasks without text, invalid, repeated or malformed deadline tags and radar topics without a key.", "type": "array", "maxItems": 100, "items": { "type": "object", "additionalProperties": false, "required": ["file", "line", "message"], "properties": { "file": { "$ref": "#/$defs/path" }, "line": { "type": "integer", "minimum": 1 }, "message": { "$ref": "#/$defs/text" } } } }, "dependencies": { "description": "Optional. Direct dependencies read by the client from the lockfiles at the project root, for vulnerability lookups (OSV.dev). Absent when turned off (`radar.deps: false`), when no supported lockfile was found, or when the snapshot would exceed the size limit with them. Never contains paths, URLs, git references, aliases or local packages. Sorted by dev, ecosystem, name, version.", "type": "array", "maxItems": 500, "items": { "type": "object", "additionalProperties": false, "required": ["ecosystem", "name", "version", "dev"], "properties": { "ecosystem": { "enum": ["npm", "PyPI"] }, "name": { "type": "string", "minLength": 1, "maxLength": 214, "pattern": "^[@A-Za-z0-9][A-Za-z0-9._~/-]*$" }, "version": { "description": "Exact resolved version, or null when not pinned (e.g. an unpinned requirements.txt line).", "oneOf": [{ "type": "string", "minLength": 1, "maxLength": 100, "pattern": "^[0-9A-Za-z][0-9A-Za-z.+_!-]*$" }, { "type": "null" }] }, "dev": { "type": "boolean" } } } } }, "allOf": [{ "if": { "properties": { "detail": { "const": "summary" } } }, "then": { "properties": { "tracks": { "type": "array", "items": { "type": "object", "properties": { "milestones": { "type": "array", "items": { "type": "object", "properties": { "tasks": false } } } } } } } } }, { "if": { "properties": { "detail": { "const": "full" } } }, "then": { "properties": { "tracks": { "type": "array", "items": { "type": "object", "properties": { "milestones": { "type": "array", "items": { "type": "object", "properties": { "tasks": true }, "required": ["tasks"] } } } } } } } }], "$defs": { "date": { "type": "string", "format": "date", "pattern": "^\\d{4}-\\d{2}-\\d{2}$" }, "shortText": { "type": "string", "minLength": 1, "maxLength": 200 }, "text": { "type": "string", "maxLength": 500 }, "path": { "description": "Path relative to the project root, with `/` separators.", "type": "string", "minLength": 1, "maxLength": 300, "pattern": "^(?!/)(?!.*\\.\\.)[^\\\\]+$" }, "percent": { "description": "100 \xD7 weight_done / weight_total, rounded half to even (roadmap-v1 \xA73). null when weight_total is 0.", "type": ["integer", "null"], "minimum": 0, "maximum": 100 }, "weight": { "description": "The exact decimal value (roadmap-v1 \xA73) rounded to the nearest IEEE-754 double, written as the shortest JSON number for it: 0.1 + 0.2 is 0.3, not 0.30000000000000004. Above ~15 significant digits it may not be exact. percent is computed from the exact values and is authoritative: do not recompute it from these weights.", "type": "number", "minimum": 0 }, "scope": { "description": "roadmap-v1 `alcance`: borrador \u2192 draft, definido \u2192 defined.", "enum": ["draft", "defined"] }, "track": { "type": "object", "additionalProperties": false, "required": ["name", "file", "status", "scope", "updated", "goal", "percent", "weight_done", "weight_total", "milestones", "next", "external_pending", "radar"], "properties": { "name": { "description": "roadmap-v1 `pista`, or null.", "oneOf": [{ "$ref": "#/$defs/shortText" }, { "type": "null" }] }, "file": { "$ref": "#/$defs/path", "examples": ["ROADMAP.md"] }, "status": { "description": "roadmap-v1 `estado`: activo \u2192 active, pausado \u2192 paused, terminado \u2192 done.", "enum": ["active", "paused", "done"] }, "scope": { "$ref": "#/$defs/scope" }, "updated": { "description": "roadmap-v1 `actualizado`, or null.", "oneOf": [{ "$ref": "#/$defs/date" }, { "type": "null" }] }, "goal": { "description": "Text of the Meta line (roadmap-v1 \xA72.2), or null.", "oneOf": [{ "$ref": "#/$defs/text" }, { "type": "null" }] }, "percent": { "$ref": "#/$defs/percent" }, "weight_done": { "$ref": "#/$defs/weight" }, "weight_total": { "$ref": "#/$defs/weight" }, "milestones": { "description": "Milestones in file order.", "type": "array", "maxItems": 100, "items": { "$ref": "#/$defs/milestone" } }, "next": { "$ref": "#/$defs/next" }, "external_pending": { "description": "Clean text of every pending external task of the track, in order (roadmap-v1 \xA74).", "type": "array", "maxItems": 200, "items": { "$ref": "#/$defs/text" } }, "radar": { "description": "Radar topics (roadmap-v1 \xA72.6), in order.", "type": "array", "maxItems": 50, "items": { "type": "object", "additionalProperties": false, "required": ["key", "value"], "properties": { "key": { "$ref": "#/$defs/shortText" }, "value": { "$ref": "#/$defs/text" } } } } } }, "milestone": { "type": "object", "additionalProperties": false, "required": ["id", "name", "percent", "done", "total", "weight_done", "weight_total", "complete", "deadline"], "properties": { "id": { "description": "The H<n> label that opens the heading.", "type": "string", "pattern": "^H\\d+$" }, "name": { "description": "Heading without its deadline tags, valid or invalid; malformed tags stay (roadmap-v1 \xA72.5).", "$ref": "#/$defs/shortText" }, "percent": { "$ref": "#/$defs/percent" }, "done": { "type": "integer", "minimum": 0 }, "total": { "type": "integer", "minimum": 0 }, "weight_done": { "$ref": "#/$defs/weight" }, "weight_total": { "$ref": "#/$defs/weight" }, "complete": { "description": "True when the milestone has no pending tasks (including no tasks at all).", "type": "boolean" }, "deadline": { "description": "null when the heading has no valid deadline tag (roadmap-v1 status `sin_fecha`).", "oneOf": [{ "type": "object", "additionalProperties": false, "required": ["date", "firm", "status"], "properties": { "date": { "$ref": "#/$defs/date" }, "firm": { "type": "boolean" }, "status": { "description": "roadmap-v1 \xA75: cumplido \u2192 met, vencido \u2192 overdue, en_riesgo \u2192 at_risk, a_tiempo \u2192 on_time.", "enum": ["met", "overdue", "at_risk", "on_time"] } } }, { "type": "null" }] }, "tasks": { "description": "Only with detail `full`: every task of the milestone, in order.", "type": "array", "maxItems": 1e3, "items": { "type": "object", "additionalProperties": false, "required": ["text", "done", "weight", "external"], "properties": { "text": { "$ref": "#/$defs/text", "description": "Clean text (roadmap-v1 \xA72.4)." }, "done": { "type": "boolean" }, "weight": { "$ref": "#/$defs/weight" }, "external": { "type": "boolean" } } } } } }, "next": { "description": "roadmap-v1 \xA74. `milestone` is null when every milestone is complete.", "type": "object", "additionalProperties": false, "required": ["milestone", "task", "waiting_on", "meanwhile"], "properties": { "milestone": { "description": "Name of the next milestone.", "oneOf": [{ "$ref": "#/$defs/shortText" }, { "type": "null" }] }, "task": { "description": "First pending non-external task of the next milestone, or null. May be an empty string when that task has no text (roadmap-v1 \xA72.4).", "oneOf": [{ "$ref": "#/$defs/text" }, { "type": "null" }] }, "waiting_on": { "description": '"Esperando a terceros": pending external tasks of the next milestone when it has no pending non-external task. Empty otherwise.', "type": "array", "maxItems": 200, "items": { "$ref": "#/$defs/text" } }, "meanwhile": { "description": '"Mientras tanto": first later milestone with a pending non-external task, only when `task` is null.', "oneOf": [{ "type": "object", "additionalProperties": false, "required": ["milestone", "task"], "properties": { "milestone": { "$ref": "#/$defs/shortText" }, "task": { "$ref": "#/$defs/text" } } }, { "type": "null" }] } } } } };
var schema36 = { "description": "roadmap-v1 `alcance`: borrador \u2192 draft, definido \u2192 defined.", "enum": ["draft", "defined"] };
var schema37 = { "description": "100 \xD7 weight_done / weight_total, rounded half to even (roadmap-v1 \xA73). null when weight_total is 0.", "type": ["integer", "null"], "minimum": 0, "maximum": 100 };
var func1 = Object.prototype.hasOwnProperty;
var func2 = require_ucs2length().default;
var formats0 = require_formats().fullFormats["date-time"];
var formats2 = require_formats().fullFormats.date;
var pattern4 = new RegExp("^\\d{4}-\\d{2}-\\d{2}$", "u");
var pattern5 = new RegExp("^[0-9a-f]{7,40}$", "u");
var pattern6 = new RegExp("^(?!/)(?!.*\\.\\.)[^\\\\]+$", "u");
var pattern11 = new RegExp("^[@A-Za-z0-9][A-Za-z0-9._~/-]*$", "u");
var pattern12 = new RegExp("^[0-9A-Za-z][0-9A-Za-z.+_!-]*$", "u");
var schema40 = { "type": "object", "additionalProperties": false, "required": ["name", "file", "status", "scope", "updated", "goal", "percent", "weight_done", "weight_total", "milestones", "next", "external_pending", "radar"], "properties": { "name": { "description": "roadmap-v1 `pista`, or null.", "oneOf": [{ "$ref": "#/$defs/shortText" }, { "type": "null" }] }, "file": { "$ref": "#/$defs/path", "examples": ["ROADMAP.md"] }, "status": { "description": "roadmap-v1 `estado`: activo \u2192 active, pausado \u2192 paused, terminado \u2192 done.", "enum": ["active", "paused", "done"] }, "scope": { "$ref": "#/$defs/scope" }, "updated": { "description": "roadmap-v1 `actualizado`, or null.", "oneOf": [{ "$ref": "#/$defs/date" }, { "type": "null" }] }, "goal": { "description": "Text of the Meta line (roadmap-v1 \xA72.2), or null.", "oneOf": [{ "$ref": "#/$defs/text" }, { "type": "null" }] }, "percent": { "$ref": "#/$defs/percent" }, "weight_done": { "$ref": "#/$defs/weight" }, "weight_total": { "$ref": "#/$defs/weight" }, "milestones": { "description": "Milestones in file order.", "type": "array", "maxItems": 100, "items": { "$ref": "#/$defs/milestone" } }, "next": { "$ref": "#/$defs/next" }, "external_pending": { "description": "Clean text of every pending external task of the track, in order (roadmap-v1 \xA74).", "type": "array", "maxItems": 200, "items": { "$ref": "#/$defs/text" } }, "radar": { "description": "Radar topics (roadmap-v1 \xA72.6), in order.", "type": "array", "maxItems": 50, "items": { "type": "object", "additionalProperties": false, "required": ["key", "value"], "properties": { "key": { "$ref": "#/$defs/shortText" }, "value": { "$ref": "#/$defs/text" } } } } } };
var schema49 = { "type": "object", "additionalProperties": false, "required": ["id", "name", "percent", "done", "total", "weight_done", "weight_total", "complete", "deadline"], "properties": { "id": { "description": "The H<n> label that opens the heading.", "type": "string", "pattern": "^H\\d+$" }, "name": { "description": "Heading without its deadline tags, valid or invalid; malformed tags stay (roadmap-v1 \xA72.5).", "$ref": "#/$defs/shortText" }, "percent": { "$ref": "#/$defs/percent" }, "done": { "type": "integer", "minimum": 0 }, "total": { "type": "integer", "minimum": 0 }, "weight_done": { "$ref": "#/$defs/weight" }, "weight_total": { "$ref": "#/$defs/weight" }, "complete": { "description": "True when the milestone has no pending tasks (including no tasks at all).", "type": "boolean" }, "deadline": { "description": "null when the heading has no valid deadline tag (roadmap-v1 status `sin_fecha`).", "oneOf": [{ "type": "object", "additionalProperties": false, "required": ["date", "firm", "status"], "properties": { "date": { "$ref": "#/$defs/date" }, "firm": { "type": "boolean" }, "status": { "description": "roadmap-v1 \xA75: cumplido \u2192 met, vencido \u2192 overdue, en_riesgo \u2192 at_risk, a_tiempo \u2192 on_time.", "enum": ["met", "overdue", "at_risk", "on_time"] } } }, { "type": "null" }] }, "tasks": { "description": "Only with detail `full`: every task of the milestone, in order.", "type": "array", "maxItems": 1e3, "items": { "type": "object", "additionalProperties": false, "required": ["text", "done", "weight", "external"], "properties": { "text": { "$ref": "#/$defs/text", "description": "Clean text (roadmap-v1 \xA72.4)." }, "done": { "type": "boolean" }, "weight": { "$ref": "#/$defs/weight" }, "external": { "type": "boolean" } } } } } };
var pattern8 = new RegExp("^H\\d+$", "u");
function validate22(data, { instancePath = "", parentData, parentDataProperty, rootData = data, dynamicAnchors = {} } = {}) {
  let vErrors = null;
  let errors = 0;
  const evaluated0 = validate22.evaluated;
  if (evaluated0.dynamicProps) {
    evaluated0.props = void 0;
  }
  if (evaluated0.dynamicItems) {
    evaluated0.items = void 0;
  }
  if (errors === 0) {
    if (data && typeof data == "object" && !Array.isArray(data)) {
      let missing0;
      if (data.id === void 0 && (missing0 = "id") || data.name === void 0 && (missing0 = "name") || data.percent === void 0 && (missing0 = "percent") || data.done === void 0 && (missing0 = "done") || data.total === void 0 && (missing0 = "total") || data.weight_done === void 0 && (missing0 = "weight_done") || data.weight_total === void 0 && (missing0 = "weight_total") || data.complete === void 0 && (missing0 = "complete") || data.deadline === void 0 && (missing0 = "deadline")) {
        validate22.errors = [{ instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: missing0 }, message: "must have required property '" + missing0 + "'" }];
        return false;
      } else {
        const _errs1 = errors;
        for (const key0 in data) {
          if (!func1.call(schema49.properties, key0)) {
            validate22.errors = [{ instancePath, schemaPath: "#/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key0 }, message: "must NOT have additional properties" }];
            return false;
            break;
          }
        }
        if (_errs1 === errors) {
          if (data.id !== void 0) {
            let data0 = data.id;
            const _errs2 = errors;
            if (errors === _errs2) {
              if (typeof data0 === "string") {
                if (!pattern8.test(data0)) {
                  validate22.errors = [{ instancePath: instancePath + "/id", schemaPath: "#/properties/id/pattern", keyword: "pattern", params: { pattern: "^H\\d+$" }, message: 'must match pattern "^H\\d+$"' }];
                  return false;
                }
              } else {
                validate22.errors = [{ instancePath: instancePath + "/id", schemaPath: "#/properties/id/type", keyword: "type", params: { type: "string" }, message: "must be string" }];
                return false;
              }
            }
            var valid0 = _errs2 === errors;
          } else {
            var valid0 = true;
          }
          if (valid0) {
            if (data.name !== void 0) {
              let data1 = data.name;
              const _errs4 = errors;
              const _errs5 = errors;
              if (errors === _errs5) {
                if (typeof data1 === "string") {
                  if (func2(data1) > 200) {
                    validate22.errors = [{ instancePath: instancePath + "/name", schemaPath: "#/$defs/shortText/maxLength", keyword: "maxLength", params: { limit: 200 }, message: "must NOT have more than 200 characters" }];
                    return false;
                  } else {
                    if (func2(data1) < 1) {
                      validate22.errors = [{ instancePath: instancePath + "/name", schemaPath: "#/$defs/shortText/minLength", keyword: "minLength", params: { limit: 1 }, message: "must NOT have fewer than 1 characters" }];
                      return false;
                    }
                  }
                } else {
                  validate22.errors = [{ instancePath: instancePath + "/name", schemaPath: "#/$defs/shortText/type", keyword: "type", params: { type: "string" }, message: "must be string" }];
                  return false;
                }
              }
              var valid0 = _errs4 === errors;
            } else {
              var valid0 = true;
            }
            if (valid0) {
              if (data.percent !== void 0) {
                let data2 = data.percent;
                const _errs7 = errors;
                const _errs8 = errors;
                if (!(typeof data2 == "number" && (!(data2 % 1) && !isNaN(data2)) && isFinite(data2)) && data2 !== null) {
                  validate22.errors = [{ instancePath: instancePath + "/percent", schemaPath: "#/$defs/percent/type", keyword: "type", params: { type: schema37.type }, message: "must be integer,null" }];
                  return false;
                }
                if (errors === _errs8) {
                  if (typeof data2 == "number" && isFinite(data2)) {
                    if (data2 > 100 || isNaN(data2)) {
                      validate22.errors = [{ instancePath: instancePath + "/percent", schemaPath: "#/$defs/percent/maximum", keyword: "maximum", params: { comparison: "<=", limit: 100 }, message: "must be <= 100" }];
                      return false;
                    } else {
                      if (data2 < 0 || isNaN(data2)) {
                        validate22.errors = [{ instancePath: instancePath + "/percent", schemaPath: "#/$defs/percent/minimum", keyword: "minimum", params: { comparison: ">=", limit: 0 }, message: "must be >= 0" }];
                        return false;
                      }
                    }
                  }
                }
                var valid0 = _errs7 === errors;
              } else {
                var valid0 = true;
              }
              if (valid0) {
                if (data.done !== void 0) {
                  let data3 = data.done;
                  const _errs10 = errors;
                  if (!(typeof data3 == "number" && (!(data3 % 1) && !isNaN(data3)) && isFinite(data3))) {
                    validate22.errors = [{ instancePath: instancePath + "/done", schemaPath: "#/properties/done/type", keyword: "type", params: { type: "integer" }, message: "must be integer" }];
                    return false;
                  }
                  if (errors === _errs10) {
                    if (typeof data3 == "number" && isFinite(data3)) {
                      if (data3 < 0 || isNaN(data3)) {
                        validate22.errors = [{ instancePath: instancePath + "/done", schemaPath: "#/properties/done/minimum", keyword: "minimum", params: { comparison: ">=", limit: 0 }, message: "must be >= 0" }];
                        return false;
                      }
                    }
                  }
                  var valid0 = _errs10 === errors;
                } else {
                  var valid0 = true;
                }
                if (valid0) {
                  if (data.total !== void 0) {
                    let data4 = data.total;
                    const _errs12 = errors;
                    if (!(typeof data4 == "number" && (!(data4 % 1) && !isNaN(data4)) && isFinite(data4))) {
                      validate22.errors = [{ instancePath: instancePath + "/total", schemaPath: "#/properties/total/type", keyword: "type", params: { type: "integer" }, message: "must be integer" }];
                      return false;
                    }
                    if (errors === _errs12) {
                      if (typeof data4 == "number" && isFinite(data4)) {
                        if (data4 < 0 || isNaN(data4)) {
                          validate22.errors = [{ instancePath: instancePath + "/total", schemaPath: "#/properties/total/minimum", keyword: "minimum", params: { comparison: ">=", limit: 0 }, message: "must be >= 0" }];
                          return false;
                        }
                      }
                    }
                    var valid0 = _errs12 === errors;
                  } else {
                    var valid0 = true;
                  }
                  if (valid0) {
                    if (data.weight_done !== void 0) {
                      let data5 = data.weight_done;
                      const _errs14 = errors;
                      const _errs15 = errors;
                      if (errors === _errs15) {
                        if (typeof data5 == "number" && isFinite(data5)) {
                          if (data5 < 0 || isNaN(data5)) {
                            validate22.errors = [{ instancePath: instancePath + "/weight_done", schemaPath: "#/$defs/weight/minimum", keyword: "minimum", params: { comparison: ">=", limit: 0 }, message: "must be >= 0" }];
                            return false;
                          }
                        } else {
                          validate22.errors = [{ instancePath: instancePath + "/weight_done", schemaPath: "#/$defs/weight/type", keyword: "type", params: { type: "number" }, message: "must be number" }];
                          return false;
                        }
                      }
                      var valid0 = _errs14 === errors;
                    } else {
                      var valid0 = true;
                    }
                    if (valid0) {
                      if (data.weight_total !== void 0) {
                        let data6 = data.weight_total;
                        const _errs17 = errors;
                        const _errs18 = errors;
                        if (errors === _errs18) {
                          if (typeof data6 == "number" && isFinite(data6)) {
                            if (data6 < 0 || isNaN(data6)) {
                              validate22.errors = [{ instancePath: instancePath + "/weight_total", schemaPath: "#/$defs/weight/minimum", keyword: "minimum", params: { comparison: ">=", limit: 0 }, message: "must be >= 0" }];
                              return false;
                            }
                          } else {
                            validate22.errors = [{ instancePath: instancePath + "/weight_total", schemaPath: "#/$defs/weight/type", keyword: "type", params: { type: "number" }, message: "must be number" }];
                            return false;
                          }
                        }
                        var valid0 = _errs17 === errors;
                      } else {
                        var valid0 = true;
                      }
                      if (valid0) {
                        if (data.complete !== void 0) {
                          const _errs20 = errors;
                          if (typeof data.complete !== "boolean") {
                            validate22.errors = [{ instancePath: instancePath + "/complete", schemaPath: "#/properties/complete/type", keyword: "type", params: { type: "boolean" }, message: "must be boolean" }];
                            return false;
                          }
                          var valid0 = _errs20 === errors;
                        } else {
                          var valid0 = true;
                        }
                        if (valid0) {
                          if (data.deadline !== void 0) {
                            let data8 = data.deadline;
                            const _errs22 = errors;
                            const _errs23 = errors;
                            let valid5 = false;
                            let passing0 = null;
                            const _errs24 = errors;
                            if (errors === _errs24) {
                              if (data8 && typeof data8 == "object" && !Array.isArray(data8)) {
                                let missing1;
                                if (data8.date === void 0 && (missing1 = "date") || data8.firm === void 0 && (missing1 = "firm") || data8.status === void 0 && (missing1 = "status")) {
                                  const err0 = { instancePath: instancePath + "/deadline", schemaPath: "#/properties/deadline/oneOf/0/required", keyword: "required", params: { missingProperty: missing1 }, message: "must have required property '" + missing1 + "'" };
                                  if (vErrors === null) {
                                    vErrors = [err0];
                                  } else {
                                    vErrors.push(err0);
                                  }
                                  errors++;
                                } else {
                                  const _errs26 = errors;
                                  for (const key1 in data8) {
                                    if (!(key1 === "date" || key1 === "firm" || key1 === "status")) {
                                      const err1 = { instancePath: instancePath + "/deadline", schemaPath: "#/properties/deadline/oneOf/0/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key1 }, message: "must NOT have additional properties" };
                                      if (vErrors === null) {
                                        vErrors = [err1];
                                      } else {
                                        vErrors.push(err1);
                                      }
                                      errors++;
                                      break;
                                    }
                                  }
                                  if (_errs26 === errors) {
                                    if (data8.date !== void 0) {
                                      let data9 = data8.date;
                                      const _errs27 = errors;
                                      const _errs28 = errors;
                                      if (errors === _errs28) {
                                        if (errors === _errs28) {
                                          if (typeof data9 === "string") {
                                            if (!pattern4.test(data9)) {
                                              const err2 = { instancePath: instancePath + "/deadline/date", schemaPath: "#/$defs/date/pattern", keyword: "pattern", params: { pattern: "^\\d{4}-\\d{2}-\\d{2}$" }, message: 'must match pattern "^\\d{4}-\\d{2}-\\d{2}$"' };
                                              if (vErrors === null) {
                                                vErrors = [err2];
                                              } else {
                                                vErrors.push(err2);
                                              }
                                              errors++;
                                            } else {
                                              if (!formats2.validate(data9)) {
                                                const err3 = { instancePath: instancePath + "/deadline/date", schemaPath: "#/$defs/date/format", keyword: "format", params: { format: "date" }, message: 'must match format "date"' };
                                                if (vErrors === null) {
                                                  vErrors = [err3];
                                                } else {
                                                  vErrors.push(err3);
                                                }
                                                errors++;
                                              }
                                            }
                                          } else {
                                            const err4 = { instancePath: instancePath + "/deadline/date", schemaPath: "#/$defs/date/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                            if (vErrors === null) {
                                              vErrors = [err4];
                                            } else {
                                              vErrors.push(err4);
                                            }
                                            errors++;
                                          }
                                        }
                                      }
                                      var valid6 = _errs27 === errors;
                                    } else {
                                      var valid6 = true;
                                    }
                                    if (valid6) {
                                      if (data8.firm !== void 0) {
                                        const _errs30 = errors;
                                        if (typeof data8.firm !== "boolean") {
                                          const err5 = { instancePath: instancePath + "/deadline/firm", schemaPath: "#/properties/deadline/oneOf/0/properties/firm/type", keyword: "type", params: { type: "boolean" }, message: "must be boolean" };
                                          if (vErrors === null) {
                                            vErrors = [err5];
                                          } else {
                                            vErrors.push(err5);
                                          }
                                          errors++;
                                        }
                                        var valid6 = _errs30 === errors;
                                      } else {
                                        var valid6 = true;
                                      }
                                      if (valid6) {
                                        if (data8.status !== void 0) {
                                          let data11 = data8.status;
                                          const _errs32 = errors;
                                          if (!(data11 === "met" || data11 === "overdue" || data11 === "at_risk" || data11 === "on_time")) {
                                            const err6 = { instancePath: instancePath + "/deadline/status", schemaPath: "#/properties/deadline/oneOf/0/properties/status/enum", keyword: "enum", params: { allowedValues: schema49.properties.deadline.oneOf[0].properties.status.enum }, message: "must be equal to one of the allowed values" };
                                            if (vErrors === null) {
                                              vErrors = [err6];
                                            } else {
                                              vErrors.push(err6);
                                            }
                                            errors++;
                                          }
                                          var valid6 = _errs32 === errors;
                                        } else {
                                          var valid6 = true;
                                        }
                                      }
                                    }
                                  }
                                }
                              } else {
                                const err7 = { instancePath: instancePath + "/deadline", schemaPath: "#/properties/deadline/oneOf/0/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                                if (vErrors === null) {
                                  vErrors = [err7];
                                } else {
                                  vErrors.push(err7);
                                }
                                errors++;
                              }
                            }
                            var _valid0 = _errs24 === errors;
                            if (_valid0) {
                              valid5 = true;
                              passing0 = 0;
                            }
                            const _errs33 = errors;
                            if (data8 !== null) {
                              const err8 = { instancePath: instancePath + "/deadline", schemaPath: "#/properties/deadline/oneOf/1/type", keyword: "type", params: { type: "null" }, message: "must be null" };
                              if (vErrors === null) {
                                vErrors = [err8];
                              } else {
                                vErrors.push(err8);
                              }
                              errors++;
                            }
                            var _valid0 = _errs33 === errors;
                            if (_valid0 && valid5) {
                              valid5 = false;
                              passing0 = [passing0, 1];
                            } else {
                              if (_valid0) {
                                valid5 = true;
                                passing0 = 1;
                              }
                            }
                            if (!valid5) {
                              const err9 = { instancePath: instancePath + "/deadline", schemaPath: "#/properties/deadline/oneOf", keyword: "oneOf", params: { passingSchemas: passing0 }, message: "must match exactly one schema in oneOf" };
                              if (vErrors === null) {
                                vErrors = [err9];
                              } else {
                                vErrors.push(err9);
                              }
                              errors++;
                              validate22.errors = vErrors;
                              return false;
                            } else {
                              errors = _errs23;
                              if (vErrors !== null) {
                                if (_errs23) {
                                  vErrors.length = _errs23;
                                } else {
                                  vErrors = null;
                                }
                              }
                            }
                            var valid0 = _errs22 === errors;
                          } else {
                            var valid0 = true;
                          }
                          if (valid0) {
                            if (data.tasks !== void 0) {
                              let data12 = data.tasks;
                              const _errs35 = errors;
                              if (errors === _errs35) {
                                if (Array.isArray(data12)) {
                                  if (data12.length > 1e3) {
                                    validate22.errors = [{ instancePath: instancePath + "/tasks", schemaPath: "#/properties/tasks/maxItems", keyword: "maxItems", params: { limit: 1e3 }, message: "must NOT have more than 1000 items" }];
                                    return false;
                                  } else {
                                    var valid8 = true;
                                    const len0 = data12.length;
                                    for (let i0 = 0; i0 < len0; i0++) {
                                      let data13 = data12[i0];
                                      const _errs37 = errors;
                                      if (errors === _errs37) {
                                        if (data13 && typeof data13 == "object" && !Array.isArray(data13)) {
                                          let missing2;
                                          if (data13.text === void 0 && (missing2 = "text") || data13.done === void 0 && (missing2 = "done") || data13.weight === void 0 && (missing2 = "weight") || data13.external === void 0 && (missing2 = "external")) {
                                            validate22.errors = [{ instancePath: instancePath + "/tasks/" + i0, schemaPath: "#/properties/tasks/items/required", keyword: "required", params: { missingProperty: missing2 }, message: "must have required property '" + missing2 + "'" }];
                                            return false;
                                          } else {
                                            const _errs39 = errors;
                                            for (const key2 in data13) {
                                              if (!(key2 === "text" || key2 === "done" || key2 === "weight" || key2 === "external")) {
                                                validate22.errors = [{ instancePath: instancePath + "/tasks/" + i0, schemaPath: "#/properties/tasks/items/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key2 }, message: "must NOT have additional properties" }];
                                                return false;
                                                break;
                                              }
                                            }
                                            if (_errs39 === errors) {
                                              if (data13.text !== void 0) {
                                                let data14 = data13.text;
                                                const _errs40 = errors;
                                                const _errs41 = errors;
                                                if (errors === _errs41) {
                                                  if (typeof data14 === "string") {
                                                    if (func2(data14) > 500) {
                                                      validate22.errors = [{ instancePath: instancePath + "/tasks/" + i0 + "/text", schemaPath: "#/$defs/text/maxLength", keyword: "maxLength", params: { limit: 500 }, message: "must NOT have more than 500 characters" }];
                                                      return false;
                                                    }
                                                  } else {
                                                    validate22.errors = [{ instancePath: instancePath + "/tasks/" + i0 + "/text", schemaPath: "#/$defs/text/type", keyword: "type", params: { type: "string" }, message: "must be string" }];
                                                    return false;
                                                  }
                                                }
                                                var valid9 = _errs40 === errors;
                                              } else {
                                                var valid9 = true;
                                              }
                                              if (valid9) {
                                                if (data13.done !== void 0) {
                                                  const _errs43 = errors;
                                                  if (typeof data13.done !== "boolean") {
                                                    validate22.errors = [{ instancePath: instancePath + "/tasks/" + i0 + "/done", schemaPath: "#/properties/tasks/items/properties/done/type", keyword: "type", params: { type: "boolean" }, message: "must be boolean" }];
                                                    return false;
                                                  }
                                                  var valid9 = _errs43 === errors;
                                                } else {
                                                  var valid9 = true;
                                                }
                                                if (valid9) {
                                                  if (data13.weight !== void 0) {
                                                    let data16 = data13.weight;
                                                    const _errs45 = errors;
                                                    const _errs46 = errors;
                                                    if (errors === _errs46) {
                                                      if (typeof data16 == "number" && isFinite(data16)) {
                                                        if (data16 < 0 || isNaN(data16)) {
                                                          validate22.errors = [{ instancePath: instancePath + "/tasks/" + i0 + "/weight", schemaPath: "#/$defs/weight/minimum", keyword: "minimum", params: { comparison: ">=", limit: 0 }, message: "must be >= 0" }];
                                                          return false;
                                                        }
                                                      } else {
                                                        validate22.errors = [{ instancePath: instancePath + "/tasks/" + i0 + "/weight", schemaPath: "#/$defs/weight/type", keyword: "type", params: { type: "number" }, message: "must be number" }];
                                                        return false;
                                                      }
                                                    }
                                                    var valid9 = _errs45 === errors;
                                                  } else {
                                                    var valid9 = true;
                                                  }
                                                  if (valid9) {
                                                    if (data13.external !== void 0) {
                                                      const _errs48 = errors;
                                                      if (typeof data13.external !== "boolean") {
                                                        validate22.errors = [{ instancePath: instancePath + "/tasks/" + i0 + "/external", schemaPath: "#/properties/tasks/items/properties/external/type", keyword: "type", params: { type: "boolean" }, message: "must be boolean" }];
                                                        return false;
                                                      }
                                                      var valid9 = _errs48 === errors;
                                                    } else {
                                                      var valid9 = true;
                                                    }
                                                  }
                                                }
                                              }
                                            }
                                          }
                                        } else {
                                          validate22.errors = [{ instancePath: instancePath + "/tasks/" + i0, schemaPath: "#/properties/tasks/items/type", keyword: "type", params: { type: "object" }, message: "must be object" }];
                                          return false;
                                        }
                                      }
                                      var valid8 = _errs37 === errors;
                                      if (!valid8) {
                                        break;
                                      }
                                    }
                                  }
                                } else {
                                  validate22.errors = [{ instancePath: instancePath + "/tasks", schemaPath: "#/properties/tasks/type", keyword: "type", params: { type: "array" }, message: "must be array" }];
                                  return false;
                                }
                              }
                              var valid0 = _errs35 === errors;
                            } else {
                              var valid0 = true;
                            }
                          }
                        }
                      }
                    }
                  }
                }
              }
            }
          }
        }
      }
    } else {
      validate22.errors = [{ instancePath, schemaPath: "#/type", keyword: "type", params: { type: "object" }, message: "must be object" }];
      return false;
    }
  }
  validate22.errors = vErrors;
  return errors === 0;
}
validate22.evaluated = { "props": true, "dynamicProps": false, "dynamicItems": false };
function validate24(data, { instancePath = "", parentData, parentDataProperty, rootData = data, dynamicAnchors = {} } = {}) {
  let vErrors = null;
  let errors = 0;
  const evaluated0 = validate24.evaluated;
  if (evaluated0.dynamicProps) {
    evaluated0.props = void 0;
  }
  if (evaluated0.dynamicItems) {
    evaluated0.items = void 0;
  }
  if (errors === 0) {
    if (data && typeof data == "object" && !Array.isArray(data)) {
      let missing0;
      if (data.milestone === void 0 && (missing0 = "milestone") || data.task === void 0 && (missing0 = "task") || data.waiting_on === void 0 && (missing0 = "waiting_on") || data.meanwhile === void 0 && (missing0 = "meanwhile")) {
        validate24.errors = [{ instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: missing0 }, message: "must have required property '" + missing0 + "'" }];
        return false;
      } else {
        const _errs1 = errors;
        for (const key0 in data) {
          if (!(key0 === "milestone" || key0 === "task" || key0 === "waiting_on" || key0 === "meanwhile")) {
            validate24.errors = [{ instancePath, schemaPath: "#/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key0 }, message: "must NOT have additional properties" }];
            return false;
            break;
          }
        }
        if (_errs1 === errors) {
          if (data.milestone !== void 0) {
            let data0 = data.milestone;
            const _errs2 = errors;
            const _errs3 = errors;
            let valid1 = false;
            let passing0 = null;
            const _errs4 = errors;
            const _errs5 = errors;
            if (errors === _errs5) {
              if (typeof data0 === "string") {
                if (func2(data0) > 200) {
                  const err0 = { instancePath: instancePath + "/milestone", schemaPath: "#/$defs/shortText/maxLength", keyword: "maxLength", params: { limit: 200 }, message: "must NOT have more than 200 characters" };
                  if (vErrors === null) {
                    vErrors = [err0];
                  } else {
                    vErrors.push(err0);
                  }
                  errors++;
                } else {
                  if (func2(data0) < 1) {
                    const err1 = { instancePath: instancePath + "/milestone", schemaPath: "#/$defs/shortText/minLength", keyword: "minLength", params: { limit: 1 }, message: "must NOT have fewer than 1 characters" };
                    if (vErrors === null) {
                      vErrors = [err1];
                    } else {
                      vErrors.push(err1);
                    }
                    errors++;
                  }
                }
              } else {
                const err2 = { instancePath: instancePath + "/milestone", schemaPath: "#/$defs/shortText/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err2];
                } else {
                  vErrors.push(err2);
                }
                errors++;
              }
            }
            var _valid0 = _errs4 === errors;
            if (_valid0) {
              valid1 = true;
              passing0 = 0;
            }
            const _errs7 = errors;
            if (data0 !== null) {
              const err3 = { instancePath: instancePath + "/milestone", schemaPath: "#/properties/milestone/oneOf/1/type", keyword: "type", params: { type: "null" }, message: "must be null" };
              if (vErrors === null) {
                vErrors = [err3];
              } else {
                vErrors.push(err3);
              }
              errors++;
            }
            var _valid0 = _errs7 === errors;
            if (_valid0 && valid1) {
              valid1 = false;
              passing0 = [passing0, 1];
            } else {
              if (_valid0) {
                valid1 = true;
                passing0 = 1;
              }
            }
            if (!valid1) {
              const err4 = { instancePath: instancePath + "/milestone", schemaPath: "#/properties/milestone/oneOf", keyword: "oneOf", params: { passingSchemas: passing0 }, message: "must match exactly one schema in oneOf" };
              if (vErrors === null) {
                vErrors = [err4];
              } else {
                vErrors.push(err4);
              }
              errors++;
              validate24.errors = vErrors;
              return false;
            } else {
              errors = _errs3;
              if (vErrors !== null) {
                if (_errs3) {
                  vErrors.length = _errs3;
                } else {
                  vErrors = null;
                }
              }
            }
            var valid0 = _errs2 === errors;
          } else {
            var valid0 = true;
          }
          if (valid0) {
            if (data.task !== void 0) {
              let data1 = data.task;
              const _errs9 = errors;
              const _errs10 = errors;
              let valid3 = false;
              let passing1 = null;
              const _errs11 = errors;
              const _errs12 = errors;
              if (errors === _errs12) {
                if (typeof data1 === "string") {
                  if (func2(data1) > 500) {
                    const err5 = { instancePath: instancePath + "/task", schemaPath: "#/$defs/text/maxLength", keyword: "maxLength", params: { limit: 500 }, message: "must NOT have more than 500 characters" };
                    if (vErrors === null) {
                      vErrors = [err5];
                    } else {
                      vErrors.push(err5);
                    }
                    errors++;
                  }
                } else {
                  const err6 = { instancePath: instancePath + "/task", schemaPath: "#/$defs/text/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                  if (vErrors === null) {
                    vErrors = [err6];
                  } else {
                    vErrors.push(err6);
                  }
                  errors++;
                }
              }
              var _valid1 = _errs11 === errors;
              if (_valid1) {
                valid3 = true;
                passing1 = 0;
              }
              const _errs14 = errors;
              if (data1 !== null) {
                const err7 = { instancePath: instancePath + "/task", schemaPath: "#/properties/task/oneOf/1/type", keyword: "type", params: { type: "null" }, message: "must be null" };
                if (vErrors === null) {
                  vErrors = [err7];
                } else {
                  vErrors.push(err7);
                }
                errors++;
              }
              var _valid1 = _errs14 === errors;
              if (_valid1 && valid3) {
                valid3 = false;
                passing1 = [passing1, 1];
              } else {
                if (_valid1) {
                  valid3 = true;
                  passing1 = 1;
                }
              }
              if (!valid3) {
                const err8 = { instancePath: instancePath + "/task", schemaPath: "#/properties/task/oneOf", keyword: "oneOf", params: { passingSchemas: passing1 }, message: "must match exactly one schema in oneOf" };
                if (vErrors === null) {
                  vErrors = [err8];
                } else {
                  vErrors.push(err8);
                }
                errors++;
                validate24.errors = vErrors;
                return false;
              } else {
                errors = _errs10;
                if (vErrors !== null) {
                  if (_errs10) {
                    vErrors.length = _errs10;
                  } else {
                    vErrors = null;
                  }
                }
              }
              var valid0 = _errs9 === errors;
            } else {
              var valid0 = true;
            }
            if (valid0) {
              if (data.waiting_on !== void 0) {
                let data2 = data.waiting_on;
                const _errs16 = errors;
                if (errors === _errs16) {
                  if (Array.isArray(data2)) {
                    if (data2.length > 200) {
                      validate24.errors = [{ instancePath: instancePath + "/waiting_on", schemaPath: "#/properties/waiting_on/maxItems", keyword: "maxItems", params: { limit: 200 }, message: "must NOT have more than 200 items" }];
                      return false;
                    } else {
                      var valid5 = true;
                      const len0 = data2.length;
                      for (let i0 = 0; i0 < len0; i0++) {
                        let data3 = data2[i0];
                        const _errs18 = errors;
                        const _errs19 = errors;
                        if (errors === _errs19) {
                          if (typeof data3 === "string") {
                            if (func2(data3) > 500) {
                              validate24.errors = [{ instancePath: instancePath + "/waiting_on/" + i0, schemaPath: "#/$defs/text/maxLength", keyword: "maxLength", params: { limit: 500 }, message: "must NOT have more than 500 characters" }];
                              return false;
                            }
                          } else {
                            validate24.errors = [{ instancePath: instancePath + "/waiting_on/" + i0, schemaPath: "#/$defs/text/type", keyword: "type", params: { type: "string" }, message: "must be string" }];
                            return false;
                          }
                        }
                        var valid5 = _errs18 === errors;
                        if (!valid5) {
                          break;
                        }
                      }
                    }
                  } else {
                    validate24.errors = [{ instancePath: instancePath + "/waiting_on", schemaPath: "#/properties/waiting_on/type", keyword: "type", params: { type: "array" }, message: "must be array" }];
                    return false;
                  }
                }
                var valid0 = _errs16 === errors;
              } else {
                var valid0 = true;
              }
              if (valid0) {
                if (data.meanwhile !== void 0) {
                  let data4 = data.meanwhile;
                  const _errs21 = errors;
                  const _errs22 = errors;
                  let valid7 = false;
                  let passing2 = null;
                  const _errs23 = errors;
                  if (errors === _errs23) {
                    if (data4 && typeof data4 == "object" && !Array.isArray(data4)) {
                      let missing1;
                      if (data4.milestone === void 0 && (missing1 = "milestone") || data4.task === void 0 && (missing1 = "task")) {
                        const err9 = { instancePath: instancePath + "/meanwhile", schemaPath: "#/properties/meanwhile/oneOf/0/required", keyword: "required", params: { missingProperty: missing1 }, message: "must have required property '" + missing1 + "'" };
                        if (vErrors === null) {
                          vErrors = [err9];
                        } else {
                          vErrors.push(err9);
                        }
                        errors++;
                      } else {
                        const _errs25 = errors;
                        for (const key1 in data4) {
                          if (!(key1 === "milestone" || key1 === "task")) {
                            const err10 = { instancePath: instancePath + "/meanwhile", schemaPath: "#/properties/meanwhile/oneOf/0/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key1 }, message: "must NOT have additional properties" };
                            if (vErrors === null) {
                              vErrors = [err10];
                            } else {
                              vErrors.push(err10);
                            }
                            errors++;
                            break;
                          }
                        }
                        if (_errs25 === errors) {
                          if (data4.milestone !== void 0) {
                            let data5 = data4.milestone;
                            const _errs26 = errors;
                            const _errs27 = errors;
                            if (errors === _errs27) {
                              if (typeof data5 === "string") {
                                if (func2(data5) > 200) {
                                  const err11 = { instancePath: instancePath + "/meanwhile/milestone", schemaPath: "#/$defs/shortText/maxLength", keyword: "maxLength", params: { limit: 200 }, message: "must NOT have more than 200 characters" };
                                  if (vErrors === null) {
                                    vErrors = [err11];
                                  } else {
                                    vErrors.push(err11);
                                  }
                                  errors++;
                                } else {
                                  if (func2(data5) < 1) {
                                    const err12 = { instancePath: instancePath + "/meanwhile/milestone", schemaPath: "#/$defs/shortText/minLength", keyword: "minLength", params: { limit: 1 }, message: "must NOT have fewer than 1 characters" };
                                    if (vErrors === null) {
                                      vErrors = [err12];
                                    } else {
                                      vErrors.push(err12);
                                    }
                                    errors++;
                                  }
                                }
                              } else {
                                const err13 = { instancePath: instancePath + "/meanwhile/milestone", schemaPath: "#/$defs/shortText/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                if (vErrors === null) {
                                  vErrors = [err13];
                                } else {
                                  vErrors.push(err13);
                                }
                                errors++;
                              }
                            }
                            var valid8 = _errs26 === errors;
                          } else {
                            var valid8 = true;
                          }
                          if (valid8) {
                            if (data4.task !== void 0) {
                              let data6 = data4.task;
                              const _errs29 = errors;
                              const _errs30 = errors;
                              if (errors === _errs30) {
                                if (typeof data6 === "string") {
                                  if (func2(data6) > 500) {
                                    const err14 = { instancePath: instancePath + "/meanwhile/task", schemaPath: "#/$defs/text/maxLength", keyword: "maxLength", params: { limit: 500 }, message: "must NOT have more than 500 characters" };
                                    if (vErrors === null) {
                                      vErrors = [err14];
                                    } else {
                                      vErrors.push(err14);
                                    }
                                    errors++;
                                  }
                                } else {
                                  const err15 = { instancePath: instancePath + "/meanwhile/task", schemaPath: "#/$defs/text/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                  if (vErrors === null) {
                                    vErrors = [err15];
                                  } else {
                                    vErrors.push(err15);
                                  }
                                  errors++;
                                }
                              }
                              var valid8 = _errs29 === errors;
                            } else {
                              var valid8 = true;
                            }
                          }
                        }
                      }
                    } else {
                      const err16 = { instancePath: instancePath + "/meanwhile", schemaPath: "#/properties/meanwhile/oneOf/0/type", keyword: "type", params: { type: "object" }, message: "must be object" };
                      if (vErrors === null) {
                        vErrors = [err16];
                      } else {
                        vErrors.push(err16);
                      }
                      errors++;
                    }
                  }
                  var _valid2 = _errs23 === errors;
                  if (_valid2) {
                    valid7 = true;
                    passing2 = 0;
                  }
                  const _errs32 = errors;
                  if (data4 !== null) {
                    const err17 = { instancePath: instancePath + "/meanwhile", schemaPath: "#/properties/meanwhile/oneOf/1/type", keyword: "type", params: { type: "null" }, message: "must be null" };
                    if (vErrors === null) {
                      vErrors = [err17];
                    } else {
                      vErrors.push(err17);
                    }
                    errors++;
                  }
                  var _valid2 = _errs32 === errors;
                  if (_valid2 && valid7) {
                    valid7 = false;
                    passing2 = [passing2, 1];
                  } else {
                    if (_valid2) {
                      valid7 = true;
                      passing2 = 1;
                    }
                  }
                  if (!valid7) {
                    const err18 = { instancePath: instancePath + "/meanwhile", schemaPath: "#/properties/meanwhile/oneOf", keyword: "oneOf", params: { passingSchemas: passing2 }, message: "must match exactly one schema in oneOf" };
                    if (vErrors === null) {
                      vErrors = [err18];
                    } else {
                      vErrors.push(err18);
                    }
                    errors++;
                    validate24.errors = vErrors;
                    return false;
                  } else {
                    errors = _errs22;
                    if (vErrors !== null) {
                      if (_errs22) {
                        vErrors.length = _errs22;
                      } else {
                        vErrors = null;
                      }
                    }
                  }
                  var valid0 = _errs21 === errors;
                } else {
                  var valid0 = true;
                }
              }
            }
          }
        }
      }
    } else {
      validate24.errors = [{ instancePath, schemaPath: "#/type", keyword: "type", params: { type: "object" }, message: "must be object" }];
      return false;
    }
  }
  validate24.errors = vErrors;
  return errors === 0;
}
validate24.evaluated = { "props": true, "dynamicProps": false, "dynamicItems": false };
function validate21(data, { instancePath = "", parentData, parentDataProperty, rootData = data, dynamicAnchors = {} } = {}) {
  let vErrors = null;
  let errors = 0;
  const evaluated0 = validate21.evaluated;
  if (evaluated0.dynamicProps) {
    evaluated0.props = void 0;
  }
  if (evaluated0.dynamicItems) {
    evaluated0.items = void 0;
  }
  if (errors === 0) {
    if (data && typeof data == "object" && !Array.isArray(data)) {
      let missing0;
      if (data.name === void 0 && (missing0 = "name") || data.file === void 0 && (missing0 = "file") || data.status === void 0 && (missing0 = "status") || data.scope === void 0 && (missing0 = "scope") || data.updated === void 0 && (missing0 = "updated") || data.goal === void 0 && (missing0 = "goal") || data.percent === void 0 && (missing0 = "percent") || data.weight_done === void 0 && (missing0 = "weight_done") || data.weight_total === void 0 && (missing0 = "weight_total") || data.milestones === void 0 && (missing0 = "milestones") || data.next === void 0 && (missing0 = "next") || data.external_pending === void 0 && (missing0 = "external_pending") || data.radar === void 0 && (missing0 = "radar")) {
        validate21.errors = [{ instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: missing0 }, message: "must have required property '" + missing0 + "'" }];
        return false;
      } else {
        const _errs1 = errors;
        for (const key0 in data) {
          if (!func1.call(schema40.properties, key0)) {
            validate21.errors = [{ instancePath, schemaPath: "#/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key0 }, message: "must NOT have additional properties" }];
            return false;
            break;
          }
        }
        if (_errs1 === errors) {
          if (data.name !== void 0) {
            let data0 = data.name;
            const _errs2 = errors;
            const _errs3 = errors;
            let valid1 = false;
            let passing0 = null;
            const _errs4 = errors;
            const _errs5 = errors;
            if (errors === _errs5) {
              if (typeof data0 === "string") {
                if (func2(data0) > 200) {
                  const err0 = { instancePath: instancePath + "/name", schemaPath: "#/$defs/shortText/maxLength", keyword: "maxLength", params: { limit: 200 }, message: "must NOT have more than 200 characters" };
                  if (vErrors === null) {
                    vErrors = [err0];
                  } else {
                    vErrors.push(err0);
                  }
                  errors++;
                } else {
                  if (func2(data0) < 1) {
                    const err1 = { instancePath: instancePath + "/name", schemaPath: "#/$defs/shortText/minLength", keyword: "minLength", params: { limit: 1 }, message: "must NOT have fewer than 1 characters" };
                    if (vErrors === null) {
                      vErrors = [err1];
                    } else {
                      vErrors.push(err1);
                    }
                    errors++;
                  }
                }
              } else {
                const err2 = { instancePath: instancePath + "/name", schemaPath: "#/$defs/shortText/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                if (vErrors === null) {
                  vErrors = [err2];
                } else {
                  vErrors.push(err2);
                }
                errors++;
              }
            }
            var _valid0 = _errs4 === errors;
            if (_valid0) {
              valid1 = true;
              passing0 = 0;
            }
            const _errs7 = errors;
            if (data0 !== null) {
              const err3 = { instancePath: instancePath + "/name", schemaPath: "#/properties/name/oneOf/1/type", keyword: "type", params: { type: "null" }, message: "must be null" };
              if (vErrors === null) {
                vErrors = [err3];
              } else {
                vErrors.push(err3);
              }
              errors++;
            }
            var _valid0 = _errs7 === errors;
            if (_valid0 && valid1) {
              valid1 = false;
              passing0 = [passing0, 1];
            } else {
              if (_valid0) {
                valid1 = true;
                passing0 = 1;
              }
            }
            if (!valid1) {
              const err4 = { instancePath: instancePath + "/name", schemaPath: "#/properties/name/oneOf", keyword: "oneOf", params: { passingSchemas: passing0 }, message: "must match exactly one schema in oneOf" };
              if (vErrors === null) {
                vErrors = [err4];
              } else {
                vErrors.push(err4);
              }
              errors++;
              validate21.errors = vErrors;
              return false;
            } else {
              errors = _errs3;
              if (vErrors !== null) {
                if (_errs3) {
                  vErrors.length = _errs3;
                } else {
                  vErrors = null;
                }
              }
            }
            var valid0 = _errs2 === errors;
          } else {
            var valid0 = true;
          }
          if (valid0) {
            if (data.file !== void 0) {
              let data1 = data.file;
              const _errs9 = errors;
              const _errs10 = errors;
              if (errors === _errs10) {
                if (typeof data1 === "string") {
                  if (func2(data1) > 300) {
                    validate21.errors = [{ instancePath: instancePath + "/file", schemaPath: "#/$defs/path/maxLength", keyword: "maxLength", params: { limit: 300 }, message: "must NOT have more than 300 characters" }];
                    return false;
                  } else {
                    if (func2(data1) < 1) {
                      validate21.errors = [{ instancePath: instancePath + "/file", schemaPath: "#/$defs/path/minLength", keyword: "minLength", params: { limit: 1 }, message: "must NOT have fewer than 1 characters" }];
                      return false;
                    } else {
                      if (!pattern6.test(data1)) {
                        validate21.errors = [{ instancePath: instancePath + "/file", schemaPath: "#/$defs/path/pattern", keyword: "pattern", params: { pattern: "^(?!/)(?!.*\\.\\.)[^\\\\]+$" }, message: 'must match pattern "^(?!/)(?!.*\\.\\.)[^\\\\]+$"' }];
                        return false;
                      }
                    }
                  }
                } else {
                  validate21.errors = [{ instancePath: instancePath + "/file", schemaPath: "#/$defs/path/type", keyword: "type", params: { type: "string" }, message: "must be string" }];
                  return false;
                }
              }
              var valid0 = _errs9 === errors;
            } else {
              var valid0 = true;
            }
            if (valid0) {
              if (data.status !== void 0) {
                let data2 = data.status;
                const _errs12 = errors;
                if (!(data2 === "active" || data2 === "paused" || data2 === "done")) {
                  validate21.errors = [{ instancePath: instancePath + "/status", schemaPath: "#/properties/status/enum", keyword: "enum", params: { allowedValues: schema40.properties.status.enum }, message: "must be equal to one of the allowed values" }];
                  return false;
                }
                var valid0 = _errs12 === errors;
              } else {
                var valid0 = true;
              }
              if (valid0) {
                if (data.scope !== void 0) {
                  let data3 = data.scope;
                  const _errs13 = errors;
                  if (!(data3 === "draft" || data3 === "defined")) {
                    validate21.errors = [{ instancePath: instancePath + "/scope", schemaPath: "#/$defs/scope/enum", keyword: "enum", params: { allowedValues: schema36.enum }, message: "must be equal to one of the allowed values" }];
                    return false;
                  }
                  var valid0 = _errs13 === errors;
                } else {
                  var valid0 = true;
                }
                if (valid0) {
                  if (data.updated !== void 0) {
                    let data4 = data.updated;
                    const _errs15 = errors;
                    const _errs16 = errors;
                    let valid5 = false;
                    let passing1 = null;
                    const _errs17 = errors;
                    const _errs18 = errors;
                    if (errors === _errs18) {
                      if (errors === _errs18) {
                        if (typeof data4 === "string") {
                          if (!pattern4.test(data4)) {
                            const err5 = { instancePath: instancePath + "/updated", schemaPath: "#/$defs/date/pattern", keyword: "pattern", params: { pattern: "^\\d{4}-\\d{2}-\\d{2}$" }, message: 'must match pattern "^\\d{4}-\\d{2}-\\d{2}$"' };
                            if (vErrors === null) {
                              vErrors = [err5];
                            } else {
                              vErrors.push(err5);
                            }
                            errors++;
                          } else {
                            if (!formats2.validate(data4)) {
                              const err6 = { instancePath: instancePath + "/updated", schemaPath: "#/$defs/date/format", keyword: "format", params: { format: "date" }, message: 'must match format "date"' };
                              if (vErrors === null) {
                                vErrors = [err6];
                              } else {
                                vErrors.push(err6);
                              }
                              errors++;
                            }
                          }
                        } else {
                          const err7 = { instancePath: instancePath + "/updated", schemaPath: "#/$defs/date/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                          if (vErrors === null) {
                            vErrors = [err7];
                          } else {
                            vErrors.push(err7);
                          }
                          errors++;
                        }
                      }
                    }
                    var _valid1 = _errs17 === errors;
                    if (_valid1) {
                      valid5 = true;
                      passing1 = 0;
                    }
                    const _errs20 = errors;
                    if (data4 !== null) {
                      const err8 = { instancePath: instancePath + "/updated", schemaPath: "#/properties/updated/oneOf/1/type", keyword: "type", params: { type: "null" }, message: "must be null" };
                      if (vErrors === null) {
                        vErrors = [err8];
                      } else {
                        vErrors.push(err8);
                      }
                      errors++;
                    }
                    var _valid1 = _errs20 === errors;
                    if (_valid1 && valid5) {
                      valid5 = false;
                      passing1 = [passing1, 1];
                    } else {
                      if (_valid1) {
                        valid5 = true;
                        passing1 = 1;
                      }
                    }
                    if (!valid5) {
                      const err9 = { instancePath: instancePath + "/updated", schemaPath: "#/properties/updated/oneOf", keyword: "oneOf", params: { passingSchemas: passing1 }, message: "must match exactly one schema in oneOf" };
                      if (vErrors === null) {
                        vErrors = [err9];
                      } else {
                        vErrors.push(err9);
                      }
                      errors++;
                      validate21.errors = vErrors;
                      return false;
                    } else {
                      errors = _errs16;
                      if (vErrors !== null) {
                        if (_errs16) {
                          vErrors.length = _errs16;
                        } else {
                          vErrors = null;
                        }
                      }
                    }
                    var valid0 = _errs15 === errors;
                  } else {
                    var valid0 = true;
                  }
                  if (valid0) {
                    if (data.goal !== void 0) {
                      let data5 = data.goal;
                      const _errs22 = errors;
                      const _errs23 = errors;
                      let valid7 = false;
                      let passing2 = null;
                      const _errs24 = errors;
                      const _errs25 = errors;
                      if (errors === _errs25) {
                        if (typeof data5 === "string") {
                          if (func2(data5) > 500) {
                            const err10 = { instancePath: instancePath + "/goal", schemaPath: "#/$defs/text/maxLength", keyword: "maxLength", params: { limit: 500 }, message: "must NOT have more than 500 characters" };
                            if (vErrors === null) {
                              vErrors = [err10];
                            } else {
                              vErrors.push(err10);
                            }
                            errors++;
                          }
                        } else {
                          const err11 = { instancePath: instancePath + "/goal", schemaPath: "#/$defs/text/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                          if (vErrors === null) {
                            vErrors = [err11];
                          } else {
                            vErrors.push(err11);
                          }
                          errors++;
                        }
                      }
                      var _valid2 = _errs24 === errors;
                      if (_valid2) {
                        valid7 = true;
                        passing2 = 0;
                      }
                      const _errs27 = errors;
                      if (data5 !== null) {
                        const err12 = { instancePath: instancePath + "/goal", schemaPath: "#/properties/goal/oneOf/1/type", keyword: "type", params: { type: "null" }, message: "must be null" };
                        if (vErrors === null) {
                          vErrors = [err12];
                        } else {
                          vErrors.push(err12);
                        }
                        errors++;
                      }
                      var _valid2 = _errs27 === errors;
                      if (_valid2 && valid7) {
                        valid7 = false;
                        passing2 = [passing2, 1];
                      } else {
                        if (_valid2) {
                          valid7 = true;
                          passing2 = 1;
                        }
                      }
                      if (!valid7) {
                        const err13 = { instancePath: instancePath + "/goal", schemaPath: "#/properties/goal/oneOf", keyword: "oneOf", params: { passingSchemas: passing2 }, message: "must match exactly one schema in oneOf" };
                        if (vErrors === null) {
                          vErrors = [err13];
                        } else {
                          vErrors.push(err13);
                        }
                        errors++;
                        validate21.errors = vErrors;
                        return false;
                      } else {
                        errors = _errs23;
                        if (vErrors !== null) {
                          if (_errs23) {
                            vErrors.length = _errs23;
                          } else {
                            vErrors = null;
                          }
                        }
                      }
                      var valid0 = _errs22 === errors;
                    } else {
                      var valid0 = true;
                    }
                    if (valid0) {
                      if (data.percent !== void 0) {
                        let data6 = data.percent;
                        const _errs29 = errors;
                        const _errs30 = errors;
                        if (!(typeof data6 == "number" && (!(data6 % 1) && !isNaN(data6)) && isFinite(data6)) && data6 !== null) {
                          validate21.errors = [{ instancePath: instancePath + "/percent", schemaPath: "#/$defs/percent/type", keyword: "type", params: { type: schema37.type }, message: "must be integer,null" }];
                          return false;
                        }
                        if (errors === _errs30) {
                          if (typeof data6 == "number" && isFinite(data6)) {
                            if (data6 > 100 || isNaN(data6)) {
                              validate21.errors = [{ instancePath: instancePath + "/percent", schemaPath: "#/$defs/percent/maximum", keyword: "maximum", params: { comparison: "<=", limit: 100 }, message: "must be <= 100" }];
                              return false;
                            } else {
                              if (data6 < 0 || isNaN(data6)) {
                                validate21.errors = [{ instancePath: instancePath + "/percent", schemaPath: "#/$defs/percent/minimum", keyword: "minimum", params: { comparison: ">=", limit: 0 }, message: "must be >= 0" }];
                                return false;
                              }
                            }
                          }
                        }
                        var valid0 = _errs29 === errors;
                      } else {
                        var valid0 = true;
                      }
                      if (valid0) {
                        if (data.weight_done !== void 0) {
                          let data7 = data.weight_done;
                          const _errs32 = errors;
                          const _errs33 = errors;
                          if (errors === _errs33) {
                            if (typeof data7 == "number" && isFinite(data7)) {
                              if (data7 < 0 || isNaN(data7)) {
                                validate21.errors = [{ instancePath: instancePath + "/weight_done", schemaPath: "#/$defs/weight/minimum", keyword: "minimum", params: { comparison: ">=", limit: 0 }, message: "must be >= 0" }];
                                return false;
                              }
                            } else {
                              validate21.errors = [{ instancePath: instancePath + "/weight_done", schemaPath: "#/$defs/weight/type", keyword: "type", params: { type: "number" }, message: "must be number" }];
                              return false;
                            }
                          }
                          var valid0 = _errs32 === errors;
                        } else {
                          var valid0 = true;
                        }
                        if (valid0) {
                          if (data.weight_total !== void 0) {
                            let data8 = data.weight_total;
                            const _errs35 = errors;
                            const _errs36 = errors;
                            if (errors === _errs36) {
                              if (typeof data8 == "number" && isFinite(data8)) {
                                if (data8 < 0 || isNaN(data8)) {
                                  validate21.errors = [{ instancePath: instancePath + "/weight_total", schemaPath: "#/$defs/weight/minimum", keyword: "minimum", params: { comparison: ">=", limit: 0 }, message: "must be >= 0" }];
                                  return false;
                                }
                              } else {
                                validate21.errors = [{ instancePath: instancePath + "/weight_total", schemaPath: "#/$defs/weight/type", keyword: "type", params: { type: "number" }, message: "must be number" }];
                                return false;
                              }
                            }
                            var valid0 = _errs35 === errors;
                          } else {
                            var valid0 = true;
                          }
                          if (valid0) {
                            if (data.milestones !== void 0) {
                              let data9 = data.milestones;
                              const _errs38 = errors;
                              if (errors === _errs38) {
                                if (Array.isArray(data9)) {
                                  if (data9.length > 100) {
                                    validate21.errors = [{ instancePath: instancePath + "/milestones", schemaPath: "#/properties/milestones/maxItems", keyword: "maxItems", params: { limit: 100 }, message: "must NOT have more than 100 items" }];
                                    return false;
                                  } else {
                                    var valid12 = true;
                                    const len0 = data9.length;
                                    for (let i0 = 0; i0 < len0; i0++) {
                                      const _errs40 = errors;
                                      if (!validate22(data9[i0], { instancePath: instancePath + "/milestones/" + i0, parentData: data9, parentDataProperty: i0, rootData, dynamicAnchors })) {
                                        vErrors = vErrors === null ? validate22.errors : vErrors.concat(validate22.errors);
                                        errors = vErrors.length;
                                      }
                                      var valid12 = _errs40 === errors;
                                      if (!valid12) {
                                        break;
                                      }
                                    }
                                  }
                                } else {
                                  validate21.errors = [{ instancePath: instancePath + "/milestones", schemaPath: "#/properties/milestones/type", keyword: "type", params: { type: "array" }, message: "must be array" }];
                                  return false;
                                }
                              }
                              var valid0 = _errs38 === errors;
                            } else {
                              var valid0 = true;
                            }
                            if (valid0) {
                              if (data.next !== void 0) {
                                const _errs41 = errors;
                                if (!validate24(data.next, { instancePath: instancePath + "/next", parentData: data, parentDataProperty: "next", rootData, dynamicAnchors })) {
                                  vErrors = vErrors === null ? validate24.errors : vErrors.concat(validate24.errors);
                                  errors = vErrors.length;
                                }
                                var valid0 = _errs41 === errors;
                              } else {
                                var valid0 = true;
                              }
                              if (valid0) {
                                if (data.external_pending !== void 0) {
                                  let data12 = data.external_pending;
                                  const _errs42 = errors;
                                  if (errors === _errs42) {
                                    if (Array.isArray(data12)) {
                                      if (data12.length > 200) {
                                        validate21.errors = [{ instancePath: instancePath + "/external_pending", schemaPath: "#/properties/external_pending/maxItems", keyword: "maxItems", params: { limit: 200 }, message: "must NOT have more than 200 items" }];
                                        return false;
                                      } else {
                                        var valid13 = true;
                                        const len1 = data12.length;
                                        for (let i1 = 0; i1 < len1; i1++) {
                                          let data13 = data12[i1];
                                          const _errs44 = errors;
                                          const _errs45 = errors;
                                          if (errors === _errs45) {
                                            if (typeof data13 === "string") {
                                              if (func2(data13) > 500) {
                                                validate21.errors = [{ instancePath: instancePath + "/external_pending/" + i1, schemaPath: "#/$defs/text/maxLength", keyword: "maxLength", params: { limit: 500 }, message: "must NOT have more than 500 characters" }];
                                                return false;
                                              }
                                            } else {
                                              validate21.errors = [{ instancePath: instancePath + "/external_pending/" + i1, schemaPath: "#/$defs/text/type", keyword: "type", params: { type: "string" }, message: "must be string" }];
                                              return false;
                                            }
                                          }
                                          var valid13 = _errs44 === errors;
                                          if (!valid13) {
                                            break;
                                          }
                                        }
                                      }
                                    } else {
                                      validate21.errors = [{ instancePath: instancePath + "/external_pending", schemaPath: "#/properties/external_pending/type", keyword: "type", params: { type: "array" }, message: "must be array" }];
                                      return false;
                                    }
                                  }
                                  var valid0 = _errs42 === errors;
                                } else {
                                  var valid0 = true;
                                }
                                if (valid0) {
                                  if (data.radar !== void 0) {
                                    let data14 = data.radar;
                                    const _errs47 = errors;
                                    if (errors === _errs47) {
                                      if (Array.isArray(data14)) {
                                        if (data14.length > 50) {
                                          validate21.errors = [{ instancePath: instancePath + "/radar", schemaPath: "#/properties/radar/maxItems", keyword: "maxItems", params: { limit: 50 }, message: "must NOT have more than 50 items" }];
                                          return false;
                                        } else {
                                          var valid15 = true;
                                          const len2 = data14.length;
                                          for (let i2 = 0; i2 < len2; i2++) {
                                            let data15 = data14[i2];
                                            const _errs49 = errors;
                                            if (errors === _errs49) {
                                              if (data15 && typeof data15 == "object" && !Array.isArray(data15)) {
                                                let missing1;
                                                if (data15.key === void 0 && (missing1 = "key") || data15.value === void 0 && (missing1 = "value")) {
                                                  validate21.errors = [{ instancePath: instancePath + "/radar/" + i2, schemaPath: "#/properties/radar/items/required", keyword: "required", params: { missingProperty: missing1 }, message: "must have required property '" + missing1 + "'" }];
                                                  return false;
                                                } else {
                                                  const _errs51 = errors;
                                                  for (const key1 in data15) {
                                                    if (!(key1 === "key" || key1 === "value")) {
                                                      validate21.errors = [{ instancePath: instancePath + "/radar/" + i2, schemaPath: "#/properties/radar/items/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key1 }, message: "must NOT have additional properties" }];
                                                      return false;
                                                      break;
                                                    }
                                                  }
                                                  if (_errs51 === errors) {
                                                    if (data15.key !== void 0) {
                                                      let data16 = data15.key;
                                                      const _errs52 = errors;
                                                      const _errs53 = errors;
                                                      if (errors === _errs53) {
                                                        if (typeof data16 === "string") {
                                                          if (func2(data16) > 200) {
                                                            validate21.errors = [{ instancePath: instancePath + "/radar/" + i2 + "/key", schemaPath: "#/$defs/shortText/maxLength", keyword: "maxLength", params: { limit: 200 }, message: "must NOT have more than 200 characters" }];
                                                            return false;
                                                          } else {
                                                            if (func2(data16) < 1) {
                                                              validate21.errors = [{ instancePath: instancePath + "/radar/" + i2 + "/key", schemaPath: "#/$defs/shortText/minLength", keyword: "minLength", params: { limit: 1 }, message: "must NOT have fewer than 1 characters" }];
                                                              return false;
                                                            }
                                                          }
                                                        } else {
                                                          validate21.errors = [{ instancePath: instancePath + "/radar/" + i2 + "/key", schemaPath: "#/$defs/shortText/type", keyword: "type", params: { type: "string" }, message: "must be string" }];
                                                          return false;
                                                        }
                                                      }
                                                      var valid16 = _errs52 === errors;
                                                    } else {
                                                      var valid16 = true;
                                                    }
                                                    if (valid16) {
                                                      if (data15.value !== void 0) {
                                                        let data17 = data15.value;
                                                        const _errs55 = errors;
                                                        const _errs56 = errors;
                                                        if (errors === _errs56) {
                                                          if (typeof data17 === "string") {
                                                            if (func2(data17) > 500) {
                                                              validate21.errors = [{ instancePath: instancePath + "/radar/" + i2 + "/value", schemaPath: "#/$defs/text/maxLength", keyword: "maxLength", params: { limit: 500 }, message: "must NOT have more than 500 characters" }];
                                                              return false;
                                                            }
                                                          } else {
                                                            validate21.errors = [{ instancePath: instancePath + "/radar/" + i2 + "/value", schemaPath: "#/$defs/text/type", keyword: "type", params: { type: "string" }, message: "must be string" }];
                                                            return false;
                                                          }
                                                        }
                                                        var valid16 = _errs55 === errors;
                                                      } else {
                                                        var valid16 = true;
                                                      }
                                                    }
                                                  }
                                                }
                                              } else {
                                                validate21.errors = [{ instancePath: instancePath + "/radar/" + i2, schemaPath: "#/properties/radar/items/type", keyword: "type", params: { type: "object" }, message: "must be object" }];
                                                return false;
                                              }
                                            }
                                            var valid15 = _errs49 === errors;
                                            if (!valid15) {
                                              break;
                                            }
                                          }
                                        }
                                      } else {
                                        validate21.errors = [{ instancePath: instancePath + "/radar", schemaPath: "#/properties/radar/type", keyword: "type", params: { type: "array" }, message: "must be array" }];
                                        return false;
                                      }
                                    }
                                    var valid0 = _errs47 === errors;
                                  } else {
                                    var valid0 = true;
                                  }
                                }
                              }
                            }
                          }
                        }
                      }
                    }
                  }
                }
              }
            }
          }
        }
      }
    } else {
      validate21.errors = [{ instancePath, schemaPath: "#/type", keyword: "type", params: { type: "object" }, message: "must be object" }];
      return false;
    }
  }
  validate21.errors = vErrors;
  return errors === 0;
}
validate21.evaluated = { "props": true, "dynamicProps": false, "dynamicItems": false };
function validate20(data, { instancePath = "", parentData, parentDataProperty, rootData = data, dynamicAnchors = {} } = {}) {
  ;
  let vErrors = null;
  let errors = 0;
  const evaluated0 = validate20.evaluated;
  if (evaluated0.dynamicProps) {
    evaluated0.props = void 0;
  }
  if (evaluated0.dynamicItems) {
    evaluated0.items = void 0;
  }
  const _errs1 = errors;
  const _errs2 = errors;
  let valid1 = true;
  const _errs3 = errors;
  if (data && typeof data == "object" && !Array.isArray(data)) {
    if (data.detail !== void 0) {
      if ("summary" !== data.detail) {
        const err0 = {};
        if (vErrors === null) {
          vErrors = [err0];
        } else {
          vErrors.push(err0);
        }
        errors++;
      }
    }
  }
  var _valid0 = _errs3 === errors;
  errors = _errs2;
  if (vErrors !== null) {
    if (_errs2) {
      vErrors.length = _errs2;
    } else {
      vErrors = null;
    }
  }
  if (_valid0) {
    const _errs5 = errors;
    if (data && typeof data == "object" && !Array.isArray(data)) {
      if (data.tracks !== void 0) {
        let data1 = data.tracks;
        const _errs6 = errors;
        if (errors === _errs6) {
          if (Array.isArray(data1)) {
            var valid4 = true;
            const len0 = data1.length;
            for (let i0 = 0; i0 < len0; i0++) {
              let data2 = data1[i0];
              const _errs8 = errors;
              if (errors === _errs8) {
                if (data2 && typeof data2 == "object" && !Array.isArray(data2)) {
                  if (data2.milestones !== void 0) {
                    let data3 = data2.milestones;
                    const _errs10 = errors;
                    if (errors === _errs10) {
                      if (Array.isArray(data3)) {
                        var valid6 = true;
                        const len1 = data3.length;
                        for (let i1 = 0; i1 < len1; i1++) {
                          let data4 = data3[i1];
                          const _errs12 = errors;
                          if (errors === _errs12) {
                            if (data4 && typeof data4 == "object" && !Array.isArray(data4)) {
                              if (data4.tasks !== void 0) {
                                validate20.errors = [{ instancePath: instancePath + "/tracks/" + i0 + "/milestones/" + i1 + "/tasks", schemaPath: "#/allOf/0/then/properties/tracks/items/properties/milestones/items/properties/tasks/false schema", keyword: "false schema", params: {}, message: "boolean schema is false" }];
                                return false;
                              }
                            } else {
                              validate20.errors = [{ instancePath: instancePath + "/tracks/" + i0 + "/milestones/" + i1, schemaPath: "#/allOf/0/then/properties/tracks/items/properties/milestones/items/type", keyword: "type", params: { type: "object" }, message: "must be object" }];
                              return false;
                            }
                          }
                          var valid6 = _errs12 === errors;
                          if (!valid6) {
                            break;
                          }
                        }
                      } else {
                        validate20.errors = [{ instancePath: instancePath + "/tracks/" + i0 + "/milestones", schemaPath: "#/allOf/0/then/properties/tracks/items/properties/milestones/type", keyword: "type", params: { type: "array" }, message: "must be array" }];
                        return false;
                      }
                    }
                  }
                } else {
                  validate20.errors = [{ instancePath: instancePath + "/tracks/" + i0, schemaPath: "#/allOf/0/then/properties/tracks/items/type", keyword: "type", params: { type: "object" }, message: "must be object" }];
                  return false;
                }
              }
              var valid4 = _errs8 === errors;
              if (!valid4) {
                break;
              }
            }
          } else {
            validate20.errors = [{ instancePath: instancePath + "/tracks", schemaPath: "#/allOf/0/then/properties/tracks/type", keyword: "type", params: { type: "array" }, message: "must be array" }];
            return false;
          }
        }
      }
    }
    var _valid0 = _errs5 === errors;
    valid1 = _valid0;
    if (valid1) {
      var props0 = {};
      props0.tracks = true;
      props0.detail = true;
    }
  }
  if (!valid1) {
    const err1 = { instancePath, schemaPath: "#/allOf/0/if", keyword: "if", params: { failingKeyword: "then" }, message: 'must match "then" schema' };
    if (vErrors === null) {
      vErrors = [err1];
    } else {
      vErrors.push(err1);
    }
    errors++;
    validate20.errors = vErrors;
    return false;
  }
  var valid0 = _errs1 === errors;
  if (valid0) {
    const _errs14 = errors;
    const _errs15 = errors;
    let valid8 = true;
    const _errs16 = errors;
    if (data && typeof data == "object" && !Array.isArray(data)) {
      if (data.detail !== void 0) {
        if ("full" !== data.detail) {
          const err2 = {};
          if (vErrors === null) {
            vErrors = [err2];
          } else {
            vErrors.push(err2);
          }
          errors++;
        }
      }
    }
    var _valid1 = _errs16 === errors;
    errors = _errs15;
    if (vErrors !== null) {
      if (_errs15) {
        vErrors.length = _errs15;
      } else {
        vErrors = null;
      }
    }
    if (_valid1) {
      const _errs18 = errors;
      if (data && typeof data == "object" && !Array.isArray(data)) {
        if (data.tracks !== void 0) {
          let data7 = data.tracks;
          const _errs19 = errors;
          if (errors === _errs19) {
            if (Array.isArray(data7)) {
              var valid11 = true;
              const len2 = data7.length;
              for (let i2 = 0; i2 < len2; i2++) {
                let data8 = data7[i2];
                const _errs21 = errors;
                if (errors === _errs21) {
                  if (data8 && typeof data8 == "object" && !Array.isArray(data8)) {
                    if (data8.milestones !== void 0) {
                      let data9 = data8.milestones;
                      const _errs23 = errors;
                      if (errors === _errs23) {
                        if (Array.isArray(data9)) {
                          var valid13 = true;
                          const len3 = data9.length;
                          for (let i3 = 0; i3 < len3; i3++) {
                            let data10 = data9[i3];
                            const _errs25 = errors;
                            if (errors === _errs25) {
                              if (data10 && typeof data10 == "object" && !Array.isArray(data10)) {
                                let missing0;
                                if (data10.tasks === void 0 && (missing0 = "tasks")) {
                                  validate20.errors = [{ instancePath: instancePath + "/tracks/" + i2 + "/milestones/" + i3, schemaPath: "#/allOf/1/then/properties/tracks/items/properties/milestones/items/required", keyword: "required", params: { missingProperty: missing0 }, message: "must have required property '" + missing0 + "'" }];
                                  return false;
                                }
                              } else {
                                validate20.errors = [{ instancePath: instancePath + "/tracks/" + i2 + "/milestones/" + i3, schemaPath: "#/allOf/1/then/properties/tracks/items/properties/milestones/items/type", keyword: "type", params: { type: "object" }, message: "must be object" }];
                                return false;
                              }
                            }
                            var valid13 = _errs25 === errors;
                            if (!valid13) {
                              break;
                            }
                          }
                        } else {
                          validate20.errors = [{ instancePath: instancePath + "/tracks/" + i2 + "/milestones", schemaPath: "#/allOf/1/then/properties/tracks/items/properties/milestones/type", keyword: "type", params: { type: "array" }, message: "must be array" }];
                          return false;
                        }
                      }
                    }
                  } else {
                    validate20.errors = [{ instancePath: instancePath + "/tracks/" + i2, schemaPath: "#/allOf/1/then/properties/tracks/items/type", keyword: "type", params: { type: "object" }, message: "must be object" }];
                    return false;
                  }
                }
                var valid11 = _errs21 === errors;
                if (!valid11) {
                  break;
                }
              }
            } else {
              validate20.errors = [{ instancePath: instancePath + "/tracks", schemaPath: "#/allOf/1/then/properties/tracks/type", keyword: "type", params: { type: "array" }, message: "must be array" }];
              return false;
            }
          }
        }
      }
      var _valid1 = _errs18 === errors;
      valid8 = _valid1;
      if (valid8) {
        var props1 = {};
        props1.tracks = true;
        props1.detail = true;
      }
    }
    if (!valid8) {
      const err3 = { instancePath, schemaPath: "#/allOf/1/if", keyword: "if", params: { failingKeyword: "then" }, message: 'must match "then" schema' };
      if (vErrors === null) {
        vErrors = [err3];
      } else {
        vErrors.push(err3);
      }
      errors++;
      validate20.errors = vErrors;
      return false;
    }
    var valid0 = _errs14 === errors;
    if (valid0) {
      if (props0 !== true && props1 !== void 0) {
        if (props1 === true) {
          props0 = true;
        } else {
          props0 = props0 || {};
          Object.assign(props0, props1);
        }
      }
    }
  }
  if (errors === 0) {
    if (data && typeof data == "object" && !Array.isArray(data)) {
      let missing1;
      if (data.schema === void 0 && (missing1 = "schema") || data.generated_at === void 0 && (missing1 = "generated_at") || data.today === void 0 && (missing1 = "today") || data.detail === void 0 && (missing1 = "detail") || data.reader === void 0 && (missing1 = "reader") || data.project === void 0 && (missing1 = "project") || data.tracks === void 0 && (missing1 = "tracks")) {
        validate20.errors = [{ instancePath, schemaPath: "#/required", keyword: "required", params: { missingProperty: missing1 }, message: "must have required property '" + missing1 + "'" }];
        return false;
      } else {
        const _errs27 = errors;
        for (const key0 in data) {
          if (!func1.call(schema31.properties, key0)) {
            validate20.errors = [{ instancePath, schemaPath: "#/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key0 }, message: "must NOT have additional properties" }];
            return false;
            break;
          }
        }
        if (_errs27 === errors) {
          if (data.schema !== void 0) {
            const _errs28 = errors;
            if ("kairos.snapshot/v1" !== data.schema) {
              validate20.errors = [{ instancePath: instancePath + "/schema", schemaPath: "#/properties/schema/const", keyword: "const", params: { allowedValue: "kairos.snapshot/v1" }, message: "must be equal to constant" }];
              return false;
            }
            var valid14 = _errs28 === errors;
          } else {
            var valid14 = true;
          }
          if (valid14) {
            if (data.generated_at !== void 0) {
              let data12 = data.generated_at;
              const _errs29 = errors;
              if (errors === _errs29) {
                if (errors === _errs29) {
                  if (typeof data12 === "string") {
                    if (!formats0.validate(data12)) {
                      validate20.errors = [{ instancePath: instancePath + "/generated_at", schemaPath: "#/properties/generated_at/format", keyword: "format", params: { format: "date-time" }, message: 'must match format "date-time"' }];
                      return false;
                    }
                  } else {
                    validate20.errors = [{ instancePath: instancePath + "/generated_at", schemaPath: "#/properties/generated_at/type", keyword: "type", params: { type: "string" }, message: "must be string" }];
                    return false;
                  }
                }
              }
              var valid14 = _errs29 === errors;
            } else {
              var valid14 = true;
            }
            if (valid14) {
              if (data.today !== void 0) {
                let data13 = data.today;
                const _errs31 = errors;
                const _errs32 = errors;
                if (errors === _errs32) {
                  if (errors === _errs32) {
                    if (typeof data13 === "string") {
                      if (!pattern4.test(data13)) {
                        validate20.errors = [{ instancePath: instancePath + "/today", schemaPath: "#/$defs/date/pattern", keyword: "pattern", params: { pattern: "^\\d{4}-\\d{2}-\\d{2}$" }, message: 'must match pattern "^\\d{4}-\\d{2}-\\d{2}$"' }];
                        return false;
                      } else {
                        if (!formats2.validate(data13)) {
                          validate20.errors = [{ instancePath: instancePath + "/today", schemaPath: "#/$defs/date/format", keyword: "format", params: { format: "date" }, message: 'must match format "date"' }];
                          return false;
                        }
                      }
                    } else {
                      validate20.errors = [{ instancePath: instancePath + "/today", schemaPath: "#/$defs/date/type", keyword: "type", params: { type: "string" }, message: "must be string" }];
                      return false;
                    }
                  }
                }
                var valid14 = _errs31 === errors;
              } else {
                var valid14 = true;
              }
              if (valid14) {
                if (data.detail !== void 0) {
                  let data14 = data.detail;
                  const _errs34 = errors;
                  if (!(data14 === "summary" || data14 === "full")) {
                    validate20.errors = [{ instancePath: instancePath + "/detail", schemaPath: "#/properties/detail/enum", keyword: "enum", params: { allowedValues: schema31.properties.detail.enum }, message: "must be equal to one of the allowed values" }];
                    return false;
                  }
                  var valid14 = _errs34 === errors;
                } else {
                  var valid14 = true;
                }
                if (valid14) {
                  if (data.reader !== void 0) {
                    let data15 = data.reader;
                    const _errs35 = errors;
                    if (errors === _errs35) {
                      if (data15 && typeof data15 == "object" && !Array.isArray(data15)) {
                        let missing2;
                        if (data15.name === void 0 && (missing2 = "name") || data15.version === void 0 && (missing2 = "version") || data15.format === void 0 && (missing2 = "format")) {
                          validate20.errors = [{ instancePath: instancePath + "/reader", schemaPath: "#/properties/reader/required", keyword: "required", params: { missingProperty: missing2 }, message: "must have required property '" + missing2 + "'" }];
                          return false;
                        } else {
                          const _errs37 = errors;
                          for (const key1 in data15) {
                            if (!(key1 === "name" || key1 === "version" || key1 === "format")) {
                              validate20.errors = [{ instancePath: instancePath + "/reader", schemaPath: "#/properties/reader/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key1 }, message: "must NOT have additional properties" }];
                              return false;
                              break;
                            }
                          }
                          if (_errs37 === errors) {
                            if (data15.name !== void 0) {
                              let data16 = data15.name;
                              const _errs38 = errors;
                              const _errs39 = errors;
                              if (errors === _errs39) {
                                if (typeof data16 === "string") {
                                  if (func2(data16) > 200) {
                                    validate20.errors = [{ instancePath: instancePath + "/reader/name", schemaPath: "#/$defs/shortText/maxLength", keyword: "maxLength", params: { limit: 200 }, message: "must NOT have more than 200 characters" }];
                                    return false;
                                  } else {
                                    if (func2(data16) < 1) {
                                      validate20.errors = [{ instancePath: instancePath + "/reader/name", schemaPath: "#/$defs/shortText/minLength", keyword: "minLength", params: { limit: 1 }, message: "must NOT have fewer than 1 characters" }];
                                      return false;
                                    }
                                  }
                                } else {
                                  validate20.errors = [{ instancePath: instancePath + "/reader/name", schemaPath: "#/$defs/shortText/type", keyword: "type", params: { type: "string" }, message: "must be string" }];
                                  return false;
                                }
                              }
                              var valid16 = _errs38 === errors;
                            } else {
                              var valid16 = true;
                            }
                            if (valid16) {
                              if (data15.version !== void 0) {
                                let data17 = data15.version;
                                const _errs41 = errors;
                                const _errs42 = errors;
                                if (errors === _errs42) {
                                  if (typeof data17 === "string") {
                                    if (func2(data17) > 200) {
                                      validate20.errors = [{ instancePath: instancePath + "/reader/version", schemaPath: "#/$defs/shortText/maxLength", keyword: "maxLength", params: { limit: 200 }, message: "must NOT have more than 200 characters" }];
                                      return false;
                                    } else {
                                      if (func2(data17) < 1) {
                                        validate20.errors = [{ instancePath: instancePath + "/reader/version", schemaPath: "#/$defs/shortText/minLength", keyword: "minLength", params: { limit: 1 }, message: "must NOT have fewer than 1 characters" }];
                                        return false;
                                      }
                                    }
                                  } else {
                                    validate20.errors = [{ instancePath: instancePath + "/reader/version", schemaPath: "#/$defs/shortText/type", keyword: "type", params: { type: "string" }, message: "must be string" }];
                                    return false;
                                  }
                                }
                                var valid16 = _errs41 === errors;
                              } else {
                                var valid16 = true;
                              }
                              if (valid16) {
                                if (data15.format !== void 0) {
                                  const _errs44 = errors;
                                  if ("roadmap/v1" !== data15.format) {
                                    validate20.errors = [{ instancePath: instancePath + "/reader/format", schemaPath: "#/properties/reader/properties/format/const", keyword: "const", params: { allowedValue: "roadmap/v1" }, message: "must be equal to constant" }];
                                    return false;
                                  }
                                  var valid16 = _errs44 === errors;
                                } else {
                                  var valid16 = true;
                                }
                              }
                            }
                          }
                        }
                      } else {
                        validate20.errors = [{ instancePath: instancePath + "/reader", schemaPath: "#/properties/reader/type", keyword: "type", params: { type: "object" }, message: "must be object" }];
                        return false;
                      }
                    }
                    var valid14 = _errs35 === errors;
                  } else {
                    var valid14 = true;
                  }
                  if (valid14) {
                    if (data.commit !== void 0) {
                      let data19 = data.commit;
                      const _errs45 = errors;
                      if (errors === _errs45) {
                        if (typeof data19 === "string") {
                          if (!pattern5.test(data19)) {
                            validate20.errors = [{ instancePath: instancePath + "/commit", schemaPath: "#/properties/commit/pattern", keyword: "pattern", params: { pattern: "^[0-9a-f]{7,40}$" }, message: 'must match pattern "^[0-9a-f]{7,40}$"' }];
                            return false;
                          }
                        } else {
                          validate20.errors = [{ instancePath: instancePath + "/commit", schemaPath: "#/properties/commit/type", keyword: "type", params: { type: "string" }, message: "must be string" }];
                          return false;
                        }
                      }
                      var valid14 = _errs45 === errors;
                    } else {
                      var valid14 = true;
                    }
                    if (valid14) {
                      if (data.project !== void 0) {
                        let data20 = data.project;
                        const _errs47 = errors;
                        if (errors === _errs47) {
                          if (data20 && typeof data20 == "object" && !Array.isArray(data20)) {
                            let missing3;
                            if (data20.name === void 0 && (missing3 = "name") || data20.scope === void 0 && (missing3 = "scope") || data20.percent === void 0 && (missing3 = "percent") || data20.weight_done === void 0 && (missing3 = "weight_done") || data20.weight_total === void 0 && (missing3 = "weight_total")) {
                              validate20.errors = [{ instancePath: instancePath + "/project", schemaPath: "#/properties/project/required", keyword: "required", params: { missingProperty: missing3 }, message: "must have required property '" + missing3 + "'" }];
                              return false;
                            } else {
                              const _errs49 = errors;
                              for (const key2 in data20) {
                                if (!(key2 === "name" || key2 === "scope" || key2 === "percent" || key2 === "weight_done" || key2 === "weight_total")) {
                                  validate20.errors = [{ instancePath: instancePath + "/project", schemaPath: "#/properties/project/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key2 }, message: "must NOT have additional properties" }];
                                  return false;
                                  break;
                                }
                              }
                              if (_errs49 === errors) {
                                if (data20.name !== void 0) {
                                  let data21 = data20.name;
                                  const _errs50 = errors;
                                  const _errs51 = errors;
                                  if (errors === _errs51) {
                                    if (typeof data21 === "string") {
                                      if (func2(data21) > 200) {
                                        validate20.errors = [{ instancePath: instancePath + "/project/name", schemaPath: "#/$defs/shortText/maxLength", keyword: "maxLength", params: { limit: 200 }, message: "must NOT have more than 200 characters" }];
                                        return false;
                                      } else {
                                        if (func2(data21) < 1) {
                                          validate20.errors = [{ instancePath: instancePath + "/project/name", schemaPath: "#/$defs/shortText/minLength", keyword: "minLength", params: { limit: 1 }, message: "must NOT have fewer than 1 characters" }];
                                          return false;
                                        }
                                      }
                                    } else {
                                      validate20.errors = [{ instancePath: instancePath + "/project/name", schemaPath: "#/$defs/shortText/type", keyword: "type", params: { type: "string" }, message: "must be string" }];
                                      return false;
                                    }
                                  }
                                  var valid19 = _errs50 === errors;
                                } else {
                                  var valid19 = true;
                                }
                                if (valid19) {
                                  if (data20.scope !== void 0) {
                                    let data22 = data20.scope;
                                    const _errs53 = errors;
                                    if (!(data22 === "draft" || data22 === "defined")) {
                                      validate20.errors = [{ instancePath: instancePath + "/project/scope", schemaPath: "#/$defs/scope/enum", keyword: "enum", params: { allowedValues: schema36.enum }, message: "must be equal to one of the allowed values" }];
                                      return false;
                                    }
                                    var valid19 = _errs53 === errors;
                                  } else {
                                    var valid19 = true;
                                  }
                                  if (valid19) {
                                    if (data20.percent !== void 0) {
                                      let data23 = data20.percent;
                                      const _errs55 = errors;
                                      const _errs56 = errors;
                                      if (!(typeof data23 == "number" && (!(data23 % 1) && !isNaN(data23)) && isFinite(data23)) && data23 !== null) {
                                        validate20.errors = [{ instancePath: instancePath + "/project/percent", schemaPath: "#/$defs/percent/type", keyword: "type", params: { type: schema37.type }, message: "must be integer,null" }];
                                        return false;
                                      }
                                      if (errors === _errs56) {
                                        if (typeof data23 == "number" && isFinite(data23)) {
                                          if (data23 > 100 || isNaN(data23)) {
                                            validate20.errors = [{ instancePath: instancePath + "/project/percent", schemaPath: "#/$defs/percent/maximum", keyword: "maximum", params: { comparison: "<=", limit: 100 }, message: "must be <= 100" }];
                                            return false;
                                          } else {
                                            if (data23 < 0 || isNaN(data23)) {
                                              validate20.errors = [{ instancePath: instancePath + "/project/percent", schemaPath: "#/$defs/percent/minimum", keyword: "minimum", params: { comparison: ">=", limit: 0 }, message: "must be >= 0" }];
                                              return false;
                                            }
                                          }
                                        }
                                      }
                                      var valid19 = _errs55 === errors;
                                    } else {
                                      var valid19 = true;
                                    }
                                    if (valid19) {
                                      if (data20.weight_done !== void 0) {
                                        let data24 = data20.weight_done;
                                        const _errs58 = errors;
                                        const _errs59 = errors;
                                        if (errors === _errs59) {
                                          if (typeof data24 == "number" && isFinite(data24)) {
                                            if (data24 < 0 || isNaN(data24)) {
                                              validate20.errors = [{ instancePath: instancePath + "/project/weight_done", schemaPath: "#/$defs/weight/minimum", keyword: "minimum", params: { comparison: ">=", limit: 0 }, message: "must be >= 0" }];
                                              return false;
                                            }
                                          } else {
                                            validate20.errors = [{ instancePath: instancePath + "/project/weight_done", schemaPath: "#/$defs/weight/type", keyword: "type", params: { type: "number" }, message: "must be number" }];
                                            return false;
                                          }
                                        }
                                        var valid19 = _errs58 === errors;
                                      } else {
                                        var valid19 = true;
                                      }
                                      if (valid19) {
                                        if (data20.weight_total !== void 0) {
                                          let data25 = data20.weight_total;
                                          const _errs61 = errors;
                                          const _errs62 = errors;
                                          if (errors === _errs62) {
                                            if (typeof data25 == "number" && isFinite(data25)) {
                                              if (data25 < 0 || isNaN(data25)) {
                                                validate20.errors = [{ instancePath: instancePath + "/project/weight_total", schemaPath: "#/$defs/weight/minimum", keyword: "minimum", params: { comparison: ">=", limit: 0 }, message: "must be >= 0" }];
                                                return false;
                                              }
                                            } else {
                                              validate20.errors = [{ instancePath: instancePath + "/project/weight_total", schemaPath: "#/$defs/weight/type", keyword: "type", params: { type: "number" }, message: "must be number" }];
                                              return false;
                                            }
                                          }
                                          var valid19 = _errs61 === errors;
                                        } else {
                                          var valid19 = true;
                                        }
                                      }
                                    }
                                  }
                                }
                              }
                            }
                          } else {
                            validate20.errors = [{ instancePath: instancePath + "/project", schemaPath: "#/properties/project/type", keyword: "type", params: { type: "object" }, message: "must be object" }];
                            return false;
                          }
                        }
                        var valid14 = _errs47 === errors;
                      } else {
                        var valid14 = true;
                      }
                      if (valid14) {
                        if (data.tracks !== void 0) {
                          let data26 = data.tracks;
                          const _errs64 = errors;
                          if (errors === _errs64) {
                            if (Array.isArray(data26)) {
                              if (data26.length > 20) {
                                validate20.errors = [{ instancePath: instancePath + "/tracks", schemaPath: "#/properties/tracks/maxItems", keyword: "maxItems", params: { limit: 20 }, message: "must NOT have more than 20 items" }];
                                return false;
                              } else {
                                if (data26.length < 1) {
                                  validate20.errors = [{ instancePath: instancePath + "/tracks", schemaPath: "#/properties/tracks/minItems", keyword: "minItems", params: { limit: 1 }, message: "must NOT have fewer than 1 items" }];
                                  return false;
                                } else {
                                  var valid25 = true;
                                  const len4 = data26.length;
                                  for (let i4 = 0; i4 < len4; i4++) {
                                    const _errs66 = errors;
                                    if (!validate21(data26[i4], { instancePath: instancePath + "/tracks/" + i4, parentData: data26, parentDataProperty: i4, rootData, dynamicAnchors })) {
                                      vErrors = vErrors === null ? validate21.errors : vErrors.concat(validate21.errors);
                                      errors = vErrors.length;
                                    }
                                    var valid25 = _errs66 === errors;
                                    if (!valid25) {
                                      break;
                                    }
                                  }
                                }
                              }
                            } else {
                              validate20.errors = [{ instancePath: instancePath + "/tracks", schemaPath: "#/properties/tracks/type", keyword: "type", params: { type: "array" }, message: "must be array" }];
                              return false;
                            }
                          }
                          var valid14 = _errs64 === errors;
                        } else {
                          var valid14 = true;
                        }
                        if (valid14) {
                          if (data.warnings !== void 0) {
                            let data28 = data.warnings;
                            const _errs67 = errors;
                            if (errors === _errs67) {
                              if (Array.isArray(data28)) {
                                if (data28.length > 100) {
                                  validate20.errors = [{ instancePath: instancePath + "/warnings", schemaPath: "#/properties/warnings/maxItems", keyword: "maxItems", params: { limit: 100 }, message: "must NOT have more than 100 items" }];
                                  return false;
                                } else {
                                  var valid26 = true;
                                  const len5 = data28.length;
                                  for (let i5 = 0; i5 < len5; i5++) {
                                    let data29 = data28[i5];
                                    const _errs69 = errors;
                                    if (errors === _errs69) {
                                      if (data29 && typeof data29 == "object" && !Array.isArray(data29)) {
                                        let missing4;
                                        if (data29.file === void 0 && (missing4 = "file") || data29.line === void 0 && (missing4 = "line") || data29.message === void 0 && (missing4 = "message")) {
                                          validate20.errors = [{ instancePath: instancePath + "/warnings/" + i5, schemaPath: "#/properties/warnings/items/required", keyword: "required", params: { missingProperty: missing4 }, message: "must have required property '" + missing4 + "'" }];
                                          return false;
                                        } else {
                                          const _errs71 = errors;
                                          for (const key3 in data29) {
                                            if (!(key3 === "file" || key3 === "line" || key3 === "message")) {
                                              validate20.errors = [{ instancePath: instancePath + "/warnings/" + i5, schemaPath: "#/properties/warnings/items/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key3 }, message: "must NOT have additional properties" }];
                                              return false;
                                              break;
                                            }
                                          }
                                          if (_errs71 === errors) {
                                            if (data29.file !== void 0) {
                                              let data30 = data29.file;
                                              const _errs72 = errors;
                                              const _errs73 = errors;
                                              if (errors === _errs73) {
                                                if (typeof data30 === "string") {
                                                  if (func2(data30) > 300) {
                                                    validate20.errors = [{ instancePath: instancePath + "/warnings/" + i5 + "/file", schemaPath: "#/$defs/path/maxLength", keyword: "maxLength", params: { limit: 300 }, message: "must NOT have more than 300 characters" }];
                                                    return false;
                                                  } else {
                                                    if (func2(data30) < 1) {
                                                      validate20.errors = [{ instancePath: instancePath + "/warnings/" + i5 + "/file", schemaPath: "#/$defs/path/minLength", keyword: "minLength", params: { limit: 1 }, message: "must NOT have fewer than 1 characters" }];
                                                      return false;
                                                    } else {
                                                      if (!pattern6.test(data30)) {
                                                        validate20.errors = [{ instancePath: instancePath + "/warnings/" + i5 + "/file", schemaPath: "#/$defs/path/pattern", keyword: "pattern", params: { pattern: "^(?!/)(?!.*\\.\\.)[^\\\\]+$" }, message: 'must match pattern "^(?!/)(?!.*\\.\\.)[^\\\\]+$"' }];
                                                        return false;
                                                      }
                                                    }
                                                  }
                                                } else {
                                                  validate20.errors = [{ instancePath: instancePath + "/warnings/" + i5 + "/file", schemaPath: "#/$defs/path/type", keyword: "type", params: { type: "string" }, message: "must be string" }];
                                                  return false;
                                                }
                                              }
                                              var valid27 = _errs72 === errors;
                                            } else {
                                              var valid27 = true;
                                            }
                                            if (valid27) {
                                              if (data29.line !== void 0) {
                                                let data31 = data29.line;
                                                const _errs75 = errors;
                                                if (!(typeof data31 == "number" && (!(data31 % 1) && !isNaN(data31)) && isFinite(data31))) {
                                                  validate20.errors = [{ instancePath: instancePath + "/warnings/" + i5 + "/line", schemaPath: "#/properties/warnings/items/properties/line/type", keyword: "type", params: { type: "integer" }, message: "must be integer" }];
                                                  return false;
                                                }
                                                if (errors === _errs75) {
                                                  if (typeof data31 == "number" && isFinite(data31)) {
                                                    if (data31 < 1 || isNaN(data31)) {
                                                      validate20.errors = [{ instancePath: instancePath + "/warnings/" + i5 + "/line", schemaPath: "#/properties/warnings/items/properties/line/minimum", keyword: "minimum", params: { comparison: ">=", limit: 1 }, message: "must be >= 1" }];
                                                      return false;
                                                    }
                                                  }
                                                }
                                                var valid27 = _errs75 === errors;
                                              } else {
                                                var valid27 = true;
                                              }
                                              if (valid27) {
                                                if (data29.message !== void 0) {
                                                  let data32 = data29.message;
                                                  const _errs77 = errors;
                                                  const _errs78 = errors;
                                                  if (errors === _errs78) {
                                                    if (typeof data32 === "string") {
                                                      if (func2(data32) > 500) {
                                                        validate20.errors = [{ instancePath: instancePath + "/warnings/" + i5 + "/message", schemaPath: "#/$defs/text/maxLength", keyword: "maxLength", params: { limit: 500 }, message: "must NOT have more than 500 characters" }];
                                                        return false;
                                                      }
                                                    } else {
                                                      validate20.errors = [{ instancePath: instancePath + "/warnings/" + i5 + "/message", schemaPath: "#/$defs/text/type", keyword: "type", params: { type: "string" }, message: "must be string" }];
                                                      return false;
                                                    }
                                                  }
                                                  var valid27 = _errs77 === errors;
                                                } else {
                                                  var valid27 = true;
                                                }
                                              }
                                            }
                                          }
                                        }
                                      } else {
                                        validate20.errors = [{ instancePath: instancePath + "/warnings/" + i5, schemaPath: "#/properties/warnings/items/type", keyword: "type", params: { type: "object" }, message: "must be object" }];
                                        return false;
                                      }
                                    }
                                    var valid26 = _errs69 === errors;
                                    if (!valid26) {
                                      break;
                                    }
                                  }
                                }
                              } else {
                                validate20.errors = [{ instancePath: instancePath + "/warnings", schemaPath: "#/properties/warnings/type", keyword: "type", params: { type: "array" }, message: "must be array" }];
                                return false;
                              }
                            }
                            var valid14 = _errs67 === errors;
                          } else {
                            var valid14 = true;
                          }
                          if (valid14) {
                            if (data.dependencies !== void 0) {
                              let data33 = data.dependencies;
                              const _errs80 = errors;
                              if (errors === _errs80) {
                                if (Array.isArray(data33)) {
                                  if (data33.length > 500) {
                                    validate20.errors = [{ instancePath: instancePath + "/dependencies", schemaPath: "#/properties/dependencies/maxItems", keyword: "maxItems", params: { limit: 500 }, message: "must NOT have more than 500 items" }];
                                    return false;
                                  } else {
                                    var valid30 = true;
                                    const len6 = data33.length;
                                    for (let i6 = 0; i6 < len6; i6++) {
                                      let data34 = data33[i6];
                                      const _errs82 = errors;
                                      if (errors === _errs82) {
                                        if (data34 && typeof data34 == "object" && !Array.isArray(data34)) {
                                          let missing5;
                                          if (data34.ecosystem === void 0 && (missing5 = "ecosystem") || data34.name === void 0 && (missing5 = "name") || data34.version === void 0 && (missing5 = "version") || data34.dev === void 0 && (missing5 = "dev")) {
                                            validate20.errors = [{ instancePath: instancePath + "/dependencies/" + i6, schemaPath: "#/properties/dependencies/items/required", keyword: "required", params: { missingProperty: missing5 }, message: "must have required property '" + missing5 + "'" }];
                                            return false;
                                          } else {
                                            const _errs84 = errors;
                                            for (const key4 in data34) {
                                              if (!(key4 === "ecosystem" || key4 === "name" || key4 === "version" || key4 === "dev")) {
                                                validate20.errors = [{ instancePath: instancePath + "/dependencies/" + i6, schemaPath: "#/properties/dependencies/items/additionalProperties", keyword: "additionalProperties", params: { additionalProperty: key4 }, message: "must NOT have additional properties" }];
                                                return false;
                                                break;
                                              }
                                            }
                                            if (_errs84 === errors) {
                                              if (data34.ecosystem !== void 0) {
                                                let data35 = data34.ecosystem;
                                                const _errs85 = errors;
                                                if (!(data35 === "npm" || data35 === "PyPI")) {
                                                  validate20.errors = [{ instancePath: instancePath + "/dependencies/" + i6 + "/ecosystem", schemaPath: "#/properties/dependencies/items/properties/ecosystem/enum", keyword: "enum", params: { allowedValues: schema31.properties.dependencies.items.properties.ecosystem.enum }, message: "must be equal to one of the allowed values" }];
                                                  return false;
                                                }
                                                var valid31 = _errs85 === errors;
                                              } else {
                                                var valid31 = true;
                                              }
                                              if (valid31) {
                                                if (data34.name !== void 0) {
                                                  let data36 = data34.name;
                                                  const _errs86 = errors;
                                                  if (errors === _errs86) {
                                                    if (typeof data36 === "string") {
                                                      if (func2(data36) > 214) {
                                                        validate20.errors = [{ instancePath: instancePath + "/dependencies/" + i6 + "/name", schemaPath: "#/properties/dependencies/items/properties/name/maxLength", keyword: "maxLength", params: { limit: 214 }, message: "must NOT have more than 214 characters" }];
                                                        return false;
                                                      } else {
                                                        if (func2(data36) < 1) {
                                                          validate20.errors = [{ instancePath: instancePath + "/dependencies/" + i6 + "/name", schemaPath: "#/properties/dependencies/items/properties/name/minLength", keyword: "minLength", params: { limit: 1 }, message: "must NOT have fewer than 1 characters" }];
                                                          return false;
                                                        } else {
                                                          if (!pattern11.test(data36)) {
                                                            validate20.errors = [{ instancePath: instancePath + "/dependencies/" + i6 + "/name", schemaPath: "#/properties/dependencies/items/properties/name/pattern", keyword: "pattern", params: { pattern: "^[@A-Za-z0-9][A-Za-z0-9._~/-]*$" }, message: 'must match pattern "^[@A-Za-z0-9][A-Za-z0-9._~/-]*$"' }];
                                                            return false;
                                                          }
                                                        }
                                                      }
                                                    } else {
                                                      validate20.errors = [{ instancePath: instancePath + "/dependencies/" + i6 + "/name", schemaPath: "#/properties/dependencies/items/properties/name/type", keyword: "type", params: { type: "string" }, message: "must be string" }];
                                                      return false;
                                                    }
                                                  }
                                                  var valid31 = _errs86 === errors;
                                                } else {
                                                  var valid31 = true;
                                                }
                                                if (valid31) {
                                                  if (data34.version !== void 0) {
                                                    let data37 = data34.version;
                                                    const _errs88 = errors;
                                                    const _errs89 = errors;
                                                    let valid32 = false;
                                                    let passing0 = null;
                                                    const _errs90 = errors;
                                                    if (errors === _errs90) {
                                                      if (typeof data37 === "string") {
                                                        if (func2(data37) > 100) {
                                                          const err4 = { instancePath: instancePath + "/dependencies/" + i6 + "/version", schemaPath: "#/properties/dependencies/items/properties/version/oneOf/0/maxLength", keyword: "maxLength", params: { limit: 100 }, message: "must NOT have more than 100 characters" };
                                                          if (vErrors === null) {
                                                            vErrors = [err4];
                                                          } else {
                                                            vErrors.push(err4);
                                                          }
                                                          errors++;
                                                        } else {
                                                          if (func2(data37) < 1) {
                                                            const err5 = { instancePath: instancePath + "/dependencies/" + i6 + "/version", schemaPath: "#/properties/dependencies/items/properties/version/oneOf/0/minLength", keyword: "minLength", params: { limit: 1 }, message: "must NOT have fewer than 1 characters" };
                                                            if (vErrors === null) {
                                                              vErrors = [err5];
                                                            } else {
                                                              vErrors.push(err5);
                                                            }
                                                            errors++;
                                                          } else {
                                                            if (!pattern12.test(data37)) {
                                                              const err6 = { instancePath: instancePath + "/dependencies/" + i6 + "/version", schemaPath: "#/properties/dependencies/items/properties/version/oneOf/0/pattern", keyword: "pattern", params: { pattern: "^[0-9A-Za-z][0-9A-Za-z.+_!-]*$" }, message: 'must match pattern "^[0-9A-Za-z][0-9A-Za-z.+_!-]*$"' };
                                                              if (vErrors === null) {
                                                                vErrors = [err6];
                                                              } else {
                                                                vErrors.push(err6);
                                                              }
                                                              errors++;
                                                            }
                                                          }
                                                        }
                                                      } else {
                                                        const err7 = { instancePath: instancePath + "/dependencies/" + i6 + "/version", schemaPath: "#/properties/dependencies/items/properties/version/oneOf/0/type", keyword: "type", params: { type: "string" }, message: "must be string" };
                                                        if (vErrors === null) {
                                                          vErrors = [err7];
                                                        } else {
                                                          vErrors.push(err7);
                                                        }
                                                        errors++;
                                                      }
                                                    }
                                                    var _valid2 = _errs90 === errors;
                                                    if (_valid2) {
                                                      valid32 = true;
                                                      passing0 = 0;
                                                    }
                                                    const _errs92 = errors;
                                                    if (data37 !== null) {
                                                      const err8 = { instancePath: instancePath + "/dependencies/" + i6 + "/version", schemaPath: "#/properties/dependencies/items/properties/version/oneOf/1/type", keyword: "type", params: { type: "null" }, message: "must be null" };
                                                      if (vErrors === null) {
                                                        vErrors = [err8];
                                                      } else {
                                                        vErrors.push(err8);
                                                      }
                                                      errors++;
                                                    }
                                                    var _valid2 = _errs92 === errors;
                                                    if (_valid2 && valid32) {
                                                      valid32 = false;
                                                      passing0 = [passing0, 1];
                                                    } else {
                                                      if (_valid2) {
                                                        valid32 = true;
                                                        passing0 = 1;
                                                      }
                                                    }
                                                    if (!valid32) {
                                                      const err9 = { instancePath: instancePath + "/dependencies/" + i6 + "/version", schemaPath: "#/properties/dependencies/items/properties/version/oneOf", keyword: "oneOf", params: { passingSchemas: passing0 }, message: "must match exactly one schema in oneOf" };
                                                      if (vErrors === null) {
                                                        vErrors = [err9];
                                                      } else {
                                                        vErrors.push(err9);
                                                      }
                                                      errors++;
                                                      validate20.errors = vErrors;
                                                      return false;
                                                    } else {
                                                      errors = _errs89;
                                                      if (vErrors !== null) {
                                                        if (_errs89) {
                                                          vErrors.length = _errs89;
                                                        } else {
                                                          vErrors = null;
                                                        }
                                                      }
                                                    }
                                                    var valid31 = _errs88 === errors;
                                                  } else {
                                                    var valid31 = true;
                                                  }
                                                  if (valid31) {
                                                    if (data34.dev !== void 0) {
                                                      const _errs94 = errors;
                                                      if (typeof data34.dev !== "boolean") {
                                                        validate20.errors = [{ instancePath: instancePath + "/dependencies/" + i6 + "/dev", schemaPath: "#/properties/dependencies/items/properties/dev/type", keyword: "type", params: { type: "boolean" }, message: "must be boolean" }];
                                                        return false;
                                                      }
                                                      var valid31 = _errs94 === errors;
                                                    } else {
                                                      var valid31 = true;
                                                    }
                                                  }
                                                }
                                              }
                                            }
                                          }
                                        } else {
                                          validate20.errors = [{ instancePath: instancePath + "/dependencies/" + i6, schemaPath: "#/properties/dependencies/items/type", keyword: "type", params: { type: "object" }, message: "must be object" }];
                                          return false;
                                        }
                                      }
                                      var valid30 = _errs82 === errors;
                                      if (!valid30) {
                                        break;
                                      }
                                    }
                                  }
                                } else {
                                  validate20.errors = [{ instancePath: instancePath + "/dependencies", schemaPath: "#/properties/dependencies/type", keyword: "type", params: { type: "array" }, message: "must be array" }];
                                  return false;
                                }
                              }
                              var valid14 = _errs80 === errors;
                            } else {
                              var valid14 = true;
                            }
                          }
                        }
                      }
                    }
                  }
                }
              }
            }
          }
        }
      }
    } else {
      validate20.errors = [{ instancePath, schemaPath: "#/type", keyword: "type", params: { type: "object" }, message: "must be object" }];
      return false;
    }
  }
  validate20.errors = vErrors;
  return errors === 0;
}
validate20.evaluated = { "props": true, "dynamicProps": false, "dynamicItems": false };
export {
  validate_snapshot_standalone_default as default,
  validate
};
