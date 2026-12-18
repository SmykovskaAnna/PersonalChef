const photoInput = document.querySelector('#dish-photo');
const choosePhotoButton = document.querySelector('#choose-photo');
const photoStatus = document.querySelector('#photo-status');
const photoPreview = document.querySelector('#photo-preview');
const removePhotoButton = document.querySelector('#remove-photo');
const recordButton = document.querySelector('#record-tip');
const removeTipButton = document.querySelector('#remove-tip');
const recordingStatus = document.querySelector('#recording-status');
const audioPreview = document.querySelector('#tip-preview');

const maximumPhotoSize = 15 * 1024 * 1024;
const maximumPhotoDimension = 1600;
const photoQuality = 0.8;
const recordingDuration = 60_000;
const recordingHint = 'Record up to 60 seconds.';
const objectUrls = new WeakMap();
let photo = null;
let photoPending = false;
let voiceTip = null;
let recording = null;

export function showAttachment(element, blob) {
  const previousUrl = objectUrls.get(element);
  element.hidden = !blob;

  if (blob) {
    const url = URL.createObjectURL(blob);
    element.src = url;
    objectUrls.set(element, url);
  } else {
    element.removeAttribute('src');
    objectUrls.delete(element);
    if (previousUrl && element.tagName === 'AUDIO') {
      element.load();
    }
  }

  if (previousUrl) {
    URL.revokeObjectURL(previousUrl);
  }
}

function openPhotoPicker() {
  photoInput.click();
}

async function optimizePhoto(file) {
  const image = new Image();
  const url = URL.createObjectURL(file);

  try {
    image.src = url;
    await image.decode();
    const longestSide = Math.max(image.naturalWidth, image.naturalHeight);
    const scale = Math.min(1, maximumPhotoDimension / longestSide);
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));

    const context = canvas.getContext('2d');
    context.fillStyle = '#fff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);

    // Store the resized JPEG instead of the original camera file.
    return await new Promise((resolve, reject) => {
      canvas.toBlob((blob) => {
        if (blob?.size) {
          resolve(blob);
        } else {
          reject(new Error('The photo could not be encoded.'));
        }
      }, 'image/jpeg', photoQuality);
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function selectPhoto(event) {
  const input = event.currentTarget;
  const file = input.files[0];
  if (!file) {
    return;
  }

  input.value = '';
  if (file.type && !file.type.startsWith('image/')) {
    photoStatus.textContent = 'Choose an image file.';
    return;
  }
  if (file.size > maximumPhotoSize) {
    photoStatus.textContent = 'Choose a photo smaller than 15 MB.';
    return;
  }

  photoPending = true;
  choosePhotoButton.disabled = true;
  removePhotoButton.disabled = true;
  photoStatus.textContent = 'Preparing photo…';

  try {
    photo = await optimizePhoto(file);
    showAttachment(photoPreview, photo);
    removePhotoButton.hidden = false;
    photoStatus.textContent = 'Photo attached.';
  } catch {
    photoStatus.textContent = 'This photo could not be prepared. Try a JPEG or PNG image.';
  } finally {
    photoPending = false;
    choosePhotoButton.disabled = false;
    removePhotoButton.disabled = false;
  }
}

function removePhoto() {
  photo = null;
  photoStatus.textContent = '';
  showAttachment(photoPreview, null);
  removePhotoButton.hidden = true;
}

function removeVoiceTip() {
  voiceTip = null;
  recordingStatus.textContent = recordingHint;
  audioPreview.pause();
  showAttachment(audioPreview, null);
  removeTipButton.hidden = true;
}

function releaseMicrophone(stream) {
  for (const track of stream.getTracks()) {
    track.stop();
  }
}

function finishRecording(session, message) {
  if (recording !== session) {
    return;
  }

  recording = null;
  window.clearTimeout(session.timer);
  if (session.stream) {
    releaseMicrophone(session.stream);
  }

  recordButton.disabled = false;
  recordButton.textContent = 'Record Voice Tip';
  removeTipButton.hidden = !voiceTip;
  audioPreview.hidden = !voiceTip;
  recordingStatus.textContent = message;
}

function stopRecording(session) {
  if (session.recorder.state !== 'recording') {
    return;
  }

  recordButton.disabled = true;
  recordingStatus.textContent = 'Preparing your voice tip…';
  session.recorder.stop();
}

async function toggleRecording() {
  if (recording) {
    if (recording.recorder) {
      stopRecording(recording);
    }
    return;
  }

  if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
    recordingStatus.textContent = 'Voice recording requires microphone support and HTTPS or localhost.';
    return;
  }

  const session = { stream: null, recorder: null, timer: null };
  const chunks = [];
  recording = session;
  recordButton.disabled = true;
  removeTipButton.hidden = true;
  audioPreview.pause();
  audioPreview.hidden = true;
  recordingStatus.textContent = 'Waiting for microphone permission…';

  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    if (recording !== session) {
      releaseMicrophone(stream);
      return;
    }

    session.stream = stream;
    const recorder = new MediaRecorder(stream);
    session.recorder = recorder;
    recorder.addEventListener('dataavailable', (event) => {
      if (event.data.size) {
        chunks.push(event.data);
      }
    });
    recorder.addEventListener('error', () => {
      finishRecording(session, 'Recording failed. Try again.');
    });
    recorder.addEventListener('stop', () => {
      if (recording !== session) {
        return;
      }
      if (!chunks.length) {
        finishRecording(session, 'No audio was captured. Try recording again.');
        return;
      }

      const mimeType = recorder.mimeType || chunks[0].type;
      voiceTip = new Blob(chunks, { type: mimeType });
      showAttachment(audioPreview, voiceTip);
      finishRecording(session, 'Voice tip attached.');
    });

    recorder.start();
    session.timer = window.setTimeout(() => stopRecording(session), recordingDuration);
    recordButton.textContent = 'Stop Recording';
    recordButton.disabled = false;
    recordingStatus.textContent = 'Recording…';
  } catch (error) {
    const message = error.name === 'NotAllowedError'
      ? 'Microphone access was denied. Allow access in your browser to record a voice tip.'
      : 'The microphone could not be started. Check that it is available and try again.';
    finishRecording(session, message);
  }
}

export function leaveRecipeForm() {
  audioPreview.pause();
  if (recording) {
    finishRecording(recording, 'Recording canceled.');
  }
}

export function getDraftAttachments() {
  return { photo, photoPending, voiceTip, recordingPending: Boolean(recording) };
}

export function clearDraftAttachments() {
  removePhoto();
  removeVoiceTip();
}

choosePhotoButton.addEventListener('click', openPhotoPicker);
photoInput.addEventListener('change', selectPhoto);
removePhotoButton.addEventListener('click', removePhoto);
recordButton.addEventListener('click', toggleRecording);
removeTipButton.addEventListener('click', removeVoiceTip);
window.addEventListener('pagehide', leaveRecipeForm);