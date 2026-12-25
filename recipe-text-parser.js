// Turns pasted recipe text (YouTube descriptions, blogs, chat messages) into
// draft form fields. Runs entirely on the device; results are a best guess
// that the user reviews before saving.
(() => {
  const FRACTIONS = { '¼': 0.25, '½': 0.5, '¾': 0.75, '⅓': 1 / 3, '⅔': 2 / 3, '⅛': 0.125 };
  const UNIT_ALIASES = {
    g: ['g', 'gm', 'gms', 'gr', 'gram', 'grams', 'gramme', 'grammes'],
    kg: ['kg', 'kgs', 'kilo', 'kilos', 'kilogram', 'kilograms'],
    ml: ['ml', 'mls', 'millilitre', 'millilitres', 'milliliter', 'milliliters'],
    l: ['l', 'ltr', 'ltrs', 'litre', 'litres', 'liter', 'liters'],
    cup: ['cup', 'cups', 'katori', 'katoris'],
    tbsp: ['tbsp', 'tbsps', 'tbs', 'tbl', 'tablespoon', 'tablespoons'],
    tsp: ['tsp', 'tsps', 'teaspoon', 'teaspoons'],
    pcs: ['pc', 'pcs', 'piece', 'pieces', 'no', 'nos', 'number', 'numbers'],
    pinch: ['pinch', 'pinches']
  };
  const UNIT_LOOKUP = new Map(Object.entries(UNIT_ALIASES).flatMap(([unit, aliases]) => aliases.map(alias => [alias, unit])));
  const UNIT_PATTERN = [...UNIT_LOOKUP.keys()].sort((a, b) => b.length - a.length).join('|');
  const NUMBER = String.raw`(?:\d+\s+\d+\/\d+|\d+\/\d+|\d+(?:\.\d+)?\s*[¼½¾⅓⅔⅛]?|[¼½¾⅓⅔⅛])`;
  const QTY = String.raw`(${NUMBER})(?:\s*(?:-|–|to)\s*${NUMBER})?`;
  const LEADING = new RegExp(String.raw`^${QTY}\s*(?:(${UNIT_PATTERN})\.?(?![a-z]))?\s*(?:of\s+)?(.*)$`, 'i');
  const TRAILING = new RegExp(String.raw`^(.*?)[\s,:\-–(]+${QTY}\s*(?:(${UNIT_PATTERN})\.?(?![a-z]))?\s*\)?$`, 'i');
  const TO_TASTE = /[\s,(:\-–]*\b(?:to taste|as needed|as required|as per taste|as per requirement|according to taste)\b\)?/i;

  const BULLET = /^\s*(?:[-*•●▪◦➤►▶✓✔☑️✅🔸🔹]+|\d+\s*[.)]\s+)\s*/u;
  const NOISE = /\b(?:subscribe|instagram|facebook|twitter|pinterest|follow (?:us|me)|like,? share|share (?:this|with)|comment below|business (?:enquir|inquir)|e-?mail|whatsapp channel|background music|music credit|watch (?:more|next)|click the bell|turn on notifications|affiliate)\b/i;
  const TIMESTAMP = /^\(?\d{1,2}:\d{2}(?::\d{2})?\)?\s/;
  const URL_PATTERN = /https?:\/\/\S+/i;
  const DECORATION = /[^\p{L}\p{M}\p{N}\s&'/]/gu;
  const HEADING_DECORATION = /[^\p{L}\p{M}\p{N}\s&'/()]/gu;
  const ITEM_LIMIT = 120;
  // Markdown escapes such as "1\\." or "\\-" appear when text is copied from some editors.
  const unescapeMarkdown = line => line.replace(/\\([\\.\-*_#()[\]!+`>|])/g, '$1');
  const SEPARATOR = /^[\s\-_=*~•.]{5,}$/;

  const HEADERS = [
    ['ingredients', /^(?:ingredients?(?: list| required| needed)?|what you(?:'ll| will) need|you will need|things you need|सामग्री|साहित्य)$/],
    ['steps', /^(?:method(?: of preparation)?|instructions?|directions?|steps?|preparation|procedure|how to (?:make|prepare|cook)(?: it)?|cooking (?:instructions|method)|recipe steps|विधि|कृती)$/],
    ['notes', /^(?:notes?|tips?(?: (?:&|and) (?:tricks|notes))?|chef'?s? (?:tips?|notes?)|serving suggestions?|variations?)$/]
  ];
  const NON_VEG = /\b(?:chicken|mutton|lamb|goat|fish|prawns?|shrimps?|beef|pork|keema|kheema|crabs?|squid|bacon|ham|salami|sausages?|anchov(?:y|ies)|tuna|salmon|surmai|pomfret|bangda|gelatine?|meat)\b/i;
  const EGG = /\beggs?\b/i;
  const CATEGORY_WORDS = [
    ['Drinks', /\b(?:chai|tea|coffee|lassi|juice|smoothie|shake|milkshake|sharbat|sherbet|mocktail|buttermilk|chaas|chhaas|lemonade|nimbu pani|thandai|kadha)\b/i],
    ['Sweets & desserts', /\b(?:halwa|kheer|ladoo|laddu|laddoo|barfi|burfi|cake|cookies?|dessert|payasam|jamun|rasgulla|rasmalai|sweet|pudding|brownies?|ice ?cream|shrikhand|modak|sheera|peda|jalebi|mithai|custard)\b/i],
    ['Breakfast', /\b(?:poha|upma|idli|dosa|paratha|thepla|cheela|chilla|uttapam|oats|pancakes?|omelette|omelet|bhurji|appe|paniyaram|misal|sabudana khichdi)\b/i],
    ['Snacks', /\b(?:pakora|pakoda|bhajiy?a|samosa|vada|wada|chaat|tikki|cutlets?|dhokla|kachori|chips|fries|momos?|sandwich|bhel|sev puri|pani ?puri|nachos|rolls?|frankie)\b/i],
    ['Sides & chutneys', /\b(?:chutney|raita|pickle|achaar|achar|salad|dip|sauce|thecha|koshimbir|kachumber)\b/i]
  ];

  const toNumber = text => {
    const clean = text.trim();
    const mixed = clean.match(/^(\d+)\s+(\d+)\/(\d+)$/);
    if (mixed) return Number(mixed[1]) + Number(mixed[2]) / Number(mixed[3]);
    const fraction = clean.match(/^(\d+)\/(\d+)$/);
    if (fraction) return Number(fraction[2]) ? Number(fraction[1]) / Number(fraction[2]) : NaN;
    const vulgar = clean.match(/^(\d+(?:\.\d+)?)?\s*([¼½¾⅓⅔⅛])$/);
    if (vulgar) return Number(vulgar[1] || 0) + FRACTIONS[vulgar[2]];
    return Number(clean);
  };
  const tidyQty = value => (Number.isFinite(value) && value > 0 && value <= 100000 ? Math.round(value * 1000) / 1000 : null);
  const capitalise = text => text.charAt(0).toUpperCase() + text.slice(1);
  const tidyItem = text => capitalise(text.replace(/^[\s,:\-–]+|[\s,:\-–]+$/g, '').replace(/\s{2,}/g, ' ')).slice(0, ITEM_LIMIT);

  function parseMinutes(text) {
    let minutes = 0;
    let found = false;
    for (const match of text.matchAll(/(\d+(?:\.\d+)?)\s*(h|hrs?|hours?|m|mins?|minutes?)\b/gi)) {
      found = true;
      minutes += Number(match[1]) * (/^h/i.test(match[2]) ? 60 : 1);
    }
    if (!found) {
      const bare = text.match(/^\s*(\d+)\s*$/);
      if (bare) return Number(bare[1]);
      return null;
    }
    return minutes <= 1440 ? Math.round(minutes) : null;
  }

  // "Onions: 3 large, sliced" or "Salt (नमक): To taste" style lines, where the name comes first.
  const COUNT_NOUN = /^(cloves?|pods?|leaves|sticks?|sprigs?|strands?|slices?|cubes?|fillets?|stalks?)\b\s*/i;
  const AMOUNT_WORDS = /^(?:a|an|one|few|some|little|small|large|big|medium|generous|handful|splash|dash|drizzle|juice of|minimal|to taste|as (?:needed|required|per)|according|for (?:frying|garnish|greasing))\b/i;
  const withNote = (name, note) => {
    const extra = note.replace(/^[\s,;:\-–]+|[\s,;:\-–]+$/g, '').replace(/^\((.*)\)$/, '$1').replace(/\s*\(([^()]*)\)/g, ', $1').replace(/(?:\s*,){2,}/g, ',').trim();
    if (!extra) return tidyItem(name);
    const lowered = /^\p{Lu}(?:\p{Ll}|\s)/u.test(extra) ? extra.charAt(0).toLowerCase() + extra.slice(1) : extra;
    return tidyItem(/\)$/.test(name) ? `${name.slice(0, -1)}, ${lowered})` : `${name} (${lowered})`);
  };
  const RANGE_REST = new RegExp(String.raw`^\s*(?:-|–|to)\s*(${NUMBER})\s*(?:(${UNIT_PATTERN})\.?(?![a-z]))?\s*`, 'i');
  const AMOUNT = new RegExp(String.raw`^(${NUMBER})(?:\s*(?:-|–|to)\s*(${NUMBER}))?\s*(?:(${UNIT_PATTERN})\.?(?![a-z]))?\s*(.*)$`, 'i');
  function parseNamedAmount(name, amount) {
    if (/^\d+(?:\.\d+)?\s*-?\s*(?:inch|cm)\b/i.test(amount)) return { qty: null, unit: '', item: withNote(name, amount) };
    if (/^(?:to taste|as per taste|according to taste)\b/i.test(amount)) return { qty: null, unit: 'to taste', item: withNote(name, amount.replace(TO_TASTE, '')) };
    if (/^as (?:needed|required|per requirement)\b/i.test(amount)) return { qty: null, unit: 'as needed', item: withNote(name, amount.replace(TO_TASTE, '')) };
    if (/^a\s+pinch\b/i.test(amount)) return { qty: 1, unit: 'pinch', item: withNote(name, amount.replace(/^a\s+pinch\s*(?:of\s+)?/i, '')) };
    const match = amount.match(AMOUNT);
    if (!match || tidyQty(toNumber(match[1])) === null) return { qty: null, unit: '', item: withNote(name, amount) };
    let [, low, high, unit, rest] = match;
    unit = unit ? UNIT_LOOKUP.get(unit.toLowerCase()) : '';
    const range = !high && rest.match(RANGE_REST);
    let upTo = high ? `up to ${high.trim()}${unit ? ` ${unit}` : ''}` : '';
    if (range) { upTo = `up to ${range[1].trim()}${range[2] ? ` ${UNIT_LOOKUP.get(range[2].toLowerCase())}` : ''}`; rest = rest.slice(range[0].length); }
    const noun = !unit && rest.match(COUNT_NOUN);
    if (noun) { name = name.replace(/^([^(]*?)\s*(\(.*)?$/, (all, base, rest) => `${base} ${noun[1].toLowerCase()}${rest ? ` ${rest}` : ''}`); rest = rest.slice(noun[0].length); }
    return { qty: tidyQty(toNumber(low)), unit, item: withNote(name, [upTo, rest].filter(Boolean).join(', ')) };
  }

  const namedAmount = line => {
    const named = line.replace(BULLET, '').trim().match(/^([^:]{2,60}?)\s*:\s*(.+)$/);
    if (!named || !(/^[\d¼½¾⅓⅔⅛]/.test(named[2]) || AMOUNT_WORDS.test(named[2]))) return null;
    // "Masala: 3 onions, 2 tomatoes" lists several ingredients rather than one amount.
    const parts = named[2].replace(/\([^()]*\)/g, '').split(',').slice(1);
    return parts.some(part => /^\s*[\d¼½¾⅓⅔⅛]/.test(part)) ? null : named;
  };

  function parseIngredient(rawLine) {
    let line = rawLine.replace(BULLET, '').trim();
    if (!line) return null;
    const named = namedAmount(line);
    if (named) return parseNamedAmount(named[1].trim(), named[2].trim());
    if (TO_TASTE.test(line)) {
      const item = tidyItem(line.replace(TO_TASTE, '').replace(/[\s\-–:]+$/, ''));
      return item ? { qty: null, unit: 'to taste', item } : null;
    }
    const pinch = line.match(/^(?:a\s+)?pinch\s+(?:of\s+)?(.+)$|^(.+?)[\s,:\-–(]+(?:a\s+)?pinch\)?$/i);
    if (pinch) return { qty: 1, unit: 'pinch', item: tidyItem(pinch[1] || pinch[2]) };
    const leading = line.match(LEADING);
    if (leading && leading[3]) {
      const qty = tidyQty(toNumber(leading[1]));
      if (qty !== null) return { qty, unit: leading[2] ? UNIT_LOOKUP.get(leading[2].toLowerCase()) : '', item: tidyItem(leading[3]) };
    }
    const trailing = line.match(TRAILING);
    if (trailing && trailing[1].trim()) {
      const qty = tidyQty(toNumber(trailing[2]));
      if (qty !== null) return { qty, unit: trailing[3] ? UNIT_LOOKUP.get(trailing[3].toLowerCase()) : '', item: tidyItem(trailing[1].replace(/\($/, '')) };
    }
    line = tidyItem(line);
    return line ? { qty: null, unit: '', item: line } : null;
  }

  const startsWithQuantity = line => {
    const stripped = line.replace(BULLET, '').trim();
    const match = stripped.match(LEADING);
    return Boolean(match && match[3] && tidyQty(toNumber(match[1])) !== null) || TO_TASTE.test(stripped);
  };
  const looksLikeStep = line => /^step\s*\d+/i.test(line) || line.replace(BULLET, '').length > 70 || /[.!]$/.test(line.trim()) && line.split(/\s+/).length > 6;
  const cleanStep = line => line.replace(/^\s*(?:step\s*\d+\s*[:.)\-–]?|\d+\s*[.)]|[-*•●▪◦➤►▶✓✔]+)\s*/iu, '').trim();

  // Sub-section headings such as "For marination:", "MASALA" or "Cook the curry:".
  const STAGE = /\b(?:marination|marinade|marinate|stock|broth|masala|gravy|curry|tadka|tempering|dough|filling|stuffing|batter|garnish(?:ing)?|assembl(?:y|ing)|layering|rice|sauce|base|paste|topping|frosting|syrup|dressing|chutney|dum|finishing|serving)\b/i;
  const STEP_VERB = /^(?:add|serve|mix|pour|stir|transfer|sprinkle|garnish with|top with|remove|put|keep|let|switch|turn)\b/i;
  const headingText = line => {
    const text = line.replace(BULLET, '').replace(/^step\s*\d+\s*[:.)\-–]\s*/i, '').replace(HEADING_DECORATION, ' ').replace(/\s+/g, ' ').trim()
      .replace(/^(?:ingredients?|method|instructions?|steps?|directions?)\s+for\s+/i, '')
      .replace(/^for\s+(?:the\s+)?/i, '').replace(/^the\s+/i, '').replace(/\(\s*\)/g, '').trim();
    const cased = text === text.toUpperCase() ? text.toLowerCase() : text;
    return cased ? capitalise(cased).slice(0, 40) : '';
  };
  function isSubHeading(line, section) {
    const bare = line.replace(BULLET, '').replace(/[*_~]+/g, '').trim();
    if (!bare || bare.length > 50 || /\d/.test(bare) || startsWithQuantity(bare)) return false;
    const words = bare.replace(/:$/, '').split(/\s+/).length;
    if (words > 6) return false;
    if (/:$/.test(bare)) return true;
    if (/^for\s+(?:the\s+)?\p{L}/iu.test(bare) && words <= 4) return true;
    if (/\p{L}{3}/u.test(bare) && bare === bare.toUpperCase() && words <= 4) return true;
    return section === 'steps' && words <= 4 && !/[.!?,]$/.test(bare) && STAGE.test(bare) && !STEP_VERB.test(bare);
  }
  const NUMBERED = /^\s*\d+\s*[.)]\s+/;
  const SYMBOL_BULLET = /^\s*[-*•●▪◦➤►▶✓✔☑️✅🔸🔹]+\s*/u;
  // "Step 2: Make the base gravy" is a stage title; "Step 2: Heat oil in a pan." is a step.
  const isStepTitle = line => {
    const match = line.match(/^\s*step\s*\d+\s*[:.)\-–]\s*(.+)$/i);
    return Boolean(match && match[1].split(/\s+/).length <= 8 && !/[.!?]$/.test(match[1]) && match[1].length <= 60);
  };
  // "1. Quick marination" followed by bulleted items is a section title, not an ingredient.
  const isNumberedTitle = (line, next) => {
    if (!NUMBERED.test(line) || !next || NUMBERED.test(next) || /^step\s*\d+/i.test(next)) return false;
    const rest = line.replace(NUMBERED, '').trim();
    return rest.length <= 60 && rest.split(/\s+/).length <= 8 && !/[.!?:,]$/.test(rest) && !/\d/.test(rest) && !/^[^(]*:/.test(rest);
  };
  const addHeading = (list, line) => { const heading = headingText(line); if (heading) list.push({ heading }); };
  const isHeading = entry => Boolean(entry && typeof entry === 'object' && 'heading' in entry);
  const dropEmptyHeadings = (list, keepLastAs) => list.flatMap((entry, index) => {
    if (!isHeading(entry)) return [entry];
    const next = list[index + 1];
    if (next === undefined) return keepLastAs ? [keepLastAs(entry.heading)] : [];
    return isHeading(next) ? [] : [entry];
  });

  function headerOf(line) {
    const normal = line.toLowerCase().replace(DECORATION, ' ').replace(/\s+/g, ' ').trim();
    for (const [section, pattern] of HEADERS) {
      if (pattern.test(normal)) return { section, rest: '' };
    }
    const scoped = normal.match(/^(ingredients?|method|instructions?|steps?|directions?) for (?:the )?(.{2,40})$/);
    if (scoped) return { section: /^ingredient/.test(scoped[1]) ? 'ingredients' : 'steps', rest: '', heading: scoped[2] };
    const inline = line.match(/^\s*([^:]{3,40}):\s*(.+)$/);
    if (inline) {
      const label = inline[1].toLowerCase().replace(DECORATION, ' ').replace(/\s+/g, ' ').trim();
      for (const [section, pattern] of HEADERS) if (pattern.test(label)) return { section, rest: inline[2] };
    }
    return null;
  }

  function cleanTitle(line) {
    let title = line.split(/\s[|｜]\s|\s[-–]\s(?=.*\b(?:recipe|style|easy|quick)\b)/i)[0];
    title = title.replace(DECORATION, ' ')
      .replace(/^\s*(?:(?:how to (?:make|prepare|cook)|easy|quick|simple|perfect|best|the)\s*(?:&|and|\+)?\s+)+/i, '')
      .replace(/\s+(?:recipe|at home|in (?:pressure )?cooker|restaurant style|step by step)\b.*$/i, '')
      .replace(/\s{2,}/g, ' ').trim();
    return title ? capitalise(title).slice(0, 80) : '';
  }

  function splitParagraph(text) {
    return text.split(/(?<=[.!?])\s+(?=[A-Z0-9\u0900-\u097F])/).map(step => step.trim()).filter(Boolean);
  }

  function parseRecipeText(input) {
    const text = String(input ?? '').replace(/\r\n?/g, '\n').slice(0, 20000);
    const result = { name: '', category: '', cuisine: '', servings: null, prep: null, cook: null, diet: 'veg', ingredients: [], steps: [], notes: '', tags: [], source: '' };
    let total = null;
    let section = null;
    const notes = [];
    const unsorted = [];
    const tags = new Set();

    const chunks = splitRecipes(text);
    result.otherRecipes = chunks.length - 1;
    const lines = chunks[0].flatMap(line => (/\|/.test(line) && /\b(?:prep|cook|total|serv|yield)/i.test(line) ? line.split(/\s*[|｜]\s*/) : [line]))
      .map(line => line.trim()).filter(Boolean);
    let openStep = false;

    for (let index = 0; index < lines.length; index += 1) {
      let line = lines[index];
      const next = lines[index + 1];
      if (TIMESTAMP.test(line) || NOISE.test(line)) continue;
      const url = line.match(URL_PATTERN);
      if (url) {
        if (!result.source) result.source = url[0].replace(/[),.]+$/, '').slice(0, 120);
        line = line.replace(URL_PATTERN, '').trim();
        if (!line || /[:\-–]$/.test(line) || line.split(/\s+/).length <= 4) continue;
      }
      for (const tag of line.matchAll(/(?:^|\s)#([\p{L}\p{N}_]{2,30})/gu)) tags.add(tag[1].toLowerCase());
      if (/^(?:#[\p{L}\p{N}_]+\s*)+$/u.test(line)) continue;

      const meta = line.replace(BULLET, '');
      const metaMatch = meta.match(/^([a-z ]{3,30})\s*[:\-–]\s*(.+)$/i);
      const key = metaMatch ? metaMatch[1].trim().toLowerCase() : '';
      if (/^(?:recipe name|title|dish|name)$/.test(key)) { result.name = cleanTitle(metaMatch[2]); continue; }
      if (/^(?:prep(?:aration)? time|prep)$/.test(key)) { result.prep = parseMinutes(metaMatch[2]); continue; }
      if (/^(?:cook(?:ing)? time|cook)$/.test(key)) { result.cook = parseMinutes(metaMatch[2]); continue; }
      if (/^(?:total time|time|ready in)$/.test(key)) { total = parseMinutes(metaMatch[2]); continue; }
      if (/^cuisine$/.test(key)) { result.cuisine = tidyItem(metaMatch[2]).slice(0, 40); continue; }
      if (/^(?:course|category|meal type)$/.test(key)) { result.category = guessCategory(metaMatch[2]); continue; }
      if (/^(?:source|credit|recipe by|courtesy)$/.test(key)) { if (!result.source) result.source = tidyItem(metaMatch[2]).slice(0, 120); continue; }
      const servings = meta.match(/^(?:serves|servings?|serving size|yields?|makes|no\.? of servings)\s*[:\-–]?\s*(\d+)/i)
        || (meta.length < 40 && meta.match(/^(?:for\s+)?(\d+)\s*(?:servings|people|persons|members)\b/i));
      if (servings) { const count = Number(servings[1]); if (count >= 1 && count <= 50) result.servings = count; continue; }

      const header = headerOf(line);
      if (header) {
        section = header.section;
        if (header.heading) addHeading(section === 'ingredients' ? result.ingredients : result.steps, header.heading);
        if (!header.rest) continue;
        line = header.rest;
        if (section === 'ingredients' && line.includes(',') && !/\d+,\d/.test(line)) {
          for (const part of line.split(',')) { const item = parseIngredient(part); if (item) result.ingredients.push(item); }
          continue;
        }
      }

      if (section === 'ingredients') {
        if (isStepTitle(line)) { section = 'steps'; addHeading(result.steps, line); continue; }
        if (isSubHeading(line, section) || isNumberedTitle(line, next)) { addHeading(result.ingredients, line); continue; }
        if (namedAmount(line)) { result.ingredients.push(parseIngredient(line)); continue; }
        const grouped = line.match(/^\s*([^:\d]{3,40}):\s*(.+,.+)$/);
        if (grouped && !/\d+,\d/.test(grouped[2])) {
          addHeading(result.ingredients, grouped[1]);
          for (const part of grouped[2].split(',')) { const item = parseIngredient(part); if (item) result.ingredients.push(item); }
          continue;
        }
        if (looksLikeStep(line) && !startsWithQuantity(line)) { section = 'steps'; result.steps.push(...stepsFrom(line)); continue; }
        const item = parseIngredient(line);
        if (item) result.ingredients.push(item);
      } else if (section === 'steps') {
        const last = result.steps.length - 1;
        if (openStep && SYMBOL_BULLET.test(line) && typeof result.steps[last] === 'string') {
          result.steps[last] = `${result.steps[last]} • ${line.replace(SYMBOL_BULLET, '').trim()}`;
          continue;
        }
        openStep = false;
        if (isStepTitle(line) || isSubHeading(line, section) || isNumberedTitle(line, next)) addHeading(result.steps, line);
        else {
          const added = stepsFrom(line);
          result.steps.push(...added);
          openStep = /:$/.test(added[added.length - 1] || '');
        }
      } else if (section === 'notes') {
        notes.push(line.replace(BULLET, ''));
      } else {
        unsorted.push(line);
      }
    }

    for (const line of unsorted) {
      if (!result.name && !startsWithQuantity(line) && line.length <= 100 && !/[.!?]$/.test(line)) { result.name = cleanTitle(line); continue; }
      if (section) {
        if (!BULLET.test(line) && line.length >= 30 && /[.!]$/.test(line) && line.split(/\s+/).length >= 6) notes.unshift(line);
        continue;
      }
      if (startsWithQuantity(line) && line.length <= 80) { const item = parseIngredient(line); if (item) result.ingredients.push(item); }
      else if (/^\s*(?:step\s*\d+|\d+\s*[.)])/i.test(line) || looksLikeStep(line)) result.steps.push(...stepsFrom(line));
    }

    if (result.prep === null && result.cook === null && total !== null) result.cook = total;
    result.ingredients = dropEmptyHeadings(result.ingredients.filter(item => isHeading(item) || item.item).slice(0, 80));
    result.steps = dropEmptyHeadings(result.steps.filter(Boolean).slice(0, 80), heading => heading);
    result.notes = notes.join('\n').slice(0, 2000);
    result.tags = [...tags].slice(0, 12);
    const everything = [result.name, ...result.ingredients.filter(item => !isHeading(item)).map(item => item.item)].join(' ');
    result.diet = NON_VEG.test(everything) ? 'nonveg' : EGG.test(everything) ? 'egg' : 'veg';
    if (!result.category) result.category = guessCategory(result.name);
    return result;
  }

  function stepsFrom(line) {
    const step = cleanStep(line);
    if (!step) return [];
    return step.length > 220 && !BULLET.test(line) && !/^\s*step\s*\d+/i.test(line) ? splitParagraph(step) : [step];
  }

  // Several recipes pasted together, separated by a line of dashes: only the first is imported.
  function splitRecipes(text) {
    const chunks = [[]];
    for (const raw of text.split('\n')) {
      const line = unescapeMarkdown(raw.trim());
      if (SEPARATOR.test(line) && line.replace(/\s/g, '').length >= 5) { if (chunks[chunks.length - 1].some(Boolean)) chunks.push([]); continue; }
      chunks[chunks.length - 1].push(line);
    }
    const filled = chunks.filter(chunk => chunk.some(line => line.trim()));
    return filled.length ? filled : [[]];
  }

  function guessCategory(text) {
    const match = CATEGORY_WORDS.find(([, pattern]) => pattern.test(text));
    if (match) return match[0];
    if (/\b(?:main|lunch|dinner|curry|sabzi|sabji|biryani|pulao|rice|dal|chicken|mutton|fish|paneer|rassa|sukka|sukkha|kalvan|korma|kurma|kofta)\b/i.test(text)) return 'Main course';
    if (/\bbreakfast\b/i.test(text)) return 'Breakfast';
    if (/\bsnacks?\b|starter|appetizer/i.test(text)) return 'Snacks';
    if (/\bdrinks?\b|beverage/i.test(text)) return 'Drinks';
    return '';
  }

  globalThis.RecipeTextParser = Object.freeze({ parseRecipeText, parseIngredient, parseMinutes });
})();
