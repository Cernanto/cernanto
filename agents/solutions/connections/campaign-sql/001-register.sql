-- Copyright (c) 2026 Cernanto.
-- SPDX-License-Identifier: Apache-2.0

-- Run once in a new database, as a superuser or as a role that may create roles.
begin;

-- Roles belong to the whole PostgreSQL server, so a second installation on it finds them.
do $$
declare role_name text;
begin
  foreach role_name in array array['campaign_owner','campaign_inputs','campaign_register','campaign_approvals',
    'campaign_plan','campaign_orders','campaign_reports','campaign_studies','campaign_audit','campaign_settlement'] loop
    begin
      execute format('create role %I nologin',role_name);
    exception when duplicate_object or unique_violation then null;
    end;
  end loop;
end $$;
-- The installer acts as the owner for this transaction alone.
grant campaign_owner to current_user with set true;
create schema campaign authorization campaign_owner;
set local role campaign_owner;
set local search_path = pg_catalog, campaign, pg_temp;
alter default privileges revoke execute on functions from public;

-- Each installation is bound to a single account. Its owner creates this row, and campaign.administer changes it.
create table campaign.installation (
  singleton boolean primary key default true check(singleton),
  account text not null,
  time_zone text not null,
  currency text not null default 'EUR' check(currency='EUR'),
  -- What the company counts as a qualified order.
  basis text not null,
  active_plan text not null,
  policy_digest text not null,
  bid_policy_digest text,
  approvers text[] not null check(cardinality(approvers)>0),
  workspace text not null,
  channel text not null,
  mode text not null default 'observe' check(mode in ('observe','shadow','execute')),
  enabled_actions text[] not null default '{}' check(enabled_actions <@ array['pause','budget','bid']),
  write_until timestamptz,
  frozen boolean not null default true,
  -- How far the clock of the host that reads the account may be from this server's.
  clock_error interval not null default '250 milliseconds' check(clock_error between '0 seconds' and '2 seconds')
);
create table campaign.media_case (
  id text primary key,
  body jsonb not null,
  authority jsonb not null,
  due bigint generated always as identity unique,
  check(body->>'caseId'=id),
  check(body->>'kind' in ('notice','closure','budget','exception','bid','audit')),
  check((body->>'kind'='bid')=(body ? 'resourceName')),
  check(body ?& array['accountId','eventId','occurrenceId','day','time','campaignId','budgetId','mappingRevision',
    'closeId','closed','inventoryRestricted','text','reviewId','listings','admitted']),
  check(authority ?& array['admissionId','principal','authorized','freeze','expiresAt','planId','proposalRevision'])
);
create table campaign.media_allocation (
  id text primary key, version bigint not null default 1, limit_cents bigint not null check(limit_cents>=0)
);
-- The recorded amount of each budget. A confirmed change or the company's own reconciliation moves it.
create table campaign.media_setting (
  budget text primary key, allocation text not null references campaign.media_allocation,
  campaign text not null, cents bigint not null check(cents>=0)
);
-- The approved pool of one review, with the limits of its plan.
create table campaign.media_pool (
  review text primary key, allocation text not null references campaign.media_allocation, body jsonb not null,
  check(body->>'allocationId'=allocation),
  check(body ?& array['accountId','currency','timeZone','closedThrough','minimumClosedDay','snapshotId','planId',
    'settingsLimitCents','maximumCpaCents','lowerCpaCents','minimumTargetCents','maximumTargetCents','minimumOrders',
    'expectedCampaignIds','campaigns'])
);
create table campaign.media_pool_review (
  review text not null references campaign.media_pool, revision integer not null,
  stored_by text not null references campaign.media_case, plan jsonb not null,
  active boolean not null default true, stored_at timestamptz not null default clock_timestamp(),
  primary key(review,revision)
);
create unique index one_active_review on campaign.media_pool_review(review) where active;
-- One proposed change: a campaign that a stored review raises or lowers, or the bid of one case.
create table campaign.media_proposal (
  seq bigint generated always as identity primary key,
  kind text not null check(kind in ('budget','bid')),
  opened_by text not null references campaign.media_case, review text not null references campaign.media_pool,
  revision integer not null, campaign text not null,
  terms jsonb not null check(terms ?& array['resourceId','currentMicros','targetMicros']),
  reporting_day date not null,
  held_cents bigint not null check(held_cents>=0),
  waits boolean not null,
  until_at timestamptz not null,
  state text not null default 'open' check(state in ('open','sent','settled','closed'))
);
create index live_proposal on campaign.media_proposal(campaign,reporting_day) where state<>'closed';
create table campaign.case_state (
  id text primary key references campaign.media_case,
  status text not null default 'open', reason text not null default '', decision text,
  eligible boolean not null default false, declined boolean not null default false
);
create table campaign.media_approval (
  id text references campaign.media_case, revision integer, signer text,
  approved boolean not null, signed_terms jsonb not null, valid_until timestamptz not null,
  imported_by text not null default session_user, primary key(id,revision,signer)
);
create table campaign.media_thread (
  delivery text primary key, id text not null references campaign.media_case, revision integer not null,
  workspace text not null, channel text not null, deadline timestamptz not null, parent text,
  consumed_at timestamptz, through_time timestamptz, closed boolean not null default false,
  unique(id,revision), unique(workspace,channel,parent)
);
create table campaign.media_reply (
  delivery text references campaign.media_thread, message_id text, sender text not null,
  reply jsonb not null, primary key(delivery,message_id)
);
create table campaign.media_event (
  seq bigint generated always as identity primary key, id text not null, state text not null,
  reason text not null, observed_at timestamptz not null default clock_timestamp()
);
create table campaign.media_action (
  seq bigint generated always as identity unique,
  attempt text primary key, id text not null references campaign.media_case, business_key text not null,
  proposal bigint references campaign.media_proposal, campaign text not null, evidence jsonb not null,
  expires_at timestamptz not null, consumed_at timestamptz, grant_until timestamptz,
  state text not null default 'prepared' check(state in ('prepared','cancelled','sending','confirmed','refused',
    'observed_unattributed','unknown','operator_applied','operator_refused')),
  receipt text, resolution jsonb
);
create unique index one_attempt_per_key on campaign.media_action(business_key) where state<>'cancelled';
create unique index one_unresolved_change on campaign.media_action(campaign)
  where state in ('sending','unknown','observed_unattributed');
create table campaign.media_shadow (
  id text references campaign.media_case, policy_digest text, body jsonb not null, primary key(id,policy_digest)
);
-- The company's own count of qualified orders. A revision brings the days that changed, so each can be read again.
create table campaign.media_order_revision (
  revision bigint primary key check(revision>0), closed_through date not null, body jsonb not null,
  imported_by text not null default session_user, imported_at timestamptz not null default clock_timestamp()
);
create table campaign.media_order_count (
  campaign text, criterion text default '', day date, revision bigint references campaign.media_order_revision,
  orders bigint not null check(orders>=0), primary key(campaign,criterion,day,revision)
);
-- The signed maturity calendar: from which moment each day has to be closed.
create table campaign.media_calendar (day date primary key, due_at timestamptz not null);
create table campaign.media_extract (
  id text primary key, scope jsonb not null, expected text not null, report_revision bigint not null,
  order_revision bigint not null references campaign.media_order_revision
);
create table campaign.media_page (
  extract text references campaign.media_extract, ordinal int check(ordinal>=1), payload jsonb not null,
  primary key(extract,ordinal)
);
-- A certified report has the name of its extract and never changes. The head names the current one.
create table campaign.media_close_manifest (
  id text primary key references campaign.media_extract, parent text references campaign.media_close_manifest,
  scope jsonb not null, report_revision bigint not null,
  order_revision bigint not null references campaign.media_order_revision,
  covered daterange not null, closed_through date not null, certified_at timestamptz not null default clock_timestamp()
);
create table campaign.report_head (
  account text primary key, manifest text not null references campaign.media_close_manifest
);
create table campaign.media_daily_revision (
  manifest text references campaign.media_close_manifest, campaign text, criterion text default '', day date,
  cost_cents bigint not null, orders bigint not null, complete boolean not null, revision text not null,
  primary key(manifest,campaign,criterion,day)
);
create table campaign.audit_case (id text primary key, account text, expires timestamptz, summary jsonb);
create table campaign.artifact (kind text, id text, body jsonb not null, primary key(kind,id));
create table campaign.advice (id text primary key, payload jsonb, until_at timestamptz, claimed timestamptz, answer jsonb);
-- Which version of a clip an ad served, and when. Its body carries the rights, which end on their own day.
create table campaign.media_version (ad text, version text, starts timestamptz, ends timestamptz,
  permitted boolean not null, body jsonb not null, primary key(ad,version));
-- One paid analysis of a clip, whichever ads show it and however long its rights run.
create table campaign.analysis (id text primary key, owner text not null, version text not null, identity text not null,
  rubric text not null, model text not null, profile text not null,
  transfer boolean default false, inference boolean default false, upload jsonb, deletion text, result jsonb,
  unique(owner,version,identity,rubric,model,profile));
