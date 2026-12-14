const installButton = document.querySelector('#install-app');
const installStatus = document.querySelector('#install-status');
let installPrompt = null;

function offerInstallation(event) {
  event.preventDefault();
  installPrompt = event;
  installStatus.hidden = true;
  installButton.hidden = false;
}

function clearInstallationOffer() {
  installPrompt = null;
  installButton.hidden = true;
  installStatus.hidden = true;
}

async function installApp() {
  if (!installPrompt) {
    return;
  }

  // A browser install prompt can only be used once
  const prompt = installPrompt;
  installPrompt = null;
  installButton.disabled = true;

  try {
    await prompt.prompt();
  } catch {
    installStatus.textContent = 'Open your browser menu to check for installation options.';
    installStatus.hidden = false;
  } finally {
    installButton.disabled = false;
    installButton.hidden = !installPrompt;
  }
}

window.addEventListener('beforeinstallprompt', offerInstallation);
window.addEventListener('appinstalled', clearInstallationOffer);
installButton.addEventListener('click', installApp);