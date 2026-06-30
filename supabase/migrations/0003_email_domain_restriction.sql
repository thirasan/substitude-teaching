-- Restrict all accounts to the school domain @sbp.ac.th (ADR-0008).
-- Enforced at the source: any signup with a non-@sbp.ac.th email is rejected,
-- regardless of client. Open email signup + login is allowed within the domain.

create or replace function public.enforce_email_domain()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.email is null or lower(new.email) not like '%@sbp.ac.th' then
    raise exception 'อนุญาตให้ใช้เฉพาะอีเมล @sbp.ac.th เท่านั้น';
  end if;
  return new;
end $$;

drop trigger if exists enforce_email_domain on auth.users;
create trigger enforce_email_domain
  before insert on auth.users
  for each row execute function public.enforce_email_domain();
