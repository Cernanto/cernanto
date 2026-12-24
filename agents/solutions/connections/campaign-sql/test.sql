-- Copyright (c) 2026 Cernanto.
-- SPDX-License-Identifier: Apache-2.0

-- Run in a disposable database after 001-register.sql and Lantern's data. Everything here is rolled back.
begin;
set local search_path = pg_catalog,campaign,pg_temp;

-- The plan the desk stores for a review: the named campaigns get 10 percent more, the others keep their amount.
create function pg_temp.plan(review_id text, named text[]) returns jsonb language sql as $$
  select jsonb_build_object('complete',true,'missing','[]'::jsonb,'currentCents',sum(was),'proposedCents',sum(goal),
    'roomCents',0,'shortfallCents',0,'decisions',jsonb_agg(jsonb_build_object('id',m->'id','budgetId',m->'budgetId',
      'priority',m->'priority','currentCents',was,'ordinaryCents',goal,'targetCents',goal,'increaseCents',goal-was,
      'action',case when goal>was then 'raise' else 'hold' end,'reason',case when goal>was then 'selected' else 'ineligible' end,
      'roomBeforeCents',0,'roomAfterCents',0,'approvalRequired',false) order by m->'priority'))
  from media_pool, jsonb_array_elements(body->'campaigns') m, lateral (select (m->>'currentCents')::int) now_at(was),
    lateral (select was*case when m->>'id'=any(named) then 11 else 10 end/10) next_at(goal)
  where review=review_id
$$;
create function pg_temp.commit(k text, plan jsonb, version int default 1, revision int default 1) returns jsonb language sql as $$
  select journal('commitPool',jsonb_build_object('caseId',k,'reviewId',work('getCase',jsonb_build_object('caseId',k))->'reviewId',
    'expectedVersion',version,'plan',plan,'revision',revision))
$$;
create function pg_temp.history(k text) returns jsonb language sql as $$
  select journal('getHistory',jsonb_build_object('caseId',k))
$$;
create function pg_temp.pool(review text default 'PACE-19') returns jsonb language sql as $$
  select journal('readAllocation',jsonb_build_object('reviewId',review))
$$;
-- Prepare the case's own change on readings taken just now.
create function pg_temp.prepare(k text, act text, resource text, target text, manifest text, reading text) returns jsonb language sql as $$
  select journal('beginAttempt',jsonb_build_object('proposalId',k,'revision',a->'proposalRevision','evaluation',jsonb_strip_nulls(
    jsonb_build_object('caseId',k,'key',k||':'||act,'action',act,'accountId',c->'accountId','campaignId',c->'campaignId',
      'resourceId',resource,'targetMicros',target,'proposalRevision',a->'proposalRevision','manifest',manifest,
      'policyDigest',a->'requiredPolicyDigest','planId',a->'planId','reviewId',c->'reviewId',
      'mappingRevision',c->'mappingRevision','admissionId',a->'admissionId',
      'observations',jsonb_build_array(jsonb_build_object('id','obs-1','at',clock_timestamp(),'value',reading)),
      'expiresAt',clock_timestamp()+interval '30 seconds','calendarBoundary',clock_timestamp()+interval '1 hour'))))
  from (select work('getCase',jsonb_build_object('caseId',k)) c, work('getAuthority',jsonb_build_object('caseId',k)) a) facts
$$;
create function pg_temp.send(attempt jsonb) returns jsonb language sql as $$
  select journal('consumeDispatch',jsonb_build_object('attemptId',attempt->'attemptId','payloadIdentity',attempt->'evaluation'))
$$;
create function pg_temp.settle(attempt jsonb, settlement text, reference text default null) returns jsonb language sql as $$
  select journal('settle',jsonb_strip_nulls(jsonb_build_object('attemptId',attempt->'attemptId','settlement',settlement,
    'reason',settlement,'reference',reference)))
