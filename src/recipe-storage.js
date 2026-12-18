export const legacyRecipePrefix = 'personal-chef:recipe:';

const databaseName = 'personal-chef';
const storeName = 'recipes';
let persistenceRequested = false;

export async function requestPersistentStorage() {
  if (persistenceRequested || !navigator.storage?.persist) {
    return;
  }

  persistenceRequested = true;
  try {
    await navigator.storage.persist();
  } catch {
    // Saving remains available if the browser cannot grant persistence
  }
}

function openDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(databaseName, 1);

    request.addEventListener('upgradeneeded', () => {
      request.result.createObjectStore(storeName, { keyPath: 'id' });
    });
    request.addEventListener('success', () => resolve(request.result));
    request.addEventListener('error', () => reject(request.error));
  });
}

async function useRecipeStore(mode, operation) {
  const database = await openDatabase();

  try {
    return await new Promise((resolve, reject) => {
      const transaction = database.transaction(storeName, mode);
      const store = transaction.objectStore(storeName);
      const request = operation(store);

      transaction.addEventListener('complete', () => resolve(request.result));
      transaction.addEventListener('abort', () => reject(transaction.error));
    });
  } finally {
    database.close();
  }
}

async function readLegacyRecipes() {
  const storage = window.localStorage;
  const keys = Object.keys(storage);
  const recipeKeys = keys.filter((key) => key.startsWith(legacyRecipePrefix));
  const recipes = recipeKeys.map((key) => {
    const recipeJson = storage.getItem(key);
    return JSON.parse(recipeJson);
  });
  return recipes.filter(Boolean);
}

export async function readRecipes() {
  // Recipes saved before photo and voice support still live in localStorage
  const legacyRead = readLegacyRecipes();
  const databaseRead = useRecipeStore('readonly', (store) => store.getAll());
  const results = await Promise.allSettled([legacyRead, databaseRead]);
  const recipesById = new Map();

  for (const result of results) {
    if (result.status === 'fulfilled') {
      for (const recipe of result.value) {
        recipesById.set(recipe.id, recipe);
      }
    }
  }

  const recipes = Array.from(recipesById.values());
  recipes.sort((first, second) => second.createdAt - first.createdAt);
  const loadFailed = results.some((result) => result.status === 'rejected');
  return { recipes, loadFailed };
}

export function writeRecipe(recipe) {
  // Store the text and both attachments in one transaction
  return useRecipeStore('readwrite', (store) => store.add(recipe));
}