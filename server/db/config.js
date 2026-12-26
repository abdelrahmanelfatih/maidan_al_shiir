const { isIP } = require("node:net");

const VALID_BACKENDS = new Set(["file", "postgres"]);

function ipv6Words(address) {
  let expanded = address.toLowerCase();
  if (expanded.includes(".")) {
    const lastColon = expanded.lastIndexOf(":");
    const octets = expanded.slice(lastColon + 1).split(".").map(Number);
    expanded = `${expanded.slice(0, lastColon + 1)}${((octets[0] << 8) | octets[1]).toString(16)}:${((octets[2] << 8) | octets[3]).toString(16)}`;
  }

  const halves = expanded.split("::");
  const left = halves[0] ? halves[0].split(":") : [];
  const right = halves.length === 2 && halves[1] ? halves[1].split(":") : [];
  const zeroCount = 8 - left.length - right.length;
  if (halves.length > 2 || (halves.length === 1 && zeroCount !== 0)
      || (halves.length === 2 && zeroCount < 1)) {
    return null;
  }
  return [...left, ...Array(zeroCount).fill("0"), ...right].map(word => parseInt(word, 16));
}

function isLoopbackAddress(value) {
  if (typeof value !== "string") return false;
  const addressText = value.trim();
  if (addressText.toLowerCase() === "localhost") return true;

  const match = /^([^/]+)(?:\/(\d+))?$/.exec(addressText);
  if (!match) return false;
  let [, address, prefixText] = match;
  if (address.startsWith("[") || address.endsWith("]")) {
    if (!address.startsWith("[") || !address.endsWith("]")) return false;
    address = address.slice(1, -1);
  }

  const version = isIP(address);
  if (!version || (prefixText !== undefined
      && Number(prefixText) > (version === 4 ? 32 : 128))) {
    return false;
  }
  if (version === 4) return Number(address.split(".")[0]) === 127;

  const words = ipv6Words(address);
  if (!words) return false;
  if (words.slice(0, 7).every(word => word === 0) && words[7] === 1) return true;
  return words.slice(0, 5).every(word => word === 0)
    && words[5] === 0xffff
    && (words[6] >> 8) === 127;
}

function sslConfig(host, mode) {
  if (isLoopbackAddress(host)) return false;
  if (!["require", "verify-full"].includes(mode)) {
    throw new Error("Remote PostgreSQL connections require PGSSLMODE=require or verify-full");
  }
  return { rejectUnauthorized: mode === "verify-full" };
}

function usePostgres(env = process.env) {
  const backend = env.DATA_BACKEND || "postgres";
  if (!VALID_BACKENDS.has(backend)) {
    throw new Error('DATA_BACKEND must be "file" or "postgres"');
  }
  return backend === "postgres";
}

function dbConfig(env = process.env) {
  if (env.DATABASE_URL) {
    let target;
    try {
      target = new URL(env.DATABASE_URL);
    } catch {
      throw new Error("DATABASE_URL is not a valid PostgreSQL URL");
    }
    if (!["postgres:", "postgresql:"].includes(target.protocol) || target.pathname === "/") {
      throw new Error("DATABASE_URL must specify a PostgreSQL database");
    }
    const mode = target.searchParams.get("sslmode") || env.PGSSLMODE;
    const ssl = sslConfig(target.hostname, mode);
    target.searchParams.delete("sslmode");
    return { connectionString: target.toString(), ssl };
  }

  const missing = ["PGHOST", "PGDATABASE", "PGUSER"].filter(name => !env[name]);
  if (missing.length) {
    throw new Error(`PostgreSQL configuration is missing: ${missing.join(", ")}`);
  }
  const port = env.PGPORT ? Number(env.PGPORT) : 5432;
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("PGPORT must be an integer from 1 to 65535");
  }
  return {
    host: env.PGHOST,
    port,
    database: env.PGDATABASE,
    user: env.PGUSER,
    password: env.PGPASSWORD || undefined,
    ssl: sslConfig(env.PGHOST, env.PGSSLMODE)
  };
}

async function assertAdminTarget(client, env = process.env) {
  const expected = env.DB_EXPECTED_DATABASE;
  if (!expected) {
    throw new Error("DB_EXPECTED_DATABASE must be set for migration/import operations");
  }
  const { rows } = await client.query(`
    SELECT current_database() AS database,
           current_user AS username,
           inet_server_addr()::text AS server_address,
           COALESCE((SELECT rolsuper FROM pg_roles WHERE rolname = current_user), false) AS is_superuser
  `);
  const target = rows[0];
  if (!target || target.database !== expected) {
    throw new Error("Connected database does not match DB_EXPECTED_DATABASE");
  }
  if (target.is_superuser) {
    throw new Error("Migration/import operations must not use a PostgreSQL superuser");
  }
  if (!isLoopbackAddress(target.server_address)) {
    throw new Error("Migration/import operations require a loopback PostgreSQL server");
  }
  return target;
}

module.exports = { dbConfig, usePostgres, assertAdminTarget, isLoopbackAddress };
