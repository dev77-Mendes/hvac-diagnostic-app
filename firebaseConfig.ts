
// src/firebaseConfig.ts
import { initializeApp } from "firebase/app";
import { getFirestore } from "firebase/firestore";

// Your web app's Firebase configuration
const firebaseConfig = {
  apiKey: "AIzaSyCnf2YRTzQnHVGWSyrXtz6cQZUo6mUNkuU",
  authDomain: "hvacpro-4ef9b.firebaseapp.com",
  projectId: "hvacpro-4ef9b",
  storageBucket: "hvacpro-4ef9b.firebasestorage.app",
  messagingSenderId: "267504294374",
  appId: "1:267504294374:web:a5b6e0131fcb6a1e259e27"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
