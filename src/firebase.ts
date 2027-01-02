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
  deleteField,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  initializeFirestore,
  limit,
  onSnapshot,
  orderBy,
  persistentLocalCache,
  persistentMultipleTabManager,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Firestore,
  type Unsubscribe,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';
import { DEFAULT_CATEGORIES, DEFAULT_QUESTIONS } from './data/defaultQuestions';
import type {
  AccessStatus,
  AppSettings,
  Category,
  ExamStats,
  GeneralWorkDocument,
  GeneralWorkFolder,
  GeneralWorkLibraryState,
  Question,
  QuestionStatus,
  SavedPenSession,
  UserProfile,
  UserRole,
} from './types/exam';
import { GENERAL_FOLDER_COLORS, normalizeGeneralLibrary } from './utils/generalWorkspace';
import {
  prepareGeneralDocForCloudSync,
  type UserProgressSnapshot,
} from './utils/offlineSync';
import {
  isValidTvCode,
  type TvCastSessionState,
} from './utils/tvCast';
import {
  sanitizeCompetitionAward,
  sanitizeCompetitionProgram,
  sortCompetitionEntries,
  type CompetitionAwardRecord,
  type CompetitionLeaderboardEntry,
  type CompetitionProgram,
} from './utils/competitionEngine';
import {
  EMPTY_GAMIFICATION_STATE,
  MAX_CLOUD_MEDAL_IDS,
  sanitizeActivityLog,
  sanitizeGamificationState,
  type ActivityLogEntry,
  type GamificationState,
} from './utils/activityTracker';
import { sanitizeUsageLog, type UsageLogEntry } from './utils/usageTracker';

export const BOOTSTRAP_ADMIN_EMAIL = 'theam.romchong@gmail.com';