$$;
-- Post the case's proposal, answer it for both approvers and import what they signed.
create function pg_temp.approve(k text, revision int, terms jsonb) returns text language plpgsql as $$
declare delivery jsonb; post jsonb; who text;
begin
  delivery:=journal('claimThread',jsonb_build_object('caseId',k,'revision',revision));
  post:=journal('consumePost',jsonb_build_object('deliveryId',delivery));
  perform require(journal('saveThread',jsonb_build_object('thread',jsonb_build_object('deliveryId',delivery,'workspace',post->'workspace',
    'channel',post->'channel','parent',k||'/'||revision,'revision',revision,'deadline',post->'deadline','state','active')))='true','thread');
  foreach who in array array['lior','dana'] loop
    perform import_approval(jsonb_build_object('caseId',k,'revision',revision,'signer',who,'approved',true,'terms',terms,
      'validUntil',clock_timestamp()+interval '20 minutes'));
  end loop;
  perform require(journal('markEligible',jsonb_build_object('caseId',k,'revision',revision))='false','approved before the replies were read');
  perform require(journal('recordReplyPage',jsonb_build_object('deliveryId',delivery,'replies','[]'::jsonb,
    'through',clock_timestamp(),'complete',true))='true','replies');
  return post->>'text';
end $$;
-- One extract of the cost of some days, and its publication: the name of the certified report, or why there is none.
create function pg_temp.extract(parent text, report int, orders int, rows jsonb, next_page text default null) returns text language plpgsql as $$
declare x text; measured jsonb:=(select scope from media_extract where id='CLOSE-9');
begin
  x:=report_store('beginSlice',jsonb_build_object('scope',measured,'expectedManifest',parent,
    'sourceRevisions',jsonb_build_object('report',report,'orders',orders)))#>>'{}';
  perform report_store('stagePage',jsonb_build_object('page',jsonb_strip_nulls(jsonb_build_object('scope',measured,'extractId',x,
    'ordinal',1,'rows',rows,'nextCursor',next_page))));
  return x;
end $$;
create function pg_temp.publish(x text) returns text language plpgsql as $$
begin
  return report_store('publishSlice',jsonb_build_object('extractId',x,
    'expectedManifest',(select expected from media_extract where id=x)))->>'id';
exception when others then return sqlerrm;
end $$;
create function pg_temp.refused(statement text) returns text language plpgsql as $$
begin
  execute statement;
  return 'accepted';
exception when others then return sqlerrm;
end $$;

do $$ begin
  perform require(pg_temp.refused($q$select pg_temp.commit('PACE-19',pg_temp.plan('PACE-19','{G19}'))$q$)
    ='the plan is frozen','a register that was not released reserved an increase');
end $$;
select administer('release',jsonb_build_object('mode','execute','planId',active_plan,'policyDigest',policy_digest,
  'bidPolicyDigest',bid_policy_digest,'enabledActions','["pause","budget","bid"]'::jsonb,
  'writeUntil',clock_timestamp()+interval '1 hour')) from installation \gset
savepoint released;

-- One review raises both campaigns. Each has its own hold and its own attempt.
do $$
declare both_raised jsonb:=pg_temp.plan('PAIR-19','{G19,G14}'); evening jsonb; matinee jsonb; granted jsonb;
begin
  perform require(pg_temp.commit('PAIR-19',both_raised)->>'heldCents'='1200' and pg_temp.history('PAIR-14')->>'heldCents'='800'
    and pg_temp.history('PAIR-14')->>'status'='held','a hold for each campaign');
  perform require(pg_temp.commit('PAIR-14',both_raised,7)->>'heldCents'='800' and pg_temp.pool()->>'heldCents'='2000'
    and pg_temp.pool()->>'version'='2','a repeat held something twice');
  evening:=pg_temp.prepare('PAIR-19','budget','B19','132000000','CLOSE-9','120000000');
  granted:=pg_temp.send(evening);
  perform require(granted->>'granted'='true' and (granted->>'remainingMs')::int between 1 and 2000,'the permission to send');
  perform require(pg_temp.send(evening)->>'granted'='false','the permission was granted twice');
  perform pg_temp.settle(evening,'confirmed','receipt-19');
  perform require(pg_temp.history('PAIR-19')->>'status'='confirmed' and pg_temp.pool()->>'heldCents'='800'
    and (select cents=13200 from media_setting where budget='B19'),'the confirmed raise');
  matinee:=pg_temp.prepare('PAIR-14','budget','B14','88000000','CLOSE-9','80000000');
  perform require(pg_temp.send(matinee)->>'granted'='true','the second raise of the review');
  perform pg_temp.settle(matinee,'refused','no-14');
  perform require(pg_temp.history('PAIR-14')->>'status'='refused' and pg_temp.pool()->>'heldCents'='0'
    and (select cents=8000 from media_setting where budget='B14'),'a refused raise keeps its hold');
