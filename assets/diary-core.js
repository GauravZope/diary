/*! Third-party licenses: see THIRD_PARTY_LICENSES.txt */

// node_modules/@noble/hashes/utils.js
function isBytes(a) {
  return a instanceof Uint8Array || ArrayBuffer.isView(a) && a.constructor.name === "Uint8Array" && "BYTES_PER_ELEMENT" in a && a.BYTES_PER_ELEMENT === 1;
}
var atitle = (title) => title ? `"${title}" ` : "";
function anumber(n, title = "") {
  if (typeof n !== "number")
    throw new TypeError(atitle(title) + "expected number, got " + typeof n);
  if (!Number.isSafeInteger(n) || n < 0)
    throw new RangeError(atitle(title) + "expected integer >= 0, got " + n);
  return n;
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
function createView(arr) {
  return new DataView(arr.buffer, arr.byteOffset, arr.byteLength);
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
function setU64FromNum(view, byteOffset, n, isLE) {
  const h = fromNumH(n);
  const l = fromNumL(n);
  view.setUint32(byteOffset, isLE ? l : h, isLE);
  view.setUint32(byteOffset + 4, isLE ? h : l, isLE);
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
  constructor(blockLen, outputLen, padOffset, isLE) {
    anumber(blockLen, "blockLen");
    anumber(outputLen, "outputLen");
    anumber(padOffset, "padOffset");
    abool(isLE, "isLE");
    this.blockLen = blockLen;
    this.outputLen = outputLen;
    this.padOffset = padOffset;
    this.isLE = isLE;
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
    const { buffer, view, blockLen, isLE } = this;
    let { pos } = this;
    buffer[pos++] = 128;
    buffer.fill(0, pos);
    if (this.padOffset > blockLen - pos) {
      this.process(view, 0);
      buffer.fill(0);
    }
    setU64FromNum(view, blockLen - 8, this.length * 8, isLE);
    this.process(view, 0);
    this.roundClean();
    const len = this.outputLen;
    const outLen = len / 4;
    const state = this.get();
    if (len % 4 || outLen > state.length)
      throw new Error("invalid outputLen");
    for (let i = 0, p = 0; i < outLen; i++, p += 4) {
      const w = state[i];
      if (isLE) {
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
async function encrypt(key, bytes, context) {
  const iv = randomBytes2(12);
  const ciphertext = await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: context }, key, bytes);
  return { iv: encode(iv), ciphertext: encode(new Uint8Array(ciphertext)) };
}
async function decrypt(key, value, context) {
  if (!value || typeof value !== "object") throw new Error("Invalid encrypted vault field.");
  return new Uint8Array(await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: decode(value.iv, 12), additionalData: context },
    key,
    decode(value.ciphertext)
  ));
}
function validateEnvelope(envelope) {
  if (!envelope || envelope.version !== 1 || !envelope.data || !envelope.recovery || !Array.isArray(envelope.passkeys)) {
    throw new Error("Unsupported or invalid vault format.");
  }
}
async function wrapKey(vaultKey, wrappingKey, context) {
  const raw = new Uint8Array(await crypto.subtle.exportKey("raw", vaultKey));
  try {
    return await encrypt(wrappingKey, raw, context);
  } finally {
    raw.fill(0);
  }
}
async function unwrapKey(wrapped, wrappingKey, context) {
  const raw = await decrypt(wrappingKey, wrapped, context);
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
async function inspect(drive, key, files, known = /* @__PURE__ */ new Map(), generation) {
  if (!files.length) throw new VaultSyncError("empty", "No diary snapshots were found.");
  const nodes = /* @__PURE__ */ new Map();
  const driveIds = /* @__PURE__ */ new Set();
  for (const file of files) {
    if (driveIds.has(file.id)) throw new VaultSyncError("invalid", "Drive returned duplicate snapshot files.");
    driveIds.add(file.id);
    const envelope = known.has(file.id) ? known.get(file.id) : await drive.read(file.id);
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
    await vault.cleanup();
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
    const known = /* @__PURE__ */ new Map();
    for (const file of files) known.set(file.id, await drive.read(file.id));
    const slots = /* @__PURE__ */ new Map();
    for (const envelope of known.values()) {
      if (!validEnvelope(envelope)) throw new VaultSyncError("invalid", "A diary snapshot has an invalid format.");
      for (const slot of envelope.passkeys) if (!slots.has(slot.credentialId)) slots.set(slot.credentialId, slot.prfSalt);
    }
    if (!slots.size) throw new VaultSyncError("no-passkey", "No passkey is registered for this diary. Unlock with your recovery phrase.");
    const result = await authenticate([...slots].map(([credentialId, prfSalt]) => ({ credentialId, prfSalt })));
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
    await vault.cleanup();
    return vault;
  }
  async addPasskey(credentialId, prfSalt, prfOutput) {
    if (!this.key) throw new VaultSyncError("locked", "The diary is locked.");
    const key = this.key;
    return this.commit(this.head.document.records, (envelope) => addPasskey(envelope, key, credentialId, prfSalt, prfOutput));
  }
  async removePasskeys(phrase) {
    if (!this.key) throw new VaultSyncError("locked", "The diary is locked.");
    await verifyRecovery(this.head.envelope, phrase);
    return this.rotate(phrase);
  }
  async changeRecoveryPhrase(newPhrase) {
    return this.rotate(newPhrase);
  }
  // Re-encrypts the latest records under a new vault key as a new root snapshot,
  // then deletes every older-generation snapshot. Unlocking only reads the newest
  // generation, so earlier phrases and passkeys stop working even before cleanup ends.
  async rotate(phrase) {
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
      const document = { schema: 1, id: crypto.randomUUID(), parentId: null, generation: next, rotatedFrom: previous.document.id, records: recordsCopy(previous.document.records) };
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
export {
  VaultSync,
  VaultSyncError,
  generateRecoveryPhrase,
  previousMonth,
  summarizeDashboard
};
/*! Bundled license information:

@scure/bip39/index.js:
  (*! scure-bip39 - MIT License (c) 2022 Patricio Palladino, Paul Miller (paulmillr.com) *)
*/
