-- Bot WhatsApp v2 : navigation sans compte.
-- Le compteur d'essais de liaison (e-mail) quitte le brouillon de session pour
-- des colonnes dédiées : revenir au menu ne le remet plus à zéro, et le
-- blocage d'1 h n'empêche plus de consulter les annonces.
alter table public.whatsapp_sessions
  add column if not exists link_attempts integer not null default 0,
  add column if not exists link_locked_until timestamptz;