end $$;
rollback to released;

-- A plan that no longer fits is a hold with its reason. Nothing of it is stored.
do $$
declare raised jsonb:=pg_temp.plan('PACE-19','{G19}');
begin
  perform require(pg_temp.commit('PACE-19',raised,9)->>'reason'='stale_allocation','stale version');
  update media_allocation set limit_cents=21100;
  perform require(pg_temp.commit('PACE-19',raised)->>'reason'='capacity','capacity');
  update media_allocation set limit_cents=23000;
  perform administer('recordSetting','{"budgetId":"B19","cents":12500}');
  perform require(pg_temp.commit('PACE-19',raised,2)->>'reason'='setting_changed','changed setting');
  perform administer('recordSetting','{"budgetId":"B19","cents":12000}');
  perform require(pg_temp.commit('PAIR-19',pg_temp.plan('PAIR-19','{G19}'),3)->>'status'='held','the first review');
  perform require(pg_temp.commit('PACE-19',raised,4)->>'reason'='cooling' and pg_temp.pool()->'cooling'='["G19"]'
    and pg_temp.pool('PAIR-19')->'cooling'='[]','one change in a reporting window');
  perform require(journal('proposeBid','{"caseId":"BID-17","revision":1,"terms":{"resourceId":"K17","currentMicros":"1200000","targetMicros":"1260000"}}')
    ->>'reason'='cooling','a bid beside the budget');
  perform require(pg_temp.pool()->>'heldCents'='1200' and pg_temp.history('PACE-19')->>'status'='hold','a plan was half stored');
end $$;
rollback to released;

-- A campaign that was changed is cooling for its reporting window, for 24 hours and for the rest of the account's day.
do $$
declare raised jsonb; other jsonb;
begin
  -- Two reviews of different windows may both be open. Once one is applied, the other can no longer be sent.
  perform pg_temp.commit('PACE-19',pg_temp.plan('PACE-19','{G19}'));
  update media_proposal set reporting_day=reporting_day-1;
  perform require(pg_temp.commit('PAIR-19',pg_temp.plan('PAIR-19','{G19}'),2)->>'status'='held','a review of another window');
  raised:=pg_temp.prepare('PACE-19','budget','B19','132000000','CLOSE-9','120000000');
  other:=pg_temp.prepare('PAIR-19','budget','B19','132000000','CLOSE-9','120000000');
  perform pg_temp.send(raised);
  perform require(pg_temp.pool('PAIR-19')->'cooling'='["G19"]' and pg_temp.send(other)->>'granted'='false','a change that is not settled');
  perform pg_temp.settle(raised,'confirmed','receipt-19');
  perform require(pg_temp.refused($q$select pg_temp.prepare('PAIR-19','budget','B19','132000000','CLOSE-9','120000000')$q$)
    like '%the campaign is cooling','a second change on the same day');
  update media_action set consumed_at=clock_timestamp()-interval '23 hours' where state='confirmed';
  perform require(pg_temp.pool('PAIR-19')->'cooling'='["G19"]','23 hours after a change');
  update media_action set consumed_at=clock_timestamp()-interval '25 hours' where state='confirmed';
  perform require(pg_temp.pool('PAIR-19')->'cooling'='[]' and pg_temp.pool('REV-19')->'cooling'='["G19"]','25 hours after a change');
end $$;
rollback to released;

