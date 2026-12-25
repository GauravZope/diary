/*! Third-party licenses: see THIRD_PARTY_LICENSES.txt */

// node_modules/@noble/hashes/utils.js
function isBytes(a) {
  return a instanceof Uint8Array || ArrayBuffer.isView(a) && a.constructor.name === "Uint8Array" && "BYTES_PER_ELEMENT" in a && a.BYTES_PER_ELEMENT === 1;
}
var atitle = (title) => title ? `"${title}" ` : "";
var hasOwn = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
function anumber(n, title = "") {
  if (typeof n !== "number")
    throw new TypeError(atitle(title) + "expected number, got " + typeof n);
  if (!Number.isSafeInteger(n) || n < 0)
    throw new RangeError(atitle(title) + "expected integer >= 0, got " + n);
  return n;
}
function _checkOutputLength(length, title = "outputLen") {
  anumber(length, title);
  if (length >= 2 ** 29)
    throw new RangeError(atitle(title) + "expected fewer than 2^29 bytes");
  return length;
}
function abool(value, title = "") {
  if (typeof value !== "boolean")
    throw new TypeError(atitle(title) + "expected boolean, got type=" + typeof value);
  return value;
}
function abytes(value, length, title = "") {
  if (isBytes(value) && (length === void 0 || value.length === length))
    return value;
  if (length !== void 0)
    anumber(length, "length");
  const bytes = isBytes(value);
  const ofLen = length !== void 0 ? ` of length ${length}` : "";
  const got = bytes ? `length=${value.length}` : `type=${typeof value}`;
  const message = atitle(title) + "expected Uint8Array" + ofLen + ", got " + got;
  if (!bytes)
    throw new TypeError(message);
  throw new RangeError(message);
}
function copyBytes(bytes) {
  return Uint8Array.from(abytes(bytes));
}
var aobject = (value, label) => {
  if (value === null || typeof value !== "object" || Array.isArray(value) || Object.prototype.toString.call(value) !== "[object Object]")
    throw new TypeError(atitle(label === "object" ? "" : label) + "expected object, got type=" + typeof value);
};
var aopts = (value, label) => {
  aobject(value, label);
  if (ArrayBuffer.isView(value))
    throw new TypeError(`"${label}" expected object, got ArrayBuffer view`);
  if (hasOwn(value, "__proto__"))
    throw new TypeError(`"${label}.__proto__" is not allowed`);
};
function aexists(instance, checkFinished = true) {
  if (checkFinished !== true && checkFinished !== false)
    throw new TypeError('"checkFinished" expected boolean, got type=' + typeof checkFinished);
  if (instance.destroyed)
    throw new Error("hash was destroyed");
  if (checkFinished && instance.finished)
    throw new Error("digest() was already called");
}
function aoutput(out, instance) {
  abytes(out, void 0, "output");
  const min = instance.outputLen;
  if (!(out.length >= min)) {
    throw new RangeError('"output" expected length >= ' + min);
  }
}
function u8(arr) {
  return new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength);
}
function u32(arr) {
  return new Uint32Array(arr.buffer, arr.byteOffset, Math.floor(arr.byteLength / 4));
}
function clean(...arrays) {
  for (let i = 0; i < arrays.length; i++) {
    arrays[i].fill(0);
  }
}
function createView(arr) {
  return new DataView(arr.buffer, arr.byteOffset, arr.byteLength);
}
var isLE = /* @__PURE__ */ (() => new Uint8Array(new Uint32Array([287454020]).buffer)[0] === 68)();
function byteSwap(word) {
  return word << 24 & 4278190080 | word << 8 & 16711680 | word >>> 8 & 65280 | word >>> 24 & 255;
}
var swap8IfBE = isLE ? (n) => n : (n) => byteSwap(n) >>> 0;
function byteSwap32(arr) {
  for (let i = 0; i < arr.length; i++) {
    arr[i] = byteSwap(arr[i]);
  }
  return arr;
}
var swap32IfBE = isLE ? (u) => u : byteSwap32;
function nextTick(onReject) {
  const host = globalThis;
  if (typeof host.scheduler?.yield === "function") {
    const promise = host.scheduler.yield();
    if (onReject)
      promise.catch(onReject);
    return promise;
  }
  return new Promise((resolve) => host.setTimeout(resolve, 0));
}
function utf8ToBytes(str) {
  if (typeof str !== "string")
    throw new TypeError("string expected");
  const encoded = new TextEncoder().encode(str);
  try {
    return new Uint8Array(encoded);
  } finally {
    clean(encoded);
  }
}
function kdfInputToBytes(data, errorTitle = "") {
  if (typeof data === "string")
    return utf8ToBytes(data);
  return abytes(data, void 0, errorTitle);
}
function checkOpts(defaults, opts, title = "opts", keys = []) {
  aopts(defaults, "defaults");
  if (opts !== void 0)
    aopts(opts, title);
  const merged = Object.assign(/* @__PURE__ */ Object.create(null), defaults, opts);
  if (opts === void 0)
    return merged;
  const proto = Object.getPrototypeOf(opts);
  if ((proto === Object.prototype || proto === null) && Object.getOwnPropertyNames(opts).length === Object.keys(opts).length)
    return merged;
  for (const k of keys.concat(Object.keys(defaults))) {
    if (hasOwn(opts, k)) {
      if (!Object.prototype.propertyIsEnumerable.call(opts, k))
        merged[k] = opts[k];
    } else if (k in opts) {
      for (let p = proto; p !== null; p = Object.getPrototypeOf(p)) {
        if (!hasOwn(p, k))
          continue;
        if (p === Object.prototype)
          break;
        throw new TypeError(`"${k}" option must be an own property`);
      }
    }
  }
  return merged;
}
function _wrapShortHash(stateful, maxLen, direct, onlyDefaultOpts = false) {
  const U8_PROTOTYPE = Uint8Array.prototype;
  const GET_PROTOTYPE = Object.getPrototypeOf;
  const IS_VIEW = ArrayBuffer.isView;
  const HAS_OWN = Object.prototype.hasOwnProperty;
  const GET_TAG = Object.getOwnPropertyDescriptor(GET_PROTOTYPE(U8_PROTOTYPE), Symbol.toStringTag).get;
  const oneShot = (msg, opts) => (
    // These intrinsic checks cannot invoke input-controlled code: Proxies fail isView before
    // getPrototypeOf, while subclasses, Buffer, cross-realm views, and forged metadata stay on the
    // stateful path. Passing all checks guarantees a plain Uint8Array, so abytes(msg) is skipped.
    onlyDefaultOpts && opts !== void 0 || !IS_VIEW(msg) || GET_PROTOTYPE(msg) !== U8_PROTOTYPE || GET_TAG.call(msg) !== "Uint8Array" || HAS_OWN.call(msg, "length") || HAS_OWN.call(msg, "buffer") || HAS_OWN.call(msg, "byteOffset") || HAS_OWN.call(msg, "byteLength") || msg.length > maxLen ? stateful(msg, opts) : direct(msg, msg.length)
  );
  return Object.freeze(Object.assign(oneShot, stateful));
}
function _initHasher(hashC, hashCons, info) {
  const tmp = hashCons(void 0);
  hashC.outputLen = tmp.outputLen;
  hashC.blockLen = tmp.blockLen;
  hashC.canXOF = tmp.canXOF;
  hashC.create = (opts) => hashCons(opts);
  if (info)
    Object.assign(hashC, info);
  return Object.freeze(hashC);
}
function _createHasher(hashCons, info) {
  const hashC = (msg, opts) => {
    const h = hashCons(opts);
    try {
      return h.update(msg).digest();
    } catch (error) {
      h.destroy();
      throw error;
    }
  };
  return _initHasher(hashC, hashCons, info);
}
function randomBytes(bytesLength = 32) {
  anumber(bytesLength, "bytesLength");
  const cr = typeof globalThis === "object" ? globalThis.crypto : null;
  if (typeof cr?.getRandomValues !== "function")
    throw new Error("crypto.getRandomValues must be defined");
  if (bytesLength > 65536)
    throw new RangeError(`"bytesLength" expected <= 65536, got ${bytesLength}`);
  return cr.getRandomValues(new Uint8Array(bytesLength));
}
var oidNist = (suffix) => ({
  // Current NIST hashAlgs suffixes used here fit in one DER subidentifier octet.
  // Larger suffix values would need base-128 OID encoding and a different length byte.
  oid: Uint8Array.from([6, 9, 96, 134, 72, 1, 101, 3, 4, 2, suffix])
});

// node_modules/@noble/hashes/_u64.js
var fromNumH = (n) => n / 2 ** 32 | 0;
var fromNumL = (n) => n >>> 0;
function setU64FromNum(view, byteOffset, n, isLE2) {
  const h = fromNumH(n);
  const l = fromNumL(n);
  view.setUint32(byteOffset, isLE2 ? l : h, isLE2);
  view.setUint32(byteOffset + 4, isLE2 ? h : l, isLE2);
}

// node_modules/@noble/hashes/_md.js
var HashMD = class {
  blockLen;
  outputLen;
  canXOF = false;
  padOffset;
  isLE;
  // For partial updates less than block size
  buffer;
  view;
  finished = false;
  length = 0;
  pos = 0;
  destroyed = false;
  constructor(blockLen, outputLen, padOffset, isLE2) {
    anumber(blockLen, "blockLen");
    anumber(outputLen, "outputLen");
    anumber(padOffset, "padOffset");
    abool(isLE2, "isLE");
    this.blockLen = blockLen;
    this.outputLen = outputLen;
    this.padOffset = padOffset;
    this.isLE = isLE2;
    this.buffer = new Uint8Array(blockLen);
    this.view = createView(this.buffer);
  }
  update(data) {
    aexists(this);
    abytes(data);
    const { view, buffer, blockLen } = this;
    const len = data.length;
    let processed = false;
    for (let pos = 0; pos < len; ) {
      const take = Math.min(blockLen - this.pos, len - pos);
      if (take === blockLen) {
        if (len - pos < 2 * blockLen && data.byteLength - pos >= blockLen) {
          buffer.set(len === blockLen ? data : data.subarray(pos, pos + blockLen));
          this.process(view, 0);
          buffer.fill(0);
          pos += blockLen;
          processed = true;
          continue;
        }
        const dataView = createView(data);
        for (; blockLen <= len - pos; pos += blockLen)
          this.process(dataView, pos);
        processed = true;
        continue;
      }
      buffer.set(pos === 0 && take === len ? data : data.subarray(pos, pos + take), this.pos);
      this.pos += take;
      pos += take;
      if (this.pos === blockLen) {
        this.process(view, 0);
        this.pos = 0;
        processed = true;
      }
    }
    this.length += data.length;
    if (processed)
      this.roundClean();
    return this;
  }
  digestInto(out) {
    aexists(this);
    aoutput(out, this);
    this.finished = true;
    const { buffer, view, blockLen, isLE: isLE2 } = this;
    let { pos } = this;
    buffer[pos++] = 128;
    buffer.fill(0, pos);
    if (this.padOffset > blockLen - pos) {
      this.process(view, 0);
      buffer.fill(0);
    }
    setU64FromNum(view, blockLen - 8, this.length * 8, isLE2);
    this.process(view, 0);
    this.roundClean();
    const len = this.outputLen;
    const outLen = len / 4;
    const state = this.get();
    if (len % 4 || outLen > state.length)
      throw new Error("invalid outputLen");
    for (let i = 0, p = 0; i < outLen; i++, p += 4) {
      const w = state[i];
      if (isLE2) {
        out[p] = w;
        out[p + 1] = w >>> 8;
        out[p + 2] = w >>> 16;
        out[p + 3] = w >>> 24;
      } else {
        out[p] = w >>> 24;
        out[p + 1] = w >>> 16;
        out[p + 2] = w >>> 8;
        out[p + 3] = w;
      }
    }
  }
  digest() {
    const { buffer, outputLen } = this;
    this.digestInto(buffer);
    const res = buffer.slice(0, outputLen);
    this.destroy();
    return res;
  }
  _cloneIntoMeta(to) {
    const { buffer, length, finished, destroyed, pos } = this;
    to.destroyed = destroyed;
    to.finished = finished;
    to.length = length;
    to.pos = pos;
    if (pos)
      to.buffer.set(buffer);
    return to;
  }
  clone() {
    return this._cloneInto();
  }
};
function _primeRoots(out, fn, check) {
  let h = 0;
  for (let p = 2, i = 0; i < out.length; p++) {
    let d = 2;
    while (p % d)
      d++;
    if (d === p) {
      const w = fn(p) % 1 * 2 ** 32 | 0;
      out[i++] = w;
      h = (h << 5) - h + w | 0;
    }
  }
  if (h !== check)
    throw new Error("invalid SHA2 constants");
  return out;
}
var SHA256_IV = /* @__PURE__ */ _primeRoots(
  /* @__PURE__ */ new Uint32Array(8),
  Math.sqrt,
  -1516613119
);

// node_modules/@noble/hashes/sha2.js
var SHA256_K = /* @__PURE__ */ _primeRoots(
  /* @__PURE__ */ new Int32Array(64),
  Math.cbrt,
  -366505483
);
var SHA256_W = /* @__PURE__ */ new Int32Array(/* @__PURE__ */ new ArrayBuffer(64));
var sha256OneShotBusy = false;
function setBig32(out, pos, word) {
  out[pos] = word >>> 24;
  out[pos + 1] = word >>> 16;
  out[pos + 2] = word >>> 8;
  out[pos + 3] = word;
}
var SHA256_S = /* @__PURE__ */ new Int32Array(8);
function sha256Compress(S, W) {
  let A = S[0], B = S[1], C = S[2], D = S[3], E = S[4], F = S[5], G = S[6], H = S[7];
  let T1 = 0, T2 = 0;
  for (let i = 0; i < 64; i += 2) {
    const j = i & 15;
    let w0 = W[j];
    if (i >= 16) {
      const W15 = W[j + 1 & 15], W2 = W[j + 14 & 15];
      w0 = (w0 + ((W15 >>> 7 | W15 << 25) ^ (W15 >>> 18 | W15 << 14) ^ W15 >>> 3) | 0) + (W[j + 9 & 15] + ((W2 >>> 17 | W2 << 15) ^ (W2 >>> 19 | W2 << 13) ^ W2 >>> 10) | 0) | 0;
      W[j] = w0;
    }
    T1 = ((H + SHA256_K[i] | 0) + w0 | 0) + (G ^ E & (F ^ G)) | 0;
    T1 = T1 + ((E >>> 6 | E << 26) ^ (E >>> 11 | E << 21) ^ (E >>> 25 | E << 7)) | 0;
    T2 = ((A >>> 2 | A << 30) ^ (A >>> 13 | A << 19) ^ (A >>> 22 | A << 10)) + (A & B ^ C & (A ^ B)) | 0;
    H = G;
    G = F;
    F = E;
    E = D + T1 | 0;
    D = C;
    C = B;
    B = A;
    A = T1 + T2 | 0;
    const j1 = i + 1 & 15;
    let w1 = W[j1];
    if (i >= 16) {
      const W15 = W[j1 + 1 & 15], W2 = W[j1 + 14 & 15];
      w1 = (w1 + ((W15 >>> 7 | W15 << 25) ^ (W15 >>> 18 | W15 << 14) ^ W15 >>> 3) | 0) + (W[j1 + 9 & 15] + ((W2 >>> 17 | W2 << 15) ^ (W2 >>> 19 | W2 << 13) ^ W2 >>> 10) | 0) | 0;
      W[j1] = w1;
    }
    T1 = ((H + SHA256_K[i + 1] | 0) + w1 | 0) + (G ^ E & (F ^ G)) | 0;
    T1 = T1 + ((E >>> 6 | E << 26) ^ (E >>> 11 | E << 21) ^ (E >>> 25 | E << 7)) | 0;
    T2 = ((A >>> 2 | A << 30) ^ (A >>> 13 | A << 19) ^ (A >>> 22 | A << 10)) + (A & B ^ C & (A ^ B)) | 0;
    H = G;
    G = F;
    F = E;
    E = D + T1 | 0;
    D = C;
    C = B;
    B = A;
    A = T1 + T2 | 0;
  }
  S[0] = A + S[0] | 0;
  S[1] = B + S[1] | 0;
  S[2] = C + S[2] | 0;
  S[3] = D + S[3] | 0;
  S[4] = E + S[4] | 0;
  S[5] = F + S[5] | 0;
  S[6] = G + S[6] | 0;
  S[7] = H + S[7] | 0;
}
function sha256OneShotCore(input, len, IV, outputLen, W, S) {
  S.set(IV);
  for (let start = 0; ; start += 64) {
    const blockLen = Math.min(64, Math.max(0, len - start));
    let pos = 0;
    for (; pos + 4 <= blockLen; pos += 4) {
      const offset = start + pos;
      W[pos >>> 2] = input[offset] << 24 | input[offset + 1] << 16 | input[offset + 2] << 8 | input[offset + 3];
    }
    for (let i = pos >>> 2; i < 16; i++)
      W[i] = 0;
    let word = 0;
    let shift = 24;
    for (; pos < blockLen; pos++, shift -= 8)
      word |= input[start + pos] << shift;
    if (len >= start && blockLen < 64)
      W[pos >>> 2] = word | 128 << shift;
    const last = len - start < 56;
    if (last)
      W[15] = len * 8;
    sha256Compress(S, W);
    if (last)
      break;
  }
  const out = new Uint8Array(outputLen);
  for (let pos = 0; pos < outputLen; pos += 4)
    setBig32(out, pos, S[pos >>> 2]);
  return out;
}
function sha256HashOneShot(input, len, IV, outputLen) {
  const shared = !sha256OneShotBusy;
  const W = shared ? SHA256_W : new Int32Array(16);
  const S = shared ? SHA256_S : new Int32Array(8);
  if (shared)
    sha256OneShotBusy = true;
  try {
    return sha256OneShotCore(input, len, IV, outputLen, W, S);
  } finally {
    for (let i = 0; i < 16; i++)
      W[i] = 0;
    for (let i = 0; i < 8; i++)
      S[i] = 0;
    if (shared)
      sha256OneShotBusy = false;
  }
}
function sha256Wrap(stateful, IV) {
  const outputLen = stateful.outputLen;
  return _wrapShortHash(stateful, 119, (input, len) => sha256HashOneShot(input, len, IV, outputLen));
}
var SHA2_32B = class extends HashMD {
  // Chaining value in one Int32Array(8), updated in place by the shared sha256Compress().
  S;
  constructor(outputLen, IV) {
    super(64, outputLen, 8, false);
    const S = new Int32Array(8);
    S.set(IV);
    this.S = S;
  }
  get() {
    return this.S;
  }
  _cloneInto(to) {
    (to ||= new this.constructor()).S.set(this.S);
    return this._cloneIntoMeta(to);
  }
  process(view, offset) {
    for (let i = 0; i < 16; i++, offset += 4)
      SHA256_W[i] = view.getInt32(offset, false);
    sha256Compress(this.S, SHA256_W);
  }
  roundClean() {
    for (let i = 0; i < 16; i++)
      SHA256_W[i] = 0;
  }
  destroy() {
    this.destroyed = true;
    this.buffer.fill(0);
    for (let i = 0; i < 8; i++)
      this.S[i] = 0;
  }
};
var _SHA256 = class extends SHA2_32B {
  constructor() {
    super(32, SHA256_IV);
  }
};
var sha256 = /* @__PURE__ */ sha256Wrap(
  /* @__PURE__ */ _createHasher(() => new _SHA256(), /* @__PURE__ */ oidNist(1)),
  SHA256_IV
);