create table campaign.publication (id text primary key, content jsonb not null, approved boolean not null default false,
  claimed boolean default false, consumed boolean default false, result jsonb);

create function campaign.require(ok boolean, reason text) returns void
language plpgsql set search_path=pg_catalog,campaign,pg_temp as $$
begin
  if ok is not true then raise exception '%', reason; end if;
end $$;

-- Whether a report counts what the company counts, in its currency and its days.
create function campaign.measured(i campaign.installation, scope jsonb) returns boolean
language sql immutable set search_path=pg_catalog,campaign,pg_temp as $$
  select coalesce(scope->>'accountId'=i.account and scope->>'currency'=i.currency and scope->>'timeZone'=i.time_zone
    and scope->>'definition'=i.basis,false)
$$;

create function campaign.manifest_of(m campaign.media_close_manifest) returns jsonb
language sql stable set search_path=pg_catalog,campaign,pg_temp as $$
  select jsonb_build_object('id',m.id,'scope',m.scope,'through',m.closed_through,'revisions',
    jsonb_build_object('report',m.report_revision,'orders',m.order_revision),'certifiedAt',m.certified_at)
$$;

-- Why a case may not act now. Null when it may.
create function campaign.obstacle(i campaign.installation, c campaign.media_case) returns text
language sql set search_path=pg_catalog,campaign,pg_temp as $$
  select case
    when c.body->>'admitted' is distinct from 'true' then 'the case is not admitted'
    when i.frozen or c.authority->>'freeze' is distinct from 'false' then 'the plan is frozen'
    when c.authority->>'authorized' is distinct from 'true' then 'the permission was withdrawn'
    when c.authority->>'planId' is distinct from i.active_plan then 'the plan has changed'
    when (c.authority->>'expiresAt')::timestamptz<=clock_timestamp() then 'the permission has ended'
  end
$$;

-- The stricter of the installation's mode and the case's own.
create function campaign.mode_of(i campaign.installation, c campaign.media_case) returns text
language sql immutable set search_path=pg_catalog,campaign,pg_temp as $$
  select case when 'observe' in (i.mode,own) then 'observe' when 'shadow' in (i.mode,own) then 'shadow' else 'execute' end
    from (select coalesce(c.authority->>'mode','execute')) m(own)
$$;

-- The proposal that the case's current revision is about, in whatever state it is.
create function campaign.proposal_of(c campaign.media_case) returns campaign.media_proposal
language sql stable set search_path=pg_catalog,campaign,pg_temp as $$
  select p from media_proposal p where p.revision=(c.authority->>'proposalRevision')::int
    and case when c.body->>'kind'='bid' then p.kind='bid' and p.opened_by=c.id
      else p.kind='budget' and p.review=c.body->>'reviewId' and p.campaign=c.body->>'campaignId' end
    order by p.seq desc limit 1
$$;

-- Who has approved the current revision. A signature on other terms than the open proposal's does not count.
create function campaign.signatures(c campaign.media_case) returns jsonb
language sql set search_path=pg_catalog,campaign,pg_temp as $$
  select coalesce(jsonb_agg(a.signer order by a.signer),'[]'::jsonb) from media_approval a
    where a.id=c.id and a.revision=(c.authority->>'proposalRevision')::int and a.approved
      and a.valid_until>clock_timestamp() and a.signed_terms=coalesce((proposal_of(c)).terms,a.signed_terms)
$$;

create function campaign.work(op text, a jsonb) returns jsonb language plpgsql security definer
set search_path=pg_catalog,campaign,pg_temp as $$
declare
  c media_case; i installation; r jsonb;
begin
  select * into strict i from installation;
  if op='waitForDue' then
    select jsonb_build_object('caseIds',coalesce(jsonb_agg(id order by due),'[]'::jsonb),
      'cursor',coalesce(max(due)::text,a->>'cursor')) into r from (
        select id,due from media_case where due>coalesce(nullif(a->>'cursor','')::bigint,0)
          and body->>'accountId'=i.account and (authority->>'expiresAt')::timestamptz>clock_timestamp()
          and authority->>'authorized'='true' order by due limit least(100,greatest(1,(a->>'limit')::int))
      ) pending;
    return r;
  end if;
  if op='getPool' then
    select body into r from media_pool where review=a->>'reviewId' and body->>'accountId'=i.account;
    perform require(r is not null,'unknown review '||(a->>'reviewId'));
    return r;
  end if;
  perform require(op in ('getCase','getAdmission','getAuthority'),'unsupported admission operation');
  select * into c from media_case where id=a->>'caseId' and body->>'accountId'=i.account;
  perform require(c.id is not null,'unknown case '||(a->>'caseId'));
  if op='getCase' then return c.body; end if;
  return jsonb_strip_nulls(jsonb_build_object('revision',c.authority->>'proposalRevision',
    'admissionId',c.authority->>'admissionId','principal',c.authority->>'principal','authorized',obstacle(i,c) is null,
    'mode',mode_of(i,c),'expiresAt',c.authority->>'expiresAt',
    'freeze',i.frozen or c.authority->>'freeze' is distinct from 'false','planId',c.authority->>'planId',
    'requiredPolicyDigest',case when c.body->>'kind'='bid' then i.bid_policy_digest else i.policy_digest end,
    'proposalRevision',(c.authority->>'proposalRevision')::int,'approvers',to_jsonb(i.approvers),
    'signatures',signatures(c)));
end $$;

-- The current certified report beside what the maturity calendar asks of it: the last day that is due, and the moment the
-- next one is. `stale` says why nothing may be decided on it.
create function campaign.certified(i campaign.installation, out report campaign.media_close_manifest, out required date,
  out boundary timestamptz, out stale text)
language plpgsql set search_path=pg_catalog,campaign,pg_temp as $$
begin
  select m.* into report from report_head h join media_close_manifest m on m.id=h.manifest where h.account=i.account;
  select max(day) filter(where due_at<=clock_timestamp()),min(due_at) filter(where due_at>clock_timestamp())
    into required,boundary from media_calendar;
  stale:=case
    when report.id is null then 'there is no certified report'
    when required is null or boundary is null then 'the maturity calendar does not cover today'
    when report.closed_through<required then 'a day that is due has not closed'
    when exists(select from media_order_revision where revision>report.order_revision) then 'the ledger has a newer count'
  end;
end $$;

create function campaign.performance(op text,a jsonb) returns jsonb language plpgsql security definer
set search_path=pg_catalog,campaign,pg_temp as $$
declare i installation; c record; h media_close_manifest;
begin
  select * into strict i from installation;
  perform require(op='getPeriods' and a->>'accountId'=i.account,'unapproved account');
  select * into c from certified(i);
  h:=c.report;
  perform require(h.id is not null and c.required is not null and c.boundary is not null,c.stale);
  perform require(measured(i,h.scope),'the report is measured another way than the company measures');
  -- A campaign without rows is answered with no days, so that it is held by itself.
  return jsonb_build_object('accountId',i.account,'campaignId',a->>'campaignId','currency',i.currency,
    'timeZone',i.time_zone,'basis',i.basis,'manifest',h.id,'reportRevision',h.report_revision::text,
    'ledgerRevision',h.order_revision::text,'closedThrough',h.closed_through,'minimumClosedDay',c.required,
    'days',(select coalesce(jsonb_agg(jsonb_build_object('date',day,'costCents',cost_cents,'qualifiedOrders',orders,
        'complete',complete,'revision',revision) order by day),'[]'::jsonb) from media_daily_revision
      where manifest=h.id and campaign=a->>'campaignId' and criterion=coalesce(a->>'criterion','')
        and day between (a->>'startDay')::date and (a->>'endDay')::date));
end $$;

-- The rows of an extract. An exact repeat counts once.
create function campaign.staged(which text)
returns table(campaign text, criterion text, day date, micros numeric, conversions text)
language sql stable set search_path=pg_catalog,campaign,pg_temp as $$
  select distinct r->>'campaignId',coalesce(r->>'criterion',''),(r->>'day')::date,(r->>'costMicros')::numeric,r->>'conversions'
    from media_page,jsonb_array_elements(payload->'rows') r where extract=which
$$;

create function campaign.report_store(op text,a jsonb) returns jsonb language plpgsql security definer
set search_path=pg_catalog,campaign,pg_temp as $$
declare
  i installation; x media_extract; h media_close_manifest; m media_close_manifest; o media_order_revision;
  part jsonb:=a->'page'; key text:=coalesce(a->>'extractId',part->>'extractId'); span daterange;
