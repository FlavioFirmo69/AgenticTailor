import path from 'node:path';

export function databaseConnection(url: string | undefined) {
  if (!url) return url;
  const db = new URL(url);
  if (!db.hostname.endsWith('.pooler.supabase.com') &&
      !/^db\.[a-z0-9-]+\.supabase\.co$/.test(db.hostname)) return url;
  db.searchParams.set('sslmode', 'verify-full');
  if (!db.searchParams.get('sslrootcert')) {
    db.searchParams.set('sslrootcert', path.join(process.cwd(), 'database', 'supabase-ca.crt'));
  }
  return db.href;
}
