/**
 * Firebase Configuration
 * 
 * This config loads from:
 * 1. window.FIREBASE_CONFIG (set by index.html initialization)
 * 2. .env file (local development)
 * 3. User prompt (as fallback)
 */

function initializeFirebase() {
  // Wait for Firebase to be available first
  if (typeof firebase === 'undefined') {
    console.error('Firebase SDK not loaded');
    setTimeout(initializeFirebase, 500);
    return;
  }

  // Check if config is ready
  if (!window.FIREBASE_CONFIG) {
    console.error('Firebase config not initialized');
    setTimeout(initializeFirebase, 500);
    return;
  }

  const firebaseConfig = window.FIREBASE_CONFIG;

  // Validate config
  const isConfigValid = firebaseConfig.apiKey && !firebaseConfig.apiKey.includes('AIzaSyCWNqwk1r6n_u2jpERRdIRL5jfnHcv1RGk');

  if (!isConfigValid) {
    console.error('❌ Firebase API Key not set!');
    console.error('The app will prompt you to enter your API key.');
    setTimeout(initializeFirebase, 1000);
    return;
  }

  try {
    // Check if Firebase is already initialized
    if (firebase.apps.length === 0) {
      firebase.initializeApp(firebaseConfig);
    }
    
    // Make database globally available
    window.database = firebase.database();
    console.log('✅ Firebase initialized successfully');
  } catch (error) {
    // Firebase might already be initialized
    if (error.code !== 'app/duplicate-app') {
      console.error('❌ Firebase initialization error:', error);
    } else {
      console.log('✅ Firebase already initialized');
      window.database = firebase.database();
    }
  }
}

// Initialize Firebase when document is ready
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initializeFirebase);
} else {
  initializeFirebase();
}