// node_modules/@scure/bip39/index.js
var isJapanese = (wordlist2) => wordlist2[0] === "\u3042\u3044\u3053\u304F\u3057\u3093";
function isWellFormedUnicode(value) {
  for (let i = 0; i < value.length; i++) {
    const current = value.charCodeAt(i);
    if (current >= 55296 && current <= 56319) {
      if (i + 1 >= value.length)
        return false;
      const next = value.charCodeAt(++i);
      if (next < 56320 || next > 57343)
        return false;
    } else if (current >= 56320 && current <= 57343) {
      return false;
    }
  }
  return true;
}
function nfkd(str) {
  if (typeof str !== "string")
    throw new TypeError("invalid mnemonic type: " + typeof str);
  if (!isWellFormedUnicode(str))
    throw new TypeError("expected well-formed Unicode string");
  return str.normalize("NFKD");
}
function normalize(str) {
  const norm = nfkd(str);
  const words = norm.split(" ");
  if (![12, 15, 18, 21, 24].includes(words.length))
    throw new Error("Invalid mnemonic");
  return { nfkd: norm, words };
}
function aentropy(ent) {
  abytes(ent);
  if (![16, 20, 24, 28, 32].includes(ent.length))
    throw new RangeError("invalid entropy length");
}
function generateMnemonic(wordlist2, strength = 128) {
  anumber(strength);
  if (strength % 32 !== 0 || strength > 256)
    throw new RangeError("Invalid entropy");
  return entropyToMnemonic(randomBytes(strength / 8), wordlist2);
}
var calcChecksum = (entropy) => {
  const bitsLeft = 8 - entropy.length / 4;
  return sha256(entropy)[0] >> bitsLeft << bitsLeft;
};
function awordlist(wordlist2) {
  if (!Array.isArray(wordlist2) || wordlist2.length !== 2048 || typeof wordlist2[0] !== "string")
    throw new TypeError("Wordlist: expected array of 2048 strings");
  wordlist2.forEach((i) => {
    if (typeof i !== "string")
      throw new TypeError("wordlist: non-string element: " + i);
    if (!isWellFormedUnicode(i))
      throw new TypeError("wordlist: expected well-formed Unicode string");
  });
}
function encodeWords(entropy, wordlist2) {
  awordlist(wordlist2);
  const bytes = new Uint8Array(entropy.length + 1);
  bytes.set(entropy);
  bytes[entropy.length] = calcChecksum(entropy);
  const words = [];
  let carry = 0;
  let bits = 0;
  for (const byte of bytes) {
    carry = carry << 8 | byte;
    bits += 8;
    if (bits >= 11) {
      bits -= 11;
      words.push(wordlist2[carry >>> bits & 2047]);
      carry &= (1 << bits) - 1;
    }
  }
  return words;
}
function decodeWords(words, wordlist2) {
  awordlist(wordlist2);
  const entLen = words.length / 3 * 4;
  const bytes = new Uint8Array(entLen + 1);
  let carry = 0;
  let bits = 0;
  let pos = 0;
  for (const word of words) {
    const index = wordlist2.indexOf(word);
    if (index === -1)
      throw new Error("Unknown word: " + word);
    carry = carry << 11 | index;
    bits += 11;
    while (bits >= 8) {
      bits -= 8;
      bytes[pos++] = carry >>> bits & 255;
    }
    carry &= (1 << bits) - 1;
  }
  if (bits > 0)
    bytes[pos] = carry << 8 - bits;
  const entropy = bytes.subarray(0, entLen);
  if (bytes[entLen] !== calcChecksum(entropy))
    throw new Error("Invalid checksum");
  return Uint8Array.from(entropy);
}
function mnemonicToEntropy(mnemonic, wordlist2) {
  const { words } = normalize(mnemonic);
  const entropy = decodeWords(words, wordlist2);
  aentropy(entropy);
  return entropy;
}
function entropyToMnemonic(entropy, wordlist2) {
  aentropy(entropy);
  const words = encodeWords(entropy, wordlist2);
  return words.join(isJapanese(wordlist2) ? "\u3000" : " ");
}
function validateMnemonic(mnemonic, wordlist2) {
  try {
    mnemonicToEntropy(mnemonic, wordlist2);
  } catch (e) {
    return false;
  }
  return true;
}

// node_modules/@scure/bip39/wordlists/english.js
var wordlist = /* @__PURE__ */ Object.freeze(`abandon
ability
able
about
above
absent
absorb
abstract
absurd
abuse
access
accident
account
accuse
achieve
acid
acoustic
acquire
across
act
action
actor
actress
actual
adapt
add
addict
address
adjust
admit
adult
advance
advice
aerobic
affair
afford
afraid
again
age
agent
agree
ahead
aim
air
airport
aisle
alarm
album
alcohol
alert
alien
all
alley
allow
almost
alone
alpha
already
also
alter
always
amateur
amazing
among
amount
amused
analyst
anchor
ancient
anger
angle
angry
animal
ankle
announce
annual
another
answer
antenna
antique
anxiety
any
apart
apology
appear
apple
approve
april
arch
arctic
area
arena
argue
arm
armed
armor
army
around
arrange
arrest
arrive
arrow
art
artefact
artist
artwork
ask
aspect
assault
asset
assist
assume
asthma
athlete
atom
attack
attend
attitude
attract
auction
audit
august
aunt
author
auto
autumn
average
avocado
avoid
awake
aware
away
awesome
awful
awkward
axis
baby
bachelor
bacon
badge
bag
balance
balcony
ball
bamboo
banana
banner
bar
barely
bargain
barrel
base
basic
basket
battle
beach
bean
beauty
because
become
beef
before
begin
behave
behind
believe
below
belt
bench
benefit
best
betray
better
between
beyond
bicycle
bid
bike
bind
biology
bird
birth
bitter
black
blade
blame
blanket
blast
bleak
bless
blind
blood
blossom
blouse
blue
blur
blush
board
boat
body
boil
bomb
bone
bonus
book
boost
border
boring
borrow
boss
bottom
bounce
box
boy
bracket
brain
brand
brass
brave
bread
breeze
brick
bridge
brief
bright
bring
brisk
broccoli
broken
bronze
broom
brother
brown
brush
bubble
buddy
budget
buffalo
build
bulb
bulk
bullet
bundle
bunker
burden
burger
burst
bus
business
busy
butter
buyer
buzz
cabbage
cabin
cable
cactus
cage
cake
call
calm
camera
camp
can
canal
cancel
candy
cannon
canoe
canvas
canyon
capable
capital
captain
car
carbon
card
cargo
carpet
carry
cart
case
cash
casino
castle
casual
cat
catalog
catch
category
cattle
caught
cause
caution
cave
ceiling
celery
cement
census
century
cereal
certain
chair
chalk
champion
change
chaos
chapter
charge
chase
chat
cheap
check
cheese
chef
cherry
chest
chicken
chief
child
chimney
choice
choose
chronic
chuckle
chunk
churn
cigar
cinnamon
circle
citizen
city
civil
claim
clap
clarify
claw
clay
clean
clerk
clever
click
client
cliff
climb
clinic
clip
clock
clog
close
cloth
cloud
clown
club
clump
cluster
clutch
coach
coast
coconut
code
coffee
coil
coin
collect
color
column
combine
come
comfort
comic
common
company
concert
conduct
confirm
congress
connect
consider
control
convince
cook
cool
copper
copy
coral
core
corn
correct
cost
cotton
couch
country
couple
course
cousin
cover
coyote
crack
cradle
craft
cram
crane
crash
crater
crawl
crazy
cream
credit
creek
crew
cricket
crime
crisp
critic
crop
cross
crouch
crowd
crucial
cruel
cruise
crumble
crunch
crush
cry
crystal
cube
culture
cup
cupboard
curious
current
curtain
curve
cushion
custom
cute
cycle
dad
damage
damp
dance
danger
daring
dash
daughter
dawn
day
deal
debate
debris
decade
december
decide
decline
decorate
decrease
deer
defense
define
defy
degree
delay
deliver
demand
demise
denial
dentist
deny
depart
depend
deposit
depth
deputy
derive
describe
desert
design
desk
despair
destroy
detail
detect
develop
device
devote
diagram
dial
diamond
diary
dice
diesel
diet
differ
digital
dignity
dilemma
dinner
dinosaur
direct
dirt
disagree
discover
disease
dish
dismiss
disorder
display
distance
divert
divide
divorce
dizzy
doctor
document
dog
doll
dolphin
domain
donate
donkey
donor
door
dose
double
dove
draft
dragon
drama
drastic
draw
dream
dress
drift
drill
drink
drip
drive
drop
drum
dry
duck
dumb
dune
during
dust
dutch
duty
dwarf
dynamic
eager
eagle
early
earn
earth
easily
east
easy
echo
ecology
economy
edge
edit
educate
effort
egg
eight
either
elbow
elder
electric
elegant
element
elephant
elevator
elite
else
embark
embody
embrace
emerge
emotion
employ
empower
empty
enable
enact
end
endless
endorse
enemy
energy
enforce
engage
engine
enhance
enjoy
enlist
enough
enrich
enroll
ensure
enter
entire
entry
envelope
episode
equal
equip
era
erase
erode
erosion
error
erupt
escape
essay
essence
estate
eternal
ethics
evidence
evil
evoke
evolve
exact
example
excess
exchange
excite
exclude
excuse
execute
exercise
exhaust
exhibit
exile
exist
exit
exotic
expand
expect
expire
explain
expose
express
extend
extra
eye
eyebrow
fabric
face
faculty
fade
faint
faith
fall
false
fame
family
famous
fan
fancy
fantasy
farm
fashion
fat
fatal
father
fatigue
fault
favorite
feature
february
federal
fee
feed
feel
female
fence
festival
fetch
fever
few
fiber
fiction
field
figure
file
film
filter
final
find
fine
finger
finish
fire
firm
first
fiscal
fish
fit
fitness
fix
flag
flame
flash
flat
flavor
flee
flight
flip
float
flock
floor
flower
fluid
flush
fly
foam
focus
fog
foil
fold
follow
food
foot
force
forest
forget
fork
fortune
forum
forward
fossil
foster
found
fox
fragile
frame
frequent
fresh
friend
fringe
frog
front
frost
frown
frozen
fruit
fuel
fun
funny
furnace
fury
future
gadget
gain
galaxy
gallery
game
gap
garage
garbage
garden
garlic
garment
gas
gasp
gate
gather
gauge
gaze
general
genius
genre
gentle
genuine
gesture
ghost
giant
gift
giggle
ginger
giraffe
girl
give
glad
glance
glare
glass
glide
glimpse
globe
gloom
glory
glove
glow
glue
goat
goddess
gold
good
goose
gorilla
gospel
gossip
govern
gown
grab
grace
grain
grant
grape
grass
gravity
great
green
grid
grief
grit
grocery
group
grow
grunt
guard
guess
guide
guilt
guitar
gun
gym
habit
hair
half
hammer
hamster
hand
happy
harbor
hard
harsh
harvest
hat
have
hawk
hazard
head
health
heart
heavy
hedgehog
height
hello
helmet
help
hen
hero
hidden
high
hill
hint
hip
hire
history
hobby
hockey
hold
hole
holiday
hollow
home
honey
hood
hope
horn
horror
horse
hospital
host
hotel
hour
hover
hub
huge
human
humble
humor
hundred
hungry
hunt
hurdle
hurry
hurt
husband
hybrid
ice
icon
idea
identify
idle
ignore
ill
illegal
illness
image
imitate
immense
immune
impact
impose
improve
impulse
inch
include
income
increase
index
indicate
indoor
industry
infant
inflict
inform
inhale
inherit
initial
inject
injury
inmate
inner
innocent
input
inquiry
insane
insect
inside
inspire
install
intact
interest
into
invest
invite
involve
iron
island
isolate
issue
item
ivory
jacket
jaguar
jar
jazz
jealous
jeans
jelly
jewel
job
join
joke
journey
joy
judge
juice
jump
jungle
junior
junk
just
kangaroo
keen
keep
ketchup
key
kick
kid
kidney
kind
kingdom
kiss
kit
kitchen
kite
kitten
kiwi
knee
knife
knock
know
lab
label
labor
ladder
lady
lake
lamp
language
laptop
large
later
latin
laugh
laundry
lava
law
lawn
lawsuit
layer
lazy
leader
leaf
learn
leave
lecture
left
leg
legal
legend
leisure
lemon
lend
length
lens
leopard
lesson
letter
level
liar
liberty
library
license
life
lift
light
like
limb
limit
link
lion
liquid
list
little
live
lizard
load
loan
lobster
local
lock
logic
lonely
long
loop
lottery
loud
lounge
love
loyal
lucky
luggage
lumber
lunar
lunch
luxury
lyrics
machine
mad
magic
magnet
maid
mail
main
major
make
mammal
man
manage
mandate
mango
mansion
manual
maple
marble
march
margin
marine
market
marriage
mask
mass
master
match
material
math
matrix
matter
maximum
maze
meadow
mean
measure
meat
mechanic
medal
media
melody
melt
member
memory
mention
menu
mercy
merge
merit
merry
mesh
message
metal
method
middle
midnight
milk
million
mimic
mind
minimum
minor
minute
miracle
mirror
misery
miss
mistake
mix
mixed
mixture
mobile
model
modify
mom
moment
monitor
monkey
monster
month
moon
moral
more
morning
mosquito
mother
motion
motor
mountain
mouse
move
movie
much
muffin
mule
multiply
muscle
museum
mushroom
music
must
mutual
myself
mystery
myth
naive
name
napkin
narrow
nasty
nation
nature
near
neck
need
negative
neglect
neither
nephew
nerve
nest
net
network
neutral
never
news
next
nice
night
noble
noise
nominee
noodle
normal
north
nose
notable
note
nothing
notice
novel
now
nuclear
number
nurse
nut
oak
obey
object
oblige
obscure
observe
obtain
obvious
occur
ocean
october
odor
off
offer
office
often
oil
okay
old
olive
olympic
omit
once
one
onion
online
only
open
opera
opinion
oppose
option
orange
orbit
orchard
order
ordinary
organ
orient
original
orphan
ostrich
other
outdoor
outer
output
outside
oval
oven
over
own
owner
oxygen
oyster
ozone
pact
paddle
page
pair
palace
palm
panda
panel
panic
panther
paper
parade
parent
park
parrot
party
pass
patch
path
patient
patrol
pattern
pause
pave
payment
peace
peanut
pear
peasant
pelican
pen
penalty
pencil
people
pepper
perfect
permit
person
pet
phone
photo
phrase
physical
piano
picnic
picture
piece
pig
pigeon
pill
pilot
pink
pioneer
pipe
pistol
pitch
pizza
place
planet
plastic
plate
play
please
pledge
pluck
plug
plunge
poem
poet
point
polar
pole
police
pond
pony
pool
popular
portion
position
possible
post
potato
pottery
poverty
powder
power
practice
praise
predict
prefer
prepare
present
pretty
prevent
price
pride
primary
print
priority
prison
private
prize
problem
process
produce
profit
program
project
promote
proof
property
prosper
protect
proud
provide
public
pudding
pull
pulp
pulse
pumpkin
punch
pupil
puppy
purchase
purity
purpose
purse
push
put
puzzle
pyramid
quality
quantum
quarter
question
quick
quit
quiz
quote
rabbit
raccoon
race
rack
radar
radio
rail
rain
raise
rally
ramp
ranch
random
range
rapid
rare
rate
rather
raven
raw
razor
ready
real
reason
rebel
rebuild
recall
receive
recipe
record
recycle
reduce
reflect
reform
refuse
region
regret
regular
reject
relax
release
relief
rely
remain
remember
remind
remove
render
renew
rent
reopen
repair
repeat
replace
report
require
rescue
resemble
resist
resource
response
result
retire
retreat
return
reunion
reveal
review
reward
rhythm
rib
ribbon
rice
rich
ride
ridge
rifle
right
rigid
ring
riot
ripple
risk
ritual
rival
river
road
roast
robot
robust
rocket
romance
roof
rookie
room
rose
rotate
rough
round
route
royal
rubber
rude
rug
rule
run
runway
rural
sad
saddle
sadness
safe
sail
salad
salmon
salon
salt
salute
same
sample
sand
satisfy
satoshi
sauce
sausage
save
say
scale
scan
scare
scatter
scene
scheme
school
science
scissors
scorpion
scout
scrap
screen
script
scrub
sea
search
season
seat
second
secret
section
security
seed
seek
segment
select
sell
seminar
senior
sense
sentence
series
service
session
settle
setup
seven
shadow
shaft
shallow
share
shed
shell
sheriff
shield
shift
shine
ship
shiver
shock
shoe
shoot
shop
short
shoulder
shove
shrimp
shrug
shuffle
shy
sibling
sick
side
siege
sight
sign
silent
silk
silly
silver
similar
simple
since
sing
siren
sister
situate
six
size
skate
sketch
ski
skill
skin
skirt
skull
slab
slam
sleep
slender
slice
slide
slight
slim
slogan
slot
slow
slush
small
smart
smile
smoke
smooth
snack
snake
snap
sniff
snow
soap
soccer
social
sock
soda
soft
solar
soldier
solid
solution
solve
someone
song
soon
sorry
sort
soul
sound
soup
source
south
space
spare
spatial
spawn
speak
special
speed
spell
spend
sphere
spice
spider
spike
spin
spirit
split
spoil
sponsor
spoon
sport
spot
spray
spread
spring
spy
square
squeeze
squirrel
stable
stadium
staff
stage
stairs
stamp
stand
start
state
stay
steak
steel
stem
step
stereo
stick
still
sting
stock
stomach
stone
stool
story
stove
strategy
street
strike
strong
struggle
student
stuff
stumble
style
subject
submit
subway
success
such
sudden
suffer
sugar
suggest
suit
summer
sun
sunny
sunset
super
supply
supreme
sure
surface
surge
surprise
surround
survey
suspect
sustain
swallow
swamp
swap
swarm
swear
sweet
swift
swim
swing
switch
sword
symbol
symptom
syrup
system
table
tackle
tag
tail
talent
talk
tank
tape
target
task
taste
tattoo
taxi
teach
team
tell
ten
tenant
tennis
tent
term
test
text
thank
that
theme
then
theory
there
they
thing
this
thought
three
thrive
throw
thumb
thunder
ticket
tide
tiger
tilt
timber
time
tiny
tip
tired
tissue
title
toast
tobacco
today
toddler
toe
together
toilet
token
tomato
tomorrow
tone
tongue
tonight
tool
tooth
top
topic
topple
torch
tornado
tortoise
toss
total
tourist
toward
tower
town
toy
track
trade
traffic
tragic
train
transfer
trap
trash
travel
tray
treat
tree
trend
trial
tribe
trick
trigger
trim
trip
trophy
trouble
truck
true
truly
trumpet
trust
truth
try
tube
tuition
tumble
tuna
tunnel
turkey
turn
turtle
twelve
twenty
twice
twin
twist
two
type
typical
ugly
umbrella
unable
unaware
uncle
uncover
under
undo
unfair
unfold
unhappy
uniform
unique
unit
universe
unknown
unlock
until
unusual
unveil
update
upgrade
uphold
upon
upper
upset
urban
urge
usage
use
used
useful
useless
usual
utility
vacant
vacuum
vague
valid
valley
valve
van
vanish
vapor
various
vast
vault
vehicle
velvet
vendor
venture
venue
verb
verify
version
very
vessel
veteran
viable
vibrant
vicious
victory
video
view
village
vintage
violin
virtual
virus
visa
visit
visual
vital
vivid
vocal
voice
void
volcano
volume
vote
voyage
wage
wagon
wait
walk
wall
walnut
want
warfare
warm
warrior
wash
wasp
waste
water
wave
way
wealth
weapon
wear
weasel
weather
web
wedding
weekend
weird
welcome
west
wet
whale
what
wheat
wheel
when
where
whip
whisper
wide
width
wife
wild
will
win
window
wine
wing
wink
winner
winter
wire
wisdom
wise
wish
witness
wolf
woman
wonder
wood
wool
word
work
world
worry
worth
wrap
wreck
wrestle
wrist
write
wrong
yard
year
yellow
you
young
youth
zebra
zero
zone
zoo`.split("\n"));

