-- « Offrir » : une commande payée en ligne et livrée à quelqu'un d'autre.
-- Le destinataire réutilise recipient_name / recipient_phone (déjà là pour Express),
-- sur la commande et sur la course du livreur. On ajoute seulement le drapeau et le mot.
alter table public.orders
  add column if not exists is_gift boolean not null default false,
  add column if not exists gift_message text;

alter table public.orders drop constraint if exists orders_gift_message_len;
alter table public.orders
  add constraint orders_gift_message_len check (gift_message is null or char_length(gift_message) <= 200);

-- Un cadeau se paie toujours en ligne : le destinataire ne doit jamais payer son cadeau.
alter table public.orders drop constraint if exists orders_gift_paid_online;
alter table public.orders
  add constraint orders_gift_paid_online check (not is_gift or payment_method not in ('cod', 'cash_at_shop'));
