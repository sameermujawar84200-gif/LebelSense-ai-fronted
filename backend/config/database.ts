import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export interface SqliteScanRecord {
  id: string;
  productCategory?: string;
  name: string;
  brand: string;
  healthScore: number;
  isFavorite?: boolean;
  scannedAt: string;
  [key: string]: unknown;
}

export interface SqliteFamilyMemberRecord {
  id: string;
  name: string;
  role: string;
  allergies: string[];
  diets: string[];
  healthGoal: string;
  skinType?: string;
  cosmeticAllergies?: string[];
}

export interface SqliteIngredientRow {
  id: string;
  name: string;
  code: string;
  category: string;
  group: string;
  safetyLevel: string;
  purpose: string;
  concern: string;
  aliases: string[];
  allergen: boolean;
  source: string;
  verified: boolean;
}

export type SqliteUserRole = 'user' | 'admin';

export interface SqlitePublicUser {
  id: string;
  name: string;
  email: string;
  role: SqliteUserRole;
  createdAt: string;
}

export interface SqliteAdminUserRow extends SqlitePublicUser {
  scanCount: number;
  lastScanAt: string | null;
}

export interface SqliteAuthUserRecord extends SqlitePublicUser {
  passwordHash: string;
}

export interface SqliteIngredientInput {
  name: string;
  code?: string;
  category: 'food' | 'cosmetics' | 'supplements';
  group?: string;
  safetyLevel: 'safe' | 'caution' | 'harmful' | 'unverified';
  purpose?: string;
  concern?: string;
  aliases?: string[];
  allergen?: boolean;
  source?: string;
  verified?: boolean;
}

interface RawJsonIngredient {
  name?: string;
  insNumber?: string;
  insCode?: string;
  inciCode?: string;
  code?: string;
  category?: string;
  safetyLevel?: string;
  purpose?: string;
  note?: string;
  concern?: string;
  warnings?: string;
  aliases?: string[];
  alternativeNames?: string[];
  allergen?: boolean;
  sourceUrl?: string;
  source?: string;
  verified?: boolean;
}

export interface LabelSenseSqliteDb {
  // Auth & sessions
  createUser: (input: {
    id: string;
    name: string;
    email: string;
    passwordHash: string;
    role?: SqliteUserRole;
  }) => { ok: true; user: SqlitePublicUser } | { ok: false; code: 'EMAIL_EXISTS' };
  getUserByEmail: (email: string) => SqliteAuthUserRecord | null;
  getUserById: (id: string) => SqlitePublicUser | null;
  countAdmins: () => number;
  setUserRole: (
    userId: string,
    role: SqliteUserRole
  ) => { ok: true; user: SqlitePublicUser } | { ok: false; code: 'NOT_FOUND' | 'LAST_ADMIN' };
  claimInitialAdmin: (
    userId: string
  ) => { ok: true; user: SqlitePublicUser } | { ok: false; code: 'ALREADY_CLAIMED' | 'NOT_FOUND' };
  ensureAdminByEmail: (email: string) => boolean;
  listUsersWithStats: () => SqliteAdminUserRow[];
  createSession: (userId: string, tokenHash: string, expiresAt: string) => void;
  getSessionUser: (tokenHash: string) => SqlitePublicUser | null;
  deleteSession: (tokenHash: string) => boolean;
  deleteExpiredSessions: () => number;

  // User-scoped scans / shelf
  getAllScans: (userId: string) => SqliteScanRecord[];
  upsertScan: (userId: string, scan: SqliteScanRecord) => void;
  upsertManyScans: (userId: string, scans: SqliteScanRecord[]) => number;
  setScanFavorite: (userId: string, id: string, isFavorite: boolean) => boolean;
  deleteScanById: (userId: string, id: string) => boolean;
  clearAllScans: (userId: string) => void;

  // User-scoped family members & settings
  getFamilyMembers: (userId: string) => SqliteFamilyMemberRecord[];
  saveFamilyMembers: (userId: string, members: SqliteFamilyMemberRecord[]) => void;
  getSetting: <T = unknown>(userId: string, key: string) => T | null;
  setSetting: (userId: string, key: string, value: unknown) => void;
  getAllSettings: (userId: string) => Record<string, unknown>;

  // Shared ingredient library (public read, admin write)
  queryIngredients: (opts: {
    q?: string;
    category?: string;
    safety?: string;
    verified?: string;
    limit?: number;
    offset?: number;
  }) => { items: SqliteIngredientRow[]; total: number };
  getIngredientCounts: () => { all: number; food: number; cosmetics: number; supplements: number };
  getIngredientById: (id: string) => SqliteIngredientRow | null;
  createIngredient: (id: string, input: SqliteIngredientInput) => SqliteIngredientRow;
  updateIngredient: (id: string, input: Partial<SqliteIngredientInput>) => SqliteIngredientRow | null;
  setIngredientVerified: (id: string, verified: boolean, source?: string) => SqliteIngredientRow | null;
  deleteIngredientById: (id: string) => boolean;
  getAdminOverview: () => {
    usersCount: number;
    adminsCount: number;
    totalScans: number;
    favoritesCount: number;
    claimChecksCount: number;
    scansByCategory: { food: number; cosmetics: number; supplements: number };
    ingredients: {
      all: number;
      food: number;
      cosmetics: number;
      supplements: number;
      verified: number;
      unverified: number;
    };
    weeklyGrowth: {
      usersThisWeek: number;
      usersPrevWeek: number;
      scansThisWeek: number;
      scansPrevWeek: number;
      claimChecksThisWeek: number;
      claimChecksPrevWeek: number;
    };
    scanActivity: Array<{
      date: string;
      label: string;
      food: number;
      cosmetics: number;
      supplements: number;
      total: number;
    }>;
    usersActivity: number[];
    claimChecksActivity: number[];
    recentScans: Array<{
      id: string;
      userId: string;
      userName: string;
      userEmail: string;
      productName: string;
      brand: string;
      category: 'food' | 'cosmetics' | 'supplements';
      healthScore: number;
      status: 'verified' | 'flagged';
      scannedAt: string;
    }>;
  };