begin
  -- One lock orders a publication and every send, so nothing is sent on a report that is being replaced.
  if op='publishSlice' then perform 1 from installation for update; end if;
  select * into strict i from installation;
  select c.* into h from report_head r join media_close_manifest c on c.id=r.manifest where r.account=i.account;
  if op='beginSlice' then
    perform require(measured(i,a->'scope') and coalesce(a->'scope'=h.scope,true),
      'the report is measured another way than the company measures');
    perform require(exists(select from media_order_revision where revision=(a->'sourceRevisions'->>'orders')::bigint),
      'the ledger has no such count');
    key:=gen_random_uuid()::text;
    insert into media_extract values(key,a->'scope',a->>'expectedManifest',(a->'sourceRevisions'->>'report')::bigint,
      (a->'sourceRevisions'->>'orders')::bigint);
    return to_jsonb(key);
  end if;
  if op='getManifest' then
    perform require(a->>'accountId'=i.account,'unapproved account');
    select * into m from media_close_manifest where id=coalesce(a->>'id',h.id);
    perform require(m.id is not null,'there is no such certified report');
    return manifest_of(m);
  end if;
  perform require(op in ('stagePage','publishSlice'),'unsupported report operation');
  select * into x from media_extract where id=key for update;
  perform require(x.id is not null,'unknown extract');
  select * into m from media_close_manifest where id=x.id;
  if op='stagePage' then
    perform require(m.id is null and part->'scope'=x.scope,'the page is of another scope or of a published extract');
    perform require(not exists(select from jsonb_array_elements(part->'rows') r where coalesce(r->>'campaignId','')=''
      or coalesce(r->>'day','') !~ '^\d{4}-\d{2}-\d{2}$' or coalesce(r->>'costMicros','') !~ '^\d{1,18}$'),
      'a row has no campaign, no day or no whole cost');
    insert into media_page values(x.id,(part->>'ordinal')::int,part) on conflict do nothing;
    perform require((select payload=part from media_page where extract=x.id and ordinal=(part->>'ordinal')::int),
      'conflicting page');
    return 'true';
  end if;

  perform require(x.expected=a->>'expectedManifest','the extract follows another report');
  if m.id is not null then return manifest_of(m); end if;
  perform require((select count(*)>0 and max(ordinal)=count(*) and count(*) filter(where payload->>'nextCursor' is null)=1
    and (array_agg(payload->>'nextCursor' order by ordinal desc))[1] is null from media_page where extract=x.id),
    'a page is missing');
  perform require(not exists(select from staged(x.id) s group by s.campaign,s.criterion,s.day having count(*)>1),
    'two rows for one campaign and day');
  if x.report_revision=h.report_revision and x.order_revision=h.order_revision then
    perform require(not exists((select * from staged(x.id) except select * from staged(h.id))
      union all (select * from staged(h.id) except select * from staged(x.id))),'another report under the same revisions');
    return manifest_of(h);
  end if;
  perform require(x.expected=coalesce(h.id,''),'the report that it follows is no longer the current one');
  perform require(coalesce(x.report_revision>=h.report_revision and x.order_revision>=h.order_revision,true),
    'an older revision than the certified one');
  select * into o from media_order_revision order by revision desc limit 1;
  perform require(x.order_revision=o.revision,'the ledger has a newer count');
  -- The days of all reports so far, without a gap.
  select case when count(*)>0 then daterange(min(s.day),max(s.day),'[]') end into span from staged(x.id) s;
  span:=coalesce(span,h.covered);
  perform require(span is not null and coalesce(span&&h.covered or span-|-h.covered,true),'days between two reports are missing');
  span:=range_merge(span,coalesce(h.covered,span));
  insert into media_close_manifest values(x.id,h.id,x.scope,x.report_revision,x.order_revision,span,
    least(o.closed_through,upper(span)-1)) returning * into m;
  -- The report brings the cost of its days. The orders of every day are the ledger's, never the platform's conversions.
  insert into media_daily_revision
    select m.id,cost.campaign,cost.criterion,cost.day,cost.cents,coalesce(ledger.orders,0),
      ledger.orders is not null and cost.day<=m.closed_through,coalesce(ledger.revision,m.order_revision)::text
    from (select s.campaign,s.criterion,s.day,round(s.micros/10000)::bigint as cents from staged(m.id) s
      union all select d.campaign,d.criterion,d.day,d.cost_cents from media_daily_revision d where d.manifest=h.id
        and not exists(select from staged(m.id) s where (s.campaign,s.criterion,s.day)=(d.campaign,d.criterion,d.day))) cost
    left join lateral (select n.orders,n.revision from media_order_count n where n.campaign=cost.campaign
      and n.criterion=cost.criterion and n.day=cost.day and n.revision<=m.order_revision
      order by n.revision desc limit 1) ledger on true;
  insert into report_head values(i.account,m.id) on conflict(account) do update set manifest=excluded.manifest;
  return manifest_of(m);
end $$;

-- The company's ticket ledger closes its days here. A correction is a new revision with the days that changed.
create function campaign.import_orders(a jsonb) returns jsonb language plpgsql security definer
set search_path=pg_catalog,campaign,pg_temp as $$
declare i installation; o media_order_revision; given bigint:=(a->>'revision')::bigint;
begin
  select * into strict i from installation for update;
  perform require(a->>'accountId'=i.account and a->>'basis'=i.basis,'the ledger counts another account or another thing');
  select * into o from media_order_revision where revision=given;
  if o.revision is not null then
    perform require(o.body=a,'another count under the same revision');
    return 'true';
  end if;
  perform require(given>all(select revision from media_order_revision),'an older revision than the ledger has');
  insert into media_order_revision(revision,closed_through,body) values(given,(a->>'closedThrough')::date,a);
  insert into media_order_count select r->>'campaignId',coalesce(r->>'criterion',''),(r->>'day')::date,given,
    (r->>'orders')::bigint from jsonb_array_elements(a->'rows') r;
  return 'true';
end $$;

create function campaign.audit_evidence(op text,a jsonb) returns jsonb language plpgsql security definer
set search_path=pg_catalog,campaign,pg_temp as $$
declare r jsonb;
begin
  perform require(op='getReview','unsupported review operation');
  select summary into strict r from audit_case where id=a->>'caseId'
    and account=(select account from installation) and expires>clock_timestamp();
  return r;
end $$;

create function campaign.note(k text, what text, why text) returns void
language sql set search_path=pg_catalog,campaign,pg_temp as $$
  insert into media_event(id,state,reason) values(k,what,why);
$$;

create function campaign.set_status(k text, what text, why text, event text) returns void
language plpgsql set search_path=pg_catalog,campaign,pg_temp as $$
begin
  insert into case_state(id,status,reason) values(k,what,why)
    on conflict(id) do update set status=excluded.status,reason=excluded.reason;
  perform note(k,event,why);
end $$;

create function campaign.enter(k text) returns void
language plpgsql set search_path=pg_catalog,campaign,pg_temp as $$
begin
  insert into case_state(id) values(k) on conflict do nothing;
  if found then perform note(k,'opened',''); end if;
end $$;

-- Whether the case has sent its change, whatever became of it.
create function campaign.sent(k text) returns boolean
language sql stable set search_path=pg_catalog,campaign,pg_temp as $$
  select exists(select from media_action where id=k and state not in ('prepared','cancelled'))
$$;

-- Close what a case has not sent: its prepared attempt and its thread.
create function campaign.close_unsent(k text, why text) returns void
language plpgsql set search_path=pg_catalog,campaign,pg_temp as $$
begin
  perform enter(k);
  update media_action set state='cancelled' where id=k and state='prepared';
  update media_thread set closed=true where id=k and not closed;
  update case_state set eligible=false where id=k;
  if sent(k) then return; end if;
  if (select status='closed' from case_state where id=k) then
    update case_state set reason=why where id=k;
  else
    perform set_status(k,'closed',why,'closed');
  end if;
end $$;

-- Close one unsent proposal and free its hold, for every case it belongs to.
create function campaign.release(p campaign.media_proposal, why text) returns void
language plpgsql set search_path=pg_catalog,campaign,pg_temp as $$
declare k text;
begin
  update media_proposal set state='closed' where seq=p.seq and state='open';
  if not found then return; end if;
  if p.held_cents>0 then
    update media_allocation set version=version+1 where id=(select allocation from media_pool where review=p.review);
  end if;
  for k in select c.id from media_case c where coalesce(c.authority->>'mode','execute')='execute'
    and case when p.kind='bid' then c.id=p.opened_by else c.body->>'kind' in ('budget','exception')
      and c.body->>'reviewId'=p.review and c.body->>'campaignId'=p.campaign end loop
    perform close_unsent(k,why);
  end loop;
end $$;

-- What was not sent ends with the permission of the case that proposed it.
create function campaign.expire() returns void
language plpgsql set search_path=pg_catalog,campaign,pg_temp as $$
declare p media_proposal; k text;
begin
  for p in select * from media_proposal where state='open' and until_at<=clock_timestamp() order by seq loop
    perform release(p,'expired');
  end loop;
  for k in select c.id from media_case c where (c.authority->>'expiresAt')::timestamptz<=clock_timestamp()
    and (exists(select from media_action u where u.id=c.id and u.state='prepared')
      or exists(select from media_thread t where t.id=c.id and not t.closed)) loop
    perform close_unsent(k,'expired');
  end loop;
