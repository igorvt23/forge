import { Injectable } from "@nestjs/common";
import { getAuth, type Auth } from "firebase-admin/auth";
import { applicationDefault, cert, getApps, initializeApp } from "firebase-admin/app";
import { getFirestore, type Firestore } from "firebase-admin/firestore";

@Injectable()
export class FirebaseAdminService {
  private authInstance: Auth | undefined;
  private firestoreInstance: Firestore | undefined;

  get auth(): Auth {
    if (this.authInstance) return this.authInstance;
    this.authInstance = getAuth(this.app);
    return this.authInstance;
  }

  get firestore(): Firestore {
    if (this.firestoreInstance) return this.firestoreInstance;
    this.firestoreInstance = getFirestore(this.app);
    return this.firestoreInstance;
  }

  private get app() {
    const existingApp = getApps()[0];
    if (existingApp) return existingApp;

    const projectId = process.env.FIREBASE_PROJECT_ID ?? process.env.GOOGLE_CLOUD_PROJECT;
    return initializeApp({
      credential: process.env.FIREBASE_CLIENT_EMAIL && process.env.FIREBASE_PRIVATE_KEY
        ? cert({ projectId, clientEmail: process.env.FIREBASE_CLIENT_EMAIL, privateKey: process.env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, '\n') })
        : applicationDefault(),
      ...(projectId ? { projectId } : {}),
    });
  }
}
