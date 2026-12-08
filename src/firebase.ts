import { initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  getAuth,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getFirestore,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
  onSnapshot,
  orderBy,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';
import { DEFAULT_CATEGORIES, DEFAULT_QUESTIONS } from './data/defaultQuestions';
import type {
  AccessStatus,
  AppSettings,
  Category,
  ExamStats,
  Question,
  QuestionStatus,
  UserProfile,
  UserRole,
} from './types/exam';

export const BOOTSTRAP_ADMIN_EMAIL = 'theam.romchong@gmail.com';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
void testConnection();

export async function signInWithGoogle(): Promise<User> {
  const cred = await signInWithPopup(auth, googleProvider);
  return cred.user;
}

export async function signOutUser(): Promise<void> {
  await signOut(auth);
}

export function isBootstrapAdminEmail(email?: string | null): boolean {
  return Boolean(email && email.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL.toLowerCase());
}

export async function ensureUserProfile(user: User): Promise<UserProfile> {
  const userRef = doc(db, 'users', user.uid);
  const path = `users/${user.uid}`;
  let existingSnap;
  try {
    existingSnap = await getDoc(userRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }

  const isAdminEmail = isBootstrapAdminEmail(user.email) && user.emailVerified;
  const displayName = (user.displayName || user.email?.split('@')[0] || 'អ្នកប្រើប្រាស់').slice(0, 120);
  const photoURL = (user.photoURL || '').slice(0, 500);
  const email = (user.email || '').slice(0, 256);

  if (!existingSnap.exists()) {
    const newProfile: UserProfile = {
      uid: user.uid,
      email,
      displayName,
      photoURL,
      role: isAdminEmail ? 'admin' : 'user',
      accessStatus: isAdminEmail ? 'approved' : 'none',
      requestReason: '',
    };
    try {
      await setDoc(userRef, {
        ...newProfile,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
    return newProfile;
  }

  const data = existingSnap.data() as UserProfile;
  if (data.displayName !== displayName || data.photoURL !== photoURL) {
    try {
      await updateDoc(userRef, {
        displayName,
        photoURL,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  }

  return {
    ...data,
    displayName,
    photoURL,
  };
}

export async function submitAccessRequest(uid: string, reason: string): Promise<void> {
  const path = `users/${uid}`;
  const cleanReason = reason.trim().slice(0, 500) || 'ស្នើសុំសិទ្ធិប្រើប្រាស់ឃ្លាំងសំណួរ និង AI';
  try {
    await updateDoc(doc(db, 'users', uid), {
      accessStatus: 'pending',
      requestReason: cleanReason,
      requestedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function adminUpdateUserAccess(
  targetUid: string,
  accessStatus: AccessStatus,
  role?: UserRole
): Promise<void> {
  const path = `users/${targetUid}`;
  const payload: Record<string, unknown> = {
    accessStatus,
    updatedAt: serverTimestamp(),
  };
  if (role) {
    payload.role = role;
  }
  try {
    await updateDoc(doc(db, 'users', targetUid), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function subscribeUserProfile(
  uid: string,
  onData: (profile: UserProfile | null) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const path = `users/${uid}`;
  return onSnapshot(
    doc(db, 'users', uid),
    (snap) => {
      onData(snap.exists() ? (snap.data() as UserProfile) : null);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export function subscribeAllUsersForAdmin(
  onData: (users: UserProfile[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const path = 'users';
  const q = query(collection(db, path), orderBy('updatedAt', 'desc'), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => d.data() as UserProfile));
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export function subscribePublicCategories(
  onData: (cats: Category[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const path = 'categories';
  const q = query(
    collection(db, path),
    where('visibility', '==', 'public'),
    limit(100)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => {
        const raw = d.data();
        return {
          id: String(raw.id || d.id),
          name: String(raw.name || ''),
          createdBy: raw.createdBy ? String(raw.createdBy) : undefined,
        };
      });
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export function subscribePublicQuestions(
  onData: (questions: Omit<Question, 'status' | 'attempts' | 'correctCount'>[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const path = 'questions';
  const q = query(
    collection(db, path),
    where('visibility', '==', 'public'),
    limit(300)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => {
        const raw = d.data();
        const createdAtMs =
          raw.createdAt && typeof raw.createdAt.toMillis === 'function'
            ? raw.createdAt.toMillis()
            : undefined;
        const updatedAtMs =
          raw.updatedAt && typeof raw.updatedAt.toMillis === 'function'
            ? raw.updatedAt.toMillis()
            : createdAtMs;
        return {
          id: String(raw.id || d.id),
          type: (raw.type === 'essay' ? 'essay' : 'mcq') as 'mcq' | 'essay',
          subject: String(raw.subject || 'ទូទៅ'),
          lesson:
            typeof raw.lesson === 'string' && raw.lesson.trim()
              ? raw.lesson.trim()
              : undefined,
          gradeLevel:
            typeof raw.gradeLevel === 'string' && raw.gradeLevel.trim()
              ? raw.gradeLevel.trim()
              : undefined,
          categoryId: String(raw.categoryId || 'cat_1'),
          question: String(raw.question || ''),
          options: Array.isArray(raw.options) ? raw.options.map((o) => String(o)) : [],
          correctIndex: typeof raw.correctIndex === 'number' ? raw.correctIndex : -1,
          explanation: String(raw.explanation || ''),
          createdBy: raw.createdBy ? String(raw.createdBy) : undefined,
          createdAtMs,
          updatedAtMs,
        };
      });
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export function subscribeUserProgress(
  uid: string,
  onData: (progress: {
    stats: ExamStats;
    settings: AppSettings;
    questionStates: Record<string, { status: QuestionStatus; attempts: number; correctCount: number }>;
  } | null) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const path = `userProgress/${uid}`;
  return onSnapshot(
    doc(db, 'userProgress', uid),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      const raw = snap.data();
      onData({
        stats: {
          totalAnswered: Number(raw.totalAnswered) || 0,
          totalCorrect: Number(raw.totalCorrect) || 0,
        },
        settings: {
          soundEnabled: typeof raw.soundEnabled === 'boolean' ? raw.soundEnabled : true,
          darkMode: typeof raw.darkMode === 'boolean' ? raw.darkMode : false,
        },
        questionStates:
          raw.questionStates && typeof raw.questionStates === 'object'
            ? (raw.questionStates as Record<
                string,
                { status: QuestionStatus; attempts: number; correctCount: number }
              >)
            : {},
      });
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function saveUserProgressToFirestore(
  uid: string,
  stats: ExamStats,
  settings: AppSettings,
  questions: Question[]
): Promise<void> {
  const path = `userProgress/${uid}`;
  const questionStates: Record<
    string,
    { status: QuestionStatus; attempts: number; correctCount: number }
  > = {};

  for (const q of questions.slice(0, 900)) {
    if (q.status !== 'unlearned' || q.attempts > 0 || q.correctCount > 0) {
      questionStates[q.id] = {
        status: q.status,
        attempts: Math.max(0, Math.floor(q.attempts)),
        correctCount: Math.max(0, Math.floor(q.correctCount)),
      };
    }
  }

  try {
    await setDoc(doc(db, 'userProgress', uid), {
      uid,
      totalAnswered: Math.max(0, Math.floor(stats.totalAnswered)),
      totalCorrect: Math.max(0, Math.floor(stats.totalCorrect)),
      soundEnabled: Boolean(settings.soundEnabled),
      darkMode: Boolean(settings.darkMode),
      questionStates,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function seedDefaultsToFirestore(
  uid: string,
  existingCatIds: Set<string>,
  existingQuestionIds: Set<string>
): Promise<number> {
  const batch = writeBatch(db);
  let writeCount = 0;

  for (const cat of DEFAULT_CATEGORIES) {
    if (!existingCatIds.has(cat.id)) {
      batch.set(doc(db, 'categories', cat.id), {
        id: cat.id,
        name: cat.name.slice(0, 150),
        visibility: 'public',
        createdBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      writeCount += 1;
    }
  }

  for (const q of DEFAULT_QUESTIONS) {
    if (!existingQuestionIds.has(q.id)) {
      batch.set(doc(db, 'questions', q.id), {
        id: q.id,
        type: q.type,
        subject: q.subject.slice(0, 100),
        lesson: (q.lesson || '').trim().slice(0, 150),
        gradeLevel: (q.gradeLevel || '').trim().slice(0, 80),
        categoryId: q.categoryId,
        question: q.question.slice(0, 3000),
        options: q.type === 'mcq' ? q.options.slice(0, 4).map((o) => o.slice(0, 500)) : [],
        correctIndex: q.type === 'mcq' ? q.correctIndex : -1,
        explanation: q.explanation.slice(0, 5000),
        visibility: 'public',
        createdBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      writeCount += 1;
    }
  }

  if (writeCount === 0) return 0;

  try {
    await batch.commit();
    return writeCount;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'categories,questions');
  }
}

export async function createCategoryInFirestore(cat: Category, uid: string): Promise<void> {
  const path = `categories/${cat.id}`;
  try {
    await setDoc(doc(db, 'categories', cat.id), {
      id: cat.id,
      name: cat.name.trim().slice(0, 150),
      visibility: 'public',
      createdBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateCategoryInFirestore(catId: string, name: string): Promise<void> {
  const path = `categories/${catId}`;
  try {
    await updateDoc(doc(db, 'categories', catId), {
      name: name.trim().slice(0, 150),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteCategoryInFirestore(catId: string): Promise<void> {
  const path = `categories/${catId}`;
  try {
    await deleteDoc(doc(db, 'categories', catId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createQuestionInFirestore(
  q: Question,
  uid: string,
  ensureCategory?: Category
): Promise<void> {
  const batch = writeBatch(db);
  if (ensureCategory) {
    batch.set(doc(db, 'categories', ensureCategory.id), {
      id: ensureCategory.id,
      name: ensureCategory.name.trim().slice(0, 150),
      visibility: 'public',
      createdBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }
  batch.set(doc(db, 'questions', q.id), {
    id: q.id,
    type: q.type,
    subject: q.subject.trim().slice(0, 100),
    lesson: (q.lesson || '').trim().slice(0, 150),
    gradeLevel: (q.gradeLevel || '').trim().slice(0, 80),
    categoryId: q.categoryId,
    question: q.question.trim().slice(0, 3000),
    options: q.type === 'mcq' ? q.options.slice(0, 4).map((o) => o.trim().slice(0, 500)) : [],
    correctIndex: q.type === 'mcq' ? q.correctIndex : -1,
    explanation: q.explanation.trim().slice(0, 5000),
    visibility: 'public',
    createdBy: uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `questions/${q.id}`);
  }
}

export async function batchImportToFirestore(
  addedQuestions: Question[],
  categoriesToEnsure: Category[],
  uid: string
): Promise<void> {
  const batch = writeBatch(db);
  for (const cat of categoriesToEnsure) {
    batch.set(doc(db, 'categories', cat.id), {
      id: cat.id,
      name: cat.name.trim().slice(0, 150),
      visibility: 'public',
      createdBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }
  for (const q of addedQuestions) {
    batch.set(doc(db, 'questions', q.id), {
      id: q.id,
      type: q.type,
      subject: q.subject.trim().slice(0, 100),
      lesson: (q.lesson || '').trim().slice(0, 150),
      gradeLevel: (q.gradeLevel || '').trim().slice(0, 80),
      categoryId: q.categoryId,
      question: q.question.trim().slice(0, 3000),
      options: q.type === 'mcq' ? q.options.slice(0, 4).map((o) => o.trim().slice(0, 500)) : [],
      correctIndex: q.type === 'mcq' ? q.correctIndex : -1,
      explanation: q.explanation.trim().slice(0, 5000),
      visibility: 'public',
      createdBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'questions');
  }
}

export async function updateQuestionInFirestore(q: Question): Promise<void> {
  const path = `questions/${q.id}`;
  try {
    await updateDoc(doc(db, 'questions', q.id), {
      type: q.type,
      subject: q.subject.trim().slice(0, 100),
      lesson: (q.lesson || '').trim().slice(0, 150),
      gradeLevel: (q.gradeLevel || '').trim().slice(0, 80),
      categoryId: q.categoryId,
      question: q.question.trim().slice(0, 3000),
      options: q.type === 'mcq' ? q.options.slice(0, 4).map((o) => o.trim().slice(0, 500)) : [],
      correctIndex: q.type === 'mcq' ? q.correctIndex : -1,
      explanation: q.explanation.trim().slice(0, 5000),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function batchRenameSubjectInFirestore(
  questionsToUpdate: Question[],
  nextSubject: string
): Promise<void> {
  if (questionsToUpdate.length === 0) return;
  const cleanSubject = nextSubject.trim().slice(0, 100);
  const chunkSize = 400;
  for (let i = 0; i < questionsToUpdate.length; i += chunkSize) {
    const chunk = questionsToUpdate.slice(i, i + chunkSize);
    const batch = writeBatch(db);
    for (const q of chunk) {
      batch.update(doc(db, 'questions', q.id), {
        subject: cleanSubject,
        updatedAt: serverTimestamp(),
      });
    }
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, 'questions');
    }
  }
}

export async function batchAssignCategoryInFirestore(
  questionsToUpdate: Question[],
  targetCategoryId: string
): Promise<void> {
  if (questionsToUpdate.length === 0) return;
  const chunkSize = 400;
  for (let i = 0; i < questionsToUpdate.length; i += chunkSize) {
    const chunk = questionsToUpdate.slice(i, i + chunkSize);
    const batch = writeBatch(db);
    for (const q of chunk) {
      batch.update(doc(db, 'questions', q.id), {
        categoryId: targetCategoryId,
        updatedAt: serverTimestamp(),
      });
    }
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, 'questions');
    }
  }
}

export async function deleteQuestionInFirestore(qId: string): Promise<void> {
  const path = `questions/${qId}`;
  try {
    await deleteDoc(doc(db, 'questions', qId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
