import { readFile } from 'node:fs/promises'
const { PGlite } = await import(process.env.PGLITE_MODULE || '@electric-sql/pglite')
export const id = (n) => '00000000-0000-4000-8000-' + String(n).padStart(12, '0')
export async function fixture() {
  const db = new PGlite()
  await db.exec(`create role anon;create role authenticated;create role service_role;
 create table team_members(id uuid primary key,team_id uuid,status text default 'active',role text,display_name text);
 create table clients(id uuid primary key,team_id uuid,name text,email text,phone text,archived boolean default false);
 create table projects(id uuid primary key,team_id uuid);
 create table sessions(id uuid primary key,team_id uuid,client_id uuid,client_name text,session_date date,start_time time,end_time time,
   session_type text,room text,assigned_to uuid,status text,created_by uuid);
 insert into team_members(id,team_id,role,display_name) values
 ('${id(2)}','${id(1)}','admin','Taylor'),('${id(3)}','${id(1)}','member','Gavin'),('${id(4)}','${id(1)}','member','Robin'),
 ('${id(5)}','${id(8)}','admin','Another studio');
 insert into clients(id,team_id,name,email) values ('${id(6)}','${id(1)}','Sarah Rivers','sarah@example.test'),('${id(7)}','${id(1)}','Mark Hill','mark@example.test');`)
  await db.exec(
    await readFile(
      new URL('../supabase/migrations/20261222100000_client_portal.sql', import.meta.url),
      'utf8',
    ),
  )
  const call = async (op, actor, session, p = {}) =>
    (await db.query('select public.portal_api($1,$2,$3,$4) as data', [op, actor, session, p])).rows[0].data
  const staff = (op, p = {}, actor = 2) => call(op, id(actor), null, { client: id(6), ...p })
  const client = (op, p = {}, session = 'login') => call(op, null, session, p)
  return { db, call, staff, client }
}