// vault-crypto.mjs
var encoder = new TextEncoder();
var decoder = new TextDecoder("utf-8", { fatal: true });
var iterations = 6e5;
var dataContext = encoder.encode("my-financial-diary:v1:data");
var recoveryContext = encoder.encode("my-financial-diary:v1:recovery");
var passkeyContext = encoder.encode("my-financial-diary:v1:passkey");
function randomBytes2(length) {
  return crypto.getRandomValues(new Uint8Array(length));
}
function encode(bytes) {
  let value = "";
  for (const byte of bytes) value += String.fromCharCode(byte);
  return btoa(value);
}
function decode(value, length) {
  if (typeof value !== "string" || !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(value)) {
    throw new Error("Invalid vault encoding.");
  }
  const bytes = Uint8Array.from(atob(value), (character) => character.charCodeAt(0));
  if (length !== void 0 && bytes.length !== length) throw new Error("Invalid vault field length.");
  return bytes;
}
function normalizePhrase(phrase) {
  return typeof phrase === "string" ? phrase.trim().toLowerCase().replace(/\s+/g, " ") : "";
}
async function recoveryKey(phrase, salt) {
  const normalized = normalizePhrase(phrase);
  if (!validateMnemonic(normalized, wordlist) || normalized.split(" ").length !== 24) {
    throw new Error("Enter a valid 24-word recovery phrase.");
  }
  const material = await crypto.subtle.importKey("raw", encoder.encode(normalized), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations },
    material,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  );
}
async function passkeyKey(prfOutput, salt) {
  if (!(prfOutput instanceof Uint8Array) || prfOutput.length !== 32) throw new Error("Passkey PRF output is unavailable.");
  const material = await crypto.subtle.importKey("raw", prfOutput, "HKDF", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "HKDF", hash: "SHA-256", salt, info: passkeyContext },
    material,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  );
}
async function encrypt(key, bytes, context2) {
  const iv = randomBytes2(12);
  const ciphertext = await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: context2 }, key, bytes);
  return { iv: encode(iv), ciphertext: encode(new Uint8Array(ciphertext)) };
}
async function decrypt(key, value, context2) {
  if (!value || typeof value !== "object") throw new Error("Invalid encrypted vault field.");
  return new Uint8Array(await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: decode(value.iv, 12), additionalData: context2 },
    key,
    decode(value.ciphertext)
  ));
}
function validateEnvelope(envelope) {
  if (!envelope || envelope.version !== 1 || !envelope.data || !envelope.recovery || !Array.isArray(envelope.passkeys)) {
    throw new Error("Unsupported or invalid vault format.");
  }
}
async function wrapKey(vaultKey, wrappingKey, context2) {
  const raw = new Uint8Array(await crypto.subtle.exportKey("raw", vaultKey));
  try {
    return await encrypt(wrappingKey, raw, context2);
  } finally {
    raw.fill(0);
  }
}
async function unwrapKey(wrapped, wrappingKey, context2) {
  const raw = await decrypt(wrappingKey, wrapped, context2);
  try {
    if (raw.length !== 32) throw new Error("Invalid vault key.");
    return await crypto.subtle.importKey("raw", raw, "AES-GCM", true, ["encrypt", "decrypt"]);
  } finally {
    raw.fill(0);
  }
}
function generateRecoveryPhrase() {
  return generateMnemonic(wordlist, 256);
}
async function createVault(data, phrase) {
  const vaultKey = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, true, ["encrypt", "decrypt"]);
  const salt = randomBytes2(32);
  const wrappingKey = await recoveryKey(phrase, salt);
  const recovery = { salt: encode(salt), ...await wrapKey(vaultKey, wrappingKey, recoveryContext) };
  const encrypted = await encrypt(vaultKey, encoder.encode(JSON.stringify(data)), dataContext);
  return { envelope: { version: 1, recovery, passkeys: [], data: encrypted }, vaultKey };
}
async function unlockWithRecovery(envelope, phrase) {
  validateEnvelope(envelope);
  const wrappingKey = await recoveryKey(phrase, decode(envelope.recovery.salt, 32));
  return unwrapKey(envelope.recovery, wrappingKey, recoveryContext);
}
async function addPasskey(envelope, vaultKey, credentialId, prfSalt, prfOutput) {
  validateEnvelope(envelope);
  if (!(credentialId instanceof Uint8Array) || credentialId.length === 0 || credentialId.length > 1024) throw new Error("Invalid passkey credential.");
  if (!(prfSalt instanceof Uint8Array) || prfSalt.length !== 32) throw new Error("Invalid passkey PRF input.");
  const id = encode(credentialId);
  if (envelope.passkeys.some((slot2) => slot2.credentialId === id)) throw new Error("This passkey is already registered.");
  await readVault(envelope, vaultKey);
  const salt = randomBytes2(32);
  const wrappingKey = await passkeyKey(prfOutput, salt);
  const slot = { credentialId: id, prfSalt: encode(prfSalt), salt: encode(salt), ...await wrapKey(vaultKey, wrappingKey, passkeyContext) };
  return { ...envelope, passkeys: [...envelope.passkeys, slot] };
}
async function unlockWithPasskey(envelope, credentialId, prfOutput) {
  validateEnvelope(envelope);
  if (!(credentialId instanceof Uint8Array)) throw new Error("Invalid passkey credential.");
  const slot = envelope.passkeys.find((entry) => entry.credentialId === encode(credentialId));
  if (!slot) throw new Error("Passkey is not registered for this vault.");
  const wrappingKey = await passkeyKey(prfOutput, decode(slot.salt, 32));
  return unwrapKey(slot, wrappingKey, passkeyContext);
}
async function readVault(envelope, vaultKey) {
  validateEnvelope(envelope);
  return JSON.parse(decoder.decode(await decrypt(vaultKey, envelope.data, dataContext)));
}
async function writeVault(envelope, vaultKey, data) {
  validateEnvelope(envelope);
  await readVault(envelope, vaultKey);
  return { ...envelope, data: await encrypt(vaultKey, encoder.encode(JSON.stringify(data)), dataContext) };
}

// drive-snapshots.mjs
function fields(value, names) {
  return value !== null && typeof value === "object" && !Array.isArray(value) && Object.keys(value).length === names.length && names.every((name) => Object.hasOwn(value, name));
}
function encodedBytes(value, minimum, maximum = minimum) {
  if (typeof value !== "string" || !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(value)) return false;
  const length = atob(value).length;
  return length >= minimum && length <= maximum;
}
function validEnvelope(envelope) {
  if (!fields(envelope, ["version", "data", "recovery", "passkeys"]) || envelope.version !== 1 || !fields(envelope.data, ["iv", "ciphertext"]) || !encodedBytes(envelope.data.iv, 12) || !encodedBytes(envelope.data.ciphertext, 16, Number.MAX_SAFE_INTEGER) || !fields(envelope.recovery, ["salt", "iv", "ciphertext"]) || !encodedBytes(envelope.recovery.salt, 32) || !encodedBytes(envelope.recovery.iv, 12) || !encodedBytes(envelope.recovery.ciphertext, 48) || !Array.isArray(envelope.passkeys)) return false;
  return envelope.passkeys.every((slot) => fields(slot, ["credentialId", "prfSalt", "salt", "iv", "ciphertext"]) && encodedBytes(slot.credentialId, 1, 1024) && encodedBytes(slot.prfSalt, 32) && encodedBytes(slot.salt, 32) && encodedBytes(slot.iv, 12) && encodedBytes(slot.ciphertext, 48));
}

