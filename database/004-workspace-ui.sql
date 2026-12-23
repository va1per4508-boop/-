-- Apply after 003. This adds configuration only; existing inventory is untouched.
begin;
create table public.inventory_personal_ui (
 user_id uuid primary key references auth.users(id) on delete cascade,
 data jsonb, version integer not null default 0,
 check(data is null or jsonb_typeof(data)='object')
);
create table public.inventory_workspace_ui (
 id integer primary key check(id=1), data jsonb not null default '{}',
 version integer not null default 0, check(jsonb_typeof(data)='object')
);
insert into public.inventory_workspace_ui(id) values(1);
alter table public.inventory_personal_ui enable row level security;
alter table public.inventory_workspace_ui enable row level security;
create policy own_inventory_ui on public.inventory_personal_ui for select to authenticated using(user_id=auth.uid() and exists(select 1 from public.profiles where id=auth.uid()));
create policy readable_workspace_ui on public.inventory_workspace_ui for select to authenticated using(exists(select 1 from public.profiles where id=auth.uid()));
revoke all on public.inventory_personal_ui,public.inventory_workspace_ui from public,anon,authenticated;
grant select on public.inventory_personal_ui,public.inventory_workspace_ui to authenticated;

create function public.validate_inventory_ui(config jsonb,shared boolean) returns void language plpgsql set search_path=public as $$
declare k text;v jsonb;allowed_keys text[]:=array['serial','model','side','color','company','employee','client','barcode','received','batch','trialUntil','notes'];
begin
 if config is null and not shared then return;end if;
 if jsonb_typeof(config) is distinct from 'object' or octet_length(config::text)>32000 then raise exception 'הגדרות לא תקינות';end if;
 if shared then
  if config ? 'appearance' and config->'appearance'<>'null'::jsonb then perform public.validate_inventory_ui(config->'appearance',false);end if;
  foreach k in array array['fieldLabels','fieldHelp','statusLabels','actionLabels'] loop
   if config ? k then
    if jsonb_typeof(config->k)<>'object' then raise exception 'הגדרות שדות לא תקינות';end if;
    for v in select value from jsonb_each(config->k) loop
     if jsonb_typeof(v)<>'string' or length(v#>>'{}')>200 then raise exception 'טקסט הגדרה ארוך מדי';end if;
    end loop;
   end if;
  end loop;
  if config ? 'fieldOrder' then
   if jsonb_typeof(config->'fieldOrder')<>'array' or jsonb_array_length(config->'fieldOrder')<>12 then raise exception 'סדר שדות לא תקין';end if;
   if (select count(distinct x) from jsonb_array_elements_text(config->'fieldOrder') x where x=any(allowed_keys))<>12 then raise exception 'סדר שדות לא תקין';end if;
  end if;
  if config ? 'requiredFields' then
   if jsonb_typeof(config->'requiredFields')<>'array' or jsonb_array_length(config->'requiredFields')>6 then raise exception 'שדות חובה לא תקינים';end if;
   if exists(select 1 from jsonb_array_elements_text(config->'requiredFields') x where x<>all(array['color','company','barcode','received','batch','notes'])) then raise exception 'שדה חובה לא נתמך';end if;
  end if;
 else
  foreach k in array array['primary','sidebar','background'] loop
   if config ? k and coalesce(config->>k,'')!~'^#[0-9a-fA-F]{6}$' then raise exception 'צבע לא תקין';end if;
  end loop;
 end if;
end;
$$;
create function public.save_inventory_ui(ui_scope text,ui_data jsonb,expected_version integer) returns jsonb language plpgsql security definer set search_path=public as $$
declare current_version integer;old_data jsonb;new_version integer;actor text;
begin
 select name into actor from public.profiles where id=auth.uid();
 if actor is null then raise exception 'אין הרשאה';end if;
 if ui_scope is null or ui_scope not in ('personal','workspace') then raise exception 'סוג הגדרה לא תקין';end if;
 if ui_scope='workspace' and not public.is_inventory_admin() then raise exception 'רק מנהל יכול לפרסם הגדרות משותפות';end if;
 perform public.validate_inventory_ui(ui_data,ui_scope='workspace');
 if ui_scope='personal' then
  insert into public.inventory_personal_ui(user_id) values(auth.uid()) on conflict do nothing;
  select data,version into old_data,current_version from public.inventory_personal_ui where user_id=auth.uid() for update;
 else
  select data,version into old_data,current_version from public.inventory_workspace_ui where id=1 for update;
 end if;
 if current_version is distinct from expected_version then raise exception using errcode='40001',message='ההגדרות השתנו במקום אחר';end if;
 new_version:=current_version+1;
 if ui_scope='personal' then update public.inventory_personal_ui set data=ui_data,version=new_version where user_id=auth.uid();
 else
  update public.inventory_workspace_ui set data=ui_data,version=new_version where id=1;
  insert into public.events(data) values(jsonb_build_object('id',gen_random_uuid(),'type','פרסום הגדרות מערכת','at',now(),'actor',actor,'before',old_data,'after',ui_data));
 end if;
 return jsonb_build_object('data',ui_data,'version',new_version);
end;
$$;
-- Configuration adds validation; it cannot relax the existing stock lifecycle rules.
create function public.enforce_inventory_ui_fields() returns trigger language plpgsql security definer set search_path=public as $$
declare config jsonb;k text;label text;
begin
 select data into config from public.inventory_workspace_ui where id=1 for share;
 for k in select jsonb_array_elements_text(coalesce(config->'requiredFields','[]')) loop
  if nullif(trim(new.data->>k),'') is null then
   label:=coalesce(config->'fieldLabels'->>k,k);
   raise exception 'יש למלא %',label;
  end if;
 end loop;
 return new;
end;
$$;
create trigger inventory_ui_required before insert or update of data on public.devices for each row execute function public.enforce_inventory_ui_fields();
revoke all on function public.validate_inventory_ui(jsonb,boolean),public.save_inventory_ui(text,jsonb,integer),public.enforce_inventory_ui_fields() from public,anon,authenticated;
grant execute on function public.save_inventory_ui(text,jsonb,integer) to authenticated;
commit;
