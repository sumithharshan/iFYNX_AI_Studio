-- Allow Moonshot AI / Kimi credentials in existing installations.
alter table public.user_provider_keys
  drop constraint if exists user_provider_keys_provider_check;

alter table public.user_provider_keys
  add constraint user_provider_keys_provider_check
  check (provider in ('openai', 'anthropic', 'gemini', 'xai', 'nvidia', 'deepseek', 'kimi'));
