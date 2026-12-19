import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import { handleFirestoreError, OperationType } from '../lib/firestoreError';
import {
  DEFAULT_NAMESPACES,
  isValidExpLabel,
  isValidPublicDomain,
  makeExpNameId,
  makePublicDomainId,
  normalizeDomain,
  sanitizeId,
  validateDnsRecordInput,
  VALIDATION_LIMITS,
} from '../lib/validation';
import type {
  AuditLogEntry,
  DnsRecordItem,
  DnsRecordType,
  ExperimentalName,
  ExperimentalNamespace,
  ExperimentalNameStatus,
  ManagedPublicDomain,
  PublicVerificationStatus,
  UserProfile,
  UserRole,
} from '../types/dns';

function makeRandomId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
      : `${Date.now()}${Math.floor(Math.random() * 10000)}`;
  return sanitizeId(`${prefix}_${rand}`);
}

export async function writeAuditLog(params: {
  actorId: string;
  actorLabel: string;
  action: string;
  targetType: AuditLogEntry['targetType'];
  targetId: string;
  summary: string;
}): Promise<void> {
  const id = makeRandomId('log');
  const path = `auditLogs/${id}`;
  try {
    await setDoc(doc(db, 'auditLogs', id), {
      id,
      actorId: params.actorId,
      actorLabel: params.actorLabel.slice(0, VALIDATION_LIMITS.displayNameMax) || 'User',
      action: params.action.slice(0, 64),
      targetType: params.targetType,
      targetId: sanitizeId(params.targetId),
      summary: params.summary.slice(0, 240),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    // Do not block primary user flow if audit write fails, but emit structured diagnostic
    console.warn('Audit log write skipped:', path, err);
  }
}

/* ---------------- Namespaces ---------------- */

export async function listNamespaces(): Promise<ExperimentalNamespace[]> {
  try {
    const snap = await getDocs(query(collection(db, 'namespaces'), limit(25)));
    if (snap.empty) {
      return DEFAULT_NAMESPACES.map((ns) => ({ ...ns }));
    }
    return snap.docs.map((d) => d.data() as ExperimentalNamespace);
  } catch (err) {
    console.warn('Falling back to default namespaces list:', err);
    return DEFAULT_NAMESPACES.map((ns) => ({ ...ns }));
  }
}

export async function seedDefaultNamespaces(): Promise<void> {
  try {
    const batch = writeBatch(db);
    for (const ns of DEFAULT_NAMESPACES) {
      batch.set(doc(db, 'namespaces', ns.id), {
        id: ns.id,
        tld: ns.tld,
        label: ns.label,
        description: ns.description,
        enabled: ns.enabled,
        maxLabelLength: ns.maxLabelLength,
        createdAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'namespaces');
  }
}

export async function upsertNamespace(input: {
  tld: string;
  description: string;
  enabled: boolean;
  maxLabelLength: number;
}): Promise<void> {
  const tld = input.tld.trim().toLowerCase().replace(/^\./, '');
  if (!/^[a-z]{2,24}$/.test(tld)) {
    throw new Error('Namespace suffix must be 2–24 lowercase letters only.');
  }
  const ref = doc(db, 'namespaces', tld);
  const path = `namespaces/${tld}`;
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        label: `.${tld}`,
        description: input.description.trim().slice(0, VALIDATION_LIMITS.descriptionMax),
        enabled: input.enabled,
        maxLabelLength: Math.min(48, Math.max(8, Math.round(input.maxLabelLength))),
      });
    } else {
      await setDoc(ref, {
        id: tld,
        tld,
        label: `.${tld}`,
        description: input.description.trim().slice(0, VALIDATION_LIMITS.descriptionMax),
        enabled: input.enabled,
        maxLabelLength: Math.min(48, Math.max(8, Math.round(input.maxLabelLength))),
        createdAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

/* ---------------- Experimental Names (TREVORA Name Network) ---------------- */

export async function checkExpNameAvailability(
  label: string,
  tld: string,
): Promise<{ exists: boolean; record: ExperimentalName | null }> {
  const id = makeExpNameId(label, tld);
  const path = `expNames/${id}`;
  try {
    const snap = await getDoc(doc(db, 'expNames', id));
    if (!snap.exists()) return { exists: false, record: null };
    return { exists: true, record: snap.data() as ExperimentalName };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function listMyExpNames(ownerId: string): Promise<ExperimentalName[]> {
  try {
    const q = query(collection(db, 'expNames'), where('ownerId', '==', ownerId), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as ExperimentalName);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'expNames');
  }
}

export async function listAllExpNamesAdmin(): Promise<ExperimentalName[]> {
  try {
    const q = query(collection(db, 'expNames'), limit(150));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as ExperimentalName);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'expNames');
  }
}

export async function registerExpName(params: {
  label: string;
  tld: string;
  description: string;
  ownerId: string;
  ownerDisplay: string;
}): Promise<ExperimentalName> {
  const label = params.label.trim().toLowerCase();
  const tld = params.tld.trim().toLowerCase().replace(/^\./, '');
  if (!isValidExpLabel(label)) {
    throw new Error('Label must be 2–48 lowercase letters, digits, or internal hyphens.');
  }
  if (!/^[a-z]{2,24}$/.test(tld)) {
    throw new Error('Invalid experimental namespace suffix.');
  }

  const id = makeExpNameId(label, tld);
  const fqdn = `${label}.${tld}`;
  const path = `expNames/${id}`;
  const ref = doc(db, 'expNames', id);

  try {
    await runTransaction(db, async (tx) => {
      const existing = await tx.get(ref);
      if (existing.exists()) {
        throw new Error(`${fqdn} is already registered inside TREVORA Name Network.`);
      }
      tx.set(ref, {
        id,
        label,
        tld,
        fqdn,
        ownerId: params.ownerId,
        ownerDisplay: (params.ownerDisplay.trim() || 'Member').slice(
          0,
          VALIDATION_LIMITS.displayNameMax,
        ),
        status: 'active',
        description: params.description.trim().slice(0, VALIDATION_LIMITS.descriptionMax),
        recordCount: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });
  } catch (err) {
    if (err instanceof Error && err.message.includes('already registered')) {
      throw err;
    }
    handleFirestoreError(err, OperationType.CREATE, path);
  }

  await writeAuditLog({
    actorId: params.ownerId,
    actorLabel: params.ownerDisplay,
    action: 'exp_name.registered',
    targetType: 'expName',
    targetId: id,
    summary: `Registered experimental name ${fqdn} in TREVORA Name Network.`,
  });

  return {
    id,
    label,
    tld,
    fqdn,
    ownerId: params.ownerId,
    ownerDisplay: params.ownerDisplay,
    status: 'active',
    description: params.description.trim(),
    recordCount: 0,
  };
}

export async function updateExpNameStatusAdmin(params: {
  nameId: string;
  status: ExperimentalNameStatus;
  actorId: string;
  actorLabel: string;
}): Promise<void> {
  const path = `expNames/${params.nameId}`;
  try {
    await updateDoc(doc(db, 'expNames', params.nameId), {
      status: params.status,
      updatedAt: serverTimestamp(),
    });
    await writeAuditLog({
      actorId: params.actorId,
      actorLabel: params.actorLabel,
      action: `exp_name.status_${params.status}`,
      targetType: 'expName',
      targetId: params.nameId,
      summary: `Set experimental name status to ${params.status}.`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteExpName(
  nameId: string,
  actorId: string,
  actorLabel: string,
): Promise<void> {
  const path = `expNames/${nameId}`;
  try {
    const recSnap = await getDocs(query(collection(db, 'expNames', nameId, 'records'), limit(100)));
    const batch = writeBatch(db);
    for (const r of recSnap.docs) {
      batch.delete(r.ref);
    }
    batch.delete(doc(db, 'expNames', nameId));
    await batch.commit();
    await writeAuditLog({
      actorId,
      actorLabel,
      action: 'exp_name.deleted',
      targetType: 'expName',
      targetId: nameId,
      summary: `Deleted experimental name ${nameId} and ${recSnap.size} associated record(s).`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

/* ---------------- Tracked Public Domains ---------------- */

export async function listMyPublicDomains(ownerId: string): Promise<ManagedPublicDomain[]> {
  try {
    const q = query(collection(db, 'publicDomains'), where('ownerId', '==', ownerId), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as ManagedPublicDomain);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'publicDomains');
  }
}

export async function listAllPublicDomainsAdmin(): Promise<ManagedPublicDomain[]> {
  try {
    const q = query(collection(db, 'publicDomains'), limit(150));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as ManagedPublicDomain);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'publicDomains');
  }
}

export async function addPublicDomain(params: {
  fqdn: string;
  registrarNote: string;
  ownerId: string;
  ownerLabel: string;
}): Promise<ManagedPublicDomain> {
  const clean = normalizeDomain(params.fqdn);
  if (!isValidPublicDomain(clean)) {
    throw new Error('Enter a valid public domain name (for example, example.com).');
  }
  const id = makePublicDomainId(clean);
  const path = `publicDomains/${id}`;
  const ref = doc(db, 'publicDomains', id);

  try {
    await runTransaction(db, async (tx) => {
      const existing = await tx.get(ref);
      if (existing.exists()) {
        throw new Error(`${clean} is already tracked in this database.`);
      }
      tx.set(ref, {
        id,
        fqdn: clean,
        ownerId: params.ownerId,
        registrarNote: params.registrarNote.trim().slice(0, VALIDATION_LIMITS.registrarNoteMax),
        verificationStatus: 'unverified',
        lastCheckedAt: '',
        nameservers: [],
        recordCount: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });
  } catch (err) {
    if (err instanceof Error && err.message.includes('already tracked')) {
      throw err;
    }
    handleFirestoreError(err, OperationType.CREATE, path);
  }

  await writeAuditLog({
    actorId: params.ownerId,
    actorLabel: params.ownerLabel,
    action: 'public_domain.tracked',
    targetType: 'publicDomain',
    targetId: id,
    summary: `Added public domain blueprint ${clean}.`,
  });

  return {
    id,
    fqdn: clean,
    ownerId: params.ownerId,
    registrarNote: params.registrarNote.trim(),
    verificationStatus: 'unverified',
    lastCheckedAt: '',
    nameservers: [],
    recordCount: 0,
  };
}

export async function updatePublicDomainVerification(params: {
  domainId: string;
  verificationStatus: PublicVerificationStatus;
  lastCheckedAt: string;
  nameservers: string[];
}): Promise<void> {
  const path = `publicDomains/${params.domainId}`;
  try {
    await updateDoc(doc(db, 'publicDomains', params.domainId), {
      verificationStatus: params.verificationStatus,
      lastCheckedAt: params.lastCheckedAt.slice(0, 40),
      nameservers: params.nameservers.slice(0, VALIDATION_LIMITS.maxNameservers),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deletePublicDomain(
  domainId: string,
  actorId: string,
  actorLabel: string,
): Promise<void> {
  const path = `publicDomains/${domainId}`;
  try {
    const recSnap = await getDocs(
      query(collection(db, 'publicDomains', domainId, 'records'), limit(100)),
    );
    const batch = writeBatch(db);
    for (const r of recSnap.docs) {
      batch.delete(r.ref);
    }
    batch.delete(doc(db, 'publicDomains', domainId));
    await batch.commit();
    await writeAuditLog({
      actorId,
      actorLabel,
      action: 'public_domain.deleted',
      targetType: 'publicDomain',
      targetId: domainId,
      summary: `Removed tracked public domain ${domainId} and ${recSnap.size} blueprint record(s).`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

/* ---------------- DNS Records Subcollections ---------------- */

export type ZoneCollection = 'expNames' | 'publicDomains';

export async function listZoneRecords(
  parentCollection: ZoneCollection,
  parentId: string,
): Promise<DnsRecordItem[]> {
  const path = `${parentCollection}/${parentId}/records`;
  try {
    const snap = await getDocs(query(collection(db, path), limit(100)));
    return snap.docs.map((d) => d.data() as DnsRecordItem);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function saveZoneRecord(params: {
  parentCollection: ZoneCollection;
  parentId: string;
  ownerId: string;
  actorLabel: string;
  recordId?: string;
  type: DnsRecordType;
  name: string;
  value: string;
  ttl: number;
  priority: number;
  comment: string;
}): Promise<DnsRecordItem> {
  const validationError = validateDnsRecordInput({
    type: params.type,
    name: params.name,
    value: params.value,
    ttl: params.ttl,
    priority: params.priority,
    comment: params.comment,
  });
  if (validationError) throw new Error(validationError);

  const isUpdate = Boolean(params.recordId);
  const id = params.recordId || makeRandomId('rec');
  const colPath = `${params.parentCollection}/${params.parentId}/records`;
  const recRef = doc(db, colPath, id);
  const parentRef = doc(db, params.parentCollection, params.parentId);

  const cleanHost = params.name.trim().toLowerCase();
  const cleanValue = params.value.trim();
  const cleanComment = params.comment.trim().slice(0, VALIDATION_LIMITS.recordCommentMax);
  const cleanPriority = params.type === 'MX' ? Math.round(params.priority) : 0;

  try {
    if (isUpdate) {
      await updateDoc(recRef, {
        type: params.type,
        name: cleanHost,
        value: cleanValue,
        ttl: Math.round(params.ttl),
        priority: cleanPriority,
        comment: cleanComment,
        updatedAt: serverTimestamp(),
      });
    } else {
      const batch = writeBatch(db);
      batch.set(recRef, {
        id,
        type: params.type,
        name: cleanHost,
        value: cleanValue,
        ttl: Math.round(params.ttl),
        priority: cleanPriority,
        comment: cleanComment,
        ownerId: params.ownerId,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.update(parentRef, {
        recordCount: increment(1),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
    }
  } catch (err) {
    handleFirestoreError(err, isUpdate ? OperationType.UPDATE : OperationType.CREATE, `${colPath}/${id}`);
  }

  await writeAuditLog({
    actorId: params.ownerId,
    actorLabel: params.actorLabel,
    action: isUpdate ? 'record.updated' : 'record.created',
    targetType: 'record',
    targetId: id,
    summary: `${isUpdate ? 'Updated' : 'Added'} ${params.type} record (${cleanHost} → ${cleanValue.slice(0, 60)}) in ${params.parentId}.`,
  });

  return {
    id,
    type: params.type,
    name: cleanHost,
    value: cleanValue,
    ttl: Math.round(params.ttl),
    priority: cleanPriority,
    comment: cleanComment,
    ownerId: params.ownerId,
  };
}

export async function deleteZoneRecord(params: {
  parentCollection: ZoneCollection;
  parentId: string;
  recordId: string;
  actorId: string;
  actorLabel: string;
}): Promise<void> {
  const recPath = `${params.parentCollection}/${params.parentId}/records/${params.recordId}`;
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, recPath));
    batch.update(doc(db, params.parentCollection, params.parentId), {
      recordCount: increment(-1),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    await writeAuditLog({
      actorId: params.actorId,
      actorLabel: params.actorLabel,
      action: 'record.deleted',
      targetType: 'record',
      targetId: params.recordId,
      summary: `Deleted record ${params.recordId} from ${params.parentId}.`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, recPath);
  }
}

/* ---------------- Admin Users & Audit Logs ---------------- */

export async function listUsersAdmin(): Promise<UserProfile[]> {
  try {
    const snap = await getDocs(query(collection(db, 'users'), limit(100)));
    return snap.docs.map((d) => d.data() as UserProfile);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'users');
  }
}

export async function setUserRoleAdmin(params: {
  targetUser: UserProfile;
  newRole: UserRole;
  actorId: string;
  actorLabel: string;
}): Promise<void> {
  const userRef = doc(db, 'users', params.targetUser.uid);
  const adminRef = doc(db, 'admins', params.targetUser.uid);
  try {
    const batch = writeBatch(db);
    batch.update(userRef, {
      role: params.newRole,
      updatedAt: serverTimestamp(),
    });
    if (params.newRole === 'admin') {
      batch.set(adminRef, {
        uid: params.targetUser.uid,
        email: params.targetUser.email,
        grantedBy: params.actorId,
        grantedAt: serverTimestamp(),
      });
    } else {
      batch.delete(adminRef);
    }
    await batch.commit();
    await writeAuditLog({
      actorId: params.actorId,
      actorLabel: params.actorLabel,
      action: `user.role_${params.newRole}`,
      targetType: 'user',
      targetId: params.targetUser.uid,
      summary: `Updated role for ${params.targetUser.displayName} to ${params.newRole}.`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${params.targetUser.uid}`);
  }
}

export async function listAuditLogsAdmin(): Promise<AuditLogEntry[]> {
  try {
    const snap = await getDocs(query(collection(db, 'auditLogs'), limit(100)));
    return snap.docs
      .map((d) => d.data() as AuditLogEntry)
      .sort((a, b) => {
        const ta = getTimeMillis(a.createdAt);
        const tb = getTimeMillis(b.createdAt);
        return tb - ta;
      });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'auditLogs');
  }
}

export function getTimeMillis(val: unknown): number {
  if (!val) return 0;
  if (typeof val === 'string') return Date.parse(val) || 0;
  if (typeof val === 'object' && 'toMillis' in val && typeof val.toMillis === 'function') {
    return val.toMillis();
  }
  if (typeof val === 'object' && 'seconds' in val && typeof val.seconds === 'number') {
    return val.seconds * 1000;
  }
  return 0;
}

export function formatTimestamp(val: unknown): string {
  const ms = getTimeMillis(val);
  if (!ms) return '—';
  return new Date(ms).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export async function removeOrphanRecordCountSync(
  parentCollection: ZoneCollection,
  parentId: string,
  actualCount: number,
): Promise<void> {
  try {
    await updateDoc(doc(db, parentCollection, parentId), {
      recordCount: Math.max(0, Math.min(100, actualCount)),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // non-fatal sync
  }
}

export async function checkRecordExists(
  parentCollection: ZoneCollection,
  parentId: string,
  recordId: string,
): Promise<boolean> {
  const snap = await getDoc(doc(db, parentCollection, parentId, 'records', recordId));
  return snap.exists();
}

export async function deleteSingleRecordDirect(path: string): Promise<void> {
  await deleteDoc(doc(db, path));
}