  // User-scoped claim checks
  saveClaimCheck: (
    userId: string,
    entry: {
      category: string;
      claims: string[];
      ingredientsText: string;
      results: unknown[];
    }
  ) => void;
  getRecentClaimChecks: (
    userId: string,
    limit?: number
  ) => Array<{
    id: number;
    category: string;
    claims: string[];
    ingredientsText: string;
    results: unknown[];
    createdAt: string;
  }>;

  getStats: () => {
    scansCount: number;
    favoritesCount: number;
    familyCount: number;
    ingredientsCount: number;
    claimChecksCount: number;
    usersCount: number;
  };
  close: () => void;
}

const LEGACY_OWNER_ID = '__legacy__';

function safeJsonParse<T>(raw: unknown, fallback: T): T {
  if (typeof raw !== 'string') return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function resolveDbPath(customPath?: string): string {
  const cwd = process.cwd();
  const configured = (customPath || process.env.SQLITE_DB_PATH || '').trim();
  if (!configured) {
    return path.join(cwd, 'data', 'labelsense.sqlite');
  }
  const resolved = path.resolve(cwd, configured);
  // Keep relative database paths confined inside the app directory
  if (!path.isAbsolute(configured) && !resolved.startsWith(cwd + path.sep)) {
    return path.join(cwd, 'data', 'labelsense.sqlite');
  }
  return resolved;
}

function readJsonArray(filePath: string): RawJsonIngredient[] {
  try {
    if (!fs.existsSync(filePath)) return [];
    const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    return Array.isArray(parsed) ? (parsed as RawJsonIngredient[]) : [];
  } catch {
    return [];
  }
}

function tableExists(db: DatabaseSync, tableName: string): boolean {
  const row = db
    .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?")
    .get(tableName);
  return Boolean(row);
}

function hasColumn(db: DatabaseSync, tableName: string, columnName: string): boolean {
  if (!tableExists(db, tableName)) return false;
  const rows = db.prepare(`PRAGMA table_info(${tableName})`).all();
  return rows.some((row) => String(row.name) === columnName);
}

function migrateLegacyTables(db: DatabaseSync) {
  // Migrate scans -> composite PRIMARY KEY (user_id, id)
  if (tableExists(db, 'scans') && !hasColumn(db, 'scans', 'user_id')) {
    db.exec('BEGIN');
    try {
      db.exec('ALTER TABLE scans RENAME TO scans_legacy_v1;');
      db.exec(`
        CREATE TABLE scans (
          user_id TEXT NOT NULL,
          id TEXT NOT NULL,
          product_category TEXT NOT NULL DEFAULT 'food',
          name TEXT NOT NULL,
          brand TEXT NOT NULL DEFAULT '',
          health_score INTEGER NOT NULL DEFAULT 0,
          is_favorite INTEGER NOT NULL DEFAULT 0,
          scanned_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          data_json TEXT NOT NULL,
          PRIMARY KEY (user_id, id)
        );
        INSERT INTO scans (
          user_id, id, product_category, name, brand, health_score,
          is_favorite, scanned_at, updated_at, data_json
        )
        SELECT
          '${LEGACY_OWNER_ID}', id, product_category, name, brand, health_score,
          is_favorite, scanned_at, updated_at, data_json
        FROM scans_legacy_v1;
        DROP TABLE scans_legacy_v1;
      `);
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  }

  // Migrate family_members -> composite PRIMARY KEY (user_id, id)
  if (tableExists(db, 'family_members') && !hasColumn(db, 'family_members', 'user_id')) {
    db.exec('BEGIN');
    try {
      db.exec('ALTER TABLE family_members RENAME TO family_members_legacy_v1;');
      db.exec(`
        CREATE TABLE family_members (
          user_id TEXT NOT NULL,
          id TEXT NOT NULL,
          name TEXT NOT NULL,
          role TEXT NOT NULL DEFAULT 'custom',
          allergies_json TEXT NOT NULL DEFAULT '[]',
          diets_json TEXT NOT NULL DEFAULT '[]',
          health_goal TEXT NOT NULL DEFAULT 'balanced',
          skin_type TEXT NOT NULL DEFAULT 'normal',
          cosmetic_allergies_json TEXT NOT NULL DEFAULT '[]',
          sort_order INTEGER NOT NULL DEFAULT 0,
          updated_at TEXT NOT NULL,
          PRIMARY KEY (user_id, id)
        );
        INSERT INTO family_members (
          user_id, id, name, role, allergies_json, diets_json, health_goal,
          skin_type, cosmetic_allergies_json, sort_order, updated_at
        )
        SELECT
          '${LEGACY_OWNER_ID}', id, name, role, allergies_json, diets_json, health_goal,
          skin_type, cosmetic_allergies_json, sort_order, updated_at
        FROM family_members_legacy_v1;
        DROP TABLE family_members_legacy_v1;
      `);
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  }

  // Migrate app_settings -> composite PRIMARY KEY (user_id, key)
  if (tableExists(db, 'app_settings') && !hasColumn(db, 'app_settings', 'user_id')) {
    db.exec('BEGIN');
    try {
      db.exec('ALTER TABLE app_settings RENAME TO app_settings_legacy_v1;');
      db.exec(`
        CREATE TABLE app_settings (
          user_id TEXT NOT NULL,
          key TEXT NOT NULL,
          value_json TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          PRIMARY KEY (user_id, key)
        );
        INSERT INTO app_settings (user_id, key, value_json, updated_at)
        SELECT '${LEGACY_OWNER_ID}', key, value_json, updated_at
        FROM app_settings_legacy_v1;
        DROP TABLE app_settings_legacy_v1;
      `);
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  }

  // Migrate claim_checks -> add user_id column
  if (tableExists(db, 'claim_checks') && !hasColumn(db, 'claim_checks', 'user_id')) {
    db.exec(`ALTER TABLE claim_checks ADD COLUMN user_id TEXT NOT NULL DEFAULT '${LEGACY_OWNER_ID}';`);
  }

  // Migrate users -> add role column
  if (tableExists(db, 'users') && !hasColumn(db, 'users', 'role')) {
    db.exec(`ALTER TABLE users ADD COLUMN role TEXT NOT NULL DEFAULT 'user';`);
  }
}

export function initSqliteDb(customPath?: string): LabelSenseSqliteDb {
  const dbPath = resolveDbPath(customPath);
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });

  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');

  // Safely upgrade any pre-auth database tables before creating indexes
  migrateLegacyTables(db);

  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'user',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      created_at TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS scans (
      user_id TEXT NOT NULL,
      id TEXT NOT NULL,
      product_category TEXT NOT NULL DEFAULT 'food',
      name TEXT NOT NULL,
      brand TEXT NOT NULL DEFAULT '',
      health_score INTEGER NOT NULL DEFAULT 0,
      is_favorite INTEGER NOT NULL DEFAULT 0,
      scanned_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      data_json TEXT NOT NULL,
      PRIMARY KEY (user_id, id)
    );

    CREATE TABLE IF NOT EXISTS family_members (
      user_id TEXT NOT NULL,
      id TEXT NOT NULL,
      name TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'custom',
      allergies_json TEXT NOT NULL DEFAULT '[]',
      diets_json TEXT NOT NULL DEFAULT '[]',
      health_goal TEXT NOT NULL DEFAULT 'balanced',
      skin_type TEXT NOT NULL DEFAULT 'normal',
      cosmetic_allergies_json TEXT NOT NULL DEFAULT '[]',
      sort_order INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL,
      PRIMARY KEY (user_id, id)
    );

    CREATE TABLE IF NOT EXISTS app_settings (
      user_id TEXT NOT NULL,
      key TEXT NOT NULL,
      value_json TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      PRIMARY KEY (user_id, key)
    );

    CREATE TABLE IF NOT EXISTS ingredients (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      code TEXT NOT NULL DEFAULT '',
      category TEXT NOT NULL,
      group_name TEXT NOT NULL DEFAULT '',
      safety_level TEXT NOT NULL DEFAULT 'safe',
      purpose TEXT NOT NULL DEFAULT '',
      concern TEXT NOT NULL DEFAULT '',
      aliases_json TEXT NOT NULL DEFAULT '[]',
      allergen INTEGER NOT NULL DEFAULT 0,
      source TEXT NOT NULL DEFAULT '',
      verified INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS claim_checks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'food',
      claims_json TEXT NOT NULL,
      ingredients_text TEXT NOT NULL,
      results_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions (user_id);
    CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions (expires_at);
    CREATE INDEX IF NOT EXISTS idx_scans_user_scanned_at ON scans (user_id, scanned_at DESC);
    CREATE INDEX IF NOT EXISTS idx_family_user ON family_members (user_id, sort_order ASC);
    CREATE INDEX IF NOT EXISTS idx_claim_checks_user ON claim_checks (user_id, id DESC);
    CREATE INDEX IF NOT EXISTS idx_ingredients_category ON ingredients (category);
  `);

  // Seed ingredients table from local JSON files if empty
  const countRow = db.prepare('SELECT COUNT(*) AS cnt FROM ingredients').get();
  const currentIngCount = Number(countRow?.cnt ?? 0);
  if (currentIngCount === 0) {
    const dataDir = path.join(process.cwd(), 'frontend', 'src', 'data');
    const foodRaw = readJsonArray(path.join(dataDir, 'fssai.json'));
    const cosmeticsRaw = readJsonArray(path.join(dataDir, 'cosmetics.json'));
    const supplementsRaw = readJsonArray(path.join(dataDir, 'supplements.json'));

    const insertIng = db.prepare(`
      INSERT OR REPLACE INTO ingredients (
        id, name, code, category, group_name, safety_level,
        purpose, concern, aliases_json, allergen, source, verified
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    db.exec('BEGIN');
    try {
      foodRaw.forEach((e, idx) => {
        const source = String(e.source || 'FSSAI INS reference (Food only)');
        insertIng.run(
          `food-${idx}`,
          String(e.name || ''),
          String(e.insNumber || e.insCode || ''),
          'food',
          String(e.category || 'Food Additive'),
          String(e.safetyLevel || 'safe'),
          String(e.purpose || e.note || ''),
          String(e.warnings || e.note || ''),
          JSON.stringify(Array.isArray(e.alternativeNames) ? e.alternativeNames : []),
          0,
          source,
          e.source ? 1 : 0
        );
      });

      cosmeticsRaw.forEach((e, idx) => {
        insertIng.run(
          `cos-${idx}`,
          String(e.name || ''),
          String(e.inciCode || ''),
          'cosmetics',
          String(e.category || 'Cosmetic INCI'),
          String(e.safetyLevel || 'safe'),
          String(e.purpose || e.note || ''),
          String(e.concern || e.warnings || ''),
          JSON.stringify(
            Array.isArray(e.aliases)
              ? e.aliases
              : Array.isArray(e.alternativeNames)
                ? e.alternativeNames
                : []
          ),
          e.allergen ? 1 : 0,
          String(e.sourceUrl || e.source || ''),
          e.verified ? 1 : 0
        );
      });

      supplementsRaw.forEach((e, idx) => {
        insertIng.run(
          `sup-${idx}`,
          String(e.name || ''),
          String(e.code || ''),
          'supplements',
          String(e.category || 'Supplement'),
          String(e.safetyLevel || 'safe'),
          String(e.purpose || e.note || ''),
          String(e.concern || e.warnings || ''),
          JSON.stringify(
            Array.isArray(e.aliases)
              ? e.aliases
              : Array.isArray(e.alternativeNames)
                ? e.alternativeNames
                : []
          ),
          e.allergen ? 1 : 0,
          String(e.sourceUrl || e.source || ''),
          e.verified ? 1 : 0
        );
      });
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  }

  const upsertScanStmt = db.prepare(`
    INSERT INTO scans (
      user_id, id, product_category, name, brand, health_score,
      is_favorite, scanned_at, updated_at, data_json
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(user_id, id) DO UPDATE SET
      product_category = excluded.product_category,
      name = excluded.name,
      brand = excluded.brand,
      health_score = excluded.health_score,
      is_favorite = excluded.is_favorite,
      scanned_at = excluded.scanned_at,
      updated_at = excluded.updated_at,
      data_json = excluded.data_json
  `);

  const upsertScan = (userId: string, scan: SqliteScanRecord) => {
    const now = new Date().toISOString();
    const category =
      scan.productCategory === 'cosmetics' || scan.productCategory === 'supplements'
        ? scan.productCategory
        : 'food';
    upsertScanStmt.run(
      userId,
      String(scan.id),
      category,
      String(scan.name || 'Unnamed Product'),
      String(scan.brand || ''),
      Number.isFinite(Number(scan.healthScore)) ? Math.round(Number(scan.healthScore)) : 0,
      scan.isFavorite ? 1 : 0,
      String(scan.scannedAt || now),
      now,
      JSON.stringify({ ...scan, productCategory: category, isFavorite: Boolean(scan.isFavorite) })
    );
  };

  return {
    createUser({ id, name, email, passwordHash, role = 'user' }) {
      const normalizedEmail = email.trim().toLowerCase();
      const safeRole: SqliteUserRole = role === 'admin' ? 'admin' : 'user';
      const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(normalizedEmail);
      if (existing) {
        return { ok: false, code: 'EMAIL_EXISTS' };
      }
      const createdAt = new Date().toISOString();
      try {
        db.prepare(
          'INSERT INTO users (id, name, email, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?, ?)'
        ).run(id, name.trim(), normalizedEmail, passwordHash, safeRole, createdAt);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.toLowerCase().includes('unique')) {
          return { ok: false, code: 'EMAIL_EXISTS' };
        }
        throw err;
      }
      return {
        ok: true,
        user: { id, name: name.trim(), email: normalizedEmail, role: safeRole, createdAt },
      };
    },

    getUserByEmail(email) {
      const normalizedEmail = email.trim().toLowerCase();
      const row = db
        .prepare('SELECT id, name, email, password_hash, role, created_at FROM users WHERE email = ?')
        .get(normalizedEmail);
      if (!row) return null;
      return {
        id: String(row.id),
        name: String(row.name),
        email: String(row.email),
        passwordHash: String(row.password_hash),
        role: row.role === 'admin' ? 'admin' : 'user',
        createdAt: String(row.created_at),
      };
    },

    getUserById(id) {
      const row = db
        .prepare('SELECT id, name, email, role, created_at FROM users WHERE id = ?')
        .get(id);
      if (!row) return null;
      return {
        id: String(row.id),
        name: String(row.name),
        email: String(row.email),
        role: row.role === 'admin' ? 'admin' : 'user',
        createdAt: String(row.created_at),
      };
    },

    countAdmins() {
      const row = db.prepare("SELECT COUNT(*) AS cnt FROM users WHERE role = 'admin'").get();
      return Number(row?.cnt ?? 0);
    },

    setUserRole(userId, role) {
      const safeRole: SqliteUserRole = role === 'admin' ? 'admin' : 'user';
      db.exec('BEGIN IMMEDIATE');
      try {
        const row = db
          .prepare('SELECT id, name, email, role, created_at FROM users WHERE id = ?')
          .get(userId);
        if (!row) {
          db.exec('ROLLBACK');
          return { ok: false, code: 'NOT_FOUND' };
        }
        const currentRole: SqliteUserRole = row.role === 'admin' ? 'admin' : 'user';
        if (currentRole === 'admin' && safeRole === 'user') {
          const adminsCount = Number(
            db.prepare("SELECT COUNT(*) AS cnt FROM users WHERE role = 'admin'").get()?.cnt ?? 0
          );
          if (adminsCount <= 1) {
            db.exec('ROLLBACK');
            return { ok: false, code: 'LAST_ADMIN' };
          }
        }
        db.prepare('UPDATE users SET role = ? WHERE id = ?').run(safeRole, userId);
        db.exec('COMMIT');
        return {
          ok: true,
          user: {
            id: String(row.id),
            name: String(row.name),
            email: String(row.email),
            role: safeRole,
            createdAt: String(row.created_at),
          },
        };
      } catch (err) {
        db.exec('ROLLBACK');
        throw err;
      }
    },

    claimInitialAdmin(userId) {
      db.exec('BEGIN IMMEDIATE');
      try {
        const adminsCount = Number(
          db.prepare("SELECT COUNT(*) AS cnt FROM users WHERE role = 'admin'").get()?.cnt ?? 0
        );
        if (adminsCount > 0) {
          db.exec('ROLLBACK');
          return { ok: false, code: 'ALREADY_CLAIMED' };
        }
        const row = db
          .prepare('SELECT id, name, email, created_at FROM users WHERE id = ?')
          .get(userId);
        if (!row) {
          db.exec('ROLLBACK');
          return { ok: false, code: 'NOT_FOUND' };
        }
        db.prepare("UPDATE users SET role = 'admin' WHERE id = ?").run(userId);
        db.exec('COMMIT');
        return {
          ok: true,
          user: {
            id: String(row.id),
            name: String(row.name),
            email: String(row.email),
            role: 'admin',
            createdAt: String(row.created_at),
          },
        };
      } catch (err) {
        db.exec('ROLLBACK');
        throw err;
      }
    },

    ensureAdminByEmail(email) {
      const normalizedEmail = email.trim().toLowerCase();
      if (!normalizedEmail) return false;
      const info = db
        .prepare("UPDATE users SET role = 'admin' WHERE email = ? AND role != 'admin'")
        .run(normalizedEmail);
      return Number(info.changes ?? 0) > 0;
    },

    listUsersWithStats() {
      const rows = db
        .prepare(`
          SELECT
            u.id,
            u.name,
            u.email,
            u.role,
            u.created_at,
            COUNT(s.id) AS scan_count,
            MAX(s.scanned_at) AS last_scan_at
          FROM users u
          LEFT JOIN scans s ON s.user_id = u.id
          GROUP BY u.id
          ORDER BY u.created_at DESC
        `)
        .all();
      return rows.map((row) => ({
        id: String(row.id),
        name: String(row.name),
        email: String(row.email),
        role: row.role === 'admin' ? 'admin' : 'user',
        createdAt: String(row.created_at),
        scanCount: Number(row.scan_count ?? 0),
        lastScanAt: row.last_scan_at ? String(row.last_scan_at) : null,
      }));
    },

    createSession(userId, tokenHash, expiresAt) {
      const createdAt = new Date().toISOString();
      db.prepare(
        'INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)'
      ).run(tokenHash, userId, createdAt, expiresAt);
    },

    getSessionUser(tokenHash) {
      const row = db
        .prepare(`
          SELECT u.id, u.name, u.email, u.role, u.created_at, s.expires_at
          FROM sessions s
          INNER JOIN users u ON u.id = s.user_id
          WHERE s.token_hash = ?
        `)
        .get(tokenHash);
      if (!row) return null;

      const expiresAt = String(row.expires_at || '');
      if (!expiresAt || Date.parse(expiresAt) <= Date.now()) {
        db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash);
        return null;
      }

      return {
        id: String(row.id),
        name: String(row.name),
        email: String(row.email),
        role: row.role === 'admin' ? 'admin' : 'user',
        createdAt: String(row.created_at),
      };
    },

    deleteSession(tokenHash) {
      const info = db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash);
      return info.changes > 0;
    },

    deleteExpiredSessions() {
      const nowIso = new Date().toISOString();
      const info = db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(nowIso);
      return Number(info.changes ?? 0);
    },

    getAllScans(userId) {
      const rows = db
        .prepare('SELECT is_favorite, data_json FROM scans WHERE user_id = ? ORDER BY scanned_at DESC')
        .all(userId);
      const out: SqliteScanRecord[] = [];
      for (const row of rows) {
        const parsed = safeJsonParse<SqliteScanRecord | null>(row.data_json, null);
        if (parsed && typeof parsed.id === 'string') {
          out.push({ ...parsed, isFavorite: Boolean(row.is_favorite) });
        }
      }
      return out;
    },

    upsertScan,

    upsertManyScans(userId, scans) {
      let saved = 0;
      db.exec('BEGIN');
      try {
        for (const s of scans) {
          if (s && typeof s.id === 'string' && s.id.trim()) {
            upsertScan(userId, s);
            saved++;
          }
        }
        db.exec('COMMIT');
      } catch (err) {
        db.exec('ROLLBACK');
        throw err;
      }
      return saved;
    },

    setScanFavorite(userId, id, isFavorite) {
      const existing = db
        .prepare('SELECT data_json FROM scans WHERE user_id = ? AND id = ?')
        .get(userId, id);
      if (!existing) return false;
      const parsed = safeJsonParse<SqliteScanRecord | null>(existing.data_json, null);
      const now = new Date().toISOString();
      const nextJson = parsed
        ? JSON.stringify({ ...parsed, isFavorite })
        : String(existing.data_json);
      const info = db
        .prepare(
          'UPDATE scans SET is_favorite = ?, updated_at = ?, data_json = ? WHERE user_id = ? AND id = ?'
        )
        .run(isFavorite ? 1 : 0, now, nextJson, userId, id);
      return info.changes > 0;
    },

    deleteScanById(userId, id) {
      const info = db.prepare('DELETE FROM scans WHERE user_id = ? AND id = ?').run(userId, id);
      return info.changes > 0;
    },

    clearAllScans(userId) {
      db.prepare('DELETE FROM scans WHERE user_id = ?').run(userId);
    },

    getFamilyMembers(userId) {
      const rows = db
        .prepare('SELECT * FROM family_members WHERE user_id = ? ORDER BY sort_order ASC, id ASC')
        .all(userId);
      return rows.map((row) => ({
        id: String(row.id),
        name: String(row.name),
        role: String(row.role || 'custom'),
        allergies: safeJsonParse<string[]>(row.allergies_json, []),
        diets: safeJsonParse<string[]>(row.diets_json, []),
        healthGoal: String(row.health_goal || 'balanced'),
        skinType: String(row.skin_type || 'normal'),
        cosmeticAllergies: safeJsonParse<string[]>(row.cosmetic_allergies_json, []),
      }));
    },

    saveFamilyMembers(userId, members) {
      const now = new Date().toISOString();
      const insertStmt = db.prepare(`
        INSERT INTO family_members (
          user_id, id, name, role, allergies_json, diets_json, health_goal,
          skin_type, cosmetic_allergies_json, sort_order, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      db.exec('BEGIN');
      try {
        db.prepare('DELETE FROM family_members WHERE user_id = ?').run(userId);
        members.forEach((m, idx) => {
          if (!m || typeof m.id !== 'string' || !m.id.trim()) return;
          insertStmt.run(
            userId,
            m.id.trim(),
            String(m.name || 'Member').trim().slice(0, 80),
            String(m.role || 'custom'),
            JSON.stringify(Array.isArray(m.allergies) ? m.allergies : []),
            JSON.stringify(Array.isArray(m.diets) ? m.diets : []),
            String(m.healthGoal || 'balanced'),
            String(m.skinType || 'normal'),
            JSON.stringify(Array.isArray(m.cosmeticAllergies) ? m.cosmeticAllergies : []),
            idx,
            now
          );
        });
        db.exec('COMMIT');
      } catch (err) {
        db.exec('ROLLBACK');
        throw err;
      }
    },

    getSetting<T = unknown>(userId: string, key: string): T | null {
      const row = db
        .prepare('SELECT value_json FROM app_settings WHERE user_id = ? AND key = ?')
        .get(userId, key);
      if (!row) return null;
      return safeJsonParse<T | null>(row.value_json, null);
    },

    setSetting(userId, key, value) {
      const now = new Date().toISOString();
      db.prepare(`
        INSERT INTO app_settings (user_id, key, value_json, updated_at)
        VALUES (?, ?, ?, ?)
        ON CONFLICT(user_id, key) DO UPDATE SET
          value_json = excluded.value_json,
          updated_at = excluded.updated_at
      `).run(userId, key, JSON.stringify(value), now);
    },

    getAllSettings(userId) {
      const rows = db
        .prepare('SELECT key, value_json FROM app_settings WHERE user_id = ?')
        .all(userId);
      const result: Record<string, unknown> = {};
      for (const row of rows) {
        result[String(row.key)] = safeJsonParse<unknown>(row.value_json, null);
      }
      return result;
    },

    queryIngredients({ q = '', category = 'all', safety = 'all', verified = 'all', limit = 60, offset = 0 }) {
      const conditions: string[] = [];
      const params: unknown[] = [];

      if (category === 'food' || category === 'cosmetics' || category === 'supplements') {
        conditions.push('category = ?');
        params.push(category);
      }
      if (safety === 'safe' || safety === 'caution' || safety === 'harmful' || safety === 'unverified') {
        conditions.push('safety_level = ?');
        params.push(safety);
      }
      if (verified === 'verified') {
        conditions.push('verified = 1');
      } else if (verified === 'unverified') {
        conditions.push('verified = 0');
      }
      const cleanQ = q.trim().toLowerCase();
      if (cleanQ) {
        const pattern = `%${cleanQ}%`;
        conditions.push(
          '(LOWER(name) LIKE ? OR LOWER(code) LIKE ? OR LOWER(group_name) LIKE ? OR LOWER(purpose) LIKE ? OR LOWER(concern) LIKE ? OR LOWER(aliases_json) LIKE ?)'
        );
        params.push(pattern, pattern, pattern, pattern, pattern, pattern);
      }

      const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
      const totalRow = db
        .prepare(`SELECT COUNT(*) AS cnt FROM ingredients ${whereSql}`)
        .get(...params);
      const total = Number(totalRow?.cnt ?? 0);

      const safeLimit = Math.max(1, Math.min(250, Math.floor(Number(limit) || 60)));
      const safeOffset = Math.max(0, Math.floor(Number(offset) || 0));

      const rows = db
        .prepare(
          `SELECT * FROM ingredients ${whereSql} ORDER BY category ASC, name ASC LIMIT ? OFFSET ?`
        )
        .all(...params, safeLimit, safeOffset);

      return {
        total,
        items: rows.map((row) => ({
          id: String(row.id),
          name: String(row.name),
          code: String(row.code || ''),
          category: String(row.category),
          group: String(row.group_name || ''),
          safetyLevel: String(row.safety_level || 'safe'),
          purpose: String(row.purpose || ''),
          concern: String(row.concern || ''),
          aliases: safeJsonParse<string[]>(row.aliases_json, []),
          allergen: Boolean(row.allergen),
          source: String(row.source || ''),
          verified: Boolean(row.verified),
        })),
      };
    },

    getIngredientCounts() {
      const rows = db
        .prepare('SELECT category, COUNT(*) AS cnt FROM ingredients GROUP BY category')
        .all();
      let food = 0;
      let cosmetics = 0;
      let supplements = 0;
      for (const row of rows) {
        const c = String(row.category);
        const n = Number(row.cnt ?? 0);
        if (c === 'food') food = n;
        else if (c === 'cosmetics') cosmetics = n;
        else if (c === 'supplements') supplements = n;
      }
      return { all: food + cosmetics + supplements, food, cosmetics, supplements };
    },

    getIngredientById(id) {
      const row = db.prepare('SELECT * FROM ingredients WHERE id = ?').get(id);
      if (!row) return null;
      return {
        id: String(row.id),
        name: String(row.name),
        code: String(row.code || ''),
        category: String(row.category),
        group: String(row.group_name || ''),
        safetyLevel: String(row.safety_level || 'safe'),
        purpose: String(row.purpose || ''),
        concern: String(row.concern || ''),
        aliases: safeJsonParse<string[]>(row.aliases_json, []),
        allergen: Boolean(row.allergen),
        source: String(row.source || ''),
        verified: Boolean(row.verified),
      };
    },

    createIngredient(id, input) {
      const category =
        input.category === 'cosmetics' || input.category === 'supplements'
          ? input.category
          : 'food';
      const safetyLevel =
        input.safetyLevel === 'caution' ||
        input.safetyLevel === 'harmful' ||
        input.safetyLevel === 'unverified'
          ? input.safetyLevel
          : 'safe';
      const aliases = Array.isArray(input.aliases)
        ? input.aliases.map((a) => String(a).trim()).filter(Boolean).slice(0, 25)
        : [];
      const row = {
        id,
        name: input.name.trim().slice(0, 140),
        code: String(input.code || '').trim().slice(0, 40),
        category,
        group: String(input.group || '').trim().slice(0, 80),
        safetyLevel,
        purpose: String(input.purpose || '').trim().slice(0, 400),
        concern: String(input.concern || '').trim().slice(0, 500),
        aliases,
        allergen: Boolean(input.allergen),
        source: String(input.source || '').trim().slice(0, 400),
        verified: Boolean(input.verified),
      };
      db.prepare(`
        INSERT INTO ingredients (
          id, name, code, category, group_name, safety_level,
          purpose, concern, aliases_json, allergen, source, verified
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        row.id,
        row.name,
        row.code,
        row.category,
        row.group,
        row.safetyLevel,
        row.purpose,
        row.concern,
        JSON.stringify(row.aliases),
        row.allergen ? 1 : 0,
        row.source,
        row.verified ? 1 : 0
      );
      return row;
    },

    updateIngredient(id, input) {
      const existing = db.prepare('SELECT * FROM ingredients WHERE id = ?').get(id);
      if (!existing) return null;
      const category =
        input.category === 'food' ||
        input.category === 'cosmetics' ||
        input.category === 'supplements'
          ? input.category
          : (String(existing.category) as 'food' | 'cosmetics' | 'supplements');
      const safetyLevel =
        input.safetyLevel === 'safe' ||
        input.safetyLevel === 'caution' ||
        input.safetyLevel === 'harmful' ||
        input.safetyLevel === 'unverified'
          ? input.safetyLevel
          : String(existing.safety_level || 'safe');
      const aliases = Array.isArray(input.aliases)
        ? input.aliases.map((a) => String(a).trim()).filter(Boolean).slice(0, 25)
        : safeJsonParse<string[]>(existing.aliases_json, []);
      const next: SqliteIngredientRow = {
        id: String(existing.id),
        name: input.name !== undefined ? String(input.name).trim().slice(0, 140) : String(existing.name),
        code: input.code !== undefined ? String(input.code).trim().slice(0, 40) : String(existing.code || ''),
        category,
        group: input.group !== undefined ? String(input.group).trim().slice(0, 80) : String(existing.group_name || ''),
        safetyLevel,
        purpose: input.purpose !== undefined ? String(input.purpose).trim().slice(0, 400) : String(existing.purpose || ''),
        concern: input.concern !== undefined ? String(input.concern).trim().slice(0, 500) : String(existing.concern || ''),
        aliases,
        allergen: input.allergen !== undefined ? Boolean(input.allergen) : Boolean(existing.allergen),
        source: input.source !== undefined ? String(input.source).trim().slice(0, 400) : String(existing.source || ''),
        verified: input.verified !== undefined ? Boolean(input.verified) : Boolean(existing.verified),
      };
      db.prepare(`
        UPDATE ingredients SET
          name = ?, code = ?, category = ?, group_name = ?, safety_level = ?,
          purpose = ?, concern = ?, aliases_json = ?, allergen = ?, source = ?, verified = ?
        WHERE id = ?
      `).run(
        next.name,
        next.code,
        next.category,
        next.group,
        next.safetyLevel,
        next.purpose,
        next.concern,
        JSON.stringify(next.aliases),
        next.allergen ? 1 : 0,
        next.source,
        next.verified ? 1 : 0,
        next.id
      );
      return next;
    },

    setIngredientVerified(id, verified, source) {
      const existing = db.prepare('SELECT * FROM ingredients WHERE id = ?').get(id);
      if (!existing) return null;
      const nextSource =
        source !== undefined ? source.trim().slice(0, 400) : String(existing.source || '');
      db.prepare('UPDATE ingredients SET verified = ?, source = ? WHERE id = ?').run(
        verified ? 1 : 0,
        nextSource,
        id
      );
      return {
        id: String(existing.id),
        name: String(existing.name),
        code: String(existing.code || ''),
        category: String(existing.category),
        group: String(existing.group_name || ''),
        safetyLevel: String(existing.safety_level || 'safe'),
        purpose: String(existing.purpose || ''),
        concern: String(existing.concern || ''),
        aliases: safeJsonParse<string[]>(existing.aliases_json, []),
        allergen: Boolean(existing.allergen),
        source: nextSource,
        verified,
      };
    },

    deleteIngredientById(id) {
      const info = db.prepare('DELETE FROM ingredients WHERE id = ?').run(id);
      return Number(info.changes ?? 0) > 0;
    },

    getAdminOverview() {
      const usersCount = Number(db.prepare('SELECT COUNT(*) AS cnt FROM users').get()?.cnt ?? 0);
      const adminsCount = Number(
        db.prepare("SELECT COUNT(*) AS cnt FROM users WHERE role = 'admin'").get()?.cnt ?? 0
      );
      const totalScans = Number(db.prepare('SELECT COUNT(*) AS cnt FROM scans').get()?.cnt ?? 0);
      const favoritesCount = Number(
        db.prepare('SELECT COUNT(*) AS cnt FROM scans WHERE is_favorite = 1').get()?.cnt ?? 0
      );
      const claimChecksCount = Number(
        db.prepare('SELECT COUNT(*) AS cnt FROM claim_checks').get()?.cnt ?? 0
      );

      const scanCatRows = db
        .prepare('SELECT product_category, COUNT(*) AS cnt FROM scans GROUP BY product_category')
        .all();
      const scansByCategory = { food: 0, cosmetics: 0, supplements: 0 };
      for (const row of scanCatRows) {
        const cat = String(row.product_category);
        const cnt = Number(row.cnt ?? 0);
        if (cat === 'food') scansByCategory.food = cnt;
        else if (cat === 'cosmetics') scansByCategory.cosmetics = cnt;
        else if (cat === 'supplements') scansByCategory.supplements = cnt;
      }

      const ingCatRows = db
        .prepare('SELECT category, COUNT(*) AS cnt FROM ingredients GROUP BY category')
        .all();
      let food = 0;
      let cosmetics = 0;
      let supplements = 0;
      for (const row of ingCatRows) {
        const cat = String(row.category);
        const cnt = Number(row.cnt ?? 0);
        if (cat === 'food') food = cnt;
        else if (cat === 'cosmetics') cosmetics = cnt;
        else if (cat === 'supplements') supplements = cnt;
      }
      const verified = Number(
        db.prepare('SELECT COUNT(*) AS cnt FROM ingredients WHERE verified = 1').get()?.cnt ?? 0
      );
      const all = food + cosmetics + supplements;

      const now = Date.now();
      const dayMs = 24 * 60 * 60 * 1000;
      const startOfTodayUtc = Date.UTC(
        new Date(now).getUTCFullYear(),
        new Date(now).getUTCMonth(),
        new Date(now).getUTCDate()
      );
      const dayKeys: string[] = [];
      const dayLabels: string[] = [];
      for (let i = 6; i >= 0; i--) {
        const d = new Date(startOfTodayUtc - i * dayMs);
        dayKeys.push(d.toISOString().slice(0, 10));
        dayLabels.push(d.toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' }));
      }
      const thisWeekStartIso = new Date(startOfTodayUtc - 6 * dayMs).toISOString();
      const prevWeekStartIso = new Date(startOfTodayUtc - 13 * dayMs).toISOString();

      const countInRange = (table: 'users' | 'scans' | 'claim_checks', col: string, fromIso: string, toIso?: string) => {
        if (toIso) {
          return Number(
            db
              .prepare(`SELECT COUNT(*) AS cnt FROM ${table} WHERE ${col} >= ? AND ${col} < ?`)
              .get(fromIso, toIso)?.cnt ?? 0
          );
        }
        return Number(
          db.prepare(`SELECT COUNT(*) AS cnt FROM ${table} WHERE ${col} >= ?`).get(fromIso)?.cnt ?? 0
        );
      };

      const weeklyGrowth = {
        usersThisWeek: countInRange('users', 'created_at', thisWeekStartIso),
        usersPrevWeek: countInRange('users', 'created_at', prevWeekStartIso, thisWeekStartIso),
        scansThisWeek: countInRange('scans', 'scanned_at', thisWeekStartIso),
        scansPrevWeek: countInRange('scans', 'scanned_at', prevWeekStartIso, thisWeekStartIso),
        claimChecksThisWeek: countInRange('claim_checks', 'created_at', thisWeekStartIso),
        claimChecksPrevWeek: countInRange('claim_checks', 'created_at', prevWeekStartIso, thisWeekStartIso),
      };

      const scanDayRows = db
        .prepare(`
          SELECT substr(scanned_at, 1, 10) AS day_key, product_category, COUNT(*) AS cnt
          FROM scans
          WHERE scanned_at >= ?
          GROUP BY day_key, product_category
        `)
        .all(thisWeekStartIso);

      const scanActivityMap = new Map(
        dayKeys.map((date, idx) => [
          date,
          { date, label: dayLabels[idx], food: 0, cosmetics: 0, supplements: 0, total: 0 },
        ])
      );
      for (const row of scanDayRows) {
        const bucket = scanActivityMap.get(String(row.day_key));
        if (!bucket) continue;
        const cnt = Number(row.cnt ?? 0);
        const cat = String(row.product_category);
        if (cat === 'food') bucket.food += cnt;
        else if (cat === 'cosmetics') bucket.cosmetics += cnt;
        else if (cat === 'supplements') bucket.supplements += cnt;
        bucket.total = bucket.food + bucket.cosmetics + bucket.supplements;
      }

      const buildDailySeries = (table: 'users' | 'claim_checks', col: string) => {
        const rows = db
          .prepare(`SELECT substr(${col}, 1, 10) AS day_key, COUNT(*) AS cnt FROM ${table} WHERE ${col} >= ? GROUP BY day_key`)
          .all(thisWeekStartIso);
        const counts = new Map<string, number>();
        for (const r of rows) counts.set(String(r.day_key), Number(r.cnt ?? 0));
        return dayKeys.map((k) => counts.get(k) ?? 0);
      };

      const recentScanRows = db
        .prepare(`
          SELECT
            s.id,
            s.user_id,
            s.name,
            s.brand,
            s.product_category,
            s.health_score,
            s.scanned_at,
            u.name AS user_name,
            u.email AS user_email
          FROM scans s
          LEFT JOIN users u ON u.id = s.user_id
          ORDER BY s.scanned_at DESC
          LIMIT 25
        `)
        .all();

      const recentScans = recentScanRows.map((row) => {
        const score = Number.isFinite(Number(row.health_score)) ? Math.round(Number(row.health_score)) : 0;
        const rawCat = String(row.product_category || 'food');
        const category: 'food' | 'cosmetics' | 'supplements' =
          rawCat === 'cosmetics' || rawCat === 'supplements' ? rawCat : 'food';
        return {
          id: String(row.id),
          userId: String(row.user_id || ''),
          userName: String(row.user_name || 'Guest User'),
          userEmail: String(row.user_email || ''),
          productName: String(row.name || 'Unnamed Product'),
          brand: String(row.brand || ''),
          category,
          healthScore: score,
          status: (score >= 60 ? 'verified' : 'flagged') as 'verified' | 'flagged',
          scannedAt: String(row.scanned_at || ''),
        };
      });

      return {
        usersCount,
        adminsCount,
        totalScans,
        favoritesCount,
        claimChecksCount,
        scansByCategory,
        ingredients: {
          all,
          food,
          cosmetics,
          supplements,
          verified,
          unverified: Math.max(0, all - verified),
        },
        weeklyGrowth,
        scanActivity: dayKeys.map((k) => scanActivityMap.get(k)!),
        usersActivity: buildDailySeries('users', 'created_at'),
        claimChecksActivity: buildDailySeries('claim_checks', 'created_at'),
        recentScans,
      };
    },

    saveClaimCheck(userId, entry) {
      const now = new Date().toISOString();
      db.prepare(`
        INSERT INTO claim_checks (user_id, category, claims_json, ingredients_text, results_json, created_at)
        VALUES (?, ?, ?, ?, ?, ?)
      `).run(
        userId,
        entry.category === 'cosmetics' || entry.category === 'supplements'
          ? entry.category
          : 'food',
        JSON.stringify(entry.claims),
        entry.ingredientsText.slice(0, 8000),
        JSON.stringify(entry.results),
        now
      );
    },

    getRecentClaimChecks(userId, limit = 20) {
      const safeLimit = Math.max(1, Math.min(100, Math.floor(Number(limit) || 20)));
      const rows = db
        .prepare('SELECT * FROM claim_checks WHERE user_id = ? ORDER BY id DESC LIMIT ?')
        .all(userId, safeLimit);
      return rows.map((row) => ({
        id: Number(row.id),
        category: String(row.category),
        claims: safeJsonParse<string[]>(row.claims_json, []),
        ingredientsText: String(row.ingredients_text || ''),
        results: safeJsonParse<unknown[]>(row.results_json, []),
        createdAt: String(row.created_at || ''),
      }));
    },

    getStats() {
      const scansCount = Number(db.prepare('SELECT COUNT(*) AS cnt FROM scans').get()?.cnt ?? 0);
      const favoritesCount = Number(
        db.prepare('SELECT COUNT(*) AS cnt FROM scans WHERE is_favorite = 1').get()?.cnt ?? 0
      );
      const familyCount = Number(
        db.prepare('SELECT COUNT(*) AS cnt FROM family_members').get()?.cnt ?? 0
      );
      const ingredientsCount = Number(
        db.prepare('SELECT COUNT(*) AS cnt FROM ingredients').get()?.cnt ?? 0
      );
      const claimChecksCount = Number(
        db.prepare('SELECT COUNT(*) AS cnt FROM claim_checks').get()?.cnt ?? 0
      );
      const usersCount = Number(db.prepare('SELECT COUNT(*) AS cnt FROM users').get()?.cnt ?? 0);
      return {
        scansCount,
        favoritesCount,
        familyCount,
        ingredientsCount,
        claimChecksCount,
        usersCount,
      };
    },

    close() {
      db.close();
    },
  };
}