-- A plan can ask for a manual review. An ordinary raise then waits for both signatures too.
do $$
declare raised jsonb:=pg_temp.plan('PACE-19','{G19}'); terms jsonb:='{"resourceId":"B19","currentMicros":"120000000","targetMicros":"132000000"}';
begin
  update media_pool set body=body||'{"manualReview":true}' where review='PACE-19';
  perform require(pg_temp.refused(format('select pg_temp.commit(''PACE-19'',%L)',raised))='the plan allows no such change of G19','an unsigned raise');
  perform pg_temp.commit('PACE-19',jsonb_set(raised,'{decisions,0,approvalRequired}','true'));
  perform require(pg_temp.refused($q$select pg_temp.prepare('PACE-19','budget','B19','132000000','CLOSE-9','120000000')$q$)
    like '%the approvers have not approved these terms','a raise before its signatures');
  perform pg_temp.approve('PACE-19',1,terms);
  perform require(journal('markEligible','{"caseId":"PACE-19","revision":1}')='true'
    and pg_temp.send(pg_temp.prepare('PACE-19','budget','B19','132000000','CLOSE-9','120000000'))->>'granted'='true','the signed raise');
end $$;
rollback to released;

-- An uncertain change keeps its hold through a freeze, until a reconciliation officer resolves it from evidence.
do $$
declare raised jsonb; attempt text; settled text:='select settle_existing_attempt(%L,''unknown'',%L,''invoice 7'')';
begin
  perform pg_temp.commit('PACE-19',pg_temp.plan('PACE-19','{G19}'));
  raised:=pg_temp.prepare('PACE-19','budget','B19','132000000','CLOSE-9','120000000');
  attempt:=raised->>'attemptId';
  perform pg_temp.send(raised);
  perform pg_temp.settle(raised,'confirmed');
  perform require(pg_temp.history('PACE-19')->>'status'='unknown','a confirmation without the reference of the destination');
  perform administer('freeze','{}');
  perform require(pg_temp.pool()->>'heldCents'='1200' and (select held_cents=1200 from open_attempt),'the freeze lost an exposure');
  perform require(settle_existing_attempt(attempt,'unknown','applied','invoice 7')='operator_applied'
    and settle_existing_attempt(attempt,'unknown','applied','invoice 7')='operator_applied','the officer''s repeat');
  perform require(pg_temp.refused(format(settled,attempt,'refused'))='conflicting settlement','two settlements');
  perform require((select cents=13200 from media_setting where budget='B19') and pg_temp.pool()->>'heldCents'='0','the applied raise');
end $$;
rollback to released;

-- What was sent is answered and settled after the permission ended. What was not sent closes, and its hold ends.
do $$
declare raised jsonb;
begin
  perform pg_temp.commit('PAIR-19',pg_temp.plan('PAIR-19','{G19,G14}'));
  raised:=pg_temp.prepare('PAIR-19','budget','B19','132000000','CLOSE-9','120000000');
  perform pg_temp.send(raised);
  update media_case set authority=authority||jsonb_build_object('expiresAt',clock_timestamp()) where id like 'PAIR-%';
  update media_proposal set until_at=clock_timestamp();
  perform require(pg_temp.prepare('PAIR-19','budget','B19','132000000','CLOSE-9','120000000')->>'state'='sending','the earlier attempt');
  perform require(pg_temp.settle(raised,'confirmed','receipt-19')->>'status'='confirmed','a settlement after the permission');
  perform require(pg_temp.history('PAIR-14')->>'reason'='expired' and pg_temp.pool()->>'heldCents'='0','an expired raise keeps its hold');
end $$;
rollback to released;

-- A pause that was prepared can still be cancelled. A verified one ends what its campaign was waiting to spend.
do $$
declare stop jsonb;
begin
  perform pg_temp.commit('PAIR-19',pg_temp.plan('PAIR-19','{G19,G14}'));
  perform journal('recordDecision','{"caseId":"HALT-14","status":"verified","reason":"sold out"}');
  perform require(pg_temp.history('PAIR-14')->>'reason'='paused' and pg_temp.pool()->>'heldCents'='1200','the stopped campaign''s raise');
  perform require(pg_temp.refused($q$select pg_temp.prepare('HALT-14','pause','G14',null,'CLOSE-14:obs-2','available=false')$q$)
    like '%no fresh reading under the close%','another reading');
  stop:=pg_temp.prepare('HALT-14','pause','G14',null,'CLOSE-14:obs-1','available=false');
  perform require(journal('closeProposal','{"caseId":"HALT-14","revision":1,"reason":"reopened"}')->>'status'='closed'
    and pg_temp.send(stop)->>'granted'='false','a cancelled pause was sent');
  perform require(pg_temp.refused($q$select pg_temp.prepare('CLOSE-EVENING','pause','G19',null,'CLOSE-19:obs-1','available=false')$q$)
    like '%the stop is not verified','a pause without its decision');
