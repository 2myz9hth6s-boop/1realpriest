const firebaseConfig = {
  apiKey: "AIzaSyAhajdXLo1xVGD0ZAlacT5nrFOQQt4-Su8",
  authDomain: "priest-59e5c.firebaseapp.com",
  databaseURL: "https://priest-59e5c-default-rtdb.firebaseio.com",
  projectId: "priest-59e5c",
  storageBucket: "priest-59e5c.firebasestorage.app",
  messagingSenderId: "820559419300",
  appId: "1:820559419300:web:be5f46df43bc91df1ed331",
  measurementId: "G-ZC3LQ88VYH",
  paystackPublicKey: "pk_test_a5facbbd701b9e70e9e0265f583be09be59e5de6"
};

firebase.initializeApp(firebaseConfig);

if (typeof firebase.firestore === "function") {
  const firestore = firebase.firestore();
  try {
    firestore.settings({ experimentalForceLongPolling: true, merge: true });
  } catch (settingsError) {
    console.warn("Could not configure Firestore long polling:", settingsError.message);
  }
}

window.priestFirebase = {
  auth: firebase.auth(),
  db: firebase.firestore(),
  storage: typeof firebase.storage === "function" ? firebase.storage() : null,
  functions: typeof firebase.functions === "function" ? firebase.functions() : null,
  paystackPublicKey: firebaseConfig.paystackPublicKey,
  analytics: null
};

if (typeof firebase.analytics === "function") {
  try {
    window.priestFirebase.analytics = firebase.analytics();
  } catch (error) {
    console.warn("Firebase Analytics unavailable:", error.message);
  }
}
