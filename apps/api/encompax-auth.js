const crypto = require('crypto');
const { getApps, initializeApp, applicationDefault } = require('firebase-admin/app');
const { getAuth } = require('firebase-admin/auth');
const { FieldValue, Timestamp, getFirestore } = require('firebase-admin/firestore');

const MODULE_KEY = 'fusion';
const CODE_TTL_SECONDS = 60;
const COLLECTION = 'moduleLaunchCodes';
const OPERATING_MODELS = new Set(['manufacturing', 'distribution']);

class AuthenticationError extends Error {}
class AuthorizationError extends Error {}

function getFirebaseApp() {
  return getApps()[0] || initializeApp({ credential: applicationDefault() });
}

function getServices() {
  const app = getFirebaseApp();
  return { auth: getAuth(app), db: getFirestore(app) };
}

function hashCode(code) {
  return crypto.createHash('sha256').update(code).digest('hex');
}

function profileContext(uid, profile) {
  const access = String(profile.moduleAccess?.[MODULE_KEY] || '').toLowerCase();
  const orgScope = String(profile.orgScope || '').trim();
  const fusionOperatingModel = String(profile.fusionOperatingModel || '').toLowerCase();
  if (access !== 'active') throw new AuthorizationError('Active Fusion access is required for this account.');
  if (!orgScope) throw new AuthorizationError('The Encompax profile has no organization scope.');
  if (!OPERATING_MODELS.has(fusionOperatingModel)) {
    throw new AuthorizationError('Select a Fusion operating model in the Encompax profile before launch.');
  }
  return { uid, orgScope, fusionOperatingModel, profile };
}

function buildWorkspaceScope(context) {
  return {
    workspaceKey: context.orgScope,
    organizationName: context.profile.organization || context.profile.workspaceName || context.orgScope,
    ownerUid: context.uid,
    operatingModel: context.fusionOperatingModel
  };
}

async function authenticateRequest(req, services = getServices()) {
  const [scheme, token] = String(req.headers.authorization || '').split(/\s+/, 2);
  if (scheme?.toLowerCase() !== 'bearer' || !token) throw new AuthenticationError('Authentication required.');

  let decoded;
  try {
    decoded = await services.auth.verifyIdToken(token);
  } catch (error) {
    throw new AuthenticationError('Invalid authentication token.', { cause: error });
  }
  const uid = String(decoded.uid || decoded.sub || '').trim();
  if (!uid) throw new AuthenticationError('The authentication token has no user identity.');

  const snapshot = await services.db.doc(`users/${uid}`).get();
  if (!snapshot.exists) throw new AuthorizationError('The Encompax profile does not exist.');
  return { ...profileContext(uid, snapshot.data() || {}), token: decoded };
}

async function createLaunchCode(context, services = getServices()) {
  const code = crypto.randomBytes(32).toString('base64url');
  await services.db.collection(COLLECTION).doc(hashCode(code)).set({
    uid: context.uid,
    module: MODULE_KEY,
    orgScope: context.orgScope,
    fusionOperatingModel: context.fusionOperatingModel,
    createdAt: FieldValue.serverTimestamp(),
    expiresAt: Timestamp.fromMillis(Date.now() + CODE_TTL_SECONDS * 1000),
    consumedAt: null
  });
  return code;
}

async function redeemLaunchCode(code, services = getServices()) {
  const reference = services.db.collection(COLLECTION).doc(hashCode(code));
  const launch = await services.db.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(reference);
    const data = snapshot.data() || {};
    const expiresAt = data.expiresAt?.toMillis?.() || 0;
    if (!snapshot.exists || data.module !== MODULE_KEY || data.consumedAt || expiresAt <= Date.now()) return null;
    transaction.update(reference, { consumedAt: FieldValue.serverTimestamp() });
    return data;
  });
  if (!launch) throw new AuthenticationError('The launch code is invalid, expired, or already used.');

  const snapshot = await services.db.doc(`users/${launch.uid}`).get();
  if (!snapshot.exists) throw new AuthorizationError('The Encompax profile does not exist.');
  const context = profileContext(launch.uid, snapshot.data() || {});
  if (context.orgScope !== launch.orgScope || context.fusionOperatingModel !== launch.fusionOperatingModel) {
    throw new AuthorizationError('The Fusion profile changed after this launch was authorized.');
  }
  return services.auth.createCustomToken(context.uid, {
    encompaxModule: MODULE_KEY,
    orgScope: context.orgScope,
    fusionOperatingModel: context.fusionOperatingModel
  });
}

module.exports = {
  AuthenticationError,
  AuthorizationError,
  authenticateRequest,
  buildWorkspaceScope,
  createLaunchCode,
  redeemLaunchCode,
  profileContext
};
