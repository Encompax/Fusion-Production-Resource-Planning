const test = require('node:test');
const assert = require('node:assert/strict');
const {
  AuthenticationError,
  AuthorizationError,
  authenticateRequest,
  buildWorkspaceScope,
  profileContext
} = require('../apps/api/encompax-auth');

function servicesFor(profile, decoded = { uid: 'owner-1' }) {
  return {
    auth: { verifyIdToken: async () => decoded },
    db: {
      doc: () => ({
        get: async () => ({ exists: !!profile, data: () => profile || {} })
      })
    }
  };
}

test('Fusion authentication requires a bearer token', async () => {
  await assert.rejects(
    authenticateRequest({ headers: {} }, servicesFor({})),
    AuthenticationError
  );
});

test('Fusion scope and operating model come from the verified profile', async () => {
  const profile = {
    organization: 'Example Company',
    orgScope: 'example-company',
    fusionOperatingModel: 'manufacturing',
    moduleAccess: { fusion: 'active' }
  };
  const context = await authenticateRequest(
    { headers: { authorization: 'Bearer verified-token' } },
    servicesFor(profile)
  );
  assert.equal(context.uid, 'owner-1');
  assert.equal(context.orgScope, 'example-company');
  assert.equal(context.fusionOperatingModel, 'manufacturing');
  assert.equal(context.profile, profile);
  assert.deepEqual(buildWorkspaceScope(context), {
    workspaceKey: 'example-company',
    organizationName: 'Example Company',
    ownerUid: 'owner-1',
    operatingModel: 'manufacturing'
  });
});

test('Fusion rejects inactive access and invalid operating models', () => {
  assert.throws(
    () => profileContext('owner-1', { orgScope: 'example', moduleAccess: { fusion: 'pending' }, fusionOperatingModel: 'distribution' }),
    AuthorizationError
  );
  assert.throws(
    () => profileContext('owner-1', { orgScope: 'example', moduleAccess: { fusion: 'active' }, fusionOperatingModel: 'multi-site' }),
    AuthorizationError
  );
});
