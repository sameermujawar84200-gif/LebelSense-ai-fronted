import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import {
  createSessionToken,
  createUserId,
  extractBearerToken,
  hashPassword,
  hashSessionToken,
  isValidEmail,
  normalizeEmail,
  sanitizeSourceField,
  timingSafeEqualString,
  validatePassword,
  verifyPassword,
} from '../config/auth.ts';
import { initSqliteDb } from '../config/database.ts';

function withTempDb(fn: (dbPath: string) => void) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'labelsense-sqlite-'));
  const dbPath = path.join(dir, 'test.sqlite');
  try {
    fn(dbPath);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

test('Auth helpers hash passwords with unique salts and verify safely', () => {
  const h1 = hashPassword('StrongPass123');
  const h2 = hashPassword('StrongPass123');
  assert.ok(h1.startsWith('scrypt$'));
  assert.notEqual(h1, h2, 'each user gets a unique random salt');
  assert.equal(verifyPassword('StrongPass123', h1), true);
  assert.equal(verifyPassword('WrongPass123', h1), false);
  assert.equal(verifyPassword('StrongPass123', 'plaintext'), false);

  assert.equal(normalizeEmail('  Alice@Example.COM  '), 'alice@example.com');
  assert.equal(isValidEmail('alice@example.com'), true);
  assert.equal(isValidEmail('not-an-email'), false);
  assert.ok(validatePassword('short') !== null);
  assert.equal(validatePassword('longenoughpass'), null);

  const token = createSessionToken();
  const hash = hashSessionToken(token);
  assert.notEqual(token, hash);
  assert.equal(extractBearerToken(`Bearer ${token}`), token);
  assert.equal(extractBearerToken('Basic abc'), null);
});

test('SQLite initializes schema and seeds all 502 ingredients from local JSON files', () => {
  withTempDb((dbPath) => {
    const db = initSqliteDb(dbPath);
    try {
      const counts = db.getIngredientCounts();
      assert.equal(counts.food, 202);
      assert.equal(counts.cosmetics, 150);
      assert.equal(counts.supplements, 150);
      assert.equal(counts.all, 502);

      const paraben = db.queryIngredients({ q: 'methylparaben', category: 'cosmetics' });
      assert.ok(paraben.total >= 1);
      assert.equal(paraben.items[0].verified, false);

      // Verify parameterized query safely treats SQL injection string as literal text
      const sqliProbe = db.queryIngredients({ q: "' OR '1'='1" });
      assert.equal(sqliProbe.total, 0);
    } finally {
      db.close();
    }
  });
});

test('SQLite enforces strict per-user isolation for scans, shelf, allergies, settings, and claim checks', () => {
  withTempDb((dbPath) => {
    const db = initSqliteDb(dbPath);
    try {
      const alice = db.createUser({
        id: createUserId(),
        name: 'Alice',
        email: 'Alice@Example.com',
        passwordHash: hashPassword('AlicePass123'),
      });
      assert.equal(alice.ok, true);
      if (!alice.ok) return;

      // Duplicate email rejected case-insensitively
      const dup = db.createUser({
        id: createUserId(),
        name: 'Alice Two',
        email: 'alice@example.com',
        passwordHash: hashPassword('AnotherPass123'),
      });
      assert.equal(dup.ok, false);

      const bob = db.createUser({
        id: createUserId(),
        name: 'Bob',
        email: 'bob@example.com',
        passwordHash: hashPassword('BobPass12345'),
      });
      assert.equal(bob.ok, true);
      if (!bob.ok) return;

      // Sessions store hashed tokens only and honor expiry + logout
      const rawToken = createSessionToken();
      const tokenHash = hashSessionToken(rawToken);
      db.createSession(
        alice.user.id,
        tokenHash,
        new Date(Date.now() + 60_000).toISOString()
      );
      assert.equal(db.getSessionUser(rawToken), null, 'raw token must not match hashed storage');
      assert.equal(db.getSessionUser(tokenHash)?.id, alice.user.id);

      const expiredHash = hashSessionToken(createSessionToken());
      db.createSession(alice.user.id, expiredHash, new Date(Date.now() - 1000).toISOString());
      assert.equal(db.getSessionUser(expiredHash), null, 'expired session must be rejected');

      // Alice saves scan, favorite, family allergy, profile setting, claim check
      // Both users share the SAME scan ID ('shared-demo-id') to test composite PK isolation!
      db.upsertScan(alice.user.id, {
        id: 'shared-demo-id',
        productCategory: 'food',
        name: 'Alice Secret Biscuit',
        brand: 'DemoCo',
        healthScore: 72,
        isFavorite: false,
        scannedAt: '2026-12-22T10:00:00.000Z',
      });
      assert.equal(db.setScanFavorite(alice.user.id, 'shared-demo-id', true), true);

      // Bob cannot see, favorite-toggle, or delete Alice's scan
      assert.equal(db.getAllScans(bob.user.id).length, 0);
      assert.equal(db.setScanFavorite(bob.user.id, 'shared-demo-id', false), false);
      assert.equal(db.deleteScanById(bob.user.id, 'shared-demo-id'), false);
      assert.equal(db.getAllScans(alice.user.id).length, 1);
      assert.equal(db.getAllScans(alice.user.id)[0].isFavorite, true);

      // Bob saves his own scan with the same ID — must NOT overwrite Alice's row
      db.upsertScan(bob.user.id, {
        id: 'shared-demo-id',
        productCategory: 'cosmetics',
        name: 'Bob Face Wash',
        brand: 'SkinLab',
        healthScore: 84,
        isFavorite: false,
        scannedAt: '2026-12-22T11:00:00.000Z',
      });
      assert.equal(db.getAllScans(alice.user.id)[0].name, 'Alice Secret Biscuit');
      assert.equal(db.getAllScans(bob.user.id)[0].name, 'Bob Face Wash');

      // Family profiles & settings isolation (same member id 'adult')
      db.saveFamilyMembers(alice.user.id, [
        {
          id: 'adult',
          name: 'Alice',
          role: 'adult',
          allergies: ['peanuts'],
          diets: ['vegetarian'],
          healthGoal: 'balanced',
          skinType: 'sensitive',
          cosmeticAllergies: ['fragrance'],
        },
      ]);
      db.setSetting(alice.user.id, 'user_profile', { allergies: ['peanuts'], activeMemberId: 'adult' });
      assert.equal(db.getFamilyMembers(bob.user.id).length, 0);
      assert.equal(db.getSetting(bob.user.id, 'user_profile'), null);

      // Claim checks isolation
      db.saveClaimCheck(alice.user.id, {
        category: 'food',
        claims: ['No Added Sugar'],
        ingredientsText: 'Oats, Maltodextrin',
        results: [{ claim: 'No Added Sugar', verdict: 'conflict', conflictingIngredients: ['Maltodextrin'] }],
      });
      assert.equal(db.getRecentClaimChecks(alice.user.id, 5).length, 1);
      assert.equal(db.getRecentClaimChecks(bob.user.id, 5).length, 0);

      // Logout deletes session
      assert.equal(db.deleteSession(tokenHash), true);
      assert.equal(db.getSessionUser(tokenHash), null);

      const stats = db.getStats();
      assert.equal(stats.usersCount, 2);
      assert.equal(stats.scansCount, 2);
      assert.equal(stats.favoritesCount, 1);
      assert.equal(stats.familyCount, 1);
      assert.equal(stats.claimChecksCount, 1);
    } finally {
      db.close();
    }
  });
});

test('SQLite migrates pre-auth legacy tables without leaking old rows to new users', () => {
  withTempDb((dbPath) => {
    // Seed a legacy pre-auth schema lacking user_id
    const legacy = new DatabaseSync(dbPath);
    legacy.exec(`
      CREATE TABLE scans (
        id TEXT PRIMARY KEY,
        product_category TEXT NOT NULL DEFAULT 'food',
        name TEXT NOT NULL,
        brand TEXT NOT NULL DEFAULT '',
        health_score INTEGER NOT NULL DEFAULT 0,
        is_favorite INTEGER NOT NULL DEFAULT 0,
        scanned_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        data_json TEXT NOT NULL
      );
      INSERT INTO scans VALUES (
        'old-scan', 'food', 'Legacy Product', 'OldBrand', 50, 0,
        '2026-12-01T00:00:00.000Z', '2026-12-01T00:00:00.000Z',
        '{"id":"old-scan","name":"Legacy Product","brand":"OldBrand","healthScore":50,"scannedAt":"2026-12-01T00:00:00.000Z"}'
      );
      CREATE TABLE app_settings (
        key TEXT PRIMARY KEY,
        value_json TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      INSERT INTO app_settings VALUES ('user_profile', '{"allergies":["soy"]}', '2026-12-01T00:00:00.000Z');
      CREATE TABLE claim_checks (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        category TEXT NOT NULL DEFAULT 'food',
        claims_json TEXT NOT NULL,
        ingredients_text TEXT NOT NULL,
        results_json TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
      INSERT INTO claim_checks (category, claims_json, ingredients_text, results_json, created_at)
      VALUES ('food', '["Natural"]', 'Water', '[]', '2026-12-01T00:00:00.000Z');
    `);
    legacy.close();

    const db = initSqliteDb(dbPath);
    try {
      const user = db.createUser({
        id: createUserId(),
        name: 'NewUser',
        email: 'new@example.com',
        passwordHash: hashPassword('NewPass1234'),
      });
      assert.equal(user.ok, true);
      if (!user.ok) return;

      // New user sees NONE of the legacy pre-auth rows
      assert.equal(db.getAllScans(user.user.id).length, 0);
      assert.equal(db.getSetting(user.user.id, 'user_profile'), null);
      assert.equal(db.getRecentClaimChecks(user.user.id).length, 0);
      // Old row is still preserved safely under __legacy__ (stats still counts it)
      assert.equal(db.getStats().scansCount, 1);
    } finally {
      db.close();
    }
  });
});

test('Admin role claim, last-admin protection, URL guard, overview stats, and ingredient CRUD', () => {
  assert.equal(sanitizeSourceField('javascript:alert(1)').ok, false);
  assert.equal(sanitizeSourceField('data:text/html,<script>').ok, false);
  assert.equal(sanitizeSourceField('https://fssai.gov.in/ref').ok, true);
  assert.equal(sanitizeSourceField('FSSAI INS reference').ok, true);
  assert.equal(timingSafeEqualString('secret123', 'secret123'), true);
  assert.equal(timingSafeEqualString('secret123', 'wrong123'), false);

  withTempDb((dbPath) => {
    const db = initSqliteDb(dbPath);
    try {
      const u1 = db.createUser({
        id: createUserId(),
        name: 'Owner',
        email: 'owner@example.com',
        passwordHash: hashPassword('OwnerPass123!'),
      });
      const u2 = db.createUser({
        id: createUserId(),
        name: 'Regular',
        email: 'user@example.com',
        passwordHash: hashPassword('UserPass123!'),
      });
      assert.equal(u1.ok && u2.ok, true);
      if (!u1.ok || !u2.ok) return;

      assert.equal(u1.user.role, 'user');
      assert.equal(db.countAdmins(), 0);

      // First claim succeeds, second is blocked
      const claim1 = db.claimInitialAdmin(u1.user.id);
      assert.equal(claim1.ok, true);
      if (claim1.ok) assert.equal(claim1.user.role, 'admin');

      const claim2 = db.claimInitialAdmin(u2.user.id);
      assert.equal(claim2.ok, false);
      if (!claim2.ok) assert.equal(claim2.code, 'ALREADY_CLAIMED');

      // Cannot demote last admin
      const demoteSelf = db.setUserRole(u1.user.id, 'user');
      assert.equal(demoteSelf.ok, false);
      if (!demoteSelf.ok) assert.equal(demoteSelf.code, 'LAST_ADMIN');

      // Add a scan for Regular user & check listUsersWithStats omits passwordHash
      db.upsertScan(u2.user.id, {
        id: 'scan-u2',
        productCategory: 'supplements',
        name: 'Whey Demo',
        brand: 'TestLab',
        healthScore: 81,
        scannedAt: '2026-12-25T10:00:00.000Z',
      });
      const users = db.listUsersWithStats();
      assert.equal(users.length, 2);
      const regRow = users.find((u) => u.id === u2.user.id);
      assert.equal(regRow?.scanCount, 1);
      assert.equal(JSON.stringify(users).includes('passwordHash'), false);

      // Ingredient CRUD + verify across Cosmetics
      const created = db.createIngredient('cos-custom-1', {
        name: 'Test Peptide',
        code: 'INCI-TEST',
        category: 'cosmetics',
        group: 'Conditioner',
        safetyLevel: 'unverified',
        purpose: 'Skin conditioning',
        concern: '',
        aliases: ['Peptide X'],
        allergen: false,
        source: '',
        verified: false,
      });
      assert.equal(created.verified, false);
      assert.equal(db.getIngredientCounts().cosmetics, 151);

      const updated = db.updateIngredient('cos-custom-1', {
        name: 'Test Peptide Pro',
        safetyLevel: 'safe',
        allergen: true,
      });
      assert.equal(updated?.name, 'Test Peptide Pro');
      assert.equal(updated?.allergen, true);

      const verified = db.setIngredientVerified('cos-custom-1', true, 'https://example.com/inci');
      assert.equal(verified?.verified, true);
      assert.equal(verified?.source, 'https://example.com/inci');

      const onlyVerified = db.queryIngredients({
        q: 'Test Peptide Pro',
        category: 'cosmetics',
        verified: 'verified',
      });
      assert.equal(onlyVerified.total, 1);

      assert.equal(db.deleteIngredientById('cos-custom-1'), true);
      assert.equal(db.getIngredientById('cos-custom-1'), null);

      const overview = db.getAdminOverview();
      assert.equal(overview.usersCount, 2);
      assert.equal(overview.adminsCount, 1);
      assert.equal(overview.totalScans, 1);
      assert.equal(overview.scansByCategory.supplements, 1);
    } finally {
      db.close();
    }
  });
});

test('SQLite migrates pre-role users table adding default user role safely', () => {
  withTempDb((dbPath) => {
    const legacy = new DatabaseSync(dbPath);
    legacy.exec(`
      CREATE TABLE users (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        email TEXT UNIQUE NOT NULL,
        password_hash TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
      INSERT INTO users VALUES ('u-old', 'Old User', 'old@example.com', 'scrypt$00$00', '2026-12-01T00:00:00.000Z');
    `);
    legacy.close();

    const db = initSqliteDb(dbPath);
    try {
      const migrated = db.getUserById('u-old');
      assert.equal(migrated?.role, 'user');
    } finally {
      db.close();
    }
  });
});

