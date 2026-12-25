import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

const context = {};
vm.createContext(context);
vm.runInContext(await readFile(new URL('./recipe-text-parser.js', import.meta.url), 'utf8'), context);
const { parseRecipeText, parseIngredient, parseMinutes } = context.RecipeTextParser;
const plain = value => JSON.parse(JSON.stringify(value));

test('fills recipe fields from a YouTube-style description and skips channel noise', () => {
  const recipe = parseRecipeText(`Dal Tadka Recipe | Restaurant Style Dal Tadka 🍲
Prep Time: 10 mins
Cook Time: 1 hr 5 minutes
Serves: 4
Cuisine: North Indian

INGREDIENTS 👇
For tadka:
- 1 cup toor dal
- ½ tsp turmeric powder
- Salt to taste
• Tomato - 1 no
• 1 1/2 tbsp kasuri methi
• Hing a pinch
• 250g paneer

METHOD:
1. Wash dal and soak for 30 minutes.
2. Pressure cook for 3 whistles.

Tips:
Add butter for richness.

00:00 Intro
Subscribe for more: https://youtube.com/@channel
#daltadka #DalFry`);
  assert.equal(recipe.name, 'Dal Tadka');
  assert.equal(recipe.category, 'Main course');
  assert.equal(recipe.cuisine, 'North Indian');
  assert.deepEqual([recipe.servings, recipe.prep, recipe.cook], [4, 10, 65]);
  assert.deepEqual(plain(recipe.ingredients), [
    { heading: 'Tadka' },
    { qty: 1, unit: 'cup', item: 'Toor dal' },
    { qty: 0.5, unit: 'tsp', item: 'Turmeric powder' },
    { qty: null, unit: 'to taste', item: 'Salt' },
    { qty: 1, unit: 'pcs', item: 'Tomato' },
    { qty: 1.5, unit: 'tbsp', item: 'Kasuri methi' },
    { qty: 1, unit: 'pinch', item: 'Hing' },
    { qty: 250, unit: 'g', item: 'Paneer' }
  ]);
  assert.deepEqual(plain(recipe.steps), ['Wash dal and soak for 30 minutes.', 'Pressure cook for 3 whistles.']);
  assert.equal(recipe.notes, 'Add butter for richness.');
  assert.deepEqual(plain(recipe.tags), ['daltadka', 'dalfry']);
  assert.equal(recipe.source, '');
});

test('separates ingredients from steps when the text has no headings', () => {
  const recipe = parseRecipeText(`Masala chai
2 cups water
1 cup milk
Sugar as needed
Boil water with ginger and cardamom for two minutes.
Add tea leaves and boil for one more minute before adding milk.
https://example.com/chai`);
  assert.equal(recipe.name, 'Masala chai');
  assert.equal(recipe.category, 'Drinks');
  assert.equal(recipe.ingredients.length, 3);
  assert.equal(recipe.steps.length, 2);
  assert.equal(recipe.source, 'https://example.com/chai');
});

test('reads inline ingredient lists, splits a long method paragraph and detects diet', () => {
  const recipe = parseRecipeText(`Chicken Biryani
Ingredients: 1 kg chicken, 3 cups rice, 1 cup curd
Instructions
Marinate the chicken with curd and spices for at least two hours in the fridge. Par-boil the rice with whole spices until it is about seventy percent done. Layer the chicken and rice in a heavy pot, seal it and cook on dum for twenty five minutes.`);
  assert.equal(recipe.diet, 'nonveg');
  assert.deepEqual(plain(recipe.ingredients.map(item => [item.qty, item.unit, item.item])), [[1, 'kg', 'Chicken'], [3, 'cup', 'Rice'], [1, 'cup', 'Curd']]);
  assert.equal(recipe.steps.length, 3);
  assert.equal(parseRecipeText('Egg bhurji\n4 eggs').diet, 'egg');
});

test('parses quantity formats and time expressions', () => {
  assert.deepEqual(plain(parseIngredient('1-2 green chillies')), { qty: 1, unit: '', item: 'Green chillies' });
  assert.deepEqual(plain(parseIngredient('Onion: 2 nos')), { qty: 2, unit: 'pcs', item: 'Onion' });
  assert.deepEqual(plain(parseIngredient('2 cups of rice')), { qty: 2, unit: 'cup', item: 'Rice' });
  assert.deepEqual(plain(parseIngredient('¾ cup sugar')), { qty: 0.75, unit: 'cup', item: 'Sugar' });
  assert.deepEqual(plain(parseIngredient('Coriander for garnish')), { qty: null, unit: '', item: 'Coriander for garnish' });
  assert.equal(parseMinutes('1.5 hours'), 90);
  assert.equal(parseMinutes('20-25 mins'), 25);
  assert.equal(parseMinutes('soon'), null);
});

