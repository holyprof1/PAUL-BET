import { NextResponse } from 'next/server'
import { getAdminApp } from '@/lib/firebase/admin'

const FIRESTORE_RULES = `
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {

    function isAuth() {
      return request.auth != null;
    }

    function isSaasAdmin() {
      return isAuth() &&
        exists(/databases/$(database)/documents/saas_admins/$(request.auth.uid));
    }

    function getUserAgencyId() {
      return get(/databases/$(database)/documents/users/$(request.auth.uid)).data.agency_id;
    }

    function sameAgency() {
      return isAuth() && (
        (resource != null && resource.data.agency_id == getUserAgencyId()) ||
        (request.resource != null && request.resource.data.agency_id == getUserAgencyId())
      );
    }

    match /saas_admins/{uid} {
      allow read: if isAuth() && request.auth.uid == uid;
      allow write: if false;
    }

    match /agencies/{agencyId} {
      allow read, write: if isSaasAdmin();
    }

    match /plans/{planId} {
      allow read: if true;
      allow write: if isSaasAdmin();
    }

    match /subscriptions/{subId} {
      allow read: if isSaasAdmin() ||
        (isAuth() && resource.data.agency_id == getUserAgencyId());
      allow write: if isSaasAdmin();
    }

    match /invoices/{invoiceId} {
      allow read: if isSaasAdmin() ||
        (isAuth() && resource.data.agency_id == getUserAgencyId());
      allow write: if isSaasAdmin();
    }

    match /agency_requests/{reqId} {
      allow create: if true;
      allow read, update, delete: if isSaasAdmin();
    }

    match /users/{userId} {
      allow read: if isAuth() && (
        isSaasAdmin() ||
        request.auth.uid == userId ||
        (resource.data.agency_id != null && resource.data.agency_id == getUserAgencyId())
      );
      allow update: if isAuth() && (request.auth.uid == userId || isSaasAdmin());
      allow create, delete: if isSaasAdmin();
    }

    match /clients/{docId} {
      allow read, write: if isAuth() && (isSaasAdmin() || sameAgency());
    }

    match /tasks/{docId} {
      allow read, write: if isAuth() && (isSaasAdmin() || sameAgency());
    }

    match /calendar_events/{docId} {
      allow read, write: if isAuth() && (isSaasAdmin() || sameAgency());
    }

    match /editorial_posts/{docId} {
      allow read, write: if isAuth() && (isSaasAdmin() || sameAgency());
    }

    match /production_posts/{docId} {
      allow read, write: if isAuth() && (isSaasAdmin() || sameAgency());
    }

    match /note_sessions/{sessionId} {
      allow read, write: if isAuth() && (isSaasAdmin() || sameAgency());
      match /notes/{noteId} {
        allow read, write: if isAuth();
      }
    }

    match /chats/{chatId} {
      allow read, write: if isAuth() && (
        isSaasAdmin() ||
        (resource != null && request.auth.uid in resource.data.participants) ||
        (request.resource != null && request.auth.uid in request.resource.data.participants)
      );
      match /messages/{msgId} {
        allow read, write: if isAuth() &&
          request.auth.uid in get(/databases/$(database)/documents/chats/$(chatId)).data.participants;
      }
    }

    match /notifications/{notifId} {
      allow read, write: if isAuth() && (
        isSaasAdmin() ||
        (resource != null && resource.data.user_id == request.auth.uid) ||
        (request.resource != null && request.resource.data.user_id == request.auth.uid)
      );
    }

    match /notification_locks/{lockId} {
      allow read, write: if isAuth();
    }

    match /settings/{docId} {
      allow read, write: if isAuth();
    }

    match /{document=**} {
      allow read, write: if isAuth();
    }
  }
}
`.trim()

const STORAGE_RULES = `
rules_version = '2';
service firebase.storage {
  match /b/{bucket}/o {
    match /{allPaths=**} {
      allow read, write: if request.auth != null;
    }
  }
}
`.trim()

export async function POST() {
  try {
    const app = getAdminApp()
    const { getSecurityRules } = await import('firebase-admin/security-rules')
    const rules = getSecurityRules(app)

    await rules.releaseFirestoreRulesetFromSource(FIRESTORE_RULES)

    const projectId = process.env.FIREBASE_ADMIN_PROJECT_ID!
    await rules.releaseStorageRulesetFromSource(
      `firebase.storage/${projectId}.appspot.com`,
      STORAGE_RULES,
    ).catch(() =>
      rules.releaseStorageRulesetFromSource(
        `firebase.storage/${projectId}.firebasestorage.app`,
        STORAGE_RULES,
      ).catch(() => null)
    )

    return NextResponse.json({ ok: true })
  } catch (err: unknown) {
    console.error('[deploy-rules]', err)
    return NextResponse.json({ ok: false, error: String(err) }, { status: 500 })
  }
}