// vault-sync.mjs
var uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
var backupFormat = "my-financial-diary-encrypted-backup";
var backupLimit = 5e3;
var readConcurrency = 6;
var identityTicketLifetime = 2 * 60 * 1e3;
var identityTickets = /* @__PURE__ */ new WeakMap();
var VaultSyncError = class extends Error {
  constructor(code, message, options) {
    super(message, options);
    this.name = "VaultSyncError";
    this.code = code;
  }
};
function cloneRecords(value, ancestors = /* @__PURE__ */ new Set()) {
  if (value === null || typeof value === "string" || typeof value === "boolean") return value;
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (!value || typeof value !== "object" || ancestors.has(value)) throw new TypeError("Records must contain only JSON data.");
  const isArray = Array.isArray(value);
  if (!isArray && Object.getPrototypeOf(value) !== Object.prototype && Object.getPrototypeOf(value) !== null) {
    throw new TypeError("Records must contain only JSON data.");
  }
  ancestors.add(value);
  let result;
  if (isArray) {
    result = [];
    for (let i = 0; i < value.length; i++) {
      if (!Object.hasOwn(value, i)) throw new TypeError("Records cannot contain sparse arrays.");
      result.push(cloneRecords(value[i], ancestors));
    }
  } else {
    result = Object.fromEntries(Object.entries(value).map(([key, item]) => [key, cloneRecords(item, ancestors)]));
  }
  ancestors.delete(value);
  return result;
}
function recordsCopy(records) {
  if (!records || typeof records !== "object" || Array.isArray(records)) throw new TypeError("Records must be an object.");
  return cloneRecords(records);
}
function documentGeneration(document) {
  return document.generation === void 0 ? 0 : document.generation;
}
function partition(files) {
  const generation = files.reduce((highest, file) => Math.max(highest, file.generation || 0), 0);
  return {
    generation,
    current: files.filter((file) => (file.generation || 0) === generation),
    stale: files.filter((file) => (file.generation || 0) !== generation)
  };
}
function readDocument(value) {
  if (!value || typeof value !== "object" || value.schema !== 1 || typeof value.id !== "string" || !uuid.test(value.id) || !(value.parentId === null || typeof value.parentId === "string" && uuid.test(value.parentId)) || !(value.generation === void 0 || Number.isSafeInteger(value.generation) && value.generation >= 0) || !(value.rotatedFrom === void 0 || typeof value.rotatedFrom === "string" && uuid.test(value.rotatedFrom))) {
    throw new VaultSyncError("invalid", "A diary snapshot has an invalid format.");
  }
  try {
    return { ...value, records: recordsCopy(value.records) };
  } catch (error) {
    throw new VaultSyncError("invalid", "A diary snapshot has invalid records.", { cause: error });
  }
}
function envelopeFingerprint(envelope) {
  const { recovery, passkeys, data } = envelope;
  return JSON.stringify([
    envelope.version,
    recovery.salt,
    recovery.iv,
    recovery.ciphertext,
    passkeys.map((slot) => [slot.credentialId, slot.prfSalt, slot.salt, slot.iv, slot.ciphertext]),
    data.iv,
    data.ciphertext
  ]);
}
async function verifyRecovery(envelope, phrase) {
  try {
    const key = await unlockWithRecovery(envelope, phrase);
    await readVault(envelope, key);
    return key;
  } catch (error) {
    throw new VaultSyncError("unreadable", "The recovery phrase or diary snapshot could not be verified.", { cause: error });
  }
}
async function readAll(drive, files, known = /* @__PURE__ */ new Map()) {
  const envelopes = new Array(files.length);
  let next = 0;
  const worker = async () => {
    while (next < files.length) {
      const index = next++;
      const { id } = files[index];
      envelopes[index] = known.has(id) ? known.get(id) : await drive.read(id);
    }
  };
  await Promise.all(Array.from({ length: Math.min(readConcurrency, files.length) }, worker));
  return envelopes;
}
async function inspect(drive, key, files, known = /* @__PURE__ */ new Map(), generation) {
  if (!files.length) throw new VaultSyncError("empty", "No diary snapshots were found.");
  const envelopes = await readAll(drive, files, known);
  const nodes = /* @__PURE__ */ new Map();
  const driveIds = /* @__PURE__ */ new Set();
  for (const [index, file] of files.entries()) {
    if (driveIds.has(file.id)) throw new VaultSyncError("invalid", "Drive returned duplicate snapshot files.");
    driveIds.add(file.id);
    const envelope = envelopes[index];
    let data;
    try {
      data = await readVault(envelope, key);
    } catch (error) {
      throw new VaultSyncError("unreadable", "A snapshot could not be unlocked; no changes were saved.", { cause: error });
    }
    const document = readDocument(data);
    if (generation === void 0) generation = documentGeneration(document);
    if (documentGeneration(document) !== generation) {
      throw new VaultSyncError("conflict", "Snapshots from different key generations were mixed; unlock again.");
    }
    if (nodes.has(document.id)) throw new VaultSyncError("conflict", "Duplicate snapshot identities need manual recovery.");
    nodes.set(document.id, { document, envelope, fileId: file.id });
  }
  const children = /* @__PURE__ */ new Map();
  let root = null;
  for (const [id, node] of nodes) {
    const parent = node.document.parentId;
    if (parent === null) {
      if (root !== null) throw new VaultSyncError("conflict", "More than one diary was created; manual recovery is required.");
      root = id;
    } else {
      if (!nodes.has(parent)) throw new VaultSyncError("conflict", "A snapshot is missing its parent; no changes were saved.");
      if (children.has(parent)) throw new VaultSyncError("conflict", "Changes were made on multiple devices; no changes were overwritten.");
      children.set(parent, id);
    }
  }
  if (root === null) throw new VaultSyncError("conflict", "Snapshot history has no root; manual recovery is required.");
  let head = root;
  const visited = /* @__PURE__ */ new Set();
  while (head !== void 0) {
    if (visited.has(head)) throw new VaultSyncError("conflict", "Snapshot history contains a cycle.");
    visited.add(head);
    if (!children.has(head)) break;
    head = children.get(head);
  }
  if (visited.size !== nodes.size) throw new VaultSyncError("conflict", "Snapshot history is disconnected.");
  return nodes.get(head);
}
var VaultSync = class _VaultSync {
  constructor(drive, key, head) {
    this.drive = drive;
    this.key = key;
    this.head = head;
    this.generation = documentGeneration(head.document);
    this.staleSnapshots = 0;
    this.busy = false;
    this.reconcileRequired = false;
  }
  static async create(drive, phrase, records) {
    const copy = recordsCopy(records);
    if ((await drive.list()).length) throw new VaultSyncError("exists", "A diary already exists; unlock it instead.");
    const document = { schema: 1, id: crypto.randomUUID(), parentId: null, generation: 0, records: copy };
    const { envelope, vaultKey } = await createVault(document, phrase);
    try {
      await drive.append(envelope, 0);
      const head = await inspect(drive, vaultKey, await drive.list(), /* @__PURE__ */ new Map(), 0);
      if (head.document.id !== document.id) throw new VaultSyncError("conflict", "The saved diary is not the latest snapshot.");
      return new _VaultSync(drive, vaultKey, head);
    } catch (error) {
      throw new VaultSyncError("uncertain", "Diary creation could not be confirmed. Reconnect and check before trying again.", { cause: error });
    }
  }
  static async unlock(drive, phrase) {
    const listed = await drive.list();
    if (!listed.length) throw new VaultSyncError("empty", "No diary snapshots were found.");
    const { generation, current: files } = partition(listed);
    const envelope = await drive.read(files[0].id);
    const key = await verifyRecovery(envelope, phrase);
    const head = await inspect(drive, key, files, /* @__PURE__ */ new Map([[files[0].id, envelope]]), generation);
    if (head.fileId !== files[0].id) await verifyRecovery(head.envelope, phrase);
    const vault = new _VaultSync(drive, key, head);
    if (listed.length !== files.length) await vault.cleanup();
    return vault;
  }
  static async restore(drive, backup, phrase) {
    if (!backup || backup.format !== backupFormat || backup.version !== 1 || !Array.isArray(backup.snapshots) || backup.snapshots.length === 0 || backup.snapshots.length > backupLimit || !backup.snapshots.every(validEnvelope)) {
      throw new VaultSyncError("invalid", "The encrypted backup has an invalid or unsupported format.");
    }
    if ((await drive.list()).length) throw new VaultSyncError("exists", "Restore is available only when this Drive has no diary snapshots.");
    const key = await verifyRecovery(backup.snapshots[0], phrase);
    const files = backup.snapshots.map((_, index) => ({ id: `backup-${index}` }));
    const known = new Map(files.map((file, index) => [file.id, backup.snapshots[index]]));
    const head = await inspect(drive, key, files, known);
    if (head.fileId !== files[0].id) await verifyRecovery(head.envelope, phrase);
    const document = { schema: 1, id: crypto.randomUUID(), parentId: null, generation: 0, records: recordsCopy(head.document.records) };
    const envelope = await writeVault(head.envelope, key, document);
    if ((await drive.list()).length) throw new VaultSyncError("exists", "Another diary appeared in Drive. Restore was not started.");
    try {
      await drive.append(envelope, 0);
      const restored = await inspect(drive, key, await drive.list(), /* @__PURE__ */ new Map(), 0);
      if (restored.document.id !== document.id) throw new VaultSyncError("conflict", "The restored snapshot is not the latest.");
      return new _VaultSync(drive, key, restored);
    } catch (error) {
      throw new VaultSyncError("uncertain", "Restore could not be confirmed. Reconnect and check before trying again.", { cause: error });
    }
  }
  getRecords() {
    if (!this.key) throw new VaultSyncError("locked", "The diary is locked.");
    return recordsCopy(this.head.document.records);
  }
  async exportBackup(phrase) {
    if (!this.key) throw new VaultSyncError("locked", "The diary is locked.");
    if (this.busy) throw new VaultSyncError("busy", "A diary operation is already in progress.");
    if (this.reconcileRequired) throw new VaultSyncError("uncertain", "Reconnect and check the diary before exporting.");
    this.busy = true;
    try {
      const { generation, current: files } = partition(await this.drive.list());
      if (generation !== this.generation) throw new VaultSyncError("conflict", "The diary keys changed on another device; unlock again before exporting.");
      if (files.length > backupLimit) throw new VaultSyncError("invalid", "The diary has too many snapshots to export.");
      const known = /* @__PURE__ */ new Map();
      for (const file of files) known.set(file.id, await this.drive.read(file.id));
      const head = await inspect(this.drive, this.key, files, known, generation);
      if (!this.key) throw new VaultSyncError("locked", "The diary was locked during export.");
      if (head.document.id !== this.head.document.id) throw new VaultSyncError("conflict", "The diary changed on another device; reload before exporting.");
      if (![...known.values()].every(validEnvelope)) throw new VaultSyncError("invalid", "A snapshot has an invalid format.");
      if (envelopeFingerprint(head.envelope) !== envelopeFingerprint(this.head.envelope)) throw new VaultSyncError("conflict", "The current snapshot changed; unlock again before exporting.");
      await verifyRecovery(head.envelope, phrase);
      if (!this.key) throw new VaultSyncError("locked", "The diary was locked during export.");
      const snapshots = [head.envelope, ...files.filter((file) => file.id !== head.fileId).map((file) => known.get(file.id))];
      return { format: backupFormat, version: 1, snapshots };
    } finally {
      this.busy = false;
    }
  }
  lock() {
    this.key = null;
    this.head = null;
    this.reconcileRequired = true;
  }
  passkeyCount() {
    if (!this.key) throw new VaultSyncError("locked", "The diary is locked.");
    return this.head.envelope.passkeys.length;
  }
  hasPasskey(credentialId) {
    if (!this.key) throw new VaultSyncError("locked", "The diary is locked.");
    return this.head.envelope.passkeys.some((slot) => slot.credentialId === credentialId);
  }
  static async deleteDiary(drive) {
    for (let attempt = 0; attempt < 3; attempt++) {
      const files = await drive.list();
      if (!files.length) return;
      for (const file of files) {
        try {
          await drive.delete(file.id);
        } catch {
        }
      }
    }
    const remaining = (await drive.list()).length;
    if (remaining) throw new VaultSyncError("uncertain", `${remaining} snapshot${remaining === 1 ? "" : "s"} could not be deleted. Try again.`);
  }
  static async unlockWithPasskey(drive, authenticate) {
    const listed = await drive.list();
    if (!listed.length) throw new VaultSyncError("empty", "No diary snapshots were found.");
    const { generation, current: files } = partition(listed);
    if (files.length > backupLimit) throw new VaultSyncError("invalid", "The diary has too many snapshots.");
    const ordered = [...files].sort((a, b) => String(b.modifiedTime || "").localeCompare(String(a.modifiedTime || "")));
    const newest = await drive.read(ordered[0].id);
    const downloading = readAll(drive, ordered, /* @__PURE__ */ new Map([[ordered[0].id, newest]]));
    downloading.catch(() => {
    });
    const collectSlots = (envelopes2) => {
      const slots2 = /* @__PURE__ */ new Map();
      for (const envelope of envelopes2) {
        if (!validEnvelope(envelope)) throw new VaultSyncError("invalid", "A diary snapshot has an invalid format.");
        for (const slot of envelope.passkeys) if (!slots2.has(slot.credentialId)) slots2.set(slot.credentialId, slot.prfSalt);
      }
      return slots2;
    };
    let slots = collectSlots([newest]);
    let envelopes = null;
    if (!slots.size) {
      envelopes = await downloading;
      slots = collectSlots(envelopes);
    }
    if (!slots.size) throw new VaultSyncError("no-passkey", "No passkey is registered for this diary. Unlock with your recovery phrase.");
    const result = await authenticate([...slots].map(([credentialId, prfSalt]) => ({ credentialId, prfSalt })));
    envelopes ??= await downloading;
    collectSlots(envelopes);
    const known = new Map(ordered.map((file, index) => [file.id, envelopes[index]]));
    const tryUnlock = async (envelope) => {
      try {
        const key2 = await unlockWithPasskey(envelope, result.credentialId, result.output);
        await readVault(envelope, key2);
        return key2;
      } catch {
        return null;
      }
    };
    let key = null;
    for (const envelope of known.values()) if (key = await tryUnlock(envelope)) break;
    if (!key) throw new VaultSyncError("unreadable", "This passkey could not unlock the diary. Use your recovery phrase.");
    const head = await inspect(drive, key, files, known, generation);
    if (!await tryUnlock(head.envelope)) {
      throw new VaultSyncError("unreadable", "This passkey is not registered on the latest snapshot. Use your recovery phrase.");
    }
    const vault = new _VaultSync(drive, key, head);
    if (listed.length !== files.length) await vault.cleanup();
    return vault;
  }
  // Needs the current recovery phrase ({ phrase }) or an already registered passkey
  // ({ authenticate }); being unlocked is not enough to add or replace a way in.
  async confirmIdentity({ phrase, authenticate } = {}) {
    if (!this.key) throw new VaultSyncError("locked", "The diary is locked.");
    const envelope = this.head.envelope;
    if (typeof phrase === "string" && phrase.trim()) {
      await verifyRecovery(envelope, phrase);
    } else if (typeof authenticate === "function") {
      const slots = envelope.passkeys.map((slot) => ({ credentialId: slot.credentialId, prfSalt: slot.prfSalt }));
      if (!slots.length) throw new VaultSyncError("no-passkey", "No passkey is registered yet. Enter your current recovery phrase.");
      const result = await authenticate(slots);
      try {
        const key = await unlockWithPasskey(envelope, result.credentialId, result.output);
        await readVault(envelope, key);
      } catch (error) {
        throw new VaultSyncError("unreadable", "This passkey could not confirm it is you.", { cause: error });
      } finally {
        result?.output?.fill?.(0);
      }
    } else {
      throw new VaultSyncError("reauth", "Confirm it is you with your current recovery phrase or a passkey.");
    }
    const ticket = Object.freeze({});
    identityTickets.set(ticket, { vault: this, generation: this.generation, expires: Date.now() + identityTicketLifetime });
    return ticket;
  }
  consumeIdentity(ticket) {
    const entry = ticket && typeof ticket === "object" ? identityTickets.get(ticket) : null;
    if (entry) identityTickets.delete(ticket);
    if (!entry || entry.vault !== this || entry.generation !== this.generation || Date.now() > entry.expires) {
      throw new VaultSyncError("reauth", "Confirm it is you with your current recovery phrase or a passkey.");
    }
  }
  async addPasskey(credentialId, prfSalt, prfOutput, identity) {
    if (!this.key) throw new VaultSyncError("locked", "The diary is locked.");
    this.consumeIdentity(identity);
    const key = this.key;
    return this.commit(this.head.document.records, (envelope) => addPasskey(envelope, key, credentialId, prfSalt, prfOutput));
  }
  async removePasskeys(phrase, transform) {
    if (!this.key) throw new VaultSyncError("locked", "The diary is locked.");
    await verifyRecovery(this.head.envelope, phrase);
    return this.rotate(phrase, transform);
  }
  async changeRecoveryPhrase(newPhrase, transform, identity) {
    if (!this.key) throw new VaultSyncError("locked", "The diary is locked.");
    this.consumeIdentity(identity);
    return this.rotate(newPhrase, transform);
  }
  async verifyPhrase(phrase) {
    if (!this.key) throw new VaultSyncError("locked", "The diary is locked.");
    await verifyRecovery(this.head.envelope, phrase);
    return true;
  }
  passkeyCredentials() {
    if (!this.key) throw new VaultSyncError("locked", "The diary is locked.");
    return this.head.envelope.passkeys.map((slot) => slot.credentialId);
  }
  // Re-encrypts the latest records under a new vault key as a new root snapshot,
  // then deletes every older-generation snapshot. Unlocking only reads the newest
  // generation, so earlier phrases and passkeys stop working even before cleanup ends.
  // `transform` may rewrite the records (for example the financial vault's key slots)
  // in the same atomic snapshot.
  async rotate(phrase, transform = (records) => records) {
    if (!this.key) throw new VaultSyncError("locked", "The diary is locked.");
    if (this.busy) throw new VaultSyncError("busy", "A diary operation is already in progress.");
    if (this.reconcileRequired) throw new VaultSyncError("uncertain", "Reconnect and check the diary before changing keys.");
    this.busy = true;
    const key = this.key;
    try {
      const listed = partition(await this.drive.list());
      if (listed.generation !== this.generation) throw new VaultSyncError("conflict", "The diary keys changed on another device; unlock again.");
      const previous = await inspect(this.drive, key, listed.current, /* @__PURE__ */ new Map(), this.generation);
      if (previous.document.id !== this.head.document.id || envelopeFingerprint(previous.envelope) !== envelopeFingerprint(this.head.envelope)) {
        throw new VaultSyncError("conflict", "The diary changed on another device; unlock again before changing keys.");
      }
      const next = this.generation + 1;
      const document = { schema: 1, id: crypto.randomUUID(), parentId: null, generation: next, rotatedFrom: previous.document.id, records: recordsCopy(await transform(recordsCopy(previous.document.records))) };
      const { envelope, vaultKey } = await createVault(document, phrase);
      if (!this.key) throw new VaultSyncError("locked", "The diary was locked before changing keys.");
      this.reconcileRequired = true;
      try {
        await this.drive.append(envelope, next);
        const after = partition(await this.drive.list());
        if (after.generation !== next) throw new VaultSyncError("conflict", "The new key generation is not the latest.");
        const head = await inspect(this.drive, vaultKey, after.current, /* @__PURE__ */ new Map(), next);
        if (head.document.id !== document.id || envelopeFingerprint(head.envelope) !== envelopeFingerprint(envelope)) {
          throw new VaultSyncError("conflict", "The re-encrypted snapshot differs from the one written.");
        }
        if (!this.key) throw new VaultSyncError("locked", "The diary was locked while changing keys.");
        this.key = vaultKey;
        this.head = head;
        this.generation = next;
        this.reconcileRequired = false;
      } catch (error) {
        throw new VaultSyncError("uncertain", "The key change could not be confirmed. Keep both your old and new recovery phrases, reconnect and check.", { cause: error });
      }
    } finally {
      this.busy = false;
    }
    await this.cleanup();
    return this.getRecords();
  }
  async cleanup() {
    if (!this.key) return this.staleSnapshots;
    try {
      const { generation, stale } = partition(await this.drive.list());
      if (generation !== this.generation) return this.staleSnapshots;
      let remaining = stale.length;
      for (const file of stale) {
        try {
          await this.drive.delete(file.id);
          remaining--;
        } catch {
        }
      }
      this.staleSnapshots = remaining;
    } catch {
    }
    return this.staleSnapshots;
  }
  async save(records) {
    return this.commit(records, (envelope) => envelope);
  }
  async commit(records, transform) {
    const copy = recordsCopy(records);
    if (!this.key) throw new VaultSyncError("locked", "The diary is locked.");
    if (this.busy) throw new VaultSyncError("busy", "A save is already in progress.");
    if (this.reconcileRequired) throw new VaultSyncError("uncertain", "Reconnect and check the diary before saving again.");
    this.busy = true;
    const key = this.key;
    try {
      const listed = partition(await this.drive.list());
      if (listed.generation !== this.generation) throw new VaultSyncError("conflict", "The diary keys changed on another device; unlock again before saving.");
      const previous = await inspect(this.drive, key, listed.current, /* @__PURE__ */ new Map(), this.generation);
      if (!this.key) throw new VaultSyncError("locked", "The diary was locked before saving.");
      if (previous.document.id !== this.head.document.id) {
        throw new VaultSyncError("conflict", "The diary changed on another device; reload before saving.");
      }
      if (envelopeFingerprint(previous.envelope) !== envelopeFingerprint(this.head.envelope)) {
        throw new VaultSyncError("conflict", "The current snapshot changed; unlock again before saving.");
      }
      const document = { schema: 1, id: crypto.randomUUID(), parentId: previous.document.id, generation: this.generation, records: copy };
      const envelope = await writeVault(await transform(previous.envelope), key, document);
      if (!this.key) throw new VaultSyncError("locked", "The diary was locked before saving.");
      this.reconcileRequired = true;
      try {
        await this.drive.append(envelope, this.generation);
        const after = partition(await this.drive.list());
        if (after.generation !== this.generation) throw new VaultSyncError("conflict", "The diary keys changed while saving.");
        const head = await inspect(this.drive, key, after.current, /* @__PURE__ */ new Map(), this.generation);
        if (head.document.id !== document.id) throw new VaultSyncError("conflict", "The new snapshot is not the latest.");
        if (envelopeFingerprint(head.envelope) !== envelopeFingerprint(envelope)) throw new VaultSyncError("conflict", "The saved snapshot differs from the one written.");
        if (!this.key) throw new VaultSyncError("locked", "The diary was locked while saving.");
        this.head = head;
        this.reconcileRequired = false;
      } catch (error) {
        throw new VaultSyncError("uncertain", "The save could not be confirmed. Reconnect and check before saving again.", { cause: error });
      }
      return this.getRecords();
    } finally {
      this.busy = false;
    }
  }
};

// dashboard-summary.mjs
function validAmount(value) {
  return Number.isSafeInteger(value) && value >= 0;
}
function sumAmounts(values) {
  if (values.some((value) => value !== null && !validAmount(value))) throw new TypeError("Expected non-negative whole paise or an unknown value.");
  if (values.some((value) => value === null)) return null;
  const total = values.reduce((sum, value) => sum + value, 0);
  if (!Number.isSafeInteger(total)) throw new RangeError("Total exceeds the supported amount.");
  return total;
}
function validDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = /* @__PURE__ */ new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}
function previousMonth(date = /* @__PURE__ */ new Date()) {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) throw new TypeError("A valid date is required.");
  const result = new Date(date.getFullYear(), date.getMonth() - 1, 1);
  return `${result.getFullYear()}-${String(result.getMonth() + 1).padStart(2, "0")}`;
}
function summarizeDashboard({ investments, loans, expenses }, month) {
  if (!Array.isArray(investments) || !Array.isArray(loans) || !Array.isArray(expenses)) {
    throw new TypeError("Investment, loan and expense results are required.");
  }
  if (typeof month !== "string" || !/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) throw new TypeError("A valid month is required.");
  const investmentValue = sumAmounts(investments.map((item) => item.currentPaise));
  const loanValue = sumAmounts(loans.map((item) => item.outstandingPaise));
  const monthlyEmi = sumAmounts(loans.map((item) => {
    if (item.outstandingPaise !== null && !validAmount(item.outstandingPaise)) throw new TypeError("Invalid loan result.");
    if (item.monthlyEmiPaise !== null && !validAmount(item.monthlyEmiPaise)) throw new TypeError("Invalid loan result.");
    if (item.outstandingPaise === null) return null;
    return item.outstandingPaise === 0 ? 0 : item.monthlyEmiPaise;
  }));
  const monthlyExpenses = sumAmounts(expenses.map((item) => {
    if (!validDate(item.date) || !validAmount(item.paise)) throw new TypeError("Invalid expense entry.");
    return item.date.startsWith(`${month}-`) ? item.paise : 0;
  }));
  const netWorth = investmentValue === null || loanValue === null ? null : investmentValue - loanValue;
  if (netWorth !== null && !Number.isSafeInteger(netWorth)) throw new RangeError("Net worth exceeds the supported amount.");
  return { investmentValue, loanValue, monthlyEmi, monthlyExpenses, partialNetWorth: netWorth };
}

// node_modules/@noble/hashes/_blake.js
var BSIGMA = /* @__PURE__ */ (() => {
  const hex = "0123456789abcdefea489fd61c02b753b8c052fdae3671947931dcbe265a40f8905724afe1bc683d2c6a0b834d75fe19c51fed4a0763928bdb7ec13950f4862a6fe9b308c2d714a5a2847615fb9e3cd0";
  const t = new Uint8Array(256);
  for (let i = 0; i < 256; i++)
    t[i] = parseInt(hex[i % 160], 16);
  return t;
})();

