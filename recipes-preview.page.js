// Recipes design preview: in-memory sample data only, lost on refresh.
// All user text is rendered with textContent, never as HTML.
(() => {
  const $ = id => document.getElementById(id);
  const CATEGORIES = ['Breakfast', 'Main course', 'Snacks', 'Sweets & desserts', 'Drinks', 'Sides & chutneys'];
  const DIETS = { veg: 'Vegetarian', egg: 'Contains egg', nonveg: 'Non-vegetarian', vegan: 'Vegan' };
  const UNITS = ['', 'g', 'kg', 'ml', 'l', 'cup', 'tbsp', 'tsp', 'pcs', 'pinch', 'to taste', 'as needed'];
  const EMOJIS = ['🍲', '🍛', '🍚', '🥘', '🍗', '🍳', '🥗', '🫓', '🥟', '🍜', '🧀', '🥕', '🥥', '🍰', '🍮', '☕', '🥤', '🍋'];

  const ing = (qty, unit, item) => ({ qty, unit, item });
  // Ingredients and steps may contain { heading } entries that start a section,
  // e.g. Marination, Stock, Masala. Numbering restarts under each heading.
  const heading = text => ({ heading: text });
  const isHeading = entry => Boolean(entry && typeof entry === 'object' && 'heading' in entry);
  const onlyItems = list => list.filter(entry => !isHeading(entry));
  const sectionsOf = list => list.reduce((sections, entry) => {
    if (isHeading(entry)) sections.push({ heading: entry.heading, items: [] });
    else sections[sections.length - 1].items.push(entry);
    return sections;
  }, [{ heading: '', items: [] }]).filter(section => section.items.length);
  const HEADING_LINE = /^([^.!?\d]{2,40}):$/;
  let nextId = 1;
  const make = recipe => ({ id: nextId++, favourite: false, rating: 0, photo: null, notes: '', tags: [], source: '', cost: null, ...recipe });

  const recipes = [
    make({ name: 'Kanda poha', rating: 5, emoji: '🍚', category: 'Breakfast', cuisine: 'Maharashtrian', diet: 'veg', servings: 2, prep: 10, cook: 10, cost: 60, favourite: true,
      ingredients: [ing(1.5, 'cup', 'Thick poha'), ing(1, 'pcs', 'Onion, finely chopped'), ing(1, 'tsp', 'Mustard seeds'), ing(8, 'pcs', 'Curry leaves'), ing(0.5, 'tsp', 'Turmeric'), ing(2, 'tbsp', 'Peanuts'), ing(null, 'to taste', 'Salt and sugar')],
      steps: ['Rinse the poha and drain; rest for 5 minutes.', 'Temper mustard seeds, curry leaves and peanuts in oil.', 'Add onion and cook until soft, then turmeric.', 'Fold in poha with salt and sugar; steam covered for 2 minutes.', 'Finish with lemon juice and coriander.'],
      notes: 'Sprinkle sev and grated coconut just before serving.', tags: ['quick', 'tiffin'], source: 'Aai' }),
    make({ name: 'Dal tadka', rating: 5, emoji: '🍲', category: 'Main course', cuisine: 'North Indian', diet: 'veg', servings: 4, prep: 10, cook: 30, cost: 120,
      ingredients: [ing(1, 'cup', 'Toor dal'), ing(1, 'pcs', 'Tomato, chopped'), ing(2, 'tbsp', 'Ghee'), ing(1, 'tsp', 'Jeera'), ing(4, 'pcs', 'Garlic cloves'), ing(0.5, 'tsp', 'Turmeric'), ing(null, 'to taste', 'Salt')],
      steps: ['Wash and soak the dal for 30 minutes.', 'Pressure cook with turmeric and salt for 3 whistles.', 'Heat ghee; add jeera, garlic and tomato.', 'Pour the tadka over the dal and simmer for 5 minutes.'],
      tags: ['everyday', 'comfort'] }),
    make({ name: 'Paneer butter masala', rating: 5, emoji: '🧀', category: 'Main course', cuisine: 'North Indian', diet: 'veg', servings: 4, prep: 15, cook: 30, cost: 320, favourite: true,
      ingredients: [ing(250, 'g', 'Paneer, cubed'), ing(3, 'pcs', 'Tomatoes'), ing(10, 'pcs', 'Cashews'), ing(2, 'tbsp', 'Butter'), ing(0.25, 'cup', 'Fresh cream'), ing(1, 'tsp', 'Kashmiri chilli powder')],
      steps: ['Blend tomatoes and soaked cashews into a smooth paste.', 'Cook the paste in butter until it leaves the sides.', 'Add spices, cream and paneer; simmer for 5 minutes.'],
      notes: 'A pinch of sugar balances sour tomatoes.', tags: ['guests', 'festive'] }),
    make({ name: 'Chicken dum biryani', rating: 4, emoji: '🍗', category: 'Main course', cuisine: 'Hyderabadi', diet: 'nonveg', servings: 6, prep: 45, cook: 60, cost: 650,
      ingredients: [heading('Marination'), ing(1, 'kg', 'Chicken'), ing(1, 'cup', 'Curd'), ing(2, 'tbsp', 'Biryani masala'), ing(null, 'to taste', 'Salt'),
        heading('Rice'), ing(3, 'cup', 'Basmati rice'), ing(4, 'pcs', 'Whole spices (bay leaf, cloves, cardamom)'),
        heading('Layering & dum'), ing(3, 'pcs', 'Onions, fried'), ing(1, 'pinch', 'Saffron in warm milk'), ing(2, 'tbsp', 'Ghee')],
      steps: [heading('Marination'), 'Mix chicken with curd, masala and salt.', 'Rest for at least 2 hours, ideally overnight.',
        heading('Rice'), 'Soak rice for 30 minutes.', 'Par-boil with whole spices until 70% done; drain.',
        heading('Layering & dum'), 'Layer chicken, rice, fried onions, ghee and saffron milk.', 'Seal and cook on dum for 25 minutes.'],
      tags: ['weekend', 'guests'], source: 'Cookbook' }),
    make({ name: 'Egg bhurji', rating: 0, emoji: '🍳', category: 'Breakfast', cuisine: 'Street style', diet: 'egg', servings: 2, prep: 5, cook: 10, cost: 70,
      ingredients: [ing(4, 'pcs', 'Eggs'), ing(1, 'pcs', 'Onion'), ing(1, 'pcs', 'Green chilli'), ing(0.5, 'tsp', 'Pav bhaji masala')],
      steps: ['Sauté onion and chilli.', 'Add masala, then the beaten eggs.', 'Scramble on low heat until just set.'], tags: ['quick'] }),
    make({ name: 'Masala chai', rating: 5, emoji: '☕', category: 'Drinks', cuisine: 'Indian', diet: 'veg', servings: 2, prep: 2, cook: 8, cost: 25, favourite: true,
      ingredients: [ing(1, 'cup', 'Water'), ing(1, 'cup', 'Milk'), ing(2, 'tsp', 'Tea leaves'), ing(1, 'pcs', 'Cardamom, crushed'), ing(0.5, 'tsp', 'Grated ginger'), ing(2, 'tsp', 'Sugar')],
      steps: ['Boil water with ginger and cardamom.', 'Add tea leaves and sugar; boil for 1 minute.', 'Add milk, bring to a rolling boil twice and strain.'],
      tags: ['daily'] }),
    make({ name: 'Gajar halwa', rating: 5, emoji: '🥕', category: 'Sweets & desserts', cuisine: 'Punjabi', diet: 'veg', servings: 6, prep: 20, cook: 60, cost: 280,
      ingredients: [ing(1, 'kg', 'Carrots, grated'), ing(1, 'l', 'Full-fat milk'), ing(0.75, 'cup', 'Sugar'), ing(3, 'tbsp', 'Ghee'), ing(2, 'tbsp', 'Chopped nuts')],
      steps: ['Cook carrots in milk until the milk evaporates.', 'Add sugar and cook until it thickens again.', 'Add ghee and nuts; roast for 5 minutes.'],
      notes: 'Best with red Delhi carrots in winter.', tags: ['festive', 'winter'] }),
    make({ name: 'Coconut chutney', rating: 4, emoji: '🥥', category: 'Sides & chutneys', cuisine: 'South Indian', diet: 'vegan', servings: 4, prep: 10, cook: 3, cost: 40,
      ingredients: [ing(1, 'cup', 'Fresh coconut'), ing(2, 'tbsp', 'Roasted chana dal'), ing(2, 'pcs', 'Green chillies'), ing(1, 'tsp', 'Mustard seeds')],
      steps: ['Grind coconut, chana dal and chillies with water.', 'Temper mustard seeds and curry leaves in oil and pour over.'], tags: ['idli', 'dosa'] })
  ];

  // ---- helpers --------------------------------------------------------------

  const el = (tag, attrs = {}, ...children) => {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(attrs)) {
      if (value === null || value === undefined || value === false) continue;
      if (key === 'class') node.className = value;
      else if (key === 'on') for (const [type, handler] of Object.entries(value)) node.addEventListener(type, handler);
      else node.setAttribute(key, value === true ? '' : value);
    }
    node.append(...children.flat().filter(child => child !== null && child !== undefined && child !== false));
    return node;
  };
  const toast = message => { $('toast').textContent = message; clearTimeout(toast.timer); toast.timer = setTimeout(() => { $('toast').textContent = ''; }, 2400); };
  const tileClass = recipe => `tile t${recipe.id % 6}`;
  const dietMark = diet => el('span', { class: `diet ${diet}`, role: 'img', 'aria-label': DIETS[diet], title: DIETS[diet] });
  const totalTime = recipe => (recipe.prep || 0) + (recipe.cook || 0);
  const formatMinutes = minutes => minutes >= 60 ? `${Math.floor(minutes / 60)} h${minutes % 60 ? ` ${minutes % 60} min` : ''}` : `${minutes} min`;
  const rating = recipe => recipe.rating || 0;
  const tile = (recipe, extra = '') => recipe.photo
    ? el('div', { class: `tile photo${extra}` }, el('img', { src: recipe.photo.url, alt: `Photo of ${recipe.name}` }))
    : el('div', { class: `${tileClass(recipe)}${extra}`, 'aria-hidden': 'true' }, recipe.emoji);
  const stars = value => {
    const rounded = Math.round(value);
    return el('span', { class: 'stars', role: 'img', 'aria-label': value ? `Rated ${value.toFixed(1)} out of 5` : 'Not rated yet' },
      '★'.repeat(rounded), el('span', { class: 'off' }, '★'.repeat(5 - rounded)));
  };
  const FRACTIONS = [[0.25, '¼'], [1 / 3, '⅓'], [0.5, '½'], [2 / 3, '⅔'], [0.75, '¾']];
  const formatQty = qty => {
    const whole = Math.floor(qty + 1e-9);
    const rest = qty - whole;
    if (rest < 0.05) return String(whole);
    const fraction = FRACTIONS.find(([value]) => Math.abs(rest - value) < 0.04);
    if (fraction) return `${whole || ''}${fraction[1]}`;
    return String(Math.round(qty * 10) / 10);
  };
  const ingredientText = (item, factor) => {
    const label = { 'to taste': 'To taste', 'as needed': 'As needed' }[item.unit];
    if (item.qty === null || label) return { qty: label || '', text: item.item };
    const qty = formatQty(item.qty * factor);
    return { qty: `${qty}${item.unit ? ` ${item.unit}` : ''}`, text: item.item };
  };

  // ---- list -----------------------------------------------------------------

  let category = '';
  const chips = $('chips');
  const renderChips = () => {
    chips.replaceChildren(...['', ...CATEGORIES].map(name => {
      const count = name ? recipes.filter(recipe => recipe.category === name).length : recipes.length;
      return el('button', { type: 'button', class: 'chip', 'aria-pressed': String(category === name), on: { click: () => { category = name; render(); } } }, `${name || 'All'} · ${count}`);
    }), el('button', { type: 'button', class: 'chip', 'aria-pressed': String(category === '♥'), on: { click: () => { category = category === '♥' ? '' : '♥'; render(); } } }, `♥ Favourites · ${recipes.filter(recipe => recipe.favourite).length}`));
  };

  const matches = (recipe, query) => !query || [recipe.name, recipe.cuisine, ...recipe.tags, ...onlyItems(recipe.ingredients).map(item => item.item)]
    .some(text => text && text.toLowerCase().includes(query));

  function visibleRecipes() {
    const query = $('search').value.trim().toLowerCase();
    const diet = $('diet-filter').value;
    const list = recipes.filter(recipe => (category === '♥' ? recipe.favourite : !category || recipe.category === category)
      && (!diet || recipe.diet === diet) && matches(recipe, query));
    const sorters = {
      added: (a, b) => b.id - a.id,
      name: (a, b) => a.name.localeCompare(b.name),
      quick: (a, b) => totalTime(a) - totalTime(b) || a.name.localeCompare(b.name),
      rating: (a, b) => rating(b) - rating(a) || a.name.localeCompare(b.name)
    };
    return list.sort(sorters[$('sort').value]);
  }

  function renderStats() {
    $('stat-total').textContent = recipes.length;
    $('stat-cats').textContent = `across ${new Set(recipes.map(recipe => recipe.category)).size} categories`;
    $('stat-fav').textContent = recipes.filter(recipe => recipe.favourite).length;
  }

  function recipeCard(recipe) {
    const perServing = recipe.cost ? Math.round(recipe.cost / recipe.servings) : null;
    const card = el('article', { class: 'recipe', tabindex: '0', role: 'button', 'aria-label': `Open ${recipe.name}`,
      on: { click: () => openDetail(recipe.id), keydown: event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); openDetail(recipe.id); } } } },
    tile(recipe),
    el('button', { type: 'button', class: 'fav', 'aria-pressed': String(recipe.favourite), 'aria-label': recipe.favourite ? `Remove ${recipe.name} from favourites` : `Add ${recipe.name} to favourites`,
      on: { click: event => { event.stopPropagation(); recipe.favourite = !recipe.favourite; render(); } } }, recipe.favourite ? '♥' : '♡'),
    el('div', { class: 'recipe-body' },
      el('div', { class: 'recipe-title' }, dietMark(recipe.diet), el('span', {}, recipe.name)),
      el('div', { class: 'recipe-meta' }, [recipe.category, recipe.cuisine].filter(Boolean).join(' · ')),
      el('div', { class: 'recipe-meta' }, `⏱ ${formatMinutes(totalTime(recipe))} · Serves ${recipe.servings}`),
      el('div', { class: 'recipe-foot' }, stars(rating(recipe)), el('span', {}, perServing ? `₹${perServing} / serving` : ''))));
    return card;
  }

  function render() {
    renderChips();
    renderStats();
    const list = visibleRecipes();
    $('recipe-grid').replaceChildren(...list.map(recipeCard));
    const filtered = $('search').value.trim() || $('diet-filter').value || category;
    $('result-note').textContent = filtered ? `${list.length} of ${recipes.length} recipes` : '';
    $('empty').hidden = list.length > 0;
    $('empty-title').textContent = recipes.length ? 'No matching recipes' : 'No recipes yet';
    $('empty-message').textContent = recipes.length ? 'Try another search, category or diet.' : 'Add your first recipe to start your collection.';
  }

  ['search', 'diet-filter', 'sort'].forEach(id => $(id).addEventListener('input', render));

  // ---- detail ---------------------------------------------------------------

  let detailId = null;
  let detailServings = 0;
  const find = id => recipes.find(recipe => recipe.id === id);

  function openDetail(id) {
    const recipe = find(id);
    detailId = id;
    detailServings = recipe.servings;
    renderDetail();
    if (!$('detail-dialog').open) $('detail-dialog').showModal();
  }

  // Pasted steps may carry sub-points ("… to char: • Green chillies first • …"); show them as a short list.
  const stepItem = step => {
    const [main, ...points] = step.split(' • ');
    return el('li', {}, points.length ? el('div', {}, el('span', {}, main), el('ul', { class: 'step-points' }, points.map(point => el('li', {}, point)))) : el('span', {}, step));
  };

  function renderDetail() {
    const recipe = find(detailId);
    if (!recipe) return;
    const factor = detailServings / recipe.servings;
    $('detail-title').replaceChildren(dietMark(recipe.diet), document.createTextNode(recipe.name));
    const perServing = recipe.cost ? Math.round(recipe.cost / recipe.servings) : null;
    const ingredients = sectionsOf(recipe.ingredients).map(section => [
      section.heading ? el('h4', { class: 'sub-heading' }, section.heading) : null,
      el('ol', { class: 'ingredients' }, section.items.map(item => {
        const { qty, text } = ingredientText(item, factor);
        return el('li', {}, el('label', {}, el('input', { type: 'checkbox' }), el('span', {}, qty ? el('span', { class: 'qty' }, `${qty} `) : null, text)));
      }))]);
    const method = sectionsOf(recipe.steps).map(section => [
      section.heading ? el('h4', { class: 'sub-heading' }, section.heading) : null,
      el('ol', { class: 'steps' }, section.items.map(stepItem))]);
    const scaler = el('span', { class: 'scaler' },
      el('button', { type: 'button', 'aria-label': 'Fewer servings', disabled: detailServings <= 1, on: { click: () => { detailServings -= 1; renderDetail(); } } }, '−'),
      el('span', { 'aria-live': 'polite' }, `Serves ${detailServings}`),
      el('button', { type: 'button', 'aria-label': 'More servings', disabled: detailServings >= 50, on: { click: () => { detailServings += 1; renderDetail(); } } }, '+'));
    $('detail-body').replaceChildren(
      recipe.photo ? el('img', { class: 'detail-photo', src: recipe.photo.url, alt: `Photo of ${recipe.name}` }) : null,
      el('div', { class: 'detail-hero' }, recipe.photo ? null : tile(recipe),
        el('div', {}, stars(rating(recipe)), el('p', {}, [recipe.category, recipe.cuisine, DIETS[recipe.diet]].filter(Boolean).join(' · ')),
          recipe.source ? el('p', {}, `Source: ${recipe.source}`) : null)),
      el('div', { class: 'facts' },
        el('div', { class: 'fact' }, el('b', {}, formatMinutes(recipe.prep || 0)), 'Prep'),
        el('div', { class: 'fact' }, el('b', {}, formatMinutes(recipe.cook || 0)), 'Cook'),
        el('div', { class: 'fact' }, el('b', {}, String(recipe.servings)), 'Serves'),
        el('div', { class: 'fact' }, el('b', {}, perServing ? `₹${perServing}` : '—'), 'Cost / serving')),
      el('div', { class: 'two' },
        el('section', { class: 'panel' }, el('h3', {}, el('span', {}, 'Ingredients'), scaler), ...ingredients.flat(),
          el('button', { type: 'button', class: 'btn small', style: 'margin-top:10px', on: { click: () => copyList(recipe, factor) } }, '⧉ Copy shopping list')),
        el('section', { class: 'panel' }, el('h3', {}, 'Method'),
          ...(method.length ? method.flat() : [el('p', { class: 'help' }, 'No steps added yet.')]),
          recipe.notes ? el('div', { class: 'note-box' }, el('b', {}, 'Tips & tweaks: '), recipe.notes) : null,
          recipe.tags.length ? el('div', { class: 'tags' }, recipe.tags.map(tag => el('span', { class: 'tag' }, `#${tag}`))) : null)),
      el('div', { class: 'detail-actions' },
        el('button', { type: 'button', class: 'btn danger', on: { click: () => confirmDelete(recipe) } }, 'Delete'),
        el('button', { type: 'button', class: 'btn', on: { click: () => { recipe.favourite = !recipe.favourite; render(); renderDetail(); } } }, recipe.favourite ? '♥ Favourite' : '♡ Add to favourites'),
        el('button', { type: 'button', class: 'btn primary', on: { click: () => openForm(recipe) } }, 'Edit recipe')));
  }

  async function copyList(recipe, factor) {
    const lines = sectionsOf(recipe.ingredients).flatMap(section => [
      ...(section.heading ? [`${section.heading}:`] : []),
      ...section.items.map(item => { const { qty, text } = ingredientText(item, factor); return `• ${qty ? `${qty} ` : ''}${text}`; })]);
    try {
      await navigator.clipboard.writeText(`${recipe.name} (serves ${Math.round(recipe.servings * factor)})\n${lines.join('\n')}`);
      toast('Shopping list copied.');
    } catch {
      toast('Copy is not available in this browser.');
    }
  }

  // ---- add / edit -----------------------------------------------------------

  let editingId = null;
  const form = $('recipe-form');
  $('f-category').replaceChildren(...CATEGORIES.map(name => el('option', { value: name }, name)));
  $('f-emoji').replaceChildren(...EMOJIS.map(emoji => el('option', { value: emoji }, emoji)));

  const removeRow = row => { row.remove(); if (!$('ing-rows').children.length) $('ing-rows').append(ingredientRow()); };
  // Swaps a row between ingredient and section heading in place, keeping its text.
  const switchRow = (row, next, field) => { row.replaceWith(next); next.querySelector(`[name=${field}]`).focus(); };
  // Drag handle: pointer drag (mouse and touch) or Arrow Up/Down when focused moves a row.
  const announce = text => { $('ing-status').textContent = text; };
  const rowLabel = row => (row.dataset.kind === 'heading'
    ? `Section ${row.querySelector('[name=heading]').value.trim() || 'heading'}`
    : row.querySelector('[name=item]').value.trim() || 'Ingredient');
  const positionText = row => { const rows = [...$('ing-rows').children]; return `${rowLabel(row)}, position ${rows.indexOf(row) + 1} of ${rows.length}.`; };
  function moveRow(row, direction) {
    const target = direction < 0 ? row.previousElementSibling : row.nextElementSibling;
    if (!target) return;
    if (direction < 0) target.before(row); else target.after(row);
    row.querySelector('.drag').focus();
    announce(`Moved ${positionText(row)}`);
  }
  function startDrag(event, row) {
    if (event.button > 0) return;
    event.preventDefault();
    const handle = event.currentTarget;
    const list = $('ing-rows');
    const scroller = row.closest('dialog');
    try { handle.setPointerCapture(event.pointerId); } catch { /* pointer already released */ }
    row.classList.add('dragging');
    let lastY = event.clientY;
    let frame = 0;
    const place = () => {
      const others = [...list.children].filter(other => other !== row);
      const before = others.find(other => { const box = other.getBoundingClientRect(); return lastY < box.top + box.height / 2; });
      if (before) { if (row.nextElementSibling !== before) before.before(row); } else if (list.lastElementChild !== row) list.append(row);
    };
    // Scroll the dialog while dragging near its top or bottom edge.
    const autoScroll = () => {
      const box = scroller.getBoundingClientRect();
      const edge = 60;
      const speed = lastY < box.top + edge ? -12 : lastY > box.bottom - edge ? 12 : 0;
      if (speed) { scroller.scrollTop += speed; place(); }
      frame = requestAnimationFrame(autoScroll);
    };
    frame = requestAnimationFrame(autoScroll);
    const move = moveEvent => { lastY = moveEvent.clientY; place(); };
    const end = () => {
      cancelAnimationFrame(frame);
      row.classList.remove('dragging');
      handle.removeEventListener('pointermove', move);
      handle.removeEventListener('pointerup', end);
      handle.removeEventListener('pointercancel', end);
      announce(`Moved ${positionText(row)}`);
    };
    handle.addEventListener('pointermove', move);
    handle.addEventListener('pointerup', end);
    handle.addEventListener('pointercancel', end);
  }
  function dragHandle(row) {
    return el('button', {
      type: 'button', class: 'drag', title: 'Drag to move, or use the arrow keys',
      'aria-label': 'Move row. Drag, or press Arrow Up or Arrow Down.',
      on: {
        pointerdown: event => startDrag(event, row),
        keydown: event => {
          if (event.key === 'ArrowUp' || event.key === 'ArrowDown') { event.preventDefault(); moveRow(row, event.key === 'ArrowUp' ? -1 : 1); }
        }
      }
    }, '⠿');
  }
  const typeButton = (label, onClick) => el('button', { type: 'button', class: 'type-toggle', title: label, 'aria-label': label, on: { click: onClick } });
  function ingredientRow(item = ing(null, '', '')) {
    if (isHeading(item)) return headingRow(item.heading);
    const row = el('div', { class: 'ing-row' },
      el('input', { 'aria-label': 'Quantity', name: 'qty', type: 'number', min: '0', step: 'any', inputmode: 'decimal', placeholder: 'Qty', value: item.qty ?? '' }),
      el('select', { 'aria-label': 'Unit', name: 'unit' }, UNITS.map(unit => el('option', { value: unit, selected: unit === item.unit }, unit || 'unit'))),
      el('input', { 'aria-label': 'Ingredient', name: 'item', maxlength: '120', placeholder: 'Ingredient', value: item.item }));
    row.prepend(dragHandle(row));
    row.append(
      typeButton('Change to section heading', () => switchRow(row, headingRow(row.querySelector('[name=item]').value.trim().slice(0, 40)), 'heading')),
      el('button', { type: 'button', class: 'remove', 'aria-label': 'Remove ingredient', on: { click: () => removeRow(row) } }, '×'));
    row.querySelector('.type-toggle').append(el('span', { 'aria-hidden': 'true' }, '⇄ '), 'Section');
    return row;
  }
  function headingRow(text = '') {
    const row = el('div', { class: 'ing-row heading-row', 'data-kind': 'heading' },
      el('input', { 'aria-label': 'Section heading', name: 'heading', maxlength: '40', placeholder: 'Section, e.g. Marination', value: text }));
    row.prepend(dragHandle(row));
    row.append(
      typeButton('Change to ingredient', () => switchRow(row, ingredientRow(ing(null, '', row.querySelector('[name=heading]').value.trim())), 'qty')),
      el('button', { type: 'button', class: 'remove', 'aria-label': 'Remove section heading', on: { click: () => removeRow(row) } }, '×'));
    row.querySelector('.type-toggle').append(el('span', { 'aria-hidden': 'true' }, '⇄ '), 'Ingredient');
    return row;
  }
  $('add-ing').addEventListener('click', () => { const row = ingredientRow(); $('ing-rows').append(row); row.querySelector('[name=qty]').focus(); });
  $('add-ing-section').addEventListener('click', () => {
    const row = headingRow();
    $('ing-rows').append(row, ingredientRow());
    row.querySelector('input').focus();
  });

  // ---- rating & photo -------------------------------------------------------

  let formRating = 0;
  const renderRating = () => $('rating-input').replaceChildren(...[1, 2, 3, 4, 5].map(value => el('button', {
    type: 'button', 'aria-pressed': String(value <= formRating), 'aria-label': `${value} star${value === 1 ? '' : 's'}`,
    on: { click: () => { formRating = formRating === value ? 0 : value; renderRating(); } } }, '★')));

  const MAX_PHOTO_BYTES = 10 * 1024 * 1024;
  const MAX_PHOTO_SIDE = 1200;
  let originalPhoto = null;
  let formPhoto = null;
  let formSaved = false;
  const releasePhoto = photo => { if (photo) URL.revokeObjectURL(photo.url); };
  const releaseUnsaved = () => { if (formPhoto && formPhoto !== originalPhoto) releasePhoto(formPhoto); };

  // Re-encoding through a canvas downsizes the image and drops EXIF metadata such as GPS location.
  async function preparePhoto(file) {
    if (!/^image\//.test(file.type)) throw new Error('Choose a JPG, PNG or WebP image.');
    if (file.size > MAX_PHOTO_BYTES) throw new Error('Choose a photo smaller than 10 MB.');
    let bitmap;
    try { bitmap = await createImageBitmap(file); } catch { throw new Error('This photo format cannot be opened here. Try a JPG or PNG.'); }
    const scale = Math.min(1, MAX_PHOTO_SIDE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.82));
    if (!blob) throw new Error('Could not prepare this photo. Try another one.');
    return { blob, url: URL.createObjectURL(blob) };
  }

  function renderPhotoField() {
    const preview = $('photo-preview');
    preview.className = formPhoto ? 'tile photo' : `tile t${(editingId || recipes.length + 1) % 6}`;
    preview.replaceChildren(formPhoto ? el('img', { src: formPhoto.url, alt: '' }) : form.elements.emoji.value);
    $('photo-remove').hidden = !formPhoto;
    $('photo-choose').textContent = formPhoto ? 'Change photo' : 'Choose photo';
  }

  $('f-photo').addEventListener('change', async event => {
    const file = event.target.files[0];
    event.target.value = '';
    if (!file) return;
    $('form-error').textContent = '';
    $('photo-choose').textContent = 'Preparing…';
    try {
      const photo = await preparePhoto(file);
      if (!$('form-dialog').open) { releasePhoto(photo); return; }
      releaseUnsaved();
      formPhoto = photo;
      toast(`Photo added (${Math.max(1, Math.round(photo.blob.size / 1024))} KB).`);
    } catch (error) {
      $('form-error').textContent = error.message;
    }
    renderPhotoField();
  });
  $('photo-remove').addEventListener('click', () => { releaseUnsaved(); formPhoto = null; renderPhotoField(); $('photo-choose').focus(); });
  form.elements.emoji.addEventListener('change', renderPhotoField);
  $('form-dialog').addEventListener('close', () => { if (!formSaved) releaseUnsaved(); formPhoto = null; originalPhoto = null; });

  function openForm(recipe = null, draft = null, note = '') {
    editingId = recipe?.id ?? null;
    form.reset();
    $('form-error').textContent = '';
    $('form-note').textContent = note;
    $('form-title').textContent = recipe ? `Edit ${recipe.name}` : 'New recipe';
    const blank = { emoji: EMOJIS[0], category: category && category !== '♥' ? category : CATEGORIES[1], diet: 'veg', servings: 4, ingredients: [ing(null, '', ''), ing(null, '', ''), ing(null, '', '')], steps: [], tags: [] };
    const filled = draft ? Object.fromEntries(Object.entries(draft).filter(([, value]) => value !== null && value !== '' && !(Array.isArray(value) && !value.length))) : {};
    const source = recipe || { ...blank, ...filled };
    formRating = source.rating || 0;
    renderRating();
    originalPhoto = recipe?.photo || null;
    formPhoto = originalPhoto;
    formSaved = false;
    const set = (name, value) => { form.elements[name].value = value ?? ''; };
    set('name', source.name); set('emoji', source.emoji); set('category', source.category); set('cuisine', source.cuisine);
    set('servings', source.servings); set('prep', source.prep); set('cook', source.cook); set('cost', source.cost);
    set('steps', source.steps.map(step => (isHeading(step) ? `${step.heading}:` : step)).join('\n')); set('notes', source.notes); set('tags', source.tags.join(', ')); set('source', source.source);
    form.querySelector(`input[name=diet][value=${source.diet}]`).checked = true;
    $('ing-rows').replaceChildren(...source.ingredients.map(item => ingredientRow(item)));
    renderPhotoField();
    if ($('detail-dialog').open) $('detail-dialog').close();
    $('form-dialog').showModal();
    $('f-name').focus();
  }
  $('add-recipe').addEventListener('click', () => openForm());

  const wholeNumber = (value, max) => {
    if (value === '') return null;
    const number = Number(value);
    return Number.isInteger(number) && number >= 0 && number <= max ? number : NaN;
  };

  form.addEventListener('submit', event => {
    event.preventDefault();
    const value = name => form.elements[name].value.trim();
    const fail = message => { $('form-error').textContent = message; };
    const name = value('name');
    if (!name) return fail('Enter a recipe name.');
    const servings = wholeNumber(value('servings'), 50);
    if (!servings) return fail('Servings must be a whole number from 1 to 50.');
    const prep = wholeNumber(value('prep'), 1440);
    const cook = wholeNumber(value('cook'), 1440);
    if (Number.isNaN(prep) || Number.isNaN(cook)) return fail('Times must be whole minutes up to 24 hours.');
    const cost = wholeNumber(value('cost'), 10000000);
    if (Number.isNaN(cost)) return fail('Approx. cost must be a whole rupee amount.');
    const withoutEmptyHeadings = list => list.filter((entry, index) => !isHeading(entry) || (list[index + 1] && !isHeading(list[index + 1])));
    const ingredients = withoutEmptyHeadings([...$('ing-rows').children].map(row => {
      if (row.dataset.kind === 'heading') return heading(row.querySelector('[name=heading]').value.trim());
      const qtyText = row.querySelector('[name=qty]').value.trim();
      return { qty: qtyText === '' ? null : Number(qtyText), unit: row.querySelector('[name=unit]').value, item: row.querySelector('[name=item]').value.trim() };
    }).filter(item => (isHeading(item) ? item.heading : item.item)));
    if (onlyItems(ingredients).some(item => item.qty !== null && !(item.qty > 0))) return fail('Ingredient quantities must be greater than zero.');
    if (!onlyItems(ingredients).length) return fail('Add at least one ingredient.');
    const data = {
      name, servings, prep: prep ?? 0, cook: cook ?? 0, cost, ingredients, rating: formRating, photo: formPhoto,
      emoji: value('emoji'), category: value('category'), cuisine: value('cuisine'),
      diet: form.querySelector('input[name=diet]:checked').value,
      steps: withoutEmptyHeadings(value('steps').split('\n').map(step => step.trim()).filter(Boolean)
        .map(step => { const match = step.match(HEADING_LINE); return match ? heading(match[1].trim()) : step; })),
      notes: value('notes'), source: value('source'),
      tags: [...new Set(value('tags').split(',').map(tag => tag.trim().replace(/^#/, '').toLowerCase()).filter(Boolean))].slice(0, 12)
    };
    if (originalPhoto && originalPhoto !== formPhoto) releasePhoto(originalPhoto);
    formSaved = true;
    let id = editingId;
    if (editingId) Object.assign(find(editingId), data);
    else { const recipe = make(data); recipes.push(recipe); id = recipe.id; }
    $('form-dialog').close();
    render();
    toast(editingId ? 'Recipe updated in this preview.' : 'Recipe added to this preview.');
    openDetail(id);
  });

  // ---- paste a recipe -------------------------------------------------------

  const importForm = $('import-form');
  $('paste-recipe').addEventListener('click', () => {
    $('import-error').textContent = '';
    $('import-dialog').showModal();
    $('import-text').focus();
  });

  importForm.addEventListener('submit', event => {
    event.preventDefault();
    const text = $('import-text').value.trim();
    if (!text) { $('import-error').textContent = 'Paste the recipe text first.'; return; }
    const draft = globalThis.RecipeTextParser.parseRecipeText(text);
    if (!draft.name && !draft.ingredients.length && !draft.steps.length) {
      $('import-error').textContent = 'No recipe details were recognised. Check that you pasted the recipe text, not just a link.';
      return;
    }
    if (draft.category && !CATEGORIES.includes(draft.category)) draft.category = '';
    const count = (list, word) => { const n = onlyItems(list).length; return n && `${n} ${word}${n === 1 ? '' : 's'}`; };
    const sectionCount = new Set([...draft.ingredients, ...draft.steps].filter(isHeading).map(entry => entry.heading.toLowerCase())).size;
    const found = [draft.name && 'name', count(draft.ingredients, 'ingredient'), count(draft.steps, 'step'),
      sectionCount && `${sectionCount} section${sectionCount === 1 ? '' : 's'}`, draft.servings && 'servings',
      (draft.prep !== null || draft.cook !== null) && 'times', draft.category && 'category', draft.cuisine && 'cuisine',
      draft.tags.length && 'tags', draft.source && 'source', draft.notes && 'tips'].filter(Boolean);
    $('import-dialog').close();
    $('import-text').value = '';
    const others = draft.otherRecipes > 0
      ? ` The text had ${draft.otherRecipes + 1} recipes separated by a dashed line; only the first was filled in. Paste the others separately.` : '';
    openForm(null, draft, `Filled from pasted text: ${found.join(', ')}. Check every field, especially quantities, units and diet, before saving.${others}`);
  });

  // ---- delete & dialogs -----------------------------------------------------

  let deleting = null;
  function confirmDelete(recipe) {
    deleting = recipe.id;
    $('confirm-text').textContent = `“${recipe.name}”${recipe.photo ? ' and its photo' : ''} will be removed from this preview.`;
    $('confirm-dialog').showModal();
  }
  $('confirm-delete').addEventListener('click', () => {
    const index = recipes.findIndex(recipe => recipe.id === deleting);
    if (index >= 0) { releasePhoto(recipes[index].photo); recipes.splice(index, 1); }
    $('confirm-dialog').close();
    $('detail-dialog').close();
    render();
    toast('Recipe deleted from this preview.');
  });

  document.querySelectorAll('dialog').forEach(dialog => dialog.querySelectorAll('[data-close]').forEach(button => button.addEventListener('click', () => dialog.close())));

  render();
})();
