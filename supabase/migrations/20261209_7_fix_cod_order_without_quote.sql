-- create_cod_order lisait le devis même sans devis (« record v_dq is not assigned yet ») :
-- toute commande en espèces passée sans devis échouait. Le test n'a lieu qu'avec un devis.
do $$
declare d text; n text;
begin
  d := pg_get_functiondef('public.create_cod_order(jsonb,text,text,text,double precision,double precision,text,jsonb,uuid,integer,numeric)'::regprocedure);
  n := regexp_replace(d,
    'IF v_use_quote AND cardinality\(v_order_ids\) <> jsonb_array_length\(v_dq\.sellers\) THEN(\s+)RAISE EXCEPTION ''quote_stale'' USING ERRCODE = ''DQ001'';(\s+)END IF;',
    'IF v_use_quote THEN\1IF cardinality(v_order_ids) <> jsonb_array_length(v_dq.sellers) THEN\1  RAISE EXCEPTION ''quote_stale'' USING ERRCODE = ''DQ001'';\1END IF;\2END IF;');
  if n = d then
    if position('IF v_use_quote THEN' in d) > 0 then return; end if;
    raise exception 'create_cod_order: texte introuvable';
  end if;
  execute n;
end $$;
