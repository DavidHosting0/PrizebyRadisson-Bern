import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { canSeeGuide, defaultGuideAccess, isAdminGuide, normalizeGuideAccess, sameGuideAccess } from './guide-access';

describe('isAdminGuide', () => {
  it('treats the admin topic and the audience "Admins" as admin guides', () => {
    assert.equal(isAdminGuide({ topic: 'admin', audience: 'Admins' }), true);
    assert.equal(isAdminGuide({ topic: 'admin', audience: null }), true);
    assert.equal(isAdminGuide({ topic: 'puzzel', audience: 'Admins' }), true);
    assert.equal(isAdminGuide({ topic: 'planung', audience: ' admin ' }), true);
  });

  it('leaves guides for other teams open', () => {
    assert.equal(isAdminGuide({ topic: 'gaeste', audience: 'Rezeption' }), false);
    assert.equal(isAdminGuide({ topic: 'inventur', audience: 'Hotel-Administration' }), false);
    assert.equal(isAdminGuide({ topic: 'grundlagen', audience: null }), false);
  });
});

describe('defaultGuideAccess', () => {
  it('opens normal guides to everyone and hides admin guides', () => {
    assert.deepEqual(defaultGuideAccess({ topic: 'gaeste', audience: 'Rezeption' }), { everyone: true, roleIds: [] });
    assert.deepEqual(defaultGuideAccess({ topic: 'admin', audience: 'Admins' }), { everyone: false, roleIds: [] });
  });
});

describe('canSeeGuide', () => {
  const reception = { isAdmin: false, roleIds: ['r-reception'] };
  const admin = { isAdmin: true, roleIds: [] };

  it('lets admins see every guide', () => {
    assert.equal(canSeeGuide({ everyone: false, roleIds: [] }, admin), true);
  });

  it('shows guides for everyone to every role, also without roles', () => {
    assert.equal(canSeeGuide({ everyone: true, roleIds: [] }, reception), true);
    assert.equal(canSeeGuide({ everyone: true, roleIds: [] }, { isAdmin: false, roleIds: [] }), true);
  });

  it('shows a restricted guide only to the chosen roles', () => {
    assert.equal(canSeeGuide({ everyone: false, roleIds: ['r-supervisor'] }, reception), false);
    assert.equal(canSeeGuide({ everyone: false, roleIds: ['r-supervisor', 'r-reception'] }, reception), true);
    assert.equal(canSeeGuide({ everyone: false, roleIds: [] }, reception), false);
  });
});

describe('normalizeGuideAccess / sameGuideAccess', () => {
  it('sorts and dedupes roles and drops them when everyone sees the guide', () => {
    assert.deepEqual(normalizeGuideAccess({ everyone: false, roleIds: ['b', 'a', 'b'] }), { everyone: false, roleIds: ['a', 'b'] });
    assert.deepEqual(normalizeGuideAccess({ everyone: true, roleIds: ['a'] }), { everyone: true, roleIds: [] });
  });

  it('compares rules regardless of role order', () => {
    assert.equal(sameGuideAccess({ everyone: false, roleIds: ['a', 'b'] }, { everyone: false, roleIds: ['b', 'a'] }), true);
    assert.equal(sameGuideAccess({ everyone: true, roleIds: ['a'] }, { everyone: true, roleIds: [] }), true);
    assert.equal(sameGuideAccess({ everyone: false, roleIds: [] }, { everyone: true, roleIds: [] }), false);
  });
});