const app = initializeApp(firebaseConfig);
function createDbInstance(): Firestore {
  try {
    return initializeFirestore(
      app,
      {
        localCache: persistentLocalCache({
          tabManager: persistentMultipleTabManager(),
        }),
        experimentalAutoDetectLongPolling: true,
      },
      firebaseConfig.firestoreDatabaseId
    );
  } catch {
    return getFirestore(app, firebaseConfig.firestoreDatabaseId);
  }
}
export const db = createDbInstance();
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
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      return;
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
          difficulty:
            raw.difficulty === 'easy' ||
            raw.difficulty === 'medium' ||
            raw.difficulty === 'hard'
              ? raw.difficulty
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
  onData: (progress: UserProgressSnapshot | null) => void,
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
      const updatedAtMs =
        raw.updatedAt && typeof raw.updatedAt.toMillis === 'function'
          ? raw.updatedAt.toMillis()
          : undefined;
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
        updatedAtMs,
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
  questions: Question[],
  overrideQuestionStates?: Record<
    string,
    { status: QuestionStatus; attempts: number; correctCount: number }
  >
): Promise<void> {
  const path = `userProgress/${uid}`;
  const questionStates: Record<
    string,
    { status: QuestionStatus; attempts: number; correctCount: number }
  > = {};

  if (overrideQuestionStates) {
    for (const [qId, st] of Object.entries(overrideQuestionStates).slice(0, 900)) {
      if (st.status !== 'unlearned' || st.attempts > 0 || st.correctCount > 0) {
        questionStates[qId] = {
          status: st.status,
          attempts: Math.max(0, Math.floor(st.attempts)),
          correctCount: Math.max(0, Math.floor(st.correctCount)),
        };
      }
    }
  } else {
    for (const q of questions.slice(0, 900)) {
      if (q.status !== 'unlearned' || q.attempts > 0 || q.correctCount > 0) {
        questionStates[q.id] = {
          status: q.status,
          attempts: Math.max(0, Math.floor(q.attempts)),
          correctCount: Math.max(0, Math.floor(q.correctCount)),
        };
      }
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

export async function saveMergedUserProgressToFirestore(
  uid: string,
  progress: UserProgressSnapshot
): Promise<void> {
  await saveUserProgressToFirestore(
    uid,
    progress.stats,
    progress.settings,
    [],
    progress.questionStates
  );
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
    ...(q.difficulty ? { difficulty: q.difficulty } : {}),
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
      ...(q.difficulty ? { difficulty: q.difficulty } : { difficulty: deleteField() }),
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

const VALID_FIRESTORE_ID_RE = /^[a-zA-Z0-9_-]{1,128}$/;

export async function fetchUserGeneralLibraryFromFirestore(
  uid: string
): Promise<GeneralWorkLibraryState> {
  const foldersPath = `users/${uid}/generalFolders`;
  const docsPath = `users/${uid}/generalDocs`;
  try {
    const [folderSnap, docSnap] = await Promise.all([
      getDocs(
        query(collection(db, foldersPath), where('uid', '==', uid), limit(100))
      ),
      getDocs(
        query(collection(db, docsPath), where('uid', '==', uid), limit(200))
      ),
    ]);

    const folders: GeneralWorkFolder[] = [];
    for (const d of folderSnap.docs) {
      const raw = d.data();
      const color = GENERAL_FOLDER_COLORS.includes(
        raw.color as GeneralWorkFolder['color']
      )
        ? (raw.color as GeneralWorkFolder['color'])
        : 'indigo';
      folders.push({
        id: String(raw.id || d.id),
        name: String(raw.name || 'ថតឯកសារ'),
        color,
        createdAtMs: Number(raw.createdAtMs) || 0,
        updatedAtMs: Number(raw.updatedAtMs) || 0,
      });
    }

    const documents: GeneralWorkDocument[] = [];
    for (const d of docSnap.docs) {
      const raw = d.data();
      let session: SavedPenSession | null = null;
      if (typeof raw.payloadJson === 'string' && raw.payloadJson.trim()) {
        try {
          session = JSON.parse(raw.payloadJson) as SavedPenSession;
        } catch {
          session = null;
        }
      }
      if (!session) continue;
      documents.push({
        id: String(raw.id || d.id),
        folderId: String(raw.folderId || 'folder_default'),
        title: String(raw.title || 'ឯកសារការងារទូទៅ'),
        presetId:
          raw.presetId === 'notes' ||
          raw.presetId === 'presentation' ||
          raw.presetId === 'sketch'
            ? raw.presetId
            : undefined,
        session,
        sectionCount: Math.max(1, Number(raw.sectionCount) || 1),
        pageCount: Math.max(1, Number(raw.pageCount) || 1),
        createdAtMs: Number(raw.createdAtMs) || 0,
        updatedAtMs: Number(raw.updatedAtMs) || 0,
      });
    }

    return normalizeGeneralLibrary({ folders, documents });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, `${foldersPath},${docsPath}`);
  }
}

export async function upsertGeneralFolderInFirestore(
  uid: string,
  folder: GeneralWorkFolder
): Promise<void> {
  if (!VALID_FIRESTORE_ID_RE.test(uid) || !VALID_FIRESTORE_ID_RE.test(folder.id)) {
    return;
  }
  const path = `users/${uid}/generalFolders/${folder.id}`;
  const color: GeneralWorkFolder['color'] = GENERAL_FOLDER_COLORS.includes(folder.color)
    ? folder.color
    : 'indigo';
  try {
    await setDoc(doc(db, 'users', uid, 'generalFolders', folder.id), {
      uid,
      id: folder.id,
      name: (folder.name || 'ថតឯកសារ').trim().slice(0, 100) || 'ថតឯកសារ',
      color,
      createdAtMs: Math.max(0, Math.floor(folder.createdAtMs || Date.now())),
      updatedAtMs: Math.max(0, Math.floor(folder.updatedAtMs || Date.now())),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteGeneralFolderInFirestore(
  uid: string,
  folderId: string
): Promise<void> {
  if (!VALID_FIRESTORE_ID_RE.test(uid) || !VALID_FIRESTORE_ID_RE.test(folderId)) {
    return;
  }
  const path = `users/${uid}/generalFolders/${folderId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'generalFolders', folderId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function upsertGeneralDocInFirestore(
  uid: string,
  docRecord: GeneralWorkDocument
): Promise<void> {
  if (!VALID_FIRESTORE_ID_RE.test(uid) || !VALID_FIRESTORE_ID_RE.test(docRecord.id)) {
    return;
  }
  const prepared = prepareGeneralDocForCloudSync(docRecord);
  const safeFolderId = VALID_FIRESTORE_ID_RE.test(prepared.folderId)
    ? prepared.folderId
    : 'folder_default';
  const path = `users/${uid}/generalDocs/${prepared.id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'generalDocs', prepared.id), {
      uid,
      id: prepared.id,
      folderId: safeFolderId,
      title: prepared.title.trim().slice(0, 200) || 'ឯកសារការងារទូទៅ',
      presetId: prepared.presetId.slice(0, 40),
      sectionCount: Math.max(1, Math.min(500, prepared.sectionCount)),
      pageCount: Math.max(1, Math.min(2000, prepared.pageCount)),
      createdAtMs: prepared.createdAtMs,
      updatedAtMs: prepared.updatedAtMs,
      payloadJson: prepared.payloadJson,
      payloadStrippedMedia: prepared.payloadStrippedMedia,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteGeneralDocInFirestore(
  uid: string,
  docId: string
): Promise<void> {
  if (!VALID_FIRESTORE_ID_RE.test(uid) || !VALID_FIRESTORE_ID_RE.test(docId)) {
    return;
  }
  const path = `users/${uid}/generalDocs/${docId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'generalDocs', docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function publishTvSessionToFirestore(
  state: TvCastSessionState
): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid || !isValidTvCode(state.code)) return;
  const path = `tvSessions/${state.code}`;
  try {
    await setDoc(doc(db, 'tvSessions', state.code), {
      code: state.code,
      hostUid: uid,
      slideIndex: Math.max(0, Math.min(2000, Math.floor(state.slideIndex))),
      totalSlides: Math.max(1, Math.min(2000, Math.floor(state.totalSlides))),
      transition: state.transition,
      durationMs: Math.max(0, Math.min(5000, Math.floor(state.durationMs))),
      pointerVisible: Boolean(state.pointerVisible),
      pointerNormX: Math.max(0, Math.min(1, Number(state.pointerNormX) || 0)),
      pointerNormY: Math.max(0, Math.min(1, Number(state.pointerNormY) || 0)),
      pointerStyle: state.pointerStyle,
      active: Boolean(state.active),
      broadcasting: Boolean(state.broadcasting),
      shareMode: state.shareMode === 'screen' ? 'screen' : 'slides',
      slideJson: state.slideJson.slice(0, 900_000),
      updatedAtMs: Math.max(0, Math.floor(state.updatedAtMs || Date.now())),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteTvSessionFromFirestore(code: string): Promise<void> {
  if (!auth.currentUser?.uid || !isValidTvCode(code)) return;
  const path = `tvSessions/${code}`;
  try {
    await deleteDoc(doc(db, 'tvSessions', code));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeTvSessionFromFirestore(
  code: string,
  onData: (state: TvCastSessionState | null) => void,
  onError: (err: Error) => void
): Unsubscribe {
  if (!isValidTvCode(code)) {
    onData(null);
    return () => undefined;
  }
  const path = `tvSessions/${code}`;
  return onSnapshot(
    doc(db, 'tvSessions', code),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      const raw = snap.data();
      onData({
        code: String(raw.code || code),
        hostUid: String(raw.hostUid || ''),
        slideIndex: Math.max(0, Number(raw.slideIndex) || 0),
        totalSlides: Math.max(1, Number(raw.totalSlides) || 1),
        transition: (raw.transition || 'slide') as TvCastSessionState['transition'],
        durationMs: Math.max(0, Number(raw.durationMs) || 550),
        pointerVisible: Boolean(raw.pointerVisible),
        pointerNormX: Math.max(0, Math.min(1, Number(raw.pointerNormX) || 0)),
        pointerNormY: Math.max(0, Math.min(1, Number(raw.pointerNormY) || 0)),
        pointerStyle: (raw.pointerStyle || 'laser') as TvCastSessionState['pointerStyle'],
        active: Boolean(raw.active),
        broadcasting: raw.broadcasting !== false,
        shareMode: raw.shareMode === 'screen' ? 'screen' : 'slides',
        slideJson: typeof raw.slideJson === 'string' ? raw.slideJson : '',
        updatedAtMs: Number(raw.updatedAtMs) || 0,
      });
    },
    (error) => {
      onError(error instanceof Error ? error : new Error(String(error)));
    }
  );
}

export interface ScreenSharePeerDoc {
  peerId: string;
  offerSdp: string;
  answerSdp: string;
  hostCandidates: string;
  viewerCandidates: string;
  status: 'waiting' | 'offering' | 'connected' | 'closed';
  updatedAtMs: number;
}

export async function createViewerPeerDoc(
  code: string,
  peerId: string
): Promise<void> {
  if (!isValidTvCode(code) || !VALID_FIRESTORE_ID_RE.test(peerId)) return;
  await setDoc(doc(db, 'tvSessions', code, 'peers', peerId), {
    peerId,
    offerSdp: '',
    answerSdp: '',
    hostCandidates: '[]',
    viewerCandidates: '[]',
    status: 'waiting',
    updatedAtMs: Date.now(),
    updatedAt: serverTimestamp(),
  });
}

export async function updateViewerPeerDoc(
  code: string,
  peerId: string,
  patch: {
    answerSdp?: string;
    viewerCandidates?: string;
    status: 'offering' | 'connected' | 'closed';
  }
): Promise<void> {
  if (!isValidTvCode(code) || !VALID_FIRESTORE_ID_RE.test(peerId)) return;
  const payload: Record<string, unknown> = {
    status: patch.status,
    updatedAtMs: Date.now(),
    updatedAt: serverTimestamp(),
  };
  if (patch.answerSdp !== undefined) {
    payload.answerSdp = patch.answerSdp.slice(0, 30_000);
  }
  if (patch.viewerCandidates !== undefined) {
    payload.viewerCandidates = patch.viewerCandidates.slice(0, 20_000);
  }
  await updateDoc(doc(db, 'tvSessions', code, 'peers', peerId), payload);
}

export function subscribeViewerPeerDoc(
  code: string,
  peerId: string,
  onData: (peer: ScreenSharePeerDoc | null) => void
): Unsubscribe {
  if (!isValidTvCode(code) || !VALID_FIRESTORE_ID_RE.test(peerId)) {
    onData(null);
    return () => undefined;
  }
  return onSnapshot(
    doc(db, 'tvSessions', code, 'peers', peerId),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      const raw = snap.data();
      onData({
        peerId: String(raw.peerId || peerId),
        offerSdp: typeof raw.offerSdp === 'string' ? raw.offerSdp : '',
        answerSdp: typeof raw.answerSdp === 'string' ? raw.answerSdp : '',
        hostCandidates: typeof raw.hostCandidates === 'string' ? raw.hostCandidates : '[]',
        viewerCandidates: typeof raw.viewerCandidates === 'string' ? raw.viewerCandidates : '[]',
        status: (raw.status || 'waiting') as ScreenSharePeerDoc['status'],
        updatedAtMs: Number(raw.updatedAtMs) || 0,
      });
    },
    () => {
      onData(null);
    }
  );
}

export function subscribeHostPeersForRoom(
  code: string,
  onPeers: (peers: ScreenSharePeerDoc[]) => void
): Unsubscribe {
  if (!auth.currentUser?.uid || !isValidTvCode(code)) {
    onPeers([]);
    return () => undefined;
  }
  const peersRef = collection(db, 'tvSessions', code, 'peers');
  return onSnapshot(
    query(peersRef, limit(50)),
    (snap) => {
      const list: ScreenSharePeerDoc[] = snap.docs.map((d) => {
        const raw = d.data();
        return {
          peerId: String(raw.peerId || d.id),
          offerSdp: typeof raw.offerSdp === 'string' ? raw.offerSdp : '',
          answerSdp: typeof raw.answerSdp === 'string' ? raw.answerSdp : '',
          hostCandidates: typeof raw.hostCandidates === 'string' ? raw.hostCandidates : '[]',
          viewerCandidates: typeof raw.viewerCandidates === 'string' ? raw.viewerCandidates : '[]',
          status: (raw.status || 'waiting') as ScreenSharePeerDoc['status'],
          updatedAtMs: Number(raw.updatedAtMs) || 0,
        };
      });
      onPeers(list);
    },
    () => {
      onPeers([]);
    }
  );
}

export async function updateHostPeerDoc(
  code: string,
  peerId: string,
  patch: {
    offerSdp?: string;
    hostCandidates?: string;
    status: 'waiting' | 'offering' | 'connected' | 'closed';
  }
): Promise<void> {
  if (!auth.currentUser?.uid || !isValidTvCode(code) || !VALID_FIRESTORE_ID_RE.test(peerId)) {
    return;
  }
  const payload: Record<string, unknown> = {
    status: patch.status,
    updatedAtMs: Date.now(),
    updatedAt: serverTimestamp(),
  };
  if (patch.offerSdp !== undefined) {
    payload.offerSdp = patch.offerSdp.slice(0, 30_000);
  }
  if (patch.hostCandidates !== undefined) {
    payload.hostCandidates = patch.hostCandidates.slice(0, 20_000);
  }
  await updateDoc(doc(db, 'tvSessions', code, 'peers', peerId), payload);
}

export async function deleteHostPeerDoc(code: string, peerId: string): Promise<void> {
  if (!auth.currentUser?.uid || !isValidTvCode(code) || !VALID_FIRESTORE_ID_RE.test(peerId)) {
    return;
  }
  try {
    await deleteDoc(doc(db, 'tvSessions', code, 'peers', peerId));
  } catch {
    // Ignore cleanup errors
  }
}

export async function fetchUserActivityLogsFromFirestore(
  uid: string
): Promise<ActivityLogEntry[]> {
  if (!VALID_FIRESTORE_ID_RE.test(uid)) return [];
  const path = `users/${uid}/activityLogs`;
  try {
    const snap = await getDocs(
      query(
        collection(db, path),
        where('uid', '==', uid),
        limit(250)
      )
    );
    return snap.docs
      .map((d) => {
        const raw = d.data();
        return sanitizeActivityLog({
          id: String(raw.id || d.id),
          type: raw.type as ActivityLogEntry['type'],
          source: raw.source as ActivityLogEntry['source'],
          title: String(raw.title || 'សកម្មភាព'),
          subject: String(raw.subject || 'ទូទៅ'),
          notes: typeof raw.notes === 'string' && raw.notes.trim() ? raw.notes : undefined,
          timestampMs: Number(raw.timestampMs) || Date.now(),
          durationSec: Number(raw.durationSec) || 0,
          totalItems: Number(raw.totalItems) || 0,
          correctItems: Number(raw.correctItems) || 0,
          xpEarned: Number(raw.xpEarned) || 0,
        });
      })
      .sort((a, b) => b.timestampMs - a.timestampMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function upsertActivityLogInFirestore(
  uid: string,
  entry: ActivityLogEntry
): Promise<void> {
  if (!VALID_FIRESTORE_ID_RE.test(uid)) return;
  const clean = sanitizeActivityLog(entry);
  if (!VALID_FIRESTORE_ID_RE.test(clean.id)) return;
  const path = `users/${uid}/activityLogs/${clean.id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'activityLogs', clean.id), {
      uid,
      id: clean.id,
      type: clean.type,
      source: clean.source,
      title: clean.title,
      subject: clean.subject,
      notes: (clean.notes || '').slice(0, 400),
      timestampMs: clean.timestampMs,
      durationSec: clean.durationSec,
      totalItems: clean.totalItems,
      correctItems: clean.correctItems,
      xpEarned: clean.xpEarned,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteActivityLogInFirestore(
  uid: string,
  logId: string
): Promise<void> {
  if (!VALID_FIRESTORE_ID_RE.test(uid) || !VALID_FIRESTORE_ID_RE.test(logId)) return;
  const path = `users/${uid}/activityLogs/${logId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'activityLogs', logId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchUserGamificationFromFirestore(
  uid: string
): Promise<GamificationState> {
  if (!VALID_FIRESTORE_ID_RE.test(uid)) return { ...EMPTY_GAMIFICATION_STATE };
  const path = `users/${uid}/gamification/state`;
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'gamification', 'state'));
    if (!snap.exists()) return { ...EMPTY_GAMIFICATION_STATE };
    return sanitizeGamificationState(snap.data() as Partial<GamificationState>);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveUserGamificationToFirestore(
  uid: string,
  state: GamificationState
): Promise<void> {
  if (!VALID_FIRESTORE_ID_RE.test(uid)) return;
  const clean = sanitizeGamificationState(state);
  const path = `users/${uid}/gamification/state`;
  try {
    await setDoc(doc(db, 'users', uid, 'gamification', 'state'), {
      uid,
      totalXp: clean.totalXp,
      studyXp: clean.studyXp,
      examXp: clean.examXp,
      workXp: clean.workXp,
      unlockedMedalIds: clean.unlockedMedalIds.slice(0, MAX_CLOUD_MEDAL_IDS),
      medalUnlockedAt: clean.medalUnlockedAt,
      streakDays: clean.streakDays,
      longestStreak: clean.longestStreak,
      lastActiveDate: clean.lastActiveDate.slice(0, 10),
      updatedAtMs: clean.updatedAtMs || Date.now(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchUserUsageLogsFromFirestore(
  uid: string
): Promise<UsageLogEntry[]> {
  if (!VALID_FIRESTORE_ID_RE.test(uid)) return [];
  const path = `users/${uid}/usageLogs`;
  try {
    const snap = await getDocs(
      query(
        collection(db, path),
        where('uid', '==', uid),
        limit(250)
      )
    );
    return snap.docs
      .map((d) => {
        const raw = d.data();
        return sanitizeUsageLog({
          id: String(raw.id || d.id),
          section: raw.section as UsageLogEntry['section'],
          startedAtMs: Number(raw.startedAtMs) || Date.now(),
          endedAtMs: Number(raw.endedAtMs) || Number(raw.startedAtMs) || Date.now(),
          durationSec: Number(raw.durationSec) || 0,
        });
      })
      .sort((a, b) => b.startedAtMs - a.startedAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function upsertUsageLogInFirestore(
  uid: string,
  entry: UsageLogEntry
): Promise<void> {
  if (!VALID_FIRESTORE_ID_RE.test(uid)) return;
  const clean = sanitizeUsageLog(entry);
  if (!VALID_FIRESTORE_ID_RE.test(clean.id)) return;
  const path = `users/${uid}/usageLogs/${clean.id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'usageLogs', clean.id), {
      uid,
      id: clean.id,
      section: clean.section,
      startedAtMs: clean.startedAtMs,
      endedAtMs: clean.endedAtMs,
      durationSec: clean.durationSec,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteUsageLogInFirestore(
  uid: string,
  logId: string
): Promise<void> {
  if (!VALID_FIRESTORE_ID_RE.test(uid) || !VALID_FIRESTORE_ID_RE.test(logId)) return;
  const path = `users/${uid}/usageLogs/${logId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'usageLogs', logId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function deleteUsageLogsBatchInFirestore(
  uid: string,
  logIds: string[]
): Promise<void> {
  if (!VALID_FIRESTORE_ID_RE.test(uid) || logIds.length === 0) return;
  const safeIds = logIds.filter((id) => VALID_FIRESTORE_ID_RE.test(id));
  const chunkSize = 400;
  for (let i = 0; i < safeIds.length; i += chunkSize) {
    const chunk = safeIds.slice(i, i + chunkSize);
    const batch = writeBatch(db);
    for (const id of chunk) {
      batch.delete(doc(db, 'users', uid, 'usageLogs', id));
    }
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `users/${uid}/usageLogs`);
    }
  }
}

export async function fetchOfficialCompetitionsFromFirestore(): Promise<
  CompetitionProgram[]
> {
  const path = 'competitions';
  try {
    const snap = await getDocs(
      query(
        collection(db, path),
        where('visibility', '==', 'public'),
        limit(60)
      )
    );
    return snap.docs
      .map((d) => {
        const raw = d.data();
        return sanitizeCompetitionProgram({
          id: String(raw.id || d.id),
          title: typeof raw.title === 'string' ? raw.title : '',
          description: typeof raw.description === 'string' ? raw.description : undefined,
          track: raw.track as CompetitionProgram['track'],
          scope: 'official',
          subject: typeof raw.subject === 'string' ? raw.subject : 'all',
          gradeLevel: typeof raw.gradeLevel === 'string' ? raw.gradeLevel : 'all',
          categoryId: typeof raw.categoryId === 'string' ? raw.categoryId : 'all',
          questionType: raw.questionType as CompetitionProgram['questionType'],
          shuffleOptions: raw.shuffleOptions !== false,
          rounds: Array.isArray(raw.rounds) ? (raw.rounds as CompetitionProgram['rounds']) : undefined,
          thresholds:
            raw.thresholds && typeof raw.thresholds === 'object'
              ? (raw.thresholds as CompetitionProgram['thresholds'])
              : undefined,
          createdBy: typeof raw.createdBy === 'string' ? raw.createdBy : undefined,
          createdAtMs: Number(raw.createdAtMs) || 0,
          updatedAtMs: Number(raw.updatedAtMs) || 0,
        });
      })
      .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function upsertOfficialCompetitionInFirestore(
  program: CompetitionProgram,
  uid: string
): Promise<void> {
  if (!VALID_FIRESTORE_ID_RE.test(uid)) return;
  const clean = sanitizeCompetitionProgram({ ...program, scope: 'official', createdBy: uid });
  if (!VALID_FIRESTORE_ID_RE.test(clean.id)) return;
  const path = `competitions/${clean.id}`;
  const docRef = doc(db, 'competitions', clean.id);
  const safeCategoryId = VALID_FIRESTORE_ID_RE.test(clean.categoryId)
    ? clean.categoryId
    : 'all';
  const payloadRounds = clean.rounds.map((r) => ({
    id: r.id,
    index: r.index,
    title: r.title.slice(0, 80),
    shortTitle: r.shortTitle.slice(0, 40),
    subtitle: r.subtitle.slice(0, 120),
    difficultyFocus: r.difficultyFocus,
    questionCount: r.questionCount,
    durationMinutes: r.durationMinutes,
    passPercent: r.passPercent,
    ...(r.manualQuestionIds && r.manualQuestionIds.length > 0
      ? { manualQuestionIds: r.manualQuestionIds.slice(0, 50) }
      : {}),
  }));
  const payloadThresholds: Record<string, number> = {
    tier1: clean.thresholds.tier1,
    tier2: clean.thresholds.tier2,
    tier3: clean.thresholds.tier3,
    ...(typeof clean.thresholds.tier4 === 'number'
      ? { tier4: clean.thresholds.tier4 }
      : {}),
  };
  try {
    const existingSnap = await getDoc(docRef);
    if (existingSnap.exists()) {
      await updateDoc(docRef, {
        title: clean.title,
        description: (clean.description || '').slice(0, 400),
        track: clean.track,
        subject: clean.subject,
        gradeLevel: clean.gradeLevel,
        categoryId: safeCategoryId,
        questionType: clean.questionType,
        shuffleOptions: clean.shuffleOptions,
        rounds: payloadRounds,
        thresholds: payloadThresholds,
        updatedAtMs: Date.now(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(docRef, {
        id: clean.id,
        title: clean.title,
        description: (clean.description || '').slice(0, 400),
        track: clean.track,
        scope: 'official',
        subject: clean.subject,
        gradeLevel: clean.gradeLevel,
        categoryId: safeCategoryId,
        questionType: clean.questionType,
        shuffleOptions: clean.shuffleOptions,
        rounds: payloadRounds,
        thresholds: payloadThresholds,
        visibility: 'public',
        createdBy: uid,
        createdAtMs: clean.createdAtMs,
        updatedAtMs: Date.now(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteOfficialCompetitionInFirestore(
  compId: string
): Promise<void> {
  if (!VALID_FIRESTORE_ID_RE.test(compId)) return;
  const path = `competitions/${compId}`;
  try {
    await deleteDoc(doc(db, 'competitions', compId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchCompetitionLeaderboardFromFirestore(
  compId: string
): Promise<CompetitionLeaderboardEntry[]> {
  if (!VALID_FIRESTORE_ID_RE.test(compId)) return [];
  const path = `competitions/${compId}/entries`;
  try {
    const snap = await getDocs(
      query(
        collection(db, path),
        where('visibility', '==', 'public'),
        limit(100)
      )
    );
    const items: CompetitionLeaderboardEntry[] = snap.docs.map((d) => {
      const raw = d.data();
      return {
        uid: String(raw.uid || d.id),
        competitionId: String(raw.competitionId || compId),
        displayName: String(raw.displayName || 'អ្នកសិក្សា').slice(0, 120),
        photoURL: typeof raw.photoURL === 'string' ? raw.photoURL.slice(0, 500) : '',
        highestRoundIndex: Math.max(0, Math.min(3, Math.round(Number(raw.highestRoundIndex) || 0))),
        finalScorePercent: Math.max(0, Math.min(100, Math.round(Number(raw.finalScorePercent) || 0))),
        totalDurationSec: Math.max(0, Math.min(86400, Math.round(Number(raw.totalDurationSec) || 0))),
        awardTier: typeof raw.awardTier === 'string' ? raw.awardTier.slice(0, 40) : '',
        awardLabel: typeof raw.awardLabel === 'string' ? raw.awardLabel.slice(0, 80) : '',
        completed: Boolean(raw.completed),
        updatedAtMs: Number(raw.updatedAtMs) || 0,
      };
    });
    return sortCompetitionEntries(items);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function upsertCompetitionEntryInFirestore(
  entry: CompetitionLeaderboardEntry
): Promise<void> {
  if (
    !VALID_FIRESTORE_ID_RE.test(entry.competitionId) ||
    !VALID_FIRESTORE_ID_RE.test(entry.uid)
  ) {
    return;
  }
  const path = `competitions/${entry.competitionId}/entries/${entry.uid}`;
  try {
    await setDoc(doc(db, 'competitions', entry.competitionId, 'entries', entry.uid), {
      uid: entry.uid,
      competitionId: entry.competitionId,
      displayName: (entry.displayName || 'អ្នកសិក្សា').trim().slice(0, 120) || 'អ្នកសិក្សា',
      photoURL: (entry.photoURL || '').slice(0, 500),
      highestRoundIndex: Math.max(0, Math.min(3, Math.round(entry.highestRoundIndex))),
      finalScorePercent: Math.max(0, Math.min(100, Math.round(entry.finalScorePercent))),
      totalDurationSec: Math.max(0, Math.min(86400, Math.round(entry.totalDurationSec))),
      awardTier: (entry.awardTier || '').slice(0, 40),
      awardLabel: (entry.awardLabel || '').slice(0, 80),
      completed: Boolean(entry.completed),
      visibility: 'public',
      updatedAtMs: Math.max(0, Math.floor(entry.updatedAtMs || Date.now())),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchUserCompetitionAwardsFromFirestore(
  uid: string
): Promise<CompetitionAwardRecord[]> {
  if (!VALID_FIRESTORE_ID_RE.test(uid)) return [];
  const path = `users/${uid}/competitionAwards`;
  try {
    const snap = await getDocs(
      query(
        collection(db, path),
        where('uid', '==', uid),
        limit(120)
      )
    );
    return snap.docs
      .map((d) => sanitizeCompetitionAward({ ...d.data(), id: String(d.data().id || d.id) }))
      .sort((a, b) => b.awardedAtMs - a.awardedAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function upsertCompetitionAwardInFirestore(
  uid: string,
  award: CompetitionAwardRecord
): Promise<void> {
  if (!VALID_FIRESTORE_ID_RE.test(uid)) return;
  const clean = sanitizeCompetitionAward({ ...award, uid });
  if (!VALID_FIRESTORE_ID_RE.test(clean.id)) return;
  const safeCompId = VALID_FIRESTORE_ID_RE.test(clean.competitionId)
    ? clean.competitionId
    : 'solo';
  const path = `users/${uid}/competitionAwards/${clean.id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'competitionAwards', clean.id), {
      uid,
      id: clean.id,
      competitionId: safeCompId,
      competitionTitle: clean.competitionTitle,
      track: clean.track,
      awardTier: clean.awardTier,
      awardLabel: clean.awardLabel,
      ...(typeof clean.rankNumber === 'number' ? { rankNumber: clean.rankNumber } : {}),
      overallPercentage: clean.overallPercentage,
      roundScores: clean.roundScores,
      totalDurationSec: clean.totalDurationSec,
      recipientName: clean.recipientName,
      certificateCode: clean.certificateCode,
      awardedAtMs: clean.awardedAtMs,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteCompetitionAwardInFirestore(
  uid: string,
  awardId: string
): Promise<void> {
  if (!VALID_FIRESTORE_ID_RE.test(uid) || !VALID_FIRESTORE_ID_RE.test(awardId)) return;
  const path = `users/${uid}/competitionAwards/${awardId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'competitionAwards', awardId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}




