const { test, beforeEach } = require('node:test');
const assert = require('node:assert');

// Stub the prisma module before user.service loads it.
const store = new Map();
let idCounter = 0;

const fakePrisma = {
  userProfile: {
    findUnique: async ({ where }) => {
      if (where.email) {
        for (const p of store.values()) if (p.email === where.email) return p;
        return null;
      }
      if (where.id) return store.get(where.id) || null;
      return null;
    },
    create: async ({ data }) => {
      const profile = {
        id: `id-${++idCounter}`,
        isActive: true,
        createdAt: new Date(),
        updatedAt: new Date(),
        ...data,
      };
      store.set(profile.id, profile);
      return profile;
    },
    update: async ({ where, data }) => {
      let target = null;
      for (const p of store.values()) {
        if ((where.email && p.email === where.email) || (where.id && p.id === where.id)) {
          target = p;
          break;
        }
      }
      if (!target) throw new Error('not found');
      Object.assign(target, data, { updatedAt: new Date() });
      return target;
    },
  },
};

const prismaPath = require.resolve('../src/config/prisma');
require.cache[prismaPath] = {
  id: prismaPath,
  filename: prismaPath,
  loaded: true,
  exports: fakePrisma,
};

const userService = require('../src/services/user.service');

beforeEach(() => {
  store.clear();
  idCounter = 0;
});

test('createProfile saves profile keyed by JWT email, ignoring body email', async () => {
  const profile = await userService.createProfile('alice@example.com', {
    fullName: 'Alice',
    email: 'mallory@example.com', // must be ignored
    phone: '123',
  });

  assert.strictEqual(profile.email, 'alice@example.com');
  assert.strictEqual(profile.fullName, 'Alice');
});

test('createProfile rejects missing fullName', async () => {
  await assert.rejects(
    () => userService.createProfile('a@b.com', {}),
    (err) => err.statusCode === 400
  );
});

test('createProfile rejects duplicate profile', async () => {
  await userService.createProfile('a@b.com', { fullName: 'A' });
  await assert.rejects(
    () => userService.createProfile('a@b.com', { fullName: 'B' }),
    (err) => err.statusCode === 409
  );
});

test('getMyProfile returns 404 when missing', async () => {
  await assert.rejects(
    () => userService.getMyProfile('ghost@b.com'),
    (err) => err.statusCode === 404
  );
});

test('getProfileById hides private fields from other users', async () => {
  const created = await userService.createProfile('owner@b.com', {
    fullName: 'Owner', phone: '999',
  });

  const publicView = await userService.getProfileById(created.id, {
    email: 'other@b.com', role: 'USER',
  });
  assert.strictEqual(publicView.phone, undefined);
  assert.strictEqual(publicView.email, undefined);

  const adminView = await userService.getProfileById(created.id, {
    email: 'admin@b.com', role: 'ADMIN',
  });
  assert.strictEqual(adminView.phone, '999');
});

test('deleteMyProfile soft-deletes and blocks further reads', async () => {
  await userService.createProfile('a@b.com', { fullName: 'A' });
  await userService.deleteMyProfile('a@b.com');

  await assert.rejects(
    () => userService.getMyProfile('a@b.com'),
    (err) => err.statusCode === 404
  );
});

test('createProfile reactivates a soft-deleted profile', async () => {
  await userService.createProfile('a@b.com', { fullName: 'Old Name', phone: '111' });
  await userService.deleteMyProfile('a@b.com');

  const revived = await userService.createProfile('a@b.com', {
    fullName: 'New Name', phone: '222',
  });

  assert.strictEqual(revived.fullName, 'New Name');
  assert.strictEqual(revived.phone, '222');

  // And the profile is readable again.
  const fetched = await userService.getMyProfile('a@b.com');
  assert.strictEqual(fetched.fullName, 'New Name');
});