// node_modules/@noble/hashes/blake2.js
var B2_KEYS = ["dkLen", "key", "salt", "personalization"];
var B2B_IV = /* @__PURE__ */ Int32Array.from([
  4089235720,
  1779033703,
  2227873595,
  3144134277,
  4271175723,
  1013904242,
  1595750129,
  2773480762,
  2917565137,
  1359893119,
  725511199,
  2600822924,
  4215389547,
  528734635,
  327033209,
  1541459225
]);
var BSIGMA2 = /* @__PURE__ */ (() => {
  const t = new Uint8Array(192);
  for (let i = 0; i < 192; i++)
    t[i] = BSIGMA[i] << 1;
  return t;
})();
var swapWordsIfBE = swap32IfBE;
function checkBlake2Opts(outputLen, opts = {}, keyLen, saltLen, persLen) {
  anumber(keyLen);
  if (outputLen <= 0 || outputLen > keyLen)
    throw new Error('"dkLen" must be 1..' + keyLen + ", got " + outputLen);
  const { key, salt, personalization } = opts;
  if (key !== void 0 && (key.length < 1 || key.length > keyLen))
    throw new Error('"key" expected to be undefined or of length=1..' + keyLen);
  if (salt !== void 0)
    abytes(salt, saltLen, "salt");
  if (personalization !== void 0)
    abytes(personalization, persLen, "personalization");
}
var _BLAKE2 = class {
  S;
  buffer;
  buffer32;
  words;
  finished = false;
  destroyed = false;
  length = 0;
  pos = 0;
  blockLen;
  outputLen;
  canXOF = false;
  constructor(blockLen, outputLen, words) {
    anumber(blockLen);
    anumber(outputLen);
    this.blockLen = blockLen;
    this.outputLen = outputLen;
    this.buffer = new Uint8Array(blockLen);
    this.words = words || Uint32Array;
    this.buffer32 = new this.words(this.buffer.buffer, 0, blockLen >>> 2);
  }
  update(data) {
    aexists(this);
    abytes(data);
    const { blockLen, buffer, buffer32 } = this;
    const len = data.length;
    const offset = data.byteOffset;
    const buf = data.buffer;
    for (let pos = 0; pos < len; ) {
      if (this.pos === blockLen) {
        swapWordsIfBE(buffer32);
        this.compress(buffer32, 0, false);
        swapWordsIfBE(buffer32);
        this.pos = 0;
      }
      const take = Math.min(blockLen - this.pos, len - pos);
      const dataOffset = offset + pos;
      if (take === blockLen && !(dataOffset % 4) && pos + take < len) {
        const data32 = new this.words(buf, dataOffset, Math.floor((len - pos) / 4));
        swapWordsIfBE(data32);
        for (let pos32 = 0; pos + blockLen < len; pos32 += buffer32.length, pos += blockLen) {
          this.length += blockLen;
          this.compress(data32, pos32, false);
        }
        swapWordsIfBE(data32);
        continue;
      }
      buffer.set(pos === 0 && take === len ? data : data.subarray(pos, pos + take), this.pos);
      this.pos += take;
      this.length += take;
      pos += take;
    }
    return this;
  }
  digestInto(out) {
    aexists(this);
    aoutput(out, this);
    if (out.byteOffset & 3)
      throw new RangeError('"output" expected 4-byte aligned byteOffset, got ' + out.byteOffset);
    const { pos, buffer32 } = this;
    this.finished = true;
    this.buffer.fill(0, pos);
    swapWordsIfBE(buffer32);
    this.compress(buffer32, 0, true);
    swapWordsIfBE(buffer32);
    const state = this.get();
    const out32 = out === this.buffer ? buffer32 : u32(out);
    const full = Math.floor(this.outputLen / 4);
    for (let i = 0; i < full; i++)
      out32[i] = swap8IfBE(state[i]);
    const tail = this.outputLen % 4;
    if (!tail)
      return;
    const off = full * 4;
    const word = state[full];
    for (let i = 0; i < tail; i++)
      out[off + i] = word >>> 8 * i;
  }
  digest() {
    const { buffer, outputLen } = this;
    this.digestInto(buffer);
    const res = buffer.slice(0, outputLen);
    this.destroy();
    return res;
  }
  _cloneInto(to) {
    const { buffer, length, finished, destroyed, outputLen, pos } = this;
    to ||= new this.constructor({ dkLen: outputLen });
    if (this.S)
      to.S.set(this.S);
    to.buffer.set(buffer);
    to.destroyed = destroyed;
    to.finished = finished;
    to.length = length;
    to.pos = pos;
    to.outputLen = outputLen;
    return to;
  }
  clone() {
    return this._cloneInto();
  }
};
var _BLAKE2b = class extends _BLAKE2 {
  // Same IV words as SHA-512 / BLAKE2b, encoded as LE u32 low/high halves.
  S = B2B_IV.slice();
  constructor(opts = {}) {
    opts = checkOpts({}, opts, "opts", B2_KEYS);
    const olen = opts.dkLen === void 0 ? 64 : opts.dkLen;
    super(128, olen, Int32Array);
    checkBlake2Opts(olen, opts, 64, 16, 16);
    let { key, personalization, salt } = opts;
    let keyLength = 0;
    if (key !== void 0) {
      abytes(key, void 0, "key");
      keyLength = key.length;
    }
    const H = this.S;
    H[0] ^= this.outputLen | keyLength << 8 | 1 << 16 | 1 << 24;
    if (salt !== void 0) {
      const slt = u32(copyBytes(salt));
      for (let i = 0; i < 4; i++)
        H[8 + i] ^= swap8IfBE(slt[i]);
    }
    if (personalization !== void 0) {
      const pers = u32(copyBytes(personalization));
      for (let i = 0; i < 4; i++)
        H[12 + i] ^= swap8IfBE(pers[i]);
    }
    if (key !== void 0) {
      const tmp = new Uint8Array(this.blockLen);
      tmp.set(key);
      this.update(tmp);
      clean(tmp);
    }
  }
  get() {
    return this.S;
  }
  // BEGIN generated BLAKE2b compression
  // Generated by test/misc/unrolled-blake2.js from RFC 7693 SIGMA. Do not edit by hand.
  // Work vector in 32 scalar locals, one round body looped twelve times with pure int32
  // unsigned-compare carries and pre-doubled BSIGMA2 (avoids float64 carries and divisions).
  // prettier-ignore
  compress(msg, offset, isLast) {
    const length = this.length, H = this.S;
    let v0l = H[0], v0h = H[1];
    let v1l = H[2], v1h = H[3];
    let v2l = H[4], v2h = H[5];
    let v3l = H[6], v3h = H[7];
    let v4l = H[8], v4h = H[9];
    let v5l = H[10], v5h = H[11];
    let v6l = H[12], v6h = H[13];
    let v7l = H[14], v7h = H[15];
    let v8l = B2B_IV[0], v8h = B2B_IV[1];
    let v9l = B2B_IV[2], v9h = B2B_IV[3];
    let v10l = B2B_IV[4], v10h = B2B_IV[5];
    let v11l = B2B_IV[6], v11h = B2B_IV[7];
    let v12l = B2B_IV[8] ^ (length | 0), v12h = B2B_IV[9] ^ (length / 4294967296 | 0);
    let v13l = B2B_IV[10], v13h = B2B_IV[11];
    let v14l = isLast ? ~B2B_IV[12] : B2B_IV[12], v14h = isLast ? ~B2B_IV[13] : B2B_IV[13];
    let v15l = B2B_IV[14], v15h = B2B_IV[15];
    let xh = 0, xl = 0, m = 0;
    const S = BSIGMA2;
    for (let j = 0; j < 192; j += 16) {
      m = S[j];
      xl = v0l + v4l | 0;
      xh = +(xl >>> 0 < v0l >>> 0);
      v0l = xl + msg[offset + m] | 0;
      xh = xh + +(v0l >>> 0 < xl >>> 0) | 0;
      v0h = ((v0h + v4h | 0) + msg[offset + m + 1] | 0) + xh | 0;
      xh = v12h ^ v0h;
      xl = v12l ^ v0l;
      v12h = xl;
      v12l = xh;
      xl = v8l + v12l | 0;
      v8h = (v8h + v12h | 0) + +(xl >>> 0 < v8l >>> 0) | 0;
      v8l = xl;
      xh = v4h ^ v8h;
      xl = v4l ^ v8l;
      v4h = xh >>> 24 | xl << 8;
      v4l = xh << 8 | xl >>> 24;
      m = S[j + 1];
      xl = v0l + v4l | 0;
      xh = +(xl >>> 0 < v0l >>> 0);
      v0l = xl + msg[offset + m] | 0;
      xh = xh + +(v0l >>> 0 < xl >>> 0) | 0;
      v0h = ((v0h + v4h | 0) + msg[offset + m + 1] | 0) + xh | 0;
      xh = v12h ^ v0h;
      xl = v12l ^ v0l;
      v12h = xh >>> 16 | xl << 16;
      v12l = xh << 16 | xl >>> 16;
      xl = v8l + v12l | 0;
      v8h = (v8h + v12h | 0) + +(xl >>> 0 < v8l >>> 0) | 0;
      v8l = xl;
      xh = v4h ^ v8h;
      xl = v4l ^ v8l;
      v4h = xh << 1 | xl >>> 31;
      v4l = xh >>> 31 | xl << 1;
      m = S[j + 2];
      xl = v1l + v5l | 0;
      xh = +(xl >>> 0 < v1l >>> 0);
      v1l = xl + msg[offset + m] | 0;
      xh = xh + +(v1l >>> 0 < xl >>> 0) | 0;
      v1h = ((v1h + v5h | 0) + msg[offset + m + 1] | 0) + xh | 0;
      xh = v13h ^ v1h;
      xl = v13l ^ v1l;
      v13h = xl;
      v13l = xh;
      xl = v9l + v13l | 0;
      v9h = (v9h + v13h | 0) + +(xl >>> 0 < v9l >>> 0) | 0;
      v9l = xl;
      xh = v5h ^ v9h;
      xl = v5l ^ v9l;
      v5h = xh >>> 24 | xl << 8;
      v5l = xh << 8 | xl >>> 24;
      m = S[j + 3];
      xl = v1l + v5l | 0;
      xh = +(xl >>> 0 < v1l >>> 0);
      v1l = xl + msg[offset + m] | 0;
      xh = xh + +(v1l >>> 0 < xl >>> 0) | 0;
      v1h = ((v1h + v5h | 0) + msg[offset + m + 1] | 0) + xh | 0;
      xh = v13h ^ v1h;
      xl = v13l ^ v1l;
      v13h = xh >>> 16 | xl << 16;
      v13l = xh << 16 | xl >>> 16;
      xl = v9l + v13l | 0;
      v9h = (v9h + v13h | 0) + +(xl >>> 0 < v9l >>> 0) | 0;
      v9l = xl;
      xh = v5h ^ v9h;
      xl = v5l ^ v9l;
      v5h = xh << 1 | xl >>> 31;
      v5l = xh >>> 31 | xl << 1;
      m = S[j + 4];
      xl = v2l + v6l | 0;
      xh = +(xl >>> 0 < v2l >>> 0);
      v2l = xl + msg[offset + m] | 0;
      xh = xh + +(v2l >>> 0 < xl >>> 0) | 0;
      v2h = ((v2h + v6h | 0) + msg[offset + m + 1] | 0) + xh | 0;
      xh = v14h ^ v2h;
      xl = v14l ^ v2l;
      v14h = xl;
      v14l = xh;
      xl = v10l + v14l | 0;
      v10h = (v10h + v14h | 0) + +(xl >>> 0 < v10l >>> 0) | 0;
      v10l = xl;
      xh = v6h ^ v10h;
      xl = v6l ^ v10l;
      v6h = xh >>> 24 | xl << 8;
      v6l = xh << 8 | xl >>> 24;
      m = S[j + 5];
      xl = v2l + v6l | 0;
      xh = +(xl >>> 0 < v2l >>> 0);
      v2l = xl + msg[offset + m] | 0;
      xh = xh + +(v2l >>> 0 < xl >>> 0) | 0;
      v2h = ((v2h + v6h | 0) + msg[offset + m + 1] | 0) + xh | 0;
      xh = v14h ^ v2h;
      xl = v14l ^ v2l;
      v14h = xh >>> 16 | xl << 16;
      v14l = xh << 16 | xl >>> 16;
      xl = v10l + v14l | 0;
      v10h = (v10h + v14h | 0) + +(xl >>> 0 < v10l >>> 0) | 0;
      v10l = xl;
      xh = v6h ^ v10h;
      xl = v6l ^ v10l;
      v6h = xh << 1 | xl >>> 31;
      v6l = xh >>> 31 | xl << 1;
      m = S[j + 6];
      xl = v3l + v7l | 0;
      xh = +(xl >>> 0 < v3l >>> 0);
      v3l = xl + msg[offset + m] | 0;
      xh = xh + +(v3l >>> 0 < xl >>> 0) | 0;
      v3h = ((v3h + v7h | 0) + msg[offset + m + 1] | 0) + xh | 0;
      xh = v15h ^ v3h;
      xl = v15l ^ v3l;
      v15h = xl;
      v15l = xh;
      xl = v11l + v15l | 0;
      v11h = (v11h + v15h | 0) + +(xl >>> 0 < v11l >>> 0) | 0;
      v11l = xl;
      xh = v7h ^ v11h;
      xl = v7l ^ v11l;
      v7h = xh >>> 24 | xl << 8;
      v7l = xh << 8 | xl >>> 24;
      m = S[j + 7];
      xl = v3l + v7l | 0;
      xh = +(xl >>> 0 < v3l >>> 0);
      v3l = xl + msg[offset + m] | 0;
      xh = xh + +(v3l >>> 0 < xl >>> 0) | 0;
      v3h = ((v3h + v7h | 0) + msg[offset + m + 1] | 0) + xh | 0;
      xh = v15h ^ v3h;
      xl = v15l ^ v3l;
      v15h = xh >>> 16 | xl << 16;
      v15l = xh << 16 | xl >>> 16;
      xl = v11l + v15l | 0;
      v11h = (v11h + v15h | 0) + +(xl >>> 0 < v11l >>> 0) | 0;
      v11l = xl;
      xh = v7h ^ v11h;
      xl = v7l ^ v11l;
      v7h = xh << 1 | xl >>> 31;
      v7l = xh >>> 31 | xl << 1;
      m = S[j + 8];
      xl = v0l + v5l | 0;
      xh = +(xl >>> 0 < v0l >>> 0);
      v0l = xl + msg[offset + m] | 0;
      xh = xh + +(v0l >>> 0 < xl >>> 0) | 0;
      v0h = ((v0h + v5h | 0) + msg[offset + m + 1] | 0) + xh | 0;
      xh = v15h ^ v0h;
      xl = v15l ^ v0l;
      v15h = xl;
      v15l = xh;
      xl = v10l + v15l | 0;
      v10h = (v10h + v15h | 0) + +(xl >>> 0 < v10l >>> 0) | 0;
      v10l = xl;
      xh = v5h ^ v10h;
      xl = v5l ^ v10l;
      v5h = xh >>> 24 | xl << 8;
      v5l = xh << 8 | xl >>> 24;
      m = S[j + 9];
      xl = v0l + v5l | 0;
      xh = +(xl >>> 0 < v0l >>> 0);
      v0l = xl + msg[offset + m] | 0;
      xh = xh + +(v0l >>> 0 < xl >>> 0) | 0;
      v0h = ((v0h + v5h | 0) + msg[offset + m + 1] | 0) + xh | 0;
      xh = v15h ^ v0h;
      xl = v15l ^ v0l;
      v15h = xh >>> 16 | xl << 16;
      v15l = xh << 16 | xl >>> 16;
      xl = v10l + v15l | 0;
      v10h = (v10h + v15h | 0) + +(xl >>> 0 < v10l >>> 0) | 0;
      v10l = xl;
      xh = v5h ^ v10h;
      xl = v5l ^ v10l;
      v5h = xh << 1 | xl >>> 31;
      v5l = xh >>> 31 | xl << 1;
      m = S[j + 10];
      xl = v1l + v6l | 0;
      xh = +(xl >>> 0 < v1l >>> 0);
      v1l = xl + msg[offset + m] | 0;
      xh = xh + +(v1l >>> 0 < xl >>> 0) | 0;
      v1h = ((v1h + v6h | 0) + msg[offset + m + 1] | 0) + xh | 0;
      xh = v12h ^ v1h;
      xl = v12l ^ v1l;
      v12h = xl;
      v12l = xh;
      xl = v11l + v12l | 0;
      v11h = (v11h + v12h | 0) + +(xl >>> 0 < v11l >>> 0) | 0;
      v11l = xl;
      xh = v6h ^ v11h;
      xl = v6l ^ v11l;
      v6h = xh >>> 24 | xl << 8;
      v6l = xh << 8 | xl >>> 24;
      m = S[j + 11];
      xl = v1l + v6l | 0;
      xh = +(xl >>> 0 < v1l >>> 0);
      v1l = xl + msg[offset + m] | 0;
      xh = xh + +(v1l >>> 0 < xl >>> 0) | 0;
      v1h = ((v1h + v6h | 0) + msg[offset + m + 1] | 0) + xh | 0;
      xh = v12h ^ v1h;
      xl = v12l ^ v1l;
      v12h = xh >>> 16 | xl << 16;
      v12l = xh << 16 | xl >>> 16;
      xl = v11l + v12l | 0;
      v11h = (v11h + v12h | 0) + +(xl >>> 0 < v11l >>> 0) | 0;
      v11l = xl;
      xh = v6h ^ v11h;
      xl = v6l ^ v11l;
      v6h = xh << 1 | xl >>> 31;
      v6l = xh >>> 31 | xl << 1;
      m = S[j + 12];
      xl = v2l + v7l | 0;
      xh = +(xl >>> 0 < v2l >>> 0);
      v2l = xl + msg[offset + m] | 0;
      xh = xh + +(v2l >>> 0 < xl >>> 0) | 0;
      v2h = ((v2h + v7h | 0) + msg[offset + m + 1] | 0) + xh | 0;
      xh = v13h ^ v2h;
      xl = v13l ^ v2l;
      v13h = xl;
      v13l = xh;
      xl = v8l + v13l | 0;
      v8h = (v8h + v13h | 0) + +(xl >>> 0 < v8l >>> 0) | 0;
      v8l = xl;
      xh = v7h ^ v8h;
      xl = v7l ^ v8l;
      v7h = xh >>> 24 | xl << 8;
      v7l = xh << 8 | xl >>> 24;
      m = S[j + 13];
      xl = v2l + v7l | 0;
      xh = +(xl >>> 0 < v2l >>> 0);
      v2l = xl + msg[offset + m] | 0;
      xh = xh + +(v2l >>> 0 < xl >>> 0) | 0;
      v2h = ((v2h + v7h | 0) + msg[offset + m + 1] | 0) + xh | 0;
      xh = v13h ^ v2h;
      xl = v13l ^ v2l;
      v13h = xh >>> 16 | xl << 16;
      v13l = xh << 16 | xl >>> 16;
      xl = v8l + v13l | 0;
      v8h = (v8h + v13h | 0) + +(xl >>> 0 < v8l >>> 0) | 0;
      v8l = xl;
      xh = v7h ^ v8h;
      xl = v7l ^ v8l;
      v7h = xh << 1 | xl >>> 31;
      v7l = xh >>> 31 | xl << 1;
      m = S[j + 14];
      xl = v3l + v4l | 0;
      xh = +(xl >>> 0 < v3l >>> 0);
      v3l = xl + msg[offset + m] | 0;
      xh = xh + +(v3l >>> 0 < xl >>> 0) | 0;
      v3h = ((v3h + v4h | 0) + msg[offset + m + 1] | 0) + xh | 0;
      xh = v14h ^ v3h;
      xl = v14l ^ v3l;
      v14h = xl;
      v14l = xh;
      xl = v9l + v14l | 0;
      v9h = (v9h + v14h | 0) + +(xl >>> 0 < v9l >>> 0) | 0;
      v9l = xl;
      xh = v4h ^ v9h;
      xl = v4l ^ v9l;
      v4h = xh >>> 24 | xl << 8;
      v4l = xh << 8 | xl >>> 24;
      m = S[j + 15];
      xl = v3l + v4l | 0;
      xh = +(xl >>> 0 < v3l >>> 0);
      v3l = xl + msg[offset + m] | 0;
      xh = xh + +(v3l >>> 0 < xl >>> 0) | 0;
      v3h = ((v3h + v4h | 0) + msg[offset + m + 1] | 0) + xh | 0;
      xh = v14h ^ v3h;
      xl = v14l ^ v3l;
      v14h = xh >>> 16 | xl << 16;
      v14l = xh << 16 | xl >>> 16;
      xl = v9l + v14l | 0;
      v9h = (v9h + v14h | 0) + +(xl >>> 0 < v9l >>> 0) | 0;
      v9l = xl;
      xh = v4h ^ v9h;
      xl = v4l ^ v9l;
      v4h = xh << 1 | xl >>> 31;
      v4l = xh >>> 31 | xl << 1;
    }
    H[0] ^= v0l ^ v8l;
    H[1] ^= v0h ^ v8h;
    H[2] ^= v1l ^ v9l;
    H[3] ^= v1h ^ v9h;
    H[4] ^= v2l ^ v10l;
    H[5] ^= v2h ^ v10h;
    H[6] ^= v3l ^ v11l;
    H[7] ^= v3h ^ v11h;
    H[8] ^= v4l ^ v12l;
    H[9] ^= v4h ^ v12h;
    H[10] ^= v5l ^ v13l;
    H[11] ^= v5h ^ v13h;
    H[12] ^= v6l ^ v14l;
    H[13] ^= v6h ^ v14h;
    H[14] ^= v7l ^ v15l;
    H[15] ^= v7h ^ v15h;
  }
  // END generated BLAKE2b compression
  destroy() {
    this.destroyed = true;
    clean(this.buffer32, this.S);
  }
};
var blake2b = /* @__PURE__ */ _createHasher((opts) => new _BLAKE2b(opts));

