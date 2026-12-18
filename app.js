import './src/install-app.js';
import './src/offline.js';
import { legacyRecipePrefix, readRecipes, requestPersistentStorage, writeRecipe } from './src/recipe-storage.js';
import {
  clearDraftAttachments,
  getDraftAttachments,
  leaveRecipeForm,
  showAttachment,
} from './src/recipe-media.js';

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
const savedPhoto = document.querySelector('#saved-photo');
const savedAudio = document.querySelector('#saved-audio');
const savedVoiceTip = document.querySelector('#saved-voice-tip');
const saveButton = document.querySelector('#save-recipe');
const recipeUpdates = typeof BroadcastChannel === 'function'
  ? new BroadcastChannel('personal-chef:recipe-updates')
  : null;
let savedRecipes = [];
let displayedRecipeId = null;
let latestListRequest = 0;
let saving = false;

function describeRecipe(recipe) {
  const servingLabel = recipe.servings === 1 ? 'serving' : 'servings';
  return `${recipe.cookTime} min cook time · ${recipe.servings} ${servingLabel}`;
}

async function refreshRecipeList() {
  const request = ++latestListRequest;
  const { recipes, loadFailed } = await readRecipes();
  if (request !== latestListRequest) {
    return;
  }

  savedRecipes = recipes;
  storageMessage.textContent = 'Some saved recipes could not be loaded from this browser.';
  storageMessage.hidden = !loadFailed;

  const allRecipes = [...savedRecipes, sampleRecipe];
  const cards = allRecipes.map((recipe) => {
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
  showView();
}

function fillList(list, entries) {
  const items = entries.map((entry) => {
    const item = document.createElement('li');
    item.textContent = entry;
    return item;
  });
  list.replaceChildren(...items);
}

function displayRecipe(recipe) {
  const id = recipe.id ?? 'sample';
  if (displayedRecipeId === id) {
    return;
  }

  displayedRecipeId = id;
  savedAudio.pause();
  recipeHeading.textContent = recipe.title;
  recipeMeta.textContent = describeRecipe(recipe);
  fillList(recipeIngredients, recipe.ingredients);
  fillList(recipeInstructions, recipe.instructions);
  savedPhoto.alt = `Photo of ${recipe.title}`;
  showAttachment(savedPhoto, recipe.photo);
  showAttachment(savedAudio, recipe.voiceTip);
  savedVoiceTip.hidden = !recipe.voiceTip;
}

// Store the current view in the URL so links and browser history work normally
function showView({ moveFocus = false } = {}) {
  const route = window.location.hash.slice(1);
  const [requestedId, recipeId] = route.split('/');
  const defaultView = views.get('recipes');
  let activeView = views.get(requestedId) ?? defaultView;

  if (requestedId === 'recipe') {
    const recipe = recipeId ? savedRecipes.find(({ id }) => id === recipeId) : sampleRecipe;
    if (recipe) {
      displayRecipe(recipe);
    } else {
      activeView = defaultView;
    }
  }

  if (activeView.id !== 'new') {
    leaveRecipeForm();
  }
  if (activeView.id !== 'recipe' && displayedRecipeId !== null) {
    savedAudio.pause();
    showAttachment(savedPhoto, null);
    showAttachment(savedAudio, null);
    displayedRecipeId = null;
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

async function saveRecipe(event) {
  event.preventDefault();
  if (saving) {
    return;
  }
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

  const { photo, photoPending, voiceTip, recordingPending } = getDraftAttachments();
  if (photoPending) {
    formError.textContent = 'Wait for the photo to finish processing before saving.';
    formError.hidden = false;
    return;
  }
  if (recordingPending) {
    formError.textContent = 'Finish recording your voice tip before saving.';
    formError.hidden = false;
    return;
  }

  let recipe;
  saving = true;
  saveButton.disabled = true;
  recipeForm.inert = true;

  try {
    recipe = {
      id: crypto.randomUUID(),
      title,
      cookTime: Number(formData.get('cookTime')),
      servings: Number(formData.get('servings')),
      ingredients,
      instructions,
      photo,
      voiceTip,
      createdAt: Date.now(),
    };
    requestPersistentStorage();
    await writeRecipe(recipe);
  } catch (error) {
    formError.textContent = error?.name === 'QuotaExceededError'
      ? 'Browser storage is full. Your entries are still in the form.'
      : 'This recipe could not be saved in your browser. Your entries are still in the form.';
    formError.hidden = false;
    return;
  } finally {
    saving = false;
    saveButton.disabled = false;
    recipeForm.inert = false;
  }

  recipeForm.reset();
  clearDraftAttachments();
  savedRecipes.unshift(recipe);
  if (window.location.hash === '#new') {
    window.location.hash = `#recipe/${recipe.id}`;
  }
  await refreshRecipeList();
  recipeUpdates?.postMessage('saved');
}

function handleStorageChange(event) {
  if (event.key === null || event.key.startsWith(legacyRecipePrefix)) {
    refreshRecipeList();
  }
}

function handleHashChange() {
  showView({ moveFocus: true });
}

recipeForm.addEventListener('submit', saveRecipe);
window.addEventListener('storage', handleStorageChange);
window.addEventListener('hashchange', handleHashChange);
recipeUpdates?.addEventListener('message', refreshRecipeList);
refreshRecipeList();
showView();