end $$;

-- Whether the campaign can take no other budget or bid change yet. Another review or a bid case has one open in the same
-- reporting window, a change that was sent for it is not settled, or one was applied in this window, in the last 24 hours or
-- on this day of the account.
create function campaign.cooling(i campaign.installation, which text, day date, own_review text, own_case text)
returns boolean language sql stable set search_path=pg_catalog,campaign,pg_temp as $$
  select exists(select from media_proposal p where p.campaign=which and p.state='open' and p.reporting_day=day
      and case p.kind when 'budget' then p.review is distinct from own_review else p.opened_by is distinct from own_case end)
    or exists(select from media_action u left join media_proposal p on p.seq=u.proposal where u.campaign=which
      and (u.state in ('sending','unknown','observed_unattributed') or p.seq is not null
        and u.state in ('confirmed','operator_applied') and (p.reporting_day=day
          or u.consumed_at>clock_timestamp()-interval '24 hours'
          or (u.consumed_at at time zone i.time_zone)::date=(clock_timestamp() at time zone i.time_zone)::date)))
$$;

create function campaign.signed_off(i campaign.installation, p campaign.media_proposal, k text) returns boolean
language sql set search_path=pg_catalog,campaign,pg_temp as $$
  select not exists(select from unnest(i.approvers) who where not exists(select from media_approval a
      where a.id=k and a.revision=p.revision and a.signer=who and a.approved and a.signed_terms=p.terms
        and a.valid_until>clock_timestamp()))
    and exists(select from media_thread t where t.id=k and t.revision=p.revision and not t.closed and t.through_time is not null)
$$;

-- Judge one exact change: why it may not be sent now, or until when its evidence holds.
create function campaign.judge(i campaign.installation, c campaign.media_case, e jsonb, out why text, out until_at timestamptz)
language plpgsql set search_path=pg_catalog,campaign,pg_temp as $$
declare
  s case_state; p media_proposal; h record; act text:=e->>'action'; asked text:=c.body->>'kind';
  seen timestamptz:=clock_timestamp();
begin
  select * into s from case_state where id=c.id;
  why:=coalesce(obstacle(i,c),case
    when mode_of(i,c)<>'execute' or i.write_until is null or i.write_until<=seen then 'sending is not released'
    when (act=any(i.enabled_actions)) is not true or act is distinct from case when asked in ('notice','closure') then 'pause'
      when asked in ('budget','exception') then 'budget' when asked='bid' then 'bid' end
      then 'the case permits no such change'
    when s.id is null or s.declined or e->'proposalRevision' is distinct from c.authority->'proposalRevision'
      then 'the proposal is not current'
    when e->>'caseId' is distinct from c.id or e->'accountId' is distinct from c.body->'accountId'
      or e->'campaignId' is distinct from c.body->'campaignId' or e->'reviewId' is distinct from c.body->'reviewId'
      or e->'mappingRevision' is distinct from c.body->'mappingRevision' or e->>'planId' is distinct from i.active_plan
      or e->'admissionId' is distinct from c.authority->'admissionId' then 'the evaluation does not match the admitted case'
    when e->>'policyDigest' is distinct from case when act='bid' then i.bid_policy_digest else i.policy_digest end
      then 'the loaded policy is not the approved one'
    when exists(select from media_action u where u.campaign=c.body->>'campaignId' and u.business_key is distinct from e->>'key'
      and u.state in ('sending','unknown','observed_unattributed')) then 'another change of the campaign is unresolved'
  end);
  if why is not null then return; end if;

  select least(min((o->>'at')::timestamptz)+interval '60 seconds',(e->>'expiresAt')::timestamptz,
      (e->>'calendarBoundary')::timestamptz)-i.clock_error into until_at
    from jsonb_array_elements(e->'observations') o
    having bool_and(coalesce(o->>'id','')<>'' and coalesce((o->>'at')::timestamptz<=seen+i.clock_error,false));
  if until_at is null or e->>'expiresAt' is null or e->>'calendarBoundary' is null then
    why:='an observation is missing, unnamed or from the future'; return;
  end if;
  until_at:=least(until_at,(c.authority->>'expiresAt')::timestamptz,i.write_until,
    ((seen at time zone i.time_zone)::date+1)::timestamp at time zone i.time_zone);

  if act='pause' then
    why:=case
      when c.body->>'closed' is distinct from 'true' or c.body->>'inventoryRestricted' is distinct from 'false'
        or coalesce(c.body->>'closeId','')='' then 'the close is not final'
      when s.decision is distinct from 'verified' then 'the stop is not verified'
      when e->'resourceId' is distinct from c.body->'campaignId' or e->>'targetMicros' is not null
        then 'the pause names something else than the campaign'
      when exists(select from jsonb_array_elements(e->'observations') o where o->>'value' like 'available=%'
          and o->>'value'<>'available=false')
        or not exists(select from jsonb_array_elements(e->'observations') o where o->>'value'='available=false'
          and e->>'manifest'=(c.body->>'closeId')||':'||(o->>'id')) then 'no fresh reading under the close shows no tickets left'
    end;
  else
    select * into h from certified(i);
    p:=proposal_of(c);
    why:=case
      when c.body->>'closed' is distinct from 'false' then 'the performance is closed'
      when p.seq is null or p.state<>'open' then 'there is no unsent proposal'
      when e->'resourceId' is distinct from p.terms->'resourceId' or e->'targetMicros' is distinct from p.terms->'targetMicros'
        then 'the change is not the selected one'
      when h.stale is not null then h.stale
      when (h.report).id is distinct from e->>'manifest'
        or e->>'manifest' is distinct from (select body->>'snapshotId' from media_pool where review=p.review)
        then 'the reviewed report is not the certified one'
      when cooling(i,p.campaign,p.reporting_day,case when p.kind='budget' then p.review end,
        case when p.kind='bid' then c.id end) then 'the campaign is cooling'
      when p.waits and not (s.eligible and signed_off(i,p,c.id)) then 'the approvers have not approved these terms'
    end;
    until_at:=least(until_at,h.boundary,p.until_at,case when p.waits then (select min(a.valid_until) from media_approval a
      where a.id=c.id and a.revision=p.revision and a.signer=any(i.approvers)) end);
  end if;
  if why is null and until_at<=clock_timestamp() then why:='the evidence has expired'; end if;
end $$;

create function campaign.attempt_of(u campaign.media_action) returns jsonb
language sql stable set search_path=pg_catalog,campaign,pg_temp as $$
  select jsonb_strip_nulls(jsonb_build_object('attemptId',u.attempt,'evaluation',u.evidence,'state',u.state,
    'reference',u.receipt,'consumedAt',u.consumed_at))
$$;

create function campaign.thread_of(t campaign.media_thread) returns jsonb
language sql stable set search_path=pg_catalog,campaign,pg_temp as $$
  select jsonb_build_object('deliveryId',t.delivery,'workspace',t.workspace,'channel',t.channel,'parent',t.parent,
    'revision',t.revision,'deadline',t.deadline,'state',case when t.closed then 'closed' else 'active' end)
$$;

create function campaign.history(k text) returns jsonb language plpgsql stable
set search_path=pg_catalog,campaign,pg_temp as $$
declare c media_case; s case_state; t media_thread; chosen jsonb;
begin
  select * into strict c from media_case where id=k;
  select * into s from case_state where id=k;
  select * into t from media_thread where id=k and revision=(c.authority->>'proposalRevision')::int;
  if c.body->>'kind' in ('budget','exception') and coalesce(c.authority->>'mode','execute')='execute' then
    select d into chosen from media_pool_review r,jsonb_array_elements(r.plan->'decisions') d
      where r.review=c.body->>'reviewId' and to_jsonb(r.revision)=c.authority->'proposalRevision'
        and d->>'id'=c.body->>'campaignId';
  end if;
  return jsonb_strip_nulls(jsonb_build_object('caseId',k,'status',coalesce(s.status,'unopened'),'reason',coalesce(s.reason,''),
    'selection',chosen,'deliveryId',t.delivery,'thread',case when t.parent is not null then thread_of(t) end))
    ||jsonb_build_object('heldCents',case when c.body->>'kind' in ('budget','exception') then (select coalesce(sum(held_cents),0)
        from media_proposal where kind='budget' and review=c.body->>'reviewId' and campaign=c.body->>'campaignId'
          and state in ('open','sent')) else 0 end,
      'attempts',coalesce((select jsonb_agg(attempt_of(u) order by u.seq) from media_action u
        where u.id=k and u.state<>'cancelled'),'[]'::jsonb),
      'events',coalesce((select jsonb_agg(state order by seq) from media_event where id=k),'[]'::jsonb));
end $$;

create function campaign.euros(micros bigint) returns text
language sql immutable set search_path=pg_catalog as $$
  select '€'||case when micros%1000000=0 then (micros/1000000)::text
    when micros%10000=0 then to_char(micros/1000000.0,'FM999999990.00')
    else trim(trailing '0' from (micros/1000000.0)::numeric(20,6)::text) end