// node_modules/@noble/hashes/argon2.js
var AT = { Argon2d: 0, Argon2i: 1, Argon2id: 2 };
var ARGON2_SYNC_POINTS = 4;
var abytesOrZero = (buf, errorTitle = "") => {
  if (buf === void 0)
    return Uint8Array.of();
  return kdfInputToBytes(buf, errorTitle);
};
var A2_BUF = /* @__PURE__ */ new Int32Array(768);
var fHi = (a, b, rl) => ((a >>> 0) + 0.5) * 4656612873077393e-25 * ((b >>> 0) + 0.5) - (rl ^ -2147483648) * 23283064365386963e-26 | 0;
function P(s, d) {
  s &= 511;
  d &= 1023;
  let rl = 0, xl = 0, xh = 0;
  let V00l = A2_BUF[s], V00h = A2_BUF[s + 1];
  let V01l = A2_BUF[s + 2], V01h = A2_BUF[s + 3];
  let V02l = A2_BUF[s + 4], V02h = A2_BUF[s + 5];
  let V03l = A2_BUF[s + 6], V03h = A2_BUF[s + 7];
  let V04l = A2_BUF[s + 8], V04h = A2_BUF[s + 9];
  let V05l = A2_BUF[s + 10], V05h = A2_BUF[s + 11];
  let V06l = A2_BUF[s + 12], V06h = A2_BUF[s + 13];
  let V07l = A2_BUF[s + 14], V07h = A2_BUF[s + 15];
  let V08l = A2_BUF[s + 16], V08h = A2_BUF[s + 17];
  let V09l = A2_BUF[s + 18], V09h = A2_BUF[s + 19];
  let V10l = A2_BUF[s + 20], V10h = A2_BUF[s + 21];
  let V11l = A2_BUF[s + 22], V11h = A2_BUF[s + 23];
  let V12l = A2_BUF[s + 24], V12h = A2_BUF[s + 25];
  let V13l = A2_BUF[s + 26], V13h = A2_BUF[s + 27];
  let V14l = A2_BUF[s + 28], V14h = A2_BUF[s + 29];
  let V15l = A2_BUF[s + 30], V15h = A2_BUF[s + 31];
  for (let r = 0; ; r++) {
    rl = (V00l + V04l | 0) + (Math.imul(V00l, V04l) << 1) | 0;
    V00h = (V00h + V04h | 0) + fHi(V00l, V04l, rl) | 0;
    V00l = rl;
    xh = V12h ^ V00h;
    V12h = V12l ^ V00l;
    V12l = xh;
    rl = (V01l + V05l | 0) + (Math.imul(V01l, V05l) << 1) | 0;
    V01h = (V01h + V05h | 0) + fHi(V01l, V05l, rl) | 0;
    V01l = rl;
    xh = V13h ^ V01h;
    V13h = V13l ^ V01l;
    V13l = xh;
    rl = (V02l + V06l | 0) + (Math.imul(V02l, V06l) << 1) | 0;
    V02h = (V02h + V06h | 0) + fHi(V02l, V06l, rl) | 0;
    V02l = rl;
    xh = V14h ^ V02h;
    V14h = V14l ^ V02l;
    V14l = xh;
    rl = (V03l + V07l | 0) + (Math.imul(V03l, V07l) << 1) | 0;
    V03h = (V03h + V07h | 0) + fHi(V03l, V07l, rl) | 0;
    V03l = rl;
    xh = V15h ^ V03h;
    V15h = V15l ^ V03l;
    V15l = xh;
    rl = (V08l + V12l | 0) + (Math.imul(V08l, V12l) << 1) | 0;
    V08h = (V08h + V12h | 0) + fHi(V08l, V12l, rl) | 0;
    V08l = rl;
    xh = V04h ^ V08h;
    xl = V04l ^ V08l;
    V04h = xh >>> 24 | xl << 8;
    V04l = xh << 8 | xl >>> 24;
    rl = (V09l + V13l | 0) + (Math.imul(V09l, V13l) << 1) | 0;
    V09h = (V09h + V13h | 0) + fHi(V09l, V13l, rl) | 0;
    V09l = rl;
    xh = V05h ^ V09h;
    xl = V05l ^ V09l;
    V05h = xh >>> 24 | xl << 8;
    V05l = xh << 8 | xl >>> 24;
    rl = (V10l + V14l | 0) + (Math.imul(V10l, V14l) << 1) | 0;
    V10h = (V10h + V14h | 0) + fHi(V10l, V14l, rl) | 0;
    V10l = rl;
    xh = V06h ^ V10h;
    xl = V06l ^ V10l;
    V06h = xh >>> 24 | xl << 8;
    V06l = xh << 8 | xl >>> 24;
    rl = (V11l + V15l | 0) + (Math.imul(V11l, V15l) << 1) | 0;
    V11h = (V11h + V15h | 0) + fHi(V11l, V15l, rl) | 0;
    V11l = rl;
    xh = V07h ^ V11h;
    xl = V07l ^ V11l;
    V07h = xh >>> 24 | xl << 8;
    V07l = xh << 8 | xl >>> 24;
    rl = (V00l + V04l | 0) + (Math.imul(V00l, V04l) << 1) | 0;
    V00h = (V00h + V04h | 0) + fHi(V00l, V04l, rl) | 0;
    V00l = rl;
    xh = V12h ^ V00h;
    xl = V12l ^ V00l;
    V12h = xh >>> 16 | xl << 16;
    V12l = xh << 16 | xl >>> 16;
    rl = (V01l + V05l | 0) + (Math.imul(V01l, V05l) << 1) | 0;
    V01h = (V01h + V05h | 0) + fHi(V01l, V05l, rl) | 0;
    V01l = rl;
    xh = V13h ^ V01h;
    xl = V13l ^ V01l;
    V13h = xh >>> 16 | xl << 16;
    V13l = xh << 16 | xl >>> 16;
    rl = (V02l + V06l | 0) + (Math.imul(V02l, V06l) << 1) | 0;
    V02h = (V02h + V06h | 0) + fHi(V02l, V06l, rl) | 0;
    V02l = rl;
    xh = V14h ^ V02h;
    xl = V14l ^ V02l;
    V14h = xh >>> 16 | xl << 16;
    V14l = xh << 16 | xl >>> 16;
    rl = (V03l + V07l | 0) + (Math.imul(V03l, V07l) << 1) | 0;
    V03h = (V03h + V07h | 0) + fHi(V03l, V07l, rl) | 0;
    V03l = rl;
    xh = V15h ^ V03h;
    xl = V15l ^ V03l;
    V15h = xh >>> 16 | xl << 16;
    V15l = xh << 16 | xl >>> 16;
    rl = (V08l + V12l | 0) + (Math.imul(V08l, V12l) << 1) | 0;
    V08h = (V08h + V12h | 0) + fHi(V08l, V12l, rl) | 0;
    V08l = rl;
    xh = V04h ^ V08h;
    xl = V04l ^ V08l;
    V04h = xh << 1 | xl >>> 31;
    V04l = xh >>> 31 | xl << 1;
    rl = (V09l + V13l | 0) + (Math.imul(V09l, V13l) << 1) | 0;
    V09h = (V09h + V13h | 0) + fHi(V09l, V13l, rl) | 0;
    V09l = rl;
    xh = V05h ^ V09h;
    xl = V05l ^ V09l;
    V05h = xh << 1 | xl >>> 31;
    V05l = xh >>> 31 | xl << 1;
    rl = (V10l + V14l | 0) + (Math.imul(V10l, V14l) << 1) | 0;
    V10h = (V10h + V14h | 0) + fHi(V10l, V14l, rl) | 0;
    V10l = rl;
    xh = V06h ^ V10h;
    xl = V06l ^ V10l;
    V06h = xh << 1 | xl >>> 31;
    V06l = xh >>> 31 | xl << 1;
    rl = (V11l + V15l | 0) + (Math.imul(V11l, V15l) << 1) | 0;
    V11h = (V11h + V15h | 0) + fHi(V11l, V15l, rl) | 0;
    V11l = rl;
    xh = V07h ^ V11h;
    xl = V07l ^ V11l;
    V07h = xh << 1 | xl >>> 31;
    V07l = xh >>> 31 | xl << 1;
    if (r)
      break;
    xl = V04l;
    V04l = V05l;
    V05l = V06l;
    V06l = V07l;
    V07l = xl;
    xh = V04h;
    V04h = V05h;
    V05h = V06h;
    V06h = V07h;
    V07h = xh;
    xl = V08l;
    V08l = V10l;
    V10l = xl;
    xl = V09l;
    V09l = V11l;
    V11l = xl;
    xh = V08h;
    V08h = V10h;
    V10h = xh;
    xh = V09h;
    V09h = V11h;
    V11h = xh;
    xl = V15l;
    V15l = V14l;
    V14l = V13l;
    V13l = V12l;
    V12l = xl;
    xh = V15h;
    V15h = V14h;
    V14h = V13h;
    V13h = V12h;
    V12h = xh;
  }
  A2_BUF[d] = V00l;
  A2_BUF[d + 1] = V00h;
  A2_BUF[d + 2] = V01l;
  A2_BUF[d + 3] = V01h;
  A2_BUF[d + 32] = V02l;
  A2_BUF[d + 33] = V02h;
  A2_BUF[d + 34] = V03l;
  A2_BUF[d + 35] = V03h;
  A2_BUF[d + 64] = V07l;
  A2_BUF[d + 65] = V07h;
  A2_BUF[d + 66] = V04l;
  A2_BUF[d + 67] = V04h;
  A2_BUF[d + 96] = V05l;
  A2_BUF[d + 97] = V05h;
  A2_BUF[d + 98] = V06l;
  A2_BUF[d + 99] = V06h;
  A2_BUF[d + 128] = V10l;
  A2_BUF[d + 129] = V10h;
  A2_BUF[d + 130] = V11l;
  A2_BUF[d + 131] = V11h;
  A2_BUF[d + 160] = V08l;
  A2_BUF[d + 161] = V08h;
  A2_BUF[d + 162] = V09l;
  A2_BUF[d + 163] = V09h;
  A2_BUF[d + 192] = V13l;
  A2_BUF[d + 193] = V13h;
  A2_BUF[d + 194] = V14l;
  A2_BUF[d + 195] = V14h;
  A2_BUF[d + 224] = V15l;
  A2_BUF[d + 225] = V15h;
  A2_BUF[d + 226] = V12l;
  A2_BUF[d + 227] = V12h;
}
function block(x, xPos, yPos, outPos, xorOut) {
  xPos &= 1073741823;
  yPos &= 1073741823;
  outPos &= 1073741823;
  for (let i = 0; i < 256; i += 4) {
    A2_BUF[i] = x[xPos + i] ^ x[yPos + i];
    A2_BUF[i + 1] = x[xPos + i + 1] ^ x[yPos + i + 1];
    A2_BUF[i + 2] = x[xPos + i + 2] ^ x[yPos + i + 2];
    A2_BUF[i + 3] = x[xPos + i + 3] ^ x[yPos + i + 3];
  }
  P(0, 256);
  P(32, 260);
  P(64, 264);
  P(96, 268);
  P(128, 272);
  P(160, 276);
  P(192, 280);
  P(224, 284);
  P(256, 512);
  P(288, 516);
  P(320, 520);
  P(352, 524);
  P(384, 528);
  P(416, 532);
  P(448, 536);
  P(480, 540);
  if (xorOut) {
    for (let i = 0; i < 256; i += 4) {
      x[outPos + i] ^= A2_BUF[i] ^ A2_BUF[512 + i];
      x[outPos + i + 1] ^= A2_BUF[i + 1] ^ A2_BUF[513 + i];
      x[outPos + i + 2] ^= A2_BUF[i + 2] ^ A2_BUF[514 + i];
      x[outPos + i + 3] ^= A2_BUF[i + 3] ^ A2_BUF[515 + i];
    }
  } else {
    for (let i = 0; i < 256; i += 4) {
      x[outPos + i] = A2_BUF[i] ^ A2_BUF[512 + i];
      x[outPos + i + 1] = A2_BUF[i + 1] ^ A2_BUF[513 + i];
      x[outPos + i + 2] = A2_BUF[i + 2] ^ A2_BUF[514 + i];
      x[outPos + i + 3] = A2_BUF[i + 3] ^ A2_BUF[515 + i];
    }
  }
}
function Hp(A, dkLen) {
  const A8 = u8(A);
  const T = new Uint32Array(1);
  const T8 = u8(T);
  T[0] = swap8IfBE(dkLen);
  const first = blake2b.create({ dkLen: Math.min(dkLen, 64) });
  let V;
  try {
    V = first.update(T8).update(A8).digest();
  } catch (error) {
    first.destroy();
    throw error;
  }
  if (dkLen <= 64)
    return V;
  let out;
  try {
    out = new Uint8Array(dkLen);
    out.set(V.subarray(0, 32));
    let pos = 32;
    const init = blake2b.create();
    const Vh = blake2b.create();
    try {
      for (; dkLen - pos > 64; pos += 32) {
        init._cloneInto(Vh).update(V).digestInto(V);
        out.set(V.subarray(0, 32), pos);
      }
    } finally {
      Vh.destroy();
      init.destroy();
    }
    const last = blake2b.create({ dkLen: dkLen - pos });
    try {
      last.update(V).digestInto(out.subarray(pos));
    } finally {
      last.destroy();
    }
    return out;
  } catch (error) {
    if (out)
      clean(out);
    throw error;
  } finally {
    clean(V, T);
  }
}
function indexAlpha(r, s, laneLen, segmentLen, index, randL, sameLane = false) {
  let area;
  if (r === 0) {
    if (s === 0)
      area = index - 1;
    else if (sameLane)
      area = s * segmentLen + index - 1;
    else
      area = s * segmentLen + (index == 0 ? -1 : 0);
  } else if (sameLane)
    area = laneLen - segmentLen + index - 1;
  else
    area = laneLen - segmentLen + (index == 0 ? -1 : 0);
  const startPos = r !== 0 && s !== ARGON2_SYNC_POINTS - 1 ? (s + 1) * segmentLen : 0;
  const randLow = Math.imul(randL, randL);
  const randHigh = (randL * randL - (randLow >>> 0)) * 23283064365386963e-26 + 0.5 >>> 0;
  const areaLow = Math.imul(area, randHigh);
  const areaHigh = (area * randHigh - (areaLow >>> 0)) * 23283064365386963e-26 + 0.5 | 0;
  const pos = startPos + (area - 1 - areaHigh);
  return pos >= laneLen ? pos - laneLen : pos;
}
var maxUint32 = 4294967296;
var ARGON2_DEFAULT_MEMORY = 1048576;
var ARGON2_DEFAULT_MAXMEM = 1073741824;
function isU32(num) {
  return Number.isSafeInteger(num) && num >= 0 && num < maxUint32;
}
var ARGON2_KEYS = [
  "t",
  "m",
  "p",
  "version",
  "key",
  "personalization",
  "dkLen",
  "asyncTick",
  "maxmem",
  "onProgress"
];
function argon2Opts(opts = {}) {
  opts = checkOpts({}, opts, "opts", ARGON2_KEYS);
  const merged = Object.assign(/* @__PURE__ */ Object.create(null), {
    t: 3,
    m: ARGON2_DEFAULT_MEMORY,
    p: 1,
    version: 19,
    dkLen: 32,
    maxmem: ARGON2_DEFAULT_MAXMEM,
    asyncTick: 10
  });
  for (let [k, v] of Object.entries(opts))
    if (v !== void 0)
      merged[k] = v;
  const { dkLen, p, m, t, version, onProgress, asyncTick } = merged;
  anumber(dkLen, "dkLen");
  anumber(p, "p");
  anumber(m, "m");
  anumber(t, "t");
  if (!isU32(dkLen) || dkLen < 4)
    throw new RangeError('"dkLen" must be 4..');
  _checkOutputLength(dkLen, "dkLen");
  if (!isU32(p) || p < 1 || p >= Math.pow(2, 24))
    throw new RangeError('"p" must be 1..2^24');
  if (!isU32(m))
    throw new RangeError('"m" must be 0..2^32');
  if (!isU32(t) || t < 1)
    throw new RangeError('"t" (iterations) must be 1..2^32');
  if (onProgress !== void 0 && typeof onProgress !== "function")
    throw new TypeError('"onProgress" must be a function');
  anumber(asyncTick, "asyncTick");
  if (!isU32(m) || m < 8 * p)
    throw new RangeError('"m" (memory) must be at least 8*p bytes');
  anumber(version, "version");
  if (version !== 16 && version !== 19)
    throw new RangeError('"version" must be 0x10 or 0x13, got ' + version);
  return merged;
}
function argon2InitialHash(password, salt, type, opts) {
  const ownedInputs = [];
  const BUF = new Uint32Array(1);
  const BUF8 = u8(BUF);
  let h;
  let H0;
  let succeeded = false;
  const rememberOwned = (input, bytes) => {
    if (typeof input === "string")
      ownedInputs.push(bytes);
    return bytes;
  };
  try {
    const passwordBytes = rememberOwned(password, kdfInputToBytes(password, "password"));
    const saltBytes = rememberOwned(salt, kdfInputToBytes(salt, "salt"));
    if (!isU32(passwordBytes.length))
      throw new RangeError('"password" must be less of length 1..4Gb');
    if (!isU32(saltBytes.length) || saltBytes.length < 8)
      throw new RangeError('"salt" must be of length 8..4Gb');
    if (!Object.values(AT).includes(type))
      throw new Error('"type" was invalid');
    let { p, dkLen, m, t, version, key, personalization, maxmem, onProgress, asyncTick } = argon2Opts(opts);
    const keyInput = key;
    key = rememberOwned(keyInput, abytesOrZero(keyInput, "key"));
    const personalizationInput = personalization;
    personalization = rememberOwned(personalizationInput, abytesOrZero(personalizationInput, "personalization"));
    if (!isU32(key.length))
      throw new RangeError('"key" must be of length 0..4Gb');
    if (!isU32(personalization.length))
      throw new RangeError('"personalization" must be of length 0..4Gb');
    h = blake2b.create();
    for (let item of [p, dkLen, m, t, version, type]) {
      BUF[0] = swap8IfBE(item);
      h.update(BUF8);
    }
    for (let i of [passwordBytes, saltBytes, key, personalization]) {
      BUF[0] = swap8IfBE(i.length);
      h.update(BUF8).update(i);
    }
    H0 = new Uint32Array(18);
    h.digestInto(u8(H0));
    succeeded = true;
    return { H0, p, dkLen, m, t, version, maxmem, onProgress, asyncTick };
  } finally {
    if (h)
      h.destroy();
    clean(BUF, ...ownedInputs);
    if (!succeeded && H0)
      clean(H0);
  }
}
function argon2Init(password, salt, type, opts) {
  const { H0, p, dkLen, m, t, version, maxmem, onProgress, asyncTick } = argon2InitialHash(password, salt, type, opts);
  let B;
  try {
    const lanes = p;
    const mP = 4 * p * Math.floor(m / (ARGON2_SYNC_POINTS * p));
    const laneLen = Math.floor(mP / p);
    const segmentLen = Math.floor(laneLen / ARGON2_SYNC_POINTS);
    const memUsed = mP * 1024;
    anumber(maxmem, "maxmem");
    if (!isU32(maxmem))
      throw new RangeError('"maxmem" expected <2**32, got ' + maxmem);
    if (memUsed > maxmem)
      throw new RangeError('"maxmem" limit was hit: memUsed(mP*1024)=' + memUsed + ", maxmem=" + maxmem);
    if (dkLen > maxmem)
      throw new RangeError('"maxmem" limit was hit: dkLen=' + dkLen + ", maxmem=" + maxmem);
    B = new Int32Array(memUsed / 4);
    for (let l = 0; l < p; l++) {
      const i = 256 * laneLen * l;
      H0[17] = swap8IfBE(l);
      for (let j = 0; j < 2; j++) {
        H0[16] = swap8IfBE(j);
        const block2 = Hp(H0, 1024);
        try {
          B.set(swap32IfBE(u32(block2)), i + j * 256);
        } finally {
          clean(block2);
        }
      }
    }
    let perBlock;
    if (onProgress) {
      const totalBlock = t * ARGON2_SYNC_POINTS * p * segmentLen - 2 * p;
      const callbackPer = Math.max(Math.floor(totalBlock / 1e4), 1);
      let blockCnt = 0;
      perBlock = () => {
        blockCnt++;
        if (onProgress && (!(blockCnt % callbackPer) || blockCnt === totalBlock))
          onProgress(blockCnt / totalBlock);
      };
    }
    return { type, mP, p, t, version, B, laneLen, lanes, segmentLen, dkLen, perBlock, asyncTick };
  } catch (error) {
    if (B)
      clean(B);
    throw error;
  } finally {
    clean(H0);
  }
}
function argon2Output(B, p, laneLen, dkLen) {
  const B_final = new Uint32Array(256);
  try {
    for (let l = 0; l < p; l++)
      for (let j = 0; j < 256; j++)
        B_final[j] ^= B[256 * (laneLen * l + laneLen - 1) + j];
    return Hp(swap32IfBE(B_final), dkLen);
  } finally {
    clean(B_final);
  }
}
async function argon2Async(type, password, salt, opts) {
  const address = new Int32Array(4 * 256);
  const ctx = argon2Init(password, salt, type, opts);
  const { mP, p, t, version, B, laneLen, lanes, segmentLen, perBlock, asyncTick } = ctx;
  try {
    address[256 + 6] = mP;
    address[256 + 8] = t;
    address[256 + 10] = type;
    let ts = Date.now();
    for (let r = 0; r < t; r++) {
      const xorOut = r > 0 && version === 19;
      address[256 + 0] = r;
      for (let s = 0; s < ARGON2_SYNC_POINTS; s++) {
        address[256 + 4] = s;
        const dataIndependent = type == AT.Argon2i || type == AT.Argon2id && r === 0 && s < 2;
        for (let l = 0; l < p; l++) {
          address[256 + 2] = l;
          address[256 + 12] = 0;
          let startPos = 0;
          if (r === 0 && s === 0) {
            startPos = 2;
            if (dataIndependent) {
              address[256 + 12]++;
              block(address, 256, 2 * 256, 3 * 256, false);
              block(address, 3 * 256, 2 * 256, 0, false);
            }
          }
          const laneStart = l * laneLen;
          const laneEnd = laneStart + laneLen - 1;
          let offset = laneStart + s * segmentLen + startPos;
          let prev = offset === laneStart ? laneEnd : offset - 1;
          for (let index = startPos; index < segmentLen; index++, offset++) {
            if (perBlock) {
              clean(A2_BUF);
              perBlock();
            }
            let randL, randH;
            if (dataIndependent) {
              const i128 = index & 127;
              if (i128 === 0) {
                address[256 + 12]++;
                block(address, 256, 2 * 256, 3 * 256, false);
                block(address, 3 * 256, 2 * 256, 0, false);
              }
              randL = address[2 * i128] >>> 0;
              randH = address[2 * i128 + 1] >>> 0;
            } else {
              const T = 256 * prev;
              randL = B[T] >>> 0;
              randH = B[T + 1] >>> 0;
            }
            const refLane = r === 0 && s === 0 ? l : lanes === 1 ? 0 : randH % lanes;
            const refPos = indexAlpha(r, s, laneLen, segmentLen, index, randL, refLane === l);
            const refBlock = laneLen * refLane + refPos;
            block(B, 256 * prev, 256 * refBlock, offset * 256, xorOut);
            prev = offset;
            const diff = Date.now() - ts;
            if (diff >= 0 && diff < asyncTick)
              continue;
            clean(A2_BUF);
            await nextTick();
            ts = Date.now();
          }
        }
      }
    }
    return argon2Output(B, p, laneLen, ctx.dkLen);
  } finally {
    clean(A2_BUF, address, B);
  }
}
var argon2idAsync = (password, salt, opts = {}) => argon2Async(AT.Argon2id, password, salt, opts);

