const sampleRecipe = {
  title: 'Pumpkin Millet Porridge',
  cookTime: 50,
  servings: 2,
  ingredients: [
    '100 g hulled millet',
    '250 g peeled pumpkin, diced',
    '250 mL water',
    '200 mL milk',
    '1 pinch of salt',
    '2 tsp sugar',
  ],
  instructions: [
    'Bring the water, pumpkin, and salt to a boil. Cover and simmer over low heat for 30 minutes.',
    'Stir in the sugar, then add the milk and bring the mixture back to a simmer.',
    'Rinse the millet in a fine-mesh sieve, then stir it into the pot. Simmer for another 20 minutes, stirring occasionally, until the millet is tender. Serve warm.',
  ],
};

const recipeKeyPrefix = 'personal-chef:recipe:';
const sections = document.querySelectorAll('main > section');
const viewEntries = Array.from(sections, (section) => [section.id, section]);
const views = new Map(viewEntries);
const navigationLinks = document.querySelectorAll('.navigation a');
const recipeForm = document.querySelector('#recipe-form');
const formError = document.querySelector('#form-error');
const storageMessage = document.querySelector('#storage-message');
const recipeList = document.querySelector('#recipe-list');
const recipeCard = document.querySelector('#recipe-card');
const recipeHeading = document.querySelector('#recipe-heading');
const recipeMeta = document.querySelector('#recipe-meta');
const recipeIngredients = document.querySelector('#recipe-ingredients');
const recipeInstructions = document.querySelector('#recipe-instructions');
let savedRecipes = [];

function describeRecipe(recipe) {
  const servingLabel = recipe.servings === 1 ? 'serving' : 'servings';
  return `${recipe.cookTime} min cook time · ${recipe.servings} ${servingLabel}`;
}

function refreshRecipeList() {
  try {
    const storage = window.localStorage;
    const storageKeys = Object.keys(storage);
    const recipeKeys = storageKeys.filter((key) => key.startsWith(recipeKeyPrefix));
    const storedRecipes = recipeKeys.map((key) => {
      const recipeJson = storage.getItem(key);
      return JSON.parse(recipeJson);
    });

    savedRecipes = storedRecipes.filter(Boolean);
    savedRecipes.sort((first, second) => second.createdAt - first.createdAt);
    storageMessage.hidden = true;
  } catch {
    storageMessage.textContent = 'Your saved recipes could not be loaded from this browser.';
    storageMessage.hidden = false;
  }

  const recipes = [...savedRecipes, sampleRecipe];
  const cards = recipes.map((recipe) => {
    const card = recipeCard.content.cloneNode(true);
    const link = card.querySelector('a');
    const metadata = card.querySelector('.recipe-meta');
    const isSample = recipe === sampleRecipe;
    const label = isSample ? 'Sample recipe · ' : '';

    link.href = isSample ? '#recipe' : `#recipe/${recipe.id}`;
    link.textContent = recipe.title;
    metadata.textContent = label + describeRecipe(recipe);
    return card;
  });
  recipeList.replaceChildren(...cards);
}

function fillList(list, entries) {
  const items = entries.map((entry) => {
    const item = document.createElement('li');
    item.textContent = entry;
    return item;
  });
  list.replaceChildren(...items);
}

// Store the current view in the URL so links and browser history work normally.
function showView({ moveFocus = false } = {}) {
  const route = window.location.hash.slice(1);
  const [requestedId, recipeId] = route.split('/');
  const defaultView = views.get('recipes');
  let activeView = views.get(requestedId) ?? defaultView;

  if (requestedId === 'recipe') {
    const recipe = recipeId ? savedRecipes.find(({ id }) => id === recipeId) : sampleRecipe;
    if (recipe) {
      recipeHeading.textContent = recipe.title;
      recipeMeta.textContent = describeRecipe(recipe);
      fillList(recipeIngredients, recipe.ingredients);
      fillList(recipeInstructions, recipe.instructions);
    } else {
      activeView = defaultView;
    }
  }

  for (const view of views.values()) {
    view.hidden = view !== activeView;
  }

  for (const link of navigationLinks) {
    if (link.hash === `#${activeView.id}`) {
      link.setAttribute('aria-current', 'page');
    } else {
      link.removeAttribute('aria-current');
    }
  }

  if (moveFocus) {
    const heading = activeView.querySelector('h1');
    heading.focus();
  }
}

function readLines(value) {
  const lines = value.split('\n');
  const trimmedLines = lines.map((line) => line.trim());
  return trimmedLines.filter(Boolean);
}

function saveRecipe(event) {
  event.preventDefault();
  formError.hidden = true;

  const formData = new FormData(recipeForm);
  const recipeName = formData.get('title');
  const title = recipeName.trim();
  const ingredients = readLines(formData.get('ingredients'));
  const instructions = readLines(formData.get('instructions'));

  if (!title || !ingredients.length || !instructions.length) {
    formError.textContent = 'Enter a recipe name, at least one ingredient, and at least one step.';
    formError.hidden = false;
    return;
  }

  let recipe;
  try {
    recipe = {
      id: crypto.randomUUID(),
      title,
      cookTime: Number(formData.get('cookTime')),
      servings: Number(formData.get('servings')),
      ingredients,
      instructions,
      createdAt: Date.now(),
    };
    // Saving each recipe under its own key keeps saves in different tabs independent.
    const key = `${recipeKeyPrefix}${recipe.id}`;
    const recipeJson = JSON.stringify(recipe);
    window.localStorage.setItem(key, recipeJson);
  } catch {
    formError.textContent = 'This recipe could not be saved in your browser. Your entries are still in the form.';
    formError.hidden = false;
    return;
  }

  recipeForm.reset();
  refreshRecipeList();
  window.location.hash = `#recipe/${recipe.id}`;
}

function handleStorageChange(event) {
  if (event.key === null || event.key.startsWith(recipeKeyPrefix)) {
    refreshRecipeList();
    showView();
  }
}

function handleHashChange() {
  showView({ moveFocus: true });
}

recipeForm.addEventListener('submit', saveRecipe);
window.addEventListener('storage', handleStorageChange);
window.addEventListener('hashchange', handleHashChange);
refreshRecipeList();
showView();