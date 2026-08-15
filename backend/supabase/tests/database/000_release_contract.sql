begin;

select plan(15);

select has_table('public', 'profiles', 'profiles table exists');
select has_table('public', 'experiences', 'experiences table exists');
select has_table('public', 'experience_attachments', 'attachments table exists');
select has_table('public', 'achievement_progress', 'achievement progress table exists');
select has_table('public', 'crews', 'crews table exists');
select has_table('public', 'user_goals', 'goals table exists');

select ok(
  (select relrowsecurity from pg_class where oid = 'public.profiles'::regclass),
  'profiles has RLS enabled'
);
select ok(
  (select relrowsecurity from pg_class where oid = 'public.experiences'::regclass),
  'experiences has RLS enabled'
);
select ok(
  (select relrowsecurity from pg_class where oid = 'public.experience_attachments'::regclass),
  'experience attachments has RLS enabled'
);
select ok(
  (select relrowsecurity from pg_class where oid = 'public.experience_public_snapshots'::regclass),
  'public snapshots have RLS enabled'
);

select ok(
  not has_function_privilege(
    'anon',
    'public.update_my_profile(text,text[],smallint,text,smallint,text,text,text,text,boolean)',
    'EXECUTE'
  ),
  'anonymous users cannot update profiles'
);
select ok(
  has_function_privilege(
    'authenticated',
    'public.update_my_profile(text,text[],smallint,text,smallint,text,text,text,text,boolean)',
    'EXECUTE'
  ),
  'authenticated users can update their profile through the RPC'
);
select ok(
  not has_function_privilege(
    'anon',
    'public.create_experience_draft(text,jsonb)',
    'EXECUTE'
  ),
  'anonymous users cannot create experience drafts'
);
select ok(
  has_function_privilege(
    'authenticated',
    'public.create_experience_draft(text,jsonb)',
    'EXECUTE'
  ),
  'authenticated users can create experience drafts through the RPC'
);
select ok(
  exists (
    select 1
    from storage.buckets
    where id = 'experience-files' and public = false
  ),
  'experience file bucket exists and is private'
);

select * from finish();
rollback;