// card-vault-crypto.mjs
var CARD_VAULT_FORMAT = "mfd-card-vault";
var CARD_VAULT_VERSION = 1;
var ARGON2_DEFAULTS = Object.freeze({ name: "argon2id", memoryKiB: 65536, iterations: 3, parallelism: 1 });
var ARGON2_LIMITS = { minMemory: 65536, maxMemory: 1048576, minIterations: 3, maxIterations: 10 };
var PBKDF2_ITERATIONS = 6e5;
var MIN_PASSWORD_LENGTH = 12;
var MAX_CARDS = 100;
var encoder2 = new TextEncoder();
var decoder2 = new TextDecoder("utf-8", { fatal: true });
var uuid2 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
var base64 = /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/;
var CardVaultError = class extends Error {
  constructor(code, message, options) {
    super(message, options);
    this.name = "CardVaultError";
    this.code = code;
  }
};
var randomBytes3 = (length) => crypto.getRandomValues(new Uint8Array(length));
function encode2(bytes) {
  let value = "";
  for (const byte of bytes) value += String.fromCharCode(byte);
  return btoa(value);
}
function decode2(value, min, max = min) {
  if (typeof value !== "string" || !base64.test(value)) throw new CardVaultError("invalid", "Invalid vault encoding.");
  const bytes = Uint8Array.from(atob(value), (character) => character.charCodeAt(0));
  if (bytes.length < min || bytes.length > max) throw new CardVaultError("invalid", "Invalid vault field length.");
  return bytes;
}
var RECOVERY_CONTEXT = new TextEncoder().encode("my-financial-diary:card-vault:v1:recovery-phrase");
var context = (purpose, keyId, extra = "") => encoder2.encode(`my-financial-diary:card-vault:v1:${purpose}:${keyId}${extra}`);
async function encrypt2(key, bytes, aad) {
  const iv = randomBytes3(12);
  const ciphertext = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: aad }, key, bytes));
  return { iv: encode2(iv), ciphertext: encode2(ciphertext) };
}
async function decrypt2(key, value, aad) {
  try {
    return new Uint8Array(await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: decode2(value.iv, 12), additionalData: aad },
      key,
      decode2(value.ciphertext, 16, 1 << 20)
    ));
  } catch (error) {
    if (error instanceof CardVaultError) throw error;
    throw new CardVaultError("unreadable", "The vault could not be decrypted.", { cause: error });
  }
}
var newAesKey = () => crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, true, ["encrypt", "decrypt"]);
async function wrap(key, wrappingKey, aad) {
  const raw = new Uint8Array(await crypto.subtle.exportKey("raw", key));
  try {
    return await encrypt2(wrappingKey, raw, aad);
  } finally {
    raw.fill(0);
  }
}
async function unwrap(wrapped, wrappingKey, aad) {
  const raw = await decrypt2(wrappingKey, wrapped, aad);
  try {
    if (raw.length !== 32) throw new CardVaultError("invalid", "Invalid vault key.");
    return await crypto.subtle.importKey("raw", raw, "AES-GCM", true, ["encrypt", "decrypt"]);
  } finally {
    raw.fill(0);
  }
}
function normalizePassword(password) {
  return typeof password === "string" ? password.normalize("NFKC") : "";
}
function passwordProblem(password) {
  const value = normalizePassword(password);
  if (value.length < MIN_PASSWORD_LENGTH) return `Use at least ${MIN_PASSWORD_LENGTH} characters.`;
  if (value.length > 256) return "Use at most 256 characters.";
  if (/^(.)\1+$/.test(value)) return "Avoid repeating a single character.";
  if (/^\d+$/.test(value)) return "Avoid using only digits.";
  return "";
}
function checkKdf(kdf) {
  if (!kdf || kdf.name !== "argon2id" || kdf.parallelism !== 1 || !Number.isSafeInteger(kdf.memoryKiB) || kdf.memoryKiB < ARGON2_LIMITS.minMemory || kdf.memoryKiB > ARGON2_LIMITS.maxMemory || !Number.isSafeInteger(kdf.iterations) || kdf.iterations < ARGON2_LIMITS.minIterations || kdf.iterations > ARGON2_LIMITS.maxIterations) {
    throw new CardVaultError("invalid", "The vault uses unsupported or weakened key-derivation settings.");
  }
}
async function passwordKey(password, salt, kdf) {
  checkKdf(kdf);
  const bytes = encoder2.encode(normalizePassword(password));
  try {
    const derived = await argon2idAsync(bytes, salt, { t: kdf.iterations, m: kdf.memoryKiB, p: kdf.parallelism, dkLen: 32 });
    try {
      return await crypto.subtle.importKey("raw", derived, "AES-GCM", false, ["encrypt", "decrypt"]);
    } finally {
      derived.fill(0);
    }
  } finally {
    bytes.fill(0);
  }
}
async function phraseKey(phrase, salt) {
  const normalized = typeof phrase === "string" ? phrase.trim().toLowerCase().replace(/\s+/g, " ") : "";
  if (normalized.split(" ").length !== 24) throw new CardVaultError("unreadable", "Enter all 24 words of your recovery phrase.");
  const material = await crypto.subtle.importKey("raw", encoder2.encode(normalized), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations: PBKDF2_ITERATIONS },
    material,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  );
}
async function passkeyKey2(output, salt) {
  if (!(output instanceof Uint8Array) || output.length !== 32) throw new CardVaultError("unreadable", "Passkey output is unavailable.");
  const material = await crypto.subtle.importKey("raw", output, "HKDF", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "HKDF", hash: "SHA-256", salt, info: encoder2.encode("my-financial-diary:card-vault:v1:passkey") },
    material,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  );
}
function exact(value, names) {
  return value !== null && typeof value === "object" && !Array.isArray(value) && Object.keys(value).length === names.length && names.every((name) => Object.hasOwn(value, name));
}
function bytesOk(value, min, max = min) {
  try {
    decode2(value, min, max);
    return true;
  } catch {
    return false;
  }
}
var sealedOk = (value) => exact(value, ["iv", "ciphertext"]) && bytesOk(value.iv, 12) && bytesOk(value.ciphertext, 16, 1 << 20);
var optionalText = (value, max) => typeof value === "string" && value.length <= max;
var day = (value) => value === null || Number.isSafeInteger(value) && value >= 1 && value <= 31;
var paise = (value) => value === null || Number.isSafeInteger(value) && value >= 0 && value <= 1e13;
var CARD_NETWORKS = Object.freeze(["Visa", "Mastercard", "RuPay", "American Express", "Diners Club", "Discover", "JCB", "Other"]);
var SUMMARY_FIELDS = ["kind", "bank", "variant", "network", "last4", "billingDay", "dueDay", "annualFeePaise"];
var SECRET_FIELDS = ["cardholder", "number", "expiry", "creditLimitPaise", "notes", "cvv"];
var LEGACY_SECRET_LENGTH = SECRET_FIELDS.length - 1;
function summaryOk(summary) {
  return exact(summary, SUMMARY_FIELDS) && (summary.kind === "credit" || summary.kind === "debit") && optionalText(summary.bank, 60) && summary.bank.trim() !== "" && optionalText(summary.variant, 40) && CARD_NETWORKS.includes(summary.network) && /^\d{4}$/.test(summary.last4) && day(summary.billingDay) && day(summary.dueDay) && paise(summary.annualFeePaise);
}
function validCardVault(vault) {
  if (!exact(vault, ["format", "version", "keyId", "kdf", "password", "recovery", "recoveryKey", "passkeys", "cards"]) || vault.format !== CARD_VAULT_FORMAT || vault.version !== CARD_VAULT_VERSION || !uuid2.test(vault.keyId)) return false;
  try {
    checkKdf(vault.kdf);
  } catch {
    return false;
  }
  if (!exact(vault.kdf, ["name", "memoryKiB", "iterations", "parallelism"])) return false;
  if (!exact(vault.password, ["salt", "iv", "ciphertext"]) || !bytesOk(vault.password.salt, 16, 64) || !sealedOk({ iv: vault.password.iv, ciphertext: vault.password.ciphertext })) return false;
  if (!exact(vault.recovery, ["salt", "iv", "ciphertext", "dek"]) || !bytesOk(vault.recovery.salt, 32) || !sealedOk({ iv: vault.recovery.iv, ciphertext: vault.recovery.ciphertext }) || !sealedOk(vault.recovery.dek)) return false;
  if (!sealedOk(vault.recoveryKey)) return false;
  if (!Array.isArray(vault.passkeys) || vault.passkeys.length > 20 || !vault.passkeys.every((slot) => exact(slot, ["credentialId", "prfSalt", "salt", "iv", "ciphertext"]) && bytesOk(slot.credentialId, 1, 1024) && bytesOk(slot.prfSalt, 32) && bytesOk(slot.salt, 32) && sealedOk({ iv: slot.iv, ciphertext: slot.ciphertext }))) return false;
  if (!Array.isArray(vault.cards) || vault.cards.length > MAX_CARDS) return false;
  const ids = /* @__PURE__ */ new Set();
  return vault.cards.every((card) => exact(card, ["id", "summary", "payload"]) && uuid2.test(card.id) && !ids.has(card.id) && ids.add(card.id) && summaryOk(card.summary) && sealedOk(card.payload));
}
function assertVault(vault) {
  if (!validCardVault(vault)) throw new CardVaultError("invalid", "The financial vault has an invalid or unsupported format.");
}
function luhnValid(number) {
  if (!/^\d{12,19}$/.test(number)) return false;
  let sum = 0;
  for (let i = 0; i < number.length; i++) {
    let digit = Number(number[number.length - 1 - i]);
    if (i % 2) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
  }
  return sum % 10 === 0;
}
function detectNetwork(number) {
  const digits = String(number || "").replace(/\D/g, "");
  const prefix = (n) => Number(digits.slice(0, n));
  if (/^4/.test(digits)) return "Visa";
  if (/^3[47]/.test(digits)) return "American Express";
  if (/^(30[0-5]|36|38|39)/.test(digits)) return "Diners Club";
  if (/^35(2[89]|[3-8])/.test(digits)) return "JCB";
  if (prefix(2) >= 51 && prefix(2) <= 55 || prefix(4) >= 2221 && prefix(4) <= 2720) return "Mastercard";
  if (/^(60|65|81|82|508|353|356)/.test(digits)) return "RuPay";
  if (/^6011/.test(digits)) return "Discover";
  return digits.length >= 4 ? "Other" : "";
}
var text = (value, max, label, required = false) => {
  const result = typeof value === "string" ? value.trim().replace(/\s+/g, " ") : "";
  if (required && !result) throw new CardVaultError("input", `${label} is required.`);
  if (result.length > max) throw new CardVaultError("input", `${label} must be at most ${max} characters.`);
  return result;
};
var dayOf = (value, label) => {
  if (value === "" || value === null || value === void 0) return null;
  const number = Number(value);
  if (!Number.isInteger(number) || number < 1 || number > 31) throw new CardVaultError("input", `${label} must be a day from 1 to 31.`);
  return number;
};
var rupeesToPaise = (value, label) => {
  if (value === "" || value === null || value === void 0) return null;
  const number = Number(String(value).replace(/[,₹\s]/g, ""));
  if (!Number.isFinite(number) || number < 0 || number > 1e11) throw new CardVaultError("input", `${label} must be a positive amount.`);
  return Math.round(number * 100);
};
function normalizeCard(input, previous = null, now = /* @__PURE__ */ new Date()) {
  if (!input || typeof input !== "object") throw new CardVaultError("input", "Card details are required.");
  for (const forbidden of ["pin", "otp"]) {
    if (Object.hasOwn(input, forbidden)) throw new CardVaultError("input", "ATM PIN and OTP are never stored.");
  }
  const kind = input.kind === "debit" ? "debit" : input.kind === "credit" ? "credit" : null;
  if (!kind) throw new CardVaultError("input", "Choose credit or debit card.");
  let number = typeof input.number === "string" ? input.number.replace(/[\s-]/g, "") : "";
  if (!number && previous) number = previous.secret.number;
  if (!/^\d{12,19}$/.test(number) || !luhnValid(number)) throw new CardVaultError("input", "Enter a valid 12\u201319 digit card number.");
  const expiry = typeof input.expiry === "string" ? input.expiry.trim() : "";
  const match = /^(0[1-9]|1[0-2])\s*\/\s*(\d{2})$/.exec(expiry);
  if (!match) throw new CardVaultError("input", "Enter the expiry as MM/YY.");
  const expiryValue = `${match[1]}/${match[2]}`;
  const year = 2e3 + Number(match[2]);
  if (year > now.getFullYear() + 25) throw new CardVaultError("input", "The expiry year is too far in the future.");
  const network = CARD_NETWORKS.includes(input.network) ? input.network : detectNetwork(number) || "Other";
  let cvv = typeof input.cvv === "string" ? input.cvv.trim() : "";
  if (!cvv && previous && !input.clearCvv) cvv = previous.secret.cvv || "";
  const cvvLength = network === "American Express" ? 4 : 3;
  if (cvv && !new RegExp(`^\\d{${cvvLength}}$`).test(cvv)) throw new CardVaultError("input", `Enter the ${cvvLength}-digit CVV, or leave it blank.`);
  const summary = {
    kind,
    bank: text(input.bank, 60, "Bank name", true),
    variant: text(input.variant, 40, "Card variant"),
    network,
    last4: number.slice(-4),
    billingDay: kind === "credit" ? dayOf(input.billingDay, "Billing date") : null,
    dueDay: kind === "credit" ? dayOf(input.dueDay, "Payment due date") : null,
    annualFeePaise: rupeesToPaise(input.annualFee, "Annual fee")
  };
  const secret = {
    cardholder: text(input.cardholder, 60, "Cardholder name", true),
    number,
    expiry: expiryValue,
    creditLimitPaise: kind === "credit" ? rupeesToPaise(input.creditLimit, "Credit limit") : null,
    notes: typeof input.notes === "string" ? input.notes.trim().slice(0, 500) : "",
    cvv
  };
  return { summary, secret };
}
var summaryAad = (keyId, id, summary) => context("card", keyId, `:${id}:${JSON.stringify(SUMMARY_FIELDS.map((name) => summary[name]))}`);
async function verifyKeys(vault, keys) {
  const raw = await decrypt2(keys.dek, vault.recoveryKey, context("recovery-key", vault.keyId));
  raw.fill(0);
}
async function buildKeySlots(keyId, dek, recoveryKey2, password, kdf) {
  const salt = randomBytes3(16);
  const pwKey = await passwordKey(password, salt, kdf);
  return {
    password: { salt: encode2(salt), ...await wrap(dek, pwKey, context("password", keyId)) },
    recoveryDek: await wrap(dek, recoveryKey2, context("recovery-dek", keyId)),
    recoveryKey: await wrap(recoveryKey2, dek, context("recovery-key", keyId))
  };
}
async function recoverySlot(recoveryKey2, phrase) {
  const salt = randomBytes3(32);
  const key = await phraseKey(phrase, salt);
  return { salt: encode2(salt), ...await wrap(recoveryKey2, key, RECOVERY_CONTEXT) };
}
async function createCardVault(password, phrase, kdf = ARGON2_DEFAULTS) {
  const problem = passwordProblem(password);
  if (problem) throw new CardVaultError("input", problem);
  const keyId = crypto.randomUUID();
  const dek = await newAesKey();
  const recoveryKey2 = await newAesKey();
  const slots = await buildKeySlots(keyId, dek, recoveryKey2, password, { ...kdf });
  const recovery = { ...await recoverySlot(recoveryKey2, phrase), dek: slots.recoveryDek };
  const vault = { format: CARD_VAULT_FORMAT, version: CARD_VAULT_VERSION, keyId, kdf: { ...kdf }, password: slots.password, recovery, recoveryKey: slots.recoveryKey, passkeys: [], cards: [] };
  assertVault(vault);
  return { vault, keys: { dek, recoveryKey: recoveryKey2 } };
}
async function keysFromDek(vault, dek) {
  const recoveryKey2 = await unwrap(vault.recoveryKey, dek, context("recovery-key", vault.keyId));
  return { dek, recoveryKey: recoveryKey2 };
}
async function unlockWithPassword(vault, password) {
  assertVault(vault);
  try {
    const key = await passwordKey(password, decode2(vault.password.salt, 16, 64), vault.kdf);
    return await keysFromDek(vault, await unwrap(vault.password, key, context("password", vault.keyId)));
  } catch (error) {
    if (error instanceof CardVaultError && error.code === "invalid") throw error;
    throw new CardVaultError("unreadable", "Incorrect master password.", { cause: error });
  }
}
async function unlockWithRecovery2(vault, phrase) {
  assertVault(vault);
  try {
    const key = await phraseKey(phrase, decode2(vault.recovery.salt, 32));
    const recoveryKey2 = await unwrap(vault.recovery, key, RECOVERY_CONTEXT);
    const dek = await unwrap(vault.recovery.dek, recoveryKey2, context("recovery-dek", vault.keyId));
    await verifyKeys(vault, { dek });
    return { dek, recoveryKey: recoveryKey2 };
  } catch (error) {
    if (error instanceof CardVaultError && error.code === "invalid") throw error;
    throw new CardVaultError("unreadable", "That recovery phrase does not open this vault.", { cause: error });
  }
}
async function unlockWithPasskey2(vault, credentialId, output) {
  assertVault(vault);
  const slot = vault.passkeys.find((entry) => entry.credentialId === credentialId);
  if (!slot) throw new CardVaultError("unreadable", "This passkey is not enrolled for the vault.");
  try {
    const key = await passkeyKey2(output, decode2(slot.salt, 32));
    return await keysFromDek(vault, await unwrap(slot, key, context("passkey", vault.keyId, `:${slot.credentialId}`)));
  } catch (error) {
    throw new CardVaultError("unreadable", "The passkey could not open the vault.", { cause: error });
  }
}
async function addPasskeySlot(vault, keys, credentialId, prfSalt, output) {
  assertVault(vault);
  await verifyKeys(vault, keys);
  if (!bytesOk(credentialId, 1, 1024) || !(prfSalt instanceof Uint8Array) || prfSalt.length !== 32) {
    throw new CardVaultError("input", "Invalid passkey.");
  }
  const salt = randomBytes3(32);
  const key = await passkeyKey2(output, salt);
  const slot = { credentialId, prfSalt: encode2(prfSalt), salt: encode2(salt), ...await wrap(keys.dek, key, context("passkey", vault.keyId, `:${credentialId}`)) };
  const next = { ...vault, passkeys: [...vault.passkeys.filter((entry) => entry.credentialId !== credentialId), slot] };
  assertVault(next);
  return next;
}
function removePasskeySlots(vault) {
  assertVault(vault);
  return { ...vault, passkeys: [] };
}
async function rewrapRecovery(vault, keys, phrase) {
  assertVault(vault);
  await verifyKeys(vault, keys);
  const next = { ...vault, recovery: { ...await recoverySlot(keys.recoveryKey, phrase), dek: vault.recovery.dek } };
  assertVault(next);
  return next;
}
async function rotateCardVault(vault, keys, newPassword, kdf = ARGON2_DEFAULTS) {
  assertVault(vault);
  await verifyKeys(vault, keys);
  const problem = passwordProblem(newPassword);
  if (problem) throw new CardVaultError("input", problem);
  const keyId = crypto.randomUUID();
  const dek = await newAesKey();
  const cards = [];
  for (const card of vault.cards) {
    const secret = await openPayload(vault, keys, card);
    cards.push(await sealCard(keyId, dek, card.id, card.summary, secret));
  }
  const slots = await buildKeySlots(keyId, dek, keys.recoveryKey, newPassword, { ...kdf });
  const { salt, iv, ciphertext } = vault.recovery;
  const next = { format: CARD_VAULT_FORMAT, version: CARD_VAULT_VERSION, keyId, kdf: { ...kdf }, password: slots.password, recovery: { salt, iv, ciphertext, dek: slots.recoveryDek }, recoveryKey: slots.recoveryKey, passkeys: [], cards };
  assertVault(next);
  return { vault: next, keys: { dek, recoveryKey: keys.recoveryKey } };
}
async function sealCard(keyId, dek, id, summary, secret) {
  const bytes = encoder2.encode(JSON.stringify(SECRET_FIELDS.map((name) => secret[name])));
  try {
    return { id, summary: { ...summary }, payload: await encrypt2(dek, bytes, summaryAad(keyId, id, summary)) };
  } finally {
    bytes.fill(0);
  }
}
async function openPayload(vault, keys, card) {
  const bytes = await decrypt2(keys.dek, card.payload, summaryAad(vault.keyId, card.id, card.summary));
  try {
    const values = JSON.parse(decoder2.decode(bytes));
    if (!Array.isArray(values) || values.length !== SECRET_FIELDS.length && values.length !== LEGACY_SECRET_LENGTH) throw new CardVaultError("invalid", "Invalid card payload.");
    const secret = Object.fromEntries(SECRET_FIELDS.map((name, index) => [name, values[index]]));
    if (typeof secret.cvv !== "string") secret.cvv = "";
    return secret;
  } finally {
    bytes.fill(0);
  }
}
async function putCard(vault, keys, input, id = null) {
  assertVault(vault);
  await verifyKeys(vault, keys);
  const existing = id ? vault.cards.find((card) => card.id === id) : null;
  if (id && !existing) throw new CardVaultError("missing", "That card no longer exists.");
  if (!id && vault.cards.length >= MAX_CARDS) throw new CardVaultError("input", `The vault holds at most ${MAX_CARDS} cards.`);
  const previous = existing ? { summary: existing.summary, secret: await openPayload(vault, keys, existing) } : null;
  const { summary, secret } = normalizeCard(input, previous);
  const cardId = id || crypto.randomUUID();
  const sealed = await sealCard(vault.keyId, keys.dek, cardId, summary, secret);
  const cards = existing ? vault.cards.map((card) => card.id === id ? sealed : card) : [...vault.cards, sealed];
  const next = { ...vault, cards };
  assertVault(next);
  return next;
}
async function readCard(vault, keys, id) {
  assertVault(vault);
  const card = vault.cards.find((entry) => entry.id === id);
  if (!card) throw new CardVaultError("missing", "That card no longer exists.");
  return { id, summary: { ...card.summary }, secret: await openPayload(vault, keys, card) };
}
function deleteCard(vault, id) {
  assertVault(vault);
  if (!vault.cards.some((card) => card.id === id)) throw new CardVaultError("missing", "That card no longer exists.");
  return { ...vault, cards: vault.cards.filter((card) => card.id !== id) };
}
function cardSummaries(vault) {
  if (!vault) return [];
  assertVault(vault);
  return vault.cards.map((card) => ({ id: card.id, ...card.summary }));
}