end $$;
rollback to released;

-- A bid waits for both signatures on its exact terms. Its campaign is cooling meanwhile.
do $$
declare terms jsonb:='{"resourceId":"K17","currentMicros":"1200000","targetMicros":"1260000"}'; bid jsonb; message text;
begin
  perform require(journal('proposeBid',jsonb_build_object('caseId','BID-17','revision',1,'terms',terms))->>'status'='held','the bid');
  perform require(pg_temp.commit('PACE-19',pg_temp.plan('PACE-19','{G19}'))->>'reason'='cooling','a budget beside the bid');
  message:=pg_temp.approve('BID-17',1,terms);
  perform require(message like 'Case BID-17 revision 1 proposes to change the bid of keyword K17 from €1.20 to €1.26. lior, please approve%',message);
  perform require(work('getAuthority','{"caseId":"BID-17"}')->'signatures'='["dana","lior"]','the signatures');
  perform require(journal('markEligible','{"caseId":"BID-17","revision":1}')='true','an approved bid');
  bid:=pg_temp.prepare('BID-17','bid','K17','1260000','CLOSE-9','1200000');
  perform require(pg_temp.send(bid)->>'granted'='true' and pg_temp.settle(bid,'confirmed','bid-1')->>'status'='confirmed','the bid is applied');
end $$;
rollback to released;
do $$
declare terms jsonb:='{"resourceId":"K17","currentMicros":"1200000","targetMicros":"1260000"}';
begin
  perform journal('proposeBid',jsonb_build_object('caseId','BID-17','revision',1,'terms',terms));
  perform pg_temp.approve('BID-17',1,terms||'{"targetMicros":"1300000"}');
  perform require(work('getAuthority','{"caseId":"BID-17"}')->'signatures'='[]'
    and journal('markEligible','{"caseId":"BID-17","revision":1}')='false','signatures on another amount');
  perform require(journal('proposeBid',jsonb_build_object('caseId','BID-17','revision',1,
    'terms',terms||'{"currentMicros":"1100000","targetMicros":"1155000"}'))->>'reason'='setting_changed','a bid someone else changed');
end $$;
rollback to released;

-- An exception waits for its approvers. Replaced terms keep the hold until the new review takes its place on a new thread.
do $$
declare
  asked jsonb:=jsonb_set(pg_temp.plan('REV-19','{G19}'),'{decisions,0}',pg_temp.plan('REV-19','{G19}')->'decisions'->0
    ||'{"targetCents":15000,"increaseCents":3000,"approvalRequired":true}');
  terms jsonb:='{"resourceId":"B19","currentMicros":"120000000","targetMicros":"150000000"}'; message text;
begin
  perform require(pg_temp.commit('REV-19',asked)->>'heldCents'='3000','the exception');
  message:=pg_temp.approve('REV-19',1,terms);
  perform require(message like 'Case REV-19 revision 1 proposes to change the daily budget B19 from €120 to €150. lior, please approve or decline revision 1 before % (Europe/Amsterdam). dana,%',message);
  perform administer('replaceTerms',jsonb_build_object('caseId','REV-19','pool',jsonb_set((select body from media_pool where review='REV-19'),
    '{campaigns,1,exceptionCents}','13800')));
  perform require(pg_temp.history('REV-19')->>'heldCents'='3000' and pg_temp.history('REV-19')->'thread' is null,'the replaced terms');
  asked:=jsonb_set(asked,'{decisions,0}',asked->'decisions'->0||'{"targetCents":13800,"increaseCents":1800}');
  perform require(pg_temp.commit('REV-19',asked,2,2)->>'heldCents'='1800' and pg_temp.pool()->>'heldCents'='1800','the new hold');
  terms:=terms||'{"targetMicros":"138000000"}';
  perform require(import_approval(jsonb_build_object('caseId','REV-19','revision',2,'signer','dana','approved',false,'terms',terms,
    'validUntil',clock_timestamp()+interval '20 minutes'))='true' and pg_temp.history('REV-19')->>'reason'='declined'
    and pg_temp.pool()->>'heldCents'='0','a decline');