$$;

-- Record how a sent change ended. An applied budget becomes the recorded setting, and a refused change frees its hold.
create function campaign.conclude(u campaign.media_action, ended text, why text, reference text) returns void
language plpgsql set search_path=pg_catalog,campaign,pg_temp as $$
declare p media_proposal; applied boolean:=ended in ('confirmed','operator_applied');
begin
  update media_action set state=ended,receipt=coalesce(reference,receipt) where attempt=u.attempt;
  if applied or ended in ('refused','operator_refused') then
    update media_proposal set state=case when applied then 'settled' else 'closed' end where seq=u.proposal returning * into p;
    if p.kind='budget' then
      if applied then update media_setting set cents=(p.terms->>'targetMicros')::bigint/10000 where budget=p.terms->>'resourceId'; end if;
      update media_allocation set version=version+1 where id=(select allocation from media_pool where review=p.review);
    end if;
  end if;
  perform set_status(u.id,ended,why,ended);
end $$;

create function campaign.journal(op text,a jsonb) returns jsonb language plpgsql security definer
set search_path=pg_catalog,campaign,pg_temp as $$
declare
  i installation; c media_case; s case_state; p media_proposal; t media_thread; u media_action; l media_allocation;
  h record; pool jsonb; plan jsonb:=a->'plan'; e jsonb:=a->'evaluation'; terms jsonb:=a->'terms'; d jsonb; m jsonb;
  k text:=coalesce(a->>'caseId',a->>'proposalId'); rev integer:=(a->>'revision')::int;
  delivery_key text:=coalesce(a->>'deliveryId',a->'thread'->>'deliveryId');
  blocked text; misfit text; live boolean; current boolean; freed boolean; was bigint; goal bigint; added bigint:=0;
  verdict record; member record; now_at timestamptz;
