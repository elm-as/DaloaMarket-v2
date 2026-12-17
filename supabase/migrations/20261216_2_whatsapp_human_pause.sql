-- Bot WhatsApp : pause quand le service client répond depuis l'app WhatsApp Business.
ALTER TABLE public.whatsapp_sessions ADD COLUMN IF NOT EXISTS human_until timestamptz;
