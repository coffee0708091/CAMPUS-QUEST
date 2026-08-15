begin;

-- Crew rankings have their own server contract. They aggregate only crew
-- metrics and never reuse a viewer's personal score or achievement count.
create or replace function public.list_crew_rankings(p_limit integer default 15)
returns table (
  crew_id uuid,
  crew_rank bigint,
  crew_name text,
  crew_score bigint,
  member_count bigint,
  completed_experience_count bigint,
  is_joined boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  with visible as (
    select
      c.id as crew_id,
      c.name as crew_name,
      (
        select count(*)::bigint
        from public.crew_members members
        where members.crew_id = c.id
      ) as member_count,
      (
        select coalesce(sum(progress.total_points), 0)::bigint
        from public.crew_members members
        left join public.user_progress progress
          on progress.user_id = members.user_id
        where members.crew_id = c.id
      ) as crew_score,
      (
        select count(*)::bigint
        from public.crew_members members
        join public.experiences experience
          on experience.user_id = members.user_id
        where members.crew_id = c.id
          and experience.status = 'confirmed'
          and experience.lifecycle_state = 'active'
      ) as completed_experience_count,
      exists (
        select 1
        from public.crew_members own_membership
        where own_membership.crew_id = c.id
          and own_membership.user_id = (select auth.uid())
      ) as is_joined,
      c.created_at
    from public.crews c
    where (select auth.uid()) is not null
      and (
        c.visibility = 'public'
        or exists (
          select 1
          from public.crew_members own_membership
          where own_membership.crew_id = c.id
            and own_membership.user_id = (select auth.uid())
        )
      )
  ), ranked as (
    select
      visible.*,
      dense_rank() over (
        order by
          visible.crew_score desc,
          visible.completed_experience_count desc,
          visible.member_count desc,
          visible.created_at,
          visible.crew_id
      )::bigint as crew_rank
    from visible
  )
  select
    ranked.crew_id,
    ranked.crew_rank,
    ranked.crew_name,
    ranked.crew_score,
    ranked.member_count,
    ranked.completed_experience_count,
    ranked.is_joined
  from ranked
  order by ranked.crew_rank, ranked.crew_id
  limit least(50, greatest(1, coalesce(p_limit, 15)));
$$;

revoke all on function public.list_crew_rankings(integer)
  from public, anon, authenticated, service_role;
grant execute on function public.list_crew_rankings(integer)
  to authenticated;

comment on function public.list_crew_rankings(integer) is
  'Ranks visible crews by aggregate crew score, members, and active confirmed experiences.';

commit;