end $$;
rollback to released;

-- A review is stored once for all its cases, so they get a new revision together. A case that was sent keeps its own.
do $$
declare both_raised jsonb:=pg_temp.plan('PAIR-19','{G19,G14}'); evening jsonb; replace text:='select administer(''replaceTerms'',''{"caseId":"%s"}'')';
begin
  perform pg_temp.commit('PAIR-19',both_raised);
  perform administer('replaceTerms','{"caseId":"PAIR-19"}');
  perform require(pg_temp.history('PAIR-14')->>'status'='open' and pg_temp.pool()->>'heldCents'='2000','the case beside the replaced one');
  perform pg_temp.commit('PAIR-19',both_raised,2,2);
  perform require(pg_temp.history('PAIR-14')->>'status'='held' and pg_temp.pool()->>'heldCents'='2000','the new review of both');
  evening:=pg_temp.prepare('PAIR-19','budget','B19','132000000','CLOSE-9','120000000');
  perform pg_temp.send(evening);
  perform pg_temp.settle(evening,'confirmed','receipt-19');
  perform require(pg_temp.refused(format(replace,'PAIR-19'))='the case has sent its change','new terms for a change that was sent');
  perform administer('replaceTerms','{"caseId":"PAIR-14"}');
  both_raised:=jsonb_set(pg_temp.plan('PAIR-19','{G14}'),'{decisions,0}',both_raised->'decisions'->0
    ||'{"action":"hold","reason":"cooling","currentCents":13200,"ordinaryCents":13200,"targetCents":13200}');
  perform require(pg_temp.commit('PAIR-14',both_raised,4,3)->>'heldCents'='800','the third review');
  perform require(pg_temp.history('PAIR-19')->>'status'='confirmed' and pg_temp.history('PAIR-19')->'selection'->>'action'='raise','the plan of the case that was sent');
  perform require(pg_temp.send(pg_temp.prepare('PAIR-14','budget','B14','88000000','CLOSE-9','80000000'))->>'granted'='true','the case that was replaced twice');
end $$;
rollback to released;

-- A shadow run leaves its proposal apart. The operating record stays as it was.
do $$
declare idea jsonb:='{"caseId":"SHADOW-19-A","policyDigest":"policy-B","action":"budget","resourceId":"B19","targetMicros":"132000000","reason":"selected"}';
begin
  perform require(journal('recordShadow',idea)='true' and journal('recordShadow',idea)='false'
    and jsonb_array_length(journal('getShadows','{"caseId":"SHADOW-19-A"}'))=1,'one shadow proposal');
  perform require(pg_temp.refused($q$select pg_temp.commit('SHADOW-19-A',pg_temp.plan('PACE-19','{G19}'))$q$)<>'accepted'
    and pg_temp.pool()->>'version'='1','a shadow run reserved an increase');
  perform require(pg_temp.refused($q$select journal('recordShadow','{"caseId":"PACE-19","policyDigest":"policy-B","action":"budget","resourceId":"B19","reason":"selected"}')$q$)
    <>'accepted','an operating case kept a shadow proposal');
end $$;
rollback to released;

-- A report brings the cost of its days, and the ledger their orders. The publisher of an older count loses.
do $$
declare
  ninth jsonb:='[{"campaignId":"G19","day":"2026-10-09","costMicros":"490000000","conversions":"71.5"}]'; late text; correction text;
  days jsonb:='{"accountId":"LANTERN-EU","campaignId":"G19","startDay":"2026-10-07","endDay":"2026-10-10"}'; raised jsonb;
  counted jsonb:='{"accountId":"LANTERN-EU","basis":"tickets","revision":2,"closedThrough":"2026-10-09","rows":[{"campaignId":"G19","day":"2026-10-09","orders":63}]}';