// card-vault-session.mjs
var VAULT_IDLE_MS = 2 * 60 * 1e3;
var REVEAL_MS = 15 * 1e3;
var CardVaultSession = class {
  #keys = null;
  #timer = null;
  #busy = false;
  #listeners = /* @__PURE__ */ new Set();
  constructor({
    getVault,
    saveVault,
    verifyPhrase,
    diaryCredentials = () => [],
    authenticate = null,
    encodeId = null,
    idleMs = VAULT_IDLE_MS,
    setTimer = (callback, ms) => setTimeout(callback, ms),
    clearTimer = (id) => clearTimeout(id)
  }) {
    Object.assign(this, { getVault, saveVault, verifyPhrase, diaryCredentials, authenticate, encodeId, idleMs, setTimer, clearTimer });
  }
  #vault() {
    const vault = this.getVault();
    if (vault === void 0 || vault === null) return null;
    if (!validCardVault(vault)) throw new CardVaultError("invalid", "The financial vault has an invalid or unsupported format.");
    return vault;
  }
  get unlocked() {
    return Boolean(this.#keys);
  }
  state() {
    let vault = null;
    let error = "";
    try {
      vault = this.#vault();
    } catch (failure) {
      error = failure.message;
    }
    return {
      exists: Boolean(vault),
      unlocked: Boolean(vault && this.#keys),
      cards: vault ? cardSummaries(vault) : [],
      passkeyEnrolled: Boolean(vault && vault.passkeys.length),
      passkeyAvailable: Boolean(this.authenticate && this.diaryCredentials().length),
      idleMs: this.idleMs,
      error
    };
  }
  onChange(listener) {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }
  #emit(reason) {
    const state = this.state();
    for (const listener of this.#listeners) {
      try {
        listener(state, reason);
      } catch {
      }
    }
  }
  touch() {
    if (!this.#keys) return;
    if (this.#timer !== null) this.clearTimer(this.#timer);
    this.#timer = this.setTimer(() => this.lock("idle"), this.idleMs);
  }
  lock(reason = "manual") {
    if (this.#timer !== null) this.clearTimer(this.#timer);
    this.#timer = null;
    const wasUnlocked = Boolean(this.#keys);
    this.#keys = null;
    if (wasUnlocked || reason === "manual") this.#emit(reason);
  }
  #unlock(keys) {
    this.#keys = keys;
    this.touch();
    this.#emit("unlocked");
  }
  async #run(operation) {
    if (this.#busy) throw new CardVaultError("busy", "Another vault operation is in progress.");
    this.#busy = true;
    try {
      return await operation();
    } finally {
      this.#busy = false;
    }
  }
  #requireUnlocked() {
    const vault = this.#vault();
    if (!vault) throw new CardVaultError("missing", "Set up the financial vault first.");
    if (!this.#keys) throw new CardVaultError("locked", "The financial vault is locked.");
    this.touch();
    return { vault, keys: this.#keys };
  }
  async #save(vault) {
    await this.saveVault(vault);
    this.#emit("saved");
  }
  setup(password, confirm, phrase) {
    return this.#run(async () => {
      if (this.#vault()) throw new CardVaultError("exists", "A financial vault already exists.");
      if (password !== confirm) throw new CardVaultError("input", "The passwords do not match.");
      const problem = passwordProblem(password);
      if (problem) throw new CardVaultError("input", problem);
      await this.verifyPhrase(phrase);
      const { vault, keys } = await createCardVault(password, phrase);
      await this.saveVault(vault);
      this.#unlock(keys);
    });
  }
  unlockPassword(password) {
    return this.#run(async () => {
      const vault = this.#vault();
      if (!vault) throw new CardVaultError("missing", "Set up the financial vault first.");
      this.#unlock(await unlockWithPassword(vault, password));
    });
  }
  async #passkeyKeys(vault) {
    if (!this.authenticate || !this.encodeId) throw new CardVaultError("unsupported", "Fingerprint unlock is not available here.");
    if (!vault.passkeys.length) throw new CardVaultError("no-passkey", "Fingerprint unlock is not set up for the vault.");
    const result = await this.authenticate(vault.passkeys.map((slot) => ({ credentialId: slot.credentialId, prfSalt: slot.prfSalt })));
    return unlockWithPasskey2(vault, this.encodeId(result.credentialId), result.output);
  }
  unlockPasskey() {
    return this.#run(async () => {
      const vault = this.#vault();
      if (!vault) throw new CardVaultError("missing", "Set up the financial vault first.");
      this.#unlock(await this.#passkeyKeys(vault));
    });
  }
  // Fresh proof of the user's presence, independent of the session keys.
  async #reauthenticate(vault, auth) {
    if (auth && typeof auth.password === "string") return unlockWithPassword(vault, auth.password);
    if (auth && auth.passkey === true) return this.#passkeyKeys(vault);
    throw new CardVaultError("reauth", "Confirm with your master password or fingerprint.");
  }
  reveal(id, auth) {
    return this.#run(async () => {
      const { vault } = this.#requireUnlocked();
      const keys = await this.#reauthenticate(vault, auth);
      if (!this.#keys) throw new CardVaultError("locked", "The financial vault is locked.");
      this.touch();
      return readCard(vault, keys, id);
    });
  }
  addCard(input) {
    return this.#run(async () => {
      const { vault, keys } = this.#requireUnlocked();
      await this.#save(await putCard(vault, keys, input));
    });
  }
  // Editing never returns stored secrets; a blank number keeps the stored one.
  // The UI pre-fills the form only through a re-authenticated reveal.
  updateCard(id, input) {
    return this.#run(async () => {
      const { vault, keys } = this.#requireUnlocked();
      await this.#save(await putCard(vault, keys, input, id));
    });
  }
  deleteCard(id, auth) {
    return this.#run(async () => {
      const { vault } = this.#requireUnlocked();
      await this.#reauthenticate(vault, auth);
      if (!this.#keys) throw new CardVaultError("locked", "The financial vault is locked.");
      await this.#save(deleteCard(vault, id));
    });
  }
  // A new unlock method needs the master password itself, not an unlocked
  // session or an existing passkey, so a borrowed session cannot add one.
  enrollPasskey(password) {
    return this.#run(async () => {
      const { vault } = this.#requireUnlocked();
      if (typeof password !== "string") throw new CardVaultError("reauth", "Confirm with your master password.");
      const keys = await unlockWithPassword(vault, password);
      if (!this.#keys) throw new CardVaultError("locked", "The financial vault is locked.");
      if (!this.authenticate || !this.encodeId) throw new CardVaultError("unsupported", "Fingerprint unlock is not available here.");
      const credentials = this.diaryCredentials();
      if (!credentials.length) throw new CardVaultError("no-passkey", "Add a passkey to your diary first (Security \u2192 Add passkey).");
      const salts = new Map(credentials.map((id) => [id, crypto.getRandomValues(new Uint8Array(32))]));
      const encodeSalt = (bytes) => btoa(String.fromCharCode(...bytes));
      const result = await this.authenticate(credentials.map((id) => ({ credentialId: id, prfSalt: encodeSalt(salts.get(id)) })));
      const credentialId = this.encodeId(result.credentialId);
      if (!salts.has(credentialId)) throw new CardVaultError("unreadable", "Use a passkey registered for this diary.");
      await this.#save(await addPasskeySlot(vault, keys, credentialId, salts.get(credentialId), result.output));
    });
  }
  removePasskeys() {
    return this.#run(async () => {
      const { vault } = this.#requireUnlocked();
      await this.#save(removePasskeySlots(vault));
    });
  }
  changePassword(current, next, confirm) {
    return this.#run(async () => {
      const { vault } = this.#requireUnlocked();
      if (next !== confirm) throw new CardVaultError("input", "The new passwords do not match.");
      const problem = passwordProblem(next);
      if (problem) throw new CardVaultError("input", problem);
      const keys = await unlockWithPassword(vault, current);
      const rotated = await rotateCardVault(vault, keys, next);
      await this.saveVault(rotated.vault);
      this.#unlock(rotated.keys);
    });
  }
  recover(phrase, next, confirm) {
    return this.#run(async () => {
      const vault = this.#vault();
      if (!vault) throw new CardVaultError("missing", "Set up the financial vault first.");
      if (next !== confirm) throw new CardVaultError("input", "The new passwords do not match.");
      const problem = passwordProblem(next);
      if (problem) throw new CardVaultError("input", problem);
      const keys = await unlockWithRecovery2(vault, phrase);
      const rotated = await rotateCardVault(vault, keys, next);
      await this.saveVault(rotated.vault);
      this.#unlock(rotated.keys);
    });
  }
  // Record transforms applied inside a diary key rotation (same snapshot).
  async diaryRotationTransform(records, { newPhrase = null, password = null } = {}) {
    const vault = records.cardVault;
    if (vault === void 0 || vault === null) return records;
    if (!validCardVault(vault)) throw new CardVaultError("invalid", "The financial vault has an invalid or unsupported format.");
    let next = removePasskeySlots(vault);
    if (newPhrase) {
      if (typeof password !== "string" || !password) {
        throw new CardVaultError("reauth", "Enter your Financial Vault master password to move it to the new recovery phrase.");
      }
      const keys = await unlockWithPassword(vault, password);
      next = await rewrapRecovery(next, keys, newPhrase);
    }
    return { ...records, cardVault: next };
  }
};
export {
  CARD_NETWORKS,
  CardVaultSession,
  MIN_PASSWORD_LENGTH,
  REVEAL_MS,
  VAULT_IDLE_MS,
  VaultSync,
  VaultSyncError,
  detectNetwork,
  generateRecoveryPhrase,
  passwordProblem,
  previousMonth,
  summarizeDashboard
};
/*! Bundled license information:

@scure/bip39/index.js:
  (*! scure-bip39 - MIT License (c) 2022 Patricio Palladino, Paul Miller (paulmillr.com) *)
*/