begin
  -- One lock orders every reserve, send, settlement, freeze and expiry.
  select * into strict i from installation for update;
  perform expire();
  if op='readAllocation' then
    select body into pool from media_pool where review=a->>'reviewId' and body->>'accountId'=i.account;
    perform require(pool is not null,'unknown review '||(a->>'reviewId'));
    select * into l from media_allocation where id=pool->>'allocationId';
    return jsonb_build_object('version',l.version,'limitCents',l.limit_cents,'cooling',(select
      coalesce(jsonb_agg(id order by id),'[]'::jsonb) from jsonb_array_elements_text(pool->'expectedCampaignIds') id
      where cooling(i,id,(pool->>'closedThrough')::date,a->>'reviewId',null)))||(select jsonb_build_object(
      'heldCents',coalesce(sum(held_cents),0),'holds',coalesce(jsonb_agg(jsonb_build_object('reviewId',review,
        'campaignId',campaign,'cents',held_cents) order by seq),'[]'::jsonb))
      from media_proposal join media_pool using(review) where allocation=l.id and state in ('open','sent') and held_cents>0);
  end if;

  if delivery_key is not null then
    select * into t from media_thread where delivery=delivery_key;
    k:=t.id;
  elsif a->>'attemptId' is not null then
    select * into u from media_action where attempt=a->>'attemptId';
    k:=u.id;
  end if;
  select * into c from media_case where id=k and body->>'accountId'=i.account;
  perform require(c.id is not null,'unknown case, delivery or attempt');
  select * into s from case_state where id=k;
  p:=proposal_of(c);
  blocked:=coalesce(obstacle(i,c),case when s.declined then 'the revision was declined'
    when mode_of(i,c)<>'execute' or i.write_until is null or i.write_until<=clock_timestamp() then 'sending is not released' end);
  live:=blocked is null;
  current:=coalesce(rev,t.revision)=(c.authority->>'proposalRevision')::int;

  -- These also answer after the permission has ended.
  if op='getHistory' then return history(k); end if;
  if op='getShadows' then
    return (select coalesce(jsonb_agg(body order by body->>'at'),'[]'::jsonb) from media_shadow where id=k);
  end if;
  if op='settle' then
    perform require(a->>'settlement' in ('confirmed','refused','observed_unattributed','unknown'),'unknown settlement');
    if u.state in ('sending','unknown','observed_unattributed') then
      perform conclude(u,case when a->>'settlement'='confirmed' and coalesce(a->>'reference','')='' then 'unknown'
        else a->>'settlement' end,a->>'reason',a->>'reference');
    end if;
    return history(k);
  end if;
  if op='closeProposal' then
    if current then
      if p.state='open' then perform release(p,a->>'reason'); end if;
      perform close_unsent(k,a->>'reason');
    end if;
    return history(k);
  end if;
  if op='openCase' then
    perform require(c.body->>'admitted'='true','the case is not admitted');
    perform enter(k);
    return history(k);
  end if;
  if op='recordDecision' then
    if a->>'status'='verified' then
      perform require(live,blocked);
      -- A stop takes the place of whatever the campaign was still waiting to spend.
      for p in select * from media_proposal where campaign=c.body->>'campaignId' and state='open'
        and (kind='bid' or held_cents>0) and c.body->>'closed'='true' and c.body->>'closeId'<>'' order by seq loop
        perform release(p,'paused');
      end loop;
    end if;
    perform enter(k);
    update case_state set decision=a->>'status' where id=k;
    perform set_status(k,a->>'status',a->>'reason','decision:'||(a->>'status'));
    return history(k);
  end if;
  if op='recordShadow' then
    perform require(obstacle(i,c) is null and mode_of(i,c)='shadow','this case keeps no shadow proposal');
    insert into media_shadow values(k,a->>'policyDigest',jsonb_strip_nulls(jsonb_build_object('caseId',k,
      'policyDigest',a->'policyDigest','action',a->'action','resourceId',a->'resourceId','targetMicros',a->'targetMicros',
      'reason',a->'reason','at',clock_timestamp()))) on conflict do nothing;
    return to_jsonb(found);
  end if;

  if op='commitPool' then
    perform require(current and c.body->>'reviewId'=a->>'reviewId','that review or revision is not the current one');
    if exists(select from media_pool_review where review=a->>'reviewId' and revision=rev) then return history(k); end if;
    perform require(live and c.body->>'kind' in ('budget','exception'),coalesce(blocked,'the case permits no budget change'));
    select body into pool from media_pool where review=a->>'reviewId' and body->>'accountId'=i.account;
    select * into l from media_allocation where id=pool->>'allocationId';
    select * into h from certified(i);
    perform require(h.stale is null,h.stale);
    perform require(pool->>'planId'=i.active_plan and pool->>'snapshotId'=(h.report).id,
      'the reviewed report is not the certified one');
    perform require((select jsonb_agg(id order by id) from (select x->>'id' from jsonb_array_elements(plan->'decisions') x
        union all select * from jsonb_array_elements_text(plan->'missing')) named(id))
      =(select jsonb_agg(id order by id) from jsonb_array_elements_text(pool->'expectedCampaignIds') id),
      'the plan does not name every expected campaign once');
    for d in select * from jsonb_array_elements(plan->'decisions') loop
      select x into m from jsonb_array_elements(pool->'campaigns') x where x->>'id'=d->>'id' and x->>'budgetId'=d->>'budgetId';
      was:=(d->>'currentCents')::bigint; goal:=(d->>'targetCents')::bigint;
      if d->>'action' in ('raise','lower') then
        perform require((d->>'action'='raise')=(goal>was) and goal<>was and (goal<was or plan->>'complete'='true')
          and m->>'eligible'='true' and m->>'dedicated'='true' and m->>'frozen'='false' and m->>'cooling'='false'
          and m->>'inventory'='on_sale' and goal between (pool->>'minimumTargetCents')::bigint and (pool->>'maximumTargetCents')::bigint
          and 4*abs(goal-was)<=was and (goal=(d->>'ordinaryCents')::bigint
            or (goal=(m->>'exceptionCents')::bigint and d->>'approvalRequired'='true'))
          and (pool->>'manualReview' is distinct from 'true' or d->>'approvalRequired'='true'),
          'the plan allows no such change of '||(d->>'id'));
        added:=added+greatest(0,goal-was);
      else
        perform require(m is not null and goal=was,'an unchanged campaign has another amount: '||(d->>'id'));
      end if;
    end loop;
    misfit:=case
      when l.version<>(a->>'expectedVersion')::bigint then 'stale_allocation'
      when exists(select from jsonb_array_elements(plan->'decisions') x left join media_setting on budget=x->>'budgetId'
        and allocation=l.id where cents is distinct from (x->>'currentCents')::bigint) then 'setting_changed'
      when exists(select from jsonb_array_elements(plan->'decisions') x where x->>'action' in ('raise','lower')
        and cooling(i,x->>'id',(pool->>'closedThrough')::date,a->>'reviewId',null)) then 'cooling'
      when added+(select sum(cents) from media_setting where allocation=l.id)
        +(select coalesce(sum(held_cents),0) from media_proposal join media_pool using(review) where allocation=l.id
          and (state='sent' or state='open' and review<>a->>'reviewId'))>l.limit_cents then 'capacity' end;
    if misfit is not null then
      perform set_status(k,'hold',misfit,'not_stored:'||misfit);
      return history(k);
    end if;
    -- The new review takes the place of what an earlier revision had not sent.
    freed:=exists(select from media_proposal where kind='budget' and review=a->>'reviewId' and state='open' and held_cents>0);
    update media_proposal set state='closed' where kind='budget' and review=a->>'reviewId' and state='open';
    update media_pool_review set active=false where review=a->>'reviewId' and active;
    insert into media_pool_review(review,revision,stored_by,plan) values(a->>'reviewId',rev,k,plan);
    insert into media_proposal(kind,opened_by,review,revision,campaign,terms,reporting_day,held_cents,waits,until_at)
      select 'budget',k,a->>'reviewId',rev,x->>'id',jsonb_build_object('resourceId',x->'budgetId',
        'currentMicros',((x->>'currentCents')::bigint*10000)::text,'targetMicros',((x->>'targetCents')::bigint*10000)::text),
        (pool->>'closedThrough')::date,greatest(0,(x->>'targetCents')::bigint-(x->>'currentCents')::bigint),
        x->>'approvalRequired'='true',(c.authority->>'expiresAt')::timestamptz
      from jsonb_array_elements(plan->'decisions') x where x->>'action' in ('raise','lower');
    if freed or added>0 then update media_allocation set version=version+1 where id=l.id; end if;
    -- Every case of the review reads what was decided for its own campaign.
    for member in select o.id,x->>'action' as action,x->>'reason' as reason
      from media_case o join jsonb_array_elements(plan->'decisions') x on x->>'id'=o.body->>'campaignId'
      where o.body->>'reviewId'=a->>'reviewId' and o.body->>'kind' in ('budget','exception')
        and (o.authority->>'proposalRevision')::int=rev and obstacle(i,o) is null and mode_of(i,o)='execute' loop
      perform enter(member.id);
      update case_state set eligible=false where id=member.id;
      perform set_status(member.id,case when member.action in ('raise','lower') then 'held' else member.action end,
        member.reason,'committed');
    end loop;
    return history(k);
  end if;

  if op='proposeBid' then
    perform require(current and c.body->>'kind'='bid','that bid or revision is not the current one');
    if p.seq is not null then
      if p.terms<>terms and p.state='open' then perform release(p,'setting_changed'); end if;
      return history(k);
    end if;
    perform require(live,blocked);
    select body into pool from media_pool where review=c.body->>'reviewId' and body->>'accountId'=i.account;
    was:=(terms->>'currentMicros')::bigint; goal:=(terms->>'targetMicros')::bigint;
    perform require(terms->'resourceId'=c.body->'resourceName' and goal>was and was>0
      and goal<=(pool->'bids'->>'maximumMicros')::bigint and 100*(goal-was)<=(pool->'bids'->>'stepPercent')::bigint*was,
      'the plan allows no such bid');
    if cooling(i,c.body->>'campaignId',(pool->>'closedThrough')::date,null,k) then
      perform set_status(k,'hold','cooling','not_stored:cooling');
      return history(k);
    end if;
    insert into media_proposal(kind,opened_by,review,revision,campaign,terms,reporting_day,held_cents,waits,until_at)
      values('bid',k,c.body->>'reviewId',rev,c.body->>'campaignId',terms,(pool->>'closedThrough')::date,0,true,
        (c.authority->>'expiresAt')::timestamptz);
    perform enter(k);
    perform set_status(k,'held','the bid waits for the approvers','bid_proposed');
    return history(k);
  end if;

  if op='claimThread' then
    perform require(live and current and p.state='open',coalesce(blocked,'the case has no current proposal'));
    insert into media_thread(delivery,id,revision,workspace,channel,deadline) values(gen_random_uuid()::text,k,rev,
      i.workspace,i.channel,date_trunc('milliseconds',p.until_at)) on conflict(id,revision) do nothing;
    select * into t from media_thread where id=k and revision=rev;
    perform require(not t.closed,'the delivery is closed');
    return to_jsonb(t.delivery);
  end if;
  if delivery_key is not null then
    live:=live and current and not t.closed and p.state='open';
    if op='consumePost' then
      perform require(live and t.consumed_at is null,coalesce(blocked,'the delivery permits no post'));
      update media_thread set consumed_at=clock_timestamp() where delivery=t.delivery;
      return jsonb_build_object('workspace',t.workspace,'channel',t.channel,'revision',t.revision,'deadline',t.deadline,
        'text',format('Case %s revision %s proposes to change the %s %s from %s to %s.',k,t.revision,
          case when p.kind='bid' then 'bid of keyword' else 'daily budget' end,p.terms->>'resourceId',
          euros((p.terms->>'currentMicros')::bigint),euros((p.terms->>'targetMicros')::bigint))
        ||(select string_agg(format(' %s, please approve or decline revision %s before %s (%s).',who,t.revision,
          to_char(t.deadline at time zone i.time_zone,'FMDD FMMonth YYYY HH24:MI'),i.time_zone),'' order by place)
          from unnest(i.approvers) with ordinality approver(who,place)));
    elsif op='saveThread' then
      d:=a->'thread';
      if not live or t.consumed_at is null or d->>'workspace'<>t.workspace or d->>'channel'<>t.channel
        or (d->>'revision')::int<>t.revision or (d->>'deadline')::timestamptz<>t.deadline or coalesce(d->>'parent','')='' then
        return 'false';
      end if;
      update media_thread set parent=d->>'parent' where delivery=t.delivery and parent is null;
      return to_jsonb((select parent=d->>'parent' from media_thread where delivery=t.delivery));
    elsif op='getClaimedThread' then
      perform require(live and t.parent is not null,coalesce(blocked,'the delivery has no active thread'));
      return thread_of(t);
    elsif op='recordReplyPage' then
      if not live or t.parent is null then return 'false'; end if;
      for d in select * from jsonb_array_elements(a->'replies') loop
        continue when d->>'parent' is distinct from t.parent;
        insert into media_reply values(t.delivery,d->>'id',d->>'sender',d) on conflict do nothing;
        if found and d->>'sender'=any(i.approvers) and d->>'text' ~* '\m(declin|reject)' then
          update case_state set declined=true where id=k;
          perform release(p,'declined');
          perform close_unsent(k,'declined');
        end if;
      end loop;
      if a->>'complete'='true' then
        update media_thread set through_time=greatest(through_time,(a->>'through')::timestamptz) where delivery=t.delivery;
      end if;
      return to_jsonb(a->>'complete'='true');
    end if;
  end if;
  if op='markEligible' then
    if current and s.eligible then return 'true'; end if;
    if not (live and current and p.state='open' and (not p.waits or signed_off(i,p,k))) is true then return 'false'; end if;
    update case_state set eligible=true where id=k;
    perform note(k,'eligible','');
    return 'true';
  end if;

  if op='beginAttempt' then
    -- An attempt that was sent answers for its key, whatever became of the permission.
    select * into u from media_action where business_key=e->>'key' and state<>'cancelled';
    if u.attempt is not null and (u.state<>'prepared' or u.evidence=e) then return attempt_of(u); end if;
    perform enter(k);
    select * into verdict from judge(i,c,e);
    perform require(verdict.why is null and current,'attempt denied: '||coalesce(verdict.why,'the proposal is not current'));
    update media_action set state='cancelled' where attempt=u.attempt;
    insert into media_action(attempt,id,business_key,proposal,campaign,evidence,expires_at) values(gen_random_uuid()::text,k,
      e->>'key',case when e->>'action'<>'pause' then p.seq end,c.body->>'campaignId',e,verdict.until_at) returning * into u;
    perform set_status(k,'prepared','','prepared');
    return attempt_of(u);
  end if;
  if op='consumeDispatch' then
    d:=a->'payloadIdentity';
    select * into verdict from judge(i,c,u.evidence);
    now_at:=clock_timestamp();
    verdict.until_at:=least(verdict.until_at,u.expires_at,now_at+interval '2 seconds');
    misfit:=case when u.state<>'prepared' then 'the permission was spent' when verdict.why is not null then verdict.why
      when jsonb_build_array(d->'accountId',d->'resourceId',d->'action',d->'targetMicros')
        <>jsonb_build_array(u.evidence->'accountId',u.evidence->'resourceId',u.evidence->'action',u.evidence->'targetMicros')
        then 'the request is not the prepared one'
      when verdict.until_at<=now_at then 'the evidence has expired' end;
    if misfit is not null then
      perform note(k,'dispatch_refused',misfit);
      return jsonb_build_object('granted',false,'expiresAt',now_at,'remainingMs',0);
    end if;
    update media_action set state='sending',consumed_at=now_at,grant_until=verdict.until_at where attempt=u.attempt;
    update media_proposal set state='sent' where seq=u.proposal;
    perform set_status(k,'sending','','sending');
    return jsonb_build_object('granted',true,'expiresAt',verdict.until_at,
      'remainingMs',floor(extract(epoch from verdict.until_at-now_at)*1000));
  end if;
  raise exception 'unsupported operation %',op;