begin
  perform require(jsonb_path_query_array(performance('getPeriods',days),'$.days[*].qualifiedOrders')='[50,80,70,0]'
    and jsonb_path_query_array(performance('getPeriods',days),'$.days[*].complete')='[true,true,true,false]','the first report');
  perform pg_temp.commit('PACE-19',pg_temp.plan('PACE-19','{G19}'));
  raised:=pg_temp.prepare('PACE-19','budget','B19','132000000','CLOSE-9','120000000');
  late:=pg_temp.extract('CLOSE-9',2,1,ninth);
  perform require(import_orders(counted)='true' and import_orders(counted)='true','the ledger''s repeat');
  perform require(pg_temp.refused(format('select import_orders(%L)',counted||'{"rows":[]}'))='another count under the same revision'
    and pg_temp.refused(format('select import_orders(%L)',counted||'{"revision":3,"basis":"sessions"}')) like '%another thing','another count');
  perform require(pg_temp.publish(late)='the ledger has a newer count' and pg_temp.send(raised)->>'granted'='false','a decision on the older count');
  correction:=pg_temp.extract('CLOSE-9',2,2,ninth);
  perform require(pg_temp.publish(correction)=correction and pg_temp.publish(correction)=correction,'the correction');
  perform require(jsonb_path_query_array(performance('getPeriods',days),'$.days[*].qualifiedOrders')='[50,80,63,0]'
    and jsonb_path_query_array(performance('getPeriods',days),'$.days[*].costCents')='[45000,48000,49000,51000]','the corrected day');
  perform require((select orders=70 from media_daily_revision where manifest='CLOSE-9' and campaign='G19' and criterion='' and day='2026-10-09')
    and report_store('getManifest','{"accountId":"LANTERN-EU","id":"CLOSE-9"}')->>'through'='2026-10-09','the report as it was known then');
  perform require(pg_temp.publish(late)='the report that it follows is no longer the current one','the late publisher');
  perform require(pg_temp.publish(pg_temp.extract(correction,2,2,ninth||ninth))=correction,'the same report again');
  perform require(pg_temp.publish(pg_temp.extract(correction,2,2,'[]'))='another report under the same revisions','another report');
  perform require(pg_temp.publish(pg_temp.extract(correction,3,1,ninth))='an older revision than the certified one','older orders under a newer report');
  perform require(pg_temp.publish(pg_temp.extract(correction,3,2,ninth,'page-2'))='a page is missing','a report without its last page');
  perform require(pg_temp.publish(pg_temp.extract(correction,3,2,ninth||'[{"campaignId":"G19","day":"2026-10-09","costMicros":"1","conversions":"0"}]'))
    ='two rows for one campaign and day','two costs of one day');
  perform require(pg_temp.publish(pg_temp.extract(correction,3,2,'[{"campaignId":"G19","day":"2026-10-12","costMicros":"1","conversions":"0"}]'))
    ='days between two reports are missing','a gap');
  perform require(performance('getPeriods',days||'{"campaignId":"G77"}')->'days'='[]'
    and jsonb_array_length(performance('getPeriods',days||'{"criterion":"K17"}')->'days')=2,'a campaign without rows and a keyword');
end $$;
rollback to released;
do $$
declare days jsonb:='{"accountId":"LANTERN-EU","campaignId":"G19","startDay":"2026-10-07","endDay":"2026-10-10"}';
begin
  -- The next day becomes due while its ledger is still open. The company learns which day is missing, and nothing is decided.
  update media_calendar set due_at=clock_timestamp() where day='2026-10-10';
  perform require(pg_temp.refused(format('select performance(''getPeriods'',%L)',days))='the maturity calendar does not cover today','a calendar that ended');
  perform administer('setCalendar',jsonb_build_object('days',jsonb_build_array(jsonb_build_object('day','2026-10-11','dueAt',clock_timestamp()+interval '1 day'))));
  perform require(performance('getPeriods',days)->>'minimumClosedDay'='2026-10-10' and performance('getPeriods',days)->>'closedThrough'='2026-10-09','the overdue day');
  perform require(pg_temp.refused($q$select pg_temp.commit('PACE-19',pg_temp.plan('PACE-19','{G19}'))$q$)='a day that is due has not closed','a review of an overdue report');
  update installation set basis='sessions';
  perform require(pg_temp.refused(format('select performance(''getPeriods'',%L)',days)) like '%measured another way%','another basis');
