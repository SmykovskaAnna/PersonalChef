# Personal Chef

Personal Chef is an installable recipe notebook with optional dish photos and voice tips. The three views are **My Recipes**, **Add Recipe**, and **Recipe Details**.

[Open Personal Chef on GitHub Pages](https://smykovskaanna.github.io/PersonalChef/). The URL becomes available after the first successful deployment.

## Features

- Save recipes with ingredients, instructions, cook time, and servings.
- Use **Add Photo** to attach an image. Supported mobile devices can offer the camera through their image picker. New photos are stored as JPEGs with a maximum longest side of 1,600 pixels.
- Record up to 60 seconds of audio with the device microphone. Preview the recording before saving and play it from the recipe details. Microphone access requires browser permission and HTTPS or `localhost`.
- Install the app with **Install App** when the browser offers a prompt, or use the browser’s home screen or installation menu.
- After the first online visit and Service Worker activation, all three views work offline. You can browse and save recipes, view saved photos, and play saved voice tips. An offline notice appears when the browser reports that it is offline.

Recipes and attachments are stored in the browser with IndexedDB. The app requests persistent storage when saving a recipe. The browser decides whether to grant it. Your recipes are specific to the browser and site where you saved them.

## Run locally

Install Node.js 22.12 or later and npm. The app uses HTML, CSS, and vanilla JavaScript with no runtime packages. Vite 8 is the development and build dependency. The Service Worker is handwritten JavaScript.

Run these commands from the repository root.

```bash
npm ci
npm run dev
```

Open the address printed by Vite. To test offline loading, serve the production build.

```bash
npm run build
npm run preview
```

Visit the preview while online, save a recipe, and wait for the Service Worker to activate. In Chrome DevTools, choose **Offline** in the **Network** tab and reload the page. Check the offline notice, open the saved recipe, play its voice tip if present, and save another recipe. You can run Lighthouse against the preview or the deployed URL to check loading performance.

## Caching strategy

| Resource | Strategy and reason |
| --- | --- |
| HTML navigation | Network first so online visits can load the latest page. A failed or slow request falls back to the HTML cached with the same build’s assets. |
| Built JavaScript and CSS | Precached at installation and served cache first. Vite fingerprints these files, so they can be reused without a network request. |
| Manifest and app icons | Precached and served cache first. They are small and shipped with each build, so they remain available offline. |
| Recipes, photos, and audio | IndexedDB stores user data locally so it can be read and updated offline. The Service Worker’s Cache API stores the app files. |