end $$;

-- The plan administrator admits pools and cases, releases or freezes sending, and reconciles a setting the company changed.
create function campaign.administer(op text,a jsonb) returns jsonb language plpgsql security definer
set search_path=pg_catalog,campaign,pg_temp as $$
declare i installation; c media_case; p media_proposal; k text:=a->>'caseId'; pool jsonb:=a->'pool'; moved text[];
begin
  select * into strict i from installation for update;
  perform expire();
  if pool is not null then
    perform require(pool->>'accountId'=i.account and pool->>'planId'=i.active_plan and pool->>'timeZone'=i.time_zone
      and pool->>'currency'=i.currency,'the pool is of another account, plan, time zone or currency');
  end if;
  if op='release' then
    update installation set mode=a->>'mode',active_plan=a->>'planId',policy_digest=a->>'policyDigest',
      bid_policy_digest=a->>'bidPolicyDigest',enabled_actions=array(select jsonb_array_elements_text(a->'enabledActions')),
      write_until=(a->>'writeUntil')::timestamptz,frozen=false;
  elsif op='freeze' then
    update installation set frozen=true;
    for p in select * from media_proposal where state='open' order by seq loop perform release(p,'frozen'); end loop;
    for k in select id from media_action where state='prepared' loop perform close_unsent(k,'frozen'); end loop;
  elsif op='admitPool' then
    insert into media_allocation(id,limit_cents) values(pool->>'allocationId',(pool->>'settingsLimitCents')::bigint)
      on conflict(id) do update set limit_cents=excluded.limit_cents,version=media_allocation.version+1
      where media_allocation.limit_cents<>excluded.limit_cents;
    insert into media_pool values(a->>'reviewId',pool->>'allocationId',pool);
    insert into media_setting select x->>'budgetId',pool->>'allocationId',x->>'id',(x->>'currentCents')::bigint
      from jsonb_array_elements(pool->'campaigns') x on conflict do nothing;
  elsif op='admitCase' then
    perform require(a->'case'->>'accountId'=i.account,'the case is of another account');
    insert into media_case(id,body,authority) values(a->'case'->>'caseId',a->'case',a->'authority');
  elsif op='setCalendar' then
    insert into media_calendar select (x->>'day')::date,(x->>'dueAt')::timestamptz from jsonb_array_elements(a->'days') x
      on conflict(day) do update set due_at=excluded.due_at;
  elsif op='recordSetting' then
    update media_allocation set version=version+1 where id=(select allocation from media_setting where budget=a->>'budgetId');
    perform require(found,'unknown budget');
    update media_setting set cents=(a->>'cents')::bigint where budget=a->>'budgetId';
  elsif op in ('replaceTerms','withdraw') then
    select * into c from media_case where id=k;
    perform require(c.id is not null,'unknown case');
    if op='withdraw' then
      p:=proposal_of(c);
      if p.state='open' then perform release(p,'withdrawn'); end if;
      perform close_unsent(k,'withdrawn');
      update media_case set authority=authority||'{"authorized":false}' where id=k;
    else
      -- A review is stored once for all its cases, so those that have not sent their change move to one new revision
      -- together. The old hold stays until that revision is stored.
      perform require(not sent(k),'the case has sent its change');
      moved:=array(select o.id from media_case o where o.id=k or c.body->>'kind' in ('budget','exception')
        and o.body->>'kind' in ('budget','exception') and o.body->>'reviewId'=c.body->>'reviewId' and not sent(o.id));
      update media_action set state='cancelled' where id=any(moved) and state='prepared';
      update media_thread set closed=true where id=any(moved) and not closed;
      update media_proposal set state='closed' where kind='bid' and opened_by=k and state='open';
      update case_state set status='open',reason='',decision=null,eligible=false,declined=false where id=any(moved);
      update media_case set authority=authority||jsonb_build_object('proposalRevision',(select
        max((o.authority->>'proposalRevision')::int)+1 from media_case o where o.id=any(moved))) where id=any(moved);
      update media_pool set body=pool where review=c.body->>'reviewId' and pool is not null;
      perform note(id,'replaced','') from media_case where id=any(moved);
    end if;
  else raise exception 'unsupported administration %',op; end if;
  return 'true';
end $$;

-- The company's own approval system records who signed or declined which exact terms.
create function campaign.import_approval(a jsonb) returns jsonb language plpgsql security definer
set search_path=pg_catalog,campaign,pg_temp as $$
declare i installation; c media_case; p media_proposal; k text:=a->>'caseId'; agreed boolean:=(a->>'approved')::boolean;
begin
  select * into strict i from installation for update;
  perform expire();
  select * into c from media_case where id=k;
  perform require(a->>'signer'=any(i.approvers) and a->'revision'=c.authority->'proposalRevision',
    'not an approver of the current revision');
  insert into media_approval values(k,(a->>'revision')::int,a->>'signer',agreed,a->'terms',(a->>'validUntil')::timestamptz)
    on conflict do nothing;
  perform require((select approved=agreed and signed_terms=a->'terms' from media_approval
    where id=k and revision=(a->>'revision')::int and signer=a->>'signer'),'the approver already decided otherwise');
  if not agreed then
    perform enter(k);
    update case_state set declined=true where id=k;
    p:=proposal_of(c);
    if p.state='open' then perform release(p,'declined'); end if;
    perform close_unsent(k,'declined');
  end if;
  return 'true';
end $$;

-- A separate role can resolve an outstanding change even after shutdown.
create function campaign.settle_existing_attempt(k text,expected text,decision text,evidence_text text)
returns text language plpgsql security definer set search_path=pg_catalog,campaign,pg_temp as $$
declare u media_action;
begin
  perform require(decision in ('applied','refused','unknown') and length(trim(evidence_text))>0,'invalid resolution');
  perform 1 from installation for update;
  select * into strict u from media_action where attempt=k for update;
  if u.resolution is not null then
    perform require(u.resolution->>'decision'=decision and u.resolution->>'evidence'=evidence_text,'conflicting settlement');
    return u.state;
  end if;
  perform require(u.state=expected and expected in ('sending','unknown','observed_unattributed') and
    u.consumed_at is not null and u.evidence->>'accountId'=(select account from installation),'not an outstanding attempt');
  if decision='unknown' then
    perform note(u.id,'operator_unknown',session_user||' '||evidence_text);
    return u.state;
  end if;
  update media_action set resolution=jsonb_build_object('decision',decision,'evidence',evidence_text,
    'officer',session_user,'at',clock_timestamp()) where attempt=k;
  perform conclude(u,'operator_'||decision,session_user||' '||evidence_text,null);
  return 'operator_'||decision;
end $$;

create function campaign.experiments(op text,a jsonb) returns jsonb language plpgsql security definer
set search_path=pg_catalog,campaign,pg_temp as $$
declare k text; v jsonb; typ text;
begin
  if op='claimAdvice' then
    update advice set claimed=clock_timestamp() where id=(select id from advice
      where claimed is null and until_at>clock_timestamp() order by id limit 1 for update skip locked)
      returning payload into v;
    return coalesce(v,'null'::jsonb);
  elsif op='recordAdvice' then
    update advice set answer=a->'result' where id=a->>'id' and claimed is not null
      and until_at>clock_timestamp() and answer is null;
    return to_jsonb(found);
  end if;
  typ:=case op when 'recordFinding' then 'finding' when 'recordHypothesis' then 'hypothesis' when 'getManifest' then 'manifest'
    when 'getPoolFixture' then 'fixture' when 'getReceiverEvidence' then 'receipts' else 'comparison' end;
  -- A comparison is saved and read under its experiment and the names of its two sides.
  k:=case when op in ('saveComparison','getComparison') then jsonb_build_array(
      coalesce(a->>'experimentId',a->'artifact'->>'id'),a->>'baseline',a->>'candidate')::text
    else coalesce(a->>'caseId',a->>'id',a->>'experimentId',a->>'fixtureId',a->>'runId') end;
  if op in ('recordHypothesis','recordFinding','saveComparison') then
    v:=coalesce(a->'artifact',a);
    insert into artifact values(typ,k,v) on conflict do nothing;
    perform require((select body=v from artifact where kind=typ and id=k),'conflicting repeat');
    return 'true';
  end if;
  perform require(op in ('getManifest','getPoolFixture','getComparison','getReceiverEvidence'),'unsupported study operation');
  select body into v from artifact where kind=typ and id=k;
  if op='getReceiverEvidence' and (v is null or (v->>'available') is distinct from 'true') then
    return '{"available":false,"received":0,"applied":0,"arrivals":[]}';
  end if;
  perform require(v is not null,'unavailable evidence_text');
  return v;
end $$;