end $$;
rollback to released;

-- A comparison is read under the names it was saved with. A creative analysis is paid for and stored once.
do $$
declare
  saved jsonb:='{"id":"EXP-19","label":"B compared with E","summary":"For review.","rows":[],"details":"{}"}'; claim jsonb; item jsonb;
  asset jsonb:='{"owner":"Lantern","adId":"PERFORMER-A","version":"PERFORMER-A","identity":"PERFORMER-A","permitted":true,"fileRef":"performer.webm","validUntil":"2099-01-01T00:00:00Z"}';
begin
  perform require(experiments('saveComparison',jsonb_build_object('baseline','P7@b','candidate','P7@e','artifact',saved))='true'
    and experiments('getComparison','{"experimentId":"EXP-19","baseline":"P7@b","candidate":"P7@e"}')=saved,'the saved comparison');
  perform require(pg_temp.refused($q$select experiments('getComparison','{"experimentId":"EXP-19","baseline":"P7@e","candidate":"P7@b"}')$q$)<>'accepted'
    and pg_temp.refused($q$select experiments('saveComparison','{"baseline":"P7@b","candidate":"P7@e","artifact":{"id":"EXP-19","label":"another"}}')$q$)
      ='conflicting repeat','another comparison under the same names');
  -- A second ad shows the same clip, whose rights were renewed since. The first ad has moved on to another version.
  insert into media_version values('PERFORMER-A','PERFORMER-A','2026-01-01','2026-06-01',true,asset),
    ('PERFORMER-B','PERFORMER-A','2026-06-01','2099-01-01',true,asset||'{"adId":"PERFORMER-B","validUntil":"2099-06-01T00:00:00Z"}'),
    ('PERFORMER-C','PERFORMER-C','2026-01-01','2099-01-01',true,asset||'{"version":"PERFORMER-C","validUntil":"2026-02-01T00:00:00Z"}');
  perform require(creative_feed('resolveVersion','{"adId":"PERFORMER-A","observedAt":"2026-05-01T00:00:00Z"}')=asset
    and creative_feed('resolveVersion','{"adId":"PERFORMER-A","observedAt":"2026-07-01T00:00:00Z"}')='null'
    and creative_feed('resolveVersion','{"adId":"PERFORMER-C","observedAt":"2026-01-15T00:00:00Z"}')='null','the version that ran on a past day');
  perform require(pg_temp.refused(format('select creative_store(''claimAnalysis'',%L)',jsonb_build_object('asset',asset||'{"version":"PERFORMER-C"}',
    'rubric','trailer-openings','model','default','profile','default')))='rights unavailable','a clip whose rights have ended');
  claim:=creative_store('claimAnalysis',jsonb_build_object('asset',asset,'rubric','trailer-openings','model','default','profile','default'));
  item:=jsonb_build_object('analysisId',claim->'id');
  perform require(creative_store('claimAnalysis',jsonb_build_object('asset',asset||'{"adId":"PERFORMER-B","validUntil":"2099-06-01T00:00:00Z"}',
    'rubric','trailer-openings','model','default','profile','default'))=jsonb_build_object('id',claim->'id','claimed',false),'the same clip paid twice');
  perform require(claim->>'claimed'='true' and creative_store('consumeTransfer',item)->>'validUntil'='2099-06-01T00:00:00Z'
    and creative_store('consumeInference',item)='true' and creative_store('consumeInference',item)='false','the paid analysis');
  perform require(creative_store('recordObservation',item||'{"observation":{"version":"PERFORMER-A","identity":"PERFORMER-A","fields":{},"references":[]}}')='true',
    'the stored analysis');
end $$;
rollback;