test('keeps recipe stages as section headings in ingredients and method', () => {
  const recipe = parseRecipeText(`Chicken Curry
Ingredients
For marination:
- 500 g chicken
- 1/2 cup curd
FOR THE STOCK
- 3 cups water
Masala: 2 onions, 2 tomatoes
Lonely heading:
Method
Marination
1. Mix chicken with curd and rest for 1 hour.
Stock:
2. Boil water with bay leaves for 20 minutes.
Cook curry
3. Add chicken and stock and simmer.
Serve hot`);
  const short = list => list.map(entry => (typeof entry === 'string' ? entry.slice(0, 12) : entry.heading ? `# ${entry.heading}` : entry.item));
  assert.deepEqual(plain(short(recipe.ingredients)), ['# Marination', 'Chicken', 'Curd', '# Stock', 'Water', '# Masala', 'Onions', 'Tomatoes']);
  assert.deepEqual(plain(short(recipe.steps)), ['# Marination', 'Mix chicken ', '# Stock', 'Boil water w', '# Cook curry', 'Add chicken ', 'Serve hot']);
  assert.deepEqual(plain(short(parseRecipeText('Ingredients for the dough\n2 cups maida\nMethod\nKnead a soft dough.\nGarnish with coriander').ingredients)), ['# Dough', 'Maida']);
});

test('reads chef-style recipes with numbered stages and "Item: amount" lines', () => {
  const recipe = parseRecipeText(String.raw`Quick & Easy Pressure Cooker Chicken Curry
A rich, flavorful, and time-saving chicken curry made in a pressure cooker.
• Prep Time: 15 mins | Cook Time: 25 mins | Servings: 4–5
Ingredients
1\. Quick Marination
• Chicken: 750 g – 1 kg (bone-in, curry cut)
• Salt (नमक): To taste
2\. Base Gravy
• Onions: 3 large, sliced
• Garlic (लहसुन): 18–20 cloves
• Ginger: 4-inch piece
• Whole Spices:
• Green cardamom: 3 pods
• Hot Water: As required
Instructions
Step 1: Marinate the Chicken
1\. Place the chicken pieces in a large mixing bowl.
2\. Place the onions on the net to char:
• Green chillies will char in seconds.
• Onions will take a few minutes; turn frequently with tongs until they are charred and soft. Turn off the heat and let it cool completely before you grind it with a little water into a smooth paste.
\-----------------------------------------------------
Second Recipe
Ingredients
• Rice: 1 cup`);
  assert.equal(recipe.name, 'Pressure Cooker Chicken Curry');
  assert.deepEqual([recipe.prep, recipe.cook, recipe.servings, recipe.otherRecipes], [15, 25, 4, 1]);
  assert.match(recipe.notes, /^A rich, flavorful/);
  assert.deepEqual(plain(recipe.ingredients.map(entry => (entry.heading ? `# ${entry.heading}` : `${entry.qty ?? ''}|${entry.unit}|${entry.item}`))), [
    '# Quick Marination', '750|g|Chicken (up to 1 kg, bone-in, curry cut)', '|to taste|Salt (नमक)',
    '# Base Gravy', '3||Onions (large, sliced)', '18||Garlic cloves (लहसुन, up to 20)', '||Ginger (4-inch piece)',
    '# Whole Spices', '3||Green cardamom pods', '|as needed|Hot Water']);
  assert.equal(recipe.steps.length, 3);
  assert.deepEqual(plain(recipe.steps[0]), { heading: 'Marinate the Chicken' });
  assert.match(recipe.steps[2], /to char: • Green chillies will char in seconds\. • Onions will take/);
});

test('returns empty fields for text that is not a recipe', () => {
  const recipe = parseRecipeText('https://youtu.be/abc123');
  assert.equal(recipe.name, '');
  assert.equal(recipe.ingredients.length + recipe.steps.length, 0);
  assert.equal(recipe.source, 'https://youtu.be/abc123');
});