create function campaign.creative_feed(op text,a jsonb) returns jsonb language plpgsql security definer
set search_path=pg_catalog,campaign,pg_temp as $$
declare v jsonb;
begin
  perform require(op='resolveVersion','unsupported creative request');
  -- The version that ran at that moment, also when another has replaced it since. Its rights have to hold today.
  select case when count(*)=1 and bool_and(permitted and (body->>'validUntil')::timestamptz>clock_timestamp())
    then (jsonb_agg(body)->0) else 'null'::jsonb end into v from media_version
    where ad=a->>'adId' and starts<=(a->>'observedAt')::timestamptz and ends>(a->>'observedAt')::timestamptz;
  return v;
end $$;

create function campaign.market_context(op text,a jsonb) returns jsonb language plpgsql security definer
set search_path=pg_catalog,campaign,pg_temp as $$
declare v jsonb;
begin
  perform require(op='readCohort','unsupported market request');
  select body->'summary' into v from artifact where kind='market' and id=jsonb_build_array(
    a->>'market',a->>'periodId',a->>'category')::text and (body->>'authorizedUntil')::timestamptz>clock_timestamp();
  return coalesce(v,'{"available":false,"source":"none","summary":"No comparable market data"}'::jsonb);
end $$;

-- The current record of a clip whose rights hold now, whichever ad shows it. Null when they do not.
create function campaign.licensed(clip_owner text, clip_version text, clip_identity text) returns jsonb
language sql stable set search_path=pg_catalog,campaign,pg_temp as $$
  select body from media_version where permitted and body->>'owner'=clip_owner and body->>'version'=clip_version
    and body->>'identity'=clip_identity and (body->>'validUntil')::timestamptz>clock_timestamp()
    order by (body->>'validUntil')::timestamptz desc,ad limit 1
$$;

create function campaign.creative_store(op text,a jsonb) returns jsonb language plpgsql security definer
set search_path=pg_catalog,campaign,pg_temp as $$
declare key text; data jsonb:=a->'asset'; claimed_now boolean; item analysis; pub publication;
begin
  if op='claimAnalysis' then
    perform require(licensed(data->>'owner',data->>'version',data->>'identity') is not null,'rights unavailable');
    insert into analysis(id,owner,version,identity,rubric,model,profile) values(gen_random_uuid()::text,data->>'owner',
      data->>'version',data->>'identity',a->>'rubric',a->>'model',a->>'profile')
      on conflict do nothing returning id into key;
    claimed_now:=found;
    if not claimed_now then select id into strict key from analysis where (owner,version,identity,rubric,model,profile)
      =(data->>'owner',data->>'version',data->>'identity',a->>'rubric',a->>'model',a->>'profile'); end if;
    return jsonb_build_object('id',key,'claimed',claimed_now);
  end if;
  if op='loadStudy' then
    select body into strict data from artifact where kind='study' and id=a->>'studyId' and body->>'permitted'='true';
    return data;
  end if;
  if op='saveDraft' then
    key:=(a->>'studyId')||'/r'||(a->>'revision');
    insert into artifact values('draft',key,a) on conflict do nothing;
    perform require((select body=a from artifact where kind='draft' and id=key),'draft already exists');
    return to_jsonb(key);
  end if;
  if op in ('getPublication','claimPublication','consumePublication','recordPublication') then
    select * into strict pub from publication where id=a->>'publicationId' for update;
    if op='recordPublication' then
      update publication set result=a where id=pub.id and consumed and result is null;
      return to_jsonb(found);
    end if;
    perform require(pub.approved and pub.content->>'approved'='true','publication not approved');
    if op='claimPublication' then
      update publication set claimed=true where id=pub.id and not claimed;return to_jsonb(found);
    elsif op='consumePublication' then
      update publication set consumed=true where id=pub.id and claimed and not consumed;
      perform require(found,'publication already consumed');
    end if;
    return pub.content;
  end if;
  select * into strict item from analysis where id=a->>'analysisId' for update;
  if op='recordDeletion' then
    update analysis set deletion=a->>'status' where id=item.id and transfer and deletion is distinct from 'verified';
    return to_jsonb(found);
  elsif op='recordTransfer' then
    update analysis set upload=a where id=item.id and transfer and upload is null;return to_jsonb(found);
  end if;
  data:=licensed(item.owner,item.version,item.identity);
  perform require(data is not null,'rights revoked');
  if op='consumeTransfer' then
    update analysis set transfer=true where id=item.id and not transfer;
    perform require(found,'transfer already spent');return data;
  elsif op='consumeInference' then
    update analysis set inference=true where id=item.id and transfer and not inference and deletion is null;
    return to_jsonb(found);
  elsif op='recordObservation' then
    update analysis set result=a->'observation' where id=item.id and inference and result is null
      and version=a->'observation'->>'version' and identity=a->'observation'->>'identity';
    return to_jsonb(found);
  end if;
  raise exception 'unsupported creative operation';
end $$;

-- What a person may read without touching a table.
create view campaign.media_route as
  select id as case_id,body->>'occurrenceId' as occurrence,body->>'eventId' as event,body->>'day' as day,body->>'time' as time,
    body->>'accountId' as account,body->>'campaignId' as campaign,body->>'budgetId' as budget,body->>'mappingRevision' as revision
  from campaign.media_case;
create view campaign.media_close as
  select distinct body->>'occurrenceId' as occurrence,body->>'closeId' as close_id,(body->>'closed')::boolean as closed,
    (body->>'inventoryRestricted')::boolean as restricted
  from campaign.media_case where body->>'closeId'<>'';
create view campaign.media_policy as
  select i.account,i.currency,i.time_zone,i.basis,i.mode,i.frozen,i.write_until,i.enabled_actions,i.approvers,i.policy_digest,
    i.bid_policy_digest,p.review,p.body->>'planId' as plan,(p.body->>'settingsLimitCents')::bigint as limit_cents,
    (p.body->>'maximumCpaCents')::bigint as maximum_cpa_cents,(p.body->>'lowerCpaCents')::bigint as lower_cpa_cents,
    (p.body->>'minimumTargetCents')::bigint as minimum_target_cents,(p.body->>'maximumTargetCents')::bigint as maximum_target_cents,
    (p.body->>'minimumOrders')::bigint as minimum_orders,coalesce((p.body->>'manualReview')::boolean,false) as manual_review,
    p.body->'bids' as bids
  from campaign.installation i left join campaign.media_pool p on p.body->>'accountId'=i.account;
create view campaign.media_period as
  select d.manifest,d.manifest=h.manifest as certified,m.closed_through,d.campaign,d.criterion,d.day,d.cost_cents,
    d.orders as qualified_orders,d.complete,d.revision
  from campaign.media_daily_revision d join campaign.media_close_manifest m on m.id=d.manifest
    join campaign.report_head h on h.account=m.scope->>'accountId';
-- An auditor sees what happened to a case and when, without its text, its amounts or the people in it.
create view campaign.media_audit as
  select e.seq,e.id as case_id,c.body->>'kind' as kind,c.body->>'campaignId' as campaign,e.state,e.observed_at
  from campaign.media_event e left join campaign.media_case c using(id);
-- A reconciliation officer sees the changes that were sent and are not settled.
create view campaign.open_attempt as
  select u.attempt,u.id as case_id,u.campaign,u.state,u.evidence->>'action' as action,u.evidence->>'resourceId' as resource,
    u.evidence->>'targetMicros' as target_micros,u.consumed_at,u.receipt,coalesce(p.held_cents,0) as held_cents,u.evidence
  from campaign.media_action u left join campaign.media_proposal p on p.seq=u.proposal
  where u.state in ('sending','unknown','observed_unattributed');

revoke all on all functions in schema campaign from public;
revoke all on all tables in schema campaign from public;
-- One role for each caller. The operator puts one login into each role it needs.
grant usage on schema campaign to campaign_inputs,campaign_register,campaign_approvals,campaign_plan,campaign_orders,
  campaign_reports,campaign_studies,campaign_audit,campaign_settlement;
grant execute on function campaign.work(text,jsonb),campaign.performance(text,jsonb),campaign.creative_feed(text,jsonb),
  campaign.market_context(text,jsonb) to campaign_inputs;
grant select on campaign.media_route,campaign.media_close,campaign.media_policy,campaign.media_period to campaign_inputs;
grant execute on function campaign.journal(text,jsonb) to campaign_register;
grant execute on function campaign.import_approval(jsonb) to campaign_approvals;
grant execute on function campaign.administer(text,jsonb) to campaign_plan;
grant execute on function campaign.import_orders(jsonb) to campaign_orders;
grant execute on function campaign.report_store(text,jsonb) to campaign_reports;
grant execute on function campaign.experiments(text,jsonb),campaign.creative_store(text,jsonb) to campaign_studies;
grant execute on function campaign.audit_evidence(text,jsonb) to campaign_audit;
grant select on campaign.media_audit to campaign_audit;
grant execute on function campaign.settle_existing_attempt(text,text,text,text) to campaign_settlement;
grant select on campaign.open_attempt to campaign_settlement;
reset role;
revoke campaign_owner from current_user;
commit;
