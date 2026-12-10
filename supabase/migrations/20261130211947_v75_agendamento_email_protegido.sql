do $$ begin
 if exists(select 1 from private.email_config_scc where ativo) then raise exception 'Envio global deve permanecer desativado';end if;
 if not exists(select 1 from cron.job where jobname='scc-email-fila') then
  perform cron.schedule('scc-email-fila','*/5 * * * *','select private.disparar_email_scc(''fila'');');
 end if;
end $$;
;